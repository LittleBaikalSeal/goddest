import { matchesSearch, searchText } from '../../../../shared/search.mjs'
import { useCatalogueSearch } from '../../shared/hooks/useCatalogueSearch'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { useState } from 'react'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { CatalogueIntro, PageHeading } from '../../shared/ui/PageHeading'
import doctor from './assets/doctor.png'
import team from './assets/clinic-team.webp'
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
import question from '../../shared/assets/question.svg'
import alert from '../../shared/assets/alert.svg'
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
      {job ? <>
        <CatalogueIntro title="Вакансия" subtitle="Подробнее" description={desktop ? catalogueDescription : undefined} />
        <JobDetail job={job} desktop={desktop} />
        <SectionMarquee centered={desktop} title="Вакансии" subtitle={desktop ? 'Другие' : 'Инфо'} />
      </> : desktop ? <CatalogueIntro title="Вакансии" description={catalogueDescription} /> : <PageHeading title="Вакансии" subtitle="Инфо" />}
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
      <ul className="job-grid">
        {visible.map(job => <JobCard key={job.slug} job={job} desktop={desktop} />)}
      </ul>
      {!matching.length && <CatalogueMessage>Вакансии не найдены.</CatalogueMessage>}
      {desktop && <Pagination label="Страницы вакансий"
        page={currentPage} pageCount={pageCount} onChange={setPage} />}
    </section>
  )
}

function JobCard({ job, desktop }: { job: Job; desktop: boolean }) {
  const copy = <div className="job-copy"><h2>{job.title}</h2><p>{job.description}</p></div>
  return <li>
    <div className="job-photo">
      <img src={desktop ? doctor : team} alt="" loading="lazy" />
      <div className="job-badges"><Status job={job} /><span><img src={coin} alt="" />{job.salary}р.</span></div>
      {desktop && copy}
    </div>
    {!desktop && copy}
    <InteriorLink href={`/jobs/${job.slug}`}>Подробнее о вакансии</InteriorLink>
  </li>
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
  const mobileSections = [
    { title: 'Трудоустройство', summary: `${job.employment}. График и формат работы обсуждаются на собеседовании.`, icon: question },
    { title: 'Как откликнуться?', summary: 'Укажите имя и телефон, расскажите о своём опыте в комментарии и отправьте письмо через почтовое приложение.', icon: alert },
  ]
  return <section className="job-detail detail-inset info-rows info-rows--detail" aria-label={job.title}>
    <div className="job-hero">
      <article className="job-profile relative isolate flex justify-between overflow-hidden bg-white uppercase">
        <img src={portrait} alt="" className="job-portrait absolute -z-10" />
        {desktop && <span className="job-profile-art" aria-hidden="true" />}
        <div className="flex flex-col items-start justify-between"><p>{job.intro}</p><Status job={job} /></div>
        <div className="flex flex-col justify-between">
          <h2>{job.title}</h2>
          <dl>{conditions.map(([label, value, icon]) => <div key={label}>
            <dt>{label}</dt><dd><img src={icon} alt="" />{value}</dd>
          </div>)}</dl>
        </div>
      </article>
      {job.available && <ContactForm vacancy={job.title} />}
    </div>
    <InfoRow title="О вакансии" summary={job.description} icon={desktop ? info : question} indicator={chevron}>
      <p>{job.description}</p>
    </InfoRow>
    {!desktop && mobileSections.map(({ title, summary, icon }) => <InfoRow key={title} title={title} summary={summary}
      icon={icon} indicator={chevron}><p>{summary}</p></InfoRow>)}
  </section>
}
