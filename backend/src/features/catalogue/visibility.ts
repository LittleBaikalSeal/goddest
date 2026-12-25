// Service pages, card media and price thumbnails share the same ancestor check.
export const visibleServiceCategories = `categories AS (
  SELECT id FROM service_categories WHERE parent_id IS NULL AND status='published'
  UNION ALL SELECT c.id FROM service_categories c JOIN categories p ON c.parent_id=p.id WHERE c.status='published'
)`
