import type { AdminBranch, BranchFields } from '../../../../../shared/contacts.mjs'
import { adminRequest } from '../api'

const base = '/v1/branches'

export async function listBranches(signal: AbortSignal): Promise<AdminBranch[]> {
  return (await (await adminRequest(base, { signal })).json()).items
}

export async function getBranch(id: string): Promise<AdminBranch> {
  return (await adminRequest(base + '/' + id)).json()
}

async function write(branch: AdminBranch | undefined, path: string, method: string, data: unknown): Promise<AdminBranch> {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (branch) headers.set('If-Match', '"' + branch.revision + '"')
  const response = await adminRequest(base + (branch ? '/' + branch.id : '') + path, {
    method, headers, body: JSON.stringify(data),
  })
  return response.json()
}

export const saveBranch = (branch: AdminBranch | undefined, fields: BranchFields) =>
  write(branch, '', branch ? 'PUT' : 'POST', fields)

export const changeStatus = (branch: AdminBranch, status: AdminBranch['status']) =>
  write(branch, '/status', 'PATCH', { status })

export const saveGallery = (branch: AdminBranch, assetIds: string[]) =>
  write(branch, '/media', 'PUT', { assetIds })

export async function removeBranch(branch: AdminBranch) {
  await adminRequest(base + '/' + branch.id, { method: 'DELETE', headers: { 'If-Match': '"' + branch.revision + '"' } })
}
