import type { CSSProperties } from 'react'
import './BlurLayers.css'

// Figma's progressive backdrop blur changes from 0 to 40px across each fade.
// Add the difference of squared radii so the combined blur increases linearly.
export function BlurLayers({ equalVariance = false, smooth = false }: { equalVariance?: boolean; smooth?: boolean }) {
  // Let neighbouring masks overlap on photos instead of switching blur levels along a line.
  const spread = smooth ? 6.25 : 0
  return Array.from({ length: 8 }, (_, index) => <span key={index} className="progressive-blur-layer" style={{
    '--blur-factor': Math.sqrt(equalVariance ? 8 : 2 * index + 1) / 8,
    '--blur-from': `${Math.max(0, index * 12.5 - spread)}%`, '--blur-to': `${Math.min(100, (index + 1) * 12.5 + spread)}%`,
  } as CSSProperties} />)
}
