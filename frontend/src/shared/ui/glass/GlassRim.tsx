// The menu sits above arbitrary DOM, unlike the canvas-backed photo lenses.
// The red and green channels shift the backdrop inwards at the glass rim.
const rim = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640">
  <linearGradient id="x">
    <stop stop-color="#f00"/><stop offset=".04" stop-color="#800000"/>
    <stop offset=".96" stop-color="#800000"/><stop offset="1" stop-color="#000"/>
  </linearGradient>
  <rect width="640" height="640" fill="url(#x)"/>
  <linearGradient id="y" x2="0" y2="1">
    <stop stop-color="#0f0"/><stop offset=".04" stop-color="#008000"/>
    <stop offset=".96" stop-color="#008000"/><stop offset="1" stop-color="#000"/>
  </linearGradient>
  <rect width="640" height="640" fill="url(#y)" style="mix-blend-mode:screen"/>
</svg>`)

export function GlassRim({ id }: { id: string }) {
  return <svg className="absolute" width="0" height="0" aria-hidden="true">
    <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
      <feImage href={'data:image/svg+xml,' + rim} preserveAspectRatio="none" result="edge" />
      <feDisplacementMap in="SourceGraphic" in2="edge" xChannelSelector="R" yChannelSelector="G" scale={16 * .73} />
    </filter>
  </svg>
}
