import type { PoolClient } from 'pg'
import { z } from 'zod'
import { fillsFrame, maxZoom } from '../../../../shared/work-frame.mjs'
import { ContentError } from '../../content-errors.js'
import { recordChange } from '../../db/audit.js'
import type { Actor } from '../media/uploads.js'

const sides = ['before', 'after'] as const
const photo = z.strictObject({
  assetId: z.uuid().toLowerCase(),
  transform: z.strictObject({
    scale: z.number().min(1).max(maxZoom), rotation: z.number().min(-180).max(180),
    offsetX: z.number(), offsetY: z.number(),
  }),
}).nullish()
export const status = z.enum(['draft', 'published', 'hidden'])
export const fields = z.strictObject({
  title: z.string().trim().min(1).max(120), description: z.string().trim().max(2000).default(''),
  categoryId: z.uuid().nullable().default(null),
  serviceIds: z.array(z.uuid().toLowerCase()).max(300).refine(ids => new Set(ids).size === ids.length).default([]),
  position: z.int().min(0).max(99999).default(0), status: status.optional(),
  before: photo, after: photo,
})

const categories = `WITH RECURSIVE visible AS (
  SELECT id FROM service_categories WHERE parent_id IS NULL AND status='published'
  UNION ALL SELECT c.id FROM service_categories c JOIN visible p ON p.id=c.parent_id WHERE c.status='published'
)`

type Filter = { id?: string; categoryId?: string; serviceId?: string; q?: string; status?: string }
export async function readWorks(db: PoolClient, admin: boolean, filter: Filter = {}) {
  const { rows } = await db.query(`${categories}
    SELECT w.id,w.title,w.description,w.category_id AS "categoryId",c.title AS category,
      links.names AS service,
      ${admin ? `w.status,w.position,w.revision,w.created_at AS "createdAt",w.updated_at AS "updatedAt",
        links.ids AS "serviceIds",` : ''}
      photos.pair->'before' AS before,photos.pair->'after' AS after
    FROM works w LEFT JOIN service_categories c ON w.category_id=c.id
    CROSS JOIN LATERAL (
      SELECT coalesce(array_agg(s.id ORDER BY l.position), '{}') AS ids,
        coalesce(string_agg(s.title, ', ' ORDER BY l.position),'') AS names
      FROM work_services l JOIN services s ON s.id=l.service_id
      WHERE l.work_id=w.id AND ($1 OR (s.status='published' AND s.category_id IN (SELECT id FROM visible)))
    ) links
    CROSS JOIN LATERAL (
      SELECT jsonb_object_agg(p.side,jsonb_build_object('transform',p.transform) ||
        CASE WHEN $1 THEN jsonb_build_object('asset',jsonb_build_object('id',p.asset_id,'width',v.width,'height',v.height))
        ELSE jsonb_build_object('width',v.width,'height',v.height,
          'src','/api/v1/media/works/'||w.id||'/'||p.asset_id||'/work-preview/'||p.preview_recipe||'.webp') END) AS pair
      FROM work_photos p JOIN media_variants v ON v.asset_id=p.asset_id AND v.profile=p.preview_profile AND v.recipe=p.preview_recipe
      JOIN media_assets a ON a.id=p.asset_id AND a.state='ready' WHERE p.work_id=w.id
    ) photos
    WHERE ($1 OR (w.status='published' AND w.category_id IN (SELECT id FROM visible)
      AND cardinality(links.ids)>0 AND photos.pair ?& ARRAY['before','after']))
      AND ($2::uuid IS NULL OR w.id=$2) AND ($3::uuid IS NULL OR w.category_id=$3)
      AND ($4::uuid IS NULL OR $4=ANY(links.ids)) AND ($5::text IS NULL OR w.status=$5)
      AND ($6::text IS NULL OR strpos(lower(concat_ws(' ',w.title,w.description,c.title,links.names)),lower($6))>0)
    ORDER BY w.position,w.created_at DESC,w.id`,
  [admin, filter.id, filter.categoryId, filter.serviceId, filter.status, filter.q])
  return rows
}

function invalid(message: string): never {
  throw new ContentError(422, 'VALIDATION_FAILED', message)
}

export async function checkPublication(db: PoolClient, work: z.output<typeof fields>) {
  if (!work.before || !work.after) invalid('Для публикации нужны обе фотографии.')
  if (!work.categoryId || !work.serviceIds.length) invalid('Выберите категорию и услугу.')
  const visible = await db.query(`${categories} SELECT FROM services
    WHERE id=ANY($1::uuid[]) AND status='published' AND category_id IN (SELECT id FROM visible)
      AND $2 IN (SELECT id FROM visible)`, [work.serviceIds, work.categoryId])
  if (!visible.rowCount) invalid('Выберите опубликованные категорию и услугу.')
}

export async function saveWork(db: PoolClient, id: string, data: z.output<typeof fields>, actor: Actor,
  current?: { revision: string; status: string }, before?: import('../../db/history-fields.js').Comparison) {
  const state = data.status ?? current?.status ?? 'draft'
  if (state === 'published') await checkPublication(db, data)
  if (data.before && data.before.assetId === data.after?.assetId) invalid('Выберите разные фотографии.')
  for (const side of sides) {
    const item = data[side]
    if (!item) continue
    const { rows: [size] } = await db.query(
      `SELECT v.width,v.height FROM media_assets a JOIN media_variants v ON v.asset_id=a.id
       WHERE a.id=$1 AND a.state='ready' AND v.profile='work-preview' AND v.recipe=1
       AND EXISTS (SELECT FROM media_variants WHERE asset_id=a.id AND profile='thumb' AND recipe=1)
       AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS
         (SELECT FROM work_photos WHERE work_id=$3 AND asset_id=a.id)) FOR UPDATE OF a`,
      [item.assetId, actor.telegramId, id])
    if (!size) invalid('Фотография недоступна. Загрузите её заново.')
    if (!fillsFrame(size, item.transform)) invalid('Фотография должна заполнить весь кадр.')
  }
  const args = [id, data.title, data.description, data.categoryId, data.position, state]
  if (current) {
    await db.query(`UPDATE works SET title=$2,description=$3,category_id=$4,position=$5,status=$6,
      published_at=CASE WHEN $6='published' THEN coalesce(published_at,now()) END WHERE id=$1`, args)
    await db.query('DELETE FROM work_services WHERE work_id=$1', [id])
    await db.query('DELETE FROM work_photos WHERE work_id=$1', [id])
  } else {
    await db.query(`INSERT INTO works(id,title,description,category_id,position,status,published_at)
      VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $6='published' THEN now() END)`, args)
  }
  await db.query(`INSERT INTO work_services(work_id,service_id,position)
    SELECT $1,id,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`, [id, data.serviceIds])
  for (const side of sides) {
    const item = data[side]
    if (item) await db.query(`INSERT INTO work_photos(work_id,side,asset_id,preview_recipe,transform)
      VALUES($1,$2,$3,1,$4)`, [id, side, item.assetId, item.transform])
  }
  const [work] = await readWorks(db, true, { id })
  await recordChange(db, { before, ...actor, action: current ? 'works.update' : 'works.create', entity: 'works',
    entityId: id, oldRevision: current?.revision, newRevision: work.revision, fields: Object.keys(data) })
  return work
}
