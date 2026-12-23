import assert from 'node:assert/strict'
import test from 'node:test'
import { runtimeConfig } from '../src/config.js'

test('media cleanup can only be paused explicitly in local development with dev authorization', () => {
  const local = {
    NODE_ENV: 'development', ADMIN_DEV_MODE: '1',
    PGHOST: '127.0.0.1', PGUSER: 'goddess_app', PGDATABASE: 'test', PGPASSWORD: 'fixture',
    MINIO_ENDPOINT: '127.0.0.1', MINIO_BUCKET: 'test', MINIO_ACCESS_KEY: 'test', MINIO_SECRET_KEY: 'test-only',
  }
  const paused = { ...local, DEV_PAUSE_MEDIA_CLEANUP: '1' }
  assert.equal(runtimeConfig(local).infrastructure?.media.pauseCleanup, false)
  assert.equal(runtimeConfig(paused).infrastructure?.media.pauseCleanup, true)
  assert.equal(runtimeConfig({ ...paused, ADMIN_DEV_MODE: '0' }).infrastructure?.media.pauseCleanup, false)
  assert.equal(runtimeConfig({ ...paused, NODE_ENV: 'production' }).infrastructure?.media.pauseCleanup, false)
})
