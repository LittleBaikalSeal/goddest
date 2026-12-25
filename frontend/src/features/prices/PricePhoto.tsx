import { createContext, useContext, useState, type ReactNode } from 'react'
import placeholder from './assets/consultation-thumb.webp'

type Category = { id: string; parentId: string | null; image?: string | null }
type Props = {
  image?: string | null
  serviceImage?: string | null
  placements: { categoryId: string }[]
  categories: Category[]
  categoryId?: string
  showSource?: boolean
}
type Photo = { url: string; label: string }

function candidates({ image, serviceImage, placements, categories, categoryId }: Props) {
  const sources = new Map<string, Photo>()
  function add(url: string | null | undefined, label: string) {
    if (url && !sources.has(url)) sources.set(url, { url, label })
  }
  add(image, 'Собственная фотография')
  add(serviceImage, 'Фотография услуги')

  // Preorder from the API breaks ties between placements. In a filtered view
  // an unrelated branch must never supply a photo, even after a load error.
  const placed = new Set(placements.map(p => p.categoryId))
  const tree = new Map(categories.map(c => [c.id, c]))
  for (const category of categories) {
    if (!placed.has(category.id)) continue
    const path = new Set<Category>()
    let current: Category | undefined = category
    while (current && !path.has(current)) {
      path.add(current)
      current = current.parentId ? tree.get(current.parentId) : undefined
    }
    if (categoryId && !Array.from(path).some(c => c.id === categoryId)) continue
    for (const c of path) add(c.image, 'Фотография категории')
  }
  add(placeholder, 'Стандартное изображение')
  return Array.from(sources.values())
}

function useFailedImages() {
  const [failed, setFailed] = useState<Set<string>>(() => new Set())
  return { failed, skip: (url: string) => setFailed(prev => prev.has(url) ? prev : new Set(prev).add(url)) }
}

const PhotoErrors = createContext<ReturnType<typeof useFailedImages> | null>(null)

// Keep failures only for the lifetime of this list, including pagination and search.
export function PricePhotos({ children }: { children: ReactNode }) {
  const errors = useFailedImages()
  return <PhotoErrors value={errors}>{children}</PhotoErrors>
}

export function PricePhoto(props: Props) {
  const local = useFailedImages()
  const { failed, skip } = useContext(PhotoErrors) ?? local
  const photo = candidates(props).find(source => !failed.has(source.url))
  return <>
    <img alt="" width="89" height="89" src={photo?.url} loading="lazy"
      data-photo-source={photo?.label} onError={photo ? () => skip(photo.url) : undefined} />
    {props.showSource && <span>{photo?.label ?? 'Фото недоступно'}</span>}
  </>
}
