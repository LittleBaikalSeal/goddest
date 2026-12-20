import arrow from '../assets/booking-arrow.svg'
import lightArrow from '../assets/booking-light.svg'
import './ArrowLink.css'

type ArrowLinkProps = { href: string; className?: string; light?: boolean; children: string }

export function ArrowIcon({ light }: { light?: boolean }) {
  return <img className="arrow-icon shrink-0" src={light ? lightArrow : arrow} alt="" width="24" height="24" />
}

export function ArrowLink({ href, className = '', light, children }: ArrowLinkProps) {
  return (
    <a href={href} className={`arrow-link button-feedback ${light ? '' : 'button-feedback-dark'} ${className}`} data-light={light}>
      {children}
      <span><ArrowIcon light={light} /></span>
    </a>
  )
}
