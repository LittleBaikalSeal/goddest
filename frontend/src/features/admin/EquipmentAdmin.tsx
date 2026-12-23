import { useEffect, useState, type FormEvent } from 'react'
import type { Equipment } from '../about'
import { list, states, write, type Version } from './content'
import { useEditorBack, type Props } from './useEditorBack'

type Machine = Equipment & { revision: string }
type Service = Pick<Version, 'id' | 'status'> & { title: string }

function EquipmentEditor({ item, services, registerBack, goHome }: Props & { item: Machine; services: Service[] }) {
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const back = useEditorBack({ registerBack, goHome }, dirty, busy)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const tags = form.getAll('tag').map(value => String(value).trim()).filter(Boolean)
    if (new Set(tags).size !== tags.length) {
      setError('Характеристики не должны повторяться.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await write('equipment', item, { tags, effect: form.get('effect'), serviceIds: form.getAll('services') })
      goHome()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось сохранить.')
      setBusy(false)
    }
  }

  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
    <h1>{item.title}</h1>
    <form onSubmit={save} onChange={() => setDirty(true)}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        {[0, 1, 2].map(index => <label key={index} className="work-field">
          Характеристика {index + 1}
          <input name="tag" defaultValue={item.tags[index]} maxLength={26} />
        </label>)}
        <label className="work-field">
          Эффект
          <textarea name="effect" defaultValue={item.effect} maxLength={280} />
        </label>
        <details className="admin-fold">
          <summary>Связанные услуги</summary>
          <div>
            {services.map(service => <label key={service.id} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="services" defaultChecked={item.services.some(s => s.id === service.id)}
                value={service.id} />
              <span className="wrap-anywhere">{service.title} · {states[service.status]}</span>
            </label>)}
            {!services.length && <p>В каталоге пока нет услуг.</p>}
          </div>
        </details>
        {error && <p role="alert">{error}</p>}
        <button className="work-button admin-action" disabled={!dirty}>Сохранить</button>
      </fieldset>
    </form>
  </section>
}

export default function EquipmentAdmin({ registerBack, goHome }: Props) {
  const [data, setData] = useState<{ items: Machine[]; services: Service[] }>()
  const [attempt, retry] = useState(0)
  const [item, edit] = useState<Machine>()
  const [error, setError] = useState('')
  function refresh() {
    edit(undefined)
    setError('')
    setData(undefined)
    retry(value => value + 1)
  }

  useEffect(() => {
    if (!item) return registerBack(goHome)
  }, [goHome, item, registerBack])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void Promise.all([list<Machine>('equipment', signal), list<Service>('services', signal)])
      .then(([items, services]) => {
        if (!signal.aborted) setData({ items, services })
      })
      .catch(() => {
        if (!signal.aborted) setError('Не удалось загрузить аппараты и услуги.')
      })
    return () => controller.abort()
  }, [attempt])

  if (item && data) return <EquipmentEditor item={item} services={data.services} registerBack={registerBack} goHome={refresh} />
  return <section className="admin-card admin-panel">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <h1>Аппараты</h1>
    {error ? <div role="alert">{error} <button className="work-button" onClick={refresh}>Повторить</button></div>
      : !data ? <p>Загружаем…</p>
        : data.items.map(machine => <button key={machine.id} className="work-button text-left" onClick={() => edit(machine)}>
          {machine.title} <small className="admin-muted block">/equipment/{machine.slug}</small>
        </button>)}
  </section>
}
