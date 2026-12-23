import { useState } from 'react'
import { procedureImage } from '../../services'
import { UploadProgress } from '../MediaControls'
import { useMediaUpload } from '../useMediaUpload'
import { inputAmount, write, states } from '../content'
import { useEditorBack, type Props } from '../useEditorBack'
import { Photo, Actions } from '../ContentControls'
import type { Specialist } from '../specialists/api'
import { catalogueFields, errorText, type Data, type Row, type Tab } from './model'

const newTitles = {
  services: 'Добавить услугу',
  'service-categories': 'Новая категория',
}

export function ServiceEditor({
  initial,
  tab,
  data,
  people,
  goHome,
  registerBack,
}: Props & { initial?: Row; tab: Tab; data: Data; people: Specialist[] }) {
  const [saved, setSaved] = useState(initial)
  const s = initial && 'categoryId' in initial ? initial : undefined
  const [characteristics, setCharacteristics] = useState(s?.characteristics ?? [])
  const [details, setDetails] = useState(
    s?.details.map((d) => ({ title: d.title, text: d.paragraphs.join('\n\n') })) ?? [],
  )
  const [hero, setHero] = useState(s?.heroImageId ?? null)
  const procedure = s && procedureImage(s.slug)
  const [photo, setPhoto] = useState(s?.cardImageId ?? null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const media = useMediaUpload()

  const [category, setCategory] = useState(s?.categoryId ?? '')
  const [name, setName] = useState(initial?.title ?? '')
  const back = useEditorBack({ registerBack, goHome }, dirty, busy)
  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  function image(set: (id: string | null) => void, file?: File) {
    void run(async () => {
      set(file ? (await media.upload(file, 'card')).assetId : null)
      setDirty(true)
    })
  }
  const categories = data['service-categories']
  const title = (
    <label className="work-field">
      Название
      <input name="title" required maxLength={500} value={name} onChange={(e) => setName(e.target.value)} />
    </label>
  )
  return (
    <section className="admin-card admin-panel">
      <button className="work-button" disabled={busy} onClick={back}>
        ← Назад
      </button>
      <div>
        <h1>{saved?.title ?? newTitles[tab]}</h1>
        {saved && <small className="admin-muted">{states[saved.status]}</small>}
      </div>
      <form
        onChange={() => setDirty(true)}
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          void run(async () => {
            const fields = catalogueFields(form, tab, data, saved, { category, photo, hero, details, characteristics })
            setSaved(await write<Row>(tab, saved, fields))
            setDirty(false)
          })
        }}
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          {tab === 'services' ? (
            <>
              <details className="admin-fold" open>
                <summary>Основное</summary>
                <div>
                  {title}
                  <label className="work-field">
                    Категория
                    <select required value={category} onChange={(e) => setCategory(e.target.value)}>
                      <option value="">Выберите категорию</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="work-field">
                    Медицинский код
                    <input name="code" maxLength={64} defaultValue={s?.medicalCode} />
                  </label>
                  <label className="work-field">
                    Краткое описание
                    <textarea name="summary" defaultValue={s?.summary} />
                  </label>
                  <label className="work-field">
                    Об услуге
                    <textarea name="description" defaultValue={s?.description} />
                  </label>
                </div>
              </details>
              {procedure && <details className="admin-fold">
                <summary>Характеристики <small>{characteristics.length} из 8</small></summary>
                <div>
                  {characteristics.map((field, i) => <div key={i} className="grid gap-2">
                    <label className="work-field">
                      Название характеристики {i + 1}
                      <input required maxLength={80} value={field.name}
                        onChange={event => setCharacteristics(characteristics.with(i, { ...field, name: event.target.value }))} />
                    </label>
                    <label className="work-field">
                      Значение характеристики {i + 1}
                      <input required maxLength={200} value={field.value}
                        onChange={event => setCharacteristics(characteristics.with(i, { ...field, value: event.target.value }))} />
                    </label>
                    <button className="work-button" type="button" onClick={() => {
                      setDirty(true)
                      setCharacteristics(characteristics.filter((_, j) => i !== j))
                    }}>Убрать характеристику {i + 1}</button>
                  </div>)}
                  {characteristics.length < 8 && <button className="work-button" type="button" onClick={() => {
                    setDirty(true)
                    setCharacteristics([...characteristics, { name: '', value: '' }])
                  }}>Добавить характеристику</button>}
                </div>
              </details>}
              <details className="admin-fold">
                <summary>
                  Фотографии <small>{[hero, photo].filter(Boolean).length} из 2</small>
                </summary>
                <div>
                  <small className="admin-muted">
                    JPG, PNG или WebP до 15 МБ.{' '}
                    {procedure ? 'Если убрать фото со страницы услуги, останется текстовый блок.' : 'Если фото отсутствует, используется общее изображение.'}
                  </small>
                  <Photo
                    placement={procedure ? { kind: 'procedure' } : { kind: 'serviceHero', slug: s?.slug, paired: s?.pairedPortraits }}
                    source={s?.defaultHero && hero && hero === s.heroImageId ? procedure : undefined}
                    label="Фото на странице услуги"
                    id={hero}
                    change={(f) => image(setHero, f)}
                  />
                  <Photo placement={{ kind: 'service', slug: s?.slug }} label="Фото для карточки" id={photo} change={(f) => image(setPhoto, f)} />
                </div>
              </details>
              <details className="admin-fold">
                <summary>Стоимость</summary>
                <div>
                  <label className="work-field">
                    Цена, ₽
                    <input
                      name="amount"
                      inputMode="decimal"
                      placeholder="Не указана"
                      defaultValue={inputAmount(s?.amount)}
                    />
                  </label>
                  <label className="work-field">
                    Старая цена, ₽<input name="old" inputMode="decimal" defaultValue={inputAmount(s?.oldAmount)} />
                  </label>
                </div>
              </details>
              <details className="admin-fold">
                <summary>Специалисты</summary>
                <div>
                  <p className="admin-muted">Филиалы определяются по выбранным специалистам.</p>
                  {people.map((person) => (
                    <label key={person.id} className="flex min-h-11 items-center gap-2">
                      <input
                        type="checkbox"
                        name="people"
                        value={person.id}
                        defaultChecked={s?.specialistIds.includes(person.id)}
                      />
                      {person.surname} {person.given}
                    </label>
                  ))}
                </div>
              </details>
              <details className="admin-fold">
                <summary>Дополнительные настройки</summary>
                <div>
                  <label className="work-field">
                    Короткое название для карточки
                    <input name="cardTitle" maxLength={500} defaultValue={s?.cardTitle} />
                  </label>
                  {details.map((d, i) => (
                    <div key={i} className="grid gap-2">
                      <label className="work-field">
                        Заголовок блока
                        <input
                          required
                          value={d.title}
                          onChange={(e) => setDetails(details.with(i, { ...d, title: e.target.value }))}
                        />
                      </label>
                      <label className="work-field">
                        Текст блока
                        <textarea
                          rows={5}
                          required
                          value={d.text}
                          onChange={(e) => setDetails(details.with(i, { ...d, text: e.target.value }))}
                        />
                      </label>
                      <button
                        type="button"
                        className="work-button"
                        onClick={() => {
                          setDetails(details.filter((_, j) => j !== i))
                          setDirty(true)
                        }}
                      >
                        Убрать блок
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="work-button"
                    onClick={() => {
                      setDetails([...details, { title: '', text: '' }])
                      setDirty(true)
                    }}
                  >
                    Добавить блок описания
                  </button>
                </div>
              </details>
            </>
          ) : (
            <>
              {title}
              <label className="work-field">
                Входит в категорию
                <select name="parent" defaultValue={initial && 'parentId' in initial ? (initial.parentId ?? '') : ''}>
                  <option value="">Самостоятельная категория</option>
                  {categories
                    .filter((c) => c.id !== saved?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          <Actions
            saved={saved}
            dirty={dirty}
            publish={() =>
              void run(async () => {
                if (saved)
                  setSaved(
                    await write(tab, saved, { status: saved.status === 'published' ? 'hidden' : 'published' }, true),
                  )
              })
            }
            remove={() =>
              void run(async () => {
                await write(tab, saved)
                goHome()
              })
            }
          />
        </fieldset>
      </form>
      {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
      {error && (
        <p role="alert">
          {error}
        </p>
      )}
      <p role="status">{busy ? 'Подождите…' : saved && !dirty ? states[saved.status] : ''}</p>
    </section>
  )
}
