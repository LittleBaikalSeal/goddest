import type { BranchHours } from '../../../../../shared/contacts.mjs'

export const days = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье']

export function schedule(hours: BranchHours | null) {
  return days.map((_, i) => hours?.[i+1].map(pair => pair.join('–')).join(', ') ?? '')
}

export function parseSchedule(daysText: string[]): BranchHours {
  return Object.fromEntries(daysText.map((value, i) => {
    let last = ''
    const intervals = value.trim() ? value.split(',').map(part => {
      const match = /^\s*([01]\d|2[0-3]):([0-5]\d)\s*[-–—]\s*([01]\d|2[0-3]):([0-5]\d)\s*$/.exec(part)
      const start = match && match[1] + ':' + match[2]
      const end = match && match[3] + ':' + match[4]
      if (!start || !end || start >= end || last > start) {
        throw new Error(days[i] + '. Проверьте интервалы, например 10:00–13:00, 14:00–20:00.')
      }
      last = end
      return [start, end] as [string, string]
    }) : []
    return [i+1, intervals]
  }))
}
