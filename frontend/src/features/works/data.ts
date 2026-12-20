export const designCategories = ['Консультации', 'Контурная пластика', 'Биоревитализанты', 'Плазмотерапия']


export function workCategoryLabel(category: string) {
  return category === 'all' ? 'Все работы' : category
}
