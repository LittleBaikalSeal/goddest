import type { Loyalty } from '../features/loyalty'
import { Prices } from '../features/prices'
import { BonusIntro } from '../features/promotions'
import { Promotions } from '../features/promotions/showcase'

export function LoyaltySitePage({ data }: { data: Loyalty }) {
  return <>
    <BonusIntro program={data.program} />
    {data.offers.length > 0 && <Prices mode="bonus" offers={data.offers} />}
    <Promotions mode="services" />
  </>
}
