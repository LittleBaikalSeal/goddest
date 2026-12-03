export const defaultContacts = [
  ['yugo-zapadnaya', 'Косметология', 'ул. Юго-Западная, д.11', '+7 (987) 688-31-15'],
  ['novosondetskiy', 'Клиника', 'б-р Новосондецкий, д. 11б', '+7 (902) 355-50-82'],
  ['ablukova', 'Клиника', 'ул. Аблукова, д.14', '+7 (902) 355-55-86'],
].map(([id, name, street, phone]) => ({
  id, address: name + ' ' + street, phone,
  mapUrl: 'https://yandex.ru/maps/?text=' + encodeURIComponent('Ульяновск, ' + street),
}))
