import { useEffect, useState, type FormEvent } from 'react'
import type { Contact } from '../../../../../shared/contacts.mjs'
import { adminRequest } from '../api'

export function ContactsAdmin({ goHome }: { goHome: () => void }) {
  const [contacts, setContacts] = useState<Contact[]>()
  const [error, setError] = useState(false)
  const [adding, setAdding] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void adminRequest('/contacts', { signal: controller.signal })
      .then(response => response.json())
      .then(data => { if (!controller.signal.aborted) setContacts(data) })
      .catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [attempt])

  return (
    <section className="admin-card space-y-5 rounded-3xl p-4 sm:p-6">
      <button type="button" className="work-button" onClick={goHome}>← Назад</button>
      <h1 className="text-2xl font-medium">Контакты</h1>
      {error ? <div role="alert">Не удалось загрузить контакты. <button className="work-button" onClick={() => {
        setError(false)
        setAttempt(previous => previous + 1)
      }}>Повторить</button></div> : !contacts && <p role="status">Загружаем контакты…</p>}
      {contacts && <>
        {!adding && <button className="work-button admin-action" onClick={() => setAdding(true)}>Добавить контакт</button>}
        {adding && <ContactEditor onCancel={() => setAdding(false)} onCreate={contact => {
          setContacts(previous => [...(previous ?? []), contact])
          setAdding(false)
        }} />}
        {!contacts.length && !adding && <p className="admin-muted">Контактов пока нет.</p>}
        {contacts.map(contact => <ContactEditor key={contact.id} initial={contact} onDelete={() => {
          setContacts(previous => previous?.filter(item => item.id !== contact.id))
        }} />)}
      </>}
    </section>
  )
}

const emptyContact: Contact = { id: '', address: '', phone: '', mapUrl: '' }

type EditorProps =
  | { initial: Contact; onDelete: () => void; onCreate?: never; onCancel?: never }
  | { initial?: undefined; onCreate: (contact: Contact) => void; onCancel: () => void; onDelete?: never }

function ContactEditor({ initial, onCreate, onCancel, onDelete }: EditorProps) {
  const [contact, setContact] = useState(initial ?? emptyContact)
  const [saved, setSaved] = useState(initial ?? emptyContact)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  function change(key: 'address' | 'mapUrl' | 'phone', value: string) {
    setContact(previous => ({ ...previous, [key]: value }))
    setNotice('')
    setError('')
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await adminRequest(initial ? '/contacts/' + initial.id : '/contacts', {
        method: initial ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(contact),
      })
      const updated: Contact = await response.json()
      if (onCreate) {
        onCreate(updated)
        return
      }
      setSaved(updated)
      setContact(updated)
      setNotice('Контакты сохранены.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось сохранить контакты.')
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (!initial || !onDelete || busy || !window.confirm(`Удалить контакт «${saved.address}» с сайта?`)) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await adminRequest('/contacts/' + initial.id, { method: 'DELETE' })
      onDelete()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось удалить контакт.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save} className="border-t border-[var(--admin-border)] pt-4">
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <legend className="mb-3 max-w-full text-lg font-medium wrap-anywhere">{initial ? saved.address : 'Новый контакт'}</legend>
        <label className="work-field">Адрес
          <input required maxLength={200} value={contact.address} onChange={e => change('address', e.target.value)} />
        </label>
        <label className="work-field">Ссылка на карту
          <input type="url" required maxLength={4096} placeholder="https://" value={contact.mapUrl} onChange={e => change('mapUrl', e.target.value)} />
        </label>
        <label className="work-field">Номер телефона
          <input type="tel" required maxLength={40} value={contact.phone} onChange={e => change('phone', e.target.value)} />
        </label>
        {error && <p className="work-error text-sm" role="alert">{error}</p>}
        <button className="work-button admin-action justify-self-start" disabled={busy || contact === saved}>
          Сохранить контакты
        </button>
        {initial
          ? <button type="button" className="work-button work-danger justify-self-start" onClick={remove}>Удалить контакт</button>
          : <button type="button" className="work-button justify-self-start" onClick={onCancel}>Отмена</button>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
      </fieldset>
    </form>
  )
}
