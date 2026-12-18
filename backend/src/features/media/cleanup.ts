import type { Media } from './files.js'
import { z } from 'zod'
import type { Client } from 'minio'
import type { Pool, PoolClient } from 'pg'
import { logger } from '../../logger.js'
import { schemaReady } from '../../db/schema.js'

// Shared with both deletion paths. Backup owns the exclusive side of this lock.
// Leave the database session idle during MinIO I/O, without an open transaction.
async function withGcLock(pool: Pool, run: (client: PoolClient) => Promise<void>) {
  const client = await pool.connect()
  let locked = false
  let broken = false
  try {
    locked = (await client.query('SELECT pg_try_advisory_lock_shared(81020,1) AS acquired')).rows[0].acquired
    if (locked) await run(client)
    return locked
  } finally {
    if (locked) {
      try { await client.query('SELECT pg_advisory_unlock_shared(81020,1)') } catch { broken = true }
    }
    client.release(broken)
  }
}

// A single worker resumes durable tombstones first. The UPDATE and its trigger
// recheck expiry and references under the row lock before any S3 operation.
export async function collectMedia(pool: Pool, storage: Pick<Client, 'removeObject'>, bucket: string) {
  if (!await schemaReady(pool)) return
  const { rows } = await pool.query<{ id: string }>(`
    SELECT id FROM media_assets
    WHERE (state='deleting' AND coalesce(next_attempt_at,now())<=now())
       OR (state IN ('ready','failed') AND expires_at<=now())
    ORDER BY state='deleting' DESC, expires_at, id`)
  for (const { id } of rows) {
    const acquired = await withGcLock(pool, async client => {
      try {
        const result = await client.query<{ object_key: string }>(`
          UPDATE media_assets SET state='deleting'
          WHERE id=$1 AND (state='deleting' OR (state IN ('ready','failed') AND expires_at<=now()))
            AND NOT media_in_use(id)
          RETURNING object_key`, [id])
        if (!result.rowCount) return
        const variants = await client.query<{ object_key: string }>(
          'SELECT object_key FROM media_variants WHERE asset_id=$1', [id])
        // S3 DELETE also succeeds on an absent key. Retain all keys until the last acknowledgement.
        for (const row of [...variants.rows, ...result.rows]) await storage.removeObject(bucket, row.object_key)
        await client.query("DELETE FROM media_assets WHERE id=$1 AND state='deleting'", [id])
      } catch {
        logger.error({ id }, 'Удаление медиа не завершено')
        await client.query(`UPDATE media_assets SET next_attempt_at=now()+interval '1 hour', attempts=attempts+1
          WHERE id=$1 AND state='deleting'`, [id])
      }
    })
    if (!acquired) return
  }
}

// Restrict the sweep to our generated names. Never delete an unrecognised import,
// a pending video output, or anything referenced by either inventory table.
const managed = /^(?:originals\/([a-f0-9-]{36})\/source|variants\/([a-f0-9-]{36})\/(?:(?:work-preview|thumb|portrait|image)\/1\.webp|playback\/1\.mp4))$/

export async function collectOrphans({ pool, storage, bucket }: Media) {
  if (!await schemaReady(pool)) return
  const cutoff = Date.now() - 12 * 3600_000
  for (const prefix of ['originals/', 'variants/']) {
    for await (const object of storage.listObjectsV2(bucket, prefix, true)) {
      const key = object.name
      if (!key || !(object.lastModified?.getTime() < cutoff)) continue
      const match = managed.exec(key)
      if (!match) continue
      const id = match[1] ?? match[2]
      if (!z.uuidv4().safeParse(id).success) continue
      const acquired = await withGcLock(pool, async client => {
        const exists = await client.query(`SELECT FROM media_assets WHERE object_key=$1
          OR (id=$2 AND state IN ('processing','uploading','deleting'))
          UNION ALL SELECT FROM media_variants WHERE object_key=$1`, [key, id])
        if (!exists.rowCount) await storage.removeObject(bucket, key)
      })
      if (!acquired) return
    }
  }
}
