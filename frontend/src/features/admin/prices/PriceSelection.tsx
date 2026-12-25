import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { formatPrice, matchesPrice, type PriceItem } from '../../prices'
import { priceText } from '../../services'
import { adminRequest } from '../api'
import { Arrows } from '../ContentControls'
import { states } from '../content'
import { CategoryPicker } from './CategoryPicker'
import { paths, type Item, type Prices, type Selection } from './model'

type Result = { items: PriceItem[]; amount: number | null; priceFrom: boolean }

function SelectionPreview({ body }: { body: string }) {
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    adminRequest('/v1/prices/preview', {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body,
    }).then(response => response.json()).then(data => {
      if (!signal.aborted) setResult(data)
    }).catch(e => {
      if (!signal.aborted) setError(e instanceof Error ? e.message : 'Не удалось рассчитать стоимость.')
    })
    return () => controller.abort()
  }, [body])
  if (error) return <p role="alert">{error}</p>
  if (!result) return <p role="status">Рассчитываем стоимость…</p>
  return <div className="grid gap-2 wrap-anywhere">
    <strong>На странице услуги · {priceText(result) ?? 'Цена скрыта'}</strong>
    <details>
      <summary>Позиции без повторов · {result.items.length}</summary>
      <ol className="grid gap-2 pt-2 text-sm">
        {result.items.map(item => <li key={item.id}>{item.title} · {formatPrice(item) || 'Без цены'}</li>)}
      </ol>
    </details>
  </div>
}

function OrderedLinks({ names, ids, change, renderControl }: {
  names: Map<string, string>; ids: string[]; change: (ids: string[]) => void
  renderControl?: (id: string, title: string) => ReactNode
}) {
  return ids.map((id, index) => {
    const title = names.get(id) ?? 'Недоступная запись'
    return <div key={id} className="grid min-w-0 gap-1">
      <span className="wrap-anywhere">{index + 1}. {title}</span>
      {renderControl?.(id, title)}
      <div className="flex flex-wrap justify-between gap-2">
        <Arrows label={title} count={ids.length} index={index}
          move={target => change(ids.with(index, ids[target]).with(target, id))} />
        <button type="button" className="work-button" aria-label={'Убрать ' + title}
          onClick={() => change(ids.filter(value => value !== id))}>Убрать</button>
      </div>
    </div>
  })
}

function itemTitle(item: Item) {
  return [item.title, item.medicalCode, formatPrice(item), states[item.status]].filter(Boolean).join(' · ')
}

function ItemPicker({ items, selected, add }: {
  items: Item[]; selected: string[]; add: (id: string) => void
}) {
  const [query, search] = useState('')
  const [limit, setLimit] = useState(10)
  const matches = query.trim() ? items.filter(row => !selected.includes(row.id) && matchesPrice(row, query)) : []
  return <>
    <input type="search" className="work-input w-full" aria-label="Найти позицию прайса" placeholder="Название, код или цена"
      value={query} onChange={event => {
        event.stopPropagation()
        search(event.target.value)
        setLimit(10)
      }} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }} />
    {query.trim() && !matches.length && <small>Новых совпадений нет.</small>}
    {matches.slice(0, limit).map(item =>
      <button key={item.id} type="button" className="work-button text-left"
        onClick={() => add(item.id)}>Добавить {itemTitle(item)}</button>)}
    {matches.length > limit && <button className="work-button" type="button" onClick={() => setLimit(limit + 10)}>Показать ещё</button>}
  </>
}

export function PriceSelection({ prices, value, change }: {
  prices: Prices; value: Selection; change: (next: Selection) => void
}) {
  const { priceCategoryIds, priceItemIds, showPrice, hiddenMenuCategoryIds } = value
  const preview = JSON.stringify({ priceCategoryIds, priceItemIds, showPrice })
  const categories = useMemo(() => paths(prices.categories), [prices.categories])
  const items = useMemo(() => new Map(prices.items.map(item => [item.id, itemTitle(item)])), [prices.items])
  const setCategories = (ids: string[]) => change({
    ...value, priceCategoryIds: ids, hiddenMenuCategoryIds: hiddenMenuCategoryIds.filter(id => ids.includes(id)),
  })
  const setVisible = (id: string, visible: boolean) => change({
    ...value,
    hiddenMenuCategoryIds: visible ? hiddenMenuCategoryIds.filter(hidden => hidden !== id) : [...hiddenMenuCategoryIds, id],
  })
  const setItems = (ids: string[]) => change({ ...value, priceItemIds: ids })
  return <details className="admin-fold">
    <summary>Прайс</summary>
    <div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="showPrice" checked={showPrice}
          onChange={event => change({ ...value, showPrice: event.target.checked })} />
        Показывать стоимость в первом блоке
      </label>
      <SelectionPreview key={preview} body={preview} />
      <small className="admin-muted">Только опубликованные предложения из видимых разделов. Сначала отдельные позиции, затем категории со всеми подразделами.</small>
      <strong>Категории и подразделы</strong>
      <small className="admin-muted">
        В меню услуги видны только опубликованные разделы с доступными позициями.
        Скрытие подпункта сохраняет раздел в прайсе.
      </small>
      <OrderedLinks names={categories} ids={priceCategoryIds} change={setCategories}
        renderControl={(id, title) => <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="menuCategory" value={id} aria-label={'Показывать в меню · ' + title}
            checked={!hiddenMenuCategoryIds.includes(id)} onChange={event => setVisible(id, event.target.checked)} />
          Показывать в меню
        </label>} />
      <CategoryPicker names={categories} selected={priceCategoryIds} add={id => setCategories([...priceCategoryIds, id])} />
      <strong>Отдельные позиции</strong>
      <OrderedLinks names={items}
        ids={priceItemIds} change={setItems} />
      <ItemPicker items={prices.items} selected={priceItemIds} add={id => setItems([...priceItemIds, id])} />
    </div>
  </details>
}
