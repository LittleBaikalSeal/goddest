import { HelpHeading } from './help/HelpHeading'
import type { Topic } from './help/topics'
import { useEffect, useId, useRef, type ReactNode } from 'react'

export function AdminDialog({ title, children, onCancel, help }: { help?: Topic; title: string; children: ReactNode; onCancel: () => void }) {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const heading = <h2 id={titleId} className="text-xl font-medium">{title}</h2>
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="admin-dialog admin-card m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-3xl p-4 sm:p-6"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      {help ? <HelpHeading topic={help}>{heading}</HelpHeading> : heading}
      <div className="mt-4 space-y-4">{children}</div>
    </dialog>
  )
}

