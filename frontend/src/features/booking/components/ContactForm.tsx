import { useState } from 'react'
import { useBookingForm } from '../useBookingForm'

export function ContactForm({ decorated = true, vacancy }: { decorated?: boolean; vacancy?: string }) {
  const { busy, message, failed, submit, onChange, validatePhone } = useBookingForm(vacancy)
  const [expanded, setExpanded] = useState(false)
  const buttonMessage = vacancy ? '' : message
  const sent = Boolean(buttonMessage && !failed)
  const label = vacancy ? 'Подать заявку' : 'Записаться на приём'

  return <form className="booking-form" data-vacancy={vacancy ? true : undefined} onSubmit={submit} aria-busy={busy} onChange={onChange}>
    {decorated && <h3 className="booking-form-heading">Форма связи</h3>}
    <fieldset disabled={busy} className="booking-fields">
      <label>Ваше имя<input name="name" autoComplete="name" placeholder="Введите ваше имя" required maxLength={100} pattern=".*\S.*" /></label>
      <label>Ваш номер<input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+7 999 999 99 99"
        required maxLength={25} onInput={validatePhone} onInvalid={validatePhone} /></label>
      <button className="booking-comment-toggle button-feedback" type="button" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>Комментарий</button>
      <label className="booking-comment">Комментарий<textarea name="comment" placeholder="Введите комментарий" maxLength={2000} /></label>
    </fieldset>
    <fieldset disabled={busy} className="booking-consents">
      <label><input name="consent" type="checkbox" required /><span>Предоставляю согласие на обработку персональных данных</span></label>
      <label><input name="privacy" type="checkbox" required /><span>С политикой конфиденциальности ознакомлен(а)</span></label>
    </fieldset>
    <button className="button-feedback button-feedback-dark" type="submit" disabled={busy || sent} data-sent={sent} data-error={Boolean(buttonMessage && failed)} aria-live="polite">
      {busy ? 'Отправляем…' : buttonMessage || label}
    </button>
    {vacancy && message && <p className="booking-result" role={failed ? 'alert' : 'status'}>{message}</p>}
  </form>
}
