import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { recordChanges } from '../../dist/db/audit.js'
import { itemKey } from './mapping.mjs'

// Preserve the workbook order within mixed sections. Leave older offers
// available after the current rows, in their original relative order.
export async function orderRetained(db) {
  const action = 'catalogue.customerOrder20261201'
  if ((await db.query('SELECT FROM admin_audit WHERE action=$1 LIMIT 1',[action])).rowCount) return 0
  const retained = [31,83,91,92,102,104,110,116,117,118,119,120,126,127,220,221,225,226,231,245,475]
  const {rows} = await db.query(`SELECT i.id,i.revision,p.position FROM price_items i
    JOIN price_item_categories p ON i.id=p.price_item_id WHERE i.source_key=ANY($1::text[])`,[retained.map(itemKey)])
  assert.equal(rows.length,retained.length)
  assert(rows.every(r=>r.position<600))
  const requestId = randomUUID()
  await db.query(`UPDATE price_item_categories SET position=position+1000
    WHERE price_item_id=ANY($1::uuid[])`,[rows.map(r=>r.id)])
  const current = await db.query('SELECT id,revision FROM price_items WHERE id=ANY($1::uuid[])',[rows.map(r=>r.id)])
  const next = new Map(current.rows.map(r=>[r.id,r.revision]))
  await recordChanges(db,rows.map(r=>({action,requestId,actor:'development',entity:'price_items',entityId:r.id,
    fields:['placements'],oldRevision:r.revision,newRevision:next.get(r.id)})))
  return rows.length
}
