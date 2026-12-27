import { HelpHeading } from '../help/HelpHeading'
import { VideoEditor } from '../VideoEditor'
import { useAdminImage } from '../useAdminImage'
import { EditImageButton } from '../ImageEditor'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createRequestId } from '../../../shared/api/createRequestId'
import type { AdminBranch } from '../../../../../shared/contacts.mjs'
import type { StoredReview } from '../../../../../shared/reviews'
import type { ReviewLimits, ReviewMedia } from '../../../../../shared/review-media'
import { ReviewCard, ReviewStars, ReviewVideoPlayer, pinnedFirst, reviewCard } from '../../reviews'
import { listBranches } from '../contacts/api'
import { list } from '../content'
import { MediaField, UploadProgress } from '../MediaControls'
import type { Specialist } from '../specialists/api'
import { useEditorBack, type Props } from '../useEditorBack'
import { useConfirmation } from '../useConfirmation'
import { Arrows } from '../ContentControls'
import { AdminDialog } from '../AdminDialog'
import {
  discardMedia, getReviewLimits, listReviews, removeReview, saveReview, setReviewPin, toggleReviewStatus,
  uploadPhoto, useReviewMedia, type ReviewDraft,
} from './api'

type Choice = { id: string; title: string; status: string }
type Choices = { serviceIds: Choice[]; specialistIds: Choice[] }
const message = (error: unknown) => error instanceof Error ? error.message : 'Не удалось обновить отзыв. Попробуйте ещё раз.'

function reviewSourceLabel(review: StoredReview) {
  if (review.fromClinicSite) return 'Сайт клиники'
  if (review.source === 'manual') return 'Добавлен вручную'
  const platform = review.source === 'yandex' ? 'Яндекс' : '2ГИС'
  return review.sourceId === 'manual' ? 'Добавлен вручную · ' + platform : 'Получен с площадки · ' + platform
}

export function ReviewsAdmin({ goHome, registerBack }: Props) {
  const [rows, setRows] = useState<StoredReview[]>()
  const [contacts, setContacts] = useState<AdminBranch[]>([])
  const [choices, setChoices] = useState<Choices>({ serviceIds: [], specialistIds: [] })
  const [limits, setLimits] = useState<ReviewLimits>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState<ReviewDraft>()
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<StoredReview>()
  useEffect(() => {
    if (busy) return registerBack(() => {})
  }, [busy, registerBack])
  const confirm = useConfirmation()
  useEffect(() => {
    const controller = new AbortController()
    void Promise.all([
      listReviews(controller.signal),
      listBranches(controller.signal),
      getReviewLimits(controller.signal),
      list<Choice>('services', controller.signal),
      list<Specialist>('specialists', controller.signal),
    ]).then(([reviews, branches, config, services, people]) => {
      if (controller.signal.aborted) return
      setRows(reviews); setContacts(branches); setLimits(config); setError('')
      setChoices({ serviceIds: services, specialistIds: people.map(p => ({
        id: p.id, title: p.surname + ' ' + p.given, status: p.status,
      })) })
    })
      .catch(failure => { if (!controller.signal.aborted) setError(message(failure)) })
    return () => controller.abort()
  }, [attempt])

  function add() {
    const id = createRequestId()
    if (!id) {
      setError('Не удалось создать отзыв. Откройте панель в обновлённом браузере.')
      return
    }
    setEditing({ id, revision: null, status: 'pending', branch: '', branchId: null, source: 'manual', sourceId: 'manual',
      author: 'Отзыв пациента', date: new Date().toISOString().slice(0, 10),
      rating: 0, text: '', photos: [], serviceIds: [], specialistIds: [] })
  }

  async function act(review: StoredReview, action: 'status' | 'remove' | number | null = 'status') {
    if (busy) return
    setBusy(true); setError('')
    try {
      if (action === 'remove') {
        await removeReview(review)
        setRows(previous => previous?.filter(item => item.id !== review.id))
      } else {
        const updated = action === 'status' ? await toggleReviewStatus(review) : await setReviewPin(review, action)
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
  const occupied = new Set(rows?.map(review => review.pinPosition))
  if (editing && limits) return <ReviewEditor key={editing.id} initial={editing} choices={choices} contacts={contacts} limits={limits} onClose={closeEditor} onSave={saved} registerBack={registerBack} />
  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={goHome}>← Назад</button>
    <HelpHeading><h1>Отзывы</h1></HelpHeading>
    {error && <p role="alert">
      {error}
      {!rows && <button className="work-button" onClick={() => { setError(''); setAttempt(value => value + 1) }}>Обновить список</button>}
    </p>}
    {!rows && !error && <p role="status">Загружаем отзывы…</p>}
    {rows && limits && <button className="work-button admin-action" disabled={busy} onClick={add}>Добавить отзыв</button>}
    {rows?.length === 0 && <p className="admin-muted">Отзывов пока нет.</p>}
    {rows?.slice().sort(pinnedFirst).map(review => <article key={review.id} className="admin-item space-y-3">
      <h2 className="font-medium">{review.isDemo && <strong>Тестовый отзыв · </strong>}{review.author}{review.branch && ' · ' + review.branch}</h2>
      <ReviewStars rating={review.rating} />
      <p className="admin-muted text-sm">{review.status === 'published' ? 'Опубликован' : 'Не опубликован'} · {reviewSourceLabel(review)}</p>
      <p className="line-clamp-3 whitespace-pre-wrap wrap-anywhere">{review.text || 'Отзыв с фото или видео'}</p>
      <div className="flex flex-wrap gap-2">
        {review.status === 'published' && <label className="flex items-center gap-2">Закрепить
          <select className="work-button" disabled={busy} value={review.pinPosition ?? ''}
            onChange={event => void act(review, Number(event.target.value) || null)}>
            <option value="">{review.pinPosition ? 'Открепить' : 'Не закреплён'}</option>
            {[1, 2, 3].map(position => {
              const taken = occupied.has(position) && review.pinPosition !== position
              return <option key={position} value={position} disabled={taken}>{position}-е место{taken && ' (занято)'}</option>
            })}
          </select>
        </label>}
        <button className="work-button" disabled={busy} onClick={() => setEditing(review)}>
          {review.sourceId === 'manual' ? 'Редактировать' : 'Услуги и специалисты'}
        </button>
        <button className="work-button" disabled={busy} onClick={() => setPreview(review)}>Предпросмотр</button>
        <button className="work-button" disabled={busy} onClick={() => { if (review.status === 'published') confirm({ title: 'Снять отзыв с публикации?', label: 'Снять с публикации', accept: () => void act(review) }); else setPreview(review) }}>{review.status === 'published' ? 'Снять с публикации' : 'Опубликовать'}</button>
        <button className="work-button work-danger" disabled={busy} onClick={() => confirm({
          title: 'Удалить отзыв вместе с фото и видео?', accept: () => void act(review, 'remove'),
        })}>Удалить</button>
      </div>
    </article>)}
    {preview && <AdminDialog help="reviews" title="Предпросмотр отзыва" onCancel={() => { if (!busy) setPreview(undefined) }}>
      <ReviewPreview review={preview} />
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2"><button className="work-button" disabled={busy} onClick={() => setPreview(undefined)}>Закрыть</button>
        {preview.status !== 'published' && <button className="work-button admin-action" disabled={busy} onClick={() => void act(preview)}>Подтвердить публикацию</button>}</div>
    </AdminDialog>}
  </section>
}

function MediaPreview({ asset, local, edit, maxBytes, index = 0, count = 1, video = false }: {
  index?: number; count?: number; video?: boolean
  asset: ReviewMedia; local?: string; edit?: (file: File) => void; maxBytes?: number
}) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const media = useReviewMedia(asset, local, attempt)

  if (failed || media?.error) return <p role="alert">
    {media?.error || 'Не удалось открыть фото или видео отзыва.'}{' '}
    <button type="button" className="work-button" onClick={() => {
      setFailed(false)
      setAttempt(value => value + 1)
    }}>Повторить</button>
  </p>
  if (!media?.src) return <p role="status">Загружаем предпросмотр…</p>
  return asset.kind === 'photo'
    ? <>
        <img className="review-admin-photo" src={media.src} alt="Фото отзыва" onError={() => setFailed(true)} />
        {edit && <EditImageButton placement={{ kind: 'review', index, count, video }} src={media.src} change={edit} maxBytes={maxBytes} />}
      </>
    : <ReviewVideoPlayer cover={asset.cover} src={media.src} onError={() => setFailed(true)} />
}

function ReviewPreview({ review, locals = {} }: { review: StoredReview; locals?: Record<string, string> }) {
  const poster = useAdminImage(review.videoCoverId ? '/v1/media/'+review.videoCoverId+'/image' : undefined)
  return <ReviewCard review={reviewCard(review, true)} full pinned={!!review.pinPosition}
    renderMedia={asset => <MediaPreview key={asset.id} asset={asset.kind === 'video' ? {...asset,cover:poster?.src} : asset} local={locals[asset.id]} />} />
}

function ReviewEditor({ initial, choices, contacts, limits, onClose, onSave, registerBack }: {
  initial: ReviewDraft; choices: Choices; contacts: AdminBranch[]; limits: ReviewLimits; onClose: () => void; onSave: (review: StoredReview) => void; registerBack: Props['registerBack']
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
  const dirty = draft !== initial
  const published = initial.status === 'published'
  const close = useEditorBack({ registerBack, goHome: onClose }, dirty, busy || !!upload)
  useEffect(() => {
    mounted.current = true
    const stagedAssets = staged.current
    const localUrls = localRefs.current
    return () => {
      mounted.current = false
      controller.current?.abort()
      Object.values(localUrls).forEach(URL.revokeObjectURL)
      for (const id of stagedAssets) void discardMedia(id).catch(() => {})
    }
  }, [])

  async function files(selected: File[], replace?: ReviewMedia) {
    if (upload || busy) return
    if (!replace && draft.photos.length + selected.length > limits.photos) { setError(`Не больше ${limits.photos} фотографий.`); return }
    setError('')
    const abort = new AbortController()
    controller.current = abort
    for (const file of selected) {
      if (abort.signal.aborted) break
      try {
        const max = limits.photoBytes
        if (!file.size || file.size > max) throw new Error(`«${file.name}»: файл пуст или больше ${Math.floor(max / 1024 ** 2)} МБ.`)
        setUpload({ file: file.name, progress: 0 })
        const asset = await uploadPhoto(file, abort.signal, progress => { if (mounted.current) setUpload({ file: file.name, progress }) })
        if (!mounted.current || abort.signal.aborted) { void discardMedia(asset.id).catch(() => {}); break }
        staged.current.add(asset.id)
        const url = URL.createObjectURL(file)
        localRefs.current[asset.id] = url
        setLocals({ ...localRefs.current })
          setDraft(previous => ({
            ...previous,
            photos: replace ? previous.photos.map(photo => photo.id === replace.id ? asset : photo) : [...previous.photos, asset],
          }))
          if (replace) release(replace)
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
    release(asset)
  }
  function release(asset: ReviewMedia) {
    if (localRefs.current[asset.id]) {
      URL.revokeObjectURL(localRefs.current[asset.id])
      delete localRefs.current[asset.id]
      setLocals({ ...localRefs.current })
    }
    if (staged.current.has(asset.id)) {
      void discardMedia(asset.id).then(() => staged.current.delete(asset.id)).catch(() => {})
    }
  }
  function move(index: number, direction: number) {
    const photos = [...draft.photos]
    ;[photos[index], photos[index + direction]] = [photos[index + direction], photos[index]]
    setDraft(previous => ({ ...previous, photos }))
  }
  const manual = draft.sourceId === 'manual'
  const valid = !!draft.author.trim() && !!draft.date && draft.rating >= 1 && draft.rating <= 5 && !!(draft.text.trim() || draft.photos.length || draft.video)
  const previewReview: StoredReview = { ...draft, revision: draft.revision ?? '', status: 'pending',
    branch: contacts.find(item => item.id === draft.branchId)?.address ?? '' }
  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy || !!upload} onClick={close}>← Назад</button>
    <HelpHeading><h1>{initial.revision ? 'Редактировать отзыв' : 'Новый отзыв'}</h1></HelpHeading>
    {draft.isDemo && <p>Тестовый отзыв. Выберите одну услугу. Выбрать специалиста или площадку нельзя.</p>}
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(published ? 'published' : 'pending') }}>
      <fieldset disabled={busy || !!upload} className="grid min-w-0 gap-3">
        {(['serviceIds', 'specialistIds'] as const).filter(key => !draft.isDemo || key === 'serviceIds').map(key => (
          <details key={key} className="admin-fold">
            <summary className="cursor-pointer">{key === 'serviceIds' ? 'Услуги' : 'Специалисты'} · выбрано {draft[key].length}</summary>
            {choices[key].filter(item => item.status === 'published' || draft[key].includes(item.id)).map(item => (
              <label key={item.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input type={draft.isDemo ? 'radio' : 'checkbox'} name={key} checked={draft[key].includes(item.id)} onChange={event => {
                  const ids = event.currentTarget.checked ? [...draft[key], item.id] : draft[key].filter(id => id !== item.id)
                  setDraft({ ...draft, [key]: draft.isDemo ? [item.id] : ids })
                }} />
                {item.title}
              </label>
            ))}
          </details>
        ))}
        {manual ? <>
        <label className="work-field">Автор *<input required maxLength={200} value={draft.author} onChange={event => setDraft({ ...draft, author: event.target.value })} /></label>
        <label className="work-field">Дата отзыва *<input required type="date" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} /></label>
        <label className="work-field">Филиал<select value={draft.branchId ?? ''} onChange={event => setDraft({ ...draft, branchId: event.target.value || null })}>
          <option value="">Филиал не указан</option>
          {contacts.filter(c => c.status === 'published' || c.id === draft.branchId).map(c => <option key={c.id} value={c.id}>{c.address}</option>)}
        </select></label>
        <label className="work-field">Источник отзыва<select disabled={draft.isDemo || draft.fromClinicSite} value={draft.source} onChange={event => setDraft({ ...draft, source: event.target.value as ReviewDraft['source'] })}><option value="manual">{draft.fromClinicSite ? 'Сайт клиники' : 'Не указан'}</option><option value="yandex">Яндекс</option><option value="2gis">2ГИС</option></select></label>
        <div><p className="mb-1 text-sm">Количество звёзд *</p><ReviewStars rating={draft.rating} onChange={rating => setDraft({ ...draft, rating })} /><p className="admin-muted text-sm">Для оценки 4,5 нажмите левую половину пятой звезды, для 5 — правую.</p></div>
        <label className="work-field">Текст отзыва<textarea rows={7} maxLength={limits.text} value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} /></label>
        <MediaField placement={{ kind: 'review', count: draft.photos.length, index: 0, video: !!draft.video }}
          label={`Фотографии (${draft.photos.length}/${limits.photos})`} multiple
          maxBytes={limits.photoBytes} onFiles={selected => void files(selected)} />
        <div className="grid gap-3">{draft.photos.map((asset, index) => <div key={asset.id} className="space-y-2">
          <MediaPreview index={index} count={draft.photos.length} video={!!draft.video} asset={asset} local={locals[asset.id]} maxBytes={limits.photoBytes}
            edit={file => void files([file], asset)} />
          <div className="flex flex-wrap gap-2"><Arrows label={`Фото ${index + 1}`} count={draft.photos.length} index={index} move={target => move(index, target - index)} /><button type="button" className="work-button work-danger" onClick={() => remove(asset)}>Удалить фото {index + 1}</button></div>
        </div>)}</div>
        <h2>Видеоотзыв</h2>
        <VideoEditor editor={'review:'+(initial.revision ? initial.id : 'new')} setBusy={setBusy} maxBytes={limits.videoBytes}
          value={{assetId:draft.video?.vk ? undefined : draft.video?.id,vk:draft.video?.vk,coverId:draft.videoCoverId}}
          change={({ assetId, vk, coverId }) => setDraft(prev => ({ ...prev,
            videoCoverId:assetId || vk ? coverId ?? null : null,
            video:assetId || vk ? { kind:'video', id:assetId ?? prev.id, vk, url:vk ?? '' } : undefined,
          }))} />
        <p className="admin-muted text-sm">Добавьте текст, фото или видео. Если выбрать Яндекс или 2ГИС, на карточке появится логотип.</p>
        </> : <ReviewPreview review={previewReview} />}
      </fieldset>
      {upload && <UploadProgress {...upload} cancel={() => controller.current?.abort()} />}
      {error && <p role="alert">{error}</p>}
      <div className="admin-actions">
        <button type="submit" className="work-button admin-action" disabled={busy || !!upload || !dirty || (manual && !valid)}>
          Сохранить
        </button>
        {manual && <button type="button" className="work-button" disabled={busy || !!upload || !valid} onClick={event => {
          event.currentTarget.form?.querySelector('video')?.pause()
          setPreview(true)
        }}>
          {published ? 'Предпросмотр' : 'Предпросмотр и публикация'}
        </button>}
      </div>
    </form>
    {preview && <AdminDialog help="reviews" title="Предпросмотр публикации" onCancel={() => { if (!busy) setPreview(false) }}>
      <ReviewPreview review={previewReview} locals={locals} />
      {error && <p role="alert">{error}</p>}
      <button className="work-button" disabled={busy} onClick={() => setPreview(false)}>Закрыть</button>{' '}
      {!published && <button className="work-button admin-action" disabled={busy || !!upload || !valid} onClick={() => void save('published')}>Подтвердить публикацию</button>}
    </AdminDialog>}
  </section>
}
