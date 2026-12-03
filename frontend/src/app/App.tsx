import { Hero } from '../features/home/components/Hero'
import { Works } from '../features/works/components/Works'
import { usePublishedWorks } from '../features/works/usePublishedWorks'

import { Specialists } from '../features/specialists/components/Specialists'

import { Services } from '../features/services/components/Services'

import { Promotions } from '../features/promotions/components/Promotions'
import { Reviews } from '../features/reviews/components/Reviews'
import { Articles } from '../features/articles/components/Articles'
import { Booking } from '../features/booking/components/Booking'
import { Footer } from '../features/footer/components/Footer'

export default function App() {
  const works = usePublishedWorks()
  return (
    <>
      <main>
        <Hero />
        <Works {...works} />
        <Specialists />
        <Services />
        <Promotions />
        <Reviews />
        <Articles />
        <Booking />
      </main>
      <Footer />
    </>
  )
}
