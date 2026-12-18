import { defaultContacts } from '../../../../shared/contacts.mjs'
import type { Pool, PoolClient } from 'pg'
import { recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'
import type { BranchInput } from './branch-input.js'

export class BranchError extends Error {
  constructor(public status: number, public code: string, message: string,
    public details: { currentRevision?: string; fields?: Record<string, number> } = {}) { super(message) }
}
export const missingBranch = () => new BranchError(404, 'NOT_FOUND', 'Филиал не найден.')

// Read the branch and its ordered photos in a single snapshot, including after writes.
const projection = `b.id,b.slug,b.name,b.address,b.phone,b.map_url AS "mapUrl",b.map_oid AS "mapOid",
  b.latitude::float8 AS latitude,b.longitude::float8 AS longitude,b.timezone,b.hours,b.directions,b.entrance,b.position,
  COALESCE((SELECT json_agg(json_build_object('id',v.asset_id,'width',v.width,'height',v.height,
    'mime',v.mime,'url',CASE WHEN $1::boolean THEN '/api/admin/v1/media/'||v.asset_id||'/image'
    ELSE '/api/v1/media/branches/'||b.id||'/'||v.asset_id||'/image/1.webp' END) ORDER BY m.position)
    FROM branch_media m JOIN media_assets a ON a.id=m.asset_id
    JOIN media_variants v ON v.asset_id=m.asset_id AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
    WHERE m.branch_id=b.id AND a.state='ready' AND a.kind='image'), '[]') AS "interiorPhotos"`
const adminFields = `,b.revision,b.status,b.slug_locked AS "slugLocked",b.published_at AS "publishedAt",
  b.created_at AS "createdAt",b.updated_at AS "updatedAt"`

export async function readBranches(db: Pool | PoolClient, admin: boolean,
  filter: { key?: string; status?: string; q?: string } = {}) {
  const result = await db.query(`SELECT ${projection}${admin ? adminFields : ''} FROM branches b
    WHERE ($2::text IS NULL OR b.status=$2)
      AND ($3::text IS NULL OR strpos(lower(concat_ws(' ',b.name,b.address,b.phone,b.slug)),lower($3))>0)
      AND (${admin ? 'b.id=$4::uuid' : 'b.slug=$4::text'} OR $4 IS NULL)
    ORDER BY b.position,b.created_at DESC,b.id`,
  [admin, admin ? filter.status : 'published', filter.q, filter.key])
  return result.rows
}

function values(id: string, data: BranchInput) {
  return [id,data.slug,data.name,data.address,data.phone,data.mapUrl,data.mapOid,data.latitude,data.longitude,
    data.timezone,data.hours,JSON.stringify(data.directions),data.entrance,data.position]
}

export async function insertBranch(client: PoolClient, id: string, data: BranchInput) {
  await client.query(`INSERT INTO branches(id,slug,name,address,phone,map_url,map_oid,latitude,longitude,
    timezone,hours,directions,entrance,position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
  values(id, data))
}

async function replaceGallery(client: PoolClient, id: string, ids: string[], telegramId?: string) {
  // Lock both sets in UUID order, including photos about to be detached.
  const assets = await client.query(`SELECT a.id, a.kind='image' AND a.state='ready'
    AND (a.uploader_id IS NOT DISTINCT FROM $3 OR EXISTS (SELECT FROM branch_media WHERE asset_id=a.id))
    AND EXISTS (SELECT FROM media_variants WHERE asset_id=a.id AND profile='image' AND recipe=1 AND mime='image/webp') AS allowed
    FROM media_assets a WHERE a.id=ANY($2::uuid[]) OR a.id IN (SELECT asset_id FROM branch_media WHERE branch_id=$1)
    ORDER BY a.id FOR UPDATE`, [id, ids, telegramId])
  const allowed = new Set(assets.rows.filter(row => row.allowed).map(row => row.id))
  if (ids.some(asset => !allowed.has(asset))) {
    throw new BranchError(422, 'INVALID_MEDIA', 'Выберите доступные готовые фотографии интерьера.')
  }
  await client.query('DELETE FROM branch_media WHERE branch_id=$1 AND NOT (asset_id=ANY($2::uuid[]))', [id, ids])
  // Position uniqueness is deferred. Reordering keeps existing references and their expiry intact.
  await client.query(`INSERT INTO branch_media(branch_id,asset_id,position)
    SELECT $1,asset,ord-1 FROM unnest($2::uuid[]) WITH ORDINALITY AS photos(asset,ord)
    ON CONFLICT (branch_id,asset_id) DO UPDATE SET position=excluded.position
    WHERE branch_media.position<>excluded.position`, [id, ids])
}

async function deleteBranch(client: PoolClient, id: string) {
  const { rows: [counts] } = await client.query(`SELECT
    (SELECT count(*)::int FROM specialist_branches WHERE branch_id=$1) AS specialists,
    (SELECT count(*)::int FROM review_sources WHERE branch_id=$1) AS "reviewSources",
    (SELECT count(*)::int FROM reviews WHERE branch_id=$1) AS reviews,
    (SELECT count(*)::int FROM platform_ratings WHERE branch_id=$1) AS "platformRatings"`, [id])
  if (Object.values(counts).some(Boolean)) {
    throw new BranchError(409, 'IN_USE', 'Сначала отвяжите связанные записи.', { fields: counts })
  }
  await client.query('DELETE FROM branches WHERE id=$1', [id])
}

export type BranchChange =
  | { action: 'create'; data: BranchInput & { id?: string } }
  | { action: 'update'; data: BranchInput }
  | { action: 'status'; data: { status: 'draft' | 'published' | 'hidden' } }
  | { action: 'gallery'; data: { assetIds: string[] } }
  | { action: 'delete'; data: null; linked: Set<string | undefined> }

type Actor = { actor: 'telegram' | 'development'; telegramId?: string; requestId: string }

export function writeBranch(pool: Pool, id: string, user: Actor, match: string | undefined, change: BranchChange) {
  return transaction(pool, async client => {
    const { action, data } = change
    let oldRevision: string | undefined
    if (action === 'create') {
      await insertBranch(client, id, data)
    } else {
      if (!match) throw new BranchError(428, 'PRECONDITION_REQUIRED', 'Укажите версию филиала.')
      const { rows: [row] } = await client.query('SELECT revision,slug,slug_locked FROM branches WHERE id=$1 FOR UPDATE', [id])
      if (!row) throw missingBranch()
      oldRevision = row.revision
      if (match !== '"' + oldRevision + '"') {
        throw new BranchError(412, 'STALE_REVISION', 'Филиал уже изменён.', { currentRevision: oldRevision })
      }
      switch (action) {
        case 'update':
          if (row.slug_locked && row.slug !== data.slug) {
            throw new BranchError(409, 'SLUG_LOCKED', 'После публикации адрес страницы менять нельзя.')
          }
          await client.query(`UPDATE branches SET slug=$2,name=$3,address=$4,phone=$5,map_url=$6,map_oid=$7,
            latitude=$8,longitude=$9,timezone=$10,hours=$11,directions=$12,entrance=$13,position=$14 WHERE id=$1`,
          values(id, data))
          break
        case 'status':
          await client.query(`UPDATE branches SET status=$2,published_at=CASE WHEN $2='published' THEN now() END
            WHERE id=$1 AND status<>$2`, [id,data.status])
          break
        case 'gallery':
          await replaceGallery(client, id, data.assetIds, user.telegramId)
          break
        case 'delete':
          if (change.linked.has(row.slug)) {
            throw new BranchError(409, 'IN_USE', 'Филиал связан с отзывами или их источниками. Можно скрыть его.')
          }
          await deleteBranch(client, id)
      }
    }
    const result = action === 'delete' ? null : (await readBranches(client, true, { key: id }))[0]
    if (!result || result.revision !== oldRevision) {
      await recordChange(client, { ...user, action: 'branch.' + action, entity: 'branch', entityId: id,
        oldRevision, newRevision: result?.revision, fields: Object.keys(data ?? {}).filter(key => key !== 'id') })
    }
    return result
  })
}

// Legacy reviews refer to the branch slug, not its PostgreSQL UUID.
export async function reviewContacts(pool?: Pool): Promise<{ id: string; address: string }[]> {
  if (!pool) return defaultContacts
  const { rows } = await pool.query("SELECT slug AS id,address FROM branches WHERE status='published' ORDER BY position,created_at DESC,id")
  return rows
}
