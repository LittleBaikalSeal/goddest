import type { CSSProperties } from 'react'
import './BlurLayers.css'

// Figma's progressive backdrop blur changes from 0 to 40px across each fade.
// Add the difference of squared radii so the combined blur increases linearly.
export function BlurLayers({ equalVariance = false }: { equalVariance?: boolean }) {
  return Array.from({ length: 8 }, (_, index) => <span key={index} className="progressive-blur-layer" style={{
    '--blur-factor': Math.sqrt(equalVariance ? 8 : 2 * index + 1) / 8,
    '--blur-from': `${index * 12.5}%`, '--blur-to': `${(index + 1) * 12.5}%`,
  } as CSSProperties} />)
}
