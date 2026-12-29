export type Placement =
  | { kind: 'service' | 'serviceHero'; slug?: string; paired?: boolean }
  | { kind: 'promo' | 'promoHero'; slug?: string; fallback?: boolean }
  | { kind: 'article'; fallback: boolean; videoFallback: boolean }
  | { kind: 'review'; index: number; count: number; video: boolean }
  | { kind: 'price' | 'procedure' | 'cover' | 'still' | 'pageVideo' | 'room' | 'referral' | 'bonus' }

// Desktop design dimensions before the carousel applies perspective.
export const frames = {
  service: ['Главная', 532, 683, 96],
  price: ['Прайс', 90, 90, 45],
  procedure: ['Страница услуги', 992, 751, 88],
  serviceHero: ['Слайд каталога', 1920, 775, 0],
  catalogue: ['Каталог услуг', 1920, 775, 0],
  promo: ['Центральная карточка', 658, 538, 64],
  side: ['Боковая карточка', 526, 450, 64],
  promoHero: ['Страница акции', 1840, 860, 96],
  article: ['Каталог статей', 914, 444, 96],
  home: ['Главная', 764, 558, 96],
  cover: ['Страница статьи', 1840, 800, 96],
  pinned: ['Закреплённая статья', 1840, 800, 96],
  pageVideo: ['Обложка видео', 908 * 2 / 3, 908, 96],
  still: ['Обложка видео', 316, 316, 158],
  room: ['Галерея', 1144, 583.259, 96],
  roomSide: ['Соседнее фото', 509.84, 509.84, 96],
  referral: ['Приглашение друзей', 1840, 775, 96],
  bonus: ['Услуга за баллы', 992, 751, 88],
  review: ['Карточка отзыва', 193, 193, 12],
  full: ['Открытый отзыв', 193, 193, 12],
} as const
export type View = keyof typeof frames

export function viewsFor(p: Placement): View[] {
  switch (p.kind) {
    case 'service':
      return ['service', 'catalogue']
    case 'article': {
      const views: View[] = ['article', 'home']
      if (p.fallback) views.push('cover', 'pinned')
      if (p.videoFallback) views.push('still')
      return views
    }
    case 'cover': return ['cover', 'pinned']
    case 'room': return ['room', 'roomSide']
    case 'promo': return p.fallback ? ['promo', 'side', 'promoHero'] : ['promo', 'side']
    case 'review': return p.index + Number(p.video) < 3 ? ['review', 'full'] : ['full']
    default: return [p.kind]
  }
}

// Read the unsaved fields once when the editor opens. The underlying form is inert.
export function previewCopy(form: HTMLFormElement | null) {
  const value = (name: string) => form?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)?.value.trim()
  return {
    title: value('title'), cardTitle: value('cardTitle'), description: value('description'),
    catalogueTitle: value('catalogueTitle'), cataloguePriceItemId: value('cataloguePriceItemId'),
    summary: value('summary'), headline: value('headline'), text: value('text'),
    amount: value('amount'), expires: value('expires'),
  }
}

// Mobile sizes in the 390px viewport. Proportional desktop layouts keep their units.
const phoneFrames: Partial<Record<View, [width: number, height: number, radius: number]>> = {
  procedure: [390, 375, 0],
  serviceHero: [100 / .095, 800, 0],
  promo: [358, 365, 32],
  promoHero: [358, 530, 32],
  article: [852, 444, 96],
  pinned: [358, 430, 32],
  cover: [358, 720, 32],
  pageVideo: [342, 513, 32],
  still: [140, 140, 70],
  room: [238, 238 / 1.96, 24],
  roomSide: [119, 119, 24],
  bonus: [342, 342 / 1.32, 32],
  review: [153, 72, 12],
  full: [220, 220, 12],
}

export function previewFrame(view: View, desktop: boolean, placement: Placement, ratio: number) {
  const [, w, h, r] = frames[view]
  const [width, height, radius] = (!desktop && phoneFrames[view]) || [w, h, r]
  const natural = view === 'full' && placement.kind === 'review' && (!desktop || placement.count === 1)
  return { width, height: natural ? width / ratio : height, radius }
}
