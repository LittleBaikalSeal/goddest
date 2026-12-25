-- Up Migration
-- Existing amount/old_amount are retained solely for reconciliation.
ALTER TABLE services
  ADD COLUMN show_price boolean NOT NULL DEFAULT true,
  ADD COLUMN home_position integer CHECK (home_position BETWEEN 0 AND 99999),
  ADD COLUMN catalogue_position integer CHECK (catalogue_position BETWEEN 0 AND 99999);
CREATE INDEX ON services(home_position,id) WHERE home_position IS NOT NULL;
CREATE INDEX ON services(catalogue_position,id) WHERE catalogue_position IS NOT NULL;

CREATE TABLE price_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 500),
  parent_id uuid REFERENCES price_categories(id) ON DELETE RESTRICT,
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99999),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','hidden')),
  published_at timestamptz,
  source_key text UNIQUE CHECK (btrim(source_key)<>''),
  CHECK (status<>'published' OR published_at IS NOT NULL),
  CHECK (parent_id IS DISTINCT FROM id)
);
CREATE INDEX ON price_categories(parent_id,position,id);
CREATE TRIGGER revision BEFORE UPDATE ON price_categories
  FOR EACH ROW EXECUTE FUNCTION maintain_revision();
-- AFTER also sees forward references in a multi-row INSERT.
CREATE TRIGGER no_cycles AFTER INSERT OR UPDATE OF parent_id ON price_categories
  FOR EACH ROW EXECUTE FUNCTION check_tree();

CREATE TABLE price_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 2000),
  description text NOT NULL DEFAULT '' CHECK (length(description)<=10000),
  medical_code varchar(64) NOT NULL DEFAULT '',
  duration_min integer CHECK (duration_min>0),
  image_id uuid REFERENCES media_assets(id) ON DELETE RESTRICT,
  is_new boolean NOT NULL DEFAULT false,
  price_kind text NOT NULL CHECK (price_kind IN ('fixed','from','range','alternatives','unspecified')),
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99999),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','hidden')),
  published_at timestamptz,
  source_key text UNIQUE CHECK (btrim(source_key)<>''),
  CHECK (status<>'published' OR published_at IS NOT NULL)
);
CREATE INDEX ON price_items(position,id) WHERE status='published';
CREATE INDEX ON price_items(image_id);
CREATE TRIGGER revision BEFORE UPDATE ON price_items
  FOR EACH ROW EXECUTE FUNCTION maintain_revision();

CREATE TABLE price_item_options (
  price_item_id uuid NOT NULL REFERENCES price_items(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99999),
  amount bigint NOT NULL CHECK (amount BETWEEN 0 AND 9007199254740991),
  amount_max bigint CHECK (amount_max>amount AND amount_max<=9007199254740991),
  old_amount bigint CHECK (old_amount>=amount AND old_amount<=9007199254740991),
  label text NOT NULL DEFAULT '' CHECK (length(label)<=200),
  PRIMARY KEY (price_item_id,position),
  CHECK (amount_max IS NULL OR old_amount IS NULL)
);
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON price_item_options
  FOR EACH ROW EXECUTE FUNCTION touch_owner('price_items','price_item_id');

CREATE TABLE price_item_categories (
  price_item_id uuid NOT NULL REFERENCES price_items(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES price_categories(id) ON DELETE RESTRICT,
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99999),
  PRIMARY KEY (price_item_id,category_id)
);
CREATE INDEX ON price_item_categories(category_id,position,price_item_id);
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON price_item_categories
  FOR EACH ROW EXECUTE FUNCTION touch_owner('price_items','price_item_id');

-- Re-read the final row after replacing options or placements. The child
-- triggers above also serialize edits by updating their common owner.
CREATE FUNCTION check_price() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item price_items; variants integer; ranges integer; previous integer; discounts integer;
BEGIN
  SELECT * INTO item FROM price_items WHERE id=NEW.id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT count(*), count(amount_max), count(old_amount), count(*) FILTER (WHERE old_amount>amount)
    INTO variants,ranges,previous,discounts
    FROM price_item_options WHERE price_item_id=item.id;
  IF (item.price_kind='unspecified' AND variants<>0)
    OR (item.price_kind='alternatives' AND variants<2)
    OR (item.price_kind IN ('fixed','from','range') AND variants<>1)
    OR (item.price_kind='range' AND ranges<>1)
    OR (item.price_kind<>'range' AND ranges<>0)
    -- Equal previous/current values are meaningful only beside a real discount.
    OR (previous>0 AND discounts=0)
  THEN RAISE EXCEPTION 'Invalid price options' USING ERRCODE='23514'; END IF;
  IF item.status='published' AND NOT EXISTS
    (SELECT FROM price_item_categories WHERE price_item_id=item.id)
  THEN RAISE EXCEPTION 'Published price requires a category' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER valid_price AFTER INSERT OR UPDATE ON price_items
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_price();

CREATE TABLE service_price_items (
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  price_item_id uuid NOT NULL REFERENCES price_items(id) ON DELETE RESTRICT,
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99999),
  PRIMARY KEY (service_id,price_item_id)
);
CREATE INDEX ON service_price_items(price_item_id,service_id);
CREATE INDEX ON service_price_items(service_id,position,price_item_id);
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON service_price_items
  FOR EACH ROW EXECUTE FUNCTION touch_owner('services','service_id');

CREATE TABLE service_price_categories (
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES price_categories(id) ON DELETE RESTRICT,
  position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 99999),
  PRIMARY KEY (service_id,category_id)
);
CREATE INDEX ON service_price_categories(category_id,service_id);
CREATE INDEX ON service_price_categories(service_id,position,category_id);
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON service_price_categories
  FOR EACH ROW EXECUTE FUNCTION touch_owner('services','service_id');
-- The same links can now be edited from either end. The existing trigger
-- updates equipment, this one invalidates a concurrent service editor.
CREATE TRIGGER service_revision AFTER INSERT OR UPDATE OR DELETE ON equipment_services
  FOR EACH ROW EXECUTE FUNCTION touch_owner('services','service_id');

CREATE TRIGGER check_image_id BEFORE INSERT OR UPDATE ON price_items
  FOR EACH ROW EXECUTE FUNCTION check_media_ref('image_id','image');
CREATE TRIGGER expiry_image_id AFTER INSERT OR UPDATE OF image_id OR DELETE ON price_items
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

GRANT SELECT, INSERT, UPDATE, DELETE ON price_categories,price_items,price_item_options,
  price_item_categories,service_price_items,service_price_categories TO goddess_app;
