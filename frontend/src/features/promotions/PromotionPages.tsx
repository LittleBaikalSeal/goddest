import { useDesktop } from '../../shared/hooks/useDesktop'
import { ArrowLink } from '../../shared/ui/ArrowLink'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import mask from './assets/mask.webp'
import { rubles } from '../services'
import { Promotions } from './components/Promotions'
import type { Offer } from './data'
import './PromotionPages.css'

function OfferHero({ offer }: { offer: Offer }) {
  const { combined, expires } = offer
  const showTree = useDesktop() || combined
  return (
    <article className="offer-hero offer-hero--featured">
      {showTree && <>
        <div className="offer-tree" />
        {combined && <img className="offer-hero-mask" src={mask} alt="" />}
        <div className="offer-tree offer-tree-bottom" />
      </>}
      <img className="offer-hero-art" data-product={offer.slug} src={offer.heroImage} alt="" />
      <div className="offer-hero-copy">
        {expires && <time dateTime={expires}>До {expires.split('-').reverse().join('.')}</time>}
        <h2>{offer.title}</h2>
        <p>{offer.description}</p>
      </div>
      <div className="offer-hero-actions">
        {offer.amount !== null && <p>{rubles(offer.amount)} {offer.oldAmount !== null && <del>{rubles(offer.oldAmount)}</del>}</p>}
        <div>
          <ArrowLink light href="#booking" className="max-[960px]:hover:opacity-80">Записаться</ArrowLink>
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
    <div className="detail-inset"><OfferHero offer={offer} /></div>
    <Promotions mode="related" exclude={offer} />
  </>
}
