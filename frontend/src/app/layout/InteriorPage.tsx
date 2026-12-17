import { useEffect, type ReactNode } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { Booking } from '../../features/booking'
import { Footer } from '../../features/footer'
import { Header } from './Header'
import './InteriorPage.css'

export type InteriorPageProps = {
  title: string
  active?: string
  layout?: 'services' | 'promotions' | 'reviews' | 'articles' | 'jobs' | 'legal' | 'about' | 'loyalty'
  // Inline pages place the booking section between their own sections.
  booking?: 'inline' | 'decorated' | 'detail' | 'mobile-only' | 'desktop-decorated' | 'desktop-only-decorated'
  children: ReactNode
}

export function InteriorPage({ title, active, booking, layout, children }: InteriorPageProps) {
  const desktop = useDesktop()
  const hasBooking = !!booking && (booking !== 'mobile-only' || !desktop) && (booking !== 'desktop-only-decorated' || desktop)

  useEffect(() => {
    document.title = `${title} — Богиня`
  }, [title])

  return (
    <div className="interior-page" data-layout={layout}>
      <Header interior active={active} bookingHref={hasBooking ? '#booking' : '/#booking'} />
      <main>
        {children}
        {hasBooking && booking !== 'inline' && (
          <Booking decorated={booking === 'decorated' || booking === 'detail' || booking === 'desktop-only-decorated' || (booking === 'desktop-decorated' && desktop)}
            detail={booking === 'detail'} catalogue={layout === 'services'} />
        )}
      </main>
      <Footer variant={layout === 'services' ? 'services' : 'default'} />
    </div>
  )
}
