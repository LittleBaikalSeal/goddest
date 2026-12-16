import './SectionMarquee.css'

type SectionMarqueeProps = {
  title: string
  subtitle: string
  centered?: boolean
  firstTitle?: string
  lastSubtitle?: string
}

export function SectionMarquee({ title, subtitle, centered = false, firstTitle = title, lastSubtitle = subtitle }: SectionMarqueeProps) {
  return (
    <div className="section-marquee" data-centered={centered || undefined} aria-hidden="true">
      <div className="section-marquee-track">
        {[0, 1].map(copy => (
          <div className="section-marquee-set" key={copy}>
            {[0, 1, 2].map(repeat => (
              <div className="section-marquee-group" key={repeat}>
                <span>{repeat === 0 ? firstTitle : title}</span>
                <span>/</span>
                <span>{repeat === 2 ? lastSubtitle : subtitle}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
