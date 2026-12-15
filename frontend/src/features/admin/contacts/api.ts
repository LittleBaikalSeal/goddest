import type { Contact } from '../../../../../shared/contacts.mjs'
import { adminRequest } from '../api'

export async function listContacts(signal: AbortSignal): Promise<Contact[]> {
  return (await adminRequest('/contacts', { signal })).json()
}

export async function saveContact(contact: Contact, initial?: Contact): Promise<Contact> {
  const response = await adminRequest(initial ? '/contacts/' + initial.id : '/contacts', {
    method: initial ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(contact),
  })
  return response.json()
}

export async function removeContact(id: string) {
  await adminRequest('/contacts/' + id, { method: 'DELETE' })
}
