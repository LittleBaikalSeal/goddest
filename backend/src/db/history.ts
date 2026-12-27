import { AsyncLocalStorage } from 'node:async_hooks'
import type { PoolClient } from 'pg'
import type { ChangeDetail } from '../../../shared/history.js'
import { auditState, fieldsFor, type Comparison } from './history-fields.js'

export const employeeName = new AsyncLocalStorage<string>()
// The longest title in the catalogue is 2000 characters. Never retain arbitrary
// text or truncate a sensitive value into a seemingly harmless prefix.
const sensitive = /:\/\/|www\.|t\.me\/|[?&#][^\s?&#=]*=|token|initData|previewAccess|authorization|bearer\b|(?:password|passwd|secret|signature|api[_-]?key)\s*[:=]|[a-f0-9]{8}-[a-f0-9-]{27}|@|(?:\d[ ()+-]*){10}|[\w-]{36,}/i
export function displayText(input:unknown) {
  if (typeof input !== 'string' || input.length>2000 || sensitive.test(input)) return ''
  const text = input.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim()
  if (text.length <= 250) return text
  const chars = Array.from(text)
  return chars.length <= 250 ? text : [...chars.slice(0,200),'…',...chars.slice(-49)].join('')
}
export function staffName(user:{first_name?:unknown;last_name?:unknown}) {
  const name = displayText([user.first_name,user.last_name].filter(x=>typeof x==='string').join(' '))
  return name.length<=250 ? name : ''
}

const names:Record<string,string> = {
  draft:'Черновик',published:'Опубликовано',hidden:'Скрыто',pending:'На проверке',rejected:'Отклонено',
  fixed:'Фиксированная цена',from:'Цена «от»',range:'Диапазон',alternatives:'Несколько сумм',unspecified:'Без цены',
}
function value(key:string, raw:unknown):string {
  if (raw == null || raw==='') return 'Не указано'
  if (typeof raw==='boolean') return raw?'Да':'Нет'
  if (key==='amount' || key==='oldAmount') {
    const kopecks = BigInt(String(raw))
    const fraction = String(kopecks % 100n).padStart(2,'0').replace(/0+$/,'')
    return (kopecks / 100n).toLocaleString('ru-RU') + (fraction ? ','+fraction : '') + ' ₽'
  }
  if (key==='duration') return raw+' мин'
  if (key==='status' || key==='kind') return names[String(raw)] ?? 'Не указано'
  return displayText(String(raw)) || 'Значение скрыто'
}

type Price = { amount:number; max:number|null; old:number|null; label:string }
function prices(details:ChangeDetail[], old:Price[]=[], next:Price[]=[]) {
  const multiple = Math.max(old.length,next.length)>1
  for (let i=0;i<Math.max(old.length,next.length);i++) {
    const prefix = multiple ? 'Вариант '+(i+1)+' · ' : ''
    for (const [key,label] of [['label','Подпись варианта'],['amount','Стоимость'],['max','Верхняя граница'],['old','Старая цена']] as const) {
      const a = old[i]?.[key] ?? null
      const b = next[i]?.[key] ?? null
      if (a===b || (key==='label' && !a && !b)) continue
      const type = key==='label'?'label':'amount'
      details.push({label:prefix+label,before:value(type,a),after:value(type,b)})
    }
  }
}

function mediaChange(a:unknown,b:unknown) {
  const values=(v:unknown):unknown[]=>Array.isArray(v)?v:v?[v]:[]
  const old=values(a), next=values(b)
  if (!old.length && !next.length) return
  const removed=old.filter(item=>!next.includes(item)).length
  const added=next.filter(item=>!old.includes(item)).length
  if (removed && added) return 'Заменено'
  if (removed) return 'Удалено'
  if (added) return 'Добавлено'
  return 'Изменён порядок'
}

type Link = [string,string]
function selection(label:string, old:Link[], next:Link[]):ChangeDetail | undefined {
  // A concurrent edit can rename a linked object between the two SELECTs.
  // Compare membership and order by stable keys, never by display names.
  if (old.length===next.length && old.every(([id],i)=>next[i][0]===id)) return
  const titles = (list:Link[]) => list.map(([,title])=>displayText(title)||'Название скрыто').join(', ') || 'Нет'
  const previous = new Map(old), current = new Map(next)
  const removed = old.filter(([id])=>!current.has(id))
  const added = next.filter(([id])=>!previous.has(id))
  const reordered = !removed.length && !added.length
  const before = titles(reordered ? old : removed), after = titles(reordered ? next : added)
  if (before===after) return {label,note:'Изменено'}
  return {label:label+(reordered ? ' · порядок' : ' · изменения'),before,after}
}

export type History = {title:string|null; previousTitle?:string; details:ChangeDetail[]; unchanged?:boolean; status?:string}
export async function describeChange(db:PoolClient, entity:string, id:string, action:string, before?:Comparison):Promise<History|undefined> {
  if (before && before.entity !== entity) throw new Error('Audit entity mismatch')
  const fields = fieldsFor(entity)
  if (!fields || (!before && !action.endsWith('.create') && entity!=='adminAccess' && entity!=='review_sources')) return
  const deleted = action.endsWith('.delete')
  const old = before?.values
  const current = deleted ? undefined : (await auditState(db,entity,id)).values
  const title = displayText((current ?? old)?.title) || null
  const details:ChangeDetail[] = []
  const result:History = {title,details}
  if (!current || entity==='adminAccess' || action.endsWith('.import')) return result
  for (const [key,{mode,label}] of Object.entries(fields)) {
    const a=old?.[key], b=current[key]
    if (JSON.stringify(a)===JSON.stringify(b)) continue
    // A creation already has its own action and title. Never archive a copy of the form.
    if (!old && key!=='status' && mode!=='media') continue
    if (mode==='fact') details.push({label,note:'Изменено'})
    if (mode==='media') {
      const note=mediaChange(a,b)
      if (note) details.push({label,note})
    }
    if (mode==='prices') prices(details,Array.isArray(a)?a:[],Array.isArray(b)?b:[])
    if (mode==='reference') {
      const previous = Array.isArray(a) ? a : []
      const current = Array.isArray(b) ? b : []
      if (previous[0]===current[0]) continue
      const before = value(key,previous[1]), after = value(key,current[1])
      details.push(before===after ? {label,note:'Изменено'} : {label,before,after})
    }
    if (mode==='links') {
      const detail=selection(label,Array.isArray(a)?a:[],Array.isArray(b)?b:[])
      if (detail) details.push(detail)
    }
    if (mode==='value') {
      if (key==='title') result.previousTitle = displayText(a) || undefined
      if (key==='status' && typeof b==='string') result.status=b
      const before = value(key,a), after = value(key,b)
      if (!old) details.push({label,note:after})
      else details.push(before===after ? {label,note:'Изменено'} : {label,before,after})
    }
  }
  if (old && !details.length) result.unchanged=true
  return result
}
