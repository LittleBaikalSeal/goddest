import type { ReactNode } from 'react'
import { SearchField } from './SearchField'
import './CatalogueToolbar.css'

export function CatalogueToolbar({ children, label, query, onChange }: {
  children: ReactNode; label: string; query: string; onChange: (value: string) => void
}) {
  return <div className="catalogue-toolbar">
    {children}
    <SearchField label={label} value={query} onChange={onChange} />
  </div>
}

export function CatalogueMessage({ children }: { children: ReactNode }) {
  return <p className="catalogue-message" role="status">{children}</p>
}
