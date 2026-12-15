import { useEffect, type ReactNode } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { Booking } from '../../features/booking'
import { Footer } from '../../features/footer'
import { Header } from './Header'
import './InteriorPage.css'

export type InteriorPageProps = {
  title: string
  active?: string
  // Inline pages place the booking section between their own sections.
  booking?: 'inline' | 'decorated' | 'detail' | 'mobile-only' | 'desktop-decorated'
  children: ReactNode
}

export function InteriorPage({ title, active, booking, children }: InteriorPageProps) {
  const desktop = useDesktop()
  const hasBooking = booking === 'mobile-only' ? !desktop : !!booking

  useEffect(() => {
    document.title = `${title} — Богиня`
  }, [title])

  return (
    <div className="interior-page">
      <Header interior active={active} bookingHref={hasBooking ? '#booking' : '/#booking'} />
      <main>
        {children}
        {hasBooking && booking !== 'inline' && (
          <Booking decorated={booking === 'decorated' || booking === 'detail' || (booking === 'desktop-decorated' && desktop)}
            detail={booking === 'detail'} />
        )}
      </main>
      <Footer />
    </div>
  )
}
