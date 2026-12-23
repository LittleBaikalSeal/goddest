import { useDesktop } from '../../shared/hooks/useDesktop'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { PortraitFade } from './PortraitFade'
import portrait from './assets/registration.webp'
import './registration.css'

const unavailable = 'Личный кабинет пока недоступен'

export function LoyaltyRegistration({ href }: { href?: string }) {
  const desktop = useDesktop()
  return (
    <section className="loyalty-registration" aria-labelledby="registration-heading">
      {desktop && <SectionMarquee centered title="Бонусы" subtitle="Подарки" />}
      <div className="catalogue-content">
        <div className="registration-card">
          <span className="registration-label">{desktop ? 'Акция' : 'Реферальная система'}</span>
          <h2 id="registration-heading">Получи 3&nbsp;000 баллов за регистрацию</h2>
          <div className="registration-portrait" aria-hidden="true">
            <img src={portrait} width="1016" height="1547" alt="" loading="lazy" decoding="async" />
          </div>
          {!desktop && <PortraitFade />}
          <p className={`registration-payment ${desktop ? 'type-body-medium' : 'type-caption-regular'}`}>
            оплата ТОЛЬКО НАЛИЧНЫМИ
          </p>
          {href ? (
            <InteriorLink href={href} dark className="interior-button-fixed">Регистрация</InteriorLink>
          ) : (
            <button type="button" className="interior-button interior-button-fixed interior-button-dark"
              disabled title={unavailable} aria-label={`Регистрация. ${unavailable}`}>
              Регистрация
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
