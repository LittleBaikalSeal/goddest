import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Client, Pool } from 'pg'

export const migrationsDir = fileURLToPath(new URL('../../migrations/', import.meta.url))
export const checksums = Object.fromEntries(readdirSync(migrationsDir)
  .filter(name => /^\d+-.+\.(mjs|sql)$/.test(name)).sort()
  .map(file => [file.replace(/\.[^.]+$/, ''), createHash('sha256').update(readFileSync(join(migrationsDir, file))).digest('hex')]))

export async function schemaReady(db: Pool | Client, allowPending = false) {
  const { rows } = await db.query<{ name: string, checksum: string }>(
    'SELECT name,checksum FROM public.pgmigrations ORDER BY id')
  const expected = Object.keys(checksums)
  return expected.length > 0 && (allowPending || rows.length === expected.length) &&
    rows.every((row, i) => row.name === expected[i] && row.checksum === checksums[row.name])
}
