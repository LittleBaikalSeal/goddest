import { useContext, type ReactNode } from 'react'
import { GuideContext, topics, type Topic } from './topics'

export function HelpHeading({ children, topic }: { children: ReactNode; topic?: Topic }) {
  const open = useContext(GuideContext)
  return <div className="flex min-w-0 items-center gap-1">
    {children}
    <button className="admin-help-button" type="button" aria-haspopup="dialog"
      aria-label={topic ? 'Инструкция · ' + topics[topic] : 'Инструкция по разделу'}
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true })
        open?.(topic)
      }}>
      <span aria-hidden="true" />
    </button>
  </div>
}
