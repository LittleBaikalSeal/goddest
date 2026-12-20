// Expose only the application credentials to the local Node process.
import { readFileSync, writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const env = parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8'))
if (!env.APP_PASSWORD || !env.MINIO_SECRET_KEY) throw new Error('Создайте .env через docker/create-env.sh')
const options = {
  PGHOST: '127.0.0.1', PGPORT: env.LOCAL_PG_PORT || '55432', PGDATABASE: 'goddess', PGUSER: 'goddess_app', PGPASSWORD: env.APP_PASSWORD,
  MINIO_ENDPOINT: '127.0.0.1', MINIO_PORT: env.LOCAL_MINIO_PORT || '59000', MINIO_USE_SSL: 'false',
  MINIO_BUCKET: env.MINIO_BUCKET, MINIO_ACCESS_KEY: env.MINIO_ACCESS_KEY, MINIO_SECRET_KEY: env.MINIO_SECRET_KEY,
}
writeFileSync(new URL('../.env.local', import.meta.url),
  Object.entries(options).map(([key, value]) => key + '=' + JSON.stringify(value)).join('\n') + '\n',
  { flag: 'wx', mode: 0o600 })
