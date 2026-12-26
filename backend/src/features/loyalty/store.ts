import type { PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'

export type Table = 'loyalty_program' | 'loyalty_offers'
const text = z.string().trim().max(10000).regex(/^[^\0\p{Cs}]*$/u)
const required = text.min(1)
const title = required.max(500)
const imageId = z.uuid().nullable()
const program = z.strictObject({
  title, description: required, imageId,
  cards: z.array(z.strictObject({ name: title, condition: title, cashback: title })).length(3),
  referral: z.strictObject({
    period: title, label: title, title, text: required,
    registrationTitle: title.optional(), registrationTerms: required.optional(),
  }),
  details: z.array(z.strictObject({ title, text: required })).length(2),
})
const offer = z.strictObject({
  title, description: text, conditions: text.nullable(), imageId,
  position: z.int().min(0).max(99999), medicalCode: text.max(64),
  points: z.int().positive().max(2147483647).nullable(),
})

export async function save(db: PoolClient, table: Table, id: string, input: unknown,
  create: boolean, user?: string, slug = id) {
  const d = (table === 'loyalty_program' ? program : offer).parse(input)
  if (d.imageId) {
    const valid = await db.query(
      `SELECT FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
       WHERE a.id=$1 AND a.state='ready' AND a.kind='image' AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
       AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS
         (SELECT FROM ${table} WHERE id=$3 AND image_id=a.id)) FOR UPDATE OF a`,
      [d.imageId, user, id],
    )
    if (!valid.rowCount) throw new ContentError(422, 'INVALID_MEDIA', 'Проверьте доступ и готовность изображения.')
  }
  const common = [id, d.title, d.description, d.imageId]
  if ('cards' in d) {
    const args = [...common, JSON.stringify(d.cards), d.referral, JSON.stringify(d.details)]
    if (create) await db.query(
      'INSERT INTO loyalty_program(id,title,description,image_id,cards,referral,details) VALUES($1,$2,$3,$4,$5,$6,$7)', args)
    else await db.query(
      'UPDATE loyalty_program SET title=$2,description=$3,image_id=$4,cards=$5,referral=$6,details=$7 WHERE id=$1', args)
  } else {
    const args = [...common, d.conditions, d.points, d.medicalCode, d.position]
    if (create) await db.query(
      `INSERT INTO loyalty_offers(id,title,description,image_id,conditions,points,medical_code,position,slug)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [...args, slug])
    else await db.query(
      `UPDATE loyalty_offers SET title=$2,description=$3,image_id=$4,conditions=$5,points=$6,medical_code=$7,position=$8
       WHERE id=$1`, args)
  }
}

function fields(admin: boolean, owner: 'loyalty' | 'offers') {
  return admin ? 'revision,status,image_id AS "imageId"'
    : `'/api/v1/media/${owner}/'||id||'/'||image_id||'/image/1.webp' AS image`
}

export async function readProgram(db: PoolClient, admin: boolean) {
  return (await db.query(
    `SELECT id,title,description,cards,referral,details,${fields(admin, 'loyalty')}
     FROM loyalty_program WHERE $1 OR status='published'`, [admin])).rows[0] ?? null
}

export async function readOffers(db: PoolClient, admin: boolean, key?: string) {
  return (await db.query(
    `SELECT id,slug,title,description,conditions,points,medical_code AS "medicalCode",position,${fields(admin, 'offers')}
     FROM loyalty_offers WHERE ($1 OR (status='published' AND EXISTS (SELECT FROM loyalty_program WHERE status='published')))
     AND ($2::text IS NULL OR ${admin ? 'id::text' : 'slug'}=$2) ORDER BY position,id`, [admin, key])).rows
}
