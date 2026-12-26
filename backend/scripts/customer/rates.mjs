import assert from 'node:assert/strict'
import { acne, hair, groups, mainKey, itemKey, mirrors, skipped } from './mapping.mjs'

function quote(raw) {
  const value = raw.toLowerCase().replaceAll(' ','')
  const from = value.startsWith('от')
  const numbers = value.replace(/^от/,'').replace(/р$/,'')
  assert.match(numbers,/^\d{1,5}([/-]\d{1,5})*$/)
  const prices = numbers.split(/[/-]/).map(s => Number(s)*100)
  const range = numbers.includes('-')
  const priceKind = range ? 'range' : from ? 'from' : prices.length > 1 ? 'alternatives' : 'fixed'
  const options = (range ? prices.slice(0,1) : prices).map(amount => ({
    amount, amountMax: range ? prices[1] : null, label: '', oldAmount: null,
  }))
  return {priceKind, options}
}

// Only include conditions from the applicable subsection. Bare zone names
// require their method now that the public list has no intermediate headings.
function content(row, name, sheet) {
  let title = name
  const notes = []
  const within = (lo,hi) => row >= lo && row <= hi
  if (within(16,20)) notes.push('Филиал Новосондецкий')
  if (within(202,217)) {
    title = 'Инвазивная карбокситерапия — ' + name
    notes.push('Филиал Аблукова')
  }
  if (within(316,327)) {
    title = 'Morpheus8 — ' + name.replace(/ -$/,'')
    notes.push('Филиал Новосондецкий')
  }
  if (within(329,343)) {
    title = (row < 336 ? 'Lumecca — ' : 'IPLASER — ') + name
    notes.push(row < 336 ? 'Филиал Новосондецкий' : 'Филиал Аблукова')
  }
  if (within(345,355)) notes.push('KN Spectrum, филиал ЮЗ')
  if (within(357,358)) notes.push('Revixan, филиалы Новосондецкий и Аблукова')
  if (within(375,383)) notes.push('Кристалл, филиал ЮЗ')
  if (within(386,392)) notes.push(sheet[393].B)
  for (const [first,last] of [[418,452],[456,466],[470,476]]) {
    if (within(first,last)) {
      notes.push(first===418 ? 'Женский массаж' : first===456 ? 'Мужской массаж' : 'Детский массаж',
        sheet[last+1].B, sheet[last+2].B)
    }
  }
  if (within(481,535)) title = name.replace('Лазерная эпиляция',
    'Александритовый лазер Candela ' + (row < 508 ? 'для женщин,':'для мужчин,'))
  if (within(539,552)) {
    title = name.replace(/Лазерная эпиляция на аппарате/, 'Диодный лазер Pacer One')
    notes.push(sheet[537].B, sheet[538].B)
  }
  if (within(554,576)) {
    const split = name.match(/\d+\s*ч(?:\s*\d+\s*мин)?\.?/i)
    title = name.slice(0,split.index).trim().replace(/,$/,'')
    notes.push(name.slice(split.index + split[0].length).trim())
  }
  if (within(578,581)) {
    const split = name.indexOf('1/')
    assert(split > 0)
    title = name.slice(0,split).trim() + ' («' + ['Небтуи','Берегиня','Аура','Арес'][row-578] + '»)'
    notes.push(name.slice(split))
  }
  if (within(295,310)) {
    const split = name.search(/ Устранение жирности| Лечебная программ| Глубокое увлажнение| В короткие сроки| Лифтинг-уход| Выраженный лифтинг| Двухуровневый| Сужение пор| Идеально для| Комбинированная атравматичная/)
    if (split > 0) {
      title = name.slice(0,split)
      notes.push(name.slice(split+1))
    }
  }
  if (row === 119) notes.push('Липолитические пептиды')
  if (row === 124 || row === 125) notes.push('Устранение грыж век и второго подбородка')
  if (row === 578) notes[0] = notes[0].replace(/ 1,5 ч\.$/,'')
  const durationMin = duration(row, name)
  return { title, description:notes.join('. '), durationMin }
}

function duration(row, text) {
  if (row >= 27 && row <= 50) return 40
  if (row >= 304 && row <= 310) return 90
  if (row === 578) return 90
  if (row === 292 || row >= 578 && row <= 581) return null
  const hours = text.match(/(\d+)\s*ч(?:ас[аов]*)?(?:\s*(\d+)\s*мин)?(?![а-я])/i)
  const minutes = text.match(/(\d+)\s*мин(?:ут[аы]?)?(?![а-я])/i)
  if (hours) return Number(hours[1])*60 + Number(hours[2] ?? 0)
  return minutes ? Number(minutes[1]) : null
}

export function rates([general, skin, scalp]) {
  const sheet = {...general,593:skin[17],594:skin[18],595:skin[21]}
  const priced = s => Object.keys(s).map(Number).filter(n => n > 1 && s[n].C)
  for (const [special, links] of [[skin,acne],[scalp,hair]]) {
    assert.deepEqual(priced(special), Object.keys(links).map(Number))
    for (const [n,row] of Object.entries(links)) assert.equal(special[n].C,sheet[row].C)
  }
  assert.equal(priced(general).length,519)
  const byKey = new Map()
  function place(key, row, group) {
    const {A,B,C} = sheet[row]
    const existing = byKey.get(key)
    const data = quote(C)
    if (existing) {
      assert.deepEqual(data.options,existing.options)
      assert.equal(A,existing.medicalCode)
      existing.groups.set(group,row)
      if (!existing.rows.includes(row)) existing.rows.push(row)
      // Preserve the more specific product protocol in a shared placement.
      if ([98,99,100].includes(row)) existing.description = B
      if (row === 118) existing.description = 'Лифтинг и дренаж'
      return
    }
    const entry = { ...content(row,B,sheet), ...data, rows:[row], medicalCode:row === 24 ? '' : A ?? '',
      position:row, groups:new Map([[group,group === 239 ? row-16 : row]]) }
    byKey.set(key,entry)
  }
  for (const row of priced(sheet)) {
    if (skipped.includes(row)) continue
    const group = groups.findLast(([n,id]) => n <= row && id !== 2028)[1]
    place(mainKey(row),row,group)
    if (mirrors.has(row)) place(itemKey(mirrors.get(row)),row,2028)
    if ([387,388,390].includes(row)) place(mainKey(row),row,2028)
  }
  // Existing zone-specific Cortexil records retain their UUID and distinction.
  place(itemKey(80),142,648)
  byKey.get(itemKey(80)).title += ' (волосы)'
  byKey.get(itemKey(81)).title += ' (лицо)'
  return byKey
}
