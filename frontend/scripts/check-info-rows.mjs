import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173').origin
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
const { menu } = await (await fetch(origin + '/api/v1/showcases')).json()
const paths = [
  ...menu.filter(s => s.description || s.summary || s.details.length).map(s => '/services/' + s.slug),
  '/loyalty', '/jobs/chief-doctor',
]

function inspect(rows) {
  const swatch = document.createElement('canvas').getContext('2d')
  function typography(element) {
    const style = getComputedStyle(element)
    let opacity = 1
    for (let node = element; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity)
    // Measure the visible shade, including any opacity on ancestor containers.
    swatch.globalAlpha = 1
    swatch.fillStyle = 'white'
    swatch.fillRect(0, 0, 1, 1)
    swatch.globalAlpha = opacity
    swatch.fillStyle = style.color
    swatch.fillRect(0, 0, 1, 1)
    return {
      font: style.fontFamily, size: style.fontSize, weight: style.fontWeight, line: style.lineHeight,
      spacing: style.letterSpacing, variations: style.fontVariationSettings, transform: style.textTransform,
      color: style.color, opacity, shade: [...swatch.getImageData(0, 0, 1, 1).data.slice(0, 3)],
    }
  }
  return rows.map(row => {
    const parent = row.parentElement.closest('details')
    const parentOpen = parent?.open
    if (parent) parent.open = true
    const initial = row.open
    const summary = row.querySelector(':scope > summary')
    const title = summary.querySelector('strong')
    const preview = summary.querySelector('.info-row-copy > span')
    if (initial) summary.click()
    const heading = typography(title)
    const collapsed = preview && typography(preview)
    summary.click()
    const expanded = [...row.querySelectorAll(':scope > .info-row-details > p')].map(typography)
    const result = { heading, collapsed, expanded, openHeading: typography(title), open: row.open }
    summary.click()
    result.closed = !row.open
    result.restored = preview && typography(preview)
    if (initial) summary.click()
    if (parent) parent.open = parentOpen
    return result
  })
}

const browser = await chromium.launch()
try {
  for (const width of [390, 768, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    await page.route('**/*', route => route.request().method() === 'GET' && route.request().url().startsWith(origin + '/')
      ? route.continue() : route.abort())
    let compared = 0
    for (const path of paths) {
      await page.goto(origin + path, { waitUntil: 'domcontentloaded' })
      const rows = page.locator('details.info-row')
      await rows.first().waitFor({ state: 'attached' })
      await page.evaluate(() => document.fonts.ready)
      const results = await rows.evaluateAll(inspect)
      assert(results.length > 0, path)
      for (const [index, row] of results.entries()) {
        const label = `${path} at ${width}px, row ${index + 1}`
        assert(row.open && row.closed, label)
        assert.deepEqual(row.openHeading, row.heading, label)
        assert.deepEqual(row.restored, row.collapsed, label)
        // A group can contain only nested rows, without a paragraph of its own.
        if (row.collapsed && row.expanded.length) {
          assert.equal(row.collapsed.size, width < 960 ? '14px' : '16px', label)
          const [red, green, blue] = row.collapsed.shade
          assert(red === green && green === blue && red > 0 && red < 120, label)
          for (const paragraph of row.expanded) assert.deepEqual(paragraph, row.collapsed, label)
          compared++
        }
      }
    }
    assert(compared > 0)
    console.log(width, paths.length, 'pages,', compared, 'rows with matching text styles')
    await page.close()
  }
} finally {
  await browser.close()
}
