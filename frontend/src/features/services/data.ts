import skin from '../../shared/assets/skin-diagnostics.webp'
import spa from './assets/spa.webp'
import aesthetic from './assets/aesthetic.webp'
import epilation from './assets/epilation.webp'
import massage from './assets/massage.webp'

export const categories = [
  'Консультации', 'Контурная пластика', 'Биоревитализанты',
  'Плазмотерапия', 'Коллагенотерапия', 'Нити', 'Эпигенетика',
]

const spaDescription = 'Ваш личный оазис красоты и гармонии'
const hairRemoval = { title: 'Удаление волос', description: spaDescription, image: epilation }

// The consultation frame has six faces, including two instances of hair removal.
export const consultations = [
  { title: 'ИИ-ДИАГНОСТИКА КОЖИ ЛИЦА, ВОЛОС И НОВООБРАЗОВАНИЙ', description: 'Когда взгляда врача уже недостаточно', image: skin },
  hairRemoval,
  { title: 'Массаж в Ульяновске', description: 'Массаж как способ заботы о себе - один из самых древних и в то же время эффективных способов улучшить свое состояние и решить многие проблемы со здоровьем.', image: massage },
  hairRemoval,
  { title: 'Эстетическая косметология', description: spaDescription, image: aesthetic },
  { title: 'СПА-ПРОГРАММЫ в клинике «Богиня»', description: spaDescription, image: spa },
]
