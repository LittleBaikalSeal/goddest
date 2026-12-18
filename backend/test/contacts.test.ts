import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { defaultContacts } from '../../shared/contacts.mjs'

test('legacy import respects saved lists and retired routes cannot modify them', async () => {
  const root = await mkdtemp(join(tmpdir(), 'goddess-contacts-'))
  process.env.STORAGE_DIR = root
  const { createApp } = await import('../src/app.js')
  const server = createApp({ mode: 'development' }).listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    const { listContacts } = await import('../src/features/contacts/legacy.js')
    const legacy = { ...defaultContacts[0], address: 'Сохранённый адрес' }
    await mkdir(join(root, 'contacts'))
    await writeFile(join(root, 'contacts', legacy.id + '.json'), JSON.stringify(legacy))
    assert.deepEqual((await listContacts())[0], legacy)
    const list = join(root, 'contacts/list.json')
    await writeFile(list, JSON.stringify([legacy]))
    assert.deepEqual(await listContacts(), [legacy])
    await writeFile(list, '[]')
    assert.equal((await fetch(base + '/api/contacts')).status, 404)
    assert.equal((await fetch(base + '/api/admin/contacts', {
      method: 'POST', headers: { Authorization: 'Dev', 'Content-Type': 'application/json' }, body: JSON.stringify(legacy),
    })).status, 404)
    assert.equal((await fetch(base + '/api/v1/branches')).status, 503)
    assert.deepEqual(await listContacts(), [])
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})
