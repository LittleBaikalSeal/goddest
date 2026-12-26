import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const baseURL = process.env.TEST_URL || 'http://127.0.0.1:5173'
assert.match(baseURL,/^http:\/\/127\.0\.0\.1:\d+$/)
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ baseURL, reducedMotion:'no-preference' })
  page.setDefaultTimeout(10000)
  await page.route('**/*', route => route.request().method()==='GET' && route.request().url().startsWith(baseURL+'/')
    ? route.continue() : route.abort())
  for (const width of [320,390,768,1024,1440,1920]) {
    await page.setViewportSize({width,height:width>=960 ? 1080 : 844})
    for (const slug of width < 960 ? ['acne'] : ['', 'acne','hardware','spa','body-contouring']) {
      await page.goto(slug ? '/services/'+slug : '/', {waitUntil:'domcontentloaded'})
      const stage = page.locator('#reviews .reviews-stage')
      await stage.waitFor()
      await stage.scrollIntoViewIfNeeded()
      await page.mouse.move(0,0)
      if (width < 960) {
        assert.equal(await stage.locator('.reviews-mobile .review-card').count(),3)
        assert.equal(await stage.locator('.review-track').count(),0)
        await stage.locator('.reviews-mobile button').first().click()
        await page.locator('dialog[open] .review-card').first().waitFor()
        assert.equal(await page.locator('dialog[open] .review-card').count(),5)
        await page.keyboard.press('Escape')
        console.log(width,'mobile list and dialog')
        continue
      }
      await page.locator('#reviews .reviews-stage[data-paused=false] .review-slot').first().waitFor()
      const speeds = await stage.locator('.review-track').evaluateAll(tracks => tracks.map(track => {
        const [animation] = track.getAnimations()
        if (!animation) return 0
        animation.pause()
        const timing = animation.effect.getTiming()
        const sample = t => {
          animation.currentTime = timing.delay+timing.duration+t
          return new DOMMatrixReadOnly(getComputedStyle(track).transform).m42
        }
        const start = sample(1000)
        const delta = sample(2000)-start
        const height = track.firstElementChild.offsetHeight
        if (height < track.parentElement.clientHeight) throw Error('Track shorter than viewport')
        if (Math.abs(Math.abs(sample(timing.duration-1)-sample(1))-height) > .2) throw Error(JSON.stringify({height,timing,start,delta,before:sample(timing.duration-1),after:sample(1),group:track.firstElementChild.getBoundingClientRect().height}))
        sample(2500)
        return Math.round(delta*100)/100
      }))
      console.log(width,slug||'home',speeds)
      if (slug==='body-contouring') assert.deepEqual(speeds,[0])
      else {
        assert.ok(speeds.length>=2)
        speeds.forEach((speed,index)=>assert.equal(speed, (index%2 ? 1 : -1)*(slug ? 32 : -32)))
      }
      if (slug==='acne' && process.env.SERVICE_SCREEN_DIR) {
        await stage.screenshot({path:process.env.SERVICE_SCREEN_DIR+'/ribbon-'+width+'.png'})
      }
    }
  }
} finally {
  await browser.close()
}
