import '../process-errors.js'
import { log, elapsed } from '../logger.js'
import { createReadStream } from 'node:fs'
import { mkdir, rename, writeFile, stat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from 'pg'
import { databaseConfig } from '../config.js'
import { bucket, checksum, checkPostgresVersion, inventory, directory, dump, manifest, postgres, storage, verify } from './archive.js'

process.umask(0o077)
const start = performance.now()
log('info','backup.started')
const db = databaseConfig(process.env, 'backup')
const client = new Client(db)
await client.connect()
try {
  await checkPostgresVersion(client)
  await mkdir(directory)
  // Keep the session lock until every object has been verified.
  await client.query('SELECT pg_advisory_lock(81020, 1)')
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const snapshot = await client.query('SELECT pg_export_snapshot() AS token')
  const snapshotFiles = await inventory(client)
  await postgres(db, 'pg_dump', ['--format=custom', '--no-comments', '--snapshot', snapshot.rows[0].token, '--file', dump])
  await client.query('COMMIT')
  const data = manifest.parse({
    version: 1, dump: await checksum(createReadStream(dump)), ...snapshotFiles,
  })
  for (const { key, sha } of data.objects) {
    const file = join(directory, sha)
    await storage.fGetObject(bucket, key, file)
    await verify(file, sha)
  }
  const temp = join(directory, 'manifest.tmp')
  await writeFile(temp, JSON.stringify(data))
  await rename(temp, join(directory, 'manifest.json'))
  let bytes = 0
  for (const file of await readdir(directory)) bytes += (await stat(join(directory,file))).size
  log('info','backup.verified',{objects:data.objects.length,unfinished:data.unfinished.length,bytes,durationMs:elapsed(start)})
} finally {
  await client.end()
}
