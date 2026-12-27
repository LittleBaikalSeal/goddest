import { HelpHeading } from '../help/HelpHeading'
import { useCallback, useEffect, useState } from 'react'
import type { AdminBranch, BranchFields } from '../../../../../shared/contacts.mjs'
import { createRequestId } from '../../../shared/api/createRequestId'
import { useEditorBack, type Props } from '../useEditorBack'
import { useConfirmation } from '../useConfirmation'
import { Actions, AdminItem } from '../ContentControls'
import { useMediaUpload } from '../useMediaUpload'
import { UploadProgress } from '../MediaControls'
import { changeStatus, getBranch, listBranches, removeBranch, saveBranch, saveGallery } from './api'
import { BranchDetails } from './BranchDetails'
import { parseSchedule, schedule } from './schedule'
import { Gallery } from './Gallery'

const statuses = { draft: 'Черновик', published: 'Опубликован', hidden: 'Скрыт' }
const empty: BranchFields = {
  extraPhones: [], maxUrl: null, telegramUrl: null, whatsappUrl: null,
  slug: '', name: null, address: '', phone: '', mapUrl: '', mapOid: null, latitude: null, longitude: null,
  timezone: 'Europe/Ulyanovsk', hours: null, directions: [], entrance: null, position: 0,
}

function fieldsOf(branch?: AdminBranch): BranchFields {
  if (!branch) return empty
  const { slug, name, address, phone, extraPhones, maxUrl, telegramUrl, whatsappUrl, mapUrl, mapOid, latitude, longitude, timezone, hours, directions, entrance, position } = branch
  return { slug, name, address, phone, extraPhones: extraPhones ?? [], maxUrl: maxUrl ?? null,
    telegramUrl: telegramUrl ?? null, whatsappUrl: whatsappUrl ?? null, mapUrl, mapOid, latitude, longitude, timezone, hours, directions, entrance, position }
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
  return <section className="admin-card admin-panel">
    <button type="button" className="work-button" onClick={goHome}>← Назад</button>
    <HelpHeading><h1>Контакты</h1></HelpHeading>
    {error ? <div role="alert">Не удалось загрузить филиалы. <button className="work-button" onClick={() => {
      setError(false)
      setAttempt(n => n+1)
    }}>Повторить</button></div> : !branches && <p role="status">Загружаем филиалы…</p>}
    {branches && <>
      <button className="work-button admin-action" onClick={() => edit('new')}>Добавить филиал</button>
      {!branches.length && <p className="admin-muted">Филиалов пока нет.</p>}
      {branches.map(branch => <AdminItem key={branch.id} title={branch.address}
        description={statuses[branch.status] + ' · Фото: ' + branch.interiorPhotos.length} edit={() => edit(branch)} />)}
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
  const media = useMediaUpload()
  const confirm = useConfirmation()
  const galleryChanged = ids.join() !== (saved?.interiorPhotos.map(p => p.id).join() ?? '')
  const dirty = changed || galleryChanged
  const back = useEditorBack({ registerBack, goHome: close }, dirty, busy)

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
      setError(failure instanceof Error ? failure.message : 'Не удалось обновить данные филиала. Попробуйте ещё раз.')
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
      if ((fields.latitude === null) !== (fields.longitude === null)) throw new Error('Укажите широту и долготу или оставьте оба поля пустыми.')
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
    setNotice('Данные филиала сохранены.')
  }

  return <section className="admin-card admin-panel">
    <button type="button" className="work-button" onClick={back} disabled={busy}>← Назад</button>
    <HelpHeading><h1>{saved?.address ?? 'Новый филиал'}</h1></HelpHeading>
    {saved && <p className="admin-muted">{statuses[saved.status]}</p>}
    <form onSubmit={event => { event.preventDefault(); if (dirty && !conflict) void run(save) }}>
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
        {fields.extraPhones.map((phone, index) => <div key={index} className="grid gap-1">
          <label className="work-field">Дополнительный телефон {index + 1}
            <input type="tel" required maxLength={32} value={phone} onChange={e =>
              change({ extraPhones: fields.extraPhones.map((value, i) => i === index ? e.target.value : value) })} />
          </label>
          <button type="button" className="work-button" onClick={() =>
            change({ extraPhones: fields.extraPhones.filter((_, i) => i !== index) })}>Убрать телефон</button>
        </div>)}
        {fields.extraPhones.length < 10 && <button type="button" className="work-button"
          onClick={() => change({ extraPhones: [...fields.extraPhones, ''] })}>Добавить телефон</button>}
        <p className="admin-muted">Ссылки для блока записи. Чтобы убрать значок, очистите поле.</p>
        {([['maxUrl', 'MAX', 'max.ru'], ['telegramUrl', 'Telegram', 't.me'], ['whatsappUrl', 'WhatsApp', 'wa.me']] as const)
          .map(([key, name, domain]) => <label key={key} className="work-field">{name}
            <input type="url" maxLength={512} placeholder={'https://' + domain + '/…'} value={fields[key] ?? ''}
              onChange={e => change({ [key]: e.target.value || null })} />
          </label>)}
        <label className="work-field">Адрес страницы
          <input readOnly={saved?.slugLocked} placeholder="Автоматически" maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*"
            title="Строчные латинские буквы, цифры и дефисы" value={fields.slug} onChange={e => change({ slug:e.target.value })} />
        </label>
        <label className="work-field">Порядок показа
          <input type="number" required min={0} max={99999} value={fields.position} onChange={e => change({ position:Number(e.target.value) })} />
        </label>
        <BranchDetails fields={fields} times={times} change={change} changeTimes={next => { setTimes(next); change({}) }} />
        <Gallery ids={ids} change={next => { setIds(next); setNotice('') }} upload={(files, replace) => void run(async () => {
          for (const file of files) {
            const { assetId: id } = await media.upload(file, 'interior')
            setIds(previous => replace === undefined ? [...previous, id] : previous.map((item, i) => i === replace ? id : item))
          }
          setNotice('Фото загружены. Сохраните изменения.')
        })} />
        {busy && <p role="status">Подождите…</p>}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {saved && conflict ? <button className="work-button" type="button" onClick={() => confirm({
          title: 'Открыть последнюю версию? Ваши несохранённые изменения пропадут.', label: 'Загрузить',
          accept: () => void run(async () => {
            const latest = await getBranch(saved.id)
            show(latest)
            setIds(latest.interiorPhotos.map(p => p.id))
            setConflict(false)
          }),
        })}>Загрузить актуальную версию</button> : <Actions
          dirty={dirty} saved={saved && { title: saved.address, status: saved.status }}
          publish={() => void run(async () => {
            if (!saved) return
            const status = saved.status === 'published' ? 'hidden' : 'published'
            show(await changeStatus(saved, status))
            setNotice(status === 'published' ? 'Филиал опубликован.' : 'Филиал скрыт.')
          })}
          remove={saved && (() => void run(async () => { await removeBranch(saved); close() }))}
        />}
      </fieldset>
    </form>
    {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
  </section>
}
