import type { Specialist } from '../specialists/api'
import { HelpHeading } from '../help/HelpHeading'
import { useCallback, useEffect, useState } from 'react'
import { categoryRows, formatPrice, matchesPrice } from '../../prices'
import { list, states } from '../content'
import type { Props } from '../useEditorBack'
import { getPrices, paths, type Category, type Item, type Prices, type ServiceLink } from './model'
import { PriceEditor, type Editing } from './PriceEditor'

export default function PricesAdmin({ goHome, registerBack }: Props) {
  const [data, setData] = useState<{ prices: Prices; services: ServiceLink[]; people: Specialist[] }>()
  const [error, setError] = useState('')
  const [version, reload] = useState(0)
  const [editing, edit] = useState<Editing>()
  const [categories, setCategories] = useState(false)
  const [category, select] = useState('')
  const [query, search] = useState('')
  const [limit, setLimit] = useState(20)
  const back = useCallback(() => {
    if (categories) setCategories(false)
    else goHome()
  }, [categories, goHome])
  const refresh = useCallback(() => {
    edit(undefined)
    setData(undefined)
    setError('')
    reload(n => n + 1)
  }, [])

  useEffect(() => {
    if (!editing) return registerBack(back)
  }, [registerBack, back, editing])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([getPrices(signal), list<ServiceLink>('services', signal), list<Specialist>('specialists', signal)])
      .then(([prices, services, people]) => {
        if (!signal.aborted) setData({ prices, services, people })
      }).catch(e => {
        if (!signal.aborted) setError(e instanceof Error ? e.message : 'Не удалось загрузить прайс.')
      })
    return () => controller.abort()
  }, [version])

  if (editing && data) return <PriceEditor {...data} editing={editing} registerBack={registerBack} goHome={refresh} />

  const names = paths(data?.prices.categories ?? [])
  const active = names.has(category) ? category : ''
  const rows = data && !categories ? categoryRows(data.prices, active).filter(item => matchesPrice(item, query)) : []
  return <section className="admin-panel admin-card">
    <button className="work-button" onClick={back}>← Назад</button>
    <HelpHeading topic={categories ? 'priceCategories' : 'prices'}><h1>{categories ? 'Категории прайса' : 'Прайс'}</h1></HelpHeading>
    {error ? <p role="alert">{error} <button className="work-button" onClick={refresh}>Повторить</button></p>
      : !data ? <p role="status">Загружаем…</p>
      : categories ? <>
        <button className="work-button admin-action" onClick={() => edit({ tab: 'price-categories' })}>Добавить категорию</button>
        <div className="grid gap-2">
          {data.prices.categories.map((row: Category) => <button key={row.id} className="admin-item text-left"
            onClick={() => edit({ tab: 'price-categories', row })}>
            {names.get(row.id)}
            <small className="admin-muted block">{states[row.status]} · Порядок {row.position}</small>
          </button>)}
          {!names.size && <p>Категорий пока нет.</p>}
        </div>
      </> : <>
        <button className="work-button admin-action" onClick={() => edit({ tab: 'price-items' })}>Добавить позицию</button>
        <button className="work-button w-full" onClick={() => setCategories(true)}>Категории</button>
        <div className="grid grid-cols-1 gap-2">
          <input type="search" className="work-input" aria-label="Поиск по прайсу" placeholder="Название, код или цена"
            value={query} onChange={event => { search(event.target.value); setLimit(20) }} />
          <select className="work-input w-full" aria-label="Категория прайса"
            value={active} onChange={event => { select(event.target.value); setLimit(20) }}>
            <option value="">Все категории</option>
            {Array.from(names, ([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
          <p role="status" className="admin-muted text-sm">{rows.length ? 'Позиций · ' + rows.length : 'Нет позиций'}</p>
          {rows.slice(0, limit).map((row: Item) => <button key={row.id} className="admin-item text-left"
            onClick={() => edit({ tab: 'price-items', row })}>
            <span className="block font-medium">{row.title}</span>
            <span>{formatPrice(row) || 'Без цены'}</span>
            <small className="admin-muted block">{[row.medicalCode, states[row.status]].filter(Boolean).join(' · ')}</small>
            <small className="admin-muted block">{row.placements.map(p => names.get(p.categoryId)).join(' · ') || 'Нет категории'}</small>
          </button>)}
          {rows.length > limit && <button className="work-button" onClick={() => setLimit(limit + 20)}>Показать ещё</button>}
        </div>
      </>}
  </section>
}
