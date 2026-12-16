import { adminAuthorization } from './telegram'

export async function adminRequest(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  const authorization = adminAuthorization()
  if (authorization) headers.set('Authorization', authorization)
  const response = await fetch('/api/admin' + path, { ...init, headers, cache: 'no-store' })
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message || 'Не удалось выполнить запрос. Попробуйте ещё раз.')
  }
  return response
}
