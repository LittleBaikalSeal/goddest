import brush from './assets/brush.webp'
import mask from './assets/mask.webp'
import machine from './assets/machine.webp'
import gift from './assets/loyalty.webp'

const expires = '2026-11-30'

export const promotions = [
  {
    id: 'brush', expires, combined: true, image: brush, title: 'Французский липоли',
    description: 'Деликатная коррекция субментальной зоны и брылей\nс выраженным лимфодренажным и лифтинг-эффектом.',
    price: '6 500 ₽', oldPrice: '9 500 ₽',
  },
  {
    id: 'machine', expires, image: machine, title: 'Фотодинамическая терапия Ревиксан (1 сеанс)',
    description: 'Световая терапия для мгновенного сияния, снятия отёчности и ускоренного восстановления после инъекций и пластики.',
    price: '3 500 ₽', oldPrice: '5 000 ₽',
  },
  {
    id: 'mask', expires, image: mask, title: 'Код молодости: Персиковый пилинг + Дермапен', cardTitle: 'Код молодости',
    description: 'Двухэтапное клеточное обновление, сужение пор и стимуляция неоколлагенеза без выпадения из светского графика.',
    price: '6 999 ₽', oldPrice: '7 800 ₽',
  },
]

export const featured = {
  expires, combined: true,
  title: 'Закрытый разбор протоколов осени: сочетание капельниц Глутатиона и биоревитализации Revi Silk',
  description: 'Делимся любимым дуэтом наших пациенток перед насыщенным декабрём: почему работа изнутри + клеточное увлажнение снаружи дают эффект отдохнувшего лица за 1 визит.',
  price: '6 500 ₽', oldPrice: '9 500 ₽', image: machine,
}
export const loyaltyOffer = {
  expires,
  title: 'Система лояльности сети клиник Богиня',
  description: 'Приведите подругу, которая не была в клиниках Богиня и получите 2000 баллов на свой личный счёт, а подруга получит 1000 баллов',
  image: gift,
}
export type Offer = { expires: string; combined?: boolean; title: string; description: string; image: string; price?: string; oldPrice?: string }

export function getOffer(id: string) {
  return id === 'protocol' ? featured : promotions.find(offer => offer.id === id)
}
