import { useEffect, type ReactNode } from 'react'
import { Footer } from '../features/footer/components/Footer'
import { Header } from '../features/home/components/Header'
import './InteriorPage.css'

export function InteriorPage({ title, active, booking = false, children }: { title: string; active?: string; booking?: boolean; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} — Богиня`
  }, [title])

  return (
    <div className="interior-page">
      <Header interior active={active} bookingHref={booking ? "#booking" : "/#booking"} />
      <main>{children}</main>
      <Footer />
    </div>
  )
}
