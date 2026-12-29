import { HelpHeading } from './help/HelpHeading'
import { matchesSearch, searchText, searchTerms } from '../../../../shared/search.mjs'
import { useCallback, useEffect, useState } from 'react'
import { priceText } from '../services'
import { states } from './content'
import type { Props } from './useEditorBack'
import { Arrows } from './ContentControls'
import { ServiceEditor } from './services/ServiceEditor'
import { useServiceCatalogue } from './services/useServiceCatalogue'
import type { Row } from './services/model'

export default function ServicesAdmin({ goHome, registerBack }: Props) {
  const { data, people, error, busy, refresh, prices, equipment, move } = useServiceCatalogue()
  const [editing, edit] = useState<{ row?: Row }>()
  const [query, search] = useState('')
  const [ordering, setOrdering] = useState(false)
  const close = useCallback(() => {
    edit(undefined)
    refresh()
  }, [refresh])
  const back = useCallback(() => {
    if (busy) return
    if (ordering) setOrdering(false)
    else goHome()
  }, [busy, goHome, ordering])
  useEffect(() => {
    if (!editing) return registerBack(back)
  }, [editing, registerBack, back])

  if (editing && data && prices)
    return (
      <ServiceEditor
        data={data}
        people={people}
        prices={prices}
        equipment={equipment}
        initial={editing.row}
        registerBack={registerBack}
        goHome={close}
      />
    )
  const terms = searchTerms(query)
  const rows = data?.services.filter(s => !terms.length || matchesSearch(searchText(s.title), terms)) ?? []
  // A move must not add or remove a page from the site menu.
  const menuCount = rows.filter(row => row.menuPosition !== null).length
  return (
    <section className="space-y-4">
      <div className="admin-card admin-panel">
        <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
        <HelpHeading topic="services"><h1>Услуги</h1></HelpHeading>
        {data && (ordering ? (
          <>
            <p>Стрелки сразу меняют порядок страниц в меню. Страницы вне меню идут в конце списка и сортируются отдельно.</p>
            <button className="work-button admin-action w-full" disabled={busy} onClick={() => setOrdering(false)}>
              Готово
            </button>
          </>
        ) : (
          <div className="grid gap-3">
            <button className="work-button admin-action" onClick={() => edit({})}>Добавить услугу</button>
            <input type="search" className="work-input w-full" aria-label="Поиск" placeholder="Найти услугу"
              value={query} onChange={(e) => search(e.target.value)} />
            <button className="work-button" onClick={() => {
              search('')
              setOrdering(true)
            }}>Порядок</button>
          </div>
        ))}
        {error ? (
          <div role="alert">
            {error}{' '}
            <button className="work-button" onClick={close}>Обновить</button>
          </div>
        ) : !data ? (
          <p>Загружаем…</p>
        ) : null}
      </div>
      {data && <div className="admin-card min-w-0 rounded-3xl px-4">
        {!rows.length && <p className="py-4">{terms.length ? 'Ничего не найдено' : 'Пока нет страниц услуг.'}</p>}
        {rows.map((row, i) => {
          const outside = row.menuPosition === null
          const start = outside ? menuCount : 0
          const end = outside ? rows.length : menuCount
          return <div key={row.id} className="flex items-center gap-2 border-[var(--admin-border)] py-3 not-first:border-t">
            <button disabled={busy || ordering} className="min-h-11 min-w-0 flex-1 text-left wrap-anywhere" onClick={() => edit({ row })}>
              <span className="block leading-snug">{row.title}</span>
              <small className="admin-muted mt-1 block">{states[row.status]}{outside && ' · Вне меню'}</small>
            </button>
            {ordering ? (
              <fieldset disabled={busy}>
                <Arrows label={row.title} count={end - start} index={i - start}
                  move={j => void move(rows.slice(start, end), i - start, j)} />
              </fieldset>
            ) : (
              <span className="admin-muted max-w-[42%] text-right text-sm wrap-anywhere">
                {priceText(row) ?? 'Цена не показана'}
              </span>
            )}
          </div>
        })}
      </div>}
    </section>
  )
}
