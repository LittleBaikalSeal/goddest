import { HelpHeading } from '../help/HelpHeading'
import { vkVideo } from '../../../../../shared/vk-video.mjs'
import { useCallback, useEffect, useState } from 'react'
import { DiplomaEditor } from './DiplomaEditor'
import { PortraitEditor } from './PortraitEditor'
import { adminRequest } from '../api'
import { listBranches } from '../contacts/api'
import { useEditorBack, type Props } from '../useEditorBack'
import { useConfirmation } from '../useConfirmation'
import { AdminDialog } from '../AdminDialog'
import { Actions, AdminItem } from '../ContentControls'
import { useMediaUpload } from '../useMediaUpload'
import { MediaField, UploadProgress } from '../MediaControls'
import { useAdminImage } from '../useAdminImage'
import { list, write } from '../content'
import type { Fields, Specialist, Tag } from './api'

type Branch = { id: string; address: string }
const labels = { draft:'Черновик',published:'Опубликован',hidden:'Скрыт' }
const empty: Fields = {
  surname:'', given:'', description:'', position:0, portraitId:null, videoAssetId:null, vkVideo:null,
  isDoctor:false, practiceStartYear:null, diplomaIds:[],
  portraitPlacements:{}, portraitWidth:2, faceCenter:50, homePortrait:null, specializationIds:[], branchIds:[],
}
const message = (e: unknown) => e instanceof Error ? e.message : 'Не удалось сохранить.'

export default function SpecialistsAdmin({goHome,registerBack}: Props) {
  const [people,setPeople] = useState<Specialist[]>()
  const [branches,setBranches] = useState<Branch[]>([])
  const [tags,setTags] = useState<Tag[]>([])
  const [editing,edit] = useState<Specialist | 'new'>()
  const [tagEditor, setTagEditor] = useState<Tag | 'new'>()
  const [version,reload] = useState(0)
  const [error,setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const {signal} = controller
    void Promise.all([list<Specialist>('specialists',signal),list<Tag>('specializations',signal),listBranches(signal)])
      .then(([rows,choices,locations]) => {
        if (signal.aborted) return
        setPeople(rows)
        setTags(choices)
        setBranches(locations)
      }).catch(e => { if (!signal.aborted) setError(message(e)) })
    return () => controller.abort()
  },[version])
  const close = useCallback(() => {
    setTagEditor(undefined)
    edit(undefined)
    setPeople(undefined)
    setError('')
    reload(n=>n+1)
  },[])
  if (editing) return <Editor people={people ?? []} initial={editing==='new' ? undefined : editing} tags={tags} branches={branches}
    goHome={close} registerBack={registerBack} />
  return <section className="admin-card admin-panel">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <HelpHeading><h1>Специалисты</h1></HelpHeading>
    {error ? <div role="alert">{error} <button className="work-button" onClick={close}>Повторить</button></div>
      : !people ? <p role="status">Загружаем…</p> : <>
        <button className="work-button admin-action" onClick={()=>edit('new')}>Добавить специалиста</button>
        <details className="admin-fold">
          <summary className="cursor-pointer">Специализации</summary>
          <div>
            <button className="work-button" onClick={() => setTagEditor('new')}>Добавить специализацию</button>
            {tags.map(tag => <button key={tag.id} className="work-button" onClick={() => setTagEditor(tag)}>{tag.title}</button>)}
          </div>
        </details>
        {tagEditor && <TagForm tag={tagEditor === 'new' ? undefined : tagEditor}
          registerBack={registerBack} goHome={() => setTagEditor(undefined)} refresh={close} />}
        {!people.length && <p className="admin-muted">Специалистов пока нет.</p>}
        {people.map(p => <AdminItem key={p.id} title={p.surname + ' ' + p.given}
          description={[labels[p.status], ...p.tags].join(' · ')} edit={() => edit(p)} />)}
      </>}
  </section>
}

function TagForm({tag,refresh,...props}: Props & {tag?:Tag; refresh:()=>void}) {
  const confirm = useConfirmation()
  const [title,setTitle] = useState(tag?.title ?? '')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function submit(remove=false) {
    setBusy(true)
    try {
      await write('specializations',tag,remove ? undefined : {title,position:tag?.position ?? 0})
      refresh()
    } catch (e) { setError(message(e)) }
    finally { setBusy(false) }
  }
  const dirty = title !== (tag?.title ?? '')
  const back = useEditorBack(props, dirty, busy)
  return <AdminDialog help="specialists" title={tag ? 'Специализация' : 'Новая специализация'} onCancel={back}>
    <form className="admin-actions" onSubmit={e => { e.preventDefault(); void submit() }}>
      <label className="work-field">Название
        <input required disabled={busy} maxLength={200} value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      <button disabled={busy || !dirty} className="work-button admin-action">Сохранить</button>
      {tag && <button type="button" disabled={busy || dirty} className="work-button work-danger"
        onClick={() => confirm({ title: 'Удалить «' + tag.title + '»?', accept: () => void submit(true) })}>Удалить</button>}
      <button type="button" className="work-button" disabled={busy} onClick={back}>Отмена</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </AdminDialog>
}

function Editor({people,initial,goHome,registerBack,tags,branches}: Props & {people:Specialist[]; initial?:Specialist; tags:Tag[]; branches:Branch[]}) {
  const [saved,setSaved] = useState(initial)
  const [data,setData] = useState<Fields>(() => initial
    ? Object.fromEntries(Object.keys(empty).map(k=>[k,initial[k as keyof Fields]])) as Fields : empty)
  const [dirty,setDirty] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [preview,setPreview] = useState('')
  const [positioning,setPositioning] = useState(false)
  const media = useMediaUpload()
  const image = useAdminImage(data.portraitId ? '/v1/media/'+data.portraitId+'/portrait' : undefined)
  const back = useEditorBack({ registerBack, goHome }, dirty, busy)
  function change(patch: Partial<Fields>) {
    setData(prev=>({...prev,...patch}))
    setDirty(true)
    setNotice('')
    setError('')
  }
  async function run(action:()=>Promise<void>) {
    if (busy) return
    setBusy(true)
    setNotice('')
    setError('')
    try { await action() }
    catch (e) { setNotice(''); setError(e instanceof Error && e.name === 'AbortError' ? 'Загрузка отменена.' : message(e)) }
    finally { setBusy(false) }
  }
  function attach(file: File | undefined, purpose:'video'|'portrait') {
    if (!file) return
    void run(async()=>{
      const { assetId: id } = await media.upload(file, purpose)
      if (purpose === 'video') setPreview('')
      change(purpose === 'video' ? { videoAssetId: id, vkVideo: null } : { portraitId: id, portraitPlacements: {} })
      setNotice('Файл готов. Сохраните изменения.')
    })
  }
  function attachDiplomas(files: File[]) {
    void run(async()=>{
      const ids = new Set(data.diplomaIds)
      if (ids.size + files.length > 100) throw new Error('В карточке может быть до 100 дипломов.')
      for (const file of files) {
        const { assetId } = await media.upload(file, 'card')
        ids.add(assetId)
        change({ diplomaIds: [...ids] })
      }
      setNotice('Дипломы загружены. Сохраните изменения.')
    })
  }
  function toggle(field:'specializationIds'|'branchIds',id:string) {
    const ids = data[field]
    change({[field]:ids.includes(id)?ids.filter(value=>value!==id):[...ids,id]})
  }
  return <section className="admin-card admin-panel">
    <button disabled={busy} className="work-button" onClick={back}>← Назад</button>
    <HelpHeading><h1>{saved ? saved.surname+' '+saved.given : 'Новый специалист'}</h1></HelpHeading>
    {saved && <p className="admin-muted">{labels[saved.status]}</p>}
    <form onSubmit={e=>{
      e.preventDefault()
      void run(async()=>{
        const row = await write('specialists',saved,data)
        setSaved(row)
        setDirty(false)
        setNotice('Карточка сохранена.')
      })
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <label className="work-field">Фамилия<input required maxLength={200} value={data.surname} onChange={e=>change({surname:e.target.value})} /></label>
        <label className="work-field">Имя и отчество<input required maxLength={200} value={data.given} onChange={e=>change({given:e.target.value})} /></label>
        <label className="work-field">Описание<textarea maxLength={10000} value={data.description} onChange={e=>change({description:e.target.value})} /></label>
        <label className="work-field">Порядок показа<input required type="number" min={0} max={99999} value={data.position} onChange={e=>change({position:Number(e.target.value)})} /></label>
        <label className="work-field">Год начала практики
          <input type="number" min={1900} max={new Date().getFullYear()} value={data.practiceStartYear ?? ''}
            onChange={e=>change({practiceStartYear:e.target.value ? Number(e.target.value) : null})} />
        </label>
        {saved?.practiceSource && saved.practiceStartYear === data.practiceStartYear &&
          <p className="admin-muted wrap-anywhere">Год указан приблизительно. {saved.practiceSource}</p>}
        <label><input type="checkbox" checked={data.isDoctor} onChange={e=>change({isDoctor:e.target.checked})} /> Врач</label>
        <p className="admin-muted">Видеовизитка отображается только у врачей.</p>
        <fieldset className="grid gap-2"><legend>Должности и специализации</legend>
          {tags.map(t=><label key={t.id}><input type="checkbox" checked={data.specializationIds.includes(t.id)}
            onChange={()=>toggle('specializationIds',t.id)} /> {t.title}</label>)}
          {!tags.length && <p className="admin-muted">Добавьте специализации в списке специалистов.</p>}
        </fieldset>
        <fieldset className="grid gap-2"><legend>Филиалы</legend>
          {branches.map(b=><label key={b.id}><input type="checkbox" checked={data.branchIds.includes(b.id)}
            onChange={()=>toggle('branchIds',b.id)} /> {b.address}</label>)}
        </fieldset>
        <MediaField customEditor label="Портрет" onFiles={([file]) => attach(file, 'portrait')} />
        {data.portraitId && <>
          {image?.src ? <>
            {!positioning && <img className="max-h-64" alt="Портрет" src={image.src}/>}
            <button type="button" className="work-button" aria-expanded={positioning} onClick={()=>setPositioning(!positioning)}>
              {positioning ? 'Свернуть настройки' : 'Настроить портрет'}
            </button>
            {positioning && <PortraitEditor data={data} id={saved?.id} people={people} photo={image.src}
              tags={data.specializationIds.map(id=>tags.find(tag=>tag.id===id)?.title ?? '')}
              onChange={portraitPlacements=>change({portraitPlacements})} />}
          </> : image?.error && <p role="alert">{image.error}</p>}
          <button className="work-button" type="button" onClick={()=>{
            setPositioning(false)
            change({portraitId:null,portraitPlacements:{}})
          }}>Убрать портрет</button>
        </>}
        <MediaField customEditor multiple label="Дипломы" onFiles={attachDiplomas} />
        <DiplomaEditor ids={data.diplomaIds} onChange={diplomaIds=>change({ diplomaIds })} />
        <MediaField label="Видео" video onFiles={([file]) => attach(file, 'video')} />
        <label className="work-field">Ссылка VK Видео вместо файла
          <input type="url" value={data.vkVideo ?? ''} placeholder="https://vkvideo.ru/video…"
            onChange={event => change({ vkVideo: event.target.value || null, videoAssetId: null })} />
        </label>
        {data.vkVideo && (vkVideo(data.vkVideo)
          ? <a href={vkVideo(data.vkVideo)!} target="_blank" rel="noreferrer" className="work-button">Проверить в VK Видео</a>
          : <p role="alert">Укажите публичную ссылку VK Видео. HTML-код не поддерживается.</p>)}
        {data.vkVideo && <button type="button" className="work-button" onClick={()=>change({vkVideo:null})}>Убрать ссылку</button>}
        <small>Визитку видят только в профиле врача. Перед сохранением проверьте доступность видео без входа.</small>
        {data.videoAssetId && <>
          <button type="button" className="work-button" onClick={()=>void run(async()=>{
            const response = await adminRequest('/v1/media/'+data.videoAssetId+'/access',{method:'POST'})
            setPreview((await response.json()).url)
          })}>Посмотреть видео</button>
          {preview && <video controls playsInline src={preview} className="max-h-72 w-full"/>}
          <button type="button" className="work-button" onClick={()=>{setPreview('');change({videoAssetId:null})}}>Убрать видео</button>
        </>}
        <Actions dirty={dirty} saved={saved && { title: saved.surname + ' ' + saved.given, status: saved.status }}
          publish={() => void run(async () => {
            if (saved) setSaved(await write('specialists', saved, { status: saved.status === 'published' ? 'hidden' : 'published' }, true))
          })}
          remove={saved && (() => void run(async () => { await write('specialists', saved); goHome() }))}
        />
      </fieldset>
    </form>
    {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
