// Desktop filter widths from Figma 4260:2290, in display order.
export const filterWidths = new Map([
  ['Консультации', 167],
  ['Контурная пластика', 215],
  ['Биоревитализанты', 205],
  ['Плазмотерапия', 180],
])

export const catalogueCategories = [...filterWidths.keys(), 'Коллагенотерапия', 'Нити', 'Эпигенетика']

export function workCategoryLabel(category: string) {
  return category === 'all' ? 'Все работы' : category
}
