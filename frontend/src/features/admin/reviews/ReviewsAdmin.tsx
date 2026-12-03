import { useCallback, useEffect, useRef, useState } from 'react'
import type { Contact } from '../../../../../shared/contacts.mjs'
import type { StoredReview } from '../../../../../shared/reviews'
import type { ReviewLimits, ReviewMedia } from '../../../../../shared/review-media'
import { ReviewCard, ReviewStars, reviewCard } from '../../reviews'
import { adminRequest } from '../api'
import { telegram } from '../telegram'
import { WorkDialog } from '../works/WorkDialogs'
import { discardMedia, reviewRequest, saveReview, uploadMedia, useReviewMedia, type ReviewDraft } from './api'

type Props = { goHome: () => void; registerBack: (action: () => void) => () => void }
const message = (error: unknown) => error instanceof Error ? error.message : 'Не удалось выполнить операцию.'

export function ReviewsAdmin({ goHome, registerBack }: Props) {
  const [rows, setRows] = useState<StoredReview[]>()
  const [contacts, setContacts] = useState<Contact[]>([])
  const [limits, setLimits] = useState<ReviewLimits>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<ReviewDraft>()
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<StoredReview>()
  const [deleting, setDeleting] = useState<StoredReview>()
  useEffect(() => {
    const controller = new AbortController()
    void Promise.all([
      reviewRequest('', { signal: controller.signal }).then(response => response.json()),
      adminRequest('/contacts', { signal: controller.signal }).then(response => response.json()),
      reviewRequest('/config', { signal: controller.signal }).then(response => response.json()),
    ]).then(([reviews, branches, config]) => { if (!controller.signal.aborted) { setRows(reviews); setContacts(branches); setLimits(config); setError('') } })
      .catch(failure => { if (!controller.signal.aborted) setError(message(failure)) })
    return () => controller.abort()
  }, [attempt])

  async function act(review: StoredReview, remove = false) {
    if (busy) return
    setBusy(true); setError('')
    try {
      if (remove) {
        await reviewRequest('/' + review.id, { method: 'DELETE', headers: { 'If-Match': review.revision } })
        setRows(previous => previous?.filter(item => item.id !== review.id))
        setDeleting(undefined)
      } else {
        const updated: StoredReview = await (await reviewRequest('/' + review.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revision: review.revision, status: review.status === 'published' ? 'pending' : 'published' }) })).json()
        setRows(previous => previous?.map(item => item.id === review.id ? updated : item))
        setPreview(undefined)
      }
    } catch (failure) { setError(message(failure)) }
    finally { setBusy(false) }
  }
  const closeEditor = useCallback(() => { setEditing(undefined); setRows(undefined); setAttempt(value => value + 1) }, [])
  const saved = (review: StoredReview) => {
    setRows(previous => [review, ...(previous ?? []).filter(item => item.id !== review.id)])
    setEditing(undefined)
  }
  if (editing && limits) return <ReviewEditor key={editing.id} initial={editing} contacts={contacts} limits={limits} onClose={closeEditor} onSave={saved} registerBack={registerBack} />
  return <section className="admin-card space-y-4 rounded-3xl p-4 sm:p-6">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <h1 className="text-2xl font-medium">Отзывы</h1>
    {error && <p className="work-error" role="alert">{error} <button className="work-button" onClick={() => setAttempt(value => value + 1)}>Обновить список</button></p>}
    {!rows && !error && <p role="status">Загружаем отзывы…</p>}
    {rows && <button className="work-button" disabled={busy} onClick={() => { setRows(undefined); setAttempt(value => value + 1) }}>Обновить список</button>}
    {rows && limits && <button className="work-button admin-action" disabled={busy || !contacts.length} onClick={() => setEditing({ id: crypto.randomUUID(), revision: null, contactId: '', source: 'manual', rating: 0, text: '', photos: [] })}>Добавить отзыв</button>}
    {rows && !contacts.length && <p>Сначала добавьте филиал в разделе «Контакты».</p>}
    {rows?.length === 0 && <p className="admin-muted">Отзывов пока нет.</p>}
    {rows?.map(review => <article key={review.id} className="space-y-3 border-t border-[var(--admin-border)] pt-4">
      <h2 className="font-medium">{contacts.find(contact => contact.id === review.contactId)?.address ?? review.branch}</h2>
      <ReviewStars rating={review.rating} />
      <p className="admin-muted text-sm">{review.status === 'published' ? 'Опубликован' : 'Не опубликован'} · {review.sourceId === 'manual' ? `Добавлен вручную · ${review.source === 'manual' ? 'Без сервиса' : review.source === 'yandex' ? 'Яндекс' : '2ГИС'}` : 'Импорт: ' + review.source}</p>
      <p className="line-clamp-3 whitespace-pre-wrap wrap-anywhere">{review.text || 'Отзыв с медиа'}</p>
      <div className="flex flex-wrap gap-2">
        <button className="work-button" disabled={busy} onClick={() => setPreview(review)}>Предпросмотр</button>
        {review.sourceId === 'manual' && <button className="work-button" disabled={busy} onClick={() => setEditing({ id: review.id, revision: review.revision, contactId: review.contactId ?? '', source: review.source, rating: review.rating, text: review.text, photos: review.photos ?? [], video: review.video })}>Редактировать</button>}
        <button className="work-button" disabled={busy} onClick={() => { if (review.status === 'published') void act(review); else setPreview(review) }}>{review.status === 'published' ? 'Снять с публикации' : 'Опубликовать'}</button>
        <button className="work-button work-danger" disabled={busy} onClick={() => setDeleting(review)}>Удалить</button>
      </div>
    </article>)}
    {preview && <WorkDialog title="Предпросмотр отзыва" onCancel={() => { if (!busy) setPreview(undefined) }}>
      <ReviewPreview review={preview} />
      {error && <p role="alert" className="work-error">{error}</p>}
      <div className="flex flex-wrap gap-2"><button className="work-button" disabled={busy} onClick={() => setPreview(undefined)}>Закрыть</button>
        {preview.status !== 'published' && <button className="work-button admin-action" disabled={busy} onClick={() => void act(preview)}>Подтвердить публикацию</button>}</div>
    </WorkDialog>}
    {deleting && <WorkDialog title="Удалить отзыв?" onCancel={() => { if (!busy) setDeleting(undefined) }}>
      <p>Отзыв и связанные медиа будут удалены с сайта и из хранилища.</p>
      {error && <p role="alert" className="work-error">{error}</p>}
      <button className="work-button" disabled={busy} onClick={() => setDeleting(undefined)}>Отмена</button>{' '}
      <button className="work-button work-danger" disabled={busy} onClick={() => void act(deleting, true)}>Удалить отзыв</button>
    </WorkDialog>}
  </section>
}

function MediaPreview({ id, asset, local }: { id: string; asset: ReviewMedia; local?: string }) {
  const [loadVideo, setLoadVideo] = useState(false)
  const [playerError, setPlayerError] = useState(false)
  const [retry, setRetry] = useState(0)
  const media = useReviewMedia(id, asset, local, asset.kind === 'photo' || loadVideo, retry)
  if (asset.kind === 'video' && !local && !loadVideo) return <div>{playerError && <p role="alert" className="work-error">Не удалось воспроизвести видео. Проверьте соединение и поддержку формата браузером.</p>}<button type="button" className="work-button" onClick={() => { setPlayerError(false); setLoadVideo(true) }}>Открыть видео для предпросмотра</button></div>
  if (!media?.src) return <p role={media?.error ? 'alert' : 'status'}>{media?.error || 'Загружаем предпросмотр…'}{media?.error && <button type="button" className="work-button" onClick={() => { setRetry(retry + 1) }}>Повторить</button>}</p>
  return asset.kind === 'photo' ? <img className="review-admin-photo" src={media.src} alt="Фото отзыва" /> : <video className="review-admin-video" src={media.src} controls playsInline preload="metadata" onError={() => { setPlayerError(true); setLoadVideo(false); setRetry(value => value + 1) }} />
}
function ReviewPreview({ review, locals = {} }: { review: StoredReview; locals?: Record<string, string> }) {
  return <div className="space-y-3">
    <ReviewCard review={reviewCard({ ...review, photos: [], video: undefined })} full />
    <div className="review-admin-photos">{review.photos?.map(asset => <MediaPreview key={asset.id} id={review.id} asset={asset} local={locals[asset.id]} />)}</div>
    {review.video && <MediaPreview id={review.id} asset={review.video} local={locals[review.video.id]} />}
  </div>
}

function ReviewEditor({ initial, contacts, limits, onClose, onSave, registerBack }: {
  initial: ReviewDraft; contacts: Contact[]; limits: ReviewLimits; onClose: () => void; onSave: (review: StoredReview) => void; registerBack: Props['registerBack']
}) {
  const [draft, setDraft] = useState(initial)
  const [locals, setLocals] = useState<Record<string, string>>({})
  const localRefs = useRef<Record<string, string>>({})
  const staged = useRef(new Set<string>())
  const controller = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  const [upload, setUpload] = useState<{ file: string; progress: number }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(false)
  const [cancel, setCancel] = useState(false)
  const dirty = draft !== initial || !!upload
  const close = useCallback(() => { if (!busy) { if (dirty) setCancel(true); else onClose() } }, [busy, dirty, onClose])
  useEffect(() => registerBack(close), [registerBack, close])
  useEffect(() => {
    mounted.current = true
    const stagedAssets = staged.current
    const localUrls = localRefs.current
    return () => {
      mounted.current = false
      controller.current?.abort()
      Object.values(localUrls).forEach(URL.revokeObjectURL)
      for (const id of stagedAssets) void discardMedia(initial.id, id).catch(() => {})
    }
  }, [initial.id])
  useEffect(() => {
    if (!dirty) return
    telegram?.enableClosingConfirmation?.()
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); telegram?.disableClosingConfirmation?.() }
  }, [dirty])

  async function files(files: FileList | null, kind: 'photo' | 'video') {
    if (!files || upload || busy) return
    const selected = Array.from(files)
    if (kind === 'photo' && draft.photos.length + selected.length > limits.photos) { setError(`Не больше ${limits.photos} фотографий.`); return }
    setError('')
    const abort = new AbortController()
    controller.current = abort
    for (const file of selected) {
      if (abort.signal.aborted) break
      try {
        const max = kind === 'photo' ? limits.photoBytes : limits.videoBytes
        if (!file.size || file.size > max) throw new Error(`«${file.name}»: размер должен быть от 1 байта до ${Math.floor(max / 1024 ** 2)} МБ.`)
        setUpload({ file: file.name, progress: 0 })
        const asset = await uploadMedia(draft.id, kind, file, abort.signal, progress => { if (mounted.current) setUpload({ file: file.name, progress }) })
        if (!mounted.current || abort.signal.aborted) { void discardMedia(draft.id, asset.id).catch(() => {}); break }
        staged.current.add(asset.id)
        const url = URL.createObjectURL(file)
        localRefs.current[asset.id] = url
        setLocals({ ...localRefs.current })
        if (kind === 'photo') setDraft(previous => ({ ...previous, photos: [...previous.photos, asset] }))
        else setDraft(previous => ({ ...previous, video: asset }))
      } catch (failure) { if (mounted.current) setError(message(failure)); break }
    }
    if (mounted.current) setUpload(undefined)
    controller.current = null
  }
  async function save(status: 'pending' | 'published') {
    if (busy || upload) return
    setBusy(true); setError('')
    try {
      const saved = await saveReview(draft, status)
      // Selected assets are now referenced; abandoned replacements are removed on unmount.
      for (const asset of [...draft.photos, ...(draft.video ? [draft.video] : [])]) staged.current.delete(asset.id)
      onSave(saved)
    } catch (failure) { setError(message(failure)) }
    finally { if (mounted.current) setBusy(false) }
  }
  function remove(asset: ReviewMedia) {
    setDraft(previous => asset.kind === 'photo' ? { ...previous, photos: previous.photos.filter(item => item.id !== asset.id) } : { ...previous, video: undefined })
    if (staged.current.has(asset.id)) {
      void discardMedia(draft.id, asset.id).then(() => staged.current.delete(asset.id)).catch(() => {})
    }
  }
  function move(index: number, direction: number) {
    const photos = [...draft.photos]
    ;[photos[index], photos[index + direction]] = [photos[index + direction], photos[index]]
    setDraft(previous => ({ ...previous, photos }))
  }
  const valid = contacts.some(contact => contact.id === draft.contactId) && draft.rating >= 1 && draft.rating <= 5 && !!(draft.text.trim() || draft.photos.length || draft.video)
  const previewReview: StoredReview = { ...draft, revision: draft.revision ?? '', author: 'Отзыв пациента', branch: contacts.find(item => item.id === draft.contactId)?.address ?? '',
    sourceId: 'manual', sourceUrl: '', externalId: draft.id, status: 'pending', contentHash: '', date: new Date().toISOString().slice(0, 10), importedAt: '', updatedAt: '' }
  return <section className="admin-card space-y-4 rounded-3xl p-4 sm:p-6">
    <button className="work-button" disabled={busy} onClick={close}>← К списку отзывов</button>
    <h1 className="text-2xl font-medium">{initial.revision ? 'Редактировать отзыв' : 'Новый отзыв'}</h1>
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save('pending') }}>
      <fieldset disabled={busy || !!upload} className="grid min-w-0 gap-4">
        <label className="work-field">Филиал *<select required value={draft.contactId} onChange={event => setDraft({ ...draft, contactId: event.target.value })}><option value="">Выберите филиал</option>{contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.address}</option>)}</select></label>
        <label className="work-field">Сервис, с которого перенесён отзыв<select value={draft.source} onChange={event => setDraft({ ...draft, source: event.target.value as ReviewDraft['source'] })}><option value="manual">Без сервиса</option><option value="yandex">Яндекс</option><option value="2gis">2ГИС</option></select></label>
        <div><p className="mb-1 text-sm">Количество звёзд *</p><ReviewStars rating={draft.rating} onChange={rating => setDraft({ ...draft, rating })} /><p className="admin-muted text-sm">Левая половина звезды — неполная оценка, правая — целая.</p></div>
        <label className="work-field">Текст отзыва<textarea rows={7} maxLength={limits.text} value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} /></label>
        <label className="work-field">Фотографии ({draft.photos.length}/{limits.photos}), JPG, PNG, WebP · до {Math.floor(limits.photoBytes / 1024 ** 2)} МБ<input className="work-file" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event => { void files(event.target.files, 'photo'); event.target.value = '' }} /></label>
        <div className="grid gap-3">{draft.photos.map((asset, index) => <div key={asset.id} className="space-y-2">
          <MediaPreview id={draft.id} asset={asset} local={locals[asset.id]} />
          <div className="flex flex-wrap gap-2"><button type="button" className="work-button" disabled={index === 0} aria-label={`Переместить фото ${index + 1} выше`} onClick={() => move(index, -1)}>↑</button><button type="button" className="work-button" disabled={index === draft.photos.length - 1} aria-label={`Переместить фото ${index + 1} ниже`} onClick={() => move(index, 1)}>↓</button><button type="button" className="work-button work-danger" onClick={() => remove(asset)}>Удалить фото {index + 1}</button></div>
        </div>)}</div>
        <label className="work-field">{draft.video ? 'Заменить видео' : 'Видеоотзыв'}, MP4/MOV · до {Math.floor(limits.videoBytes / 1024 ** 2)} МБ<input className="work-file" type="file" accept="video/mp4,video/quicktime,.mov,.mp4" onChange={event => { void files(event.target.files, 'video'); event.target.value = '' }} /></label>
        {draft.video && <div className="space-y-2"><MediaPreview key={draft.video.id} id={draft.id} asset={draft.video} local={locals[draft.video.id]} /><button type="button" className="work-button work-danger" onClick={() => remove(draft.video!)}>Удалить видео</button></div>}
        <p className="admin-muted text-sm">Добавьте хотя бы текст, фото или видео. На карточке будет логотип выбранного сервиса.</p>
      </fieldset>
      {upload && <div role="status"><p>{upload.file}: {upload.progress < 100 ? `${upload.progress}%` : 'Проверяем файл на сервере…'}</p><progress className="w-full" value={upload.progress} max={100} /><button type="button" className="work-button" onClick={() => controller.current?.abort()}>Отменить загрузку</button></div>}
      {error && <p role="alert" className="work-error">{error}</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" className="work-button" disabled={busy || !!upload || !valid}>Сохранить без публикации</button><button type="button" className="work-button admin-action" disabled={busy || !!upload || !valid} onClick={() => setPreview(true)}>Предпросмотр и публикация</button></div>
    </form>
    {preview && <WorkDialog title="Предпросмотр публикации" onCancel={() => { if (!busy) setPreview(false) }}>
      <ReviewPreview review={previewReview} locals={locals} />
      {error && <p role="alert" className="work-error">{error}</p>}
      <button className="work-button" disabled={busy} onClick={() => setPreview(false)}>Закрыть</button>{' '}
      <button className="work-button admin-action" disabled={busy || !!upload || !valid} onClick={() => void save('published')}>Подтвердить публикацию</button>
    </WorkDialog>}
    {cancel && <WorkDialog title="Отменить изменения?" onCancel={() => setCancel(false)}><p>Несохранённые изменения и новые медиа будут удалены.</p><button className="work-button" onClick={() => setCancel(false)}>Продолжить редактирование</button>{' '}<button className="work-button work-danger" onClick={onClose}>Отменить изменения</button></WorkDialog>}
  </section>
}
