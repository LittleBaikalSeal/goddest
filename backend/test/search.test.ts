import assert from 'node:assert/strict'
import test from 'node:test'
import { matchesSearch, searchTerms, searchText } from '../../shared/search.mjs'

test('search combines partial terms across fields without order, case or е/ё distinctions', () => {
  const text = searchText('Приём', undefined, 'Петрова Анна', 'Чистка лица')
  assert(matchesSearch(text, searchTerms('  ЛИЦА   прием ПЕТР  ')))
  assert(matchesSearch(text, searchTerms('Пётр')))
  assert(!matchesSearch(text, searchTerms('приём массаж')))
  assert(matchesSearch(text, searchTerms('  ')))
})

test('search normalizes grouped prices without joining distinct fields or changing medical codes', () => {
  const text = searchText('A11.01.002', '1 500 000 ₽')
  assert(matchesSearch(text, searchTerms('1 500 000 A11.01')))
  assert(matchesSearch(text, searchTerms('1500000')))
  assert(!matchesSearch(searchText('5', '000'), searchTerms('5000')))
  assert.deepEqual(searchTerms('Ёж еж ЕЖ'), ['еж'])
})
