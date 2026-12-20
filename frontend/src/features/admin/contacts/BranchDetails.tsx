import type { BranchFields } from '../../../../../shared/contacts.mjs'
import { days } from './schedule'

export function BranchDetails({ fields, change, times, changeTimes }: {
  fields: BranchFields; change: (patch: Partial<BranchFields>) => void
  times: string[]; changeTimes: (times: string[]) => void
}) {
  return <details className="admin-fold">
    <summary className="cursor-pointer py-2">Карта, график и проезд</summary>
    <div className="grid min-w-0 gap-3 py-2">
      <label className="work-field">Название филиала
        <input value={fields.name ?? ''} onChange={e => change({ name: e.target.value || null })} />
      </label>
      <label className="work-field">Идентификатор организации на Яндекс Картах
        <input inputMode="numeric" pattern="[1-9][0-9]*" value={fields.mapOid ?? ''} onChange={e => change({ mapOid: e.target.value || null })} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        {(['latitude','longitude'] as const).map(key => {
          const max = key === 'latitude' ? 90 : 180
          return <label className="work-field" key={key}>{key === 'latitude' ? 'Широта' : 'Долгота'}
            <input type="number" step="0.000001" min={-max} max={max} value={fields[key] ?? ''}
              onChange={e => change({ [key]: e.target.value ? e.target.valueAsNumber : null })} />
          </label>
        })}
      </div>
      <label><input type="checkbox" checked={fields.hours !== null} onChange={e => change({ hours: e.target.checked ? {} : null })} /> Указать график работы</label>
      {fields.hours && <>
        <p className="admin-muted text-sm">Например, 10:00–13:00, 14:00–20:00. Пустой день — выходной.</p>
        {days.map((day,i) => <label key={day} className="work-field">{day}
          <input value={times[i]} onChange={e => changeTimes(times.map((value,j) => i === j ? e.target.value : value))} />
        </label>)}
      </>}
      {fields.directions.map((route,i) => <div key={i} className="grid min-w-0 gap-2">
        <label className="work-field">Направление {i+1}
          <input required value={route.title} onChange={e => change({ directions: fields.directions.map((r,j) => i === j ? { ...r, title:e.target.value } : r) })} />
        </label>
        <label className="work-field">Как проехать
          <textarea required rows={3} value={route.text} onChange={e => change({ directions: fields.directions.map((r,j) => i === j ? { ...r, text:e.target.value } : r) })} />
        </label>
        <button type="button" className="work-button justify-self-start" onClick={() => change({ directions: fields.directions.filter((_,j) => i !== j) })}>Убрать направление</button>
      </div>)}
      <button type="button" className="work-button justify-self-start" onClick={() => change({ directions: [...fields.directions, { title:'', text:'' }] })}>Добавить направление</button>
      <label className="work-field">Как найти вход
        <textarea value={fields.entrance ?? ''} onChange={e => change({ entrance: e.target.value || null })} />
      </label>
    </div>
  </details>
}
