import { HelpHeading } from './help/HelpHeading'
import { useEffect, useState } from 'react'
import { formatPoints, type BonusOffer, type Program } from '../loyalty'
import { adminRequest } from './api'
import { reordered, states, write, type Version } from './content'
import { Actions, AdminItem, Arrows, Photo } from './ContentControls'
import { useEditorBack, type Props } from './useEditorBack'
import { UploadProgress } from './MediaControls'
import { useMediaUpload } from './useMediaUpload'

type SavedProgram = Omit<Program, 'image'> & Omit<Version, 'position'> & { imageId: string | null }
type SavedOffer = Omit<BonusOffer, 'image' | 'points'> & Version & { imageId: string | null; points: number | null }
type Data = { program: SavedProgram | null; offers: SavedOffer[] }
type Editor = { kind: 'program' } | { kind: 'offer'; offer?: SavedOffer }

const path = '/v1/loyalty'
const message = (e: unknown) => e instanceof Error ? e.message : 'Не удалось выполнить запрос.'

export default function LoyaltyAdmin({ goHome, registerBack }: Props) {
  const [data, setData] = useState<Data>()
  const [tab, select] = useState<'program' | 'offers'>('program')
  const [editor, edit] = useState<Editor>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, reload] = useState(0)

  useEffect(() => {
    if (editor) return
    const controller = new AbortController()
    const { signal } = controller
    adminRequest(path, { signal }).then(r => r.json()).then(result => {
      if (!signal.aborted) setData(result)
    }).catch(e => { if (!signal.aborted) setError(message(e)) })
    return () => controller.abort()
  }, [editor, version])

  async function move(i: number, j: number) {
    if (!data) return
    setBusy(true)
    setError('')
    try {
      const response = await adminRequest(path + '/offers/order', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: reordered(data.offers, i, j) }),
      })
      setData({ ...data, offers: (await response.json()).offers })
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  if (editor && data) return <LoyaltyEditor editor={editor} data={data} registerBack={registerBack}
    goHome={() => { edit(undefined); setData(undefined) }} />

  const tabs = <div className="grid grid-cols-2 gap-2">
      <button className="work-button" aria-pressed={tab === 'program'} onClick={() => select('program')}>Программа</button>
      <button className="work-button" aria-pressed={tab === 'offers'} onClick={() => select('offers')}>Услуги за баллы</button>
    </div>
  return <section className="admin-card admin-panel">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <HelpHeading><h1>Программа лояльности</h1></HelpHeading>
    {error && <div role="alert">{error}
      <button className="work-button" onClick={() => { setError(''); reload(v => v + 1) }}>Обновить</button>
    </div>}
    {!data && !error && <p role="status">Загрузка…</p>}
    {data && (tab === 'program' ? <>
      <button className="work-button admin-action w-full" onClick={() => edit({ kind: 'program' })}>
        {data.program ? 'Редактировать программу' : 'Создать программу'}
      </button>
      {tabs}
      {data.program && <p>{data.program.title} · {states[data.program.status]}</p>}
      <p className="admin-muted">Карты, реферальное предложение и условия. Если скрыть программу, услуги за баллы тоже исчезнут с сайта.</p>
    </> : <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <button className="work-button admin-action" onClick={() => edit({ kind: 'offer' })}>Добавить предложение</button>
      {tabs}
      {data.program?.status !== 'published' && <p className="admin-muted">Программа пока не опубликована.</p>}
      {data.offers.map((offer, i) => <AdminItem key={offer.id} title={offer.title} edit={() => edit({ kind: 'offer', offer })}
        description={(offer.points ? formatPoints(offer.points) : 'Без стоимости') + ' · ' + states[offer.status]}>
        <Arrows label={offer.title} count={data.offers.length} index={i} move={j => void move(i, j)} />
      </AdminItem>)}
    </fieldset>)}
  </section>
}

function ProgramFields({ program }: { program?: SavedProgram }) {
  const referral = program?.referral
  return <>
    <label className="work-field">Описание программы<textarea name="description" required defaultValue={program?.description} /></label>
    {['Серебряная', 'Золотая', 'Платиновая'].map((label, i) => {
      const item = program?.cards[i]
      return <details key={i} className="admin-fold">
        <summary>{item?.name ?? label + ' карта'}</summary>
        <div>
          <label className="work-field">Название карты<input name={'name' + i} required maxLength={500} defaultValue={item?.name} /></label>
          <label className="work-field">Условие получения<input name={'condition' + i} required maxLength={500} defaultValue={item?.condition} /></label>
          <label className="work-field">Кэшбэк<input name={'cashback' + i} required maxLength={500} placeholder="2,5%" defaultValue={item?.cashback} /></label>
        </div>
      </details>
    })}
    <details className="admin-fold">
      <summary>Реферальное предложение</summary>
      <div>
        <label className="work-field">Период<input name="period" required maxLength={500} defaultValue={referral?.period} /></label>
        <label className="work-field">Подпись<input name="label" required maxLength={500} defaultValue={referral?.label} /></label>
        <label className="work-field">Заголовок<input name="headline" required maxLength={500} defaultValue={referral?.title} /></label>
        <label className="work-field">Текст<textarea name="text" required defaultValue={referral?.text} /></label>
      </div>
    </details>
    <details className="admin-fold">
      <summary>Подарок за регистрацию</summary>
      <div>
        <label className="work-field">Заголовок<input name="registrationTitle" maxLength={500} defaultValue={referral?.registrationTitle} /></label>
        <label className="work-field">Правила и срок действия<textarea name="registrationTerms" maxLength={10000} defaultValue={referral?.registrationTerms} /></label>
      </div>
    </details>
    {[0, 1].map(i => <details className="admin-fold" key={'detail' + i}>
      <summary>Условия · блок {i + 1}</summary>
      <div>
        <label className="work-field">Заголовок<input name={'heading' + i} required maxLength={500} defaultValue={program?.details[i]?.title} /></label>
        <label className="work-field">Текст<textarea name={'detail' + i} required defaultValue={program?.details[i]?.text} /></label>
      </div>
    </details>)}
  </>
}

function LoyaltyEditor({ data, editor, ...props }: Props & { data: Data; editor: Editor }) {
  const single = editor.kind === 'program'
  const initial = single ? data.program ?? undefined : editor.offer
  const [saved, setSaved] = useState(initial)
  const offer = saved && 'points' in saved ? saved : undefined
  const [imageId, setImage] = useState(initial?.imageId ?? null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const back = useEditorBack(props, dirty, busy)
  const media = useMediaUpload()

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  async function saveProgram(body: object, status = false) {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (saved) headers.set('If-Match', '"' + saved.revision + '"')
    else headers.set('If-None-Match', '*')
    const response = await adminRequest(path + (status ? '/status' : ''), {
      method: status ? 'PATCH' : 'PUT', headers, body: JSON.stringify(body),
    })
    setSaved(await response.json())
  }
  async function submit(form: FormData) {
    const value = (name: string) => String(form.get(name) ?? '').trim()
    const common = { title: value('title'), description: value('description'), imageId }
    if (single) {
      await saveProgram({
        ...common,
        cards: [0, 1, 2].map(i => ({ name: value('name' + i), condition: value('condition' + i), cashback: value('cashback' + i) })),
        details: [0, 1].map(i => ({ title: value('heading' + i), text: value('detail' + i) })),
        referral: {
          period: value('period'), label: value('label'), title: value('headline'), text: value('text'),
          registrationTitle: value('registrationTitle') || undefined, registrationTerms: value('registrationTerms') || undefined,
        },
      })
    } else {
      setSaved(await write<SavedOffer>('loyalty/offers', offer, {
        ...common, position: offer?.position ?? (data.offers.at(-1)?.position ?? -1) + 1,
        points: value('points') ? Number(value('points')) : null,
        medicalCode: value('code'), conditions: value('conditions') || null,
      }))
    }
    setDirty(false)
  }

  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
    <HelpHeading><h1>{single ? 'Программа лояльности' : 'Предложение за баллы'}</h1></HelpHeading>
    <form onChange={() => setDirty(true)} onSubmit={e => {
      e.preventDefault()
      const fields = new FormData(e.currentTarget)
      void run(() => submit(fields))
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <label className="work-field">Название<input name="title" required maxLength={500} defaultValue={saved?.title} /></label>
        {single ? <ProgramFields program={saved && 'cards' in saved ? saved : undefined} /> : <>
          <label className="work-field">Стоимость в баллах
            <input name="points" type="number" inputMode="numeric" min={1} max={2147483647} required={saved?.status === 'published'} defaultValue={offer?.points ?? ''} />
          </label>
          <label className="work-field">Медицинский код (необязательно)<input name="code" maxLength={64} defaultValue={offer?.medicalCode} /></label>
          <label className="work-field">Описание<textarea name="description" defaultValue={offer?.description} /></label>
          <label className="work-field">Условия<textarea name="conditions" defaultValue={offer?.conditions ?? ''} /></label>
        </>}
        <Photo placement={{ kind: single ? 'referral' : 'bonus' }} label={single ? 'Фото реферального предложения' : 'Фото на странице предложения'} id={imageId}
          change={file => void run(async () => {
            setImage(file ? (await media.upload(file, 'card')).assetId : null)
            setDirty(true)
          })} />
        <Actions saved={saved} dirty={dirty}
          publish={() => void run(async () => {
            const body = { status: saved?.status === 'published' ? 'hidden' : 'published' }
            if (single) await saveProgram(body, true)
            else setSaved(await write<SavedOffer>('loyalty/offers', offer, body, true))
          })}
          remove={offer ? () => void run(async () => {
            await write('loyalty/offers', offer)
            props.goHome()
          }) : undefined} />
      </fieldset>
    </form>
    {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
    {error && <p role="alert">{error}</p>}
    <p role="status">{busy ? 'Подождите…' : saved && !dirty ? states[saved.status] : ''}</p>
  </section>
}
