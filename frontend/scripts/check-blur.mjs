import assert from 'node:assert/strict'

// Sample the actual composited pixels. A transparent, occluded or disabled filter
// must not pass just because the element still declares backdrop-filter.
export async function checkBlurContrast(page, area, backdrop, filters) {
  const pattern = await page.addStyleTag({ content: backdrop + ` {
    background: repeating-linear-gradient(90deg, black 0 3px, white 3px 6px) !important;
  }` })
  const capture = async () => {
    const png = await area.screenshot({ scale: 'css', animations: 'disabled' })
    return page.evaluate(async base64 => {
      const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + base64)).blob())
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      const { width, height } = canvas
      const pixels = ctx.getImageData(0, 0, width, height).data
      // Horizontal differences across adjacent black and white stripes.
      let sum = 0, count = 0
      for (let y = Math.floor(height * .25); y < height * .6; y++) {
        for (let x = Math.floor(width * .15); x < width * .85 - 3; x++) {
          const i = (width * y + x) * 4
          sum += Math.abs(pixels[i] - pixels[i + 12])
          count++
        }
      }
      return sum / count
    }, png.toString('base64'))
  }
  let disabled
  try {
    const blurred = await capture()
    disabled = await page.addStyleTag({ content: filters + ' { backdrop-filter: none !important; }' })
    const sharp = await capture()
    console.log(filters, 'stripe contrast (normal, disabled)', blurred.toFixed(2), sharp.toFixed(2))
    assert.ok(sharp > 30 && blurred < sharp * .7, 'Missing visible blur on ' + filters)
  } finally {
    if (disabled) await disabled.evaluate(node => node.remove())
    await pattern.evaluate(node => node.remove())
  }
}

// The CSS capsules in the published comparison use different frost radii.
export async function checkGlass(card, handle) {
  const values = await card.locator('.before-after__label, .before-after__handle').evaluateAll(nodes =>
    nodes.map(node => getComputedStyle(node).backdropFilter))
  assert.deepEqual(values, handle ? ['blur(4px)', 'blur(4px)', 'blur(8px)'] : ['blur(4px)', 'blur(4px)'])
  assert.equal(await card.locator('canvas').count(), 0)
}

export async function checkWorkContrast(page, card) {
  const pattern = await page.addStyleTag({ content: `
    .before-after::before { content: ''; position: absolute; inset: 0; z-index: 19; }
  ` })
  try {
    for (const part of ['.before-after__label', '.before-after__handle']) {
      await checkBlurContrast(page, card.locator(part).first(), '.before-after::before', part)
    }
  } finally {
    await pattern.evaluate(node => node.remove())
  }
}
