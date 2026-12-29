import type { Service } from '../services'
import type { Work } from './types'

export function workDirections(items: Work[] | null, services: Service[]) {
  const used = new Set(items?.flatMap(work => work.serviceIds))
  const directions = services.filter(service => used.has(service.id))
  return new Map(directions.map(({ id, title }) => [id, title]))
}
