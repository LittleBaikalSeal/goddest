import { HelpHeading } from './help/HelpHeading'
import { matchesSearch, searchText, searchTerms } from '../../../../shared/search.mjs'
import { useCallback, useEffect, useState } from 'react'
import { priceText } from '../services'
import { states } from './content'
import type { Props } from './useEditorBack'
import { Arrows } from './ContentControls'
import { ServiceEditor } from './services/ServiceEditor'
import { useServiceCatalogue } from './services/useServiceCatalogue'
import type { Row, Tab } from './services/model'

export default function ServicesAdmin({ goHome, registerBack }: Props) {
  const { data, people, error, busy, refresh, prices, equipment, move } = useServiceCatalogue()
  const [editing, edit] = useState<{ tab: Tab; row?: Row }>()
  const [query, search] = useState('')
  const [mode, setMode] = useState<'list' | 'categories' | 'order'>('list')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const managing = mode === 'categories'
  const groups = data?.['service-categories'] ?? []
  const close = useCallback(() => {
    edit(undefined)
    refresh()
  }, [refresh])
  const back = useCallback(() => {
    if (!busy) {
      if (mode === 'list') goHome()
      else setMode('list')
    }
  }, [busy, goHome, mode])
  useEffect(() => {
    if (!editing) return registerBack(back)
  }, [editing, registerBack, back])

  if (editing && data && prices)
    return (
      <ServiceEditor
        tab={editing.tab}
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
  const sections = groups
    .map((g) => ({
      g,
      rows: data!.services.filter((s) => s.categoryId === g.id && (!terms.length || matchesSearch(searchText(s.title), terms))),
    }))
    .filter(({ rows }) => !terms.length || rows.length)
  return (
    <section className="space-y-4">
      <div className="admin-card admin-panel">
        <button className="work-button" disabled={busy} onClick={back}>
          ← Назад
        </button>
        <HelpHeading topic={managing ? 'serviceCategories' : 'services'}><h1>{managing ? 'Категории услуг' : 'Услуги'}</h1></HelpHeading>
        {data &&
          (managing ? (
            <button className="work-button admin-action w-full" onClick={() => edit({ tab: 'service-categories' })}>
              Добавить категорию
            </button>
          ) : mode === 'order' ? (
            <>
              <p>Стрелки сразу меняют порядок услуг в категории. Показ на главной и в меню настройте в карточке услуги.</p>
              <button className="work-button admin-action w-full" disabled={busy} onClick={() => setMode('list')}>
                Готово
              </button>
            </>
          ) : (
            <div className="grid gap-3">
              <button className="work-button admin-action" onClick={() => edit({ tab: 'services' })}>
                Добавить услугу
              </button>
              <input
                type="search"
                className="work-input w-full"
                aria-label="Поиск"
                placeholder="Найти услугу"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  className="work-button"
                  onClick={() => {
                    search('')
                    setMode('categories')
                  }}
                >
                  Категории
                </button>
                <button
                  className="work-button"
                  onClick={() => {
                    search('')
                    setMode('order')
                  }}
                >
                  Порядок
                </button>
              </div>
            </div>
          ))}
        {error ? (
          <div role="alert">
            {error}{' '}
            <button className="work-button" onClick={close}>
              Обновить
            </button>
          </div>
        ) : !data ? (
          <p>Загружаем…</p>
        ) : null}
      </div>
      {data &&
        (managing ? (
          <fieldset disabled={busy} className="admin-card admin-panel">
            {groups.map((g, i) => (
              <div key={g.id} className="flex items-center gap-2">
                <button
                  className="min-h-11 min-w-0 flex-1 text-left wrap-anywhere"
                  onClick={() => edit({ tab: 'service-categories', row: g })}
                >
                  {g.title}
                  <small className="admin-muted block">
                    {[groups.find((p) => p.id === g.parentId)?.title, states[g.status]].filter(Boolean).join(' · ')}
                  </small>
                </button>
                <Arrows label={groups[i].title} count={groups.length} index={i} move={(j) => void move('service-categories', groups, i, j)} />
              </div>
            ))}
          </fieldset>
        ) : (
          <>
            {!sections.length && (
              <p className="admin-card admin-panel">{terms.length ? 'Ничего не найдено' : 'Сначала добавьте категорию.'}</p>
            )}
            {sections.map(({ g, rows }) => {
              const open = !!terms.length || (expanded[g.id] ?? !!rows.length)
              return (
                <section key={g.id} className="admin-card min-w-0 rounded-3xl px-4">
                  <h2>
                    <button
                      className="admin-fold-toggle flex min-h-14 w-full items-center gap-2 text-left font-medium"
                      disabled={!!terms.length}
                      aria-expanded={open}
                      onClick={() => setExpanded({ ...expanded, [g.id]: !open })}
                    >
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {g.title}
                        {g.status !== 'published' && <small className="admin-muted block">{states[g.status]}</small>}
                      </span>
                      <span className="admin-muted text-sm">{rows.length}</span>
                    </button>
                  </h2>
                  {open && !rows.length && <p className="admin-muted pb-4 text-sm">В этой категории пока нет услуг.</p>}
                  {open &&
                    rows.map((row, i) => (
                      <div key={row.id} className="border-t border-[var(--admin-border)] py-3">
                        <div className="flex items-center gap-2">
                          <button
                            disabled={busy || mode === 'order'}
                            className="min-h-11 min-w-0 flex-1 text-left wrap-anywhere"
                            onClick={() => edit({ tab: 'services', row })}
                          >
                            <span className="block leading-snug">{row.title}</span>
                            <small className="admin-muted mt-1 block">{states[row.status]}</small>
                          </button>
                          {mode === 'order' ? (
                            <fieldset disabled={busy}>
                              <Arrows label={rows[i].title} count={rows.length} index={i} move={(j) => void move('services', rows, i, j)} />
                            </fieldset>
                          ) : (
                            <span className="admin-muted max-w-[42%] text-right text-sm wrap-anywhere">
                              {priceText(row) ?? 'Цена не показана'}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                </section>
              )
            })}
          </>
        ))}
    </section>
  )
}
