import './PageHeading.css'

export function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <h1 className="page-heading">
      <span>{title}</span> <span aria-hidden="true">/</span> <span>{subtitle}</span>
    </h1>
  )
}

export function CatalogueIntro({ title, subtitle = 'Инфо', spacious = false, description = 'Программы сохранения молодости и красоты.', children }: {
  title: string
  subtitle?: string
  spacious?: boolean
  description?: string
  children?: React.ReactNode
}) {
  return (
    <div className="catalogue-intro text-center uppercase" data-spacious={spacious}>
      <PageHeading title={title} subtitle={subtitle} />
      <p>{description}</p>
      {children}
    </div>
  )
}
