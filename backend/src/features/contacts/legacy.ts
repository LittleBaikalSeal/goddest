import { readFile } from 'node:fs/promises'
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
