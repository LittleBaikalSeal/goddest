import { useState } from 'react'
import { AdminDialog } from '../AdminDialog'
import { inputAmount, write } from '../content'
import { useEditorBack, type Props } from '../useEditorBack'
import { errorText, priceFields, type ServiceRow } from './model'

export function PriceEditor({ row, saved, ...props }: Props & {
  row: ServiceRow
  saved: (updated: ServiceRow) => void
}) {
  const [value, setValue] = useState(inputAmount(row.amount))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = value !== inputAmount(row.amount)
  const back = useEditorBack(props, dirty, busy)

  async function save() {
    setBusy(true)
    setError('')
    try {
      saved(await write('services', row, priceFields(row, value)))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return <AdminDialog title={row.title} onCancel={back}>
    <form className="admin-actions" onSubmit={event => { event.preventDefault(); void save() }}>
      <label className="work-field">
        Цена, ₽<input inputMode="decimal" disabled={busy} value={value} onChange={event => setValue(event.target.value)} />
      </label>
      <button className="work-button admin-action" disabled={busy || !dirty}>Сохранить</button>
      <button type="button" className="work-button" disabled={busy} onClick={back}>Отмена</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </AdminDialog>
}
