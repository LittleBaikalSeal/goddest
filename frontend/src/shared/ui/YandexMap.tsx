type YandexMapProps = {
  src: string
  title: string
}

export function YandexMap({ src, title }: YandexMapProps) {
  return (
    <iframe
      className="block h-full w-full border-0"
      src={src}
      title={title}
      loading="lazy"
      allowFullScreen
    />
  )
}
