import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { HistoryEntry, HistoryPage } from '../../../../shared/history'
import { adminRequest } from './api'
import { HelpHeading } from './help/HelpHeading'
import { topics } from './help/topics'

const labels = { employee: 'Сотрудник', section: 'Раздел', action: 'Действие' } as const
const fields = Object.keys(labels) as (keyof typeof labels)[]

function EventCard({ item }: { item: HistoryEntry }) {
  return <details className="admin-fold">
    <summary>
      <span className="min-w-0 grow">
        <span className="admin-muted flex flex-wrap justify-between gap-x-2 text-sm font-normal">
          <span>{item.employee}</span><time>{item.time}</time>
        </span>
        <span className="mt-1 block">{item.description}{item.title && ' «' + item.title + '»'}</span>
        <span className="admin-muted mt-1 block text-sm font-normal">{item.section}</span>
      </span>
    </summary>
    <div className="text-sm [overflow-wrap:anywhere]">
      {item.details.length === 0 && <p className="admin-muted">Дополнительных сведений нет.</p>}
      {item.details.map(detail => <div key={detail.label} className="admin-item">
        <p className="font-medium">{detail.label}</p>
        {'note' in detail ? <p className="mt-1">{detail.note}</p> :
          <dl className="mt-2 grid gap-2 sm:grid-cols-2">
            <div><dt className="admin-muted">Было</dt><dd>{detail.before}</dd></div>
            <div><dt className="admin-muted">Стало</dt><dd>{detail.after}</dd></div>
          </dl>}
      </div>)}
    </div>
  </details>
}

export default function HistoryAdmin({ goHome }: { goHome: () => void }) {
  const [filters, setFilters] = useState<HistoryPage['filters']>()
  const [request, setRequest] = useState({ query: '', cursor: '' })
  const [items, setItems] = useState<HistoryEntry[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [invalid, setInvalid] = useState(false)
  const fold = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams(request.query)
    if (request.cursor) params.set('cursor', request.cursor)
    async function load() {
      try {
        const response = await adminRequest('/v1/history?' + params, { signal: controller.signal })
        const page: HistoryPage = await response.json()
        if (controller.signal.aborted) return
        if (page.filters) setFilters(page.filters)
        setItems(old => request.cursor ? [...old, ...page.items] : page.items)
        setNext(page.next)
      } catch {
        if (!controller.signal.aborted) setError('Не удалось загрузить историю.')
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [request])

  function show(query: string, cursor = '') {
    setError('')
    setBusy(true)
    setInvalid(false)
    if (!cursor) {
      setItems([])
      setNext(null)
      if (fold.current) fold.current.open = false
    }
    setRequest({ query, cursor })
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const params = new URLSearchParams()
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === 'string' && value.trim()) params.set(key, value.trim())
    })
    const from = params.get('from'), to = params.get('to')
    if (from && to && from > to) {
      setInvalid(true)
      if (fold.current) fold.current.open = true
      return
    }
    show(params.toString())
  }

  const days = new Map<string, HistoryEntry[]>()
  for (const item of items) {
    const group = days.get(item.day)
    if (group) group.push(item)
    else days.set(item.day, [item])
  }
  return <section className="admin-panel admin-card">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <HelpHeading topic="history"><h1>{topics.history}</h1></HelpHeading>
    <form className="grid min-w-0 grid-cols-1 gap-3" onSubmit={apply} onReset={() => show('')}>
      <input className="work-input w-full" type="search" name="q" maxLength={250}
        aria-label="Поиск по названию" placeholder="Поиск по названию" />
      <details className="admin-fold" ref={fold}>
        <summary>Фильтры{request.query && ' · применены'}</summary>
        <div>
          {fields.map(name => <label key={name} className="work-field">{labels[name]}
            <select name={name} className="w-full" disabled={!filters}>
              <option value="">Все</option>
              {filters?.[name].map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>)}
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="work-field">С даты<input name="from" type="date" className="w-full" /></label>
            <label className="work-field">По дату<input name="to" type="date" className="w-full" /></label>
          </div>
          {invalid && <p role="alert">Дата начала должна быть не позже даты окончания.</p>}
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <button className="work-button admin-action grow" type="submit">Показать</button>
        <button className="work-button grow" type="reset">Сбросить</button>
      </div>
    </form>
    <p className="admin-muted text-sm">Время московское</p>
    {Array.from(days, ([day, entries]) =>
      <section key={day} className="grid grid-cols-1 gap-2" aria-label={day}>
        <h2 className="font-medium">{day}</h2>
        {entries.map(item => <EventCard key={item.key} item={item} />)}
      </section>)}
    {busy ? <p role="status">Загружаем историю…</p>
      : error ? <p role="alert">{error}<button type="button" className="work-button"
        onClick={() => show(request.query, request.cursor)}>Повторить</button></p>
      : !items.length ? <p role="status">{request.query ? 'Ничего не найдено. Измените условия поиска.' : 'Пока нет действий.'}</p>
      : next && <button className="work-button w-full" onClick={() => show(request.query, next)}>Показать ещё</button>}
  </section>
}
