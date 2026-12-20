import { useDesktop } from '../../shared/hooks/useDesktop'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useContacts } from './useContacts'
import { openingHours } from './hours'
import type { Contact } from '../../../../shared/contacts.mjs'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { RoomCarousel } from './RoomCarousel'
import star from './assets/star.svg'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { YandexMap } from '../../shared/ui/YandexMap'
import { clinicMapUrl } from './mapConfig'
import '../../shared/ui/CatalogueToolbar.css'
import './ContactsPage.css'

const phoneLink = (clinic: Contact) => 'tel:' + clinic.phone.replace(/[^+\d]/g, '')

function useClinicSelection() {
  const entries = useContacts()
  const [selected, setSelected] = useState('')
  const active = entries.find(clinic => clinic.id === selected) ?? entries[0]
  const filters = active && <CategoryFilters label="Филиалы клиники" categories={entries.map(clinic => clinic.id)}
    active={active.id} getLabel={id => entries.find(clinic => clinic.id === id)!.address} onChange={setSelected} />
  return { active, filters, rooms: active?.interiorPhotos.map(photo => photo.url) ?? [] }
}

function BranchFilters({ activeId, children }: { activeId: string; children: ReactNode }) {
  const toolbar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const button = toolbar.current?.querySelector('[aria-pressed=true]')
    const row = button?.parentElement
    if (!button || !row) return
    const { left, right } = button.getBoundingClientRect()
    const bounds = row.getBoundingClientRect()
    if (left < bounds.left || right > bounds.right) row.scrollLeft += left - bounds.left
  }, [activeId])
  return <div ref={toolbar} className="catalogue-toolbar catalogue-content">{children}</div>
}

export function ContactsPage() {
  const desktop = useDesktop()
  const { active, filters, rooms } = useClinicSelection()
  const addresses = !desktop && active ? <BranchFilters activeId={active.id}>{filters}</BranchFilters> : filters

  return <>
    <CatalogueIntro spacious={!desktop} title="Контакты" subtitle="Адреса" description="Красота начинается с нашего знакомства" />
    {active && <>
    <section className="clinic-section clinic-info interior-content" aria-label="Филиалы клиники">
      {addresses}
      {!!rooms.length && <RoomCarousel key={active.id} rooms={rooms} mobile={!desktop} />}
      <dl className="clinic-hours">
        <div><dt>Телефон для связи</dt><dd><a href={phoneLink(active)}>{active.phone}</a></dd></div>
        {active.hours && <div><dt>Время работы</dt><dd>{openingHours(active.hours).map(line => <div key={line}>{line}</div>)}</dd></div>}
      </dl>
    </section>
    <section className="clinic-section clinic-map-section interior-section" aria-label="Карта проезда">
      <SectionMarquee title="Карта" subtitle="До нас" centered={!desktop} />
      {addresses}
      <div className="clinic-map-grid interior-content">
        <article className="clinic-directions">
          <div>
            <h2>{desktop ? active.address.replace(/^Клиника /, 'Клиника\n') :
              <a href={active.mapUrl} target="_blank" rel="noreferrer" title="Проложить маршрут">
                {active.address.replace(/^(Клиника|Косметология) /, '$1\n')}
              </a>}</h2>
            {active.slug === 'ablukova' && <a className="clinic-rating" href="/reviews">
              <span>5</span>
              {Array.from({ length: 5 }, (_, i) => <img key={i} src={star} alt="" />)}
              <span>34 отзыва</span>
            </a>}
          </div>
          {active.directions.length || active.entrance ? <div className="clinic-instructions">
            {active.directions.map(({title, text}, index) => <div key={index}><h3>{title}</h3><p>{text}</p></div>)}
            {!active.directions.length && <p>{active.entrance}</p>}
          </div> : <a className="underline" href={phoneLink(active)}>{active.phone}</a>}
        </article>
        <div className="clinic-map">
          <YandexMap src={clinicMapUrl(active)} title={`Яндекс Карты — Ульяновск, ${active.address}`} />
        </div>
      </div>
    </section>
    </>}
  </>
}

export function ClinicGallery() {
  const { active, filters, rooms } = useClinicSelection()
  if (!active) return null
  const photos = rooms.length >= 4 ? [rooms[0], rooms[2], rooms[1], rooms.at(-1)!] : rooms
  return <section className="clinic-section interior-section" aria-label="Адреса клиник">
    <SectionMarquee title="Клиники" subtitle="Адреса" />
    {filters}
    {!!photos.length && <div className="clinic-gallery interior-content">
      {photos.map(src => <img key={src} src={src} alt="Интерьер клиники" loading="lazy" />)}
    </div>}
  </section>
}
