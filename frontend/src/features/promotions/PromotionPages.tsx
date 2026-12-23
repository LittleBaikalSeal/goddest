import { bookingLink } from '../booking'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { ArrowLink } from '../../shared/ui/ArrowLink'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import mask from './assets/mask.webp'
import mobileGlow from './assets/promo-glow-mobile.png'
import { rubles } from '../services'
import { PromotionContent, Promotions } from './components/Promotions'
import type { Offer } from './data'
import './PromotionPages.css'

function OfferHero({ offer, desktop }: { offer: Offer; desktop: boolean }) {
  const { combined, expires } = offer
  const shade = <div className="offer-hero-shade" aria-hidden="true"><BlurLayers /></div>
  const artwork = <>
    {(desktop || combined) && <>
      <div className="offer-tree" />
      {combined && <img className="offer-hero-mask" src={mask} alt="" />}
      <div className="offer-tree offer-tree-bottom" />
    </>}
    <img className="offer-hero-art" data-product={offer.slug} src={offer.heroImage} alt="" />
  </>

  if (!desktop) return (
    <article className="promo-card">
      <img className="promo-glow" src={mobileGlow} alt="" />
      <div className="offer-artwork" data-combined={combined}>{artwork}</div>
      {shade}
      <PromotionContent offer={offer} fullTitle>
        <InteriorLink className="interior-button-fixed" href={bookingLink()}>Записаться</InteriorLink>
      </PromotionContent>
    </article>
  )

  return (
    <article className="offer-hero offer-hero--featured">
      {artwork}
      {shade}
      <div className="offer-hero-copy">
        {expires && <time dateTime={expires}>До {expires.split('-').reverse().join('.')}</time>}
        <h2>{offer.title}</h2>
        <p>{offer.description}</p>
      </div>
      <div className="offer-hero-actions">
        {offer.amount !== null && <p>{rubles(offer.amount)} {offer.oldAmount !== null && <del>{rubles(offer.oldAmount)}</del>}</p>}
        <div>
          <ArrowLink light href={bookingLink()}>Записаться</ArrowLink>
        </div>
      </div>
    </article>
  )
}

export function PromotionsPage({ offer }: { offer?: Offer }) {
  const desktop = useDesktop()
  const intro = <CatalogueIntro spacious={!desktop} title={desktop ? 'Акция' : 'Акции'}
    subtitle="Скидки" description="Больше возможностей для вашей красоты" />
  if (!offer) return (
    <div className="promotions-catalogue">
      {desktop ? <CatalogueIntro title="Акции" /> : intro}
      <Promotions mode="catalogue" />
    </div>
  )

  return <>
    {intro}
    <div className={desktop ? 'detail-inset' : 'promo-feature'}>
      <OfferHero offer={offer} desktop={desktop} />
    </div>
    <Promotions mode="related" exclude={offer} />
  </>
}
