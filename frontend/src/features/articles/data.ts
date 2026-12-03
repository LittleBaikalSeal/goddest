import photo from './assets/article.png'

// The design supplies one publication, repeated in the carousel preview.
export const articles = Array.from({ length: 5 }, (_, index) => ({
  id: `article-${index + 1}`,
  image: photo,
  width: 960, height: 1280,
  video: undefined as string | undefined,
  title: 'Закрытый разбор протоколов осени: сочетание капельниц Глутатиона и биоревитализации Revi Silk',
  description: 'Делимся любимым дуэтом наших пациенток перед насыщенным декабрём: почему работа изнутри + клеточное увлажнение снаружи дают эффект отдохнувшего лица за 1 визит.',
}))
