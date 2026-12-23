-- Up Migration
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 250),
  position integer NOT NULL CHECK (position BETWEEN 0 AND 99999),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','hidden','published')),
  image_id uuid NOT NULL REFERENCES media_assets(id),
  amount bigint CHECK (amount BETWEEN 0 AND 9007199254740991),
  url text CHECK (length(url) <= 2048 AND url ~ '^https?://')
);
CREATE INDEX ON products(image_id);
CREATE TRIGGER revision BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION maintain_revision();
CREATE TRIGGER check_image_id BEFORE INSERT OR UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION check_media_ref('image_id','image');
GRANT SELECT, INSERT, UPDATE, DELETE ON products TO goddess_app;

-- Extend the media lifecycle from 1797465604000 to both new references.
CREATE TRIGGER expiry_image_id AFTER INSERT OR UPDATE OF image_id OR DELETE ON products
  FOR EACH ROW EXECUTE FUNCTION sync_media_expiry('image_id');
CREATE TRIGGER expiry_asset_id AFTER INSERT OR UPDATE OF asset_id OR DELETE ON specialist_diplomas
  FOR EACH ROW EXECUTE FUNCTION sync_media_expiry('asset_id');
DO $$
DECLARE checks text;
BEGIN
  SELECT string_agg(format('EXISTS (SELECT FROM %s WHERE %I=$1)', c.conrelid::regclass, a.attname), ' OR '
    ORDER BY c.conrelid, a.attname) INTO checks
  FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
  WHERE c.contype='f' AND c.confrelid='media_assets'::regclass AND c.conrelid<>'media_variants'::regclass;
  EXECUTE format('CREATE OR REPLACE FUNCTION media_in_use(uuid) RETURNS boolean LANGUAGE sql VOLATILE AS %L',
    'SELECT '||checks);
END $$;
