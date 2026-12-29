import type { PoolClient } from 'pg'
import { priceIndex, type PriceCategory, type Rate, type Selection } from './selection.js'

export const visiblePriceCategories = `price_tree AS (
  SELECT id FROM price_categories WHERE parent_id IS NULL AND status='published'
  UNION ALL SELECT c.id FROM price_categories c JOIN price_tree p ON p.id=c.parent_id WHERE c.status='published'
)`

// Category media is public only while the branch has a published item.
export const populatedPriceCategories = `${visiblePriceCategories}, populated AS (
  SELECT pc.category_id AS id FROM price_item_categories pc JOIN price_items i ON i.id=pc.price_item_id
  WHERE i.status='published' AND pc.category_id IN (SELECT id FROM price_tree)
  UNION SELECT c.parent_id FROM price_categories c JOIN populated p ON c.id=p.id WHERE c.parent_id IS NOT NULL
)`

export const serviceSelectionFields = `
  s.show_price AS "showPrice",
  ARRAY(SELECT price_item_id FROM service_price_items WHERE service_id=s.id
    ORDER BY position,price_item_id) AS "priceItemIds",
  ARRAY(SELECT category_id FROM service_price_categories WHERE service_id=s.id
    ORDER BY position,category_id) AS "priceCategoryIds"`

type Category = PriceCategory & {
  title: string
  status?: string
  revision?: string
  image?: string | null
  imageId?: string | null
}
type Item = Rate & {
  title: string
  description: string
  medicalCode: string
  durationMin: number | null
  isNew: boolean
  position: number
  options: { amount: number; oldAmount: number | null; amountMax: number | null; label: string }[]
  image?: string | null
  imageId?: string | null
  status?: string
  revision?: string
  serviceIds?: string[]
}

// Older uploads have only the processed image. Never serve originals.
function thumbnail(owner: 'prices' | 'price-categories') {
  const alias = owner === 'prices' ? 'i' : 'c'
  return `(SELECT '/api/v1/media/${owner}/'||${alias}.id||'/'||a.id||'/'||v.profile||'/1.webp'
    FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
    WHERE a.id=${alias}.image_id AND a.state='ready' AND a.kind='image'
      AND v.profile IN ('image','thumb') AND v.recipe=1 AND v.mime='image/webp'
    ORDER BY (v.profile='thumb') DESC LIMIT 1)`
}

async function categories(db: PoolClient, admin: boolean, withImages = true) {
  const image = withImages
    ? `,CASE WHEN c.id IN (SELECT id FROM populated) THEN ${thumbnail('price-categories')} END AS image`
    : ''
  return (await db.query<Category>(
    `WITH RECURSIVE ${withImages ? populatedPriceCategories : visiblePriceCategories}
     SELECT c.id,c.title,c.parent_id AS "parentId",c.position${image}
       ${admin ? ',c.status,c.revision,c.image_id AS "imageId"' : ''}
     FROM price_categories c ${admin ? '' : 'WHERE c.id IN (SELECT id FROM price_tree)'}`,
  )).rows
}

const placementQuery = `LEFT JOIN (
  SELECT price_item_id, jsonb_agg(jsonb_build_object('categoryId',category_id,'position',position)
    ORDER BY position,category_id) AS placements
  FROM price_item_categories WHERE category_id=ANY($1::uuid[]) GROUP BY price_item_id
) links ON links.price_item_id=i.id`

// Catalogue responses need a summary, not descriptions, imagery or option
// labels. One minimum per item is sufficient because only fixed prices can
// produce an exact service price, and they always have exactly one option.
export async function publishedRates(db: PoolClient) {
  const groups = await categories(db, false, false)
  const { rows } = await db.query<Rate & { medicalCode: string }>(
    `SELECT i.id,i.medical_code AS "medicalCode",i.price_kind AS "priceKind",links.placements,
        CASE WHEN amounts.minimum IS NULL THEN '[]'::jsonb
          ELSE jsonb_build_array(jsonb_build_object('amount',amounts.minimum)) END AS options
     FROM price_items i ${placementQuery}
     LEFT JOIN (SELECT price_item_id,min(amount) AS minimum FROM price_item_options GROUP BY price_item_id)
       amounts ON amounts.price_item_id=i.id
     WHERE i.status='published' AND links.placements IS NOT NULL`, [groups.map(g => g.id)],
  )
  return priceIndex(groups, rows)
}

export async function readPrices(db: PoolClient, admin: boolean, selection?: Selection) {
  const groups = await categories(db, admin)
  const { rows } = await db.query<Item>(
    `SELECT i.id,i.title,i.description,i.position,i.medical_code AS "medicalCode",i.duration_min AS "durationMin",
       i.is_new AS "isNew",i.price_kind AS "priceKind",coalesce(links.placements,'[]') AS placements,
       coalesce(pricing.options,'[]') AS options,
       ${admin ? `i.status,i.revision,i.image_id AS "imageId",
         ARRAY(SELECT specialist_id FROM price_item_specialists WHERE price_item_id=i.id ORDER BY position,specialist_id) AS "specialistIds"` :
         `${thumbnail('prices')} AS image`}
     FROM price_items i ${placementQuery}
     LEFT JOIN (
       SELECT price_item_id,jsonb_agg(jsonb_build_object('amount',amount,'amountMax',amount_max,
         'oldAmount',old_amount,'label',label) ORDER BY position) AS options
       FROM price_item_options GROUP BY price_item_id
     ) pricing ON pricing.price_item_id=i.id
     ${admin ? '' : "WHERE i.status='published' AND links.placements IS NOT NULL"}
     ORDER BY i.position,i.id`, [groups.map(g => g.id)],
  )
  const index = priceIndex(groups, rows)
  if (!admin) return index.list(selection)

  const services = await db.query<Selection & { id: string; cataloguePriceItemId: string | null }>(
    `SELECT s.id,s.catalogue_price_item_id AS "cataloguePriceItemId",${serviceSelectionFields} FROM services s ORDER BY s.position,s.id`,
  )
  const uses = new Map<string, string[]>()
  for (const service of services.rows) {
    // Include draft or hidden dependencies, even direct links to unplaced
    // drafts, so editors can resolve a deletion conflict before publication.
    const ids = new Set(service.priceItemIds)
    if (service.cataloguePriceItemId) ids.add(service.cataloguePriceItemId)
    for (const item of index.select(service)) ids.add(item.id)
    for (const id of ids) {
      const links = uses.get(id) ?? []
      links.push(service.id)
      uses.set(id, links)
    }
  }
  for (const row of rows) row.serviceIds = uses.get(row.id) ?? []
  return { categories: index.categories, items: rows }
}
