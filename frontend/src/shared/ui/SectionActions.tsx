import { useRef } from 'react'
import { ArrowLink } from './ArrowLink'

export function SectionActions({ title, description, detailsHref, detailsLabel = 'Подробнее' }: { title: string; description?: string; detailsHref?: string; detailsLabel?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pill = 'rounded-full border px-5 md:px-8 h-11 xl:h-14 font-semibold text-sm xl:text-base uppercase tracking-[0.2px] cursor-pointer'
  return (
    <div className="flex items-center gap-2">
      {detailsHref
        ? <a className={`${pill} inline-flex items-center`} href={detailsHref}>{detailsLabel}</a>
        : <button type="button" className={pill} onClick={() => dialog.current?.showModal()}>{detailsLabel}</button>}
      <ArrowLink href="#booking" className="h-11 xl:h-14 gap-4 py-0.5 pr-0.5 pl-5 md:pl-8 text-sm xl:text-base uppercase tracking-[0.2px]">Записаться</ArrowLink>
      <dialog ref={dialog} aria-label={title} className="m-auto max-w-[min(32rem,90vw)] rounded-3xl p-8 backdrop:bg-black/50">
        <h3 className="text-2xl">{title}</h3>
        {description && <p className="my-4">{description}</p>}
        <form method="dialog" className="mt-4"><button className={pill}>Закрыть</button></form>
      </dialog>
    </div>
  )
}
