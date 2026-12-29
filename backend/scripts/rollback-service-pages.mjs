// Run from the release being rolled back, before switching to the previous API.
import assert from 'node:assert/strict'
import { Client } from 'pg'
import { runner } from 'node-pg-migrate'
import { databaseConfig } from '../dist/config.js'
import { checksums, migrationsDir, schemaReady } from '../dist/db/schema.js'

const name = '1797465630000-service-pages'
assert.equal(process.argv[2], '--confirm-' + name)
assert.equal(Object.keys(checksums).at(-1), name, 'Use the exact normalization release')
const db = new Client(databaseConfig(process.env, 'migrator'))
await db.connect()
try {
  assert(await schemaReady(db), 'Unexpected migration history')
  await runner({
    dbClient: db, dir: migrationsDir, migrationsTable: 'pgmigrations', direction: 'down',
    count: 1, file: name, checkOrder: true, singleTransaction: true,
    logger: { info() {}, warn() {}, error() {} },
  })
  assert(await schemaReady(db, true))
  assert.equal((await db.query('SELECT FROM pgmigrations WHERE name=$1', [name])).rowCount, 0)
  console.log('Restored the previous service model.')
} finally {
  await db.end()
}
