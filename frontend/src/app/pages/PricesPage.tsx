import { Prices } from '../../features/prices/site'
import { Promotions } from '../../features/promotions/showcase'

export function PricesPage() {
  return (
    <>
      <Prices />
      <div className="interior-section empty:hidden">
        <Promotions />
      </div>
    </>
  )
}
