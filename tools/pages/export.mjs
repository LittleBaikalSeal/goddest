import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { detailPattern, pagePaths } from './shared/site-routes.mjs'

const dir = 'frontend/dist'
const data = {}
const pages = new Set(['', ...Object.values(pagePaths)])
const media = new Set()
const uuid = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}'
const publicMedia = new RegExp('^/api/v1/media/(branches|reviews|works|specialists|services|prices|price-categories|products|promotions|loyalty|offers|articles|videos)/'
  + uuid + '/' + uuid + '/(?:(?:image|thumb|work-preview|portrait)/1\\.webp|playback/1\\.mp4)$')

async function get(path, mime) {
  const response = await fetch('http://127.0.0.1:3001' + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(120_000),
  })
  assert.equal(response.status, 200, path)
  assert.equal(response.headers.get('content-type')?.split(';')[0], mime, path)
  return response
}

async function load(key) {
  const response = await get('/api/v1/' + key, 'application/json')
  const value = await response.json()
  // The opt-in snapshot is only for local acceptance. Publication rejects it.
  if (key === 'reviews' && process.env.PAGES_INCLUDE_DEMO_REVIEWS !== '1') {
    value.items = value.items.filter(review => !review.isDemo)
  }
  data[key] = value
  for (const [, path] of JSON.stringify(value).matchAll(/"(\/api\/v1\/media\/[^"]+)"/g)) {
    assert(publicMedia.test(path), 'Unexpected media URL')
    media.add(path)
  }
}

for (const name of ['articles', 'branches', 'catalogue', 'prices', 'equipment', 'products', 'works', 'reviews', 'specialists', 'promotions', 'loyalty']) {
  await load(name)
}
const details = {
  services: data.catalogue.services,
  specialists: data.specialists.items.map(({ id }) => ({ slug: id })),
  articles: data.articles.items,
  promotions: data.promotions.items,
  loyalty: data.loyalty.offers,
}
for (const [group, items] of Object.entries(details)) {
  for (const { slug, id } of items) {
    const path = '/' + group + '/' + slug
    assert(detailPattern.test(path), 'Invalid page path')
    pages.add(path)
    if (group === 'services') {
      assert(new RegExp('^' + uuid + '$').test(id), 'Invalid service id')
      await load('works?serviceId=' + id)
      await load('services/' + slug + '/prices')
    } else {
      await load((group === 'loyalty' ? 'loyalty/offers' : group) + '/' + slug)
    }
  }
}

for (const { slug } of data.equipment.items) {
  const path = '/equipment/' + slug
  assert(detailPattern.test(path), 'Invalid equipment path')
  pages.add(path)
}

const jobs = fs.readFileSync('frontend/src/features/jobs/data.ts', 'utf8')
for (const [, slug] of jobs.matchAll(/slug: '([a-z0-9-]+)'/g)) pages.add('/jobs/' + slug)

const snapshot = JSON.stringify(data).replaceAll('/api/v1/media/', '/goddess-demo/media/')
// Pages can cache the old catalogue independently of a new profile's HTML.
const version = createHash('sha256').update(snapshot).digest('hex').slice(0, 16)
const html = fs.readFileSync(dir + '/index.html', 'utf8')
  .replace('<html ', `<html data-snapshot="${version}" `)
for (const page of pages) {
  fs.mkdirSync(dir + page, { recursive: true })
  fs.writeFileSync(dir + page + '/index.html', html)
}
fs.writeFileSync(dir + '/.nojekyll', '')
fs.writeFileSync(dir + '/data.json', snapshot)

const remaining = [...media]
async function download() {
  while (remaining.length) {
    const path = remaining.pop()
    const out = dir + path.slice('/api/v1'.length)
    const response = await get(path, path.endsWith('.mp4') ? 'video/mp4' : 'image/webp')
    fs.mkdirSync(out.slice(0, out.lastIndexOf('/')), { recursive: true })
    await pipeline(response.body, fs.createWriteStream(out))
    assert(fs.statSync(out).size > 0, 'Empty public media')
  }
}
await Promise.all(Array.from({ length: 4 }, download))
console.log(pages.size, 'pages,', media.size, 'media files')
