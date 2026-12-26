// Run from backend after build and migrations. See DEMO-REVIEWS.md.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { databaseConfig } from '../dist/config.js'
import { recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { fields, saveManualReview } from '../dist/features/reviews/store.js'
import { examples, reviewDates } from './demo-review-data.mjs'

const { positionals, values } = parseArgs({ allowPositionals: true, options: { seed: { type: 'string' } } })
const [command] = positionals
const seed = values.seed ?? '20261223'
assert(positionals.length === 1 && (
  (command === 'create' && /^\d{1,10}$/.test(seed)) ||
  (command === 'remove' && values.seed === undefined)
), 'Ожидается create [--seed 20261223] или remove')

function localDatabase(env) {
  const dev = env.PGPORT === '55532' && env.PGDATABASE === 'goddess' &&
    env.ADMIN_DEV_MODE === '1' && !env.TEST_ISOLATED
  const isolated = env.PGPORT === '55623' && env.PGDATABASE === 'goddess_serviceqa' &&
    env.TEST_ISOLATED === 'yes'
  assert(env.NODE_ENV === 'development' && env.PGHOST === '127.0.0.1' &&
    !env.DATABASE_URL && !env.DATABASE_URL_FILE && !env.PGOPTIONS && (dev || isolated),
  'Допускаются только локальный goddess-dev и изолированная БД проверки отзывов')
  assert(command !== 'create' || isolated, 'Создавать демонстрационные отзывы можно только в изолированной тестовой БД')
  return databaseConfig(env)
}

const keys = examples.map(review => review.key)
const audit = { actor: 'system', requestId: randomUUID(), entity: 'reviews' }

async function createReviews(db) {
  const existing = await db.query(`SELECT demo_key, to_char(reviewed_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS date
    FROM reviews WHERE demo_key=ANY($1::text[]) FOR UPDATE`, [keys])
  const present = new Set(existing.rows.map(row => row.demo_key))
  const pending = examples.filter(review => !present.has(review.key))
  if (!pending.length) return 0

  const slugs = [...new Set(pending.map(review => review.slug))]
  const { rows } = await db.query(`SELECT slug,id FROM services
    WHERE slug=ANY($1::text[]) AND status='published' FOR SHARE`, [slugs])
  const services = new Map(rows.map(row => [row.slug, row.id]))
  for (const slug of slugs) assert(services.has(slug), 'Отсутствует опубликованная услуга ' + slug)

  const dates = reviewDates(seed, new Set(existing.rows.map(row => row.date)))
  for (const [index, review] of pending.entries()) {
    const id = randomUUID()
    const data = fields.parse({
      author: review.author, text: review.text, rating: review.rating, date: dates[index],
      serviceIds: [services.get(review.slug)], specialistIds: [], status: 'published',
      source: 'manual', branchId: null, photos: [], video: null,
    })
    await saveManualReview(db, id, data, true)
    const { rows: [saved] } = await db.query('UPDATE reviews SET demo_key=$1 WHERE id=$2 RETURNING revision',
      [review.key, id])
    await recordChange(db, { ...audit, action: 'reviews.demo.create', entityId: id,
      newRevision: saved.revision, fields: [...Object.keys(data), 'demoKey'] })
  }
  return pending.length
}

async function removeReviews(db) {
  // A matching prefix alone does not establish ownership. Require the exact
  // key and a creation event from this script for the same review UUID.
  const { rows } = await db.query(`DELETE FROM reviews r
    WHERE r.demo_key=ANY($1::text[]) AND EXISTS (
      SELECT FROM admin_audit a WHERE a.entity='reviews' AND a.entity_id=r.id
        AND a.actor='system' AND a.action='reviews.demo.create'
    ) RETURNING id,revision`, [keys])
  for (const row of rows) {
    await recordChange(db, { ...audit, action: 'reviews.demo.remove', entityId: row.id,
      oldRevision: row.revision, fields: [] })
  }
  return rows.length
}

const config = localDatabase(process.env)
const pool = createPool(config)
try {
  const count = await transaction(pool, async db => {
    const { rows: [target] } = await db.query('SELECT current_database() AS name, current_user AS role')
    assert(target.name === config.database && target.role === 'goddess_app', 'Проверьте БД и роль приложения')
    assert(await schemaReady(db), 'Проверьте список миграций и контрольные суммы')
    await db.query("SELECT pg_advisory_xact_lock(hashtext('reviews.demo.services-v1'))")
    return command === 'create' ? createReviews(db) : removeReviews(db)
  })
  console.log(command === 'create' ? 'Добавлено тестовых отзывов' : 'Удалено тестовых отзывов', count)
} finally {
  await pool.end()
}
