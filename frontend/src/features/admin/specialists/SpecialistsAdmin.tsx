import { useCallback, useEffect, useRef, useState } from 'react'
import { PortraitEditor } from './PortraitEditor'
import { adminRequest } from '../api'
import { listBranches } from '../contacts/api'
import { telegram } from '../telegram'
import { useAdminImage } from '../useAdminImage'
import { list, upload, write, type Fields, type Specialist, type Tag } from './api'

type Props = { goHome: () => void; registerBack: (action: () => void) => () => void }
type Branch = { id: string; address: string }
const labels = { draft:'Черновик',published:'Опубликован',hidden:'Скрыт' }
const empty: Fields = {
  surname:'', given:'', description:'', position:0, portraitId:null, videoAssetId:null,
  portraitPlacements:{}, portraitWidth:2, faceCenter:50, homePortrait:null, specializationIds:[], branchIds:[],
}
const message = (e: unknown) => e instanceof Error ? e.message : 'Не удалось сохранить.'
const card = 'admin-card space-y-4 rounded-3xl p-4 sm:p-6'

export default function SpecialistsAdmin({goHome,registerBack}: Props) {
  const [people,setPeople] = useState<Specialist[]>()
  const [branches,setBranches] = useState<Branch[]>([])
  const [tags,setTags] = useState<Tag[]>([])
  const [editing,edit] = useState<Specialist | 'new'>()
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
    edit(undefined)
    setPeople(undefined)
    setError('')
    reload(n=>n+1)
  },[])
  if (editing) return <Editor people={people ?? []} initial={editing==='new' ? undefined : editing} tags={tags} branches={branches}
    goHome={close} registerBack={registerBack} />
  return <section className={card}>
    <button className="work-button" onClick={goHome}>← Назад</button>
    <h1 className="text-xl font-medium">Специалисты</h1>
    {error ? <div role="alert">{error} <button className="work-button" onClick={close}>Повторить</button></div>
      : !people ? <p role="status">Загружаем…</p> : <>
        <button className="work-button admin-action" onClick={()=>edit('new')}>Добавить специалиста</button>
        <details>
          <summary className="cursor-pointer">Специализации</summary>
          <TagForm refresh={close} />
          {tags.map(tag=><TagForm key={tag.id} tag={tag} refresh={close} />)}
        </details>
        {people.map(p=><div key={p.id} className="grid gap-2 border-t border-[var(--admin-border)] pt-4">
          <h2 className="wrap-anywhere">{p.surname} {p.given}</h2>
          <p className="admin-muted">{labels[p.status]} · {p.tags.join(', ')}</p>
          <button className="work-button justify-self-start" onClick={()=>edit(p)}>Редактировать</button>
        </div>)}
      </>}
  </section>
}

function TagForm({tag,refresh}: {tag?:Tag; refresh:()=>void}) {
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
  return <form className="mt-3 flex flex-wrap gap-2" onSubmit={e=>{ e.preventDefault(); void submit() }}>
    <label className="work-field min-w-0 flex-1">
      <input aria-label={tag?.title ?? 'Новая специализация'} placeholder="Название" required maxLength={200}
        value={title} onChange={e=>setTitle(e.target.value)} />
    </label>
    <button disabled={busy || title===tag?.title} className="work-button">{tag?'Изменить':'Добавить'}</button>
    {tag && <button type="button" disabled={busy} className="work-button work-danger"
      onClick={()=>{ if (window.confirm('Удалить «'+tag.title+'»?')) void submit(true) }}>Удалить</button>}
    {error && <p role="alert">{error}</p>}
  </form>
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
  const [uploading,setUploading] = useState(false)
  const uploadRef = useRef<AbortController | null>(null)
  const image = useAdminImage(data.portraitId ? '/v1/media/'+data.portraitId+'/portrait' : undefined)
  const back = useCallback(()=>{
    if (!busy && (!dirty || window.confirm('Выйти без сохранения изменений?'))) goHome()
  },[busy,dirty,goHome])
  useEffect(()=>registerBack(back),[registerBack,back])
  useEffect(()=>()=>uploadRef.current?.abort(),[])
  useEffect(()=>{
    if (!dirty && !busy) return
    telegram?.enableClosingConfirmation?.()
    return ()=>telegram?.disableClosingConfirmation?.()
  },[busy,dirty])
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
      const controller = new AbortController()
      uploadRef.current = controller
      setUploading(true)
      setNotice('Загрузка и обработка…')
      try {
        const id = await upload(file,purpose,controller.signal)
        if (purpose==='video') setPreview('')
        change(purpose==='video' ? {videoAssetId:id} : {portraitId:id,portraitPlacements:{}})
        setNotice('Файл готов. Сохраните изменения.')
      } finally {
        uploadRef.current = null
        setUploading(false)
      }
    })
  }
  function toggle(field:'specializationIds'|'branchIds',id:string) {
    const ids = data[field]
    change({[field]:ids.includes(id)?ids.filter(value=>value!==id):[...ids,id]})
  }
  return <section className={card}>
    <button disabled={busy} className="work-button" onClick={back}>← Назад</button>
    <h1 className="text-xl font-medium">{saved ? saved.surname+' '+saved.given : 'Новый специалист'}</h1>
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
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        <label className="work-field">Фамилия<input required maxLength={200} value={data.surname} onChange={e=>change({surname:e.target.value})} /></label>
        <label className="work-field">Имя и отчество<input required maxLength={200} value={data.given} onChange={e=>change({given:e.target.value})} /></label>
        <label className="work-field">Описание<textarea maxLength={10000} value={data.description} onChange={e=>change({description:e.target.value})} /></label>
        <label className="work-field">Порядок показа<input required type="number" min={0} max={99999} value={data.position} onChange={e=>change({position:Number(e.target.value)})} /></label>
        <fieldset className="grid gap-2"><legend>Специализации</legend>
          {tags.map(t=><label key={t.id}><input type="checkbox" checked={data.specializationIds.includes(t.id)}
            onChange={()=>toggle('specializationIds',t.id)} /> {t.title}</label>)}
          {!tags.length && <p className="admin-muted">Добавьте специализации в списке специалистов.</p>}
        </fieldset>
        <fieldset className="grid gap-2"><legend>Филиалы</legend>
          {branches.map(b=><label key={b.id}><input type="checkbox" checked={data.branchIds.includes(b.id)}
            onChange={()=>toggle('branchIds',b.id)} /> {b.address}</label>)}
        </fieldset>
        <label className="work-field">Портрет<input type="file" accept="image/png,image/jpeg,image/webp"
          onChange={e=>{ attach(e.target.files?.[0],'portrait'); e.target.value='' }} /></label>
        {data.portraitId && <>
          {image?.src ? <>
            {!positioning && <img className="max-h-64" alt="Портрет" src={image.src}/>}
            <button type="button" className="work-button" aria-expanded={positioning} onClick={()=>setPositioning(!positioning)}>
              {positioning ? 'Свернуть настройки' : 'Настроить портрет'}
            </button>
            {positioning && <PortraitEditor data={data} id={saved?.id} people={people} photo={image.src}
              tags={data.specializationIds.map(id=>tags.find(tag=>tag.id===id)?.title ?? '')}
              onChange={portraitPlacements=>change({portraitPlacements})} />}
          </> : image?.error}
          <button className="work-button" type="button" onClick={()=>{
            setPositioning(false)
            change({portraitId:null,portraitPlacements:{}})
          }}>Убрать портрет</button>
        </>}
        <label className="work-field">Видео<input type="file" accept="video/mp4,video/quicktime" onChange={e=>{
          attach(e.target.files?.[0],'video'); e.target.value=''
        }}/></label>
        {data.videoAssetId && <>
          <button type="button" className="work-button" onClick={()=>void run(async()=>{
            const response = await adminRequest('/v1/media/'+data.videoAssetId+'/access',{method:'POST'})
            setPreview((await response.json()).url)
          })}>Посмотреть видео</button>
          {preview && <video controls playsInline src={preview} className="max-h-72 w-full"/>}
          <button type="button" className="work-button" onClick={()=>{setPreview('');change({videoAssetId:null})}}>Убрать видео</button>
        </>}
        <button className="work-button admin-action" disabled={!dirty}>Сохранить</button>
        {saved && <>
          <button type="button" className="work-button" disabled={dirty} onClick={()=>void run(async()=>{
            setSaved(await write('specialists',saved,{status:saved.status==='published'?'hidden':'published'},true))
          })}>{saved.status==='published'?'Скрыть':'Опубликовать'}</button>
          <button type="button" className="work-button work-danger" onClick={()=>{
            if (window.confirm('Удалить специалиста '+saved.surname+'?')) void run(async()=>{ await write('specialists',saved); goHome() })
          }}>Удалить специалиста</button>
        </>}
      </fieldset>
    </form>
    {uploading && <button className="work-button" onClick={()=>uploadRef.current?.abort()}>Отменить загрузку</button>}
    {error && <p className="work-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
