import max from '../assets/max.svg'
import telegram from '../assets/telegram.svg'
import whatsapp from '../assets/whatsapp.svg'
import { ContactForm } from './ContactForm'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { useContacts } from '../../contacts'
import bookingWoman from '../assets/booking-woman.png'
import clinicPhoto from '../assets/clinic-thumb.webp'
import lightBadge from '../assets/map-badge-light.png'
import mapBadge from '../assets/map-badge.svg'
import './Booking.css'

const channels = [
  ['maxUrl', 'MAX', max], ['telegramUrl', 'Telegram', telegram], ['whatsappUrl', 'WhatsApp', whatsapp],
] as const

function phoneHref(phone: string) {
  return 'tel:' + phone.replace(/[^+\d]/g, '').replace(/^8(?=\d{10}$)/, '+7')
}

function ClinicAddress({ address }: { address: string }) {
  const prefix = address.match(/^(Клиника|Косметология) (?=\S)/)?.[0]
  if (!prefix) return address
  return <><span className="booking-address-prefix">{prefix}</span>{address.slice(prefix.length)}</>
}

export function Booking({ decorated = false }: { decorated?: boolean }) {
  const clinics = useContacts()
  const links = channels.flatMap(([key, name, icon]) => {
    const urls = new Map<string, string[]>()
    for (const clinic of clinics) {
      const url = clinic[key]
      if (url) urls.set(url, [...urls.get(url) ?? [], clinic.address])
    }
    return Array.from(urls, ([url, addresses]) => ({ name, icon, url,
      label: urls.size > 1 ? name + ' · ' + addresses.join(', ') : name }))
  })
  return <section id="booking" className="booking overflow-hidden" aria-labelledby="booking-heading">
    <h2 id="booking-heading" className="sr-only">Запись на приём</h2>
    <SectionMarquee centered title="Запись" subtitle="Форма" />
    <div className="booking-body">
      <div className="booking-panel" data-decorated={decorated}>
        {decorated && (
          <div className="booking-art" aria-hidden="true">
            <img src={bookingWoman} width="1674" height="940" alt="" className="booking-woman" loading="lazy" />
            <span className="booking-pattern" />
            <span className="booking-shade"><BlurLayers smooth /></span>
          </div>
        )}
        <div className="booking-intro">
          <div className="booking-intro-copy">
            <h3>Если вы затрудняетесь<br />с выбором услуги</h3>
            <p>Оставьте заявку и мы свяжемся с вами, <br />чтобы помочь и ответить на все вопросы</p>
          </div>
          {!!clinics.length && <address className="booking-contacts" aria-label="Адреса и телефоны клиник">
            {!!links.length && <div className="booking-channels">
              {links.map(({ name, icon, url, label }) => <a key={url} aria-label={label} title={label}
                className="button-feedback" target="_blank" rel="noopener noreferrer" href={url}>
                <img src={icon} alt="" data-channel={name} />
              </a>)}
            </div>}
            {clinics.map(clinic => <div key={clinic.id} className="booking-clinic">
              <span className="booking-clinic-images" aria-hidden="true">
                <span className="booking-clinic-photo"><img src={clinicPhoto} alt="" loading="lazy" /></span>
                <img className="booking-map-badge" src={decorated ? lightBadge : mapBadge} alt="" />
              </span>
              <div className="booking-clinic-copy">
                <a href={clinic.mapUrl} target="_blank" rel="noopener noreferrer" aria-label={clinic.address}>
                  <ClinicAddress address={clinic.address} />
                </a>
                {[clinic.phone, ...clinic.extraPhones ?? []].map(phone =>
                  <a key={phone} href={phoneHref(phone)}>{phone}</a>)}
              </div>
            </div>)}
          </address>}
        </div>
        <ContactForm decorated={decorated} />
      </div>
    </div>
  </section>
}
