import type { Branch, BranchHours } from '../../../../shared/contacts.mjs'

export const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

function minutes(value: string) {
  if (!/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(value)) return NaN
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

export function validHours(hours: BranchHours) {
  return weekdays.every((_, index) => hours[index + 1].every(([start, end]) =>
    minutes(start) < (end === '24:00' ? 1440 : minutes(end))))
}

export function openingHours(hours: BranchHours) {
  const groups: { first: string; last: string; time: string }[] = []
  weekdays.forEach((day, i) => {
    const time = hours[i + 1].map(pair => pair.join(' – ')).join(', ') || 'выходной'
    const previous = groups.at(-1)
    if (previous?.time === time) previous.last = day
    else groups.push({ first: day, last: day, time })
  })
  return groups.map(({ first, last, time }) => (first === last ? first : first + '–' + last) + ' ' + time)
}

export function commonOpeningHours(branches: Branch[]) {
  const first = branches[0]?.hours
  if (!first) return
  const lines = openingHours(first)
  const schedule = lines.join('\n')
  if (branches.every(({ hours }) => hours && openingHours(hours).join('\n') === schedule)) return lines
}
