import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import chevron from '../../shared/assets/chevron-up.svg'
import { InfoRow } from '../../shared/ui/InfoRows'
import { ClinicGallery } from '../contacts'
import team1 from './assets/team-1.webp'
import team2 from './assets/team-2.webp'
import team3 from './assets/team-3.webp'
import team4 from './assets/team-4.webp'
import team5 from './assets/team-5.webp'
import training17 from './assets/training-17.webp'
import training18 from './assets/training-18.webp'
import training19 from './assets/training-19.webp'
import training20 from './assets/training-20.webp'
import drop from './assets/drop.svg'
import user from './assets/userround.svg'
import wand from './assets/wandsparkles.svg'
import scroll from './assets/scrolltext.svg'
import shield from './assets/shieldcheck.svg'
import link from './assets/link.svg'
import languages from './assets/languages.svg'
import star from './assets/star.svg'
import target from './assets/target.svg'
import zap from './assets/zap.svg'
import director from './assets/director.webp'
import directorStar from './assets/director-star.svg'
import file from './assets/director-file.svg'
import { AboutDesktop } from './AboutDesktop'
import './AboutPage.css'

const values = [
  ['Самые передовые технологии омоложения', drop],
  ['Индивидуальный подход к каждому пациенту', user],
  ['Эксклюзивные авторские методики', wand],
  ['Высококвалифицированные специалисты', scroll],
  ['Сертифицированные препараты', shield],
]
const methods = [
  [training17, link, 'Комплексный и превентивный подход: собираем полный анамнез и проверяем анализы на дефициты, чтобы обеспечить стойкий результат коррекции.'],
  [training18, wand, 'В клинике используется современное оборудование премиум-класса.'],
  [training19, languages, 'Врачи клиники регулярно проходят обучение в России и за границей, посещают международные конгрессы и симпозиумы.'],
]
const timeline = [
  ['2006', 'Практический курс «Имплантология сегодня» (Кляйн-Витерсхайм, Германия).', wand],
  ['2007', 'Цикл лекций и практических семинаров «Современные методы пародонтальной хирургии» (Москва).', target],
  ['2007', 'Конференция Nobel Biocare World Tour (Москва).', star],
  ['2007', 'Семинар «Обследование стоматологического больного. Медицинская документация и порядок её оформления» (Москва).', zap],
]
const docs = [
  ['Уведомление о предоставлении лицензии на осуществление медицинской деятельности', 'PDF · 359 КБ'],
  ['Выписка из реестра лицензий по состоянию на 14:04 01.03.2024', 'PDF · 418 КБ'],
]

const safety = [
  ['Качество материалов', 'В клинике используют сертифицированные препараты.'],
  ['Квалификация специалистов', 'Врачи регулярно проходят обучение и участвуют в профессиональных конгрессах.'],
  ['Лицензия на медицинскую деятельность', 'Информация о лицензии доступна в разделе «Правовая информация».'],
] as const

function AboutRows({ items }: { items: ReadonlyArray<readonly [string, string, string?]> }) {
  return <div className="info-rows">
    {items.map(([title, description, icon]) => <InfoRow key={title} title={title} summary={description} indicator={chevron} icon={icon}>
      <p>{description}</p>
    </InfoRow>)}
  </div>
}

export function AboutPage({ promotions }: { promotions: ReactNode }) {
  const desktop = useDesktop()
  if (desktop) return <AboutDesktop promotions={promotions} />

  return <>
    <h1 className="sr-only">О центре</h1>
    <div className="about-team" aria-label="Команда клиники">
      {[team1, team2, team3, team4, team5].map((image, index) => <img src={image} alt="" key={image} data-portrait={index + 1} />)}
    </div>
    <section className="interior-section">
      <SectionMarquee title="О нас" subtitle="Клиника" />
      <div className="about-stacked interior-content interior-section">
        {[training17, training19, training20, training18].map(image => <div key={image}><img src={image} alt="" loading="lazy" /></div>)}
      </div>
      <div className="about-intro interior-content interior-section">
        <div>
          <h2>Богиня – это клиника управления<br className="about-heading-break" /> биологическим возрастом</h2>
          <AboutRows items={methods.map(([, icon, description], index) => [
            ['Комплексный подход', 'Оборудование клиники', 'Обучение специалистов'][index], description, icon,
          ])} />
        </div>
        <img src={training17} alt="Специалисты клиники на обучении" loading="lazy" />
      </div>
      <div className="about-centered interior-content interior-section">
        <h2>Богиня – это место, где в каждой видят богиню!</h2>
        <div className="info-rows">
          {values.map(([text, icon]) => <InfoRow key={text} title={text} icon={icon} indicator={chevron} />)}
        </div>
      </div>
      <div className="about-centered interior-content interior-section">
        <h2>Клиника «Богиня» — это</h2>
        <ul className="about-values">
          {values.map(([text, icon]) => <li key={text}><img src={icon} alt="" />{text}</li>)}
        </ul>
      </div>
      <div className="about-centered interior-content interior-section">
        <h2>Высокий уровень безопасности и качества</h2>
        <AboutRows items={safety} />
      </div>
      <div className="about-centered interior-content interior-section">
        <h2>Эффективные авторские методы коррекции</h2>
        <div className="about-methods">
          {methods.map(([photo, icon, text]) => <figure key={text}>
            <img src={photo} alt="" loading="lazy" />
            <figcaption><img src={icon} alt="" />{text}</figcaption>
          </figure>)}
        </div>
      </div>
    </section>
    <section className="interior-section" aria-label="Этапы развития">
      <SectionMarquee title="Этапы" subtitle="Развития" />
      <ol className="about-timeline interior-section">
        {timeline.map(([year, text, icon]) => <li key={text}>
          <div className="about-timeline-icon"><img src={icon} alt="" /></div>
          <div><h3>{year} г.</h3><p>{text}</p></div>
          <img className="about-timeline-photo" src={training17} alt="" loading="lazy" />
        </li>)}
      </ol>
    </section>
    <section className="about-director interior-content interior-section" aria-label="Обращение директора клиники">
      <div>
        <p className="about-director-badge"><img src={directorStar} alt="" />Обращение директора клиники</p>
        <h2>Мы улучшаем жизни пациентов — это и есть наша главная ценность</h2>
        <p>Мы используем цифровые технологии, качественные материалы и инструменты. Как хирург знаю: хороший инструмент — это быстрый, качественный и менее травматичный результат. Это аксиома.</p>
        <div className="info-rows">
          {docs.map(([title, format]) => <InfoRow key={title} title={title} summary={format} indicator={file} />)}
        </div>
        <a href="/legal" className="underline">Правовая информация</a>
      </div>
      <img className="about-director-photo" src={director} alt="Директор клиники" loading="lazy" />
    </section>
    <ClinicGallery />
  </>
}
import type { ReactNode } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
