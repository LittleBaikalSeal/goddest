import arrow from '../assets/booking-arrow.svg'

export function ArrowLink({ href, className, children }: { href: string; className: string; children: string }) {
  return (
    <a href={href} className={`flex items-center rounded-full bg-primary-dark font-semibold text-white ${className}`}>
      {children} <span className="grid h-full aspect-square place-items-center rounded-full bg-white"><img src={arrow} alt="" width="24" height="24" /></span>
    </a>
  )
}
