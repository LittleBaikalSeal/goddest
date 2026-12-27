import { HelpHeading } from './help/HelpHeading'
import { useState } from 'react'
import { isHttpUrl } from '../../shared/api/validation'
import { rubles } from '../services'
import { inputAmount, money, states, write, type Version } from './content'
import { Actions } from './ContentControls'
import { MediaField, UploadProgress } from './MediaControls'
import { OrderedList } from './OrderedList'
import { useAdminImage } from './useAdminImage'
import { useEditorBack, type Props } from './useEditorBack'
import { useMediaUpload } from './useMediaUpload'

type Product = Version & { amount: number | null; url: string | null; imageId: string }

export default function ProductsAdmin(props: Props) {
  return <OrderedList<Product> {...props} path="products" title="Космецевтика" add="Добавить товар" empty="Товаров пока нет."
    Editor={ProductEditor} describe={row => [row.amount !== null && rubles(row.amount), states[row.status]].filter(Boolean).join(' · ')} />
}

function ProductEditor({ initial, position, ...props }: Props & { initial?: Product; position: number }) {
  const [saved, setSaved] = useState(initial)
  const [imageId, setImage] = useState(initial?.imageId)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const back = useEditorBack(props, dirty, busy)
  const media = useMediaUpload()
  const image = useAdminImage(imageId ? '/v1/media/' + imageId + '/image' : undefined)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить товар.')
    } finally { setBusy(false) }
  }

  async function submit(form: FormData) {
    const value = (name: string) => String(form.get(name) ?? '').trim()
    const url = value('url') || null
    if (url && !isHttpUrl(url)) throw new Error('Проверьте ссылку на товар.')
    if (!imageId) throw new Error('Загрузите фотографию товара.')
    setSaved(await write<Product>('products', saved, {
      title: value('title'), amount: money(value('amount'), true), url, imageId, position: saved?.position ?? position,
    }))
    setDirty(false)
  }

  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
    <HelpHeading><h1>{saved ? 'Редактировать товар' : 'Новый товар'}</h1></HelpHeading>
    <form onChange={() => setDirty(true)} onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      void run(() => submit(fields))
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <label className="work-field">Название<input name="title" required maxLength={250} defaultValue={saved?.title} /></label>
        <label className="work-field">Цена, ₽ (необязательно)
          <input name="amount" inputMode="decimal" defaultValue={inputAmount(saved?.amount)} />
        </label>
        <label className="work-field">Ссылка на товар (необязательно)
          <input name="url" type="url" maxLength={2048} defaultValue={saved?.url ?? ''} />
        </label>
        <MediaField label="Фотография товара" customEditor onFiles={([file]) => void run(async () => {
          setImage((await media.upload(file, 'card')).assetId)
          setDirty(true)
        })} />
        {image?.src && <img className="mx-auto max-h-56" src={image.src} alt="Фотография товара" />}
        {image?.error && <p role="alert">{image.error}</p>}
        <Actions saved={saved} dirty={dirty} publish={() => void run(async () => {
          if (saved) setSaved(await write('products', saved, { status: saved.status === 'published' ? 'hidden' : 'published' }, true))
        })} />
      </fieldset>
    </form>
    {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
    {error && <p role="alert">{error}</p>}
    <p role="status">{busy ? 'Подождите…' : saved && !dirty ? states[saved.status] : ''}</p>
  </section>
}
