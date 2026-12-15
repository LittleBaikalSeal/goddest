import { useRef } from 'react'
import arrow from '../assets/booking-arrow.svg'

export function SectionActions({ title, description, detailsHref }: { title: string; description?: string; detailsHref?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pill = 'rounded-full border px-5 md:px-8 h-11 xl:h-14 font-semibold text-sm xl:text-base uppercase tracking-[0.2px] cursor-pointer'
  return (
    <div className="flex items-center gap-2">
      {detailsHref
        ? <a className={`${pill} inline-flex items-center`} href={detailsHref}>Подробнее</a>
        : <button type="button" className={pill} onClick={() => dialog.current?.showModal()}>Подробнее</button>}
      <a href="#booking" className="flex h-11 xl:h-14 items-center gap-4 rounded-full bg-[#1f1f1f] py-0.5 pr-0.5 pl-5 md:pl-8 text-sm xl:text-base font-semibold uppercase tracking-[0.2px] text-white">
        Записаться <span className="grid h-full aspect-square place-items-center rounded-full bg-white"><img src={arrow} alt="" width="24" height="24" /></span>
      </a>
      <dialog ref={dialog} aria-label={title} className="m-auto max-w-[min(32rem,90vw)] rounded-3xl p-8 backdrop:bg-black/50">
        <h3 className="text-2xl">{title}</h3>
        {description && <p className="my-4">{description}</p>}
        <form method="dialog" className="mt-4"><button className={pill}>Закрыть</button></form>
      </dialog>
    </div>
  )
}
