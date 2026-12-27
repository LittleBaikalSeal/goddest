import { commonOpeningHours, useContacts } from '../../contacts'
import { useServices } from '../../services'
import logo from '../assets/logo.svg'
import wordmark from '../assets/wordmark.svg'
import studio from '../assets/studio.svg'
import './Footer.css'

const navigation = [
  { label: 'Услуги', href: '/services' },
  { label: 'Специалисты', href: '/specialists' },
  { label: 'Цены', href: '/prices' },
  { label: 'Акции', href: '/promotions' },
  { label: 'О центре', href: '/about' },
  { label: 'Отзывы', href: '/reviews' },
  { label: 'Контакты', href: '/contacts' },
]
const services = [
  ['Трихология', '/services/trichology'],
  ['Коррекция фигуры', '/services/body-contouring'],
  ['Массаж', '/services/massage-ulyanovsk'],
  ['Лазерная эпиляция', '/services/hair-removal'],
  ['Спа-программы', '/services/spa'],
]
const information = [['Система лояльности', '/loyalty'], ['Вакансии', '/jobs'], ['Статьи', '/articles']]

function UnavailableLink({ children }: { children: string }) {
  return <button type="button" disabled title="Раздел или ссылка пока не добавлены">{children}</button>
}

export function Footer({ variant = 'default' }: { variant?: 'default' | 'home' | 'services' }) {
  const visible = useServices()
  const hours = commonOpeningHours(useContacts())
  return (
    <footer data-variant={variant} className="site-footer relative isolate overflow-hidden" aria-label="Подвал сайта">
      <img src={wordmark} alt="" aria-hidden="true" className="footer-wordmark pointer-events-none absolute -z-10" />
      <div className="footer-main flex items-start justify-between">
        <div className="footer-brand flex shrink-0 flex-col items-start gap-8">
          <a href="/" aria-label="Богиня — на главную"><img src={logo} alt="Богиня" width="168" height="52" /></a>
          <p className="text-base leading-6 uppercase text-[#1f1f1f]/60">Клиника косметологии<br />в Ульяновске</p>
        </div>
        <div className="footer-columns grid">
          <nav aria-labelledby="footer-navigation-heading">
            <h2 id="footer-navigation-heading">Навигация</h2>
            <ul>
              {navigation.map(({ label, href }) => <li key={label}>
                <a href={href}>{label}</a>
              </li>)}
            </ul>
          </nav>
          <nav aria-labelledby="footer-services-heading">
            <h2 id="footer-services-heading">Услуги</h2>
            <ul>
              {services.filter(([, href]) => visible.some(service => href === '/services/' + service.slug))
                .map(([label, href]) => <li key={label}><a href={href}>{label}</a></li>)}
            </ul>
          </nav>
          <div>
            <h2>Доп. информация</h2>
            <ul>{information.map(([label, href]) => <li key={label}><a href={href}>{label}</a></li>)}</ul>
          </div>
          <div>
            <h2>Контакты</h2>
            <ul>
              {hours && <li className="footer-hours">Время работы: {hours.join('\n')}</li>}
              <li><a href="mailto:bogynya73@gmail.com">bogynya73@gmail.com</a></li>
              <li><UnavailableLink>Telegram</UnavailableLink></li>
              <li><UnavailableLink>Вконтакт</UnavailableLink></li>
              <li><UnavailableLink>Ватсап</UnavailableLink></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="footer-bottom grid items-center gap-6">
        <p>Лицензия №Л041-01188-73/00755541 от 01.11.2023г.</p>
        <p className="footer-credit flex items-center justify-center gap-3">
          <span>Создано<span className="footer-credit-preposition"> в</span></span>
          <a className="footer-studio flex items-center gap-1" href="https://ignatovich.studio/"
            target="_blank" rel="noopener noreferrer">
            <img src={studio} width="18" height="18" alt="" />
            ignatovich.studio
          </a>
        </p>
        <div className="footer-legal"><a href="/legal">Правовая информация</a></div>
      </div>
    </footer>
  )
}
