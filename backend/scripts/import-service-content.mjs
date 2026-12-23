// Verified against https://богиня73.рф/uslugi/ on 2026-12-23.
// The same snapshot is used for new catalogues and for the one-time backfill.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { databaseConfig } from '../dist/config.js'
import { recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'

const services = {
  // lechenie-akne/
  acne: {
    title: 'Лечение акне',
    description: 'Акне — хроническое воспалительное заболевание кожи',
    characteristics: [
      { name: 'Зоны высыпаний', value: 'Лицо, грудь, спина' },
      { name: 'Первичный приём', value: 'Осмотр кожи и разбор домашнего ухода' },
      { name: 'Обследование', value: 'По показаниям' },
      { name: 'План лечения', value: 'Индивидуальный' },
      { name: 'Возможные процедуры', value: 'Фотолечение, пилинги, карбокситерапия' },
    ],
  },
  // inekczionnaya-kosmetologiya/
  injections: {
    title: 'Инъекционная косметология',
    description: 'В клинике проводят контурную пластику, ботулинотерапию и биоревитализацию. В перечень услуг также входят коллагеностимуляция, мезотерапия и плазмотерапия.',
    characteristics: [
      { name: 'Зоны воздействия', value: 'Лицо и тело' },
      { name: 'Продолжительность', value: '30–60 минут' },
      { name: 'Процедуры', value: 'Контурная пластика, ботулинотерапия, биоревитализация' },
      { name: 'Плазмотерапия', value: 'Для лица и волос' },
    ],
  },
  // esteticheskaya-kosmetologiya/
  aesthetics: {
    title: 'Эстетическая косметология',
    description: 'В «Богине» можно записаться на чистку лица, пилинг или массаж. В комплексный уход «Свежее лицо» входят очищение, пилинг, массаж и альгинатная маска.',
    characteristics: [
      { name: 'Зона воздействия', value: 'Лицо и шея' },
      { name: 'Продолжительность', value: '30–60 минут' },
      { name: 'Количество посещений', value: '2–5' },
      { name: 'Длительность курса', value: '3 месяца' },
      { name: 'Процедуры', value: 'Пилинги, чистка лица, маски и массаж' },
    ],
  },
  // apparatnaya-kosmetologiya/
  hardware: {
    title: 'Аппаратная косметология',
    description: 'Для лица и тела в клинике используют лазерные, световые и радиочастотные методики. Косметолог настраивает аппарат с учётом типа кожи, возраста и задачи процедуры.',
    characteristics: [
      { name: 'Зоны воздействия', value: 'Лицо и тело' },
      { name: 'Продолжительность', value: '30–60 минут' },
      { name: 'Методики', value: 'Фотолечение, РФ-лифтинг, лазерная биоревитализация' },
      { name: 'Массаж тела', value: 'Вакуумно-роликовый массаж VelaShape' },
    ],
  },
  // udalenie-novoobrazovanij/
  'skin-lesion-removal': {
    title: 'Удаление новообразований',
    description: 'Врач-дерматолог осматривает родинки, папилломы и кератомы. Прежде чем принять решение об удалении, врач при необходимости назначает дополнительные исследования, например дерматоскопию.',
    characteristics: [
      { name: 'Зоны воздействия', value: 'Лицо и тело' },
      { name: 'Продолжительность', value: '30–40 минут' },
      { name: 'Количество посещений', value: '1–2' },
      { name: 'Специалист', value: 'Врач-дерматолог' },
      { name: 'Обезболивание', value: 'Местная анестезия при необходимости' },
    ],
  },
  // triholog/
  trichology: {
    title: 'Трихолог',
    description: 'При выпадении и истончении волос трихолог выясняет возможные причины изменений. Обследование может включать лабораторные анализы и исследование волос. По результатам врач подбирает лечение.',
    characteristics: [
      { name: 'Зона воздействия', value: 'Волосистая часть головы' },
      { name: 'Продолжительность', value: '30–60 минут' },
      { name: 'Приём', value: 'Консультация трихолога' },
      { name: 'Процедуры', value: 'Мезотерапия волос, плазмотерапия, карбокситерапия' },
    ],
  },
  // korrekciya-figury/ — keep the previously accepted copy.
  'body-contouring': {
    title: 'Коррекция фигуры',
    description: 'В клинике «Богиня» для коррекции контуров тела применяют ручной массаж, обёртывания и аппаратные методики. Специалист подбирает программу с учётом состояния здоровья, возраста и типа кожи.',
    characteristics: [
      { name: 'Зона воздействия', value: 'Тело' },
      { name: 'Продолжительность', value: '30–60 минут' },
      { name: 'Процедуры', value: 'Массаж, обёртывания, аппаратные процедуры по телу' },
      { name: 'Метод', value: 'Безоперационный' },
      { name: 'Подбор программы', value: 'Индивидуально' },
    ],
  },
  // lazernaya-epilyatsiya/ — the summary and the per-zone example differ on the minimum.
  'hair-removal': {
    title: 'Удаление волос',
    description: 'В клинике проводят лазерную эпиляцию лица и тела. Можно выбрать отдельную зону, например подмышки, бикини, руки или ноги. Время сеанса зависит от площади обработки.',
    characteristics: [
      { name: 'Зоны воздействия', value: 'Лицо и тело' },
      { name: 'Продолжительность', value: 'До 90 минут' },
      { name: 'Интервал между сеансами', value: '4–8 недель в зависимости от зоны' },
      { name: 'Длительность курса', value: '6–12 месяцев' },
      { name: 'Типы лазеров', value: 'Диодный и александритовый' },
    ],
  },
  // massazh/spa/
  spa: {
    title: 'СПА-ПРОГРАММЫ в клинике «Богиня»',
    description: 'В «Богине» есть СПА-программы для одного гостя и для двоих. В «Сакуру» входят массаж тела с аромамаслами, массаж лица и чайная церемония. «Эдем для двоих» сочетает ароматерапию, скрабирование ног, массаж тела и парафинотерапию рук.',
    characteristics: [
      { name: 'Формат', value: 'Индивидуально или вдвоём' },
      { name: 'Продолжительность', value: 'От 1 ч 30 мин до 2 ч 50 мин' },
      { name: 'Процедуры', value: 'Массаж, скрабирование, обёртывания' },
      { name: 'Парные программы', value: '«Эдем для двоих», «Свидание для двоих»' },
      { name: 'Подарочный сертификат', value: 'На СПА-комплекс' },
    ],
  },
}

export function initialServiceContent(slug, title) {
  if (!Object.hasOwn(services, slug)) return { description: '' }
  const { title: expected, description, characteristics } = services[slug]
  assert.equal(title, expected, 'Проверьте соответствие услуги ' + slug)
  return { description, characteristics }
}

async function backfill(db) {
  const requestId = randomUUID()
  const { rows } = await db.query(
    `SELECT id,slug,title,revision,description,characteristics
       FROM services WHERE slug=ANY($1::text[]) ORDER BY id FOR UPDATE`,
    [Object.keys(services)],
  )
  assert.equal(rows.length, Object.keys(services).length, 'Сначала проверьте импорт каталога')

  const updated = []
  for (const service of rows) {
    // An editor may have deliberately cleared a previously imported field.
    const done = await db.query(
      `SELECT FROM admin_audit WHERE entity='services' AND entity_id=$1
         AND (action='services.content-import' OR
              (action='services.import' AND changes->'fields' ? 'characteristics')) LIMIT 1`,
      [service.id],
    )
    if (done.rowCount || (service.description && service.characteristics.length)) continue
    const content = initialServiceContent(service.slug, service.title)
    const fields = []
    if (!service.description) fields.push('description')
    if (!service.characteristics.length) fields.push('characteristics')
    const { rows: [saved] } = await db.query(
      'UPDATE services SET description=$2, characteristics=$3 WHERE id=$1 RETURNING revision',
      [service.id, service.description || content.description,
        JSON.stringify(service.characteristics.length ? service.characteristics : content.characteristics)],
    )
    await recordChange(db, {
      actor: 'system', requestId, action: 'services.content-import', entity: 'services', entityId: service.id,
      oldRevision: service.revision, newRevision: saved.revision, fields,
    })
    updated.push(service.slug)
  }
  return updated
}

if (import.meta.main) {
  const pool = createPool(databaseConfig(process.env))
  try {
    assert.ok(await schemaReady(pool), 'Проверьте миграции каталога')
    const updated = await transaction(pool, backfill)
    console.log('Обновлено услуг', updated.length, updated)
  } finally {
    await pool.end()
  }
}
