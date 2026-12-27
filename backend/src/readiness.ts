import http from 'node:http'
import https from 'node:https'
import { observedStorage } from './dependencies.js'
import { Client } from 'minio'
import type { Pool } from 'pg'
import type { storageConfig } from './config.js'
import { schemaReady } from './db/schema.js'

export function createReadiness(pool: Pool, storage: ReturnType<typeof storageConfig>) {
  const { bucket, ...options } = storage
  // A probe timeout must never interrupt a deletion on the worker's connection.
  const agent = storage.useSSL ? new https.Agent({ keepAlive: true }) : new http.Agent({ keepAlive: true })
  const client = observedStorage(new Client({ ...options, transportAgent: agent }))
  let pending: Promise<boolean> | undefined
  async function probe() {
    let timer: NodeJS.Timeout | undefined
    try {
      return await Promise.race([
        Promise.all([schemaReady(pool), client.bucketExists(bucket)]).then(results => results.every(Boolean)),
        new Promise<false>(resolve => {
          timer = setTimeout(() => { agent.destroy(); resolve(false) }, 4000)
        }),
      ])
    } catch {
      agent.destroy()
      return false
    } finally {
      clearTimeout(timer)
      pending = undefined
    }
  }
  return { check: () => pending ??= probe(), close: () => agent.destroy() }
}
