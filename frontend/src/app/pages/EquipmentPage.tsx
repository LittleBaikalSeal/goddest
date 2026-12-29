import { EquipmentHero, PageVideos, type Equipment } from '../../features/about'
import { Promotions } from '../../features/promotions/showcase'
import { Articles } from '../../features/articles/showcase'

export function EquipmentPage({ item, items }: { item: Equipment; items: Equipment[] }) {
  return (
    <>
      <EquipmentHero item={item} items={items} />
      <Promotions mode="service" />
      {!!item.articleIds?.length && <Articles variant="device" ids={item.articleIds} />}
      {!!item.videos?.length && <PageVideos kind="equipment" key={item.id} slug={item.slug} videos={item.videos} />}
    </>
  )
}
