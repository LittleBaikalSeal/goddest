import brush from './assets/brush.png'
import mask from './assets/mask.png'
import machine from './assets/machine.png'

export const promotions = [
  {
    id: 'brush', image: brush, title: 'Французский липоли',
    description: 'Деликатная коррекция субментальной зоны и брылей\nс выраженным лимфодренажным и лифтинг-эффектом.',
    price: '6 500 ₽', oldPrice: '9 500 ₽',
  },
  {
    id: 'machine', image: machine, title: 'Фотодинамическая терапия Ревиксан (1 сеанс)',
    description: 'Световая терапия для мгновенного сияния, снятия отёчности и ускоренного восстановления после инъекций и пластики.',
    price: '3 500 ₽', oldPrice: '5 000 ₽',
  },
  {
    id: 'mask', image: mask, title: 'Код молодости: Персиковый пилинг + Дермапен',
    description: 'Двухэтапное клеточное обновление, сужение пор и стимуляция неоколлагенеза без выпадения из светского графика.',
    price: '6 999 ₽', oldPrice: '7 800 ₽',
  },
]
