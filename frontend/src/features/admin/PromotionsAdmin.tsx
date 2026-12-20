import { useEffect, useState } from 'react'
import type { Offer } from '../promotions'
import { rubles } from '../services'
import { adminRequest } from './api'
import { inputAmount, list, money, reordered, states, write, type Version } from './content'
import { Actions, AdminItem, Arrows, Photo } from './ContentControls'
import { useEditorBack, type Props } from './useEditorBack'
import { UploadProgress } from './MediaControls'
import { useMediaUpload } from './useMediaUpload'

type Promotion = Version & Pick<Offer, 'slug' | 'cardTitle' | 'description' | 'amount' | 'oldAmount' | 'expires'> & {
  startsOn: string | null
  imageId: string | null
  heroImageId: string | null
  expired: boolean
  upcoming: boolean
}

const message = (e: unknown) => e instanceof Error ? e.message : 'Не удалось сохранить акцию.'

function status(row: Promotion) {
  if (row.expired) return 'Завершена ' + row.expires?.split('-').reverse().join('.')
  if (row.upcoming && row.status === 'published') return 'Начнётся ' + row.startsOn?.split('-').reverse().join('.')
  return states[row.status]
}

export default function PromotionsAdmin({ goHome, registerBack }: Props) {
  const [rows, setRows] = useState<Promotion[]>()
  const [editor, edit] = useState<{ row?: Promotion }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, reload] = useState(0)

  useEffect(() => {
    if (editor) return
    const controller = new AbortController()
    const { signal } = controller
    list<Promotion>('promotions', signal)
      .then(items => { if (!signal.aborted) setRows(items) })
      .catch(e => { if (!signal.aborted) setError(message(e)) })
    return () => controller.abort()
  }, [editor, version])

  async function move(i: number, j: number) {
    if (!rows) return
    setBusy(true)
    setError('')
    try {
      const result = await adminRequest('/v1/promotions/order', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: reordered(rows, i, j) }),
      })
      setRows((await result.json()).items)
    } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }

  if (editor && rows) return <PromotionEditor initial={editor.row} position={(rows.at(-1)?.position ?? -1) + 1}
    registerBack={registerBack} goHome={() => { edit(undefined); setRows(undefined); setError('') }} />

  return <section className="admin-card admin-panel">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <h1>Акции</h1>
    {error && <div role="alert">{error}
      <button className="work-button" onClick={() => { setError(''); reload(v => v + 1) }}>Обновить</button>
    </div>}
    {!rows && !error && <p role="status">Загрузка…</p>}
    {rows && <fieldset disabled={busy} className="grid min-w-0 gap-3">
      <button className="work-button admin-action" onClick={() => edit({})}>Добавить акцию</button>
      {!rows.length && <p className="admin-muted">Акций пока нет.</p>}
      {rows.map((row, i) => <AdminItem key={row.id} title={row.title} edit={() => edit({ row })}
        description={[row.amount !== null && rubles(row.amount), status(row)].filter(Boolean).join(' · ')}>
        <Arrows label={row.title} count={rows.length} index={i} move={j => void move(i, j)} />
      </AdminItem>)}
    </fieldset>}
  </section>
}

function PromotionEditor({ initial, position, ...props }: Props & { initial?: Promotion; position: number }) {
  const [saved, setSaved] = useState(initial)
  const [imageId, setImage] = useState(initial?.imageId ?? null)
  const [heroImageId, setHero] = useState(initial?.heroImageId ?? null)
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

  function photo(set: (id: string | null) => void, file?: File) {
    void run(async () => {
      set(file ? (await media.upload(file, 'card')).assetId : null)
      setDirty(true)
    })
  }

  async function submit(form: FormData) {
    const value = (name: string) => String(form.get(name) ?? '').trim()
    setSaved(await write<Promotion>('promotions', saved, {
      title: value('title'), cardTitle: value('cardTitle') || null, description: value('description'),
      amount: money(value('amount'), true), oldAmount: money(value('oldAmount'), true),
      startsOn: value('startsOn') || null, expires: value('expires') || null,
      imageId, heroImageId, position: saved?.position ?? position,
    }))
    setDirty(false)
  }

  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
    <h1>{saved ? 'Редактировать акцию' : 'Новая акция'}</h1>
    <form onChange={() => setDirty(true)} onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      void run(() => submit(fields))
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <label className="work-field">Название<input name="title" required maxLength={500} defaultValue={saved?.title} /></label>
        <label className="work-field">Короткое название для карточки (необязательно)
          <input name="cardTitle" maxLength={500} defaultValue={saved?.cardTitle ?? ''} />
        </label>
        <label className="work-field">Описание<textarea name="description" rows={4} maxLength={10000} defaultValue={saved?.description} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="work-field">Цена по акции, ₽<input name="amount" inputMode="decimal" defaultValue={inputAmount(saved?.amount)} /></label>
          <label className="work-field">Старая цена, ₽<input name="oldAmount" inputMode="decimal" defaultValue={inputAmount(saved?.oldAmount)} /></label>
        </div>
        <label className="work-field">Дата начала<input type="date" name="startsOn" defaultValue={saved?.startsOn ?? ''} /></label>
        <label className="work-field">Дата окончания включительно<input type="date" name="expires" defaultValue={saved?.expires ?? ''} /></label>
        <p className="admin-muted text-sm">Даты по времени Ульяновска. Без даты окончания акция действует до снятия с публикации.</p>
        <Photo placement={{ kind: 'promo', slug: saved?.slug, fallback: !heroImageId }} label="Изображение карточки" id={imageId} change={file => photo(setImage, file)} />
        <Photo placement={{ kind: 'promoHero', slug: saved?.slug }} label="Изображение на странице акции" id={heroImageId} change={file => photo(setHero, file)} />
        <p className="admin-muted text-sm">Если второе изображение не выбрано, на странице появится изображение карточки.</p>
        <Actions saved={saved} dirty={dirty}
          publish={() => void run(async () => {
            if (saved) setSaved(await write('promotions', saved, { status: saved.status === 'published' ? 'hidden' : 'published' }, true))
          })}
          remove={saved ? () => void run(async () => {
            await write('promotions', saved)
            props.goHome()
          }) : undefined} />
      </fieldset>
    </form>
    {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
    {error && <p role="alert">{error}</p>}
    <p role="status">{busy ? 'Подождите…' : saved && !dirty ? status(saved) : ''}</p>
  </section>
}
