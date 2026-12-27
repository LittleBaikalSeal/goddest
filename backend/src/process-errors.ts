// Entry points only. Never let Node print a library exception (e.g. a signed URL).
import { basename } from 'node:path'
import { log } from './logger.js'

process.once('uncaughtException', (error) => {
  const name = basename(process.argv[1] ?? '').split('.')[0]
  const event = name === 'backup' ? 'backup.failed' : name === 'restore' ? 'restore.failed'
    : name === 'migrate' ? 'migration.failed' : 'app.fatal'
  const code = (error as NodeJS.ErrnoException)?.code
  // Classify known migration failures without exposing the SQL or the affected record.
  const reason = name !== 'migrate' ? undefined
    : code === '23514' && error instanceof Error && error.message.startsWith('Missing primary price for published service ') ? 'MISSING_PRIMARY_PRICE'
    : error?.message === 'Migration history or checksum mismatch' ? 'MIGRATION_CHECKSUM' : undefined
  log('fatal',event,{durationMs:process.uptime()*1000,
    code:reason ?? (code === 'ENOSPC' ? 'DISK_FULL' : code === 'EEXIST' ? 'DUPLICATE' : 'UNKNOWN')})
  process.exit(1)
})
