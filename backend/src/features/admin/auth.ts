import { staffName } from '../../db/history.js'
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { AdminConfig } from './config.js'

const maxAgeSeconds = 60 * 60
const futureToleranceSeconds = 30

type Authorization =
  | { ok: true; mode: 'telegram'; expiresIn: number; telegramId: number }
  | { ok: true; mode: 'development'; expiresIn: null }
  | { ok: false; code: 'UNAUTHORIZED' | 'EXPIRED' | 'FORBIDDEN' }

const unauthorized = { ok: false, code: 'UNAUTHORIZED' } as const

function createVerifier(config: AdminConfig) {
  if (config.mode === 'development') {
    return (header?: string): Authorization =>
      header === 'Dev' ? { ok: true, mode: 'development', expiresIn: null } : unauthorized
  }

  const secret = createHmac('sha256', 'WebAppData').update(config.botToken).digest()

  return (header?: string, now = Math.floor(Date.now() / 1000), onName?:(name:string)=>void): Authorization => {
    if (!header?.startsWith('tma ') || header.length > 8192) return unauthorized

    const fields = new Map<string, string>()
    for (const [key, value] of new URLSearchParams(header.slice(4))) {
      if (fields.has(key) || !/^[a-zA-Z0-9_]+$/.test(key) || /[\r\n]/.test(value)) {
        return unauthorized
      }
      fields.set(key, value)
    }

    const hash = fields.get('hash')
    if (!hash || !/^[\da-f]{64}$/i.test(hash)) return unauthorized
    fields.delete('hash')

    const checkString = [...fields.keys()].sort().map((key) => `${key}=${fields.get(key)}`).join('\n')
    const expectedHash = createHmac('sha256', secret).update(checkString).digest()
    if (!timingSafeEqual(expectedHash, Buffer.from(hash, 'hex'))) return unauthorized

    const authDate = fields.get('auth_date') ?? ''
    const timestamp = Number(authDate)
    if (!/^\d+$/.test(authDate) || !Number.isSafeInteger(timestamp) || timestamp <= 0) return unauthorized
    if (timestamp > now + futureToleranceSeconds) return unauthorized
    const expiresIn = timestamp + maxAgeSeconds - now
    if (expiresIn <= 0) return { ok: false, code: 'EXPIRED' }

    let user: { id?: unknown; first_name?:unknown; last_name?:unknown } | null
    try {
      user = JSON.parse(fields.get('user') ?? 'null')
    } catch {
      return unauthorized
    }
    if (!user) return unauthorized
    const id = user.id
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) return unauthorized

    onName?.(staffName(user))
    return { ok: true, mode: 'telegram', expiresIn, telegramId: id }
  }
}

type Lookup = (id: number, issued: number) => Promise<'owner' | 'admin' | null>

export function createAdminAuthorizer(config: AdminConfig, lookup: Lookup) {
  const verify = createVerifier(config)
  return async (header?: string, now = Math.floor(Date.now() / 1000), onName?:(name:string)=>void) => {
    const identity = verify(header, now, onName)
    if (!identity.ok || identity.mode === 'development') return identity
    const role = await lookup(identity.telegramId, now + identity.expiresIn - maxAgeSeconds)
    if (!role) return { ok: false, code: 'FORBIDDEN' } as const
    return { ...identity, role }
  }
}
