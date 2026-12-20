-- Up Migration
-- One owner for every displayed amount. Reject ambiguous legacy catalogues before removing anything.
LOCK TABLE services, service_categories, price_categories, price_items, service_price_items,
  price_item_categories, price_item_options IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT FROM price_categories p LEFT JOIN service_categories c ON c.slug=p.slug
    WHERE c.id IS NULL OR (c.title,c.status,c.position) IS DISTINCT FROM (p.title,p.status,p.position)
      OR p.parent_id IS NOT NULL)
    OR EXISTS (SELECT FROM price_items WHERE price_kind NOT IN ('fixed','unspecified') OR duration_min IS NOT NULL)
    OR EXISTS (SELECT FROM price_item_categories GROUP BY price_item_id HAVING count(*)>1)
  THEN RAISE EXCEPTION 'Review legacy categories, durations or non-scalar prices before migration'; END IF;
END $$;

DROP TRIGGER primary_price ON services;
DROP FUNCTION check_primary_price();
ALTER TABLE services DROP COLUMN kind, DROP COLUMN price_mode,
  ADD COLUMN medical_code varchar(64) NOT NULL DEFAULT '',
  ADD COLUMN amount bigint CHECK (amount BETWEEN 0 AND 9007199254740991),
  ADD COLUMN old_amount bigint CHECK (old_amount BETWEEN 0 AND 9007199254740991),
  ADD CHECK (old_amount IS NULL OR (amount IS NOT NULL AND old_amount>amount));

CREATE TABLE service_relations (
  service_id uuid NOT NULL REFERENCES services ON DELETE CASCADE,
  related_id uuid NOT NULL REFERENCES services ON DELETE RESTRICT,
  position integer NOT NULL CHECK (position BETWEEN 0 AND 99999),
  PRIMARY KEY(service_id,related_id), CHECK(service_id<>related_id)
);
CREATE INDEX ON service_relations(related_id);
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON service_relations
  FOR EACH ROW EXECUTE FUNCTION touch_owner('services','service_id');
GRANT SELECT, INSERT, UPDATE, DELETE ON service_relations TO goddess_app;

-- An explicitly linked, identically titled line belongs to that service. Three lines
-- on the acne page have no page of their own and retain their price UUIDs.
CREATE TABLE migration_price_owner AS
SELECT p.id AS price_id,coalesce(s.id,p.id) AS owner_id, s.id IS NULL AS standalone
FROM price_items p LEFT JOIN (
  SELECT x.id,x.title,l.price_item_id FROM service_price_items l JOIN services x ON x.id=l.service_id
) s ON s.price_item_id=p.id AND s.title=p.title;
ALTER TABLE migration_price_owner ADD PRIMARY KEY(price_id), ADD UNIQUE(owner_id);

UPDATE services s SET amount=p.amount,old_amount=p.old_amount,medical_code=coalesce(p.medical_code,'')
FROM migration_price_owner o JOIN price_items p ON p.id=o.price_id WHERE s.id=o.owner_id AND NOT o.standalone;

INSERT INTO services(id,slug,title,category_id,position,status,published_at,hero_image_id,medical_code,amount,old_amount)
SELECT p.id, p.id::text, p.title,c.id,base.last_position+row_number() OVER(ORDER BY l.position,p.id),
  p.status,p.published_at,acne.hero_image_id,coalesce(p.medical_code,''),p.amount,p.old_amount
FROM migration_price_owner o JOIN price_items p ON p.id=o.price_id
JOIN price_item_categories l ON l.price_item_id=p.id JOIN price_categories pc ON pc.id=l.category_id
JOIN service_categories c ON c.slug=pc.slug
JOIN service_price_items sp ON sp.price_item_id=p.id JOIN services acne ON acne.id=sp.service_id AND acne.slug='acne'
CROSS JOIN (SELECT coalesce(max(position),0) last_position FROM services) base WHERE o.standalone;

-- The confirmed acne fee belongs to acne itself. The discount and procedure code belong to the cleaning.
UPDATE services s SET amount=p.amount FROM service_price_items l JOIN price_items p ON p.id=l.price_item_id
WHERE s.id=l.service_id AND s.slug='acne' AND l.is_primary AND s.amount IS NULL;
INSERT INTO service_relations(service_id,related_id,position)
SELECT l.service_id,o.owner_id,l.position FROM service_price_items l JOIN migration_price_owner o ON o.price_id=l.price_item_id
WHERE l.service_id<>o.owner_id;

DO $$
BEGIN
  IF EXISTS (SELECT FROM migration_price_owner o JOIN price_items p ON o.price_id=p.id LEFT JOIN services s ON s.id=o.owner_id
    WHERE s.id IS NULL OR (s.title,s.amount,s.old_amount,s.medical_code)
    IS DISTINCT FROM (p.title,p.amount,p.old_amount,coalesce(p.medical_code,'')))
  THEN RAISE EXCEPTION 'Unmapped price, refusing to retire previous catalogue'; END IF;
END $$;
DROP TABLE migration_price_owner;
DROP TABLE service_price_items,price_item_options,price_item_categories,price_items,price_categories;
DROP FUNCTION check_price();
