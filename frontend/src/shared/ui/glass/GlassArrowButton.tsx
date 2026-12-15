import type { ComponentProps } from 'react'
import { GlassIconButton } from './GlassIconButton'
import plainLeft from '../../assets/arrow-left.svg'
import plainRight from '../../assets/arrow-right.svg'
import arrowLeft from './arrow-left.svg'
import arrowRight from './arrow-right.svg'

type GlassArrowButtonProps = Omit<ComponentProps<typeof GlassIconButton>, 'children'> & {
  direction: 'left' | 'right'
  plain?: boolean
}

export function GlassArrowButton({ direction, plain, ...props }: GlassArrowButtonProps) {
  const left = plain ? plainLeft : arrowLeft
  const right = plain ? plainRight : arrowRight
  return (
    <GlassIconButton {...props}>
      <img src={direction === 'left' ? left : right} alt="" className={plain ? undefined : 'glass-arrow__icon'} />
    </GlassIconButton>
  )
}

type GlassArrowsProps = Pick<GlassArrowButtonProps, 'backgroundRef' | 'drawBackdrop' | 'plain'> & {
  previousLabel: string
  nextLabel: string
  onMove: (step: -1 | 1) => void
}

export function GlassArrows({ previousLabel, nextLabel, onMove, ...glass }: GlassArrowsProps) {
  return (
    <>
      <GlassArrowButton {...glass} direction="left" ariaLabel={previousLabel} onClick={() => onMove(-1)} />
      <GlassArrowButton {...glass} direction="right" ariaLabel={nextLabel} onClick={() => onMove(1)} />
    </>
  )
}
