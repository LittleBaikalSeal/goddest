import { CatalogueIntro, PageHeading } from '../../shared/ui/PageHeading'
import { InfoRow } from '../../shared/ui/InfoRows'
import arrow from '../../shared/assets/booking-arrow.svg'
import lightArrow from '../../shared/assets/booking-light.svg'
import mask from './assets/mask.webp'
import machine from './assets/machine.webp'
import check from '../../shared/assets/check.svg'
import chevron from '../../shared/assets/chevron-up.svg'
import { Promotions } from './components/Promotions'
import { loyaltyOffer, type Offer } from './data'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import './PromotionPages.css'

function OfferHero({ offer, variant, details, booking = '#booking' }: { offer: Offer; variant: 'featured' | 'loyalty'; details?: string; booking?: string }) {
  const { combined, expires } = offer
  return (
    <article className={`offer-hero offer-hero--${variant}`}>
      {combined && <>
        <div className="offer-tree" />
        <img className="offer-hero-mask" src={mask} alt="" />
        <div className="offer-tree offer-tree-bottom" />
      </>}
      <img className="offer-hero-art" src={combined ? machine : offer.image} alt="" />
      <div className="offer-hero-copy">
        <time dateTime={expires}>До {variant === 'featured' ? expires.split('-').reverse().join('.') : '30 ноября 2026'}</time>
        <h2>{offer.title}</h2>
        <p>{offer.description}</p>
      </div>
      <div className="offer-hero-actions">
        {offer.price && <p>{offer.price} <del>{offer.oldPrice}</del></p>}
        <div>
          {details && <InteriorLink href={details}>Условия</InteriorLink>}
          <InteriorLink dark href={booking}>Записаться
            <span><img src={variant === 'featured' ? lightArrow : arrow} alt="" /></span>
          </InteriorLink>
        </div>
      </div>
    </article>
  )
}

export function PromotionsPage({ offer }: { offer?: Offer }) {
  if (!offer) return (
    <div className="promotions-catalogue">
      <CatalogueIntro title="Акции" />
      <Promotions mode="catalogue" />
    </div>
  )

  return <>
    <CatalogueIntro title="Акция" subtitle="Скидки" description="Больше возможностей для вашей красоты" />
    <div className="detail-inset"><OfferHero variant="featured" offer={offer} /></div>
    <Promotions mode="related" exclude={offer} />
  </>
}

export function LoyaltyPage() {
  return <>
    <PageHeading title="Система лояльности" subtitle="Информация" />
    <div className="interior-content info-rows info-rows--prominent">
      <OfferHero offer={loyaltyOffer} variant="loyalty" details="#loyalty-terms" booking="/#booking" />
      <section id="loyalty-terms" aria-label="Условия программы">
        <InfoRow title="Условия программы" icon={check} indicator={chevron} summary={loyaltyOffer.description}>
          <p>Срок действия указан до 30 ноября 2026 года. Действующие условия можно уточнить в клинике.</p>
        </InfoRow>
      </section>
    </div>
    <div className="interior-section"><Promotions mode="loyalty" /></div>
  </>
}
