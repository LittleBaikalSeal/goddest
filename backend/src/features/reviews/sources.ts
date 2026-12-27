import type { Actor } from '../media/uploads.js'
import { recordChange } from '../../db/audit.js'
import { createHash } from 'node:crypto'
import type { Pool } from 'pg'
import type { ParsedReview, ReviewSource } from '../../../../shared/reviews.js'
import { transaction } from '../../db/pool.js'
import { ContentError } from '../../content-errors.js'
import { sourceLocation } from './parser.js'

// A browser/network exception can contain URLs, headers and page fragments.
// Historical rows also pass through this allowlist before reaching the panel.
const importMessages = new Set([
  'Слишком большая страница отзывов.',
  'Сервис запросил капчу. Импорт остановлен; попробуйте позже.',
  'Отзывы не найдены в разметке. Возможно, страница ещё не загрузилась или сервис изменил формат.',
  'Источник не найден или выключен.',
  'Повторный импорт доступен через минуту.',
  'Источник выключен.',
  'Для импорта установите Chromium: в папке backend выполните npm run reviews:browser.',
])
function importMessage(message?:string) {
  if (!message || importMessages.has(message) ||
      /^Источник вернул HTTP [45]\d{2}\. Сохранённые отзывы не изменены\.$/.test(message)) return message
  return 'Не удалось загрузить отзывы. Проверьте источник и повторите попытку.'
}

export async function listSources(pool: Pool) {
  const { rows } = await pool.query<ReviewSource>(`SELECT s.id,s.provider,b.id AS "branchId",b.address AS branch,
    CASE WHEN provider='yandex' THEN 'https://yandex.ru/maps/org/'||organization_key||'/reviews/'
    ELSE 'https://2gis.ru/'||city_slug||'/firm/'||organization_key||'/tab/reviews' END AS url,
    s.enabled,s.last_attempt_at AS "lastAttempt",s.last_success_at AS "lastSuccess",s.last_error AS error,
    s.imported_count AS imported FROM review_sources s JOIN branches b ON b.id=s.branch_id ORDER BY s.created_at,s.id`)
  return rows.map(source=>({...source,error:importMessage(source.error)}))
}

export async function saveSource(pool: Pool, branchId: string, input: string, actor: Actor) {
  let location
  try { location = sourceLocation(input) }
  catch { throw new ContentError(422,'VALIDATION_FAILED','Проверьте ссылку на организацию.') }
  const { provider, externalId, url } = location
  const source = await transaction(pool,async db=>{
    const { rows: [row] } = await db.query(`INSERT INTO review_sources(provider,organization_key,city_slug,branch_id)
      SELECT $1,$2,$3,id FROM branches WHERE id=$4 AND status='published' RETURNING id,revision`,
    [provider, externalId, provider === '2gis' ? new URL(url).pathname.split('/')[1] : null, branchId])
    if (!row) throw new ContentError(422,'VALIDATION_FAILED','Проверьте филиал.')
    await recordChange(db,{...actor,action:'review_sources.create',entity:'review_sources',entityId:row.id,
      newRevision:row.revision,fields:['provider','branchId']})
    return row
  })
  return (await listSources(pool)).find(s => s.id === source.id)
}

export async function sourceResult(pool: Pool, id: string, fields: Partial<ReviewSource>) {
  await pool.query(`UPDATE review_sources SET last_attempt_at=coalesce($2,last_attempt_at),
    last_success_at=coalesce($3,last_success_at),last_error=nullif($4,''),imported_count=coalesce($5,imported_count)
    WHERE id=$1`, [id, fields.lastAttempt, fields.lastSuccess, importMessage(fields.error), fields.imported])
}

const hash = (value: string) => createHash('sha256').update(value).digest()
export function importReviews(pool: Pool, source: ReviewSource, rows: ParsedReview[], actor?:Actor) {
  const key = source.provider + '-' + sourceLocation(source.url).externalId
  return transaction(pool, async db => {
    const active = await db.query('SELECT FROM review_sources WHERE id=$1 AND enabled FOR UPDATE', [source.id])
    if (!active.rowCount) throw new ContentError(409,'INACTIVE','Источник выключен.')
    let added = 0, changed = 0
    for (const row of rows) {
      const args = [source.id, hash(key + ':' + row.externalId), hash(JSON.stringify(row)), row.author, row.text, row.rating, row.date]
      const inserted = await db.query(`INSERT INTO reviews(source_id,import_key,content_hash,author,body,rating,date_label)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(import_key) DO NOTHING`, args)
      if (inserted.rowCount) { added++; continue }
      const updated = await db.query(`UPDATE reviews SET content_hash=$3,author=$4,body=$5,rating=$6,date_label=$7,
        status='pending',moderated_at=NULL,published_at=NULL WHERE source_id=$1 AND import_key=$2
        AND content_hash<>$3 AND deleted_at IS NULL`, args)
      if (updated.rowCount) changed++
    }
    if (actor && (added || changed)) await recordChange(db,{...actor,action:'review_sources.import',
      entity:'review_sources',entityId:source.id,fields:['reviews']})
    return { added, changed, received: rows.length }
  })
}
