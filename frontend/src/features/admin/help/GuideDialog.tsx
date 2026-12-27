import { adminRequest } from '../api'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { topics, type Destination, type Page } from './topics'
import type { GuidePage } from './GuidePage'
import './guide.css'

export function GuideDialog({ initial, close, owner }: { initial: Destination; owner: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [history, setHistory] = useState<Page[]>([])
  const [page, setPage] = useState<Page>({ id: initial })
  const [Content, setContent] = useState<typeof GuidePage>()
  const [historyText, setHistoryText] = useState('')
  const [failed, setFailed] = useState(false)
  const [historyFailed, setHistoryFailed] = useState(false)

  useEffect(() => {
    if (failed) return
    let disposed = false
    import('./GuidePage').then(
      module => { if (!disposed) setContent(() => module.GuidePage) },
      () => { if (!disposed) setFailed(true) },
    )
    return () => { disposed = true }
  }, [failed])

  // Common chapters stay available even when the owner-only request fails.
  useEffect(() => {
    if (!owner || historyFailed) return
    const controller = new AbortController()
    adminRequest('/v1/history/help', { signal: controller.signal }).then(r => r.text()).then(
      text => { if (!controller.signal.aborted) setHistoryText(text) },
      () => { if (!controller.signal.aborted) setHistoryFailed(true) },
    )
    return () => controller.abort()
  }, [owner, historyFailed])

  const privatePage = page.id === 'history'
  const ready = Boolean(Content && (!privatePage || (owner && historyText)))

  useLayoutEffect(() => {
    const element = dialog.current!
    const { scrollX, scrollY } = window
    element.showModal()
    return () => {
      element.close()
      window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' })
    }
  }, [])

  useLayoutEffect(() => {
    const panel = body.current!
    panel.scrollTop = page.scroll ?? 0
    const match = page.scroll === undefined && page.expanded?.[0]
      ? panel.querySelector('details[open] summary') : null
    if (match instanceof HTMLElement) {
      match.focus({ preventScroll: true })
      panel.scrollTop += match.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12
    } else panel.querySelector('h1')?.focus({ preventScroll: true })
  }, [page, ready])

  function navigate(next: Page, query?: string) {
    const panel = body.current!
    const expanded = !ready ? page.expanded : Array.from(panel.querySelectorAll('details')).flatMap((item, i) => item.open ? [i] : [])
    setHistory([...history, { ...page, query, expanded, scroll: panel.scrollTop }])
    setPage(next)
  }

  function back() {
    const previous = history.at(-1)
    if (!previous) return close()
    setHistory(history.slice(0, -1))
    setPage(previous)
  }

  return <dialog ref={dialog} className="admin-guide" aria-label="Инструкция"
    onCancel={event => { event.preventDefault(); back() }}>
    <div className="admin-guide-bar">
      <button type="button" className="work-button" onClick={back}>← Назад</button>
      {page.id !== 'index' && <button type="button" className="work-button"
        onClick={() => navigate({ id: 'index' })}>Оглавление</button>}
      <button type="button" className="work-button ml-auto" aria-label="Закрыть инструкцию" onClick={close}>✕</button>
    </div>
    <div ref={body} className="admin-guide-body">
      <h1 className="text-2xl font-medium" tabIndex={-1}>{page.id === 'index' ? 'Инструкция' : topics[page.id]}</h1>
      {Content && ready ? <Content key={history.length} page={page} navigate={navigate} historyText={owner ? historyText : ''} />
        : failed || (privatePage && historyFailed) ? <div role="alert">Не удалось загрузить инструкцию. Проверьте соединение.
          <button type="button" className="work-button ms-2" onClick={() => { setFailed(false); setHistoryFailed(false) }}>Повторить</button>
        </div> : <p role="status">Загружаем инструкцию…</p>}
    </div>
  </dialog>
}
