-- Up Migration
-- Only the reviewed legacy records may be retired. Never infer type from menu
-- membership, title, price or the number of records on the target installation.
LOCK TABLE services,service_categories,works,service_specialists,specialists,
  service_price_items,service_price_categories,price_items,price_categories,price_item_categories,
  article_services,service_videos,equipment_services,review_services,promotion_services,work_services
  IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE retirement(slug text PRIMARY KEY, target text, fingerprint text);
INSERT INTO retirement VALUES
  ('565ef20f-95bb-4472-8858-5799a8ea7c12','aesthetics','203005fbfaf490c6290bb9d2c30084f93898879f061aecff122122e5222d2577'),
  ('8af6cb80-f2de-4141-a4ab-4445e70ea03e','aesthetics','e361159ff9ba5b2d9ba5189dad8038913b3924895ea26ebb55af4fa1b25a2555'),
  ('cosmetologist','consultations','e9467b2a19bff75c5b018b1473b1e7721d8b67d29f363de4c3c0b49c97d11fe6'),
  ('cosmetologist-integrative','consultations','422d3c34ddae9b9a14d080e68ca3861cf8a9d22b5cb5d5c77a92b61f1f25f754'),
  ('dd0fede8-acfe-448f-9dc6-1ab6bb02a74c','aesthetics','cf1cf6ecedd7654e066653c79db326fe87682853193261cadabb5bc874680147'),
  ('expert','consultations','7bbf938591be1ff8b0956ef2de0e6417f27a4bbb1cad744df9147a1bf9f51a1d'),
  ('follow-up','consultations','c326dc66e2b0ba91bdb348cdbb1689b4f95f077287c82b174ad81dd1c58b9811'),
  ('follow-up-yakubovskaya','consultations','bb277d81913edb77be73e07c501e2e8cbc87be05d800b19dbbf5da38eb253b31'),
  ('initial','consultations','eb28ea34a79b13ccd0f55c0641ebb557fe16f6cf0b9ad4b52d70d7cc6085c454'),
  ('initial-yakubovskaya','consultations','cb4821529355ba33aff38ad60c7a275bffaeaebbee4a9fe0c1ff4e7ef429799a'),
  ('integrative','consultations','cacaa1e8644f4277f151022a1169a13d11d32672f69d75a0683c221b33283d41'),
  ('massage','consultations','d207d5c04dcbeb50f1ee5e2b64b766eefa12105d96f75d526c315fb9fe8c9029'),
  ('online-integrative','consultations','1dea86186dcf3db576ca0988cb4d7f56e7fff82b8b9bc9909e1126924ab7d760');

DO $$
DECLARE changed text;
BEGIN
  IF EXISTS (SELECT FROM retirement JOIN services USING(slug)) THEN
    WITH actual AS (
SELECT s.slug,encode(sha256(convert_to(jsonb_build_array(
    to_jsonb(s) - ARRAY['id','category_id','revision','created_at','updated_at','published_at','hero_image_id','card_image_id'],
    (SELECT encode(sha256,'hex') FROM media_assets WHERE id=s.hero_image_id),
    (SELECT encode(sha256,'hex') FROM media_assets WHERE id=s.card_image_id),
    (SELECT jsonb_agg(ARRAY[t.surname,t.given] ORDER BY l.position,t.surname,t.given)
       FROM service_specialists l JOIN specialists t ON t.id=l.specialist_id WHERE l.service_id=s.id)
  )::text,'UTF8')),'hex') AS fingerprint
FROM services s

    )
    SELECT string_agg(r.slug,', ') INTO changed FROM retirement r
      LEFT JOIN actual a USING(slug) WHERE a.fingerprint IS DISTINCT FROM r.fingerprint;
    IF changed IS NOT NULL THEN
      RAISE EXCEPTION 'Missing or edited legacy pages, review before transfer: %', changed;
    END IF;
    IF EXISTS (SELECT FROM services WHERE slug='consultations' AND catalogue_position IS NOT NULL)
       OR EXISTS (SELECT FROM retirement JOIN services s USING(slug)
         WHERE EXISTS (SELECT FROM service_price_categories WHERE service_id=s.id)
           OR EXISTS (SELECT FROM article_services WHERE service_id=s.id)
           OR EXISTS (SELECT FROM service_videos WHERE service_id=s.id)
           OR (SELECT count(*) FROM service_price_items WHERE service_id=s.id)<>1)
    THEN RAISE EXCEPTION 'Conflicting slide or new dependencies on retired pages'; END IF;
  END IF;
  -- The remaining inbound FKs are restrictive. Do not silently expose anything
  -- that used to be hidden by an ancestor.
  IF EXISTS (WITH RECURSIVE visible AS (
    SELECT id FROM service_categories WHERE status='published' AND parent_id IS NULL
    UNION ALL SELECT c.id FROM service_categories c JOIN visible p ON c.parent_id=p.id WHERE c.status='published'
  ) SELECT FROM works WHERE status='published' AND category_id NOT IN (SELECT id FROM visible))
  THEN RAISE EXCEPTION 'Review published works in hidden categories'; END IF;
END $$;

-- Snapshot without application grants. Retain the old category column read-only
-- by convention on existing pages so no unrelated page needs rewriting.
CREATE TABLE retired_services AS
  SELECT s.id,to_jsonb(s) AS page,to_jsonb(p) AS price_link,
    ARRAY(SELECT to_jsonb(l) FROM service_specialists l WHERE l.service_id=s.id ORDER BY position) AS people
  FROM services s JOIN retirement USING(slug) JOIN service_price_items p ON p.service_id=s.id;
ALTER TABLE retired_services ADD PRIMARY KEY(id);
CREATE TABLE retired_service_media(asset_id uuid PRIMARY KEY REFERENCES media_assets ON DELETE RESTRICT);
GRANT SELECT ON retired_service_media TO goddess_app;
CREATE TRIGGER expiry_asset_id AFTER INSERT OR UPDATE OF asset_id OR DELETE ON retired_service_media
  FOR EACH ROW EXECUTE FUNCTION sync_media_expiry('asset_id');
INSERT INTO retired_service_media
  SELECT hero_image_id FROM services JOIN retirement USING(slug) WHERE hero_image_id IS NOT NULL
  UNION SELECT card_image_id FROM services JOIN retirement USING(slug) WHERE card_image_id IS NOT NULL;

CREATE TABLE service_redirects(
  slug text PRIMARY KEY, service_id uuid NOT NULL REFERENCES services ON DELETE RESTRICT,
  price_item_id uuid NOT NULL REFERENCES price_items ON DELETE RESTRICT
);
CREATE INDEX ON service_redirects(service_id);
CREATE INDEX ON service_redirects(price_item_id);
GRANT SELECT ON service_redirects TO goddess_app;
-- Match the existing published item, including inherited placements. Do not
-- copy any amount, code, duration, option or price-category assignment.
WITH RECURSIVE visible AS (
  SELECT id FROM price_categories WHERE parent_id IS NULL AND status='published'
  UNION ALL SELECT c.id FROM price_categories c JOIN visible p ON p.id=c.parent_id WHERE c.status='published'
), covered AS (
  SELECT service_id,category_id FROM service_price_categories
  UNION SELECT p.service_id,c.id FROM covered p JOIN price_categories c ON c.parent_id=p.category_id
)
INSERT INTO service_redirects
  SELECT r.slug,t.id,i.id FROM retirement r JOIN services s ON s.slug=r.slug
  JOIN services t ON t.slug=r.target AND t.status='published'
  JOIN service_price_items p ON p.service_id=s.id
  JOIN price_items i ON i.id=p.price_item_id AND i.source_key='service:'||s.slug AND i.status='published'
  WHERE EXISTS (SELECT FROM price_item_categories pc JOIN visible v ON v.id=pc.category_id
    WHERE pc.price_item_id=i.id AND (EXISTS (SELECT FROM covered c WHERE c.category_id=v.id AND c.service_id=t.id)
      OR EXISTS (SELECT FROM service_price_items l WHERE l.price_item_id=i.id AND l.service_id=t.id)));
DO $$ BEGIN
  IF (SELECT count(*) FROM service_redirects)<>(SELECT count(*) FROM retired_services)
    THEN RAISE EXCEPTION 'Target page does not include published price item'; END IF;
END $$;

CREATE TABLE price_item_specialists (
  price_item_id uuid NOT NULL REFERENCES price_items ON DELETE CASCADE,
  specialist_id uuid NOT NULL REFERENCES specialists ON DELETE RESTRICT,
  position integer NOT NULL CHECK(position>=0),
  PRIMARY KEY(price_item_id,specialist_id)
);
CREATE INDEX ON price_item_specialists(specialist_id);
GRANT SELECT, INSERT, DELETE ON price_item_specialists TO goddess_app;
INSERT INTO price_item_specialists
  SELECT p.price_item_id,l.specialist_id,l.position FROM retired_services a
    JOIN service_price_items p ON p.service_id=a.id JOIN service_specialists l ON l.service_id=a.id;
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON price_item_specialists
  FOR EACH ROW EXECUTE FUNCTION touch_owner('price_items','price_item_id');

CREATE TABLE work_categories (
  id uuid PRIMARY KEY, title text NOT NULL, position integer NOT NULL
);
INSERT INTO work_categories SELECT id,title,position FROM service_categories;
GRANT SELECT ON work_categories TO goddess_app;
ALTER TABLE works DROP CONSTRAINT works_category_id_fkey, DROP CONSTRAINT works_check1,
  ADD FOREIGN KEY(category_id) REFERENCES work_categories ON DELETE RESTRICT;
CREATE OR REPLACE FUNCTION check_work() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM works WHERE id=NEW.id AND status='published')
    AND (SELECT count(*) FROM work_photos WHERE work_id=NEW.id)<>2
  THEN RAISE EXCEPTION 'published work requires a pair' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;

ALTER TABLE services RENAME COLUMN category_id TO legacy_category_id;
ALTER TABLE services ALTER COLUMN legacy_category_id DROP NOT NULL,
  ADD COLUMN catalogue_price_item_id uuid REFERENCES price_items ON DELETE RESTRICT,
  ADD COLUMN catalogue_title text NOT NULL DEFAULT '',
  ADD COLUMN catalogue_image_id uuid REFERENCES media_assets ON DELETE RESTRICT;
CREATE INDEX ON services(catalogue_image_id);
CREATE INDEX ON services(catalogue_price_item_id);
CREATE TRIGGER check_catalogue_image_id BEFORE INSERT OR UPDATE OF catalogue_image_id ON services
  FOR EACH ROW EXECUTE FUNCTION check_media_ref('catalogue_image_id','image');
CREATE TRIGGER expiry_catalogue_image_id AFTER INSERT OR UPDATE OF catalogue_image_id OR DELETE ON services
  FOR EACH ROW EXECUTE FUNCTION sync_media_expiry('catalogue_image_id');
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

-- Keep the publication boundary when upgrading an installation with hidden ancestors.
CREATE TABLE legacy_hidden_pages AS
  WITH RECURSIVE visible AS (
    SELECT id FROM service_categories WHERE status='published' AND parent_id IS NULL
    UNION ALL SELECT c.id FROM service_categories c JOIN visible p ON c.parent_id=p.id WHERE c.status='published'
  ) SELECT id,published_at FROM services WHERE status='published' AND legacy_category_id NOT IN (SELECT id FROM visible);
DO $$ BEGIN
  IF EXISTS (SELECT FROM legacy_hidden_pages h JOIN service_redirects r ON r.service_id=h.id)
    OR EXISTS (SELECT FROM legacy_hidden_pages JOIN retired_services USING(id))
    THEN RAISE EXCEPTION 'Retirement or redirect includes a hidden page'; END IF;
END $$;
UPDATE services SET status='hidden',published_at=NULL WHERE id IN (SELECT id FROM legacy_hidden_pages);
UPDATE services t SET catalogue_position=s.catalogue_position,catalogue_price_item_id=r.price_item_id,
    catalogue_title=coalesce(nullif(s.card_title,''),s.title),catalogue_image_id=s.hero_image_id
  FROM service_redirects r JOIN services s USING(slug)
  WHERE t.id=r.service_id AND s.catalogue_position IS NOT NULL;
DELETE FROM services WHERE id IN (SELECT id FROM retired_services);
DROP TABLE retirement;
REVOKE INSERT,UPDATE,DELETE ON service_categories FROM goddess_app;

-- Down Migration
LOCK TABLE services,works,price_item_specialists,service_redirects,work_categories IN ACCESS EXCLUSIVE MODE;
-- Stop before discarding any post-release settings which have no old equivalent.
DO $$ BEGIN
  IF EXISTS (SELECT FROM services WHERE legacy_category_id IS NULL)
    OR EXISTS (SELECT FROM works w WHERE status='published' AND (category_id IS NULL
      OR NOT EXISTS (SELECT FROM work_services l WHERE l.work_id=w.id)))
    OR EXISTS (SELECT FROM legacy_hidden_pages h LEFT JOIN services s ON s.id=h.id WHERE s.status IS DISTINCT FROM 'hidden')
    OR EXISTS (SELECT FROM services s LEFT JOIN (
      SELECT r.service_id,r.price_item_id,a.page FROM service_redirects r
        JOIN retired_services a ON a.page->>'slug'=r.slug WHERE a.page->>'catalogue_position' IS NOT NULL
      ) p ON p.service_id=s.id WHERE
        s.catalogue_price_item_id IS DISTINCT FROM p.price_item_id
        OR s.catalogue_image_id IS DISTINCT FROM (p.page->>'hero_image_id')::uuid
        OR s.catalogue_title<>coalesce(p.page->>'card_title','')
        OR (p.service_id IS NOT NULL AND s.catalogue_position IS DISTINCT FROM (p.page->>'catalogue_position')::int))
    OR EXISTS (
      WITH expected AS (
        SELECT (price_link->>'price_item_id')::uuid,(l->>'specialist_id')::uuid,(l->>'position')::int
        FROM retired_services,unnest(people) l
      ) (TABLE expected EXCEPT TABLE price_item_specialists) UNION ALL (TABLE price_item_specialists EXCEPT TABLE expected)
    )
  THEN RAISE EXCEPTION 'Post-release changes require manual reconciliation before rollback'; END IF;
END $$;
UPDATE services SET catalogue_position=NULL WHERE catalogue_price_item_id IS NOT NULL;
UPDATE services s SET status='published',published_at=h.published_at FROM legacy_hidden_pages h WHERE h.id=s.id;
SET CONSTRAINTS ALL IMMEDIATE;
DROP TRIGGER check_catalogue_image_id ON services;
DROP TRIGGER expiry_catalogue_image_id ON services;
ALTER TABLE services DROP COLUMN catalogue_image_id, DROP COLUMN catalogue_price_item_id, DROP COLUMN catalogue_title,
  ALTER COLUMN legacy_category_id SET NOT NULL;
ALTER TABLE services RENAME COLUMN legacy_category_id TO category_id;
GRANT INSERT,UPDATE,DELETE ON service_categories TO goddess_app;
DROP TABLE service_redirects,price_item_specialists,legacy_hidden_pages;
ALTER TABLE works DROP CONSTRAINT works_category_id_fkey,
  ADD FOREIGN KEY(category_id) REFERENCES service_categories ON DELETE RESTRICT,
  ADD CONSTRAINT works_check1 CHECK(status<>'published' OR category_id IS NOT NULL);
DROP TABLE work_categories;
CREATE OR REPLACE FUNCTION check_work() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM works WHERE id=NEW.id AND status='published') AND
    ((SELECT count(*) FROM work_photos WHERE work_id=NEW.id)<>2 OR
      NOT EXISTS (SELECT FROM work_services WHERE work_id=NEW.id))
  THEN RAISE EXCEPTION 'published work requires a pair and service' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
INSERT INTO services SELECT (jsonb_populate_record(NULL::services,page)).* FROM retired_services;
INSERT INTO service_price_items SELECT (jsonb_populate_record(NULL::service_price_items,price_link)).* FROM retired_services;
INSERT INTO service_specialists SELECT (jsonb_populate_record(NULL::service_specialists,l)).* FROM retired_services,unnest(people) l;
DROP TABLE retired_services,retired_service_media;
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
