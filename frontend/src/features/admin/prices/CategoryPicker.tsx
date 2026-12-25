export function CategoryPicker({ names, selected, add }: {
  names: Map<string, string>
  selected: string[]
  add: (id: string) => void
}) {
  const available = Array.from(names).filter(([id]) => !selected.includes(id))
  return <select className="work-input w-full" aria-label="Добавить категорию прайса" value=""
    disabled={!available.length} onChange={event => add(event.target.value)}>
    <option value="" disabled>{available.length ? 'Добавить категорию…' : names.size ? 'Все категории выбраны' : 'В прайсе нет категорий'}</option>
    {available.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
  </select>
}
