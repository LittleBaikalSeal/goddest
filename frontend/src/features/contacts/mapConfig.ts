import type { Branch } from '../../../../shared/contacts.mjs'

export function clinicMapUrl({ mapOid, address, latitude, longitude }: Branch) {
  const params = new URLSearchParams({ z: '17' })
  if (mapOid) {
    params.set('ol', 'biz')
    params.set('oid', mapOid)
  } else if (latitude !== null && longitude !== null) {
    params.set('ll', longitude + ',' + latitude)
    params.set('pt', longitude + ',' + latitude + ',pm2rdm')
  } else {
    params.set('text', 'Ульяновск, ' + address)
  }
  return 'https://yandex.ru/map-widget/v1/?' + params
}
