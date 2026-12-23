import { useState, type FormEvent } from 'react'

// Neither the booking API nor a job application via mailto is available in this snapshot.
export function useBookingForm() {
  const [message, setMessage] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('В демоверсии отправка заявок отключена.')
  }
  return {
    busy: false,
    message,
    failed: Boolean(message),
    submit,
    onChange: () => setMessage(''),
    validatePhone: undefined,
  }
}
