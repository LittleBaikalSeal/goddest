-- Up Migration
-- service_price_items mutations already update their owner through parent_revision.
CREATE FUNCTION check_primary_price() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM services WHERE id=NEW.id AND status='published' AND price_mode='primary')
     AND NOT EXISTS (SELECT FROM service_price_items WHERE service_id=NEW.id AND is_primary)
  THEN RAISE EXCEPTION 'missing primary price item' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER primary_price AFTER INSERT OR UPDATE ON services
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_primary_price();

-- The referenced file type must not change after a successful attachment.
CREATE FUNCTION protect_asset_kind() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.kind<>NEW.kind THEN RAISE EXCEPTION 'immutable asset kind' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER immutable_kind BEFORE UPDATE OF kind ON media_assets
  FOR EACH ROW EXECUTE FUNCTION protect_asset_kind();

CREATE FUNCTION protect_variant_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.id<>NEW.id THEN RAISE EXCEPTION 'immutable variant id' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER immutable_id BEFORE UPDATE OF id ON media_variants
  FOR EACH ROW EXECUTE FUNCTION protect_variant_id();

ALTER TABLE branches ADD CHECK (
  NOT jsonb_path_exists(directions, '$[*] ? (@.type() != "object" || !exists(@.title) || !exists(@.text) || @.title.type() != "string" || @.text.type() != "string")')
);
ALTER TABLE services ADD CHECK (
  NOT jsonb_path_exists(indications, '$[*] ? (@.type() != "string")')
  AND NOT jsonb_path_exists(contraindications, '$[*] ? (@.type() != "string")')
  AND NOT jsonb_path_exists(details, '$[*] ? (@.type() != "object" || !exists(@.title) || !exists(@.paragraphs) || @.title.type() != "string" || @.paragraphs.type() != "array")')
  AND NOT jsonb_path_exists(details, '$[*].paragraphs[*] ? (@.type() != "string")')
);
