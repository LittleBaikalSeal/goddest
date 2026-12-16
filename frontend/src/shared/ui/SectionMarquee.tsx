import './SectionMarquee.css'

export function SectionMarquee({ title, subtitle, centered = false }: { title: string; subtitle: string; centered?: boolean }) {
  return (
    <div className="section-marquee" data-centered={centered || undefined} aria-hidden="true">
      <div className="section-marquee-track">
        {[0, 1].map(copy => (
          <div className="section-marquee-set" key={copy}>
            {[0, 1, 2].map(repeat => (
              <div className="section-marquee-group" key={repeat}>
                <span>{title}</span>
                <span>/</span>
                <span>{subtitle}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
