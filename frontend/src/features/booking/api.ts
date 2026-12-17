import { isRecord, isText } from '../../shared/api/validation'

type BookingRequest = {
  requestId: string
  name: string
  phone: string
  comment: string
  consent: boolean
  privacy: boolean
}

export async function sendBooking(payload: BookingRequest): Promise<void> {
  const response = await fetch('/api/booking', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify(payload),
  })
  const result: unknown = await response.json().catch(() => undefined)
  if (response.status === 200 && isRecord(result) && result.ok === true && !('error' in result)) return
  if (isRecord(result) && isRecord(result.error) && isText(result.error.message)) {
    throw new Error(result.error.message)
  }
  throw new Error('Отправка заявки не подтверждена. Попробуйте ещё раз или позвоните нам.')
}
