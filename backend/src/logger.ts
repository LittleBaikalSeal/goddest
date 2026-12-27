import { AsyncLocalStorage } from 'node:async_hooks'
import { pino, type DestinationStream } from 'pino'

export const requestContext = new AsyncLocalStorage<string>()
const levels = ['debug','info','warn','error','fatal'] as const
const events = [
  'app.started','app.stopped','app.fatal','app.shutdown_timeout','app.shutdown_failed','app.unconfigured',
  'http.request','http.rate_limited','auth.started','auth.denied','auth.expired','auth.failed',
  'dependency.lost','dependency.restored','dependency.slow','dependency.failed',
  'media.cleanup_paused','media.cleanup_failed','media.upload_started','media.uploaded','media.upload_failed',
  'video.queued','video.started','video.completed','video.retry','video.failed','video.queue_failed','video.interrupted',
  'telegram.unconfigured','telegram.started','telegram.stopped','telegram.failed','telegram.lost','telegram.restored',
  'telegram.delivery_failed','telegram.command_failed','telegram.rate_limited','reviews.import_failed',
  'backup.started','backup.verified','restore.started','restore.verified','migration.started','migration.completed','migration.failed','migration.warning','backup.failed','restore.failed',
] as const
type Level = typeof levels[number]
type Event = typeof events[number]
const codes = new Set(('BAD_REQUEST BUSY DEPENDENCY_UNAVAILABLE DUPLICATE EMPTY_FILE EXPIRED FILE_TOO_LARGE FORBIDDEN '+
  'INACTIVE INTERNAL INVALID_IMAGE INVALID_MEDIA IN_USE NOT_FOUND NOT_PUBLISHED PIN_OCCUPIED POINTS_REQUIRED '+
  'PORTRAIT_REQUIRED PRECONDITION_REQUIRED SLUG_LOCKED STALE_REVISION UNAUTHORIZED UNSUPPORTED_MEDIA_TYPE '+
  'VALIDATION_FAILED VIDEO_DISK_FULL VIDEO_PROCESSING_FAILED FORMAT FFMPEG TIMEOUT STORAGE DISK_FULL DATABASE '+
  'CONNECTION INTERRUPTED UNKNOWN MISSING_PRIMARY_PRICE MIGRATION_CHECKSUM').split(' '))
const numeric = ['status','durationMs','attempt','bytes','retryMs','objects','unfinished','port']
const choices: Record<string,string[]> = {
  method:['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','OTHER'],
  dependency:['postgres','minio'], operation:['read','write','connect','probe','transaction'],
  mime:['image/jpeg','image/webp','image/png','video/quicktime','video/mp4'],
  kind:['image','video'], mode:['development','telegram','public'],
}
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i
// Only server-generated IDs, route templates and deployment tags may vary. No free-form messages.
export function createLog(destination?: DestinationStream, level = process.env.LOG_LEVEL) {
  const options = {
    level: levels.find(l => l === level) ?? 'info',
    base: { service:'goddess' },
    redact: { remove:true, paths:['authorization','Authorization','cookie','Cookie','password','secretKey',
      'token','body','initData','previewAccess','url','req','res','err','*.token','*.password','*.authorization'] },
  }
  const output = destination ? pino(options,destination) : pino(options)
  return (severity: Level, event: Event, fields: Record<string,unknown> = {}) => {
    if (!events.includes(event) || !levels.includes(severity) || !output.isLevelEnabled(severity)) return
    const safe: Record<string,unknown> = { event }
    for (const key of numeric) {
      const n = fields[key]
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) safe[key] = Math.round(n)
    }
    for (const [key,allowed] of Object.entries(choices)) {
      if (allowed.includes(fields[key] as string)) safe[key] = fields[key]
    }
    const requestId = fields.requestId ?? requestContext.getStore()
    if (typeof requestId === 'string' && uuid.test(requestId)) safe.requestId = requestId
    if (typeof fields.assetId === 'string' && uuid.test(fields.assetId)) safe.assetId = fields.assetId
    if (typeof fields.code === 'string' && codes.has(fields.code)) safe.code = fields.code
    if (event.startsWith('http.') && typeof fields.route === 'string' &&
        /^\/api(?:\/(?:admin|v1))*(?:\/[a-zA-Z:.-]+)*\/?$/.test(fields.route)) safe.route = fields.route
    if (event.endsWith('.started') && typeof fields.version === 'string' && /^(?:goddess:)?[a-z0-9][a-z0-9._-]{0,62}$/.test(fields.version)) safe.version = fields.version
    output[severity](safe)
  }
}
export const log = createLog()
export const version = process.env.APP_VERSION || 'local'
export const elapsed = (start:number) => Math.round(performance.now()-start)
const repeats = new Map<Event,number>()
export function warnOnce(event: Event) {
  const now = Date.now()
  if ((repeats.get(event) ?? 0) > now) return
  repeats.set(event,now+60000)
  log('warn',event)
}

export function availability(dependency: 'postgres'|'minio'|'telegram', emit = log) {
  let since: number | undefined
  return (ok: boolean, now = Date.now()) => {
    if (!ok && since === undefined) {
      since = now
      emit('error',dependency === 'telegram' ? 'telegram.lost' : 'dependency.lost',{dependency})
    } else if (ok && since !== undefined) {
      emit('info',dependency === 'telegram' ? 'telegram.restored' : 'dependency.restored',{dependency,durationMs:now-since})
      since = undefined
    }
  }
}
