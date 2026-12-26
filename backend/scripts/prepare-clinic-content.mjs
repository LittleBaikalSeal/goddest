// Offline extraction from a private, reviewed snapshot. Never crawl on server startup.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { load } from 'cheerio'
import sharp from 'sharp'

const root = process.argv[2]
const read = file => readFile(join(root, file))
const digest = value => createHash('sha256').update(value).digest('hex')
const html = async file => load(await read(file))
const pages = new Map()
const specialists = JSON.parse(await read('specialists.json')).items
const normalize = name => name.trim().split(/\s+/).sort().join(' ')
const docs = []
for (const file of (await readdir(join(root,'old'))).sort()) {
  if (!file.endsWith('.html') || file.startsWith('review')) continue
  const $ = await html('old/' + file)
  const matches = specialists.filter(p => normalize(p.surname+' '+p.given) === normalize($('.general h1').text()))
  assert.equal(matches.length, 1)
  const owner = matches[0].id
  pages.set('/spetsialisty/' + file.slice(0,-5) + '/', owner)
  $('.diplomas a').each((_,a) => docs.push({owner, file, url: new URL($(a).attr('href')).href}))
}
assert.deepEqual(docs, JSON.parse(await read('docs.json')))
const decisions = JSON.parse(await read('inspection.json'))
const documents = []
const seen = new Set()
for (const [index,doc] of docs.entries()) {
  const bytes = await read('documents/' + index)
  const hash = digest(bytes)
  const rotate = decisions[hash]
  if (rotate === undefined || seen.has(hash)) continue
  assert.ok([0,90,180,270].includes(rotate))
  seen.add(hash)
  const image = await sharp(bytes).autoOrient().rotate(rotate)
    .resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true})
    .webp({quality:93}).toBuffer()
  const file = digest(image) + '.webp'
  await writeFile(join(root,'snapshot',file),image,{mode:0o600})
  documents.push({owner:doc.owner,file})
}
const reviews = new Map()
const host = 'xn--73-9kciz4ae3l.xn--p1ai'
for (let page=1; page<=28; page++) {
  const $ = await html(page===1?'otzyvy.html':'old/review'+page+'.html')
  const rows = $('section.all .reviews__card')
  assert.ok(rows.length)
  rows.each((_,el)=>{
    const card = $(el)
    const field = name => card.find('.reviews__card-'+name).first().text().trim()
    const author = field('name')
    const body = field('text')
    const date = field('date').split('.').reverse().join('-')
    const colors = card.find('.reviews__card-stars path').map((_,path)=>$(path).attr('fill')).get()
    assert.ok(colors.length===5 && colors.every(c=>c===colors[0]) && ['#CA1F2A','#E6E6E6'].includes(colors[0]))
    const rating = colors[0] === '#CA1F2A' ? 5 : null
    const key = digest(JSON.stringify([host,author,date,body]))
    const entry = reviews.get(key) ?? {author,date,body,rating,people:[],paths:[]}
    card.find('.reviews__card-descr a').each((_,link)=>{
      const href = $(link).attr('href')
      if (!href) return
      const url = new URL(href,'https://'+host)
      if (url.hostname !== host) return
      const path = url.pathname
      if (pages.has(path)) entry.people.push(pages.get(path))
      else if (path.startsWith('/uslugi/')) entry.paths.push(path.slice(8))
    })
    reviews.set(key,entry)
  })
}
assert.equal(reviews.size,326)

// Explicit opt-in for the reviewed, single-session offer only.
let revixan
if (process.argv[3] === '--revixan') {
  const image = await readFile(new URL('../../frontend/src/features/about/assets/equipment/revixan.webp', import.meta.url))
  const file = digest(image) + '.webp'
  await writeFile(join(root,'snapshot',file),image,{mode:0o600})
  revixan = {file, original:'28a44ed4-4f32-40da-8715-101a024aaf6b'}
}
await writeFile(join(root,'snapshot','manifest.json'),JSON.stringify({
  documents,revixan,reviews:[...reviews.values()],people:specialists.map(({id,surname,given})=>({id,surname,given})),
}),{mode:0o600})
console.log({documents:documents.length,reviews:reviews.size})
