import { useDesktop } from '../../shared/hooks/useDesktop'
import { useState } from 'react'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { CatalogueIntro, PageHeading } from '../../shared/ui/PageHeading'
import doctor from './assets/doctor.png'
import team from './assets/clinic-team.webp'
import available from '../../shared/assets/available.svg'
import coin from './assets/coin.svg'
import check from './assets/check.svg'
import zap from './assets/zap.svg'
import star from './assets/star.svg'
import portrait from './assets/portrait.webp'
import { jobCategories, jobs, type Job } from './data'
import { ContactForm } from '../booking'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { InfoRow } from '../../shared/ui/InfoRows'
import question from '../../shared/assets/question.svg'
import alert from '../../shared/assets/alert.svg'
import chevron from '../../shared/assets/chevron-up.svg'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import './JobsPage.css'

export function JobsPage({ job }: { job?: Job }) {
  const desktop = useDesktop()
  const [category, setCategory] = useState(jobCategories[0])
  const [query, setQuery] = useState('')
  const matching = category === jobCategories[0] ? jobs.filter(item => item !== job).filter(job =>
    `${job.title} ${job.description}`.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))) : []
  return (
    <>
      {job ? <>
        <CatalogueIntro title="Вакансия" subtitle="Подробнее" />
        <JobDetail job={job} />
        <SectionMarquee title="Вакансии" subtitle="Инфо" />
      </> : desktop ? <CatalogueIntro title="Вакансии" /> : <PageHeading title="Вакансии" subtitle="Инфо" />}
      <section className="catalogue-content job-catalogue" aria-label="Открытые вакансии">
        <CatalogueToolbar label="Найти вакансию" query={query} onChange={setQuery}>
          <CategoryFilters label="Категории работ" categories={jobCategories} active={category} onChange={setCategory} />
        </CatalogueToolbar>
        <ul className="job-grid">
          {matching.map(job => <li key={job.title}>
            <div className="job-photo">
              <img src={desktop ? doctor : team} alt="" loading="lazy" />
              <div><Status job={job} /><span><img src={coin} alt="" />{job.salary}р.</span></div>
            </div>
            <div className="job-copy"><h2>{job.title}</h2><p>{job.description}</p></div>
            <InteriorLink href={`/jobs/${job.slug}`}>Подробнее о вакансии</InteriorLink>
          </li>)}
        </ul>
        {!matching.length && <CatalogueMessage>Вакансии не найдены.</CatalogueMessage>}
      </section>
    </>
  )
}

function Status({ job }: { job: Job }) {
  return <span><img src={available} alt="" />{job.available ? 'Доступно' : 'Закрыто'}</span>
}

function JobDetail({ job }: { job: Job }) {
  const conditions = [
    ['Трудоустройство', job.employment, check],
    ['Заработная плата', job.salary + ' р. / мес.', coin],
    ['График', job.schedule, zap],
    ['Формат работы', job.format, star],
  ]
  const sections = [
    ['О вакансии', job.description],
    ['Трудоустройство', job.employment + '. График и формат работы обсуждаются на собеседовании.'],
    ['Как откликнуться?', 'Укажите имя и телефон, расскажите о своём опыте в комментарии и отправьте письмо через почтовое приложение.'],
  ]
  return <section className="detail-inset info-rows info-rows--detail" aria-label={job.title}>
    <div className="job-hero">
      <article className="job-profile relative isolate flex justify-between overflow-hidden bg-white uppercase">
        <img src={portrait} alt="" className="absolute -z-10" />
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
    {sections.map(([title, summary], index) => <InfoRow key={title} title={title} summary={summary}
      icon={index === 2 ? alert : question} indicator={chevron}><p>{summary}</p></InfoRow>)}
  </section>
}
