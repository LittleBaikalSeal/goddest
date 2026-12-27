import { createContext } from 'react'

export const topics = {
  site: 'Как устроен сайт',
  publishing: 'Сохранение, публикация и удаление',
  media: 'Фотографии и видео',
  services: 'Услуги',
  serviceCategories: 'Категории услуг',
  prices: 'Прайс',
  priceCategories: 'Категории прайса',
  specialists: 'Специалисты',
  equipment: 'Аппараты',
  works: 'Работы',
  reviews: 'Отзывы',
  promotions: 'Акции',
  articles: 'Статьи и новости',
  loyalty: 'Программа лояльности',
  products: 'Космецевтика',
  contacts: 'Контакты',
  access: 'Управление администраторами',
  history: 'История действий',
} as const

export type Topic = keyof typeof topics
export type Destination = Topic | 'index'
export const GuideContext = createContext<((topic?: Destination) => void) | null>(null)
export type Page = { id: Destination; query?: string; expanded?: number[]; scroll?: number }
