import { z } from 'zod'
import type { PoolClient } from 'pg'
import { ContentError } from '../content-errors.js'
import { recordChange } from './audit.js'

export async function saveOrder(db: PoolClient, table: 'services' | 'service_categories' | 'loyalty_offers' | 'promotions' | 'products', input: unknown, actor: { actor: 'telegram' | 'development'; telegramId?: string; requestId: string }) {
  const { rows } = z
    .strictObject({
      rows: z
        .array(z.strictObject({ id: z.uuid(), revision: z.uuid(), position: z.int().min(0).max(99999) }))
        .min(1)
        .max(300),
    })
    .parse(input)
  for (const row of rows.sort((a, b) => a.id.localeCompare(b.id))) {
    const current = await db.query(`SELECT FROM ${table} WHERE id=$1 AND revision=$2 FOR UPDATE`, [
      row.id,
      row.revision,
    ])
    if (!current.rowCount) throw new ContentError(412, 'STALE_REVISION', 'Список изменился. Обновите его.')
    await db.query(`UPDATE ${table} SET position=$2 WHERE id=$1`, [row.id, row.position])
    const updated = await db.query(`SELECT revision FROM ${table} WHERE id=$1`, [row.id])
    await recordChange(db, {
      ...actor,
      action: table + '.order',
      entity: table,
      entityId: row.id,
      oldRevision: row.revision,
      newRevision: updated.rows[0].revision,
      fields: ['position'],
    })
  }
}
