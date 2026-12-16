import type { Contact } from '../../../../shared/contacts.mjs'

const widgetUrl = 'https://yandex.ru/map-widget/v1/'
const organizations = new Map([
  ['ablukova', '85798943070'],
  ['novosondetskiy', '87475383722'],
  ['yugo-zapadnaya', '131019265778'],
])

export function clinicMapUrl({ id, address }: Contact) {
  const oid = organizations.get(id)
  const params = new URLSearchParams(oid
    ? { ol: 'biz', oid, z: '17' }
    : { text: 'Ульяновск, ' + address, z: '17' })
  return widgetUrl + '?' + params
}
