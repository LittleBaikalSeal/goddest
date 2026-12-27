import { Router } from 'express'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { Pool } from 'pg'
import { z } from 'zod'
import type { HistoryEntry, HistoryOption, HistoryPage } from '../../../../shared/history.js'
import { ContentError, contentErrors } from '../../content-errors.js'
import type { History } from '../../db/history.js'
import { displayText } from '../../db/history.js'

const sections = {
  services:'Услуги', service_categories:'Категории услуг', price_items:'Прайс', price_categories:'Категории прайса',
  specialist:'Специалисты', specialization:'Специализации', equipment:'Аппараты', works:'Работы',
  reviews:'Отзывы', review_sources:'Источники отзывов', promotions:'Акции', articles:'Статьи и новости',
  loyalty_program:'Программа лояльности', loyalty_offers:'Услуги за баллы', product:'Космецевтика',
  branch:'Филиалы', adminAccess:'Управление доступом',
}
type Entity = keyof typeof sections
const actions = {
  create:'Добавление', update:'Изменение', delete:'Удаление', status:'Смена статуса', order:'Изменение порядка',
  gallery:'Фотографии филиала', pin:'Закрепление отзыва', unpin:'Открепление статьи', import:'Загрузка отзывов',
  invite:'Создание приглашения', cancel:'Отмена приглашения', request:'Заявка на доступ', approve:'Подтверждение заявки',
  reject:'Отклонение заявки', grant:'Выдача доступа', revoke:'Отзыв доступа',
}
type Action = keyof typeof actions
const access:Partial<Record<Action,string>> = {
  invite:'Создано приглашение',cancel:'Приглашение отменено',request:'Подана заявка на доступ',
  approve:'Заявка подтверждена',reject:'Заявка отклонена',grant:'Предоставлен доступ администратору',revoke:'Доступ администратора отозван',
}
const objects:Record<Entity,[noun:string,feminine:0|1]> = {
  services:['услуга',1],service_categories:['категория услуг',1],price_items:['процедура',1],
  price_categories:['категория прайса',1],specialist:['специалист',0],specialization:['специализация',1],
  equipment:['аппарат',0],works:['работа',1],reviews:['отзыв',0],review_sources:['источник отзывов',0],
  promotions:['акция',1],articles:['статья',1],loyalty_program:['программа лояльности',1],
  loyalty_offers:['услуга за баллы',1],product:['товар',0],branch:['филиал',0],adminAccess:['доступ',0],
}
function describe(entity:Entity, action:Action, h:History|null) {
  if (access[action]) return access[action]
  if (action==='order') return 'Изменён порядок показа'
  if (action==='gallery') return 'Изменены фотографии филиала'
  if (action==='import') return 'Загружены отзывы'
  if (action==='unpin') return 'Статья откреплена'
  const [noun,female]=objects[entity]
  const verb = (base:string) => (female ? base.replace(/ён$/,'ен')+'а' : base)+' '+noun
  if (action==='create') return verb('Добавлен')
  if (action==='delete') return verb('Удалён')
  if (h?.status==='published') return verb('Опубликован')
  if (h?.status==='hidden') return verb('Скрыт')
  if (h?.status==='rejected') return 'Отзыв отклонён'
  if (action==='status' || h?.status) return 'Изменён статус публикации'
  if (action==='pin') return 'Изменено закрепление отзыва'
  if (entity==='price_items' && h?.details.some(d=>/Стоимость|цена|граница|вариант/.test(d.label))) return 'Изменена стоимость процедуры'
  if (h?.details.length===1 && h.details[0].label==='Порядок показа') return 'Изменён порядок показа'
  return verb('Изменён')
}

const options = (values:Record<string,string>) => Object.entries(values).map(([value,label])=>({value,label}))
const filters = z.strictObject({
  employee:z.union([z.uuid(),z.literal('local')]).optional(),
  section:z.enum(sectionsKeys()).optional(), action:z.enum(Object.keys(actions) as Action[]).optional(),
  from:z.iso.date().refine(v=>!v.startsWith('0000')).optional(), to:z.iso.date().refine(v=>!v.startsWith('0000')).optional(),
  q:z.string().trim().max(250).regex(/^[^\0]*$/).optional(),
  cursor:z.string().max(150).regex(/^[a-zA-Z0-9_-]+$/)
    .refine(s=>Buffer.from(s,'base64url').toString('base64url')===s)
    .transform(s=>Buffer.from(s,'base64url').toString().split('|'))
    .pipe(z.tuple([z.iso.datetime({precision:6}).refine(v=>!v.startsWith('0000')),z.uuid()])).optional(),
}).refine(f=>!f.from || !f.to || f.from<=f.to)
function sectionsKeys() { return Object.keys(sections) as Entity[] }
type Filter = z.infer<typeof filters>
type Row = {
  id:string; stamp:string; day:string; time:string; employee:string|null; actor:string
  entity:Entity|'products'; action:Action; history:History|null
}

// Only known employee operations. File processing, migrations and system imports stay out of the feed.
const operation = `CASE WHEN split_part(action,'.',2)='update' AND changes#>>'{history,status}' IS NOT NULL
  THEN 'status' ELSE split_part(action,'.',2) END`
const visible = `actor <> 'system' AND entity <> 'media' AND entity=ANY($1)
  AND split_part(action,'.',2)=ANY($2) AND (changes#>>'{history,unchanged}') IS DISTINCT FROM 'true'`
const scope = [[...sectionsKeys(),'products'],Object.keys(actions)]
const employeeLabel = (actor:string,name:unknown) => actor==='development'?'Локальный режим':displayText(name)||'Имя не записано'

async function employees(pool:Pool):Promise<HistoryOption[]> {
  // The first event is an opaque, stable filter key even when the display name changes.
  const {rows} = await pool.query(`SELECT DISTINCT ON (telegram_id)
    last_value(id) OVER (PARTITION BY telegram_id ORDER BY occurred_at DESC,id DESC
      ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS id,actor,changes->>'employee' AS name
    FROM admin_audit WHERE ${visible} ORDER BY telegram_id,occurred_at DESC,id DESC`,scope)
  const counts=new Map<string,number>()
  return rows.map(({id,actor,name})=>{
    const label=employeeLabel(actor,name)
    const n=(counts.get(label)??0)+1
    counts.set(label,n)
    return {value:actor==='development'?'local':id,label:n===1?label:label+' ('+n+')'}
  })
}

export async function readHistory(pool:Pool, f:Filter):Promise<HistoryPage> {
  const args:unknown[]=[...scope]
  function param(value:unknown) { return '$'+args.push(value) }
  const where=[visible]
  if (f.employee==='local') where.push("actor='development'")
  else if (f.employee) where.push(`telegram_id=(SELECT telegram_id FROM admin_audit WHERE id=${param(f.employee)})`)
  if (f.section) where.push(f.section==='product'?"entity IN ('product','products')":'entity='+param(f.section))
  if (f.action) where.push(operation+'='+param(f.action))
  if (f.from) where.push(`occurred_at >= (${param(f.from)}::date::timestamp AT TIME ZONE 'Europe/Moscow')`)
  if (f.to) where.push(`occurred_at < ((${param(f.to)}::date+1)::timestamp AT TIME ZONE 'Europe/Moscow')`)
  if (f.q) where.push(`strpos(lower(concat_ws(' ',changes#>>'{history,title}',changes#>>'{history,previousTitle}')),lower(${param(f.q)}))>0`)
  if (f.cursor) where.push(`(occurred_at,id)<(${param(f.cursor[0])}::timestamptz,${param(f.cursor[1])}::uuid)`)
  const {rows}=await pool.query<Row>(`SELECT id,actor,entity,${operation} AS action,
    changes->>'employee' AS employee,changes->'history' AS history,
    to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp,
    to_char(occurred_at AT TIME ZONE 'Europe/Moscow','DD.MM.YYYY') AS day,
    to_char(occurred_at AT TIME ZONE 'Europe/Moscow','HH24:MI') AS time
    FROM admin_audit WHERE ${where.join(' AND ')} ORDER BY occurred_at DESC,id DESC LIMIT 31`,args)
  const cursor=(r:Row)=>Buffer.from(r.stamp+'|'+r.id).toString('base64url')
  const items=rows.slice(0,30).map((r):HistoryEntry=>{
    const entity=r.entity==='products'?'product':r.entity
    return {key:cursor(r),day:r.day,time:r.time,employee:employeeLabel(r.actor,r.employee),
      section:sections[entity],description:describe(entity,r.action,r.history),
      title:r.history?.title ?? null,details:r.history?.details ?? []}
  })
  const result:HistoryPage={items,next:rows.length>30?items[29].key:null}
  if (!f.cursor) result.filters={employee:await employees(pool),section:options(sections),action:options(actions)}
  return result
}

export function historyRouter(pool?:Pool) {
  const router=Router()
  router.use((_req,res,next)=>{
    if (res.locals.adminSession?.role!=='owner') throw new ContentError(403,'FORBIDDEN','Раздел доступен только владельцу.')
    next()
  })
  router.get('/help',async (_req,res)=>{
    const bundled = new URL('../../history.md',import.meta.url)
    const file = existsSync(bundled) ? bundled : new URL('../../../../frontend/src/features/admin/help/pages/history.md',import.meta.url)
    res.type('text/plain').send(await readFile(file,'utf8'))
  })
  router.get('/',async (req,res)=>{
    if (!pool) throw new ContentError(503,'DEPENDENCY_UNAVAILABLE','История временно недоступна.')
    const query=filters.safeParse(req.query)
    // Zod's unrecognized_keys diagnostic includes verbatim user input.
    if (!query.success) throw new ContentError(422,'VALIDATION_FAILED','Проверьте фильтры истории.')
    res.json(await readHistory(pool,query.data))
  })
  return router.use(contentErrors)
}
