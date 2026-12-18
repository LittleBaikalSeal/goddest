import type { PortraitPlacements } from '../../specialists'
import { adminRequest } from '../api'

export type Tag = { id: string; title: string; revision: string; position: number }
export type Fields = {
  surname: string; given: string; description: string; position: number
  portraitId: string | null; videoAssetId: string | null
  portraitPlacements: PortraitPlacements
  portraitWidth: number; faceCenter: number
  homePortrait: { role: 'primary' | 'secondary'; x: number; y: number; width: number; height: number } | null
  specializationIds: string[]; branchIds: string[]
}
export type Specialist = Fields & { id: string; revision: string; status: 'draft' | 'published' | 'hidden'; tags: string[] }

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

export async function upload(file: File, purpose: 'portrait' | 'video', signal: AbortSignal) {
  const limit = purpose === 'video' ? 300 : 15
  if (file.size > limit*1024*1024) throw new Error('Файл должен быть не больше '+limit+' МБ.')
  const response = await adminRequest('/v1/media?purpose='+purpose,{
    method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file,signal,
  })
  const uploaded = await response.json()
  const assetId: string = uploaded.assetId
  let state = uploaded.state
  while (state === 'processing') {
    await new Promise(resolve => setTimeout(resolve,2000))
    signal.throwIfAborted()
    state = (await (await adminRequest('/v1/media/'+assetId,{signal})).json()).state
  }
  if (state !== 'ready') throw new Error('Не удалось обработать файл.')
  return assetId
}
