import type { Specialist } from '../specialists/api'
import { HelpHeading } from '../help/HelpHeading'
import { useEffect, useState } from 'react'
import { PricePhoto } from '../../prices'
import { Actions, Photo } from '../ContentControls'
import { UploadProgress } from '../MediaControls'
import { list, states, write } from '../content'
import { useEditorBack, type Props } from '../useEditorBack'
import { useMediaUpload } from '../useMediaUpload'
import { CategoryPicker } from './CategoryPicker'
import { ItemPreview, PriceOptions } from './PriceOptions'
import { nextPosition, optionDraft, paths, readOptions, type Item, type Category, type Prices, type ServiceLink } from './model'

export type Editing = { tab: 'price-items'; row?: Item } | { tab: 'price-categories'; row?: Category }

function publishedBranches(item?: Item) {
  return item?.status === 'published' ? item.placements.map(p => p.categoryId).sort().join(',') : ''
}

function usePhotoCategories(categories: Category[], initial?: Item, saved?: Item) {
  // Publishing or moving the first offer in a branch makes its image URL public.
  const branches = publishedBranches(saved)
  const refresh = branches !== publishedBranches(initial) && categories.some(c => c.imageId)
  const [snapshot, setSnapshot] = useState<{ branches: string; rows?: Category[]; error?: string }>()
  useEffect(() => {
    if (!refresh) return
    const controller = new AbortController()
    const { signal } = controller
    list<Category>('price-categories', signal).then(rows => {
      if (!signal.aborted) setSnapshot({ branches, rows })
    }).catch(() => {
      if (!signal.aborted) setSnapshot({ branches, error: 'Не удалось обновить фото категорий. Откройте позицию заново.' })
    })
    return () => controller.abort()
  }, [branches, refresh])

  const current = refresh && snapshot?.branches === branches ? snapshot : undefined
  const visible = new Set<string>()
  const rows = (current?.rows ?? categories).filter(row => {
    if (row.status !== 'published' || (row.parentId && !visible.has(row.parentId))) return false
    visible.add(row.id)
    return true
  })
  return { rows, error: current?.error }
}

export function PriceEditor({ prices, services, people, editing, registerBack, goHome }: Props & {
  prices: Prices; services: ServiceLink[]; people: Specialist[]; editing: Editing
}) {
  const { tab } = editing
  const category = tab === 'price-categories'
  const item = !category ? editing.row : undefined
  const [saved, setSaved] = useState(editing.row)
  const [title, setTitle] = useState(saved?.title ?? '')
  const [medicalCode, setCode] = useState(item?.medicalCode ?? '')
  const [isNew, setNew] = useState(item?.isNew ?? false)
  const [kind, setKind] = useState(item?.priceKind ?? 'fixed')
  const [drafts, setDrafts] = useState(() => item?.options.length ? item.options.map(option => optionDraft(option)) : [optionDraft()])
  const [specialistIds, setSpecialists] = useState(item?.specialistIds ?? [])
  const [placements, setPlacements] = useState(item?.placements ?? [])
  const [imageId, setImage] = useState(saved?.imageId ?? null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const media = useMediaUpload()
  const back = useEditorBack({ registerBack, goHome }, dirty, busy)
  const names = paths(prices.categories, category ? saved?.id : undefined)
  const savedItem = saved && 'serviceIds' in saved ? saved : undefined
  const links = savedItem ? services.filter(row => savedItem.serviceIds.includes(row.id)) : []
  const photoCategories = usePhotoCategories(prices.categories, item, savedItem)

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить.')
    } finally {
      setBusy(false)
    }
  }

  async function save(form: FormData) {
    const common = { title, imageId, position: Number(form.get('position')) }
    const fields = category ? { ...common, parentId: form.get('parentId') || null } : {
      ...common, medicalCode, isNew, specialistIds, priceKind: kind,
      options: readOptions(kind, drafts),
      description: form.get('description'),
      durationMin: form.get('durationMin') ? Number(form.get('durationMin')) : null,
      placements: placements.map(({ categoryId }) => ({
        categoryId, position: Number(form.get('order-' + categoryId)),
      })),
    }
    const result = await write(tab, saved, fields)
    setSaved(result)
    if ('placements' in result) setPlacements(result.placements)
    setDirty(false)
  }

  function place(next: Item['placements']) {
    setPlacements(next)
    setDirty(true)
  }

  return <section className="admin-panel admin-card">
    <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
    <div>
      <HelpHeading topic={category ? 'priceCategories' : 'prices'}><h1>{saved?.title ?? (category ? 'Добавить категорию' : 'Добавить позицию')}</h1></HelpHeading>
      {saved && <small className="admin-muted">{states[saved.status]}</small>}
    </div>
    <form onChange={() => setDirty(true)} onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      void run(() => save(form))
    }}>
      <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-3">
        <label className="work-field">Название
          <input name="title" value={title} required maxLength={category ? 500 : 2000} onChange={event => setTitle(event.target.value)} />
        </label>
        <label className="work-field">{category ? 'Порядок показа категории' : 'Порядок в общем списке'}
          <input type="number" name="position" min={0} max={99999} required
            defaultValue={saved?.position ?? nextPosition(category ? prices.categories : prices.items)} />
        </label>
        <Photo placement={{ kind: 'price' }} label={category ? 'Фото категории' : 'Фото позиции'} id={imageId}
          change={file => void run(async () => {
            setImage(file ? (await media.upload(file, 'price')).assetId : null)
            setDirty(true)
          })}
          preview={category ? undefined : src => <section aria-label="Миниатюра на сайте" className="admin-item grid gap-2">
            <h2>Миниатюра в общем прайсе</h2>
            <div aria-live="polite" className="flex items-center gap-3 text-sm [&>img]:size-[90px] [&>img]:shrink-0 [&>img]:rounded-full [&>img]:object-cover">
              <PricePhoto image={src}
                placements={placements} categories={photoCategories.rows} showSource />
            </div>
            <small className="admin-muted">
              Здесь показан вариант без фильтра. Если своего фото нет, сайт ищет снимок в категории и выше, до основного раздела.
              В разных разделах фото может отличаться. Если снимков нет, позиция показывается без фото.
            </small>
          </section>} />
        {category && <small className="admin-muted">
          Общее фото для позиций без своего снимка. В подразделах сначала используется их собственное фото.
          Если убрать это фото, сайт проверит разделы выше.
        </small>}
        {photoCategories.error && <p role="alert">{photoCategories.error}</p>}
        {category ? <label className="work-field">Основная категория
          <select name="parentId" defaultValue={saved && 'parentId' in saved ? saved.parentId ?? '' : ''}>
            <option value="">Самостоятельная категория</option>
            {Array.from(names, ([id, title]) => <option value={id} key={id}>{title}</option>)}
          </select>
        </label> : <>
          <label className="work-field">Описание
            <textarea name="description" rows={3} maxLength={10000} defaultValue={item?.description} />
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="work-field">Медицинский код
              <input name="medicalCode" maxLength={64} value={medicalCode} onChange={event => setCode(event.target.value)} />
            </label>
            <label className="work-field">Длительность, мин
              <input type="number" name="durationMin" min={1} max={2147483647} defaultValue={item?.durationMin ?? ''} />
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-2">
            <input name="isNew" type="checkbox" checked={isNew} onChange={event => setNew(event.target.checked)} />
            Новинка
          </label>
          <PriceOptions kind={kind} drafts={drafts} setKind={setKind} change={rows => {
            setDrafts(rows)
            setDirty(true)
          }} />
          <details className="admin-fold">
            <summary>Специалисты позиции <small>{specialistIds.length}</small></summary>
            <div>
              <small className="admin-muted">Кто проводит именно эту процедуру или консультацию. Список на странице услуги задаётся отдельно.</small>
              {people.map(person => <label key={person.id} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={specialistIds.includes(person.id)}
                  onChange={event => setSpecialists(event.target.checked
                    ? [...specialistIds, person.id] : specialistIds.filter(id => id !== person.id))} />
                {person.surname} {person.given}
              </label>)}
            </div>
          </details>
          <h2>Категории прайса</h2>
          <small className="admin-muted">Для публикации нужна хотя бы одна категория. На сайте видны только открытые разделы.</small>
          {placements.map(({ categoryId, position }) => <div key={categoryId} className="admin-item grid gap-2">
            <span>{names.get(categoryId)}</span>
            <label className="work-field">Порядок в категории
              <input name={'order-' + categoryId} type="number" required min={0} max={99999} defaultValue={position} />
            </label>
            <button type="button" className="work-button" onClick={() => place(placements.filter(p => p.categoryId !== categoryId))}>
              Убрать из категории
            </button>
          </div>)}
          <CategoryPicker names={names} selected={placements.map(p => p.categoryId)} add={categoryId => {
            const rows = prices.items.flatMap(row => row.placements.filter(p => p.categoryId === categoryId))
            place([...placements, { categoryId, position: nextPosition(rows) }])
          }} />
          <ItemPreview title={title} medicalCode={medicalCode} isNew={isNew} kind={kind} drafts={drafts} />
          {saved && <div>
            <h2>Связанные услуги · {links.length}</h2>
            <small className="admin-muted">Здесь указаны и скрытые услуги. Список обновится после сохранения.</small>
            <ul>{links.map(service => <li key={service.id}>{service.title}</li>)}</ul>
          </div>}
        </>}
        <Actions saved={saved} dirty={dirty}
          publish={() => void run(async () => {
            if (saved) setSaved(await write(tab, saved, { status: saved.status === 'published' ? 'hidden' : 'published' }, true))
          })}
          remove={() => void run(async () => {
            await write(tab, saved)
            goHome()
          })} />
      </fieldset>
    </form>
    {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
    {error && <p role="alert">{error}</p>}
    <p role="status">{busy ? 'Подождите…' : saved && !dirty ? states[saved.status] : ''}</p>
  </section>
}
