import { useEffect, useRef, type RefObject } from 'react'
import { createGlassLens } from '../../../shared/ui/glass/glassLens'

export function GlassSurface({ source, variant }: {
  source: RefObject<HTMLElement | null>
  variant: 'label' | 'handle'
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (canvas.current && source.current) return createGlassLens(canvas.current, source.current, variant)
  }, [source, variant])

  return <canvas ref={canvas} className="before-after__glass" aria-hidden="true" />
}
