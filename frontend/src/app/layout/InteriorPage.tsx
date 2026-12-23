import { useEffect, type ReactNode } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { Booking, bookingLink, bookingSectionEnabled } from '../../features/booking'
import { Footer } from '../../features/footer'
import { Header } from './Header'
import './InteriorPage.css'

export type InteriorPageProps = {
  title: string
  active?: string
  layout?: 'works' | 'specialists' | 'service' | 'services' | 'promotion' | 'promotions' | 'reviews' | 'contacts' | 'articles' | 'article' | 'jobs' | 'jobs-list' | 'legal' | 'about' | 'loyalty'
  // Inline pages place the booking section between their own sections.
  booking?: 'inline' | 'decorated' | 'mobile-only' | 'desktop-decorated' | 'desktop-only-decorated'
  children: ReactNode
}

export function InteriorPage({ title, active, booking, layout, children }: InteriorPageProps) {
  const desktop = useDesktop()
  const catalogue = layout === 'services' || (!desktop && (
    layout === 'about' || layout === 'service' || layout === 'specialists' || layout === 'works' || layout === 'promotions' ||
    layout === 'promotion' || layout === 'reviews' || layout === 'contacts' || layout === 'articles' ||
    layout === 'article' || layout === 'jobs' || layout === 'jobs-list' || layout === 'loyalty' || layout === 'legal'
  ))
  const hasBooking = bookingSectionEnabled && !!booking && (booking !== 'mobile-only' || !desktop) && (booking !== 'desktop-only-decorated' || desktop)
  const showMobileBookingLink = !desktop && !bookingSectionEnabled && (
    layout === 'works' || layout === 'reviews' || layout === 'articles' || layout === 'contacts'
  )

  useEffect(() => {
    document.title = `${title} — Богиня`
  }, [title])

  return (
    <div className="interior-page" data-layout={layout} data-catalogue={catalogue || undefined}>
      <Header interior active={active} bookingHref={bookingLink(hasBooking ? '' : '/')} />
      <main>
        {children}
        {showMobileBookingLink && (
          <InteriorLink href={bookingLink()} dark className="interior-button-fixed self-center w-(--mobile-content-width)">
            Записаться
          </InteriorLink>
        )}
        {hasBooking && booking !== 'inline' && (
          <Booking decorated={booking === 'decorated' || booking === 'desktop-only-decorated' ||
            (booking === 'desktop-decorated' && desktop) || (booking === 'mobile-only' && catalogue)}
            compact={desktop && layout === 'about'} catalogue={catalogue} />
        )}
      </main>
      <Footer variant={catalogue ? 'services' : 'default'} />
    </div>
  )
}
