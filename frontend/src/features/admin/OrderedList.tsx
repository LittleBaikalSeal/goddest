import { HelpHeading } from './help/HelpHeading'
import { useEffect, useState, type ComponentType } from 'react'
import { adminRequest } from './api'
import { list, reordered, type Version } from './content'
import { AdminItem, Arrows } from './ContentControls'
import type { Props } from './useEditorBack'

const message = (e: unknown) => e instanceof Error ? e.message : 'Не удалось обновить список.'

export function OrderedList<Row extends Version>({ goHome, registerBack, path, title, add, empty, Editor, describe }: Props & {
  path: string
  title: string
  add: string
  empty: string
  Editor: ComponentType<Props & { initial?: Row; position: number }>
  describe: (row: Row) => string
}) {
  const [rows, setRows] = useState<Row[]>()
  const [editor, edit] = useState<{ row?: Row }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, reload] = useState(0)

  useEffect(() => {
    if (editor) return
    const controller = new AbortController()
    const { signal } = controller
    list<Row>(path, signal)
      .then(items => { if (!signal.aborted) setRows(items) })
      .catch(e => { if (!signal.aborted) setError(message(e)) })
    return () => controller.abort()
  }, [editor, version, path])

  async function move(i: number, j: number) {
    if (!rows) return
    setBusy(true)
    setError('')
    try {
      const result = await adminRequest('/v1/' + path + '/order', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: reordered(rows, i, j) }),
      })
      setRows((await result.json()).items)
    } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }

  if (editor && rows) return <Editor initial={editor.row} position={Math.min(99999, (rows.at(-1)?.position ?? -1) + 1)}
    registerBack={registerBack} goHome={() => { edit(undefined); setRows(undefined); setError('') }} />

  return <section className="admin-card admin-panel">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <HelpHeading><h1>{title}</h1></HelpHeading>
    {error && <div role="alert">{error}
      <button className="work-button" onClick={() => { setError(''); reload(v => v + 1) }}>Обновить</button>
    </div>}
    {!rows && !error && <p role="status">Загрузка…</p>}
    {rows && <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <button className="work-button admin-action" onClick={() => edit({})}>{add}</button>
      {!rows.length && <p className="admin-muted">{empty}</p>}
      {rows.map((row, i) => <AdminItem key={row.id} title={row.title} edit={() => edit({ row })}
        description={describe(row)}>
        <Arrows label={row.title} count={rows.length} index={i} move={j => void move(i, j)} />
      </AdminItem>)}
    </fieldset>}
  </section>
}
