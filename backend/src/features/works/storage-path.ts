import { resolve } from 'node:path'

export const storageRoot = resolve(process.env.STORAGE_DIR || 'storage')
