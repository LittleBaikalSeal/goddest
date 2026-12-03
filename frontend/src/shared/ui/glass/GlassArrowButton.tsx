import type { ComponentProps } from 'react'
import { GlassIconButton } from './GlassIconButton'
import arrowLeft from './arrow-left.svg'
import arrowRight from './arrow-right.svg'

type GlassArrowButtonProps = Omit<ComponentProps<typeof GlassIconButton>, 'children'> & {
  direction: 'left' | 'right'
}

export function GlassArrowButton({ direction, ...props }: GlassArrowButtonProps) {
  return (
    <GlassIconButton {...props}>
      <img src={direction === 'left' ? arrowLeft : arrowRight} alt="" className="glass-arrow__icon" />
    </GlassIconButton>
  )
}
