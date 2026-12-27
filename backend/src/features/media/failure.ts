import { MediaError } from './files.js'

type Stage = 'FORMAT'|'STORAGE'|'FFMPEG'|'DATABASE'|'UNKNOWN'
export function failureCode(error:unknown, stage:Stage) {
  const e = error as {code?:string; killed?:boolean; signal?:string; stderr?:string}
  if (e?.code === 'ENOSPC' || e?.code === 'VIDEO_DISK_FULL' || e?.code === 'XMinioStorageFull' ||
    (typeof e?.stderr === 'string' && e.stderr.includes('No space left on device'))) return 'DISK_FULL'
  if (e?.code === 'ETIMEDOUT' || e?.code === 'ABORT_ERR' || e?.killed || e?.signal === 'SIGKILL') return 'TIMEOUT'
  if (error instanceof MediaError) return error.failure ?? (['INVALID_MEDIA','INVALID_IMAGE'].includes(error.code) ? 'FORMAT' : error.code)
  if (e?.code === 'ENOENT' && stage === 'FORMAT') return 'FFMPEG'
  return stage
}
