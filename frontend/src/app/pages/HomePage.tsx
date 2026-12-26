import { useDesktop } from '../../shared/hooks/useDesktop'
import { Articles } from '../../features/articles/showcase'
import { Promotions } from '../../features/promotions/showcase'
import { Header } from '../layout/Header'
import { Works } from '../../features/works/showcase'
import { Reviews } from '../../features/reviews/showcase'
import { Services } from '../../features/services/showcase'
import { Specialists } from '../../features/specialists/site'
import { Hero } from '../../features/home'
import { Booking, bookingSectionEnabled } from '../../features/booking'
import { Footer } from '../../features/footer'

export default function HomePage() {
  const desktop = useDesktop()
  return (
    <div className="home-page">
      {desktop && <div className="home-header"><Header /></div>}
      <main>
        <Hero header={!desktop && <Header />} />
        <Works showcase />
        <Reviews homeDesktop={desktop}>
          {reviews => <>
            <Specialists reviews={reviews} />
            <Services />
          </>}
        </Reviews>
        <Promotions mode="home" />
        <Articles />
        {bookingSectionEnabled && <Booking decorated />}
      </main>
      <Footer variant="home" />
    </div>
  )
}
