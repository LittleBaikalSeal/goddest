import { adminAuthorization, checkAdminAccess } from './telegram'

export async function adminRequest(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  const authorization = adminAuthorization()
  if (authorization) headers.set('Authorization', authorization)
  const timeout = AbortSignal.timeout(30_000)
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  const response = await fetch('/api/admin' + path, { ...init, headers, signal, cache: 'no-store' })
    .catch(error => {
      if (signal.reason?.name === 'TimeoutError') {
        throw new Error('Ответ не пришёл вовремя. Проверьте, сохранились ли изменения, прежде чем повторить.')
      }
      throw error
    })
  checkAdminAccess(response.status)
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw Object.assign(new Error(body?.error?.message || 'Не удалось выполнить действие. Попробуйте ещё раз.'), { status: response.status, fields: body?.error?.fields })
  }
  return response
}
