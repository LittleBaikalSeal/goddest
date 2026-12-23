import type { Pool, PoolClient } from 'pg'
import { searchTerms } from '../../../../shared/search.mjs'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'

const text = z.string().trim().min(1).max(50000).regex(/^[^\0\p{Cs}]*$/u)
const title = text.max(500)
const block = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), text }),
  z.strictObject({ kind: z.literal('note'), heading: title, text }),
  z.strictObject({
    kind: z.literal('table'), columns: z.array(title).min(1).max(20),
    rows: z.array(z.array(z.string().trim().max(5000).regex(/^[^\0\p{Cs}]*$/u)).max(20)).min(1).max(100),
  }).refine(t => t.rows.every(r => r.length === t.columns.length)),
])
const fields = z.strictObject({
  title, description: text.max(2000), published: z.iso.date(), pinned: z.boolean(),
  imageId: z.uuid().nullable(), coverId: z.uuid().nullable(), authorId: z.uuid().nullable(),
  videoAssetId: z.uuid().nullable(), previewId: z.uuid().nullable(),
  sections: z.array(z.strictObject({ title, blocks: z.array(block).min(1).max(199) })).min(1).max(100),
})
type Section = z.infer<typeof fields>['sections'][number]
const visible = "a.status='published' AND a.published_at<=now()"
const base = `a.id,a.slug,a.title,a.summary AS description,a.pinned,
  to_char(a.published_at AT TIME ZONE 'Europe/Ulyanovsk','YYYY-MM-DD') AS published`
const adminFields = `${base},a.revision,a.status,a.published_at>now() AS upcoming`
const card = `${base},
  '/api/v1/media/articles/'||a.id||'/'||a.image_id||'/image/1.webp' AS image,
  '/api/v1/media/articles/'||a.id||'/'||a.cover_id||'/image/1.webp' AS cover,
  '/api/v1/media/videos/'||v.id||'/'||v.asset_id||'/playback/1.mp4' AS video,
  '/api/v1/media/videos/'||v.id||'/'||v.cover_id||'/image/1.webp' AS preview`
const videoJoin = "LEFT JOIN videos v ON v.id=a.video_id AND v.status='published' AND v.published_at<=now()"
const order = 'published_at DESC,position,id'

export const filter = z.object({
  q: z.string().trim().max(500).regex(/^[^\0]*$/).default(''), sort: z.enum(['newest','oldest']).default('newest'),
  page: z.coerce.number().int().min(1).max(1000000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).default(4),
})

export async function listArticles(pool: Pool, admin: boolean, query: z.infer<typeof filter>) {
  if (admin) return { items: (await pool.query(`SELECT ${adminFields} FROM articles a ORDER BY ${order}`)).rows }
  // Home uses all cards, including the pinned one. The catalogue has a separate banner.
  const { q, sort, page, pageSize } = query
  const direction = sort === 'oldest' ? 'ASC' : 'DESC'
  const terms = searchTerms(q)
  // Only collect block values for searches. Keep JSON keys and the search text out of the cards.
  const matching = terms.length ? String.raw`
    documents AS MATERIALIZED (
      SELECT f.id, regexp_replace(replace(lower(concat_ws(chr(10), f.title, f.description, (
        SELECT string_agg(value #>> '{}', chr(10))
        FROM article_blocks b
        CROSS JOIN LATERAL jsonb_path_query(b.payload, 'strict $.** ? (@.type() == "string")') AS value
        WHERE b.article_id=f.id
      ))), 'ё', 'е'), '(\d)[[:blank:]\u00a0\u202f]+(?=\d{3}(?!\d))', '\1', 'g') AS body
      FROM feed f
    ), matching AS (
      SELECT f.* FROM feed f JOIN documents d ON d.id=f.id
      WHERE NOT EXISTS (SELECT FROM unnest($1::text[]) term WHERE strpos(d.body, term)=0)
    )` : 'matching AS (SELECT * FROM feed WHERE $1::boolean OR NOT pinned)'
  const { rows: [result] } = await pool.query(`
    WITH feed AS (
      SELECT ${card},a.published_at,a.position FROM articles a ${videoJoin} WHERE ${visible}
    ), ${matching}, cards AS (
      SELECT * FROM matching ORDER BY published_at ${direction},position,id LIMIT $2 OFFSET $3
    )
    SELECT (SELECT count(*)::int FROM matching) AS total,
      (SELECT to_jsonb(f)-'published_at'-'position' FROM feed f WHERE pinned) AS pinned,
      COALESCE((SELECT jsonb_agg(to_jsonb(c)-'published_at'-'position' ORDER BY published_at ${direction},position,id)
        FROM cards c),'[]') AS items`,
  [terms.length ? terms : page === undefined, page ? pageSize : null, page ? (page-1)*pageSize : 0])
  return { ...result, page, pageSize: page ? pageSize : undefined }
}

export async function readArticle(db: PoolClient, admin: boolean, key: string) {
  const { rows: [item] } = await db.query(admin
    ? `SELECT ${adminFields},a.image_id AS "imageId",nullif(a.cover_id,a.image_id) AS "coverId",
        a.author_id AS "authorId",v.asset_id AS "videoAssetId",v.cover_id AS "previewId"
       FROM articles a LEFT JOIN videos v ON a.video_id=v.id WHERE a.id::text=$1`
    : `WITH feed AS (SELECT a.*,lead(id) OVER (ORDER BY ${order}) AS following,
        first_value(id) OVER (ORDER BY ${order}) AS first FROM articles a WHERE ${visible})
       SELECT ${card},CASE WHEN s.id IS NOT NULL THEN jsonb_build_object('name',s.surname||' '||s.given,
         'specialty',coalesce((SELECT string_agg(t.title,', ' ORDER BY l.position)
           FROM specialist_specializations l JOIN specializations t ON t.id=l.specialization_id
           WHERE l.specialist_id=s.id),s.description),
         'portrait','/api/v1/media/specialists/'||s.id||'/'||s.portrait_id||'/portrait/1.webp')
         WHEN a.byline IS NOT NULL THEN a.byline || jsonb_build_object('portrait',
           '/api/v1/media/articles/'||a.id||'/'||a.author_portrait_id||'/portrait/1.webp') END AS author,
         CASE WHEN n.id IS NOT NULL THEN json_build_object('title',n.title,'slug',n.slug) END AS next
       FROM feed a ${videoJoin}
       LEFT JOIN specialists s ON s.id=a.author_id AND s.status='published'
       LEFT JOIN feed n ON n.id=coalesce(a.following,a.first) AND n.id<>a.id WHERE a.slug=$1`, [key])
  if (!item) return
  const sections: Section[] = []
  const { rows } = await db.query('SELECT kind,payload FROM article_blocks WHERE article_id=$1 ORDER BY position',[item.id])
  for (const {kind,payload} of rows) {
    if (kind === 'heading') sections.push({title:payload.text,blocks:[]})
    else sections.at(-1)?.blocks.push({kind,...payload})
  }
  return { ...item, sections }
}

function invalid(message: string): never {
  throw new ContentError(422,'VALIDATION_FAILED',message)
}

export function requireImage(id: string | null) {
  if (!id) invalid('Для публикации добавьте изображение карточки.')
}

export async function saveArticle(db: PoolClient, id: string, input: unknown,
  current?: { status: string; video_id: string | null }, user?: string) {
  const d = fields.parse(input)
  const status = current?.status ?? 'draft'
  if (status === 'published') requireImage(d.imageId)
  if (d.previewId && !d.videoAssetId) invalid('Для превью необходимо видео.')
  const blocks = d.sections.flatMap(section => [
    {kind:'heading',payload:{text:section.title}},
    ...section.blocks.map(({kind,...payload}) => ({kind,payload})),
  ])
  if (blocks.length > 200) invalid('Слишком много разделов и элементов. Максимум 200.')
  for (const asset of new Set([d.imageId,d.coverId,d.videoAssetId,d.previewId])) {
    if (!asset) continue
    const video = asset === d.videoAssetId
    if (video && [d.imageId,d.coverId,d.previewId].includes(asset)) invalid('Выберите изображение вместо видео.')
    const result = await db.query(`SELECT FROM media_assets m JOIN media_variants x ON m.id=x.asset_id
      WHERE m.id=$1 AND m.state='ready' AND x.profile=$2 AND x.recipe=1 AND x.mime=$3
      AND (m.uploader_id IS NOT DISTINCT FROM $4 OR EXISTS (SELECT FROM articles a LEFT JOIN videos v ON a.video_id=v.id
        WHERE a.id=$5 AND m.id IN (a.image_id,a.cover_id,v.asset_id,v.cover_id))) FOR UPDATE OF m`,
    [asset,video?'playback':'image',video?'video/mp4':'image/webp',user,id])
    if (!result.rowCount) invalid('Проверьте доступ и готовность файла.')
  }
  const date = "($3::date)::timestamp AT TIME ZONE 'Europe/Ulyanovsk'"
  if (d.videoAssetId) {
    const params = [id,d.title,d.published,d.videoAssetId,d.previewId,status]
    await db.query(current?.video_id === id
      ? `UPDATE videos SET title=$2,published_at=${date},asset_id=$4,cover_id=$5,status=$6 WHERE id=$1`
      : `INSERT INTO videos(id,title,published_at,asset_id,cover_id,status) VALUES($1,$2,${date},$4,$5,$6)`,params)
  }
  // The published row requires both references. Reuse the card asset without copying the file.
  const args = [id,d.title,d.published,d.description,d.imageId,d.coverId ?? d.imageId,d.authorId,
    d.videoAssetId ? id : null,d.pinned]
  await db.query(current
    ? `UPDATE articles SET title=$2,published_at=${date},summary=$4,image_id=$5,cover_id=$6,
        author_id=$7,video_id=$8,pinned=$9 WHERE id=$1`
    : `INSERT INTO articles(id,title,published_at,summary,image_id,cover_id,author_id,video_id,pinned,slug,type)
        VALUES($1,$2,${date},$4,$5,$6,$7,$8,$9,($1::uuid)::text,'article')`,args)
  if (current?.video_id === id && !d.videoAssetId) await db.query('DELETE FROM videos WHERE id=$1',[id])
  if (current) await db.query('DELETE FROM article_blocks WHERE article_id=$1',[id])
  await db.query(`INSERT INTO article_blocks(article_id,position,kind,payload)
    SELECT $1,ord-1,row->>'kind',row->'payload' FROM jsonb_array_elements($2) WITH ORDINALITY AS b(row,ord)`,
  [id,JSON.stringify(blocks)])
}
