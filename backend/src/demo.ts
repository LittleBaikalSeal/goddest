import './process-errors.js'
import { observedStorage } from './dependencies.js'
import { Client } from 'minio'
import { createApp } from './app.js'
import { runtimeConfig } from './config.js'
import { createPool } from './db/pool.js'
import { createReadiness } from './readiness.js'

// Separate process entry point. Never start admin auth, delivery or background workers.
const { host, port, infrastructure } = runtimeConfig(process.env)
if (!infrastructure || process.env.NODE_ENV !== 'production' || process.env.ADMIN_DEV_MODE) {
  throw new Error('Public demo requires production with PostgreSQL and MinIO')
}
const pool = createPool({ ...infrastructure.database, options: '-c default_transaction_read_only=on' })
const readiness = createReadiness(pool, infrastructure.storage)
const media = {
  pool, storage: observedStorage(new Client(infrastructure.storage)),
  bucket: infrastructure.storage.bucket, tmpDir: infrastructure.media.tmpDir,
}
const server = createApp({ mode: 'public' }, undefined, readiness.check, media).listen(port, host)
function shutdown() {
  server.close(async () => {
    readiness.close()
    await pool.end()
  })
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
