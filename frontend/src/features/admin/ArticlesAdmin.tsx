import { HelpHeading } from './help/HelpHeading'
import type { Placement } from './photoPreview'
import { EditImageButton } from './ImageEditor'
import { useEffect, useState } from 'react'
import type { Section } from '../articles'
import { adminRequest } from './api'
import { list, states, write, type Version } from './content'
import { Actions, AdminItem } from './ContentControls'
import { useMediaUpload } from './useMediaUpload'
import { MediaField, UploadProgress } from './MediaControls'
import { useAdminImage } from './useAdminImage'
import { useEditorBack, type Props } from './useEditorBack'
import { LinkedContent, type LinkOption } from './LinkedContent'
import { ArticleSections } from './ArticleSections'
import type { Specialist } from './specialists/api'

type Row = Omit<Version,'position'> & { published: string; pinned: boolean; upcoming: boolean }
type Images = { imageId: string | null; coverId: string | null; previewId: string | null; videoAssetId: string | null }
type Publication = Row & Images & { serviceIds: string[]; authorId: string | null; description: string; sections: Section[] }


function ImagePreview({ id, label, change, placement }: { placement: Placement; id: string; label: string; change: (file: File) => void }) {
  const image = useAdminImage('/v1/media/' + id + '/image')
  if (image?.error) return <p role="alert">{image.error}</p>
  return image?.src && <>
    <img className="review-admin-photo" src={image.src} alt={label} />
    <EditImageButton placement={placement} src={image.src} originalPath={`/v1/media/${id}/original`} change={change} />
  </>
}

const emptySection: Section = { title: '', blocks: [{kind:'text', text:''}] }
const message = (e: unknown) => e instanceof Error ? e.message : 'Не удалось сохранить публикацию.'
function status(item: Row) {
  const state = item.status === 'published' && item.upcoming ? 'Запланировано' : states[item.status]
  return [item.published.split('-').reverse().join('.'),state,item.pinned && 'Закреплено'].filter(Boolean).join(' · ')
}

export default function ArticlesAdmin({ goHome, registerBack }: Props) {
  const [rows, setRows] = useState<Row[]>()
  const [services, setServices] = useState<LinkOption[]>([])
  const [authors, setAuthors] = useState<Specialist[]>([])
  const [editor, edit] = useState<{ initial?: Publication }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, reload] = useState(0)

  useEffect(() => {
    if (editor) return
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([list<Row>('articles',signal),list<Specialist>('specialists',signal),list<LinkOption>('services',signal)])
      .then(([items,people,options]) => { if (!signal.aborted) { setRows(items); setAuthors(people); setServices(options) } })
      .catch(e => { if (!signal.aborted) setError(message(e)) })
    return () => controller.abort()
  }, [editor, version])

  async function open(id: string) {
    setBusy(true)
    setError('')
    try { edit({initial:await (await adminRequest('/v1/articles/'+id)).json()}) }
    catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  if (editor) return <Editor initial={editor.initial} authors={authors} services={services} registerBack={registerBack}
    goHome={() => { setRows(undefined); setError(''); edit(undefined) }} />

  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={goHome}>← Назад</button>
    <HelpHeading><h1>Статьи и новости</h1></HelpHeading>
    {error && <div role="alert">{error}
      <button className="work-button" onClick={() => {setError('');reload(v => v+1)}}>Обновить</button>
    </div>}
    {!rows && !error && <p role="status">Загрузка…</p>}
    {rows && <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <button className="work-button admin-action" onClick={() => edit({})}>Добавить публикацию</button>
      {!rows.length && <p className="admin-muted">Публикаций пока нет.</p>}
      {rows.map(item => <AdminItem key={item.id} title={item.title} description={status(item)}
        edit={() => void open(item.id)} />)}
    </fieldset>}
  </section>
}

function Editor({initial,authors,services,...props}: Props & {initial?: Publication; authors: Specialist[]; services: LinkOption[]}) {
  const [saved,setSaved] = useState(initial)
  const [sections,setSections] = useState(() => initial?.sections ?? [emptySection])
  const [files,setFiles] = useState<Images>({
    imageId:initial?.imageId ?? null,coverId:initial?.coverId ?? null,
    videoAssetId:initial?.videoAssetId ?? null,previewId:initial?.previewId ?? null,
  })
  const [preview,setPreview] = useState('')
  const media = useMediaUpload()
  const [upload, setUpload] = useState<keyof Images>()
  const [fileError,setFileError] = useState<{ field: keyof Images; message: string }>()
  const [busy,setBusy] = useState(false)
  const [dirty,setDirty] = useState(false)
  const [error,setError] = useState('')
  const back = useEditorBack(props,dirty,busy)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  async function attach(field: keyof Images, file?: File) {
    if (busy) return
    const video = field === 'videoAssetId'
    setFileError(undefined)
    setError('')
    let id: string | null = null
    if (file) {
      setBusy(true)
      setUpload(field)
      try {
        id = (await media.upload(file, video ? 'video' : 'article')).assetId
      } catch (error) {
        setFileError({ field, message: message(error) })
        return
      } finally {
        setUpload(undefined)
        setBusy(false)
      }
    }
    if (video) setPreview('')
    setFiles({...files, [field]: id, ...(video && !id ? {previewId:null} : {})})
    setDirty(true)
  }

  function mediaField(field: keyof Images, label: string) {
    const placement: Placement = field === 'imageId' ? {
      kind: 'article', fallback: !files.coverId, videoFallback: !!files.videoAssetId && !files.previewId,
    } : { kind: field === 'coverId' ? 'cover' : 'still' }
    const video = field === 'videoAssetId'
    const id = files[field]
    return <fieldset disabled={busy} className="grid min-w-0 gap-2">
      <MediaField placement={placement} label={label} video={video} disabled={busy}
        onFiles={([file]) => void attach(field,file)} />
      {upload === field && media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
      {fileError?.field === field && <p role="alert">{fileError.message}</p>}
      {id && <>
        {!video ? <ImagePreview placement={placement} id={id} label={label} change={file => void attach(field, file)} /> : preview
          ? <video className="review-admin-video" controls playsInline preload="metadata" src={preview} onError={() => setPreview('')} />
          : <button type="button" className="work-button" disabled={busy} onClick={() => void run(async () => {
            const response = await adminRequest('/v1/media/'+id+'/access',{method:'POST'})
            setPreview((await response.json()).url)
          })}>Открыть видео для предпросмотра</button>}
        <button type="button" className="work-button work-danger justify-self-start" disabled={busy}
          onClick={() => void attach(field)}>Удалить {video ? 'видео' : 'фото'}</button>
      </>}
    </fieldset>
  }

  async function submit(form: FormData) {
    const next = await write<Publication>('articles',saved,{
      title:form.get('title'),description:form.get('description'),published:form.get('published'),
      serviceIds:form.getAll('services'),pinned:form.has('pinned'),authorId:form.get('authorId') || null,...files,sections,
    })
    setSaved(next)
    setSections(next.sections)
    setDirty(false)
  }

  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
    <HelpHeading><h1>{saved ? 'Редактировать публикацию' : 'Новая публикация'}</h1></HelpHeading>
    <form className="grid min-w-0 gap-3" onSubmit={event => {
      event.preventDefault()
      if (busy) return
      const fields = new FormData(event.currentTarget)
      void run(() => submit(fields))
    }} onChange={() => setDirty(true)}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <label className="work-field">Заголовок<input name="title" required maxLength={500} defaultValue={initial?.title} /></label>
        <label className="work-field">Краткий анонс<textarea name="description" rows={3} required maxLength={2000} defaultValue={initial?.description} /></label>
        <label className="work-field">Дата публикации
          <input type="date" name="published" required defaultValue={initial?.published ?? new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Ulyanovsk'})} />
        </label>
        <label className="work-field">Автор
          <select name="authorId" defaultValue={initial?.authorId ?? ''}>
            <option value="">Без автора</option>
            {authors.filter(person => person.status === 'published' || person.id === initial?.authorId).map(person =>
              <option key={person.id} value={person.id}>{person.surname} {person.given}{person.status !== 'published' && ' (скрыт)'}</option>)}
          </select>
        </label>
        <LinkedContent title="Связанные услуги" name="services" items={services} ids={initial?.serviceIds ?? []} />
        <label className="flex items-center gap-2"><input type="checkbox" name="pinned" defaultChecked={initial?.pinned} />Закрепить публикацию</label>
        <p className="admin-muted text-sm">После публикации заменит предыдущую закреплённую запись.</p>
      </fieldset>
      {mediaField('imageId', 'Изображение карточки')}
      {mediaField('coverId', 'Обложка (необязательно)')}
      <p className="admin-muted text-sm">Без обложки используется изображение карточки.</p>
      <details className="admin-fold">
        <summary>Видео публикации{files.videoAssetId && ' ✓'}</summary>
        <div>
          {mediaField('videoAssetId', files.videoAssetId ? 'Заменить видео' : 'Выбрать видео')}
          {files.videoAssetId && mediaField('previewId', 'Превью видео (необязательно)')}
        </div>
      </details>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <ArticleSections revision={saved?.revision} setBusy={setBusy} value={sections} change={items => {setSections(items);setDirty(true)}} />
        <button className="work-button" type="button" onClick={() => {
          setSections([...sections,emptySection])
          setDirty(true)
        }}>Добавить раздел</button>
        <Actions saved={saved} dirty={dirty}
          publish={() => void run(async () => {
            if (saved) setSaved(await write('articles',saved,{status:saved.status === 'published' ? 'hidden' : 'published'},true))
          })}
          remove={saved ? () => void run(async () => {await write('articles',saved);props.goHome()}) : undefined} />
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}
    {!upload && <p role="status">{busy ? 'Подождите…' : saved && !dirty ? status(saved) : ''}</p>}
  </section>
}
