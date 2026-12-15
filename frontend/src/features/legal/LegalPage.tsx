import './LegalPage.css'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { CatalogueIntro, PageHeading } from '../../shared/ui/PageHeading'
import { InfoRow } from '../../shared/ui/InfoRows'
import arrow from './assets/SquareArrowOutUpRight.svg'
import info from './assets/Info.svg'
import user from './assets/CircleUserRound.svg'
import coin from './assets/Coin.svg'
import shield from './assets/Shield.svg'
import mail from './assets/Mail.svg'
import messages from './assets/MessagesSquare.svg'
import scroll from './assets/ScrollText.svg'
import hand from './assets/HandCoins.svg'
import phone from './assets/Phone.svg'
import file from './assets/FileText.svg'
import box from './assets/Package.svg'
import gavel from './assets/Gavel.svg'

const documents = [
  ['Политика обработки персональных данных', info],
  ['Согласие на обработку персональных данных', user],
  ['Согласие на обработку файлов cookies', coin],
  ['Положение о защите персональных данных', shield],
  ['Согласие на получение рассылок', mail],
  ['Информация об организации', messages],
  ['Типовой договор на оказание услуг', scroll],
  ['Программа бесплатных государственных гарантий', hand],
  ['Телефоны справочных служб', phone],
  ['Информация о лицензии', file, 'Лицензия №Л041-01188-73/00755541 от 01.11.2023'],
  ['Информация о видах медицинской деятельности', box],
  ['Федеральные законы и нормативные акты', gavel],
]

export function LegalPage() {
  const desktop = useDesktop()
  return (
    <>
      {desktop ? <CatalogueIntro title="Документация" /> : <PageHeading title="Правовая" subtitle="информация" />}
      <section className="info-rows interior-content" aria-label="Правовые документы">
        {documents.map(([title, icon, summary]) => <InfoRow key={title} title={title} icon={icon} indicator={arrow}
          summary={summary ?? 'Документ пока недоступен'} />)}
      </section>
    </>
  )
}
