import type { PoolClient } from 'pg'
import { z } from 'zod'

const identifier = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/)
const eventSchema = z.strictObject({
  actor: z.enum(['telegram', 'bot', 'development', 'system']),
  telegramId: z.string().regex(/^[1-9][0-9]*$/).optional(),
  requestId: z.uuid(), action: identifier, entity: identifier, entityId: z.uuid(),
  oldRevision: z.uuid().optional(), newRevision: z.uuid().optional(), importId: z.uuid().optional(),
  fields: z.array(identifier).max(100),
})

// Accept field names only. Never copy a form, initData or file URLs into the log.
export async function recordChange(client: PoolClient, event: z.input<typeof eventSchema>) {
  const e = eventSchema.parse(event)
  await client.query(`INSERT INTO admin_audit
    (actor, telegram_id, request_id, action, entity, entity_id, old_revision, new_revision, changes, import_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
  [e.actor, e.telegramId, e.requestId, e.action, e.entity, e.entityId,
    e.oldRevision, e.newRevision, { fields: e.fields }, e.importId])
}
