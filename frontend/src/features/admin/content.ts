import { adminRequest } from './api'
import { adminAuthorization, checkAdminAccess } from './telegram'

export async function list<T>(path: string, signal: AbortSignal): Promise<T[]> {
  return (await (await adminRequest('/v1/'+path,{signal})).json()).items
}

export async function write<T extends { id: string; revision: string }>(
  path: string, current: T | undefined, data?: unknown, publication = false,
): Promise<T> {
  const headers = new Headers({'Content-Type':'application/json'})
  if (current) headers.set('If-Match','"'+current.revision+'"')
  const response = await adminRequest('/v1/'+path+(current ? '/'+current.id : '')+(publication ? '/status' : ''),{
    method: !current ? 'POST' : publication ? 'PATCH' : data ? 'PUT' : 'DELETE',
    headers, body: JSON.stringify(data),
  })
  return response.status === 204 ? current! : response.json()
}

export const imageLimit = 15 * 1024 ** 2
export const videoLimit = 300 * 1024 ** 2

export async function uploadWithProgress(
  purpose: 'review' | 'review-video' | 'article' | 'video' | 'card' | 'price' | 'portrait' | 'interior' | 'work', file: File,
  signal: AbortSignal, progress: (value: number) => void, editor?: string,
) {
  const uploaded = await new Promise<{ assetId: string; state: string; width: number; height: number; preview?: { width: number; height: number } }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    const query = new URLSearchParams({ purpose })
    if (editor) query.set('editor',editor)
    xhr.open('POST', '/api/admin/v1/media?' + query)
    xhr.timeout = ['work', 'interior', 'portrait', 'card', 'price'].includes(purpose) ? 120_000 : 900_000
    const auth = adminAuthorization()
    if (auth) xhr.setRequestHeader('Authorization', auth)
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.floor(event.loaded / event.total * 100)) }
    xhr.upload.onload = () => progress(100)
    const fail = (message: string) => reject(new Error(message))
    xhr.onload = () => {
      checkAdminAccess(xhr.status)
      let body
      try { body = JSON.parse(xhr.responseText) } catch { fail('Не удалось проверить результат загрузки. Попробуйте ещё раз.'); return }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body)
      else fail(body?.error?.message || 'Не удалось загрузить файл.')
    }
    xhr.onerror = () => fail('Соединение прервано. Проверьте сеть и повторите загрузку файла.')
    xhr.ontimeout = () => fail('Время загрузки истекло. Повторите загрузку.')
    xhr.onabort = () => fail('Загрузка отменена. Файл можно выбрать повторно.')
    xhr.onloadend = () => signal.removeEventListener('abort', abort)
    if (signal.aborted) { fail('Загрузка отменена.'); return }
    signal.addEventListener('abort', abort, { once: true })
    xhr.send(file)
  })
  if (editor && uploaded.state === 'processing') return uploaded
  try {
    await waitForMedia(uploaded, signal)
    signal.throwIfAborted()
  } catch (error) {
    if (signal.aborted) throw new Error('Загрузка отменена. Файл можно выбрать повторно.', { cause: error })
    throw error
  }
  return uploaded
}

async function waitForMedia(uploaded: { assetId: string; state: string }, signal: AbortSignal) {
  const { assetId } = uploaded
  let state = uploaded.state
  while (state === 'processing') {
    signal.throwIfAborted()
    await new Promise<void>((resolve, reject) => {
      const abort = () => { clearTimeout(timer); reject(signal.reason) }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', abort)
        resolve()
      }, 2000)
      signal.addEventListener('abort', abort, { once: true })
    })
    state = (await (await adminRequest('/v1/media/'+assetId,{signal})).json()).state
  }
  if (state !== 'ready') throw new Error('Не удалось обработать файл.')
  return assetId
}

export const inputAmount = (v?: number | null) =>
  v == null ? '' : Math.floor(v / 100) + ',' + String(v % 100).padStart(2, '0')
export function money(value: string, optional = false) {
  const clean = value.trim().replaceAll(' ', '')
  if (!clean && optional) return null
  if (!/^\d+([.,]\d{1,2})?$/.test(clean)) throw new Error('Укажите цену в рублях, например 1500 или 1500,50.')
  const [whole, fraction = ''] = clean.split(/[.,]/)
  const amount = Number(whole + fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(amount)) throw new Error('Слишком большая сумма.')
  return amount
}

export const states = { draft: 'Черновик', published: 'Опубликовано', hidden: 'Скрыто' }
export type Version = { id: string; revision: string; status: keyof typeof states; title: string; position: number }

export function reordered(rows: Version[], i: number, j: number) {
  const changed = rows.with(i, rows[j]).with(j, rows[i])
  const positions = rows.map((row) => row.position)
  const ties = new Set(positions).size !== rows.length
  return changed
    .map((row, index) => ({ id: row.id, revision: row.revision, position: ties ? index : positions[index] }))
    .filter((r, n) => r.position !== changed[n].position)
}
