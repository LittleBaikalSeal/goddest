import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'

const text = z.string().trim().max(10000).regex(/^[^\0\p{Cs}]*$/u)
const title = text.min(1).max(500)
const amount = z.int().nonnegative().nullable()
const date = z.iso.date().nullable()
const fields = z.strictObject({
  serviceIds: z.array(z.uuid().toLowerCase()).max(300).refine(ids => new Set(ids).size === ids.length).optional(),
  title, cardTitle: title.nullable(), description: text, amount, oldAmount: amount,
  startsOn: date, expires: date, position: z.int().min(0).max(99999),
  imageId: z.uuid().nullable(), heroImageId: z.uuid().nullable(),
})

export async function readPromotions(db: Pool | PoolClient, admin: boolean, key?: string) {
  const { rows } = await db.query(
    `SELECT ARRAY(SELECT l.service_id FROM promotion_services l JOIN services s ON s.id=l.service_id
       WHERE l.promotion_id=promotions.id AND ($1 OR s.status='published') ORDER BY l.position) AS "serviceIds",
      EXISTS (SELECT FROM promotion_services WHERE promotion_id=promotions.id) AS "hasServiceLinks",
      id,slug,title,card_title AS "cardTitle",description,amount::float8 AS amount,old_amount::float8 AS "oldAmount",
      to_char(starts_at AT TIME ZONE 'Europe/Ulyanovsk','YYYY-MM-DD') AS "startsOn",
      to_char((ends_at AT TIME ZONE 'Europe/Ulyanovsk')::date - 1,'YYYY-MM-DD') AS expires,
      ${admin ? `revision,status,position,image_id AS "imageId",hero_image_id AS "heroImageId",
        coalesce(ends_at<=now(),false) AS expired,coalesce(starts_at>now(),false) AS upcoming`
      : `combined,'/api/v1/media/promotions/'||id||'/'||image_id||'/image/1.webp' AS image,
        '/api/v1/media/promotions/'||id||'/'||coalesce(hero_image_id,image_id)||'/image/1.webp' AS "heroImage"`}
    FROM promotions
    WHERE ($1 OR (status='published' AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now())))
      AND ($2::text IS NULL OR ${admin ? 'id::text' : 'slug'}=$2)
    ORDER BY position,created_at,id`, [admin,key])
  return rows
}

function invalid(message: string): never {
  throw new ContentError(422, 'VALIDATION_FAILED', message)
}

export function checkPublication(imageId: string | null, start: string | null) {
  if (!imageId) invalid('Для публикации добавьте изображение карточки.')
  if (!start) invalid('Для публикации укажите дату начала.')
}

export async function savePromotion(db: PoolClient, id: string, input: unknown, current: { status: string } | undefined,
  user?: string, slug = id, combined = false) {
  const d = fields.parse(input)
  if (d.startsOn && d.expires && d.startsOn > d.expires) invalid('Дата окончания не может быть раньше даты начала.')
  if (d.oldAmount !== null && (d.amount === null || d.oldAmount <= d.amount))
    invalid('Старая цена должна быть больше цены по акции.')
  if (current?.status === 'published') checkPublication(d.imageId, d.startsOn)
  const images = [...new Set([d.imageId,d.heroImageId].filter(Boolean))]
  if (images.length) {
    const ready = await db.query(
      `SELECT FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
       WHERE a.id=ANY($1::uuid[]) AND a.state='ready' AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
       AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS
         (SELECT FROM promotions WHERE id=$3 AND a.id IN (image_id,hero_image_id)))
       ORDER BY a.id FOR UPDATE OF a`, [images,user,id])
    if (ready.rowCount !== images.length) invalid('Проверьте доступ и готовность изображений.')
  }
  // Both editor dates are inclusive. Storage uses the exclusive next local midnight.
  const start = "($9::date)::timestamp AT TIME ZONE 'Europe/Ulyanovsk'"
  const end = "($10::date + 1)::timestamp AT TIME ZONE 'Europe/Ulyanovsk'"
  const args = [id,d.title,d.cardTitle,d.description,d.imageId,d.heroImageId,d.amount,d.oldAmount,d.startsOn,d.expires,d.position]
  if (current) {
    await db.query(`UPDATE promotions SET title=$2,card_title=$3,description=$4,image_id=$5,hero_image_id=$6,
      amount=$7,old_amount=$8,starts_at=${start},ends_at=${end},position=$11 WHERE id=$1`,args)
  } else {
    await db.query(`INSERT INTO promotions(id,title,card_title,description,image_id,hero_image_id,amount,old_amount,
      starts_at,ends_at,position,slug,combined) VALUES($1,$2,$3,$4,$5,$6,$7,$8,${start},${end},$11,$12,$13)`,
    [...args,slug,combined])
  }
  if (d.serviceIds !== undefined) {
    const services = await db.query('SELECT id FROM services WHERE id=ANY($1::uuid[]) ORDER BY id FOR KEY SHARE',
      [d.serviceIds])
    if (services.rowCount !== d.serviceIds.length) invalid('Проверьте выбранные услуги.')
    await db.query('DELETE FROM promotion_services WHERE promotion_id=$1',[id])
    await db.query(`INSERT INTO promotion_services(promotion_id,service_id,position)
      SELECT $1,id,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`,[id,d.serviceIds])
  }
}
