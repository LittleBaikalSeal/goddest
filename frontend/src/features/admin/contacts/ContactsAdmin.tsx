import { useCallback, useEffect, useRef, useState } from 'react'
import type { AdminBranch, BranchFields } from '../../../../../shared/contacts.mjs'
import { createRequestId } from '../../../shared/api/createRequestId'
import { telegram } from '../telegram'
import { changeStatus, getBranch, listBranches, removeBranch, saveBranch, saveGallery, uploadPhoto } from './api'
import { BranchDetails } from './BranchDetails'
import { parseSchedule, schedule } from './schedule'
import { Gallery } from './Gallery'

type Props = { goHome: () => void; registerBack: (action: () => void) => () => void }
const statuses = { draft: 'Черновик', published: 'Опубликован', hidden: 'Скрыт' }
const empty: BranchFields = {
  slug: '', name: null, address: '', phone: '', mapUrl: '', mapOid: null, latitude: null, longitude: null,
  timezone: 'Europe/Ulyanovsk', hours: null, directions: [], entrance: null, position: 0,
}

function fieldsOf(branch?: AdminBranch): BranchFields {
  if (!branch) return empty
  const { slug, name, address, phone, mapUrl, mapOid, latitude, longitude, timezone, hours, directions, entrance, position } = branch
  return { slug, name, address, phone, mapUrl, mapOid, latitude, longitude, timezone, hours, directions, entrance, position }
}

export function ContactsAdmin({ goHome, registerBack }: Props) {
  const [branches, setBranches] = useState<AdminBranch[]>()
  const [editing, edit] = useState<AdminBranch | 'new'>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void listBranches(controller.signal)
      .then(data => { if (!controller.signal.aborted) setBranches(data) })
      .catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [attempt])
  const close = useCallback(() => {
    edit(undefined)
    setBranches(undefined)
    setAttempt(n => n + 1)
  }, [])
  if (editing) return <Editor initial={editing === 'new' ? undefined : editing} close={close} registerBack={registerBack} />
  return <section className="admin-card space-y-5 rounded-3xl p-4 sm:p-6">
    <button type="button" className="work-button" onClick={goHome}>← Назад</button>
    <h1 className="text-2xl font-medium">Контакты</h1>
    {error ? <div role="alert">Не удалось загрузить контакты. <button className="work-button" onClick={() => {
      setError(false)
      setAttempt(n => n+1)
    }}>Повторить</button></div> : !branches && <p role="status">Загружаем контакты…</p>}
    {branches && <>
      <button className="work-button admin-action" onClick={() => edit('new')}>Добавить контакт</button>
      {!branches.length && <p className="admin-muted">Контактов пока нет.</p>}
      {branches.map(branch => <div key={branch.id} className="grid gap-2 border-t border-[var(--admin-border)] pt-4">
        <h2 className="text-lg font-medium wrap-anywhere">{branch.address}</h2>
        <p className="admin-muted">{statuses[branch.status]} · Фото: {branch.interiorPhotos.length}</p>
        <button className="work-button justify-self-start" onClick={() => edit(branch)}>Редактировать</button>
      </div>)}
    </>}
  </section>
}

function Editor({ initial, close, registerBack }: { initial?: AdminBranch; close: () => void; registerBack: Props['registerBack'] }) {
  const [saved, setSaved] = useState(initial)
  const [fields, setFields] = useState(() => fieldsOf(initial))
  const [times, setTimes] = useState(() => schedule(fields.hours))
  const [ids, setIds] = useState(() => initial?.interiorPhotos.map(p => p.id) ?? [])
  const [changed, setChanged] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const upload = useRef<AbortController | null>(null)
  const galleryChanged = ids.join() !== (saved?.interiorPhotos.map(p => p.id).join() ?? '')
  const dirty = changed || galleryChanged
  const back = useCallback(() => {
    if (!busy && (!dirty || window.confirm('Выйти без сохранения изменений?'))) close()
  }, [busy, dirty, close])
  useEffect(() => registerBack(back), [registerBack, back])
  useEffect(() => () => upload.current?.abort(), [])
  useEffect(() => {
    if (!dirty && !busy) return
    telegram?.enableClosingConfirmation?.()
    return () => telegram?.disableClosingConfirmation?.()
  }, [dirty, busy])

  function change(patch: Partial<BranchFields>) {
    setFields(previous => ({ ...previous, ...patch }))
    setChanged(true)
    setNotice('')
    setError('')
  }

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try { await action() }
    catch (failure) {
      if ((failure as { status?: number }).status === 412) setConflict(true)
      setError(failure instanceof Error ? failure.message : 'Операцию выполнить не удалось.')
    } finally { setBusy(false) }
  }

  function show(branch: AdminBranch) {
    setSaved(branch)
    setFields(fieldsOf(branch))
    setTimes(schedule(branch.hours))
    setChanged(false)
  }

  async function save() {
    let branch = saved
    if (!branch || changed) {
      if ((fields.latitude === null) !== (fields.longitude === null)) throw new Error('Укажите обе координаты.')
      const slug = fields.slug.trim() || createRequestId()
      if (!slug) throw new Error('Укажите адрес страницы латинскими буквами.')
      branch = await saveBranch(branch, {
        ...fields, slug, hours: fields.hours && parseSchedule(times),
      })
      show(branch)
    }
    if (galleryChanged) {
      const updated = await saveGallery(branch, ids)
      setSaved(updated)
    }
    setNotice('Контакты сохранены.')
  }

  return <section className="admin-card space-y-5 rounded-3xl p-4 sm:p-6">
    <button type="button" className="work-button" onClick={back} disabled={busy}>← Назад</button>
    <h1 className="text-xl font-medium wrap-anywhere">{saved?.address ?? 'Новый контакт'}</h1>
    {saved && <p className="admin-muted">{statuses[saved.status]}</p>}
    <form onSubmit={event => { event.preventDefault(); void run(save) }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <label className="work-field">Адрес
          <input required maxLength={200} value={fields.address} onChange={e => change({ address:e.target.value })} />
        </label>
        <label className="work-field">Ссылка на карту
          <input type="url" required maxLength={4096} placeholder="https://" value={fields.mapUrl} onChange={e => change({ mapUrl:e.target.value })} />
        </label>
        <label className="work-field">Номер телефона
          <input type="tel" required maxLength={32} value={fields.phone} onChange={e => change({ phone:e.target.value })} />
        </label>
        <label className="work-field">Адрес страницы
          <input readOnly={saved?.slugLocked} placeholder="Автоматически" maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*"
            title="Строчные латинские буквы, цифры и дефисы" value={fields.slug} onChange={e => change({ slug:e.target.value })} />
        </label>
        <label className="work-field">Порядок показа
          <input type="number" required min={0} max={99999} value={fields.position} onChange={e => change({ position:Number(e.target.value) })} />
        </label>
        <BranchDetails fields={fields} times={times} change={change} changeTimes={next => { setTimes(next); change({}) }} />
        <Gallery ids={ids} change={next => { setIds(next); setNotice('') }} upload={files => void run(async () => {
          const controller = new AbortController()
          upload.current = controller
          for (const file of files) {
            const id = await uploadPhoto(file, controller.signal)
            setIds(previous => [...previous, id])
          }
          setNotice('Фото загружены. Сохраните изменения.')
        })} />
        {busy && <p role="status">Подождите…</p>}
        {error && <p className="work-error text-sm" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {saved && conflict && <button className="work-button" type="button" onClick={() => {
          if (window.confirm('Загрузить актуальную версию и отменить свои изменения?')) void run(async () => {
            const latest = await getBranch(saved.id)
            show(latest)
            setIds(latest.interiorPhotos.map(p => p.id))
            setConflict(false)
          })
        }}>Загрузить актуальную версию</button>}
        <button type="submit" className="work-button admin-action justify-self-start" disabled={!dirty || conflict}>Сохранить контакты</button>
        {saved && <>
          <button type="button" className="work-button justify-self-start" disabled={dirty || conflict} onClick={() => void run(async () => {
            const status = saved.status === 'published' ? 'hidden' : 'published'
            show(await changeStatus(saved, status))
            setNotice(status === 'published' ? 'Филиал опубликован.' : 'Филиал скрыт.')
          })}>{saved.status === 'published' ? 'Скрыть' : 'Опубликовать'}</button>
          <button type="button" className="work-button work-danger justify-self-start" disabled={conflict} onClick={() => {
            if (window.confirm('Удалить филиал «' + saved.address + '»?')) void run(async () => { await removeBranch(saved); close() })
          }}>Удалить контакт</button>
        </>}
      </fieldset>
    </form>
  </section>
}
