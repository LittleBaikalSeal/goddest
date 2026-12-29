import { z } from 'zod'
import type { PoolClient } from 'pg'
import { ContentError } from '../content-errors.js'
import { recordChanges } from './audit.js'

type OrderedTable = 'services' | 'price_items' | 'price_categories'
  | 'loyalty_offers' | 'promotions' | 'products'
type Actor = { actor: 'telegram' | 'development'; telegramId?: string; requestId: string }

export async function saveOrder(db: PoolClient, table: OrderedTable, input: unknown, actor: Actor) {
  const { rows } = z.strictObject({
    rows: z.array(z.strictObject({
      id: z.uuid().toLowerCase(), revision: z.uuid(), position: z.int().min(0).max(99999),
    })).min(1).max(table === 'price_items' ? 2000 : 300)
      .refine(rows => new Set(rows.map(r => r.id)).size === rows.length),
  }).parse(input)

  // Lock in stable order. Even a complete price list takes one round trip
  // per phase, and any stale revision aborts the entire change.
  const data = JSON.stringify(rows)
  const position = table === 'services' ? 'coalesce(t.menu_position,t.position)' : 't.position'
  const assignment = table === 'services'
    ? 'menu_position=CASE WHEN t.menu_position IS NOT NULL THEN p.position END, position=CASE WHEN t.menu_position IS NULL THEN p.position ELSE t.position END'
    : 'position=p.position'
  const locked = await db.query(
    `SELECT t.id,t.title,${position} AS position FROM ${table} t JOIN jsonb_to_recordset($1::jsonb) AS p(id uuid,revision uuid)
       ON t.id=p.id AND t.revision=p.revision ORDER BY t.id FOR UPDATE OF t`, [data],
  )
  if (locked.rowCount !== rows.length) throw new ContentError(412, 'STALE_REVISION', 'Список изменился. Обновите его.')
  const order = new Map(locked.rows.map(row=>[row.id,{title:row.title,from:row.position,to:row.position}]))
  for (const row of rows) order.get(row.id)!.to=row.position
  const updated = await db.query<{ id: string; old: string; revision: string }>(
    `UPDATE ${table} t SET ${assignment}
       FROM jsonb_to_recordset($1::jsonb) AS p(id uuid,revision uuid,position integer)
       WHERE t.id=p.id RETURNING t.id,p.revision AS old,t.revision`, [data],
  )
  await recordChanges(db, updated.rows.map(row => ({
    ...actor, action: table + '.order', entity: table, entityId: row.id,
    oldRevision: row.old, newRevision: row.revision, fields: ['position'],
  })),order)
}
