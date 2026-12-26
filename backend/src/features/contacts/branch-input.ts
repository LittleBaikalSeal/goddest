import { z } from 'zod'

export const branchStatus = z.enum(['draft', 'published', 'hidden'])
export const branchSlug = z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
const text = z.string().trim().min(1).regex(/^[^\0\p{Cs}]*$/u)
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const day = z.array(z.tuple([time, time])).refine(intervals => {
  const sorted = [...intervals].sort(([a], [b]) => a.localeCompare(b))
  return sorted.every(([start, end], i) => start < end && (!i || sorted[i-1][1] <= start))
}, 'Интервалы должны идти от начала к концу и не пересекаться.')
const hours = z.record(z.enum(['1', '2', '3', '4', '5', '6', '7']), day)
const coordinate = (max: number) => z.number().min(-max).max(max).multipleOf(0.000001).nullable()

const phone = z.string().trim().max(32).regex(/^\+?[0-9 ()-]+$/)
  .refine(value => /^\d{5,15}$/.test(value.replace(/\D/g, '')))
const messenger = (pattern: RegExp) => z.string().trim().max(512)
  .regex(pattern, 'Проверьте ссылку на мессенджер.').nullable().optional()

const fields = z.strictObject({
  slug: branchSlug,
  name: text.nullable(),
  address: text.max(200),
  phone,
  extraPhones: z.array(phone).max(10).optional(),
  maxUrl: messenger(/^https:\/\/max\.ru\/(?:join\/)?[\w-]+\/?$/),
  telegramUrl: messenger(/^https:\/\/t\.me\/(?:\+|joinchat\/)?[\w-]+\/?$/),
  whatsappUrl: messenger(/^https:\/\/(?:wa\.me\/[1-9]\d{4,14}|chat\.whatsapp\.com\/[\w-]+|api\.whatsapp\.com\/send\?phone=[1-9]\d{4,14})$/),
  mapUrl: z.string().trim().max(4096).regex(/^https?:\/\/[^/\s]+/i).refine(value => {
    const url = URL.parse(value)
    return url && !url.username && !url.password && !/[\s\\\p{Cc}]/u.test(value)
  }).transform(value => new URL(value).href),
  mapOid: z.string().regex(/^[1-9]\d*$/).nullable(),
  latitude: coordinate(90),
  longitude: coordinate(180),
  timezone: z.literal('Europe/Ulyanovsk').default('Europe/Ulyanovsk'),
  hours: hours.nullable(),
  directions: z.array(z.strictObject({ title: text, text })),
  entrance: text.nullable(),
  position: z.int().min(0).max(99999),
})
function paired(point: { latitude: number | null; longitude: number | null }) {
  return (point.latitude === null) === (point.longitude === null)
}
const pairError = { path: ['latitude'], message: 'Укажите обе координаты или оставьте обе пустыми.' }
function uniquePhones(data: { phone: string; extraPhones?: string[] }) {
  const numbers = [data.phone, ...data.extraPhones ?? []].map(number => number.replace(/\D/g, '').replace(/^8(?=\d{10}$)/, '7'))
  return numbers.length === new Set(numbers).size
}
const duplicatePhone = { path: ['extraPhones'], message: 'Телефоны не должны повторяться.' }
export const updateBranch = fields.refine(paired, pairError).refine(uniquePhones, duplicatePhone)
export type BranchInput = z.infer<typeof updateBranch>
export const createBranch = fields.extend({
  id: z.uuidv4().optional(),
  name: fields.shape.name.default(null),
  mapOid: fields.shape.mapOid.default(null),
  latitude: fields.shape.latitude.default(null),
  longitude: fields.shape.longitude.default(null),
  hours: fields.shape.hours.default(null),
  directions: fields.shape.directions.default([]),
  entrance: fields.shape.entrance.default(null),
  position: fields.shape.position.default(0),
}).refine(paired, pairError).refine(uniquePhones, duplicatePhone)
export const gallery = z.strictObject({
  assetIds: z.array(z.uuid().toLowerCase()).max(100000)
    .refine(ids => new Set(ids).size === ids.length, 'Фотографии не должны повторяться.'),
})
