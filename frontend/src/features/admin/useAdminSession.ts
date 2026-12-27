import { useEffect, useState } from 'react'
import { adminAuthorization, telegram } from './telegram'

type Session =
  | { mode: 'telegram'; expiresIn: number; role: 'owner' | 'admin' }
  | { mode: 'development'; expiresIn: null }

type Access =
  | { status: 'loading' }
  | { status: 'authorized'; session: Session }
  | { status: 'error'; title: string; message: string; retry?: boolean }

const openInTelegram: Access = {
  status: 'error',
  title: 'Вход через Telegram',
  message: 'Отправьте боту команду /start и нажмите «Открыть панель управления».',
}
const expired: Access = {
  status: 'error',
  title: 'Срок входа истёк',
  message: 'Закройте панель и откройте её заново через бота.',
}

export function useAdminSession() {
  const [attempt, setAttempt] = useState(0)
  const [access, setAccess] = useState<Access>({ status: 'loading' })

  useEffect(() => {
    const authorization = adminAuthorization()
    if (!authorization) return

    const controller = new AbortController()
    let active = true
    let expiry: number | undefined
    const timeout = window.setTimeout(() => controller.abort(), 10_000)

    async function check(authorization: string) {
      const requestStart = Date.now()
      try {
        const response = await fetch('/api/admin/session', {
          headers: { Authorization: authorization },
          signal: controller.signal,
          cache: 'no-store',
        })
        if (response.status === 401 || response.status === 403) {
          const { error } = await response.json()
          if (!active) return
          if (error.code === 'EXPIRED') setAccess(expired)
          else if (response.status === 403) {
            setAccess({ status: 'error', title: 'Доступ закрыт', message: error.message })
          } else setAccess(openInTelegram)
          return
        }
        if (!response.ok) throw new Error('Проверка доступа завершилась ошибкой')
        const session: Session = await response.json()
        if (!active) return
        if (session.mode === 'telegram') {
          const remaining = requestStart + session.expiresIn * 1000 - Date.now()
          if (remaining <= 0) {
            setAccess(expired)
            return
          }
          expiry = window.setTimeout(() => setAccess(expired), remaining)
        }
        setAccess({ status: 'authorized', session })
      } catch {
        if (active) {
          setAccess({
            status: 'error',
            title: 'Не удалось проверить доступ',
            message: 'Проверьте соединение и попробуйте ещё раз.',
            retry: true,
          })
        }
      } finally {
        window.clearTimeout(timeout)
      }
    }

    function lost(event: Event) {
      active = false
      controller.abort()
      window.clearTimeout(expiry)
      setAccess((event as CustomEvent<number>).detail === 403
        ? { status: 'error', title: 'Доступ закрыт', message: 'Обратитесь к владельцу панели.' }
        : expired)
    }
    window.addEventListener('admin-access-lost', lost)
    void check(authorization)
    return () => {
      window.removeEventListener('admin-access-lost', lost)
      active = false
      controller.abort()
      window.clearTimeout(timeout)
      window.clearTimeout(expiry)
    }
  }, [attempt])

  return {
    access: !telegram && !import.meta.env.DEV ? openInTelegram : access,
    retry() {
      setAccess({ status: 'loading' })
      setAttempt((previous) => previous + 1)
    },
  }
}
