import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { observedStorage } from '../dependencies.js'
import { Client } from 'minio'
import type { Client as PgClient } from 'pg'
import { z } from 'zod'
import { type databaseConfig, storageConfig } from '../config.js'

const digest = z.string().regex(/^[0-9a-f]{64}$/)
export const manifest = z.strictObject({
  version: z.literal(1),
  dump: digest,
  objects: z.array(z.strictObject({ key: z.string().min(1), sha: digest })),
  unfinished: z.array(z.uuid()),
})
export const directory = join(process.env.BACKUP_DIR || '/backups',
  z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/).parse(process.argv[2]))

export async function inventory(client: PgClient) {
  const objects = await client.query<{ key: string, sha: string }>(`
    WITH retained AS (
      SELECT id,object_key,sha256 FROM media_assets
      WHERE state NOT IN ('uploading','deleting') AND sha256 IS NOT NULL
    )
    SELECT object_key AS key, encode(sha256,'hex') AS sha FROM retained
    UNION ALL SELECT v.object_key, encode(v.sha256,'hex')
    FROM media_variants v JOIN retained ON retained.id=v.asset_id`)
  const pending = await client.query<{ id: string }>(`SELECT id FROM media_assets
    WHERE state IN ('uploading','deleting') OR sha256 IS NULL ORDER BY id`)
  return { objects: objects.rows, unfinished: pending.rows.map(row => row.id) }
}
const { bucket: name, ...options } = storageConfig(process.env)
export const bucket = name
export const storage = observedStorage(new Client(options))
export const dump = join(directory, 'database.dump')

export async function checkPostgresVersion(client: PgClient) {
  const { rows } = await client.query('SHOW server_version_num')
  const major = Math.floor(Number(rows[0].server_version_num) / 10000)
  for (const tool of ['pg_dump', 'pg_restore']) {
    const { stdout } = await promisify(execFile)(tool, ['--version'])
    if (Number(stdout.match(/PostgreSQL\) (\d+)/)?.[1]) !== major) {
      throw new Error(`Use ${tool} for PostgreSQL ${major} before starting backup or restore`)
    }
  }
}

export async function checksum(data: AsyncIterable<Buffer>) {
  const hash = createHash('sha256')
  for await (const chunk of data) hash.update(chunk)
  return hash.digest('hex')
}

export async function verify(file: string, expected: string) {
  if (await checksum(createReadStream(file)) !== expected) throw new Error('Checksum mismatch: ' + file)
}

// Never pass credentials on the command line.
export async function postgres(db: ReturnType<typeof databaseConfig>, tool: 'pg_dump' | 'pg_restore', args: string[]) {
  const url = db.connectionString ? new URL(db.connectionString) : null
  const env = {
    PATH: process.env.PATH,
    PGHOST: url?.hostname ?? db.host, PGPORT: url?.port || String(db.port ?? 5432),
    PGUSER: url ? decodeURIComponent(url.username) : db.user,
    PGPASSWORD: url ? decodeURIComponent(url.password) : String(db.password),
    PGDATABASE: url ? decodeURIComponent(url.pathname.slice(1)) : db.database,
    PGSSLMODE: url?.searchParams.get('sslmode') ?? process.env.PGSSLMODE,
  }
  await promisify(execFile)(tool, ['--no-password', ...args], { env })
}
