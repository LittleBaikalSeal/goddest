import '../process-errors.js'
import { log, elapsed } from '../logger.js'
import { runner } from 'node-pg-migrate'
import { Client } from 'pg'
import { databaseConfig } from '../config.js'
import { checksums, migrationsDir, schemaReady } from '../db/schema.js'

const start = performance.now()
log('info','migration.started')
const client = new Client(databaseConfig(process.env, 'migrator'))
await client.connect()
try {
  const history = await client.query(`SELECT FROM information_schema.columns
    WHERE table_schema='public' AND table_name='pgmigrations' AND column_name='checksum'`)
  if (history.rowCount && !await schemaReady(client, true)) throw new Error('Migration history or checksum mismatch')
  await client.query("SELECT set_config('goddess.migrations',$1,false)", [JSON.stringify(checksums)])
  await runner({
    dbClient: client, dir: migrationsDir, migrationsTable: 'pgmigrations', direction: 'up',
    checkOrder: true, singleTransaction: true,
    logger: {
      info: () => {},
      warn: () => log('warn','migration.warning'),
      error: () => {}, // The thrown error is classified once by process-errors.
    },
  })
  if (!await schemaReady(client)) throw new Error('Migration history or checksum mismatch')
  log('info','migration.completed',{durationMs:elapsed(start)})
} finally {
  await client.end()
}
