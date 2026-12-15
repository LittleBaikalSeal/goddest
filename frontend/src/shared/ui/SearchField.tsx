import searchIcon from '../assets/search.svg'
import './SearchField.css'

export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="site-search services-search">
      <span><img src={searchIcon} alt="" /></span>
      <input aria-label={label} type="search" placeholder="Найти подходящее" value={value}
        onChange={event => onChange(event.target.value)} />
    </label>
  )
}
