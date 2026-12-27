type TelegramWebApp = {
  initData: string
  colorScheme: 'light' | 'dark'
  ready(): void
  expand(): void
  enableClosingConfirmation?(): void
  disableClosingConfirmation?(): void
  onEvent(event: 'themeChanged', callback: () => void): void
  offEvent(event: 'themeChanged', callback: () => void): void
  BackButton: {
    show(): void
    hide(): void
    onClick(callback: () => void): void
    offClick(callback: () => void): void
  }
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp }
  }
}

const webApp = window.Telegram?.WebApp
export const telegram = webApp?.initData ? webApp : undefined

export function adminAuthorization() {
  if (telegram) return `tma ${telegram.initData}`
  return import.meta.env.DEV ? 'Dev' : null
}

export function checkAdminAccess(status: number) {
  if (status === 401 || status === 403) {
    window.dispatchEvent(new CustomEvent('admin-access-lost', { detail: status }))
  }
}
