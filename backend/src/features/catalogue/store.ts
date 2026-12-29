import { pageClips, pageVideoFields, writePageVideos } from '../media/page-videos.js'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { publishedRates, serviceSelectionFields } from '../prices/read.js'
import { servicePrice, type Selection } from '../prices/selection.js'
import { selectionFields } from '../prices/write.js'
import { ContentError } from '../../content-errors.js'

export const tables = {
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
const service = z
  .strictObject({
    ...common,
    cataloguePriceItemId: z.uuid().nullable().optional(),
    catalogueTitle: text.max(500).optional(),
    catalogueImageId: z.uuid().nullable().optional(),
    ...selectionFields.shape,
    homePosition: position.nullable(),
    cataloguePosition: position.nullable(),
    menuPosition: position.nullable().optional(),
    hiddenMenuCategoryIds: selectionFields.shape.priceCategoryIds.optional(),
    equipmentIds: ids,
    clips: pageClips,
    medicalCode: text.max(64),
    cardTitle: text.max(500),
    summary: text,
    description: text,
    characteristics: z.array(z.strictObject({ name: name.max(80), value: name.max(200) })).max(8).optional(),
    cardImageId: z.uuid().nullable(),
    heroImageId: z.uuid().nullable(),
    details: z.array(z.strictObject({ title: name, role: z.enum(['question','certificate']).optional(), paragraphs: z.array(text.min(1)).min(1) })).max(50),
    specialistIds: ids,
  })
  .refine(({ hiddenMenuCategoryIds, priceCategoryIds }) => {
    const linked = new Set(priceCategoryIds)
    return hiddenMenuCategoryIds?.every(id => linked.has(id)) ?? true
  }, { path: ['hiddenMenuCategoryIds'], message: 'Можно скрыть только выбранный раздел прайса.' })

export async function save(
  db: PoolClient,
  _key: Resource,
  id: string,
  input: unknown,
  create: boolean,
  user?: string,
  slug = id,
) {
  const d = service.parse(input)
  if (d.cataloguePriceItemId) {
    const source = await db.query('SELECT FROM price_items WHERE id=$1 FOR KEY SHARE', [d.cataloguePriceItemId])
    if (!source.rowCount) throw new ContentError(422, 'VALIDATION_FAILED', 'Выберите существующую позицию прайса для слайда.')
  }
  const certificates = d.details.filter(item => item.role === 'certificate')
  if (certificates.length > 1 || (certificates.length && slug !== 'spa'))
    throw new ContentError(422, 'VALIDATION_FAILED', 'Один блок сертификата доступен только для СПА-программ.')
  for (const asset of new Set([d.cardImageId, d.heroImageId, d.catalogueImageId])) {
    if (!asset) continue
    const valid = await db.query(
      `SELECT FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
      WHERE a.id=$1 AND a.state='ready' AND a.kind='image' AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
      AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS
        (SELECT FROM services WHERE id=$3 AND a.id IN (card_image_id,hero_image_id,catalogue_image_id))) FOR UPDATE OF a`,
      [asset, user, id],
    )
    if (!valid.rowCount) throw new ContentError(422, 'INVALID_MEDIA', 'Проверьте доступ и готовность изображения.')
  }
  const args = [
    id,
    d.title,
    d.position,
    d.cataloguePriceItemId,
    d.showPrice,
    d.cardTitle,
    d.summary,
    d.description,
    d.cardImageId,
    d.heroImageId,
    JSON.stringify(d.details),
    d.medicalCode,
    d.homePosition,
    JSON.stringify(d.characteristics),
    d.cataloguePosition,
    d.menuPosition,
  ]
  if (create)
    await db.query(
      `INSERT INTO services(id,title,position,catalogue_price_item_id,show_price,card_title,summary,description,
    card_image_id,hero_image_id,details,medical_code,home_position,characteristics,catalogue_position,menu_position,slug,catalogue_title,catalogue_image_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,coalesce($14::jsonb,'[]'),$15,$16,$17,coalesce($18,''),$19)`,
      [...args, slug, d.catalogueTitle, d.catalogueImageId],
    )
  else
    await db.query(
      `UPDATE services SET title=$2,position=$3,
      catalogue_price_item_id=CASE WHEN $18 THEN $4 ELSE catalogue_price_item_id END,
      catalogue_title=coalesce($19,catalogue_title),
      catalogue_image_id=CASE WHEN $20 THEN $21 ELSE catalogue_image_id END,
      show_price=$5,card_title=$6,summary=$7,
    description=$8,card_image_id=$9,hero_image_id=$10,details=$11,medical_code=$12,home_position=$13,catalogue_position=$15,
    menu_position=CASE WHEN $17 THEN $16 ELSE menu_position END,
    characteristics=coalesce($14::jsonb,characteristics) WHERE id=$1`,
      [...args, d.menuPosition !== undefined, d.cataloguePriceItemId !== undefined,
        d.catalogueTitle, d.catalogueImageId !== undefined, d.catalogueImageId],
    )
  for (const [table, column, values] of [
    ['service_specialists', 'specialist_id', d.specialistIds],
    ['service_price_items', 'price_item_id', d.priceItemIds],
    ['service_price_categories', 'category_id', d.priceCategoryIds],
  ] as const) {
    // Preserve unchanged links and only touch revisions for actual changes.
    await db.query(`DELETE FROM ${table} WHERE service_id=$1 AND NOT ${column}=ANY($2::uuid[])`, [id, values])
    await db.query(
      `INSERT INTO ${table}(service_id,${column},position)
       SELECT $1,x,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(x,n)
       ON CONFLICT(service_id,${column}) DO UPDATE SET position=excluded.position
         WHERE ${table}.position<>excluded.position`, [id, values],
    )
  }
  // A client predating the header settings must leave retained links untouched.
  if (d.hiddenMenuCategoryIds !== undefined) {
    await db.query(
      `UPDATE service_price_categories SET show_in_menu=NOT (category_id=ANY($2::uuid[]))
       WHERE service_id=$1 AND show_in_menu=(category_id=ANY($2::uuid[]))`, [id, d.hiddenMenuCategoryIds],
    )
  }
  await db.query('DELETE FROM equipment_services WHERE service_id=$1 AND NOT equipment_id=ANY($2::uuid[])',
    [id, d.equipmentIds])
  await db.query(
    'INSERT INTO equipment_services(service_id,equipment_id) SELECT $1,unnest($2::uuid[]) ON CONFLICT DO NOTHING',
    [id, d.equipmentIds],
  )
  await writePageVideos(db,'service',id,d.title,user,d.clips)
}

export async function selectionBySlug(db: PoolClient, slug: string) {
  const { rows } = await db.query<Selection>(
    `SELECT ${serviceSelectionFields} FROM services s
     WHERE s.slug=$1 AND s.status='published'`,
    [slug],
  )
  return rows[0]
}

// A page is published independently of its former category.
export async function catalogue(db: PoolClient, admin: boolean) {
  const state = admin ? ',status,revision' : ''
  const rows = (
    await db.query(
      `SELECT id,slug,title,position,catalogue_title AS "catalogueTitle",
    catalogue_price_item_id AS "cataloguePriceItemId",coalesce(card_title,'') AS "cardTitle",
    summary,description,details,characteristics,medical_code AS "medicalCode",
    home_position AS "homePosition",catalogue_position AS "cataloguePosition",menu_position AS "menuPosition",
    ${serviceSelectionFields},
    ${pageVideoFields('service',admin)},
    ARRAY(SELECT category_id FROM service_price_categories WHERE service_id=s.id AND NOT show_in_menu
      ORDER BY position,category_id) AS "hiddenMenuCategoryIds",
    ARRAY(SELECT a.id FROM article_services l JOIN articles a ON a.id=l.article_id
      WHERE l.service_id=s.id AND a.status='published' AND a.published_at<=now()
      ORDER BY a.published_at DESC,a.position,a.id) AS "articleIds",
    ARRAY(SELECT e.id FROM equipment_services l JOIN equipment e ON e.id=l.equipment_id
      WHERE l.service_id=s.id ORDER BY e.position,e.id) AS "equipmentIds",
    EXISTS (SELECT FROM media_assets a WHERE a.id=s.hero_image_id AND a.uploader_id IS NULL
      AND a.original_name IN ('consultation-pair.webp','acne-treatment.webp','trichology-detail.webp')) AS "defaultHero",
    EXISTS (SELECT FROM media_assets a WHERE a.id=s.hero_image_id AND a.uploader_id IS NULL
      AND a.original_name='stage10-'||s.slug||'.webp') AS "composedHero",
    ARRAY(SELECT l.specialist_id FROM service_specialists l JOIN specialists t ON t.id=l.specialist_id
      WHERE l.service_id=s.id AND ($1 OR t.status='published') ORDER BY l.position) AS "specialistIds",
    ARRAY(SELECT DISTINCT b.id FROM service_specialists l JOIN specialists t ON t.id=l.specialist_id
      JOIN specialist_branches sb ON sb.specialist_id=t.id JOIN branches b ON b.id=sb.branch_id
      WHERE l.service_id=s.id AND ($1 OR (t.status='published' AND b.status='published'))) AS "branchIds",
    ${
      admin
        ? 'card_image_id AS "cardImageId",hero_image_id AS "heroImageId",catalogue_image_id AS "catalogueImageId"'
        : `'/api/v1/media/services/'||id||'/'||card_image_id||'/image/1.webp' AS "cardImage",
     '/api/v1/media/services/'||id||'/'||hero_image_id||'/image/1.webp' AS "heroImage",
     '/api/v1/media/services/'||id||'/'||catalogue_image_id||'/image/1.webp' AS "catalogueImage",
     EXISTS (SELECT FROM media_assets a WHERE a.id=s.catalogue_image_id AND a.uploader_id IS NULL
       AND a.original_name='consultation-pair.webp') AS "cataloguePairedPortraits",
     EXISTS (SELECT FROM media_assets a WHERE a.id=s.hero_image_id AND a.uploader_id IS NULL
       AND a.original_name='consultation-pair.webp') AS "pairedPortraits"`
    }${state}
    FROM services s WHERE $1 OR status='published'
    ORDER BY menu_position NULLS LAST, CASE WHEN menu_position IS NULL THEN position END,id`,
      [admin],
    )
  ).rows
  const rates = await publishedRates(db)
  const published = rates.list()
  const available = new Map(published.items.map(item => [item.id, item]))
  const menuOptions = new Map(published.categories.map(({ id, title }) => [id, { id, title }]))
  const services = rows.map(row => {
    const { showPrice, priceItemIds, priceCategoryIds, hiddenMenuCategoryIds, ...service } = row
    const selection = { showPrice, priceItemIds, priceCategoryIds }
    const display = servicePrice(rates.select(selection), showPrice)
    const hidden = new Set(hiddenMenuCategoryIds)
    const menuCategories = row.menuPosition === null ? [] : selection.priceCategoryIds.flatMap((id: string) => {
      const option = menuOptions.get(id)
      return option && !hidden.has(id) ? [option] : []
    })
    const source = available.get(row.cataloguePriceItemId)
    const slide = row.cataloguePriceItemId ? servicePrice(source ? [source] : [], true) : display
    return { ...(admin ? row : service), ...display, menuCategories, oldAmount: null,
      cataloguePriceItemId: admin ? row.cataloguePriceItemId : source?.id ?? null,
      catalogueAmount: slide.amount, cataloguePriceFrom: slide.priceFrom,
      catalogueMedicalCode: row.cataloguePriceItemId ? source?.medicalCode ?? '' : row.medicalCode }
  })
  if (admin) {
    const workCategories = (await db.query('SELECT id,title,position FROM work_categories ORDER BY position,title,id')).rows
    return { services, workCategories }
  }
  const redirects = (await db.query(`SELECT r.slug,s.slug AS "targetSlug",r.price_item_id AS "priceItemId"
    FROM service_redirects r JOIN services s ON s.id=r.service_id WHERE s.status='published' ORDER BY r.slug`)).rows
  const selections = new Map(rows.map(row => [row.slug, row]))
  return { services, redirects: redirects.filter(r =>
    rates.select(selections.get(r.targetSlug)).some(item => item.id === r.priceItemId)) }
}
