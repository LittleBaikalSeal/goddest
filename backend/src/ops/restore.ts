import '../process-errors.js'
import { log, elapsed } from '../logger.js'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Client } from 'pg'
import { databaseConfig } from '../config.js'
import { bucket, checksum, checkPostgresVersion, inventory, directory, dump, manifest, postgres, storage, verify } from './archive.js'

const start = performance.now()
log('info','restore.started')
const data = manifest.parse(JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8')))
await verify(dump, data.dump)
for (const { sha } of data.objects) await verify(join(directory, sha), sha)

const db = databaseConfig(process.env, 'migrator')
const client = new Client(db)
await client.connect()
try {
  await checkPostgresVersion(client)
  await client.query('SELECT pg_advisory_lock(81020, 1)')
  const result = await client.query("SELECT 1 FROM pg_tables WHERE schemaname='public' LIMIT 1")
  if (result.rowCount) throw new Error('Restore requires an empty database')
  if (!await storage.bucketExists(bucket)) throw new Error('Missing target bucket')
  for await (const _object of storage.listObjectsV2(bucket, '', true)) {
    throw new Error('Restore requires an empty bucket')
  }
  for (const { key, sha } of data.objects) {
    await storage.fPutObject(bucket, key, join(directory, sha))
    if (await checksum(await storage.getObject(bucket, key)) !== sha) throw new Error('Object integrity error')
  }
  await postgres(db, 'pg_restore', ['--exit-on-error', '--single-transaction', '--no-owner',
    '--dbname', client.database!, dump])
  const restored = await inventory(client)
  const expected = new Map(data.objects.map(o => [o.key, o.sha]))
  if (restored.objects.length !== expected.size || expected.size !== data.objects.length ||
      restored.objects.some(row => expected.get(row.key) !== row.sha) ||
      restored.unfinished.join() !== [...data.unfinished].sort().join()) {
    throw new Error('Manifest differs from restored database')
  }
  log('info','restore.verified',{objects:restored.objects.length,unfinished:data.unfinished.length,durationMs:elapsed(start)})
} finally {
  await client.end()
}
