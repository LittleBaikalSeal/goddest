import desktopWoman from '../assets/woman-desktop.webp'
import desktopBranch from '../assets/branch-desktop.webp'
import { useRef, useState, type FormEvent } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { useContacts } from '../../contacts'
import bookingBranch from '../../../shared/assets/booking-branch.png'
import bookingWoman from '../assets/booking-woman.png'
import clinicPhoto from '../../../shared/assets/clinic.png'
import lightBadge from '../assets/map-badge-light.png'
import mapBadge from '../assets/map-badge.svg'
import './Booking.css'

export function Booking({ decorated = false, detail = false }: { decorated?: boolean; detail?: boolean }) {
  const clinics = useContacts()
  return <section id="booking" className="booking overflow-hidden" aria-labelledby="booking-heading">
    <h2 id="booking-heading" className="sr-only">Запись на приём</h2>
    <SectionMarquee title="Запись" subtitle="Форма" />
    <div className="booking-body">
      <div className="booking-panel" data-decorated={decorated} data-detail={detail}>
        {decorated && (
          <div className="booking-art" aria-hidden="true">
            <picture><source media="(min-width: 960px)" srcSet={desktopBranch} /><img src={bookingBranch} alt="" className="booking-branch" loading="lazy" /></picture>
            <picture><source media="(min-width: 960px)" srcSet={desktopWoman} /><img src={bookingWoman} alt="" className="booking-woman" loading="lazy" /></picture>
          </div>
        )}
        <div className="booking-intro">
          <div className="booking-intro-copy">
            <h3>Если вы затрудняетесь<br />с выбором услуги</h3>
            <p>Оставьте заявку и мы свяжемся с вами,<br />чтобы помочь и ответить на все вопросы</p>
          </div>
          <address className="booking-contacts" aria-label="Адреса и телефоны клиник">
            {clinics.map(clinic => <div key={clinic.id} className="booking-clinic">
              <span className="booking-clinic-images" aria-hidden="true"><span className="booking-clinic-photo"><img src={clinicPhoto} alt="" loading="lazy" /></span><picture className="booking-map-badge">
                <source media="(min-width: 960px)" srcSet={lightBadge} />
                <img src={mapBadge} alt="" />
              </picture></span>
              <div className="booking-clinic-copy"><a href={clinic.mapUrl} target="_blank" rel="noopener noreferrer">{clinic.address}</a><a href={'tel:' + clinic.phone.replace(/[^+\d]/g, '')}>{clinic.phone}</a></div>
            </div>)}
          </address>
        </div>
        <ContactForm decorated={decorated} />
      </div>
    </div>
  </section>
}

export function ContactForm({ decorated = true, vacancy }: { decorated?: boolean; vacancy?: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const requestId = useRef<string | null>(null)
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const form = event.currentTarget
    if (!form.reportValidity()) return
    const data = new FormData(form)
    const phone = String(data.get('phone') ?? '').replace(/[^\d+]/g, '')
    if (!/^(?:\+7|7|8)\d{10}$/.test(phone) && !/^\d{10}$/.test(phone)) {
      setFailed(true); setMessage('Проверьте номер: введите 10 цифр или номер с +7.'); return
    }
    if (vacancy) {
      const subject = encodeURIComponent('Отклик на вакансию «' + vacancy + '»')
      const body = encodeURIComponent([data.get('name'), phone, data.get('comment')].join('\r\n'))
      setFailed(false)
      setMessage('Завершите отправку в почтовом приложении. Если оно не открылось, напишите на bogynya73@gmail.com.')
      window.location.href = `mailto:bogynya73@gmail.com?subject=${subject}&body=${body}`
      return
    }
    submitting.current = true
    setBusy(true); setFailed(false); setMessage('')
    requestId.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/booking', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({ requestId: requestId.current, name: String(data.get('name') ?? '').trim(), phone,
          comment: String(data.get('comment') ?? '').trim(), consent: data.get('consent') === 'on', privacy: data.get('privacy') === 'on' }),
      })
      const result = await response.json().catch(() => undefined)
      if (!response.ok) throw new Error(result?.error?.message || 'Не удалось отправить заявку. Попробуйте позже или позвоните нам.')
      setMessage('Спасибо! Заявка отправлена. Мы свяжемся с вами.'); form.reset(); requestId.current = null
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error && !(error instanceof TypeError) && error.name !== 'TimeoutError' ? error.message : 'Не удалось дождаться ответа. Попробуйте отправить заявку ещё раз.')
    } finally { submitting.current = false; setBusy(false) }
  }

  return <form className="booking-form" onSubmit={submit} aria-busy={busy} onChange={() => { requestId.current = null; setMessage('') }}>
    {decorated && <h3 className="booking-form-heading">Форма связи</h3>}
    <fieldset disabled={busy} className="booking-fields">
      <label>Ваше имя<input name="name" autoComplete="name" placeholder="Введите ваше имя" required maxLength={100} pattern=".*\S.*" /></label>
      <label>Ваш номер<input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+7 999 999 99 99" required maxLength={25} /></label>
      <label>Комментарий<textarea name="comment" placeholder="Введите комментарий" maxLength={2000} /></label>
    </fieldset>
    <fieldset disabled={busy} className="booking-consents">
      <label><input name="consent" type="checkbox" required /><span>Предоставляю согласие на обработку персональных данных</span></label>
      <label><input name="privacy" type="checkbox" required /><span>С политикой конфиденциальности ознакомлен(а)</span></label>
    </fieldset>
    <button type="submit" disabled={busy}>{busy ? 'Отправляем…' : vacancy ? 'Подать заявку' : 'Записаться на приём'}</button>
    {message && <p className="booking-result" role={failed ? 'alert' : 'status'}>{message}</p>}
  </form>
}
