import type { PoolClient } from 'pg'
import { z } from 'zod'
import { describeChange, employeeName, displayText, type History } from './history.js'
import type { Comparison } from './history-fields.js'
export { auditState } from './history-fields.js'

const identifier = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/)
const eventSchema = z.strictObject({
  actor: z.enum(['telegram', 'bot', 'development', 'system']),
  telegramId: z.string().regex(/^[1-9][0-9]*$/).optional(),
  requestId: z.uuid(), action: identifier, entity: identifier, entityId: z.uuid(),
  oldRevision: z.uuid().optional(), newRevision: z.uuid().optional(), importId: z.uuid().optional(),
  subjectId: z.string().regex(/^[1-9][0-9]*$/).optional(),
  fields: z.array(identifier).max(100),
})

type Change = z.input<typeof eventSchema> & { before?: Comparison }
type Order = { title:string; from:number; to:number }

// Only the curated differences enter JSON. Never serialize the comparison input.
export async function recordChange(client: PoolClient, {before,...event}: Change) {
  const history = await describeChange(client,event.entity,event.entityId,event.action,before)
  return insert(client,[{...eventSchema.parse(event),history}])
}

export async function recordChanges(client: PoolClient, events: z.input<typeof eventSchema>[], order?:Map<string,Order>) {
  return insert(client,z.array(eventSchema).parse(events).map(event=>{
    const row=order?.get(event.entityId)
    if (!row) return event
    const details = row.from===row.to ? [] : [{label:'Порядок показа',before:String(row.from),after:String(row.to)}]
    return {...event,history:{title:displayText(row.title)||null,details,unchanged:!details.length}}
  }))
}

async function insert(client:PoolClient, rows: Array<z.output<typeof eventSchema> & {history?:History}>) {
  await client.query(`INSERT INTO admin_audit
    (actor, telegram_id, request_id, action, entity, entity_id, old_revision, new_revision, changes, import_id)
    SELECT actor,"telegramId","requestId",action,entity,"entityId","oldRevision","newRevision",
      jsonb_build_object('fields',fields)
      || CASE WHEN history IS NOT NULL THEN jsonb_build_object('history',history) ELSE '{}'::jsonb END
      || CASE WHEN history IS NOT NULL AND $2::text IS NOT NULL AND actor IN ('telegram','bot') THEN jsonb_build_object('employee',$2::text) ELSE '{}'::jsonb END
      || CASE WHEN entity='adminAccess' THEN
        jsonb_build_object('subjectId',"subjectId",'result','success') ELSE '{}'::jsonb END,"importId"
    FROM jsonb_to_recordset($1::jsonb) AS e(actor text,"telegramId" bigint,"requestId" uuid,action text,entity text,
      "entityId" uuid,"oldRevision" uuid,"newRevision" uuid,fields jsonb,"importId" uuid,"subjectId" text,history jsonb)`, [JSON.stringify(rows),employeeName.getStore() || null])
}
