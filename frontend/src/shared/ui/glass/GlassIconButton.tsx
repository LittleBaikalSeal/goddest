import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createGlassLens, type DrawBackdrop } from './glassLens'
import './GlassArrowButton.css'

type GlassIconButtonProps = {
  drawBackdrop?: DrawBackdrop
  mutationInterval?: number
  children: ReactNode
  disabled?: boolean
  onClick?: () => void
  ariaLabel: string
  backgroundRef?: RefObject<HTMLElement | null>
}

export function GlassIconButton({ children, disabled, onClick, ariaLabel, backgroundRef, drawBackdrop, mutationInterval }: GlassIconButtonProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (canvas.current && backgroundRef?.current) return createGlassLens(canvas.current, backgroundRef.current, 'arrow', drawBackdrop, mutationInterval)
  }, [backgroundRef, drawBackdrop, mutationInterval])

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
