import type { ReactNode } from 'react'
import './DetailHero.css'

export function DetailHero({ title, media, children, actions, className }: {
  title: string; media: ReactNode; children?: ReactNode; actions: ReactNode; className?: string
}) {
  return (
    <article className={`detail-hero ${className ?? ''}`}>
      <div className="detail-hero-media">{media}</div>
      <div className="detail-hero-copy">
        <div><h1>{title}</h1>{children}</div>
        <div className="detail-hero-actions">{actions}</div>
      </div>
    </article>
  )
}
