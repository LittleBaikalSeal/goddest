import { validPriceOptions } from '../../../../shared/price-options.mjs'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'

export const priceTables = {
  'price-categories': 'price_categories',
  'price-items': 'price_items',
} as const
export type PriceResource = keyof typeof priceTables

const text = z.string().trim().max(10000).regex(/^[^\0\p{Cs}]*$/u)
const position = z.int().min(0).max(99999)
const uuid = z.uuid().toLowerCase()
const ids = z.array(uuid).max(2000).refine(values => values.length === new Set(values).size)
export const selectionFields = z.strictObject({
  showPrice: z.boolean(),
  priceCategoryIds: ids,
  priceItemIds: ids,
})
const category = z.strictObject({
  title: text.min(1).max(500), position, parentId: uuid.nullable(), imageId: uuid.nullable().optional(),
})
const amount = z.int().nonnegative()
const option = z.strictObject({
  amount,
  amountMax: amount.nullable(),
  oldAmount: amount.nullable(),
  label: text.max(200),
})
export const priceItem = z.strictObject({
  specialistIds: ids.optional(),
  title: text.min(1).max(2000),
  description: text,
  medicalCode: text.max(64),
  durationMin: z.int().positive().max(2147483647).nullable(),
  isNew: z.boolean(),
  imageId: uuid.nullable(),
  priceKind: z.enum(['fixed', 'from', 'range', 'alternatives', 'unspecified']),
  position,
  options: z.array(option).max(100),
  placements: z.array(z.strictObject({ categoryId: uuid, position })).max(500)
    .refine(rows => rows.length === new Set(rows.map(row => row.categoryId)).size, 'Категория уже выбрана.'),
}).refine(({ priceKind, options }) => validPriceOptions(priceKind, options),
  { path: ['options'], message: 'Проверьте количество вариантов, границы диапазона и скидки.' })

async function checkImage(db: PoolClient, key: PriceResource, id: string, asset: string, user?: string) {
  const valid = await db.query(
    `SELECT FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
     WHERE a.id=$1 AND a.state='ready' AND a.kind='image' AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
       AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS
         (SELECT FROM ${priceTables[key]} WHERE id=$3 AND image_id=a.id)) FOR UPDATE OF a`,
    [asset, user, id],
  )
  if (!valid.rowCount) throw new ContentError(422, 'INVALID_MEDIA', 'Проверьте доступ и готовность изображения.')
}

export async function savePrice(
  db: PoolClient, key: PriceResource, id: string, input: unknown, create: boolean, user?: string,
) {
  if (key === 'price-categories') {
    const data = category.parse(input)
    if (data.imageId) await checkImage(db, key, id, data.imageId, user)
    const args = [id, data.title, data.parentId, data.position, data.imageId]
    if (create) {
      await db.query('INSERT INTO price_categories(id,title,parent_id,position,image_id) VALUES($1,$2,$3,$4,$5)', args)
    } else {
      await db.query(
        `UPDATE price_categories SET title=$2,parent_id=$3,position=$4,
         image_id=CASE WHEN $6 THEN $5 ELSE image_id END WHERE id=$1`,
        [...args, data.imageId !== undefined],
      )
    }
    return
  }

  const item = priceItem.parse(input)
  if (item.imageId) await checkImage(db, key, id, item.imageId, user)
  await db.query(create
    ? `INSERT INTO price_items(id,title,description,position,medical_code,duration_min,is_new,image_id,price_kind)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`
    : `UPDATE price_items SET title=$2,description=$3,position=$4,medical_code=$5,duration_min=$6,
       is_new=$7,image_id=$8,price_kind=$9 WHERE id=$1`,
  [id, item.title, item.description, item.position, item.medicalCode, item.durationMin, item.isNew, item.imageId, item.priceKind])

  if (item.specialistIds !== undefined) {
    const people = await db.query('SELECT id FROM specialists WHERE id=ANY($1::uuid[]) ORDER BY id FOR KEY SHARE',
      [item.specialistIds])
    if (people.rowCount !== item.specialistIds.length)
      throw new ContentError(422, 'VALIDATION_FAILED', 'Проверьте выбранных специалистов.')
    await db.query('DELETE FROM price_item_specialists WHERE price_item_id=$1', [id])
    await db.query(`INSERT INTO price_item_specialists(price_item_id,specialist_id,position)
      SELECT $1,id,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`, [id, item.specialistIds])
  }
  if (!create) {
    await db.query('DELETE FROM price_item_options WHERE price_item_id=$1', [id])
    await db.query('DELETE FROM price_item_categories WHERE price_item_id=$1', [id])
  }
  await db.query(
    `INSERT INTO price_item_options(price_item_id,position,amount,amount_max,old_amount,label)
     SELECT $1,n-1,(o->>'amount')::bigint,(o->>'amountMax')::bigint,(o->>'oldAmount')::bigint,o->>'label'
     FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY t(o,n)`, [id, JSON.stringify(item.options)],
  )
  await db.query(
    `INSERT INTO price_item_categories(price_item_id,category_id,position)
     SELECT $1,"categoryId",position FROM jsonb_to_recordset($2::jsonb) AS p("categoryId" uuid,position integer)`,
    [id, JSON.stringify(item.placements)],
  )
}

// Direct dependencies have a restrictive FK. Also protect indirect uses
// through the item's categories, including suspended services and ancestors.
export async function checkPriceDeletion(db: PoolClient, id: string) {
  const links = await db.query(
    `WITH RECURSIVE ancestors AS (
       SELECT category_id AS id FROM price_item_categories WHERE price_item_id=$1
       UNION SELECT c.parent_id FROM price_categories c JOIN ancestors a ON a.id=c.id WHERE c.parent_id IS NOT NULL
     )
     SELECT 1 WHERE EXISTS (SELECT FROM service_price_items WHERE price_item_id=$1)
       OR EXISTS (SELECT FROM services WHERE catalogue_price_item_id=$1)
       OR EXISTS (SELECT FROM service_redirects WHERE price_item_id=$1)
       OR EXISTS (SELECT FROM service_price_categories WHERE category_id IN (SELECT id FROM ancestors))`, [id],
  )
  if (links.rowCount) throw new ContentError(409, 'IN_USE', 'Позиция используется в услугах. Снимите привязку или скройте позицию.')
}
