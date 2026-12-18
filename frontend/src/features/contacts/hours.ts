import type { BranchHours } from '../../../../shared/contacts.mjs'

export const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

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
