import { matchesSearch, searchText } from '../../../../shared/search.mjs'
import { useCatalogueSearch } from '../../shared/hooks/useCatalogueSearch'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { useState } from 'react'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { MobileCarousel } from '../../shared/ui/MobileCarousel'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import doctor from './assets/doctor.png'
import available from '../../shared/assets/available.svg'
import coin from '../../shared/assets/coin.svg'
import check from '../../shared/assets/check.svg'
import zap from './assets/zap.svg'
import star from './assets/star.svg'
import portrait from './assets/portrait.webp'
import { jobCategories, jobs, type Job } from './data'
import { ContactForm } from '../booking'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { InfoRow } from '../../shared/ui/InfoRows'
import info from '../../shared/assets/info.svg'
import chevron from '../../shared/assets/chevron-up.svg'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import './JobsPage.css'

const catalogueDescription = 'Станьте частью нашей команды'
const vacanciesPerPage = 6

export function JobsPage({ job }: { job?: Job }) {
  const desktop = useDesktop()
  return (
    <>
      <CatalogueIntro spacious={!desktop} title={job && desktop ? 'Вакансия' : 'Вакансии'}
        subtitle={job ? 'Подробнее' : 'Инфо'} description={catalogueDescription} />
      {job && <>
        <JobDetail job={job} desktop={desktop} />
        <SectionMarquee centered={desktop} title="Вакансии" subtitle="Другие" />
      </>}
      <JobCatalogue excluded={job} desktop={desktop} />
    </>
  )
}

function JobCatalogue({ excluded, desktop }: { excluded?: Job; desktop: boolean }) {
  const { query, terms, category, setQuery, setCategory } = useCatalogueSearch(jobCategories[0])
  const [page, setPage] = useState(1)
  const matching = jobs.filter(job => job !== excluded && (!category || job.category === category) &&
    matchesSearch(searchText(job.title, job.description), terms))
  const pageCount = Math.max(1, Math.ceil(matching.length / vacanciesPerPage))
  const currentPage = Math.min(page, pageCount)
  const visible = desktop ? matching.slice((currentPage - 1) * vacanciesPerPage, currentPage * vacanciesPerPage) : matching
  return (
    <section className="catalogue-content job-catalogue" aria-label={excluded ? 'Другие вакансии' : 'Открытые вакансии'}>
      <CatalogueToolbar label="Найти вакансию" query={query} onChange={value => { setQuery(value); setPage(1) }}>
        <CategoryFilters label="Категории работ" categories={jobCategories} active={category} onChange={value => { setCategory(value); setPage(1) }} />
      </CatalogueToolbar>
      {!desktop ? (
        <MobileCarousel key={category + terms.join(' ')} items={visible} paginationLabel="Страницы вакансий">
          {job => <article className="job-slide"><JobCard job={job} desktop={false} /></article>}
        </MobileCarousel>
      ) : (
        <ul className="job-grid">
          {visible.map(job => <li key={job.slug}><JobCard job={job} desktop /></li>)}
        </ul>
      )}
      {!matching.length && <CatalogueMessage>Вакансии не найдены.</CatalogueMessage>}
      {desktop && <Pagination label="Страницы вакансий"
        page={currentPage} pageCount={pageCount} onChange={setPage} />}
    </section>
  )
}

function JobCard({ job, desktop }: { job: Job; desktop: boolean }) {
  return <>
    <JobPhoto job={job} desktop={desktop} />
    <InteriorLink href={`/jobs/${job.slug}`} className={desktop ? undefined : 'interior-button-fixed'}>Подробнее о вакансии</InteriorLink>
  </>
}

function JobPhoto({ job, desktop }: { job: Job; desktop: boolean }) {
  return <div className="job-photo">
    <img src={desktop ? doctor : portrait} alt="" loading={desktop ? 'lazy' : 'eager'} />
    {!desktop && <div className="job-fade" aria-hidden="true"><BlurLayers /></div>}
    <div className="job-badges"><Status job={job} />{desktop && <span><img src={coin} alt="" />{job.salary}р.</span>}</div>
    <div className="job-copy"><h2>{job.title}</h2><p>{desktop ? job.description : job.intro}</p></div>
  </div>
}

function Status({ job }: { job: Job }) {
  return <span><img src={available} alt="" />{job.available ? 'Доступно' : 'Закрыто'}</span>
}

function JobDetail({ job, desktop }: { job: Job; desktop: boolean }) {
  const conditions = [
    ['Трудоустройство', job.employment, check],
    ['Заработная плата', job.salary + ' р. / мес.', coin],
    ['График', job.schedule, zap],
    ['Формат работы', job.format, star],
  ]
  const terms = <dl className="job-terms">{conditions.map(([label, value, icon]) => <div key={label}>
    <dt className={desktop ? undefined : 'sr-only'}>{label}</dt>
    <dd><img src={icon} alt="" />{value}</dd>
  </div>)}</dl>
  return <section className="job-detail detail-inset info-rows info-rows--detail" aria-label={job.title}>
    <div className="job-hero">
      {desktop ? (
        <article className="job-profile relative isolate flex justify-between overflow-hidden bg-white uppercase">
          <img src={portrait} alt="" className="job-portrait absolute -z-10" />
          <span className="job-profile-art" aria-hidden="true" />
          <div className="flex flex-col items-start justify-between"><p>{job.intro}</p><Status job={job} /></div>
          <div className="flex flex-col justify-between"><h2>{job.title}</h2>{terms}</div>
        </article>
      ) : (
        <>
          <JobPhoto job={job} desktop={false} />
          {terms}
        </>
      )}
      {job.available && <ContactForm vacancy={job.title} />}
    </div>
    {desktop && <InfoRow title="О вакансии" summary={job.description} icon={info} indicator={chevron}>
      <p>{job.description}</p>
    </InfoRow>}
  </section>
}
