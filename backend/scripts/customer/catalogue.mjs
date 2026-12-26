import assert from 'node:assert/strict'
import { acne, hair, mainKey, itemKey } from './mapping.mjs'

// Keep existing service links. The specialty sheets provide ordered selections,
// not separate copies of the underlying rates.
const branches = {
  'skin-diagnostics':['diagnostics'],
  injections:[239,389,'prefillers','pdrn','eyes','intimate',648,673,943,974,1082,842,867,'acneInjections'],
  hardware:[1566,3129,2028],
  'massage-ulyanovsk':[2147,2225,2439,2511],
}
const selections = {
  acne:Object.values(acne).map(mainKey),
  trichology:Object.values(hair).map(n => n===142 ? itemKey(80) : mainKey(n)),
}
const related = {
  inmode:['post-plastic-surgery'], iplaser:['acne'], spectrum:['acne'],
  cortexil:['trichology'], revixan:['acne'], candela:['hardware'],
}

function effect(paragraphs) {
  // The card is limited to 280 characters. Use whole sentences from the
  // benefits list, keeping the complete procedure in the service accordion.
  const benefits = paragraphs[1].split('\n').map(s => s.slice(2))
  const result = []
  for (const benefit of benefits) {
    if ([...result,benefit].join(' ').length > 160) break
    result.push(benefit)
  }
  const text = result.join(' ').replace(/;$/,'.')
  assert(text)
  return text[0].toUpperCase()+text.slice(1)
}

export async function catalogue(db, {procedures, sheets:[general,skin]}, category, item, changes) {
  const services = new Map((await db.query('SELECT * FROM services')).rows.map(s=>[s.slug,s]))
  const equipment = new Map((await db.query('SELECT * FROM equipment')).rows.map(e=>[e.slug,e]))
  const fields = new Map()
  function touch(s, key) {
    if (!fields.has(s)) fields.set(s,new Set())
    fields.get(s).add(key)
  }
  let links = 0
  for (const {service, equipment:slug, title, paragraphs} of procedures) {
    const target = services.get(service)
    target.details.push({title,paragraphs})
    touch(target,'details')
    if (!slug) continue
    const device = equipment.get(slug)
    await db.query('UPDATE equipment SET effect=$2 WHERE id=$1',[device.id,effect(paragraphs)])
    for (const name of [service,...(related[slug] ?? [])]) {
      const s = services.get(name)
      const result = await db.query('INSERT INTO equipment_services VALUES ($1,$2) ON CONFLICT DO NOTHING',[device.id,s.id])
      if (result.rowCount) {
        links++
        touch(s,'equipmentIds')
      }
    }
    changes('equipment',device,['effect','serviceIds'])
  }
  // These are protocol-specific notes. The shared rates also appear in
  // unrelated selections, e.g. scalp treatment, so keep them on the service.
  services.get('acne').details.push({
    title:'Инъекции и плазмотерапия при акне',
    paragraphs:[11,38,39,40].map(n => skin[n].B.replace('коктеле','коктейле').replace('(', ' (').replace(/ +/g,' ').replace(' )',')')),
  })
  services.get('injections').details.push({title:'Интимное омоложение',paragraphs:[general[135].B]})
  for (const [slug, keys] of Object.entries(branches)) {
    const s = services.get(slug)
    for (const [position,key] of keys.entries()) {
      await db.query(`INSERT INTO service_price_categories(service_id,category_id,position,show_in_menu)
        VALUES ($1,$2,$3,false) ON CONFLICT(service_id,category_id) DO UPDATE SET position=excluded.position`,
      [s.id,category(key),position])
    }
    touch(s,'priceCategoryIds')
  }
  for (const [slug, keys] of Object.entries(selections)) {
    const s = services.get(slug)
    await db.query('UPDATE service_price_items SET position=position+100 WHERE service_id=$1',[s.id])
    for (const [position,key] of [...new Set(keys)].entries()) {
      await db.query(`INSERT INTO service_price_items(service_id,price_item_id,position)
        VALUES ($1,$2,$3) ON CONFLICT(service_id,price_item_id) DO UPDATE SET position=excluded.position`,
      [s.id,item(key),position])
    }
    touch(s,'priceItemIds')
  }
  for (const [s,touched] of fields) {
    if (touched.has('details')) {
      assert(s.details.length <= 50)
      await db.query('UPDATE services SET details=$2 WHERE id=$1',[s.id,JSON.stringify(s.details)])
    }
    changes('services',s,[...touched])
  }
  return {procedures:procedures.length, serviceTexts:[...fields.values()].filter(f => f.has('details')).length,
    equipment:procedures.filter(p=>p.equipment).length, links}
}
