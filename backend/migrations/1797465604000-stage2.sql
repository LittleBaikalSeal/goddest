-- Up Migration
-- Constraint triggers validate writes only. Never guess which price to select.
LOCK TABLE services, service_price_items IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE invalid_id uuid;
BEGIN
  SELECT id INTO invalid_id FROM services s
  WHERE status='published' AND price_mode='primary'
    AND NOT EXISTS (SELECT FROM service_price_items WHERE service_id=s.id AND is_primary)
  ORDER BY id LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Missing primary price for published service %', invalid_id USING ERRCODE='23514';
  END IF;
END $$;

ALTER TABLE pgmigrations ADD COLUMN checksum text CHECK (checksum ~ '^[0-9a-f]{64}$');
UPDATE pgmigrations SET checksum = CASE name
  WHEN '1797465600000-schema' THEN '6867ceba4a9de54732440ee30a6ffcabe3cef6c44f9d724a6531ff5ab1407ba4'
  WHEN '1797465601000-integrity' THEN 'acc6387065d1ae59cce08f65b328aacc75b99dc8567dffbac82ec699efbc217a'
  WHEN '1797465602000-indexes-and-access' THEN '723ad69ce66d0e691cd035cc3fce80767c848a8978939c5cb70c31ab6700d746'
  WHEN '1797465603000-publication' THEN '04b8451ca16e306c054539c18666b89abf07c40adfd20f0b7277f0a735a2ec82'
END;
ALTER TABLE pgmigrations ALTER COLUMN checksum SET NOT NULL;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pgmigrations WHERE checksum IS DISTINCT FROM
    (current_setting('goddess.migrations')::jsonb ->> name)) THEN
    RAISE EXCEPTION 'Legacy migration checksum mismatch';
  END IF;
END $$;
CREATE FUNCTION stamp_migration() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.checksum := current_setting('goddess.migrations')::jsonb ->> NEW.name;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp BEFORE INSERT ON pgmigrations FOR EACH ROW EXECUTE FUNCTION stamp_migration();

-- Only variants belong to the asset itself. All other references retain it.
-- Resolve the FK list once, so each check can use the existing FK indexes.
CREATE FUNCTION sync_media_expiry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior uuid; attached uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN prior := (to_jsonb(OLD)->>TG_ARGV[0])::uuid; END IF;
  IF TG_OP <> 'DELETE' THEN attached := (to_jsonb(NEW)->>TG_ARGV[0])::uuid; END IF;
  IF prior IS NOT DISTINCT FROM attached THEN RETURN NULL; END IF;
  IF attached IS NOT NULL THEN
    UPDATE media_assets SET expires_at=NULL WHERE id=attached AND expires_at IS NOT NULL;
  END IF;
  IF prior IS NOT NULL THEN
    PERFORM FROM media_assets WHERE id=prior FOR UPDATE;
    IF NOT media_in_use(prior) THEN
      UPDATE media_assets SET expires_at=clock_timestamp()+interval '12 hours' WHERE id=prior;
    END IF;
  END IF;
  RETURN NULL;
END $$;

DO $$
DECLARE ref record; checks text[] := '{}';
BEGIN
  FOR ref IN
    SELECT c.conrelid::regclass AS rel,a.attname AS col
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
    WHERE c.contype='f' AND c.confrelid='media_assets'::regclass
      AND c.conrelid<>'media_variants'::regclass
    ORDER BY 1,2
  LOOP
    checks := array_append(checks,format('EXISTS (SELECT FROM %s WHERE %I=$1)',ref.rel,ref.col));
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OF %I OR DELETE ON %s
      FOR EACH ROW EXECUTE FUNCTION sync_media_expiry(%L)', 'expiry_'||ref.col,ref.col,ref.rel,ref.col);
  END LOOP;
  EXECUTE format('CREATE FUNCTION media_in_use(uuid) RETURNS boolean LANGUAGE sql VOLATILE AS %L',
    'SELECT '||array_to_string(checks,' OR '));
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT FROM media_assets WHERE state<>'ready' AND media_in_use(id)) THEN
    RAISE EXCEPTION 'Referenced media must be ready' USING ERRCODE='23514';
  END IF;
END $$;
UPDATE media_assets SET expires_at=CASE WHEN media_in_use(id) THEN NULL
  ELSE greatest(expires_at,now()+interval '12 hours') END WHERE state<>'deleting';

-- A variant cannot share its key with an original, even across different assets.
ALTER TABLE media_assets ADD CHECK (object_key LIKE 'originals/%');
ALTER TABLE media_variants ADD CHECK (object_key LIKE 'variants/%');

CREATE FUNCTION guard_media() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.state<>'deleting' THEN RAISE EXCEPTION 'Mark deleting first' USING ERRCODE='23503'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.state='deleting' THEN RAISE EXCEPTION 'Invalid initial state' USING ERRCODE='23514'; END IF;
    NEW.expires_at := clock_timestamp()+interval '12 hours';
    RETURN NEW;
  END IF;
  IF NEW.object_key<>OLD.object_key OR (OLD.state='deleting' AND NEW.state<>'deleting') THEN
    RAISE EXCEPTION 'Immutable key or deletion in progress' USING ERRCODE='23514';
  END IF;
  IF NEW.state<>OLD.state THEN
    IF media_in_use(OLD.id) THEN RAISE EXCEPTION 'Media in use' USING ERRCODE='23503'; END IF;
    IF NEW.state='deleting' THEN
      IF OLD.state NOT IN ('ready','failed') OR OLD.expires_at IS NULL OR OLD.expires_at>clock_timestamp() THEN
        RAISE EXCEPTION 'Media still protected' USING ERRCODE='23514';
      END IF;
      NEW.expires_at := NULL;
      NEW.next_attempt_at := now();
    ELSIF NEW.state IN ('ready','failed') THEN
      NEW.expires_at := clock_timestamp()+interval '12 hours';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_media BEFORE INSERT OR UPDATE OR DELETE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION guard_media();

CREATE FUNCTION guard_variant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND (OLD.asset_id<>NEW.asset_id OR OLD.object_key<>NEW.object_key) THEN
    RAISE EXCEPTION 'Immutable variant owner and key' USING ERRCODE='23514';
  END IF;
  PERFORM FROM media_assets WHERE id=NEW.asset_id AND state<>'deleting' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unavailable original' USING ERRCODE='23503'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_variant BEFORE INSERT OR UPDATE ON media_variants
  FOR EACH ROW EXECUTE FUNCTION guard_variant();

GRANT SELECT ON ALL TABLES IN SCHEMA public TO goddess_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO goddess_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO goddess_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO goddess_backup;
