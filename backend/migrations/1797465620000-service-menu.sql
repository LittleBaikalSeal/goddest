-- Opt in per service, independently of the home and catalogue positions.
ALTER TABLE services ADD COLUMN menu_position integer CHECK (menu_position BETWEEN 0 AND 99999);
CREATE INDEX ON services (menu_position, id) WHERE menu_position IS NOT NULL;
ALTER TABLE service_price_categories ADD COLUMN show_in_menu boolean NOT NULL DEFAULT true;

ALTER TABLE price_categories ADD COLUMN image_id uuid REFERENCES media_assets(id) ON DELETE RESTRICT;
CREATE INDEX ON price_categories (image_id);
CREATE TRIGGER check_image_id BEFORE INSERT OR UPDATE ON price_categories
  FOR EACH ROW EXECUTE FUNCTION check_media_ref('image_id','image');
CREATE TRIGGER expiry_image_id AFTER INSERT OR UPDATE OF image_id OR DELETE ON price_categories
  FOR EACH ROW EXECUTE FUNCTION sync_media_expiry('image_id');

-- Preserve every prior FK check, including products and specialist diplomas.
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
