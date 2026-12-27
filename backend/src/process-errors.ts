// Entry points only. Never let Node print a library exception (e.g. a signed URL).
import { basename } from 'node:path'
import { log } from './logger.js'

process.once('uncaughtException', (error) => {
  const name = basename(process.argv[1] ?? '').split('.')[0]
  const event = name === 'backup' ? 'backup.failed' : name === 'restore' ? 'restore.failed'
    : name === 'migrate' ? 'migration.failed' : 'app.fatal'
  const code = (error as NodeJS.ErrnoException)?.code
  log('fatal',event,{durationMs:process.uptime()*1000,
    code:code === 'ENOSPC' ? 'DISK_FULL' : code === 'EEXIST' ? 'DUPLICATE' : 'UNKNOWN'})
  process.exit(1)
})
