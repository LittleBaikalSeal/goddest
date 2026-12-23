export { Booking } from './components/Booking'
export { ContactForm } from './components/ContactForm'

export const bookingSectionEnabled = false

export function bookingLink(page = '') {
  return bookingSectionEnabled ? page + '#booking' : 'https://клиника.богиня73.рф/book'
}
