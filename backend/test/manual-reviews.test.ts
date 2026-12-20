import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fields, links } from '../src/features/reviews/store.js'
import { reviewLimits } from '../src/features/reviews/media.js'

const draft = {
  author: 'Отзыв пациента', date: '2026-12-02', branchId: null, source: 'manual', rating: 4.3,
  text: 'Спасибо!\n<b>Текст</b>', photos: [], video: null, serviceIds: [], specialistIds: [], status: 'pending',
}

test('manual review formats and optional links', () => {
  const id = randomUUID()
  assert.deepEqual(fields.parse(draft), draft)
  for (const media of [{ photos: [id] }, { video: id }, { photos: [id], video: randomUUID() }]) {
    const data = { ...draft, text: '', source: '2gis', ...media }
    assert.deepEqual(fields.parse(data), data)
  }
  assert.equal(links.safeParse({ serviceIds: [id], specialistIds: [], text: 'Правка' }).success, false)
  assert.equal(links.safeParse({ serviceIds: [id], specialistIds: [] }).success, true)
})

test('invalid manual review inputs are rejected before saving', () => {
  const id = randomUUID()
  const invalid = [{ text: '  ' }, { text: 'а'.repeat(reviewLimits.text + 1) }, { date: '2026-02-29' },
    { author: '' }, { source: 'other' }, { photos: [id, id] }, { specialistIds: [id,id] },
    { photos: Array.from({ length: reviewLimits.photos + 1 }, () => randomUUID()) },
    { serviceIds: ['slug'] }, { branchId: 'slug' }, { video: 'https://example.com' },
    ...[NaN, Infinity, 0, 5.1, null, '4'].map(rating => ({ rating }))]
  for (const patch of invalid) assert.equal(fields.safeParse({ ...draft, ...patch }).success, false)
})
