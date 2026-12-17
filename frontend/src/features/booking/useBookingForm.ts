import { useRef, useState, type FormEvent } from 'react'
import { createRequestId } from '../../shared/api/createRequestId'
import { sendBooking } from './api'

export function useBookingForm(vacancy?: string) {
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
      setFailed(true)
      setMessage('Проверьте номер: введите 10 цифр или номер с +7.')
      return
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
    setBusy(true)
    setFailed(false)
    setMessage('')
    try {
      requestId.current ??= createRequestId()
      if (!requestId.current) throw new Error('Не удалось создать номер заявки. Обновите страницу или откройте сайт в другом браузере.')
      await sendBooking({
        requestId: requestId.current,
        name: String(data.get('name') ?? '').trim(),
        phone,
        comment: String(data.get('comment') ?? '').trim(),
        consent: data.get('consent') === 'on',
        privacy: data.get('privacy') === 'on',
      })
      setMessage('Спасибо! Заявка отправлена. Мы свяжемся с вами.')
      form.reset()
      requestId.current = null
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error && !(error instanceof TypeError) && error.name !== 'TimeoutError' ? error.message : 'Не удалось дождаться ответа. Попробуйте отправить заявку ещё раз.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  function onChange() {
    requestId.current = null
    setMessage('')
  }

  return { busy, message, failed, submit, onChange }
}
