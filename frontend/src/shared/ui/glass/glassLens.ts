// Figma 4260:2301 and I4260:2301;4132:1218; optical units need visual calibration.
const arrowGlass = {
  refraction: .8,
  depth: 100,
  frost: 4,
  dispersion: .5,
  splay: 1,
  lightAngle: -45,
  lightIntensity: .8,
} as const

const vertex = `
attribute vec2 position;
varying vec2 uv;
void main() { uv = position * .5 + .5; gl_Position = vec4(position, 0., 1.); }
`
const fragment = `
precision highp float;
uniform sampler2D photo;
uniform float pixel;
uniform vec2 shapeSize;
uniform float glassStyle;
varying vec2 uv;

vec2 rayOffset(vec2 p, float ior) {
  float r = min(length(p), .999);
  // A shallow convex cap with a steep, rolled edge (depth / splay).
  vec3 normal = normalize(vec3(p * (.38 + .9 * pow(r, 6.)), sqrt(1. - r*r)));
  vec3 ray = refract(vec3(0., 0., -1.), normal, 1. / ior);
  return (ray.xy / max(-ray.z, .15) * (16. + 26. * sqrt(1. - r*r)));
}
vec3 frosted(vec2 offset) {
  vec2 coord = .5 + (uv - .5) * .5 + offset / (shapeSize * 2.);
  float frost = glassStyle > 1.5 ? 8. : 2.;
  vec3 color = vec3(0.);
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      float wx = x == 0 ? 6. : (x == -2 || x == 2 ? 1. : 4.);
      float wy = y == 0 ? 6. : (y == -2 || y == 2 ? 1. : 4.);
      vec2 offset = vec2(float(x), float(y)) * frost * .5 / (shapeSize * 2.);
      color += texture2D(photo, coord + offset).rgb * wx * wy / 256.;
    }
  }
  return color;
}

void main() {
  if (glassStyle > .5) {
    vec2 point = (uv - .5) * shapeSize;
    float cap = min(shapeSize.x, shapeSize.y) * .5;
    vec2 straight = max(shapeSize * .5 - cap, 0.);
    vec2 curved = point - clamp(point, -straight, straight);
    float radius = length(curved) / cap;
    float coverage = 1. - smoothstep(1. - pixel, 1., radius);
    if (coverage <= 0.) { gl_FragColor = vec4(0.); return; }
    vec2 normal = curved / cap;
    float ior = glassStyle > 1.5 ? 1.45 : 1.49;
    vec2 offset = rayOffset(normal * .98, ior) * .45;
    vec3 color = vec3(frosted(offset * .98).r, frosted(offset).g, frosted(offset * 1.02).b);
    color = mix(color, vec3(240., 242., 245.) / 255., glassStyle > 1.5 ? .32 : .18);
    float light = dot(normalize(curved + .0001), normalize(vec2(-1., 1.)));
    if (glassStyle < 1.5) {
      // Figma label GLASS: -45deg / 80%. Capsule normals keep both label widths consistent.
      float along = clamp(point.x / (shapeSize.x * .5), -1., 1.);
      float primary = pow(max(light, 0.), .85) * (.85 - .15 * along);
      float secondary = .75 * pow(max(-light, 0.), 1.5) * (.85 + .15 * along);
      float reflection = .48 * (primary + secondary);
      float rim = 1. - smoothstep(.45, 1.15, cap - length(curved));
      color = mix(color, vec3(1.), rim * reflection);
    } else {
      float edge = exp(-pow((radius - .98) / .022, 2.));
      color += vec3(1., .98, .94) * edge * .08 * abs(light);
    }
    gl_FragColor = vec4(color, coverage);
    return;
  }
  gl_FragColor = vec4(0.);
}
`

// Two nested refractive backdrops, then Gaussian frost, then edge lighting.
const arrowFragment = `
precision highp float;
uniform sampler2D photo;
uniform sampler2D originalPhoto;
uniform vec2 shapeSize;
uniform float pixel;
uniform vec4 arrowOptics;
uniform vec3 arrowLight;
uniform float arrowFrost;
uniform float renderPass;
uniform vec2 outputSize;
varying vec2 uv;

vec2 arrowRayOffset(vec2 point, float radius, float channel) {
  float r = min(length(point) / radius, .999);
  vec2 radial = point / radius;
  vec3 normal = normalize(vec3(radial * (.5 + .5 * pow(r, 4.)), sqrt(1. - r*r)));
  float ior = 1. + arrowOptics.x * .625 - channel * arrowOptics.z * .05;
  vec3 ray = refract(vec3(0., 0., -1.), normal, 1. / ior);
  // Depth and the rolled perimeter are calibrated to the 80px Figma button.
  float travel = radius * arrowOptics.y * (.55 + .95 * arrowOptics.w * r*r);
  return ray.xy / max(-ray.z, .15) * travel;
}
vec3 refracted(vec2 point, float channel) {
  vec2 source = point;
  float outerRadius = shapeSize.x * .5;
  float innerRadius = outerRadius - 4.;
  if (length(point) < innerRadius) source += arrowRayOffset(point, innerRadius, channel);
  source += arrowRayOffset(source, outerRadius, channel);
  return texture2D(photo, .5 + source / (shapeSize * 2.)).rgb;
}
vec3 frosted(vec2 axis) {
  vec2 stepUV = axis / outputSize;
  float sigma = max(.5, arrowFrost * .5 * outputSize.x / shapeSize.x);
  vec3 color = vec3(0.);
  float total = 0.;
  for (int i = -16; i <= 16; i++) {
    float weight = exp(-.5 * float(i*i) / (sigma*sigma));
    color += texture2D(photo, uv + stepUV * float(i)).rgb * weight;
    total += weight;
  }
  return color / total;
}
vec3 outerBackdrop(vec2 point, float channel) {
  vec2 source = point + arrowRayOffset(point, shapeSize.x * .5, channel);
  vec2 coord = .5 + source / (shapeSize * 2.);
  vec2 dx = vec2(arrowFrost * .18, 0.) / (shapeSize * 2.);
  vec2 dy = dx.yx;
  return texture2D(originalPhoto, coord).rgb * .4
    + (texture2D(originalPhoto, coord + dx).rgb + texture2D(originalPhoto, coord - dx).rgb
    + texture2D(originalPhoto, coord + dy).rgb + texture2D(originalPhoto, coord - dy).rgb) * .15;
}
void main() {
  vec2 point = (uv - .5) * shapeSize;
  if (renderPass < .5) {
    gl_FragColor = vec4(refracted(point, -1.).r, refracted(point, 0.).g,
      refracted(point, 1.).b, 1.);
    return;
  }
  if (renderPass < 1.5) {
    gl_FragColor = vec4(frosted(vec2(1., 0.)), 1.);
    return;
  }
  float outerRadius = shapeSize.x * .5;
  float radius = length(point) / outerRadius;
  float coverage = 1. - smoothstep(1. - pixel, 1., radius);
  float innerDistance = length(point) - (outerRadius - 4.);
  float inner = 1. - smoothstep(-.5, .5, innerDistance);
  vec3 innerColor = mix(frosted(vec2(0., 1.)), vec3(18., 20., 23.) / 255., .32);
  innerColor = mix(innerColor, vec3(240., 242., 245.) / 255., .18);
  // The 4px outer layer has its own backdrop; inner frost cannot spill into its rim.
  vec3 outerColor = vec3(outerBackdrop(point, -1.).r, outerBackdrop(point, 0.).g,
    outerBackdrop(point, 1.).b);
  vec3 color = mix(mix(outerColor, vec3(18., 20., 23.) / 255., .32), innerColor, inner);
  float direction = dot(normalize(point + .00001), arrowLight.xy);
  float innerEdge = exp(-pow((innerDistance + .35) / .45, 2.));
  float outerEdge = exp(-pow((length(point) - outerRadius + .4) / .4, 2.));
  float lighting = .12 + .58 * max(direction, 0.) + .24 * max(-direction, 0.);
  color = mix(color, vec3(.98, .97, .94), innerEdge * lighting * arrowLight.z);
  color = mix(color, vec3(.85, .90, 1.), outerEdge * lighting * arrowLight.z);
  // Cool rim where the bright backdrop meets the dark housing.
  vec2 innerSample = .5 + normalize(point + .00001) * (outerRadius - 7.) / shapeSize;
  float backdropLight = dot(texture2D(photo, innerSample).rgb, vec3(.2126, .7152, .0722));
  float reflection = smoothstep(.26, .64, backdropLight) * max(point.x / outerRadius, 0.);
  float rim = exp(-pow((innerDistance - 1.6) / 1.5, 2.));
  color = mix(color, vec3(.48, .69, .92), rim * reflection * arrowLight.z);
  gl_FragColor = vec4(color, coverage);
}
`

export type DrawBackdrop = (ctx: CanvasRenderingContext2D, source: HTMLElement, bounds: DOMRect, frameTime: number) => void

export function drawFigureBackdrop(ctx: CanvasRenderingContext2D, source: HTMLElement, bounds: DOMRect, variant: 'arrow' | 'label' | 'handle' = 'arrow') {
  const left = bounds.left - bounds.width / 2
  const top = bounds.top - bounds.height / 2
  for (const figure of source.tagName === 'FIGURE' ? [source] : source.querySelectorAll<HTMLElement>('figure')) {
    const rect = figure.getBoundingClientRect()
    if (rect.right < left || rect.left > left + bounds.width * 2 || rect.bottom < top || rect.top > top + bounds.height * 2) continue
    const style = getComputedStyle(figure)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(rect.left, rect.top, rect.width, rect.height, parseFloat(style.borderTopLeftRadius))
    ctx.clip()
    ctx.fillStyle = style.backgroundColor
    ctx.fillRect(rect.left, rect.top, rect.width, rect.height)
    for (const img of figure.querySelectorAll('img')) {
      if (img.closest('.before-after__handle, .before-after__label')) continue
      if (!img.complete || !img.naturalWidth) continue
      ctx.save()
      ctx.filter = style.filter
      const clip = getComputedStyle(img.closest('[data-photo-layer]') ?? img).clipPath.match(/^inset\(0(?:px)? ([\d.]+)%/)
      if (clip) {
        ctx.beginPath()
        ctx.rect(rect.left, rect.top, rect.width * (1 - Number(clip[1]) / 100), rect.height)
        ctx.clip()
      }
      if (img.dataset.workRotation !== undefined) {
        const photo = getComputedStyle(img)
        const width = parseFloat(photo.width)
        const height = parseFloat(photo.height)
        ctx.translate(rect.left, rect.top)
        ctx.scale(rect.width / figure.offsetWidth, rect.height / figure.offsetHeight)
        ctx.translate(parseFloat(photo.left), parseFloat(photo.top))
        ctx.rotate(Number(img.dataset.workRotation) * Math.PI / 180)
        ctx.drawImage(img, -width / 2, -height / 2, width, height)
      } else {
        const scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
        const width = img.naturalWidth * scale
        const height = img.naturalHeight * scale
        ctx.drawImage(img, rect.left + (rect.width - width) / 2, rect.top + (rect.height - height) / 2, width, height)
      }
      ctx.restore()
    }
    const slider = figure.querySelector('input')
    const shade = ctx.createLinearGradient(0, rect.bottom - rect.height * .392, 0, rect.bottom)
    shade.addColorStop(0, 'transparent')
    shade.addColorStop(1, 'rgba(0,0,0,.38)')
    ctx.fillStyle = shade
    ctx.fillRect(rect.left, rect.top, rect.width, rect.height)
    if (slider && variant !== 'handle') {
      ctx.fillStyle = '#cccdcf'
      ctx.fillRect(rect.left + rect.width * Number(slider.value) / 100 - 1, rect.top, 2, rect.height)
    }
    ctx.restore()
  }
}

/** Samples the carousel's actual images, including cover cropping and before/after clips.
 * shortcut: this is a photo-layer compositor, not an arbitrary DOM screenshot;
 * extend it if text or other overlays are ever placed beneath these edge controls.
 */
export function createGlassLens(canvas: HTMLCanvasElement, source: HTMLElement, variant: 'arrow' | 'label' | 'handle' = 'arrow', drawBackdrop?: DrawBackdrop, mutationInterval = 0) {
  let dispose: (() => void) | undefined
  // Prepare once near the viewport. Only visible lenses schedule draw calls.
  const nearby = new IntersectionObserver(entries => {
    if (!entries[entries.length - 1].isIntersecting || dispose) return
    nearby.disconnect()
    dispose = initGlassLens(canvas, source, variant, drawBackdrop, mutationInterval)
  }, { rootMargin: '400px' })
  nearby.observe(canvas)
  return () => {
    nearby.disconnect()
    nearby.takeRecords()
    dispose?.()
  }
}

function initGlassLens(canvas: HTMLCanvasElement, source: HTMLElement, variant: 'arrow' | 'label' | 'handle', drawBackdrop: DrawBackdrop | undefined, mutationInterval: number) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true })
  if (!gl) return () => {}
  const patch = document.createElement('canvas')
  const ctx = patch.getContext('2d')!
  const shaders: WebGLShader[] = []
  const program = gl.createProgram()!
  const buffer = gl.createBuffer()!
  const texture = gl.createTexture()!
  const passes = variant === 'arrow' ? [0, 1].map(() => ({
    texture: gl.createTexture()!, framebuffer: gl.createFramebuffer()!,
    width: 0, height: 0,
  })) : []
  let disposed = false
  let frame = 0
  let failed = false
  let contextWasLost = false

  function disposeResources() {
    if (contextWasLost) return // A lost context has already released its resources.
    gl!.deleteTexture(texture)
    for (const pass of passes) {
      gl!.deleteTexture(pass.texture)
      gl!.deleteFramebuffer(pass.framebuffer)
    }
    gl!.deleteBuffer(buffer)
    gl!.deleteProgram(program)
    shaders.forEach(shader => gl!.deleteShader(shader))
    // Release the context slot too when filters remove a card.
    gl!.getExtension('WEBGL_lose_context')?.loseContext()
  }
  try {
    for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, variant === 'arrow' ? arrowFragment : fragment]] as const) {
      const shader = gl.createShader(type)!
      shaders.push(shader)
      gl.shaderSource(shader, code)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Glass shader compilation failed')
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Glass shader linking failed')
  } catch (error) {
    console.warn('Glass lens unavailable:', error)
    disposeResources()
    return () => {}
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  for (const target of [texture, ...passes.map(pass => pass.texture)]) {
    gl.bindTexture(gl.TEXTURE_2D, target)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  const pixel = gl.getUniformLocation(program, 'pixel')
  const shapeSize = gl.getUniformLocation(program, 'shapeSize')
  const renderPass = gl.getUniformLocation(program, 'renderPass')
  const outputSize = gl.getUniformLocation(program, 'outputSize')
  gl.uniform1i(gl.getUniformLocation(program, 'originalPhoto'), 1)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.activeTexture(gl.TEXTURE0)
  gl.uniform1f(gl.getUniformLocation(program, 'glassStyle'), variant === 'arrow' ? 0 : variant === 'label' ? 1 : 2)
  gl.uniform4f(gl.getUniformLocation(program, 'arrowOptics'), arrowGlass.refraction, arrowGlass.depth / 100, arrowGlass.dispersion, arrowGlass.splay)
  const lightAngle = arrowGlass.lightAngle * Math.PI / 180
  gl.uniform3f(gl.getUniformLocation(program, 'arrowLight'), -Math.cos(lightAngle), -Math.sin(lightAngle), arrowGlass.lightIntensity)
  // The two nested 4px frosts combine; shape warping is evaluated for each layer.
  gl.uniform1f(gl.getUniformLocation(program, 'arrowFrost'), arrowGlass.frost * Math.SQRT2)

  let lastDraw = -Infinity
  let pending: number | undefined
  function render(frameTime: number) {
    frame = 0
    if (disposed || failed || gl!.isContextLost()) return
    lastDraw = frameTime
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height || box.bottom < 0 || box.top > innerHeight) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const width = Math.round(box.width * dpr)
    const height = Math.round(box.height * dpr)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      patch.width = width * 2
      patch.height = height * 2
    }
    const left = box.left - box.width / 2
    const top = box.top - box.height / 2
    ctx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr)
    ctx.fillStyle = getComputedStyle(document.body).backgroundColor
    ctx.fillRect(left, top, box.width * 2, box.height * 2)
    const viewport = source.getBoundingClientRect()
    ctx.save()
    ctx.beginPath()
    ctx.rect(viewport.left, viewport.top, viewport.width, viewport.height)
    ctx.clip()
    if (drawBackdrop) drawBackdrop(ctx, source, box, frameTime)
    else drawFigureBackdrop(ctx, source, box, variant)
    ctx.restore()
    try {
      gl!.bindTexture(gl!.TEXTURE_2D, texture)
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, patch)
      gl!.viewport(0, 0, width, height)
      gl!.uniform1f(pixel, 2 / Math.min(width, height))
      gl!.uniform2f(shapeSize, box.width, box.height)
      gl!.uniform2f(outputSize, width, height)
      for (const [index, pass] of passes.entries()) {
        // Keep each pass's input distinct from its render target.
        gl!.bindTexture(gl!.TEXTURE_2D, pass.texture)
        if (pass.width !== width || pass.height !== height) {
          gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, width, height, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null)
          pass.width = width
          pass.height = height
        }
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, pass.framebuffer)
        gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, pass.texture, 0)
        if (gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) !== gl!.FRAMEBUFFER_COMPLETE) throw new Error('Glass framebuffer unavailable')
        gl!.bindTexture(gl!.TEXTURE_2D, index === 0 ? texture : passes[index - 1].texture)
        gl!.uniform1f(renderPass, index)
        gl!.drawArrays(gl!.TRIANGLES, 0, 6)
      }
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null)
      gl!.bindTexture(gl!.TEXTURE_2D, passes.length ? passes[1].texture : texture)
      gl!.uniform1f(renderPass, 2)
      gl!.drawArrays(gl!.TRIANGLES, 0, 6)
      canvas.dataset.ready = 'true'
    } catch (error) {
      // Remote images require CORS; keep the semantic button usable on failure.
      failed = true
      delete canvas.dataset.ready
      console.warn('Glass photo sampling unavailable:', error)
    }
  }
  let visible = false
  const visibility = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting
    if (visible) schedule()
    else {
      clearTimeout(pending)
      pending = undefined
      cancelAnimationFrame(frame)
      frame = 0
    }
  })
  visibility.observe(canvas)

  function schedule() {
    if (pending !== undefined) {
      clearTimeout(pending)
      pending = undefined
    }
    if (visible && !frame && !disposed && !contextWasLost && !failed) frame = requestAnimationFrame(render)
  }
  // Coalesce moving backdrops, keeping a trailing draw for the final position.
  function scheduleMutation() {
    if (!visible || frame || pending !== undefined || disposed || contextWasLost || failed) return
    const delay = lastDraw + mutationInterval - performance.now()
    if (delay > 0) pending = window.setTimeout(schedule, delay)
    else schedule()
  }
  function lost(event: Event) {
    event.preventDefault()
    contextWasLost = true
    delete canvas.dataset.ready
  }
  function restored() {
    cleanup()
    restartCleanup = initGlassLens(canvas, source, variant, drawBackdrop, mutationInterval)
  }
  let restartCleanup: (() => void) | undefined
  const resize = new ResizeObserver(schedule)
  resize.observe(source)
  resize.observe(canvas)
  const mutations = new MutationObserver(mutationInterval ? scheduleMutation : schedule)
  mutations.observe(source, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'srcset', 'style', 'class'] })
  document.addEventListener('scroll', schedule, true)
  window.addEventListener('resize', schedule)
  source.addEventListener('load', schedule, true)
  source.addEventListener('input', schedule)
  source.addEventListener('transitionend', schedule)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  function cleanup() {
    if (disposed) return
    disposed = true
    clearTimeout(pending)
    cancelAnimationFrame(frame)
    visibility.disconnect()
    resize.disconnect()
    mutations.disconnect()
    document.removeEventListener('scroll', schedule, true)
    window.removeEventListener('resize', schedule)
    source.removeEventListener('load', schedule, true)
    source.removeEventListener('input', schedule)
    source.removeEventListener('transitionend', schedule)
    canvas.removeEventListener('webglcontextlost', lost)
    canvas.removeEventListener('webglcontextrestored', restored)
    delete canvas.dataset.ready
    disposeResources()
  }
  return () => { cleanup(); restartCleanup?.() }
}
