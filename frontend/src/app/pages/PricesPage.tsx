import { Prices } from '../../features/prices'
import { Promotions } from '../../features/promotions/showcase'
import type { Catalogue } from '../../features/services'

export function PricesPage({ data }: { data: Catalogue }) {
  return (
    <>
      <Prices data={data} />
      <div className="interior-section empty:hidden">
        <Promotions />
      </div>
    </>
  )
}
