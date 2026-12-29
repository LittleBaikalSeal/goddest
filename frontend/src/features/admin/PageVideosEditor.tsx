import type { Row, Placement } from './pageVideos'
import { useEffect, useState } from 'react'
import { list } from './content'
import { RecoveredVideos, VideoEditor, type ClipOption, type Source } from './VideoEditor'

type Props = {
  editor: string
  rows: Row[]
  change: (rows: Row[]) => void
  setBusy: (busy: boolean) => void
}

export function PageVideosEditor({ editor, rows, setBusy, change }: Props) {
  const [library, setLibrary] = useState<ClipOption[]>()
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void list<ClipOption>('equipment/videos', controller.signal)
      .then(items => { if (!controller.signal.aborted) setLibrary(items) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [attempt])

  function append(source: Source) {
    const slot = Math.max(-1, ...rows.map(row => row.slot)) + 1
    change([...rows, { ...source, slot, published: false }])
  }

  return <div className="grid min-w-0 gap-3">
    <p className="admin-muted text-sm">Новый ролик сохранится как черновик. Обложка, подписи и порядок относятся только к этой странице.</p>
    {failed && <button className="work-button" type="button" onClick={() => {
      setFailed(false)
      retry(n => n + 1)
    }}>Не удалось загрузить медиатеку. Повторить</button>}
    <RecoveredVideos editor={editor} setBusy={setBusy}
      occupied={([slot],id) => rows.some(c => c.slot === slot || c.assetId === id)}
      append={(_,source) => append(source)} />
    {rows.map((row,i) => {
      const { slot, title, description, published } = row
      function update(fields: Placement) { change(rows.with(i, { ...row, ...fields })) }
      function move(to: number) { change(rows.with(i,rows[to]).with(to,row)) }
      return <div key={slot} className="grid min-w-0 gap-3 border-t border-[var(--admin-border)] pt-3">
        <h3>Видео {i+1}</h3>
        <VideoEditor poster="pageVideo" editor={editor+':'+slot} value={row} setBusy={setBusy} library={library}
          change={source => change(rows.with(i,{ ...source, slot, title, description, published }))}
          remove={() => change(rows.filter(c => c.slot !== slot))} />
        <label className="work-field">Заголовок видео
          <input maxLength={500} value={title ?? ''} onChange={e => update({ title:e.target.value })} />
        </label>
        <label className="work-field">Описание видео
          <textarea maxLength={2000} value={description ?? ''} onChange={e => update({ description:e.target.value })} />
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={!!published} onChange={e => update({ published:e.target.checked })} />
          Показывать на этой странице
        </label>
        {rows.length > 1 && <div className="grid grid-cols-2 gap-2">
          <button type="button" className="work-button" disabled={!i} onClick={() => move(i-1)}>Видео выше</button>
          <button type="button" className="work-button" disabled={i === rows.length-1} onClick={() => move(i+1)}>Видео ниже</button>
        </div>}
      </div>
    })}
    {rows.length < 300 && <button className="work-button" type="button" onClick={() => append({})}>Добавить видео</button>}
  </div>
}
