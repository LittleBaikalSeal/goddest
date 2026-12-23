import { readFileSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { z } from 'zod'
import type { PoolConfig } from 'pg'

export function secret(env: NodeJS.ProcessEnv, key: string) {
  const file = env[key + '_FILE']
  return file ? readFileSync(file, 'utf8').trimEnd() : env[key] || undefined
}

const port = z.coerce.number().int().min(1).max(65535)
export function databaseConfig(env: NodeJS.ProcessEnv, role: 'app' | 'migrator' | 'backup' = 'app'): PoolConfig {
  const url = secret(env, { app: 'DATABASE_URL', migrator: 'MIGRATION_DATABASE_URL', backup: 'BACKUP_DATABASE_URL' }[role])
  const connection = url ? {
    connectionString: z.url({ protocol: /^postgres(ql)?$/ }).parse(url),
  } : {
    host: z.string().min(1).parse(env.PGHOST),
    port: port.parse(env.PGPORT ?? 5432),
    database: z.string().min(1).parse(env.PGDATABASE),
    user: z.literal('goddess_' + role).parse(env.PGUSER),
    password: z.string().min(1).parse(secret(env, 'PGPASSWORD')),
  }
  return {
    ...connection, max: z.coerce.number().int().positive().parse(env.PG_POOL_MAX ?? 10),
    connectionTimeoutMillis: 3000, idleTimeoutMillis: 30000,
    application_name: 'goddess-' + role,
    ...(role === 'app' && { lock_timeout: 2000, statement_timeout: 15000, idle_in_transaction_session_timeout: 30000 }),
  }
}

export function storageConfig(env: NodeJS.ProcessEnv) {
  return {
    endPoint: z.string().min(1).parse(env.MINIO_ENDPOINT),
    port: port.parse(env.MINIO_PORT ?? 9000),
    useSSL: z.stringbool().parse(env.MINIO_USE_SSL ?? 'false'),
    bucket: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/).parse(env.MINIO_BUCKET),
    accessKey: z.string().min(1).parse(env.MINIO_ACCESS_KEY),
    secretKey: z.string().min(8).parse(secret(env, 'MINIO_SECRET_KEY')),
  }
}

function mediaConfig(env: NodeJS.ProcessEnv) {
  const tmpDir = env.MEDIA_TMP_DIR || undefined
  if (tmpDir && !isAbsolute(tmpDir)) throw new Error('MEDIA_TMP_DIR must be an absolute path')
  const pauseCleanup = env.NODE_ENV === 'development' && env.ADMIN_DEV_MODE === '1' &&
    env.DEV_PAUSE_MEDIA_CLEANUP === '1'
  return { tmpDir: tmpDir ?? '/tmp/goddess-media', pauseCleanup }
}

// Fail closed for production and for processes without an explicit development context.
export function showDemoReviews(env: NodeJS.ProcessEnv) {
  return env.NODE_ENV === 'development' && (env.ADMIN_DEV_MODE === '1' || env.TEST_ISOLATED === 'yes')
}

export function runtimeConfig(env: NodeJS.ProcessEnv) {
  const configured = Boolean(env.PGHOST || env.DATABASE_URL || env.DATABASE_URL_FILE || env.MINIO_ENDPOINT)
  z.literal('Europe/Ulyanovsk').parse(env.BUSINESS_TIMEZONE ?? 'Europe/Ulyanovsk')
  return {
    port: port.parse(env.PORT ?? 3001),
    host: env.HOST || '0.0.0.0',
    // File-only installations can continue serving existing endpoints during rollout.
    infrastructure: configured ? { database: databaseConfig(env), storage: storageConfig(env), media: mediaConfig(env) } : null,
  }
}
