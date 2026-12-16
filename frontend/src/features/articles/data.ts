import articleCenter from './assets/article-center.png'
import articleSide from './assets/article.png'
import cover from '../../shared/assets/acne-treatment.webp'
import portrait from '../../shared/assets/clinic.webp'

const title = 'Закрытый разбор протоколов осени: сочетание капельниц Глутатиона и биоревитализации Revi Silk'
const description = 'Делимся любимым дуэтом наших пациенток перед насыщенным декабрём: почему работа изнутри + клеточное увлажнение снаружи дают эффект отдохнувшего лица за 1 визит.'

type Block =
  | { kind: 'text'; text: string }
  | { kind: 'note'; heading: string; text: string }
  | { kind: 'table'; columns: string[]; rows: string[][] }

type Section = { title: string; blocks: Block[] }
export type Article = {
  id: string
  title: string
  description: string
  published: string
  pinned?: boolean
  image: string
  cover: string
  video?: string
  author: { name: string; specialty: string; portrait: string }
  sections: Section[]
}

const author = {
  name: 'Якубовская Марьям Маратовна',
  specialty: 'Врач-косметолог, дерматолог, терапевт',
  portrait,
}

const comparison: Section = {
  title: 'Механическая, ультразвуковая и комбинированная чистка лица: сравнение',
  blocks: [
    { kind: 'text', text: 'Главное отличие комбинированной чистки от ультразвуковой — возможность дополнительно удалить загрязнения вручную. Специалист может сочетать разные техники на отдельных участках лица.' },
    { kind: 'text', text: 'Какая чистка лица самая эффективная? Та, которая соответствует состоянию кожи и конкретной задаче. На консультации можно обсудить чувствительность кожи, предыдущие процедуры и домашний уход.' },
  ],
}

const methods: Section = {
  title: 'Чем различаются методики',
  blocks: [{
    kind: 'table',
    columns: ['Критерий', 'Механическая', 'Ультразвуковая', 'Комбинированная'],
    rows: [
      ['Метод', 'Ручной', 'Аппаратный', 'Сочетание техник'],
      ['Инструмент', 'Петля', 'УЗ-лопатка', 'Оба инструмента'],
      ['Зона', 'Отдельные участки', 'Поверхность кожи', 'По зонам'],
    ],
  }],
}

const questions: Section = {
  title: 'Что обсудить с врачом',
  blocks: [
    { kind: 'note', heading: 'Перед консультацией', text: 'Запишите вопросы и названия средств, которыми пользуетесь. Вспомните, как менялось состояние кожи и что вы уже пробовали.' },
    { kind: 'text', text: 'На встрече уточните цель каждого этапа, продолжительность визита и особенности ухода после него.' },
  ],
}

// Демонстрационные публикации до подключения редакционного источника.
export const articles: Article[] = [
  {
    id: 'article-1', image: articleCenter, cover, author, title, description, pinned: true, published: '2026-11-18',
    sections: [
      { title: 'Как устроен разбор протокола', blocks: [{ kind: 'text', text: 'На осенней встрече обсуждаем сочетание процедур. Разберём, какие вопросы задать врачу, как согласовать календарь посещений и что учитывать при планировании следующего визита.' }] },
      questions,
    ],
  },
  {
    id: 'acne', image: articleCenter, cover, author, published: '2026-10-19',
    title: 'Акне: виды, причины появления, симптомы и лечение',
    description: 'Какие вопросы о высыпаниях и уходе за кожей стоит задать дерматологу.',
    sections: [
      { title: 'С чего начать разговор об акне', blocks: [{ kind: 'text', text: 'Когда появились высыпания? Меняются ли они со временем? Эти наблюдения помогут описать ситуацию врачу. На приёме можно обсудить возможные причины, виды высыпаний и варианты лечения.' }] },
      comparison, methods, questions,
    ],
  },
  {
    id: 'cleansing', image: articleSide, cover, author, published: '2026-11-12',
    title: 'Чистка лица: как выбрать методику',
    description: 'Сравниваем три подхода и разбираем, как проходит консультация.',
    sections: [comparison, methods, questions],
  },
  {
    id: 'visit', image: articleSide, cover, author, published: '2026-10-02',
    title: 'Первая встреча с косметологом',
    description: 'Как подготовиться к визиту и сформулировать свои пожелания.',
    sections: [questions, { title: 'После встречи', blocks: [{ kind: 'text', text: 'Сохраните рекомендации специалиста и уточните, как связаться с клиникой, если возникнут дополнительные вопросы.' }] }],
  },
  {
    id: 'home-care', image: articleSide, cover, author, published: '2026-09-10',
    title: 'Домашний уход: ревизия косметички',
    description: 'Собираем список привычных средств для обсуждения со специалистом.',
    sections: [{ title: 'Список средств', blocks: [{ kind: 'text', text: 'Сфотографируйте этикетки ваших средств. Рядом с каждым снимком отметьте, когда и как часто вы пользуетесь продуктом.' }] }, questions],
  },
]
