import { createContext, useContext } from 'react'

export type Confirmation = { title: string; label?: string; accept: () => void }

export const ConfirmationContext = createContext<((request: Confirmation) => void) | null>(null)

export function useConfirmation() {
  const confirm = useContext(ConfirmationContext)
  if (!confirm) throw new Error('Подтверждение доступно только в панели управления.')
  return confirm
}
