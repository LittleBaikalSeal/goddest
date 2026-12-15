import type { ReactNode } from 'react'
import './InfoRows.css'

export function InfoRow({ title, summary, icon, indicator, children, open, onOpenChange }: {
  title: string; summary?: string; icon?: string; indicator: string; children?: ReactNode; open?: boolean; onOpenChange?: (open: boolean) => void
}) {
  const content = <>
    {icon && <img className="info-row-icon" src={icon} alt="" />}
    <span className="info-row-copy">
      <strong>{title}</strong>
      {summary && <span>{summary}</span>}
    </span>
    <span className="info-row-indicator"><img src={indicator} alt="" /></span>
  </>
  return children
    ? <details className="info-row" open={open} onToggle={event => onOpenChange?.(event.currentTarget.open)}>
      <summary>{content}</summary>
      <div className="info-row-details">{children}</div>
    </details>
    : <div className="info-row"><div className="info-row-static">{content}</div></div>
}
