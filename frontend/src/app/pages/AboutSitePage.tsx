import { AboutPage } from '../../features/about'
import { Promotions } from '../../features/promotions/showcase'

export function AboutSitePage() {
  return <AboutPage promotions={<Promotions mode="about" />} />
}
