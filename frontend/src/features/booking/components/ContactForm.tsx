import { useBookingForm } from '../useBookingForm'

export function ContactForm({ decorated = true, vacancy }: { decorated?: boolean; vacancy?: string }) {
  const { busy, message, failed, submit, onChange } = useBookingForm(vacancy)

  return <form className="booking-form" data-vacancy={vacancy ? true : undefined} onSubmit={submit} aria-busy={busy} onChange={onChange}>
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
