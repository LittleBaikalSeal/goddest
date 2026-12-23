import type { PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'

export const tables = {
  'service-categories': 'service_categories',
  services: 'services',
} as const
export type Resource = keyof typeof tables
const text = z
  .string()
  .trim()
  .max(10000)
  .regex(/^[^\0\p{Cs}]*$/u)
const name = text.min(1).max(500)
const position = z.int().min(0).max(99999)
const common = { title: name, position }
const ids = z
  .array(z.uuid().toLowerCase())
  .max(300)
  .refine((a) => a.length === new Set(a).size)
const category = z.strictObject({ ...common, parentId: z.uuid().nullable() })
const service = z
  .strictObject({
    ...common,
    categoryId: z.uuid(),
    amount: z.int().nonnegative().nullable(),
    oldAmount: z.int().nonnegative().nullable(),
    medicalCode: text.max(64),
    cardTitle: text.max(500),
    summary: text,
    description: text,
    characteristics: z.array(z.strictObject({ name: name.max(80), value: name.max(200) })).max(8).optional(),
    cardImageId: z.uuid().nullable(),
    heroImageId: z.uuid().nullable(),
    details: z.array(z.strictObject({ title: name, paragraphs: z.array(text.min(1)).min(1) })).max(50),
    specialistIds: ids,
  })
  .refine((d) => d.oldAmount === null || (d.amount !== null && d.oldAmount > d.amount))

export async function save(
  db: PoolClient,
  key: Resource,
  id: string,
  input: unknown,
  create: boolean,
  user?: string,
  slug = id,
) {
  const table = tables[key]
  if (key === 'services') {
    const d = service.parse(input)
    for (const asset of new Set([d.cardImageId, d.heroImageId])) {
      if (!asset) continue
      const valid = await db.query(
        `SELECT FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
        WHERE a.id=$1 AND a.state='ready' AND a.kind='image' AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
        AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS
          (SELECT FROM services WHERE id=$3 AND a.id IN (card_image_id,hero_image_id))) FOR UPDATE OF a`,
        [asset, user, id],
      )
      if (!valid.rowCount) throw new ContentError(422, 'INVALID_MEDIA', 'Проверьте доступ и готовность изображения.')
    }
    const args = [
      id,
      d.title,
      d.position,
      d.categoryId,
      d.amount,
      d.cardTitle,
      d.summary,
      d.description,
      d.cardImageId,
      d.heroImageId,
      JSON.stringify(d.details),
      d.medicalCode,
      d.oldAmount,
      JSON.stringify(d.characteristics),
    ]
    if (create)
      await db.query(
        `INSERT INTO services(id,title,position,category_id,amount,card_title,summary,description,
      card_image_id,hero_image_id,details,medical_code,old_amount,characteristics,slug) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,coalesce($14::jsonb,'[]'),$15)`,
        [...args, slug],
      )
    else
      await db.query(
        `UPDATE services SET title=$2,position=$3,category_id=$4,amount=$5,card_title=$6,summary=$7,
      description=$8,card_image_id=$9,hero_image_id=$10,details=$11,medical_code=$12,old_amount=$13,
      characteristics=coalesce($14::jsonb,characteristics) WHERE id=$1`,
        args,
      )
    await db.query('DELETE FROM service_specialists WHERE service_id=$1', [id])
    await db.query(
      `INSERT INTO service_specialists(service_id,specialist_id,position)
      SELECT $1,x,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(x,n)`,
      [id, d.specialistIds],
    )
  } else {
    const d = category.parse(input)
    if (create)
      await db.query(`INSERT INTO ${table}(id,title,position,parent_id,slug) VALUES($1,$2,$3,$4,$5)`, [
        id,
        d.title,
        d.position,
        d.parentId,
        slug,
      ])
    else
      await db.query(`UPDATE ${table} SET title=$2,position=$3,parent_id=$4 WHERE id=$1`, [
        id,
        d.title,
        d.position,
        d.parentId,
      ])
  }
}

// Read the catalogue in one snapshot. A hidden ancestor removes the whole subtree.
export async function catalogue(db: PoolClient, admin: boolean) {
  const state = admin ? ',status,revision' : ''
  const groups = (
    await db.query(
      `WITH RECURSIVE tree AS (
      SELECT * FROM service_categories WHERE parent_id IS NULL AND ($1 OR status='published')
      UNION ALL SELECT c.* FROM service_categories c JOIN tree p ON p.id=c.parent_id WHERE $1 OR c.status='published')
      SELECT id,title,position,parent_id AS "parentId",slug${state} FROM tree ORDER BY position,title,id`,
      [admin],
    )
  ).rows
  const services = (
    await db.query(
      `SELECT id,slug,title,position,category_id AS "categoryId",coalesce(card_title,'') AS "cardTitle",
    summary,description,details,characteristics,amount::float8,old_amount::float8 AS "oldAmount",medical_code AS "medicalCode",
    EXISTS (SELECT FROM media_assets a WHERE a.id=s.hero_image_id AND a.uploader_id IS NULL
      AND a.original_name IN ('consultation-pair.webp','acne-treatment.webp','trichology-detail.webp')) AS "defaultHero",
    ARRAY(SELECT l.specialist_id FROM service_specialists l JOIN specialists t ON t.id=l.specialist_id
      WHERE l.service_id=s.id AND ($1 OR t.status='published') ORDER BY l.position) AS "specialistIds",
    ARRAY(SELECT DISTINCT b.id FROM service_specialists l JOIN specialists t ON t.id=l.specialist_id
      JOIN specialist_branches sb ON sb.specialist_id=t.id JOIN branches b ON b.id=sb.branch_id
      WHERE l.service_id=s.id AND ($1 OR (t.status='published' AND b.status='published'))) AS "branchIds",
    ${
      admin
        ? 'card_image_id AS "cardImageId",hero_image_id AS "heroImageId"'
        : `'/api/v1/media/services/'||id||'/'||card_image_id||'/image/1.webp' AS "cardImage",
     '/api/v1/media/services/'||id||'/'||hero_image_id||'/image/1.webp' AS "heroImage",
     EXISTS (SELECT FROM media_assets a WHERE a.id=s.hero_image_id AND a.uploader_id IS NULL
       AND a.original_name='consultation-pair.webp') AS "pairedPortraits"`
    }${state}
    FROM services s WHERE $1 OR (status='published' AND category_id=ANY($2::uuid[]))
    ORDER BY position,title,id`,
      [admin, groups.map((x) => x.id)],
    )
  ).rows
  return { 'service-categories': groups, services }
}
