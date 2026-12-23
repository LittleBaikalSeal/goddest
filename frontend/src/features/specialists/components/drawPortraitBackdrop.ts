import type { DrawBackdrop } from '../../../shared/ui/glass/glassLens'

// Reproduce the CSS object-fit crop in viewport coordinates for the glass shader.
export const drawPortraitBackdrop: DrawBackdrop = (ctx, stage, bounds) => {
  const preview = stage.querySelector('.specialist-video')
  const previewBox = preview?.getBoundingClientRect()
  const video = previewBox && bounds.left >= previewBox.left && bounds.right <= previewBox.right
    && bounds.top >= previewBox.top && bounds.bottom <= previewBox.bottom
  // The catalogue arrows sit inside the portrait's bottom fade. Sample the
  // same mask and pale overlay here so the lens cannot reveal hidden pixels.
  const fade = !video && stage.querySelector('.specialist-controls')
    ? stage.querySelector('.specialist-fade')?.getBoundingClientRect() : undefined
  const blur = fade && stage.querySelector('.specialist-fade .progressive-blur-layer')?.getBoundingClientRect()
  const centerY = bounds.top + bounds.height / 2
  const selector = video ? '.specialist-video-still' : '.specialist-secondary, .specialist-primary'

  for (const photo of stage.querySelectorAll<HTMLImageElement>(selector)) {
    if (!photo.complete || !photo.naturalWidth) continue
    const box = photo.getBoundingClientRect()
    const scale = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight)
    const width = photo.naturalWidth * scale
    const height = photo.naturalHeight * scale
    ctx.save()
    ctx.beginPath()
    ctx.rect(box.x, box.y, box.width, box.height)
    ctx.clip()
    if (video) {
      ctx.beginPath()
      ctx.arc(previewBox.x + previewBox.width / 2, previewBox.y + previewBox.height / 2, previewBox.width / 2, 0, 2 * Math.PI)
      ctx.clip()
      ctx.filter = getComputedStyle(photo).filter
    }
    if (blur && box.height) {
      ctx.globalAlpha = Math.max(0, Math.min(1, (box.bottom - centerY) / (.2 * box.height)))
      const intensity = Math.max(0, Math.min(1, (centerY - blur.top) / blur.height))
      ctx.filter = 'blur(' + 40 * intensity + 'px)'
    }
    if (photo.style.transform === 'scaleX(-1)') {
      ctx.translate(box.left + box.right, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(photo, box.x + (box.width - width) / 2, box.y + (video ? (box.height - height) / 2 : 0), width, height)
    ctx.restore()
  }
  if (fade) {
    const background = getComputedStyle(stage).getPropertyValue('--color-secondary-background').trim()
    ctx.globalAlpha = Math.max(0, Math.min(1, (centerY - fade.top) / (fade.height * .92368)))
    ctx.fillStyle = background
    ctx.fillRect(fade.left, fade.top, fade.width, fade.height)
  }
}
