import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { catalogueCategories, PortfolioFilters } from '../works'
import { CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import consultation from './assets/consultation.webp'
import { consultations, consultationSlugs, consultationCode, type Price } from './data'
import './Prices.css'

const consultationLinks = new Map(consultations.map(([title], index) => [title, '/services/' + consultationSlugs[index]]))

export function Prices({ entries, related = false, section = false, catalogue = false }: { related?: boolean; entries?: readonly Price[]; section?: boolean; catalogue?: boolean }) {
  const [category, setCategory] = useState(catalogueCategories[0])
  const [query, setQuery] = useState('')
  const desktop = useDesktop()
  const content = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!catalogue || !desktop) return
    const group = content.current?.querySelector('.catalogue-toolbar [role="group"]')
    if (!group) return

    // Keep partially visible pills in the scroll layout and keyboard order.
    const observer = new IntersectionObserver(entries => {
      for (const { target, intersectionRect, boundingClientRect } of entries) {
        target.toggleAttribute('data-clipped', Math.round(intersectionRect.width) < Math.round(boundingClientRect.width))
      }
    }, { root: group, threshold: 1 })
    for (const button of group.children) observer.observe(button)
    function reveal({ target }: Event) {
      if (target instanceof HTMLButtonElement) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    group.addEventListener('focusin', reveal)
    return () => {
      group.removeEventListener('focusin', reveal)
      observer.disconnect()
    }
  }, [catalogue, desktop])

  const matching = (category === catalogueCategories[0] ? entries ?? consultations : []).filter(([title, value, code = consultationCode]) =>
    [title, value, code].some(text => text?.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))))
  return (
    <section className={section ? 'interior-section' : catalogue ? 'service-prices' : undefined} aria-label="Цены">
      {related ? <SectionMarquee title="Услуги" subtitle="Другие" /> : section ? <SectionMarquee title="Цены" subtitle="Прайс" /> : !catalogue && <PageHeading title="Цены" subtitle="Инфо" />}
      <div ref={content} className={`interior-content ${section ? 'price-table-section' : ''}`}>
        <CatalogueToolbar label="Найти услугу в прайсе" query={query} onChange={setQuery}>
          <PortfolioFilters label="Категории услуг" categories={catalogueCategories} active={category} onChange={setCategory} />
        </CatalogueToolbar>
        <ul className="price-table" style={{ "--price-rows": Math.max(1, Math.ceil(matching.length / 2)) } as CSSProperties}>
          {matching.map(([title, value, code = consultationCode, oldPrice]) => <li key={title}>
            <img src={consultation} alt="" loading="lazy" />
            <div className="price-table-label"><p title={title}>{consultationLinks.has(title)
              ? <a className="hover:underline" href={consultationLinks.get(title)}>{title}</a>
              : title}</p>{code && <small>{catalogue && title === consultations[0][0] && <span className="mr-2 inline-block rounded-full bg-[#1f1f1f] px-2 py-0.5 text-white">Новинка</span>}{code}</small>}</div>
            {value && <span className="price-table-value">{value} {oldPrice && <del>{oldPrice}</del>}</span>}
            <a href="#booking" className="interior-button">Записаться</a>
          </li>)}
        </ul>
        {!matching.length && <p role="status" className="catalogue-message">Услуги не найдены.</p>}
        {section && <a className="interior-button interior-button-dark ml-auto w-fit" href="/prices">Посмотреть все цены</a>}
      </div>
    </section>
  )
}
