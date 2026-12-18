import { adminAuthorization } from './telegram'

export async function adminRequest(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers)
  const authorization = adminAuthorization()
  if (authorization) headers.set('Authorization', authorization)
  // Allow extra time for the 15 MB work photo upload. Review uploads use their own XHR timeout.
  const timeout = AbortSignal.timeout(init?.body instanceof File ? (path.includes('purpose=video') ? 900_000 : 120_000) : 30_000)
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  const response = await fetch('/api/admin' + path, { ...init, headers, signal, cache: 'no-store' })
    .catch(error => {
      if (signal.reason?.name === 'TimeoutError') {
        throw new Error('Время ожидания истекло. Обновите данные перед повтором.')
      }
      throw error
    })
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw Object.assign(new Error(body?.error?.message || 'Не удалось выполнить запрос. Попробуйте ещё раз.'), { status: response.status, fields: body?.error?.fields })
  }
  return response
}
