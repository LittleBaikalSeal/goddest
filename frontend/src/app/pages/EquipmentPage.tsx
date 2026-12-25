import { EquipmentHero, type Equipment } from '../../features/about'
import { Promotions } from '../../features/promotions/showcase'
import { Articles } from '../../features/articles/showcase'

export function EquipmentPage({ item, items }: { item: Equipment; items: Equipment[] }) {
  return (
    <>
      <EquipmentHero item={item} items={items} />
      <Promotions mode="service" />
      <Articles variant="device" />
    </>
  )
}
