import { HelpHeading } from '../help/HelpHeading'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createRequestId } from '../../../shared/api/createRequestId'
import { useEditorBack, type Props } from '../useEditorBack'
import { useConfirmation } from '../useConfirmation'
import { listWorks, removeWork, saveWork, useWorkMedia, type Draft, type SavedWork } from './api'
import { WorkEditor } from './WorkEditor'
import { WorkPreview } from './WorkDialogs'

type Dialog = { work: Draft; publish: boolean }

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' })

function createThumbnailObserver() {
  const listeners = new Map<Element, (nearby: boolean) => void>()
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting)
  }, { rootMargin: '400px 0px' })

  return (card: Element, notify: (nearby: boolean) => void) => {
    listeners.set(card, notify)
    observer.observe(card)
    return () => {
      listeners.delete(card)
      observer.unobserve(card)
      if (!listeners.size) observer.disconnect()
    }
  }
}

export function WorksAdmin({ goHome, registerBack }: Props) {
  const [observeCard] = useState(createThumbnailObserver)
  const [works, setWorks] = useState<SavedWork[]>()
  const [reload, setReload] = useState(0)
  const [draft, setDraft] = useState<Draft>()
  const [dialog, setDialog] = useState<Dialog>()
  const [dirty, setDirty] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const draftId = draft?.id

  useEffect(() => {
    headingRef.current?.focus()
  }, [draftId])

  useEffect(() => {
    if (draftId) return
    const controller = new AbortController()
    void listWorks(controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setWorks(data)
        setError(undefined)
      }
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Не удалось загрузить список.')
    })
    function refreshWhenVisible() {
      if (!document.hidden) setReload(previous => previous + 1)
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      controller.abort()
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [draftId, reload])

  const confirm = useConfirmation()
  const leaveEditor = useCallback(() => {
    setDraft(undefined)
    setDirty(false)
    setError(undefined)
  }, [])

  const back = useEditorBack({ registerBack, goHome: draftId ? leaveEditor : goHome }, dirty, busy || uploading)

  function edit(work: Draft) {
    setNotice(undefined)
    setError(undefined)
    setDraft(work)
    setDirty(false)
  }

  function add() {
    const id = createRequestId()
    if (!id) {
      setError('Не удалось создать работу. Откройте панель в обновлённом браузере.')
      return
    }
    edit({
      id, title: '', service: '', categoryId: null, serviceIds: [],
      description: '', status: 'draft', position: 0, revision: null,
    })
  }

  function refresh() {
    setWorks(undefined)
    setError(undefined)
    setReload((count) => count + 1)
  }

  async function commit(work: Draft, status: Draft['status']) {
    setBusy(true)
    setError(undefined)
    try {
      await saveWork(work, status)
      setNotice(status === 'published' ? 'Работа опубликована.' : work.status === 'published' ? 'Работа снята с публикации.' : status === 'hidden' ? 'Работа сохранена.' : 'Черновик сохранён.')
      setDialog(undefined)
      leaveEditor()
      refresh()
    } catch (failure) {
      setDialog(undefined)
      setError(failure instanceof Error ? failure.message : 'Не удалось сохранить работу.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(work: SavedWork) {
    setBusy(true)
    setError(undefined)
    try {
      await removeWork(work)
      setNotice('Работа удалена.')
      setDialog(undefined)
      refresh()
    } catch (failure) {
      setDialog(undefined)
      setError(failure instanceof Error ? failure.message : 'Не удалось удалить работу.')
    } finally {
      setBusy(false)
    }
  }

  const heading = draft ? (draft.revision ? 'Редактировать работу' : 'Новая работа') : 'Работы'

  return (
    <section className="admin-card admin-panel">
      <button type="button" className="work-button" disabled={busy || uploading} onClick={back}>← Назад</button>
      <HelpHeading><h1 ref={headingRef} tabIndex={-1}>{heading}</h1></HelpHeading>
      {!draft && <button type="button" className="work-button admin-action" disabled={busy} onClick={add}>Добавить работу</button>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {draft ? (
        <WorkEditor key={draft.id} draft={draft} dirty={dirty} busy={busy} onUpload={setUploading} patch={(change) => {
          setDirty(true)
          setDraft((previous) => previous ? change(previous) : previous)
        }} onSave={() => {
          if (draft.status === 'published') setDialog({ work: draft, publish: true })
          else void commit(draft, draft.status)
        }} onPreview={(publish) => setDialog({ work: draft, publish })} />
      ) : (
        <>
          {!works && !error && <p role="status">Загружаем работы…</p>}
          {error && <button type="button" className="work-button" onClick={refresh}>Обновить список</button>}
          {works?.length === 0 && <p className="admin-muted text-sm">Работ пока нет.</p>}
          {works && works.length > 0 && (
            <ul className="grid gap-3">
              {works.map((work) => (
                <WorkCard key={work.id} observeCard={observeCard} work={work} busy={busy} onEdit={() => edit(work)}
                  onDelete={() => confirm({ title: 'Удалить работу «' + work.title + '» и её фотографии?', accept: () => void remove(work) })}
                  onUnpublish={() => confirm({ title: 'Снять «' + work.title + '» с публикации?', label: 'Снять с публикации', accept: () => void commit(work, 'hidden') })}
                  onPreview={(publish) => setDialog({ work, publish })} />
              ))}
            </ul>
          )}
        </>
      )}

      {dialog && (
        <WorkPreview draft={dialog.work} publish={dialog.publish} busy={busy} onClose={() => {
          if (!busy) setDialog(undefined)
        }} onPublish={() => void commit(dialog.work, 'published')} />
      )}
    </section>
  )
}

function WorkCard({ observeCard, work, busy, onEdit, onDelete, onUnpublish, onPreview }: {
  observeCard: ReturnType<typeof createThumbnailObserver>
  work: SavedWork; busy: boolean; onEdit: () => void; onDelete: () => void;
  onUnpublish: () => void; onPreview: (publish: boolean) => void
}) {
  const [nearby, setNearby] = useState(false)
  const attach = useCallback((card: HTMLLIElement | null) => {
    if (card) return observeCard(card, setNearby)
  }, [observeCard])

  return (
    <li ref={attach} className="admin-item space-y-3">
      <div className="grid h-23 grid-cols-2 gap-2">
        {nearby && <WorkThumbnails work={work} />}
      </div>
      <div>
        <h2 className="text-lg font-medium">{work.title}</h2>
        <p className="admin-muted mt-1 text-sm">{work.status === 'published' ? 'Опубликовано' : work.status === 'hidden' ? 'Скрыто' : 'Черновик'} · Порядок {work.position}</p>
        <p className="admin-muted mt-1 text-xs">Обновлено {dateFormat.format(new Date(work.updatedAt))}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="work-button" disabled={busy} onClick={onEdit}>Редактировать</button>
        <button type="button" className="work-button" disabled={busy || !work.before || !work.after} onClick={() => onPreview(false)}>Предпросмотр</button>
        {work.status === 'published'
          ? <button type="button" className="work-button" disabled={busy} onClick={onUnpublish}>Снять с публикации</button>
          : <button type="button" className="work-button" disabled={busy || !work.before || !work.after} onClick={() => onPreview(true)}>Опубликовать</button>}
        <button type="button" className="work-button work-danger" disabled={busy} onClick={onDelete}>Удалить</button>
      </div>
    </li>
  )
}

function WorkThumbnails({ work }: { work: SavedWork }) {
  const before = useWorkMedia(work.before?.asset.id, 'thumb')
  const after = useWorkMedia(work.after?.asset.id, 'thumb')
  const images = [{ title: 'До', media: before }, { title: 'После', media: after }]

  return images.map(({ title, media }) => (
    <figure key={title} className="relative grid h-23 place-items-center overflow-hidden rounded-xl bg-[var(--admin-bg)]">
      {media?.src && <img className="size-full object-cover" src={media.src} alt={title} />}
      {media?.error && <span role="alert">Фото недоступно</span>}
      <figcaption className="absolute bottom-1 left-1 rounded-full bg-black/70 px-2 py-1 text-[0.65rem] text-white">{title}</figcaption>
    </figure>
  ))
}
