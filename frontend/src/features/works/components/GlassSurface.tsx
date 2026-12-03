import { useEffect, useRef, type RefObject } from 'react'
import { createGlassLens } from '../../../shared/ui/glass/glassLens'

export function GlassSurface({ source, variant }: {
  source: RefObject<HTMLElement | null>
  variant: 'label' | 'handle'
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let dispose: (() => void) | undefined
    const frame = requestAnimationFrame(() => {
      if (canvas.current && source.current) dispose = createGlassLens(canvas.current, source.current, variant)
    })
    return () => { cancelAnimationFrame(frame); dispose?.() }
  }, [source, variant])

  return <canvas ref={canvas} className="before-after__glass" aria-hidden="true" />
}
