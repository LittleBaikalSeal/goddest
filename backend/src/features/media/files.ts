import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { lstat, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { Client } from 'minio'
import type { Pool } from 'pg'
import { log } from '../../logger.js'

export type Media = { pool: Pool; storage: Client; bucket: string; tmpDir: string; onVideoQueued?: () => void }
export class MediaError extends Error {
  failure?: string
  constructor(public status: number, public code: string, message: string, public currentRevision?: string) { super(message) }
}

export const maxVideoBytes = 300 * 1024 * 1024

// One app instance owns this private directory. Only remove our own crash leftovers.
export async function prepareTemp(root: string) {
  await mkdir(root, { recursive: true, mode: 0o700 })
  const dir = await lstat(root)
  if (!dir.isDirectory() || (dir.mode & 0o077) || (process.getuid && dir.uid !== process.getuid())) {
    throw new Error('MEDIA_TMP_DIR must be a private directory owned by the application (0700)')
  }
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.isDirectory() && /^goddess-[a-zA-Z0-9]{6}$/.test(entry.name)) {
      await rm(join(root, entry.name), { recursive: true, force: true })
    }
  }
}

export async function withTemp<T>(root: string, run: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(join(root, 'goddess-'))
  try {
    return await run(dir)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => log('error','media.cleanup_failed'))
  }
}

// Keep the HTTP socket writable on a size error, even for chunked transfers.
export async function receive(stream: Readable, path: string, max: number, length?: string) {
  const tooLarge = new MediaError(413, 'FILE_TOO_LARGE', `Лимит файла — ${max / 1024 / 1024} МиБ.`)
  if (length && Number(length) > max) throw tooLarge
  let bytes = 0
  const hash = createHash('sha256')
  async function* chunks() {
    for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length
      if (bytes > max) throw tooLarge
      hash.update(chunk)
      yield chunk
    }
  }
  await pipeline(chunks(), createWriteStream(path, { flags: 'wx', mode: 0o600 }))
  if (!bytes) throw new MediaError(400, 'EMPTY_FILE', 'Выберите непустой файл.')
  return { bytes, sha: hash.digest() }
}
