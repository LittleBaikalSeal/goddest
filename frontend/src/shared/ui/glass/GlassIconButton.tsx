import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createGlassLens, type DrawBackdrop } from './glassLens'
import './GlassArrowButton.css'

type GlassIconButtonProps = {
  drawBackdrop?: DrawBackdrop
  children: ReactNode
  disabled?: boolean
  onClick?: () => void
  ariaLabel: string
  backgroundRef?: RefObject<HTMLElement | null>
}

export function GlassIconButton({ children, disabled, onClick, ariaLabel, backgroundRef, drawBackdrop }: GlassIconButtonProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let dispose: (() => void) | undefined
    const frame = requestAnimationFrame(() => {
      if (canvas.current && backgroundRef?.current) dispose = createGlassLens(canvas.current, backgroundRef.current, 'arrow', drawBackdrop)
    })
    return () => { cancelAnimationFrame(frame); dispose?.() }
  }, [backgroundRef, drawBackdrop])

  return (
    <button
      type="button"
      className="glass-arrow"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      <canvas ref={canvas} className="glass-arrow__surface" aria-hidden="true" />
      <span className="glass-arrow__inner" aria-hidden="true">
        {children}
      </span>
    </button>
  )
}
