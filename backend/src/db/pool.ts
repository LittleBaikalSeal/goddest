import { Pool, type PoolClient, type PoolConfig } from 'pg'
import { setTimeout as delay } from 'node:timers/promises'
import { logger } from '../logger.js'

export function createPool(config: PoolConfig) {
  const pool = new Pool(config)
  const report = (error: NodeJS.ErrnoException) => {
    logger.error({ code: error.code }, 'Ошибка соединения PostgreSQL')
  }
  // pg-pool handles only idle clients. A checked-out socket can fail between queries.
  pool.on('error', report)
  pool.on('acquire', client => client.on('error', report))
  pool.on('release', (_, client) => client.off('error', report))
  return pool
}

// The callback may run again after a deadlock or serialization failure.
// Keep network calls and other non-transactional effects outside it.
export async function transaction<T>(
  pool: Pool | PoolClient, run: (client: PoolClient) => Promise<T>,
  isolation: 'read committed' | 'repeatable read' | 'serializable' = 'read committed',
): Promise<T> {
  const begin = {
    'read committed': 'BEGIN',
    'repeatable read': 'BEGIN ISOLATION LEVEL REPEATABLE READ',
    serializable: 'BEGIN ISOLATION LEVEL SERIALIZABLE',
  }[isolation]
  for (let attempt = 0; ; attempt++) {
    // A worker holding a session-level advisory lock must reuse its connection.
    const borrowed = 'release' in pool
    const client = borrowed ? pool : await pool.connect()
    let broken = false
    try {
      await client.query(begin)
      const result = await run(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      try { await client.query('ROLLBACK') } catch { broken = true }
      const code = (error as NodeJS.ErrnoException | null)?.code
      if (broken || attempt >= 2 || (code !== '40001' && code !== '40P01')) throw error
    } finally {
      if (!borrowed) client.release(broken)
    }
    await delay(25 * (attempt + 1) + Math.random() * 25)
  }
}
