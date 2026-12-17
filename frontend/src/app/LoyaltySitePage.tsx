import { useDesktop } from '../shared/hooks/useDesktop'
import { Prices } from '../features/prices'
import { BonusIntro, LoyaltyPage } from '../features/promotions'
import { Promotions } from '../features/promotions/showcase'

export function LoyaltySitePage() {
  const desktop = useDesktop()
  if (!desktop) return <LoyaltyPage />
  return <>
    <BonusIntro />
    <Prices mode="bonus" />
    <Promotions mode="services" />
  </>
}
