export type AdminConfig =
  | { mode: 'development' }
  | {
      mode: 'telegram'
      botToken: string
      adminIds: ReadonlySet<number>
      miniAppUrl?: string
    }

export function readAdminConfig(env: NodeJS.ProcessEnv): AdminConfig {
  if (env.ADMIN_DEV_MODE === '1') {
    if (env.NODE_ENV !== 'development') {
      throw new Error('ADMIN_DEV_MODE требует NODE_ENV=development')
    }
    return { mode: 'development' }
  }

  const botToken = env.BOT_TOKEN?.trim()
  if (!botToken) throw new Error('Укажите BOT_TOKEN')

  const adminIds = (env.ADMIN_TELEGRAM_IDS || env.ADMIN_TELEGRAM_ID || '')
    .split(',')
    .map((id) => (/^\d+$/.test(id.trim()) ? Number(id) : NaN))
  if (adminIds.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error('Укажите Telegram ID в ADMIN_TELEGRAM_IDS через запятую')
  }

  let miniAppUrl: string | undefined
  if (env.MINI_APP_URL?.trim()) {
    const url = URL.parse(env.MINI_APP_URL.trim())
    if (url?.protocol !== 'https:' || url.username || url.password || url.hash) {
      throw new Error('MINI_APP_URL должен указывать на HTTPS-страницу Mini App')
    }
    if (url.pathname === '/' || url.pathname === '/admin') url.pathname = '/admin/'
    miniAppUrl = url.href
  }

  return { mode: 'telegram', botToken, adminIds: new Set(adminIds), miniAppUrl }
}
