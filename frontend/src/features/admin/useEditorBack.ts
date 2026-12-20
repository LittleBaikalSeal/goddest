import { useCallback, useEffect } from 'react'
import { telegram } from './telegram'
import { useConfirmation } from './useConfirmation'

export type Props = { goHome: () => void; registerBack: (action: () => void) => () => void }

export function useEditorBack({ registerBack, goHome }: Props, dirty: boolean, busy: boolean) {
  const confirm = useConfirmation()
  const back = useCallback(() => {
    if (busy) return
    if (dirty) confirm({ title: 'Выйти без сохранения изменений?', label: 'Выйти без сохранения', accept: goHome })
    else goHome()
  }, [busy, dirty, goHome, confirm])
  useEffect(() => registerBack(back), [registerBack, back])
  useEffect(() => {
    if (!dirty && !busy) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    telegram?.enableClosingConfirmation?.()
    return () => {
      window.removeEventListener('beforeunload', warn)
      telegram?.disableClosingConfirmation?.()
    }
  }, [busy, dirty])
  return back
}
