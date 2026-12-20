import type { DrawBackdrop } from '../../../shared/ui/glass/glassLens'

// Reproduce the CSS object-fit crop in viewport coordinates for the glass shader.
export const drawPortraitBackdrop: DrawBackdrop = (ctx, stage, bounds) => {
  const preview = stage.querySelector('.specialist-video')
  const previewBox = preview?.getBoundingClientRect()
  const video = previewBox && bounds.left >= previewBox.left && bounds.right <= previewBox.right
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
    if (photo.style.transform === 'scaleX(-1)') {
      ctx.translate(box.left + box.right, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(photo, box.x + (box.width - width) / 2, box.y + (video ? (box.height - height) / 2 : 0), width, height)
    ctx.restore()
  }
}
