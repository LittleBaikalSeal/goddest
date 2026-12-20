import searchIcon from '../assets/search.svg'
import './SearchField.css'

export function SearchField({ label, value, onChange, wide }: { wide?: boolean; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="site-search" data-wide={wide || undefined}>
      <span><img src={searchIcon} alt="" /></span>
      <input aria-label={label} type="search" placeholder="Найти подходящее" value={value}
        onChange={event => onChange(event.target.value)} />
    </label>
  )
}
