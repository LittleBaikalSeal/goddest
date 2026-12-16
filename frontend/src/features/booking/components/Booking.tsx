import desktopWoman from '../assets/woman-desktop.webp'
import desktopBranch from '../assets/branch-desktop.webp'
import { ContactForm } from './ContactForm'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { useContacts } from '../../contacts'
import bookingBranch from '../../../shared/assets/booking-branch.webp'
import bookingWoman from '../assets/booking-woman.png'
import clinicPhoto from '../assets/clinic-thumb.webp'
import lightBadge from '../assets/map-badge-light.png'
import mapBadge from '../assets/map-badge.svg'
import './Booking.css'

export function Booking({ decorated = false, detail = false, catalogue = false }: { decorated?: boolean; detail?: boolean; catalogue?: boolean }) {
  const clinics = useContacts()
  return <section id="booking" className="booking overflow-hidden" aria-labelledby="booking-heading">
    <h2 id="booking-heading" className="sr-only">Запись на приём</h2>
    <SectionMarquee centered title="Запись" subtitle="Форма" />
    <div className="booking-body">
      <div className="booking-panel" data-decorated={decorated} data-detail={detail} data-catalogue={catalogue}>
        {decorated && (
          <div className="booking-art" aria-hidden="true">
            <picture><source media="(min-width: 960px)" srcSet={desktopBranch} /><img src={bookingBranch} alt="" className="booking-branch" loading="lazy" /></picture>
            <picture>{!catalogue && <source media="(min-width: 960px)" srcSet={desktopWoman} />}<img src={bookingWoman} alt="" className="booking-woman" loading="lazy" /></picture>
          </div>
        )}
        <div className="booking-intro">
          <div className="booking-intro-copy">
            <h3>Если вы затрудняетесь<br />с выбором услуги</h3>
            <p>Оставьте заявку и мы свяжемся с вами,<br />чтобы помочь и ответить на все вопросы</p>
          </div>
          <address className="booking-contacts" aria-label="Адреса и телефоны клиник">
            {clinics.map(clinic => <div key={clinic.id} className="booking-clinic">
              <span className="booking-clinic-images" aria-hidden="true"><span className="booking-clinic-photo"><img src={clinicPhoto} alt="" loading="lazy" /></span><picture className="booking-map-badge">
                <source media="(min-width: 960px)" srcSet={lightBadge} />
                <img src={mapBadge} alt="" />
              </picture></span>
              <div className="booking-clinic-copy"><a href={clinic.mapUrl} target="_blank" rel="noopener noreferrer">{clinic.address}</a><a href={'tel:' + clinic.phone.replace(/[^+\d]/g, '')}>{clinic.phone}</a></div>
            </div>)}
          </address>
        </div>
        <ContactForm decorated={decorated} />
      </div>
    </div>
  </section>
}
