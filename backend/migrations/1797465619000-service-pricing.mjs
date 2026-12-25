// The original three price-only records became public pages in 1797465607000.
// On a clean install give those pages the same addresses as on the audited site.
export const initialPricePageIds = [
  '8af6cb80-f2de-4141-a4ab-4445e70ea03e',
  '565ef20f-95bb-4472-8858-5799a8ea7c12',
  'dd0fede8-acfe-448f-9dc6-1ab6bb02a74c',
]

// Also used by the one-time import into an empty installation. The page key
// identifies a reviewed mapping. Title, code and amounts are guards, not keys.
export function initialPricingSql(upgrade) {
  const [fusion, hygiene, treatment] = initialPricePageIds
  return `
UPDATE services s SET home_position=v.home, catalogue_position=v.catalogue
FROM (VALUES
  ('skin-diagnostics',0,NULL), ('hair-removal',1,NULL), ('massage-ulyanovsk',2,NULL),
  ('aesthetics',3,NULL), ('spa',4,NULL),
  ('integrative',NULL,0), ('acne',NULL,1), ('trichology',NULL,2)
) v(slug,home,catalogue)
WHERE s.slug=v.slug AND (s.card_image_id IS NOT NULL OR s.slug='integrative');

WITH RECURSIVE visible AS (
  SELECT id FROM service_categories WHERE status='published' AND parent_id IS NULL
  UNION ALL SELECT c.id FROM service_categories c JOIN visible p ON c.parent_id=p.id
    WHERE c.status='published'
), reviewed(slug,title,code,amount,previous,section,sort) AS (VALUES
  ('integrative','Интегративная лечебная консультация Якубовской М.М.','B01.008.003',600000,NULL,'consultations',0),
  ('online-integrative','Онлайн-интегративная лечебная консультация Якубовской М.М.','B01.008.003',500000,NULL,'consultations',1),
  ('expert','Интегративная лечебная консультация врача-косметолога-эксперта Бизяева Д.В., Красноярская Ю.С.','B01.008.003',350000,NULL,'consultations',2),
  ('cosmetologist-integrative','Интегративная лечебная консультация врача-косметолога','B01.008.004',250000,NULL,'consultations',3),
  ('initial-yakubovskaya','Консультация первичная по косметологии Якубовской М.М.','B01.008.003',200000,NULL,'consultations',4),
  ('follow-up-yakubovskaya','Консультация повторная по косметологии Якубовской М.М.','B01.008.003',150000,NULL,'consultations',5),
  ('initial','Консультация первичная по косметологии врача-косметолога','B01.008.003',150000,NULL,'consultations',6),
  ('follow-up','Консультация повторная по косметологии врача-косметолога','B01.008.003',100000,NULL,'consultations',7),
  ('cosmetologist','Консультация косметолога','B01.008.003',50000,NULL,'consultations',8),
  ('massage','Консультация массажиста','B01.008.003',NULL,NULL,'consultations',9),
  ('${fusion}','Absolute Fusion Line, 60 мин','А11.01.014',475000,NULL,'epigenetics',10),
  ('${hygiene}','Гигиеническая чистка Promoitaliya (Италия)','A14.01.009',450000,NULL,'cleansing',11),
  ('${treatment}','Лечебная чистка III уровня Promoitaliya (Италия)','A14.01.009',600000,850000,'cleansing',12)
), matched AS (
  SELECT s.id AS service_id,r.* FROM reviewed r JOIN services s ON s.slug=r.slug
  WHERE s.status='published' AND s.category_id IN (SELECT id FROM visible)
    AND s.title=r.title AND s.medical_code=r.code
    AND (r.section='consultations' OR s.id::text=r.slug)
    ${upgrade ? 'AND (s.amount,s.old_amount) IS NOT DISTINCT FROM (r.amount,r.previous)' : ''}
), categories AS (
  INSERT INTO price_categories(source_key,title,position,status,published_at)
  SELECT 'service:'||section,title,sort,'published',now()
  FROM (VALUES ('consultations','Консультации',0),('epigenetics','Эпигенетика',1),
    ('cleansing','Чистка лица',2)) c(section,title,sort)
  WHERE EXISTS (SELECT FROM matched m WHERE m.section=c.section)
  RETURNING id,source_key
), items AS (
  INSERT INTO price_items(source_key,title,medical_code,price_kind,position,status,published_at,is_new,duration_min)
  SELECT 'service:'||slug,title,code,CASE WHEN amount IS NULL THEN 'unspecified' ELSE 'fixed' END,
    sort,'published',now(),slug='integrative',CASE WHEN slug='${fusion}' THEN 60 END
  FROM matched RETURNING id,source_key
), options AS (
  INSERT INTO price_item_options(price_item_id,amount,old_amount)
  SELECT i.id,m.amount,m.previous FROM matched m JOIN items i ON i.source_key='service:'||m.slug
  WHERE m.amount IS NOT NULL
), placements AS (
  INSERT INTO price_item_categories(price_item_id,category_id,position)
  SELECT i.id,c.id,m.sort FROM matched m
  JOIN items i ON i.source_key='service:'||m.slug
  JOIN categories c ON c.source_key='service:'||m.section
)
INSERT INTO service_price_items(service_id,price_item_id)
SELECT m.service_id,i.id FROM matched m JOIN items i ON i.source_key='service:'||m.slug;

INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,new_revision,changes)
SELECT 'system',gen_random_uuid(),'price_categories.import','price_categories',id,revision,
  '{"fields":["title","position","status"]}'::jsonb FROM price_categories WHERE source_key LIKE 'service:%'
UNION ALL
SELECT 'system',gen_random_uuid(),'price_items.import','price_items',id,revision,
  '{"fields":["title","medicalCode","position","status","priceKind","options","placements","isNew","durationMin"]}'::jsonb
FROM price_items WHERE source_key LIKE 'service:%';
`
}

export function up(pgm) {
  // Keep the 24 page IDs, URLs, old fields, timestamps and editor revisions.
  // Both locks and trigger changes are scoped to this migration transaction.
  pgm.sql(`
    ALTER TABLE services DISABLE TRIGGER revision;
    ALTER TABLE service_price_items DISABLE TRIGGER parent_revision;
    ${initialPricingSql(true)}
    ALTER TABLE service_price_items ENABLE TRIGGER parent_revision;
    ALTER TABLE services ENABLE TRIGGER revision;

    INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,old_revision,new_revision,changes)
    SELECT 'system',gen_random_uuid(),'services.pricing','services',s.id,s.revision,s.revision,
      '{"fields":["homePosition","cataloguePosition","priceItemIds"]}'::jsonb
    FROM services s WHERE home_position IS NOT NULL OR catalogue_position IS NOT NULL
      OR EXISTS (SELECT FROM service_price_items WHERE service_id=s.id);
  `)
}
