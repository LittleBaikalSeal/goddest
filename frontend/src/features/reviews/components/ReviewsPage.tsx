import { useRef, useState } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { pinnedFirst, type Review } from '../data'
import { useSpecialists } from '../../specialists/site'
import { useCatalogue } from '../../services'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { CategoryFilters } from '../../../shared/ui/CategoryFilters'
import { CatalogueMessage, CatalogueToolbar } from '../../../shared/ui/CatalogueToolbar'
import { usePublishedReviews } from '../usePublishedReviews'
import { ReviewCard, ReviewSource, ReviewStars } from './ReviewCard'
import { ReviewsDialog } from './ReviewsDialog'
import { ReviewPhotoDialog } from './ReviewPhotoDialog'
import { Pagination } from '../../../shared/ui/Pagination'
import google from '../assets/google.svg'
import zoon from '../assets/zoon.svg'
import prodoctorov from '../assets/prodoctorov.svg'
import './Reviews.css'
import './ReviewsPage.css'

export function ReviewsPage() {
  const { services, 'service-categories': categories } = useCatalogue()
  const desktop = useDesktop()
  const pageSize = desktop ? 9 : 2
  const specialistProfiles = useSpecialists()
  const { items, error, retry } = usePublishedReviews()
  const [query, setQuery] = useState('')
  const [person, setPerson] = useState('')
  const [service, setService] = useState('')
  const [category, setCategory] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<Review | null>(null)
  const [photo, setPhoto] = useState('')
  const photoDialog = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState(1)

  const branches = [...new Set(items?.map(review => review.branch).filter(Boolean))]
  const categoryServices = !desktop && category ? services.filter(item => item.categoryId === category) : null
  const matching = (items ?? []).filter(review => {
    if (categoryServices && !categoryServices.some(item => review.serviceIds.includes(item.id))) return false
    const text = review.text.toLocaleLowerCase('ru')
    const personMatches = person.startsWith('branch:') ? review.branch === person.slice(7) : !person || review.specialistIds.includes(person)
    const serviceMatches = service.startsWith('source:') ? review.source === service.slice(7) : !service || review.serviceIds.includes(service)
    return personMatches && serviceMatches && `${review.author} ${review.branch} ${text}`.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))
  })
  if (desktop) matching.sort(pinnedFirst)
  const last = Math.max(1, Math.ceil(matching.length / pageSize))
  const current = Math.min(page, last)
  const yandex = items?.filter(review => review.source === 'yandex') ?? []
  const gis = items?.filter(review => review.source === '2gis') ?? []
  const providers = [
    { name: 'Яндекс', href: 'https://yandex.ru/maps/org/boginya/87475383722/reviews/', logo: <ReviewSource source="yandex" />, reviews: yandex },
    { name: '2ГИС', href: 'https://2gis.ru/ulyanovsk/firm/70000001080165598/tab/reviews', logo: <ReviewSource source="2gis" />, reviews: gis },
    { name: 'Google', href: 'https://g.co/kgs/JLCKrPz', logo: <img src={google} alt="Google" /> },
    { name: 'ZOON', href: 'https://zoon.ru/ulyanovsk/beauty/klinika_boginya_na_novosondetskom_bulvare/', logo: <img src={zoon} alt="ZOON" /> },
    { name: 'ПроДокторов', href: 'https://prodoctorov.ru/ulyanovsk/set/4683-kosmetologiya-_boginya/', logo: <img src={prodoctorov} alt="ПроДокторов" /> },
  ]

  const { deck, gestures } = useCarouselDrag(desktop ? 0 : providers.length, width => -194 / width, {
    mouseDrag: true,
    motion: {
      draw: (element, position) => element.style.setProperty('--platform-drag', String(position % providers.length)),
      renderKey: () => 0,
    },
  })

  const platforms = <div className="review-platform-stage interior-content" ref={deck} {...(!desktop && gestures)}>
    <ul className="review-platforms" aria-label="Площадки отзывов">
      {providers.map(({ name, href, logo, reviews }, index) => {
        const rating = reviews?.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 4.7
        return <li key={name}>
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Отзывы о клинике на ${name} (новая вкладка)`}
            draggable={desktop} onFocus={() => deck.current?.style.setProperty('--platform-focus', String(index))}>
            <span className="platform-logo">{logo}</span>
            <div className="platform-rating" title={reviews?.length ? 'Средняя оценка опубликованных отзывов' : 'Оценка из макета'}><span>{rating.toLocaleString('ru', { maximumFractionDigits: 1 })}</span><ReviewStars rating={rating} /></div>
          </a>
        </li>
      })}
    </ul></div>

  return <>
    <CatalogueIntro spacious={!desktop} title="Отзывы" subtitle="Оценки" description="Ваши слова — наша лучшая награда">{platforms}</CatalogueIntro>
    <section className="catalogue-content review-catalogue" aria-label="Опубликованные отзывы" aria-busy={!items && !error}>
      <CatalogueToolbar wideSearch={desktop} label="Найти отзыв" query={query} onChange={value => { setQuery(value); setPage(1) }}>
        <div className="review-filters" role={desktop ? undefined : 'group'} aria-label={desktop ? undefined : 'Фильтры отзывов'}>
          {!desktop && categories.length > 0 && <CategoryFilters label="Категории услуг" categories={['', ...categories.map(c => c.id)]}
            getLabel={id => categories.find(c => c.id === id)?.title ?? 'Все'} active={category}
            onChange={id => { setCategory(id); if (!service.startsWith('source:')) setService(''); setPage(1) }} />}
          <label className="catalogue-select"><span>Специалист</span><select data-muted={!person} value={person} onChange={event => { setPerson(event.target.value); setPage(1) }}>
            <option value="">Все</option>
            <optgroup label="Специалисты">{specialistProfiles.map(p => <option key={p.id} value={p.id}>{p.surname} {p.given}</option>)}</optgroup>
            {!!branches.length && <optgroup label="Клиники">{branches.map(item => <option key={item} value={'branch:' + item}>{item}</option>)}</optgroup>}
          </select></label>
          <label className="catalogue-select"><span>Услуга</span><select data-muted={!service} value={service} onChange={event => {
            const value = event.target.value
            if (value && !value.startsWith('source:')) setCategory('')
            setService(value)
            setPage(1)
          }}>
            <option value="">Все</option>
            <optgroup label="Услуги">{services.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</optgroup>
            <optgroup label="Источники"><option value="source:yandex">Яндекс</option><option value="source:2gis">2ГИС</option><option value="source:manual">Клиника</option></optgroup>
          </select></label>
        </div>
      </CatalogueToolbar>
      {error && <CatalogueMessage>Не удалось обновить отзывы. <button className="underline" onClick={retry}>Повторить</button></CatalogueMessage>}
      <div className="review-catalogue-grid reviews-mobile">
        {matching.slice((current - 1) * pageSize, current * pageSize).map(review => {
          const specialist = !desktop && specialistProfiles.find(profile => review.specialistIds.includes(profile.id))
          return <div className="review-tile" key={review.id}>
            <ReviewCard review={review} pinned={desktop && !!review.pinPosition}
              specialistName={specialist ? `${specialist.surname} ${specialist.given}` : undefined} />
            <button className="review-open" aria-label={`Открыть отзыв: ${review.author}`} onClick={() => { setSelected(review); dialog.current?.showModal() }} />
          </div>
        })}
      </div>
      {!error && !matching.length && <CatalogueMessage>{items ? 'Отзывы не найдены.' : 'Загружаем отзывы…'}</CatalogueMessage>}
      <Pagination compact={!desktop} label="Страницы отзывов" page={current} pageCount={last} onChange={setPage} />
      <ReviewsDialog ref={dialog} title="Отзыв" onClose={() => setSelected(null)}>
        {selected && <ReviewCard review={selected} full onOpenPhoto={url => { setPhoto(url); photoDialog.current?.showModal() }} />}
      </ReviewsDialog>
      <ReviewPhotoDialog ref={photoDialog} src={photo} onClose={() => setPhoto('')} />
    </section>
  </>
}
