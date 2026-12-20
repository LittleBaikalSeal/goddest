import { InteriorLink } from './InteriorLink'
import { useRef, type ReactNode, type RefObject } from 'react'

type Props = {
  title: string
  description?: string
  detailsHref?: string
  detailsLabel?: string
  children: ReactNode
}

export function DetailsDialog({ title, description, ref }: Pick<Props, 'title' | 'description'> & { ref: RefObject<HTMLDialogElement | null> }) {
  return (
    <dialog ref={ref} aria-label={title} className="m-auto max-w-[min(32rem,90vw)] rounded-3xl p-8 backdrop:bg-black/50">
      <h3 className="text-2xl">{title}</h3>
      {description && <p className="my-4">{description}</p>}
      <form method="dialog" className="mt-4"><button className="interior-button interior-button-fixed button-feedback">Закрыть</button></form>
    </dialog>
  )
}

export function SectionActions({ title, description, detailsHref, detailsLabel = 'Подробнее', children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pill = 'interior-button interior-button-fixed button-feedback'
  return (
    <div className="section-actions flex items-center gap-2">
      {detailsHref
        ? <InteriorLink className="interior-button-fixed" href={detailsHref}>{detailsLabel}</InteriorLink>
        : <button type="button" className={pill} onClick={() => dialog.current?.showModal()}>{detailsLabel}</button>}
      {children}
      <DetailsDialog ref={dialog} title={title} description={description} />
    </div>
  )
}
