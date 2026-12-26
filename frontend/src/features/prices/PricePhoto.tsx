import { createContext, useContext, useState, type ReactNode } from 'react'

type Category = { id: string; parentId: string | null; image?: string | null }
type Props = {
  image?: string | null
  placements: { categoryId: string }[]
  categories: Category[]
  categoryId?: string
  showSource?: boolean
}
type Photo = { url: string; label: string }

function candidates({ image, placements, categories, categoryId }: Props) {
  const sources = new Map<string, Photo>()
  function add(url: string | null | undefined, label: string) {
    if (url && !sources.has(url)) sources.set(url, { url, label })
  }
  add(image, 'Собственная фотография')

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
  const sources = candidates(props)
  const photo = sources.find(source => !failed.has(source.url))
  if (!photo) {
    return props.showSource ? <span>{sources.length ? 'Фото недоступно' : 'Без фотографии'}</span> : null
  }
  return <>
    <img alt="" width="89" height="89" src={photo.url} loading="lazy"
      data-photo-source={photo.label} onError={() => skip(photo.url)} />
    {props.showSource && <span>{photo.label}</span>}
  </>
}
