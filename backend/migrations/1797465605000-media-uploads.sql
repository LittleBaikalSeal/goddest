-- Up Migration
-- SHA-256 verifies content. Two uploads of identical bytes are independent.
DROP INDEX media_assets_sha256_idx;
-- The other (next_attempt_at,id) index serves processing and deleting.
DROP INDEX media_assets_next_attempt_at_id_idx1;

ALTER TABLE media_assets
  ADD COLUMN upload_expires_at timestamptz,
  ADD COLUMN upload_etag text,
  ADD COLUMN upload_confirmed_at timestamptz,
  ADD CONSTRAINT upload_etag_valid CHECK (upload_etag IS NULL OR
    (upload_expires_at IS NOT NULL AND bytes IS NOT NULL AND btrim(upload_etag)<>'')),
  ADD CONSTRAINT upload_confirmation_valid CHECK (upload_confirmed_at IS NULL OR
    (upload_etag IS NOT NULL AND upload_confirmed_at>=created_at)),
  ADD CONSTRAINT upload_verified_before_processing CHECK (
    upload_expires_at IS NULL OR state NOT IN ('processing','ready') OR upload_confirmed_at IS NOT NULL);

-- Never invent a PUT grant for a pre-migration row. Legacy uploads have no
-- confirmation intent, and must be reconciled separately from signed PUTs.
CREATE INDEX media_upload_expiry ON media_assets(upload_expires_at,id)
  WHERE state='uploading' AND upload_etag IS NULL AND upload_expires_at IS NOT NULL;
CREATE INDEX media_upload_pending ON media_assets(next_attempt_at,id)
  WHERE state='uploading' AND upload_etag IS NOT NULL;

CREATE OR REPLACE FUNCTION guard_media() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.state<>'deleting' THEN RAISE EXCEPTION 'Mark deleting first' USING ERRCODE='23503'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.state='deleting' OR NEW.upload_etag IS NOT NULL OR NEW.upload_confirmed_at IS NOT NULL THEN
      RAISE EXCEPTION 'Invalid initial state' USING ERRCODE='23514';
    END IF;
    IF NEW.state='uploading' THEN
      IF NEW.upload_expires_at IS NULL OR NOT isfinite(NEW.upload_expires_at)
        OR NEW.upload_expires_at<=clock_timestamp()
        OR NEW.object_key<>'originals/'||NEW.id::text||'/source'
        OR cardinality(NEW.requested_profiles)=0 OR array_position(NEW.requested_profiles,NULL) IS NOT NULL
      THEN RAISE EXCEPTION 'Invalid upload grant' USING ERRCODE='23514'; END IF;
      NEW.expires_at := NULL;
    ELSE
      -- Existing imports and fixtures have no signed upload grant.
      IF NEW.upload_expires_at IS NOT NULL THEN RAISE EXCEPTION 'Unexpected upload grant' USING ERRCODE='23514'; END IF;
      NEW.expires_at := clock_timestamp()+interval '12 hours';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.object_key<>OLD.object_key OR NEW.requested_profiles IS DISTINCT FROM OLD.requested_profiles
    OR NEW.upload_expires_at IS DISTINCT FROM OLD.upload_expires_at
    OR NEW.uploader_id IS DISTINCT FROM OLD.uploader_id
  THEN RAISE EXCEPTION 'Immutable media identity or profiles' USING ERRCODE='23514'; END IF;

  -- Persist the source version before COPY. Recovery may finish that exact
  -- operation after PUT expiry, but may never select a new source version.
  IF NEW.upload_etag IS DISTINCT FROM OLD.upload_etag AND
    (OLD.upload_etag IS NOT NULL OR OLD.state<>'uploading' OR NEW.state<>'uploading'
     OR OLD.upload_expires_at IS NULL OR OLD.upload_expires_at<=clock_timestamp())
  THEN RAISE EXCEPTION 'Invalid or expired upload intent' USING ERRCODE='23514'; END IF;
  IF OLD.upload_etag IS NOT NULL AND NEW.bytes IS DISTINCT FROM OLD.bytes THEN
    RAISE EXCEPTION 'Immutable upload size' USING ERRCODE='23514';
  END IF;
  IF NEW.upload_confirmed_at IS DISTINCT FROM OLD.upload_confirmed_at AND
    (OLD.upload_confirmed_at IS NOT NULL OR OLD.upload_etag IS NULL
     OR OLD.state<>'uploading' OR NEW.state<>'uploading')
  THEN RAISE EXCEPTION 'Invalid upload confirmation' USING ERRCODE='23514'; END IF;

  IF NEW.state=OLD.state THEN RETURN NEW; END IF;
  IF media_in_use(OLD.id) THEN RAISE EXCEPTION 'Media in use' USING ERRCODE='23503'; END IF;
  IF NEW.state='deleting' AND OLD.state IN ('ready','failed','uploading') THEN
    IF OLD.state='uploading' THEN
      IF OLD.upload_confirmed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Confirmed upload awaiting verification' USING ERRCODE='23514';
      END IF;
    ELSIF OLD.expires_at IS NULL OR OLD.expires_at>clock_timestamp() THEN
      RAISE EXCEPTION 'Media still protected' USING ERRCODE='23514';
    END IF;
    NEW.expires_at := NULL;
    NEW.next_attempt_at := now();
  ELSIF OLD.state IN ('uploading','failed') AND NEW.state='processing' THEN
    NEW.expires_at := NULL;
  ELSIF (OLD.state IN ('uploading','processing') AND NEW.state='failed')
     OR (OLD.state='processing' AND NEW.state='ready') THEN
    IF NEW.state='ready' AND EXISTS (
      SELECT FROM unnest(NEW.requested_profiles) AS p(profile)
      WHERE NOT EXISTS (SELECT FROM media_variants v WHERE v.asset_id=NEW.id AND v.profile=p.profile)
    ) THEN RAISE EXCEPTION 'Incomplete media profiles' USING ERRCODE='23514'; END IF;
    NEW.expires_at := clock_timestamp()+interval '12 hours';
    NEW.next_attempt_at := NULL;
  ELSE
    RAISE EXCEPTION 'Invalid media state transition' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;

-- Registered outputs of a signed upload are a single immutable set. A parent
-- DELETE has already removed its row when ON DELETE CASCADE reaches this trigger.
CREATE OR REPLACE FUNCTION guard_variant() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE asset media_assets;
BEGIN
  IF TG_OP='UPDATE' AND (OLD.asset_id<>NEW.asset_id OR OLD.object_key<>NEW.object_key) THEN
    RAISE EXCEPTION 'Immutable variant owner and key' USING ERRCODE='23514';
  END IF;
  SELECT * INTO asset FROM media_assets
    WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD.asset_id ELSE NEW.asset_id END FOR UPDATE;
  IF TG_OP='DELETE' THEN
    IF FOUND AND asset.upload_expires_at IS NOT NULL THEN
      RAISE EXCEPTION 'Delete variants with the original' USING ERRCODE='23503';
    END IF;
    RETURN OLD;
  END IF;
  IF NOT FOUND OR asset.state='deleting' THEN
    RAISE EXCEPTION 'Unavailable original' USING ERRCODE='23503';
  END IF;
  IF asset.upload_expires_at IS NOT NULL AND
    (TG_OP='UPDATE' OR asset.state<>'processing' OR NOT NEW.profile=ANY(asset.requested_profiles))
  THEN RAISE EXCEPTION 'Unexpected or immutable upload variant' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_variant_delete BEFORE DELETE ON media_variants
  FOR EACH ROW EXECUTE FUNCTION guard_variant();
