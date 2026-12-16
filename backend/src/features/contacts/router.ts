import { json, Router, type RequestHandler } from 'express'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defaultContacts, type Contact } from '../../../../shared/contacts.mjs'
import { storageRoot } from '../works/storage-path.js'

const directory = join(storageRoot, 'contacts')
const pathFor = (id: string) => join(directory, id + '.json')

async function readContact(initial: Contact): Promise<Contact> {
  try {
    return JSON.parse(await readFile(pathFor(initial.id), 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return initial
    throw error
  }
}

const listPath = pathFor('list')
export async function listContacts(): Promise<Contact[]> {
  try {
    return JSON.parse(await readFile(listPath, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    // Before the first list change, use the original per-clinic settings.
    return Promise.all(defaultContacts.map(readContact))
  }
}

let pending: Promise<unknown> = Promise.resolve()
function updateContacts(change: (contacts: Contact[]) => boolean) {
  async function update() {
    const contacts = await listContacts()
    if (!change(contacts)) return false
    await mkdir(directory, { recursive: true })
    const temporary = join(directory, randomUUID() + '.tmp')
    try {
      await writeFile(temporary, JSON.stringify(contacts), { mode: 0o600 })
      await rename(temporary, listPath)
    } finally {
      await rm(temporary, { force: true })
    }
    return true
  }
  const operation = pending.then(update, update)
  pending = operation
  return operation
}

export const contactsRouter = Router()
contactsRouter.get('/', async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(await listContacts())
})

const validateContact: RequestHandler = (req, res, next) => {
  const { address, phone, mapUrl } = req.body ?? {}
  if (typeof address !== 'string' || !address.trim() || address.length > 200) {
    res.status(400).json({ error: { message: 'Укажите адрес длиной до 200 символов.' } })
    return
  }
  if (typeof phone !== 'string' || phone.length > 40 || !/^\+?[\d ()-]+$/.test(phone.trim()) ||
      !/^\d{5,15}$/.test(phone.replace(/\D/g, ''))) {
    res.status(400).json({ error: { message: 'Укажите телефон с кодом города или страны (5–15 цифр).' } })
    return
  }
  const url = typeof mapUrl === 'string' && mapUrl.length <= 4096 ? URL.parse(mapUrl) : null
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    res.status(400).json({ error: { message: 'Укажите полную ссылку на карту с https:// или http://.' } })
    return
  }
  res.locals.fields = { address: address.trim(), phone: phone.trim(), mapUrl: url.href }
  next()
}

export const adminContactsRouter = Router()
adminContactsRouter.use(contactsRouter)
const body = json({ limit: '16kb' })

adminContactsRouter.post('/', body, validateContact, async (_req, res) => {
  const contact = { id: randomUUID(), ...res.locals.fields }
  await updateContacts(contacts => { contacts.push(contact); return true })
  res.status(201).json(contact)
})

adminContactsRouter.put('/:id', body, validateContact, async (req, res) => {
  const contact = { id: req.params.id, ...res.locals.fields }
  const found = await updateContacts(contacts => {
    const index = contacts.findIndex(item => item.id === contact.id)
    if (index < 0) return false
    contacts[index] = contact
    return true
  })
  if (found) res.json(contact)
  else res.sendStatus(404)
})

adminContactsRouter.delete('/:id', async (req, res) => {
  const found = await updateContacts(contacts => {
    const index = contacts.findIndex(item => item.id === req.params.id)
    if (index < 0) return false
    contacts.splice(index, 1)
    return true
  })
  res.sendStatus(found ? 204 : 404)
})
