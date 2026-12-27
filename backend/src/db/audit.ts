import type { PoolClient } from 'pg'
import { z } from 'zod'

const identifier = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/)
const eventSchema = z.strictObject({
  actor: z.enum(['telegram', 'bot', 'development', 'system']),
  telegramId: z.string().regex(/^[1-9][0-9]*$/).optional(),
  requestId: z.uuid(), action: identifier, entity: identifier, entityId: z.uuid(),
  oldRevision: z.uuid().optional(), newRevision: z.uuid().optional(), importId: z.uuid().optional(),
  subjectId: z.string().regex(/^[1-9][0-9]*$/).optional(),
  fields: z.array(identifier).max(100),
})

// Accept field names only. Never copy a form, initData or file URLs into the log.
export async function recordChange(client: PoolClient, event: z.input<typeof eventSchema>) {
  return recordChanges(client, [event])
}

export async function recordChanges(client: PoolClient, events: z.input<typeof eventSchema>[]) {
  const rows = z.array(eventSchema).parse(events)
  await client.query(`INSERT INTO admin_audit
    (actor, telegram_id, request_id, action, entity, entity_id, old_revision, new_revision, changes, import_id)
    SELECT actor,"telegramId","requestId",action,entity,"entityId","oldRevision","newRevision",
      jsonb_build_object('fields',fields) || CASE WHEN entity='adminAccess' THEN
        jsonb_build_object('subjectId',"subjectId",'result','success') ELSE '{}'::jsonb END,"importId"
    FROM jsonb_to_recordset($1::jsonb) AS e(actor text,"telegramId" bigint,"requestId" uuid,action text,entity text,
      "entityId" uuid,"oldRevision" uuid,"newRevision" uuid,fields jsonb,"importId" uuid,"subjectId" text)`, [JSON.stringify(rows)])
}
