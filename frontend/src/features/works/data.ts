export const designCategories = ['Консультации', 'Контурная пластика', 'Биоревитализанты', 'Плазмотерапия']

export const catalogueCategories = [...designCategories, 'Коллагенотерапия', 'Нити', 'Эпигенетика']

export function workCategoryLabel(category: string) {
  return category === 'all' ? 'Все работы' : category
}
