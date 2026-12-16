import { useDesktop } from '../../shared/hooks/useDesktop'
import { useState } from 'react'
import { useContacts } from './useContacts'
import { defaultContacts, type Contact } from '../../../../shared/contacts.mjs'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { RoomCarousel } from './RoomCarousel'
import star from './assets/star.svg'
import { CatalogueIntro, PageHeading } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import green from './assets/green-room.webp'
import reception from './assets/reception.webp'
import treatment from './assets/treatment-room.webp'
import light from './assets/light-room.webp'
import purple from './assets/purple-room.webp'
import { YandexMap } from '../../shared/ui/YandexMap'
import { clinicMapUrl } from './mapConfig'
import city from './assets/ulyanovsk.webp'
import plus from './assets/plus.svg'
import minus from './assets/minus.svg'
import location from './assets/location.svg'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import './ContactsPage.css'

const rooms = [light, reception, green, purple, treatment]
const roomByClinic: Record<string, number> = { ablukova: 2, novosondetskiy: 3, 'yugo-zapadnaya': 0 }
const directions = [
  ['С Центра (ул. Гончарова)', 'От ЦБ: прямо по Гончарова, у Обелиска направо на Минаева. За «Аквамоллом» направо на Аблукова, объедьте ТЦ с торца и направо к воротам ЖК «Аквамарин».'],
  ['С Заволжья (Левого берега)', 'С левого берега: через Императорский мост по «восьмёрке» на Минаева. За «Аквамоллом» направо на Аблукова, объедьте ТЦ с торца и направо к воротам ЖК «Аквамарин».'],
]
const entrance = ' Звоните +7 902 355-55-86 — откроем. Далее прямо, 4-й дом, вход со двора («Богиня», Аблукова, 14).'
const phoneLink = (clinic: Contact) => 'tel:' + clinic.phone.replace(/[^+\d]/g, '')

function useClinicSelection() {
  const clinics = useContacts()
  const entries = (clinics.length ? clinics : defaultContacts).toSorted((a, b) => Number(b.id === 'ablukova') - Number(a.id === 'ablukova'))
  const [selected, setSelected] = useState('ablukova')
  const active = entries.find(clinic => clinic.id === selected) ?? entries[0]
  const filters = <CategoryFilters label="Филиалы клиники" categories={entries.map(clinic => clinic.address)} active={active.address}
    onChange={address => setSelected(entries.find(clinic => clinic.address === address)!.id)} />
  return { active, filters }
}

export function ContactsPage() {
  const desktop = useDesktop()
  const { active, filters } = useClinicSelection()
  const [zoom, setZoom] = useState(1)
  const center = roomByClinic[active.id]

  return <>
    {desktop ? <CatalogueIntro title="Контакты" subtitle="Адреса" description="Красота начинается с нашего знакомства" /> : <PageHeading title="Контакты" subtitle="Инфо" />}
    <section className="clinic-section interior-content" aria-label="Филиалы клиники">
      {filters}
      {desktop ? <RoomCarousel key={active.id} rooms={rooms} initial={center ?? 2} />
        : center !== undefined && <div className="clinic-room-stage">
        {[-2, -1, 0, 1, 2].map((offset, index) => <img key={offset} data-slot={index}
          src={rooms[(rooms.length + center + offset) % rooms.length]} alt={offset === 0 ? 'Интерьер клиники' : ''} />)}
      </div>}
      <dl className="clinic-hours">
        <div><dt>Телефон для связи</dt><dd><a href={phoneLink(active)}>{active.phone}</a></dd></div>
        {active.id === 'ablukova' && <div><dt>Время работы</dt><dd>пн–вс 10:00 – 20:00</dd></div>}
      </dl>
    </section>
    <section className="clinic-section clinic-map-section interior-section" aria-label="Карта проезда">
      <SectionMarquee title="Карта" subtitle="До нас" />
      {filters}
      <div className="clinic-map-grid interior-content">
        <article className="clinic-directions">
          <div>
            <h2>{desktop ? active.address.replace(/^Клиника /, 'Клиника\n') : active.address}</h2>
            {desktop && active.id === 'ablukova' && <a className="clinic-rating" href="/reviews">
              <span>5</span>
              {Array.from({ length: 5 }, (_, i) => <img key={i} src={star} alt="" />)}
              <span>34 отзыва</span>
            </a>}
          </div>
          {active.id === 'ablukova' ? <div className="clinic-instructions">
            {directions.map(([title, text]) => <div key={title}><h3>{title}</h3><p>{desktop ? text : text + entrance}</p></div>)}
          </div> : <a className="underline" href={phoneLink(active)}>{active.phone}</a>}
          {!desktop && <div className="flex flex-wrap gap-2">
            <InteriorLink href={active.mapUrl} target="_blank" rel="noreferrer">Проложить маршрут</InteriorLink>
          </div>}
        </article>
        <div className="clinic-map">
          {desktop ? (
            <YandexMap src={clinicMapUrl(active)} title={`Яндекс Карты — Ульяновск, ${active.address}`} />
          ) : <>
            <img className="clinic-map-art" src={city} alt="Ульяновск на карте" style={{ scale: zoom }} />
            <div className="clinic-map-controls">
              <div>
                <button type="button" onClick={() => setZoom(value => Math.min(2, value + .25))} disabled={zoom === 2} aria-label="Увеличить карту"><img src={plus} alt="" /></button>
                <button type="button" onClick={() => setZoom(value => Math.max(1, value - .25))} disabled={zoom === 1} aria-label="Уменьшить карту"><img src={minus} alt="" /></button>
              </div>
              <a href={active.mapUrl} target="_blank" rel="noreferrer" aria-label="Проложить маршрут" title="Проложить маршрут"><img src={location} alt="" /></a>
            </div>
          </>}
        </div>
      </div>
    </section>
  </>
}

export function ClinicGallery() {
  const { active, filters } = useClinicSelection()
  const center = roomByClinic[active.id]
  return <section className="clinic-section interior-section" aria-label="Адреса клиник">
    <SectionMarquee title="Клиники" subtitle="Адреса" />
    {filters}
    {center !== undefined && <div className="clinic-gallery interior-content">
      {[0, 2, 1, -1].map(offset => <img key={offset} src={rooms[(rooms.length + center + offset) % rooms.length]} alt="Интерьер клиники" loading="lazy" />)}
    </div>}
  </section>
}
