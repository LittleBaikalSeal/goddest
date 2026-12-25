import { checkGlass, checkWorkContrast } from './check-blur.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const baseUrl = process.env.GLASS_TEST_URL || 'http://127.0.0.1:4173';
const outputDir = process.env.GLASS_TEST_OUTPUT || tmpdir();
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:2});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='warning') console.log(m.text())});
await page.goto(`${baseUrl}/glass-check.html`);
await page.waitForFunction(()=>[...document.querySelectorAll('canvas')].every(c=>c.dataset.ready));
await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
await page.screenshot({path:join(outputDir, 'glass-webgl-proof.png')});
const pixels=await page.locator('.lens canvas').first().evaluate(c=>{
 const gl=c.getContext('webgl');const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);return Array.from(a);
});
assert(pixels.some(x=>x>0));
const readPhoto = () => page.locator('.lens canvas').nth(1).evaluate(c=>{
 const gl=c.getContext('webgl');const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);return Array.from(a);
});
const photoPixels=await readPhoto();

await page.route('**/glassLens.ts*', async route => {
 const response=await route.fetch(); const body=await response.text();
 const flat=body.replace(/return[^\n]*ray\.xy[^\n]*;/g, 'return vec2(0.);');
 assert.notEqual(flat,body);
 await route.fulfill({response,body:flat});
});
await page.goto(`${baseUrl}/glass-check.html?flat`);
await page.waitForFunction(()=>[...document.querySelectorAll('canvas')].every(c=>c.dataset.ready));
await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
await page.waitForTimeout(100);
await page.screenshot({path:join(outputDir, 'glass-flat.png')});
const flatPixels=await page.locator('.lens canvas').first().evaluate(c=>{
 const gl=c.getContext('webgl');const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);return Array.from(a);
});
let moved=0;
for(let y=30;y<130;y++)for(let x=30;x<130;x++){
 const i=(y*160+x)*4;if(Math.abs(pixels[i]-flatPixels[i])>40)moved++;
}
console.log('Pixels changed by refraction alone (difference >40/255):',moved);
assert(moved>500, 'Refraction must change >5% of the central grid ROI by >40/255, with identical frost, fill and highlights');
const flatPhoto=await readPhoto();
let movedPhoto=0;
for(let y=30;y<130;y++)for(let x=30;x<130;x++){
 const i=(y*160+x)*4;if(Math.abs(photoPixels[i]-flatPhoto[i])>8)movedPhoto++;
}
console.log('Photo pixels changed by refraction alone (difference >8/255):',movedPhoto);
// Frost attenuates photo contrast; the grid above checks distortion geometry.
assert(movedPhoto>100);
await page.unroute('**/glassLens.ts*');
const testLens = page.locator('.lens canvas').first();
await testLens.evaluate(c => { window.glassLoss = c.getContext('webgl').getExtension('WEBGL_lose_context'); window.glassLoss.loseContext(); });
await page.waitForFunction(() => !document.querySelector('.lens canvas').dataset.ready);
await testLens.evaluate(() => window.glassLoss.restoreContext());
await page.waitForFunction(() => document.querySelector('.lens canvas').dataset.ready === 'true');
await page.route('**/api/v1/catalogue', route => route.fulfill({ json: {
  services: [],
  'service-categories': [{ id: 'consultations', title: 'Консультации' }, { id: 'contour', title: 'Контурная пластика' }],
} }));
let publish;
const published = new Promise(resolve => { publish = resolve });
await page.route('**/api/v1/works', async route => {
  await published;
  await route.fulfill({ json: Array.from({length: 8}, (_, index) => ({
    id: `glass-test-${index}`, categoryId: 'consultations', category: 'Консультации', title: `Проверка стекла ${index + 1}`,
    before: '/src/features/works/assets/after.png', after: '/src/features/works/assets/before.png',
  })) });
});
await page.setViewportSize({width:1920,height:1080});
await page.goto(`${baseUrl}/`);
const works = page.locator('#works');
const activeCard = works.locator('.works-card:not([inert])').first();
const frameHeight = () => works.locator('.works-carousel-frame').evaluate(frame => frame.getBoundingClientRect().height);
const loadWorksImages = () => works.locator('img').evaluateAll(imgs => Promise.all(imgs.map(img => {
  img.loading = 'eager';
  return img.decode();
})));
const waitForSlide = async number => {
  await works.getByRole('slider', { name: `Сравнить до и после: Проверка стекла ${number}`, exact: true }).waitFor()
  await page.waitForFunction(() => {
    const cards = document.querySelectorAll('#works .works-card')
    return cards.length === 5 && cards[0].getBoundingClientRect().left === 510
  })
  assert.equal(await works.getByRole('slider').count(), 1)
  assert.equal(await works.locator('[aria-live]').textContent(), `Страница ${number} из 8`)
  const [center, prev, next] = await works.locator('.works-card').evaluateAll(items => items.map(item => item.getBoundingClientRect()))
  assert.equal(center.left, 510)
  assert.equal(center.height, 630)
  assert(prev.right < center.left && center.right < next.left)
}
const catalogue = page.locator('.works-catalogue');
const waitForGrid = async number => {
  await catalogue.getByRole('slider', { name: `Сравнить до и после: Проверка стекла ${4 * (number - 1) + 1}`, exact: true }).waitFor()
  assert.equal(await catalogue.getByRole('slider').count(), 4)
  assert.equal(await catalogue.locator('[aria-live]').textContent(), `Страница ${number} из 2`)
}
await works.scrollIntoViewIfNeeded();
await works.getByText('Загружаем работы…', { exact: true }).waitFor();
const loadingHeight = await frameHeight();
assert.equal(await activeCard.count(), 0);
publish();
await waitForSlide(1);
assert(Math.abs(await frameHeight() - loadingHeight) <= 1, 'Loading must reserve the full carousel height');
assert.equal(await works.locator('.before-after canvas').count(), 0);
await loadWorksImages();
const right=works.getByRole('button',{name:'Следующие работы'});
const left=works.getByRole('button',{name:'Предыдущие работы'});
assert(await right.evaluate(button => button.querySelector('canvas[data-ready]') !== null ||
  getComputedStyle(button, '::after').visibility === 'visible'));
assert.equal(await works.locator('.before-after canvas[data-ready]').count(), 0);
await left.click();
await waitForSlide(8);
await right.click();
await waitForSlide(1);
const slider = activeCard.getByRole('slider');
await slider.focus();await page.keyboard.press('End');
assert.equal(await slider.inputValue(), '100');
const clip = await activeCard.locator('.before-after__image--after').evaluate(img => getComputedStyle(img).clipPath);
assert.match(clip.replace(/px|%/g, ''), /^inset\(0(?: 0){0,3}\)$/);
await slider.hover()
const scrollY = await page.evaluate(() => window.scrollY)
// A short gesture must move the card proportionally before snapping back.
await page.mouse.wheel(96, 0)
await page.waitForFunction(() => {
  const x = document.querySelector('#works .works-card').getBoundingClientRect().left
  return x < 495 && x > 200
})
await waitForSlide(1)
await page.mouse.wheel(420, 10)
await waitForSlide(2)
assert.equal(await slider.inputValue(), '50')
await page.mouse.wheel(-420, 0)
await waitForSlide(1)
assert.equal(await slider.inputValue(), '100')
assert.equal(await page.evaluate(() => window.scrollY), scrollY)
await page.mouse.wheel(2, 120)
await page.waitForFunction(y => window.scrollY > y, scrollY)
await waitForSlide(1)
await slider.click({ position: { x: 450, y: 315 } })
assert.equal(await slider.inputValue(), '50')
await page.locator('#works').screenshot({path:join(outputDir, 'works-desktop.png'), scale:'css'});
await checkGlass(activeCard, true);
await checkWorkContrast(page, activeCard);

async function checkFilters() {
  await catalogue.getByRole('button', { name: 'Контурная пластика', exact:true }).click();
  await catalogue.getByText('Работы в этой категории скоро появятся.').waitFor();
  assert.equal(await catalogue.getByRole('slider').count(), 0);
  await catalogue.getByRole('button', { name: 'Консультации', exact:true }).click();
}
const nextPage = catalogue.getByRole('button', { name: 'Следующая страница' });
const prevPage = catalogue.getByRole('button', { name: 'Предыдущая страница' });
async function checkMobileSlide(section, number) {
  const current = section.locator('.mobile-carousel > div:not([inert])');
  const range = current.getByRole('slider', { name: 'Сравнить до и после: Проверка стекла ' + number, exact:true });
  await range.waitFor();
  assert.equal(await range.getAttribute('aria-orientation'), 'vertical');
  assert.equal(await section.getByRole('slider').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await checkGlass(current, true);
}

if (!process.env.DESKTOP_ONLY) {
  // Home uses a single vertical comparison, arrows and a link to the catalogue.
  await page.setViewportSize({width:390,height:844});
  await works.locator('.mobile-carousel').scrollIntoViewIfNeeded();
  await loadWorksImages();
  await checkMobileSlide(works, 1);
  assert.equal(await works.locator('.works-grid, .works-filters').count(), 0);
  const next = works.getByRole('button', { name:'Следующая работа' });
  assert.equal(await next.evaluate(button => button.getBoundingClientRect().width), 56);
  await next.press('Enter');
  await checkMobileSlide(works, 2);
  await page.emulateMedia({reducedMotion:'reduce'});
  await works.getByRole('button', { name:'Предыдущая работа' }).click();
  await checkMobileSlide(works, 1);
  await works.screenshot({path:join(outputDir, 'works-mobile.png')});
  await works.getByRole('link', { name:'Все работы' }).click();
  await page.waitForURL('**/works');
  await checkFilters();
  await checkMobileSlide(catalogue, 1);
  await nextPage.press('Enter');
  await checkMobileSlide(catalogue, 2);
  await prevPage.click();
  await checkMobileSlide(catalogue, 1);
  await catalogue.screenshot({path:join(outputDir, 'works-catalogue-mobile.png')});
  await page.setViewportSize({width:1920,height:1080});
} else {
  await page.goto(baseUrl + '/works');
}
// Only the desktop catalogue uses a grid of four works per page.
await checkFilters();
await waitForGrid(1);
await checkGlass(catalogue.locator('.works-card').first(), false);
await nextPage.press('Enter');
await waitForGrid(2);
await prevPage.click();
await waitForGrid(1);
await page.unroute('**/api/v1/works');
await page.route('**/api/v1/works', route => route.abort());
await page.goto(`${baseUrl}/`);
await works.getByText(/Не удалось обновить работы/).waitFor();
assert.equal(await activeCard.count(), 0);
assert.deepEqual(errors,[]);
console.log('PASS: WebGL optics and recovery; stable carousel loading; CSS glass; navigation; comparison; filters; API failure state; no runtime errors.');
await browser.close();
