import { useState } from 'react'
import { matchesSearch, searchTerms, searchText } from '../../../../shared/search.mjs'
import { states, type Version } from './content'

export type LinkOption = Pick<Version, 'id' | 'status'> & { title: string }

export function LinkedContent({ title, name, items, ids }: {
  title: string; name: string; items: LinkOption[]; ids: string[]
}) {
  const [query, search] = useState('')
  const [selected, setSelected] = useState(ids)
  const terms = searchTerms(query)
  return <details className="admin-fold">
    <summary>{title}</summary>
    {selected.length > 0 && <p className="admin-muted wrap-anywhere">
      Выбрано · {items.filter(item => selected.includes(item.id)).map(item => item.title).join(', ')}
    </p>}
    {items.length > 8 && <input type="search" className="work-button w-full" aria-label={'Поиск · ' + title}
      placeholder="Поиск по названию" value={query} onChange={e => { e.stopPropagation(); search(e.target.value) }} />}
    {items.map(item => <label key={item.id} className="flex min-h-11 items-center gap-3"
      hidden={!matchesSearch(searchText(item.title), terms)}>
      <input type="checkbox" name={name} checked={selected.includes(item.id)} value={item.id}
        onChange={event => setSelected(event.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))} />
      <span className="wrap-anywhere">{item.title} · {states[item.status]}</span>
    </label>)}
    {!items.length && <p>Пока нет доступных материалов.</p>}
  </details>
}
