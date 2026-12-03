import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { defaultContacts, type Contact } from '../../shared/contacts.mjs'

test('contacts preserve legacy edits, concurrent additions and an empty saved list', async () => {
  const root = await mkdtemp(join(tmpdir(), 'goddess-contacts-'))
  process.env.STORAGE_DIR = root
  const { createApp } = await import('../src/app.js')
  const server = createApp({ mode: 'development' }).listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    const list = async (): Promise<Contact[]> => (await fetch(base + '/api/contacts')).json()
    const request = (method: string, path = '', fields?: Partial<Contact>) => fetch(base + '/api/admin/contacts' + path, {
      method, headers: { Authorization: 'Dev', 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
    })
    const legacy = { ...defaultContacts[0], address: 'Сохранённый адрес' }
    await mkdir(join(root, 'contacts'))
    await writeFile(join(root, 'contacts', legacy.id + '.json'), JSON.stringify(legacy))
    assert.deepEqual((await list())[0], legacy)
    assert.equal((await request('POST', '', { ...legacy, phone: '' })).status, 400)
    const created = await Promise.all([request('POST', '', legacy), request('POST', '', legacy)])
    assert.deepEqual(created.map(response => response.status), [201, 201])
    const contacts = await list()
    assert.equal(new Set(contacts.map(contact => contact.id)).size, 5)
    assert.deepEqual(contacts[0], legacy)
    for (const { id } of contacts) assert.equal((await request('DELETE', '/' + id)).status, 204)
    assert.deepEqual(await list(), [])
    assert.equal((await request('PUT', '/' + legacy.id, legacy)).status, 404)
    assert.equal((await request('POST', '', legacy)).status, 201)
    assert.equal((await list()).length, 1)
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})
