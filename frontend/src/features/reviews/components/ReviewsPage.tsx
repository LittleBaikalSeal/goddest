import { useDesktop } from '../../../shared/hooks/useDesktop'
import { useRef, useState } from 'react'
import type { Review } from '../data'
import { specialistProfiles } from '../../specialists/profiles'
import { serviceDetails } from '../../services/detailData'
import { CatalogueIntro, PageHeading } from '../../../shared/ui/PageHeading'
import { CatalogueToolbar } from '../../../shared/ui/CatalogueToolbar'
import { usePublishedReviews } from '../usePublishedReviews'
import { ReviewCard, ReviewSource, ReviewStars } from './ReviewCard'
import prev from "../assets/prev.svg"
import next from "../assets/next.svg"
import google from '../assets/google.svg'
import zoon from '../assets/zoon.svg'
import prodoctorov from '../assets/prodoctorov.svg'
import './Reviews.css'
import './ReviewsPage.css'

const pageSize = 9

export function ReviewsPage() {
  const desktop = useDesktop()
  const { items, error, retry } = usePublishedReviews()
  const [query, setQuery] = useState('')
  const [person, setPerson] = useState('')
  const [service, setService] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<Review | null>(null)
  const [photo, setPhoto] = useState('')
  const photoDialog = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState(1)

  const branches = [...new Set(items?.map(review => review.branch).filter(Boolean))]
  const matching = (items ?? []).filter(review => {
    const text = review.text.toLocaleLowerCase('ru')
    const personMatches = person.startsWith('branch:') ? review.branch === person.slice(7) : text.includes(person)
    const serviceMatches = service.startsWith('source:') ? review.source === service.slice(7) : text.includes(service)
    return personMatches && serviceMatches && `${review.author} ${review.branch} ${text}`.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))
  })
  const last = Math.max(1, Math.ceil(matching.length / pageSize))
  const current = Math.min(page, last)
  const pages = [...new Set([1, current - 1, current, current + 1, last])].filter(number => number >= 1 && number <= last).sort((a, b) => a - b)
  const yandex = items?.filter(review => review.source === 'yandex') ?? []
  const gis = items?.filter(review => review.source === '2gis') ?? []
  const providers = [
    { name: 'Яндекс', logo: <ReviewSource source="yandex" />, reviews: yandex },
    { name: '2ГИС', logo: <ReviewSource source="2gis" />, reviews: gis },
    { name: 'Google', logo: <img src={google} alt="Google" /> },
    { name: 'ZOON', logo: <img src={zoon} alt="ZOON" /> },
    { name: 'ПроДокторов', logo: <img src={prodoctorov} alt="ПроДокторов" /> },
  ]

  const platforms = <div className="review-platform-stage interior-content"><ul className="review-platforms" aria-label="Площадки отзывов">
      {providers.map(({ name, logo, reviews }) => {
        const rating = reviews?.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 4.7
        return <li key={name}><span className="platform-logo">{logo}</span>
          <div title={reviews?.length ? 'Средняя оценка опубликованных отзывов' : 'Оценка из макета'}><span>{rating.toLocaleString('ru', { maximumFractionDigits: 1 })}</span><ReviewStars rating={rating} /></div>
        </li>
      })}
    </ul></div>

  return <>
    {desktop ? <CatalogueIntro title="Отзывы" subtitle="Оценки">{platforms}</CatalogueIntro> : <>{platforms}<PageHeading title="Отзывы" subtitle="Оценки" /></>}
    <section className="interior-content review-catalogue" aria-label="Опубликованные отзывы">
      <CatalogueToolbar label="Найти отзыв" query={query} onChange={value => { setQuery(value); setPage(1) }}>
        <div className="review-filters">
          <label>Специалист<select value={person} onChange={event => { setPerson(event.target.value); setPage(1) }}>
            <option value="">Все</option>
            <optgroup label="Специалисты">{specialistProfiles.map(p => <option key={p.surname} value={p.surname.toLocaleLowerCase('ru').replace(/ая$/, '')}>{p.surname} {p.given}</option>)}</optgroup>
            {!!branches.length && <optgroup label="Клиники">{branches.map(item => <option key={item} value={'branch:' + item}>{item}</option>)}</optgroup>}
          </select></label>
          <label>Услуга<select value={service} onChange={event => { setService(event.target.value); setPage(1) }}>
            <option value="">Все</option>
            <optgroup label="Услуги">{Object.values(serviceDetails).map(s => <option key={s.title} value={s.title.toLocaleLowerCase('ru').split(' в клинике')[0]}>{s.title}</option>)}</optgroup>
            <optgroup label="Источники"><option value="source:yandex">Яндекс</option><option value="source:2gis">2ГИС</option><option value="source:manual">Клиника</option></optgroup>
          </select></label>
        </div>
      </CatalogueToolbar>
      {error && <p className="catalogue-message" role="status">Не удалось обновить отзывы. <button className="underline" onClick={retry}>Повторить</button></p>}
      <div className="review-catalogue-grid">
        {matching.slice((current - 1) * pageSize, current * pageSize).map(review => <div className="review-tile" key={review.id}>
          <div><ReviewCard review={review} /></div>
          <button className="review-open" aria-label={`Открыть отзыв: ${review.author}`} onClick={() => { setSelected(review); dialog.current?.showModal() }} />
        </div>)}
      </div>
      {!error && !matching.length && <p className="catalogue-message" role="status">{items ? 'Отзывы не найдены.' : 'Загружаем отзывы…'}</p>}
      {last > 1 && <nav className="review-pagination" aria-label="Страницы отзывов">
        <button type="button" aria-label="Предыдущая страница" disabled={current === 1} onClick={() => setPage(current - 1)}><img src={prev} alt="" /></button>
        {pages.map((number, index) => <span key={number}>
          {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
          <button type="button" aria-current={current === number ? 'page' : undefined} onClick={() => setPage(number)}>{String(number).padStart(2, '0')}</button>
        </span>)}
        <button type="button" aria-label="Следующая страница" disabled={current === last} onClick={() => setPage(current + 1)}><img src={next} alt="" /></button>
      </nav>}
      <dialog ref={dialog} className="reviews-dialog" aria-label="Полный отзыв" onClose={() => setSelected(null)}>
        <div className="reviews-dialog-header"><h2>Отзыв</h2><form method="dialog"><button>Закрыть</button></form></div>
        {selected && <ReviewCard review={selected} full onOpenPhoto={url => { setPhoto(url); photoDialog.current?.showModal() }} />}
      </dialog>
      <dialog ref={photoDialog} className="review-photo-dialog" aria-label="Фото отзыва" onClose={() => setPhoto('')}>
        <div className="reviews-dialog-header"><span>Фото отзыва</span><form method="dialog"><button>Закрыть фото</button></form></div>
        {photo && <img src={photo} alt="Фото отзыва" />}
      </dialog>
    </section>
  </>
}
