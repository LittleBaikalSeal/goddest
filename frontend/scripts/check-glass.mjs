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
let publish;
const published = new Promise(resolve => { publish = resolve });
await page.route('**/api/works', async route => {
  await published;
  await route.fulfill({ json: Array.from({length: 4}, (_, index) => ({
    id: `glass-test-${index}`, category: 'Консультации', title: 'Проверка стекла',
    before: '/src/features/works/assets/after.png', after: '/src/features/works/assets/before.png',
  })) });
});
await page.goto(`${baseUrl}/`);
const works = page.locator('#works');
const activeCard = works.locator('[aria-current=true]');
const frameHeight = () => works.locator('.works-carousel-frame').evaluate(frame => frame.getBoundingClientRect().height);
const loadWorksImages = () => works.locator('img').evaluateAll(imgs => Promise.all(imgs.map(img => {
  img.loading = 'eager';
  return img.decode();
})));
const waitForCenteredWork = (number) => page.waitForFunction(number => {
  const active = document.querySelector('#works-carousel [aria-current=true]');
  if (!active || !document.querySelector('#works [aria-live]')?.textContent?.startsWith(`Работа ${number} из `)) return false;
  const card = active.getBoundingClientRect();
  const list = active.parentElement.getBoundingClientRect();
  return Math.abs(card.left + card.width / 2 - list.left - list.width / 2) <= 1;
}, number);
await works.scrollIntoViewIfNeeded();
await works.getByText('Загружаем работы…', { exact: true }).waitFor();
const loadingHeight = await frameHeight();
assert.equal(await activeCard.count(), 0);
publish();
await waitForCenteredWork(1);
assert(Math.abs(await frameHeight() - loadingHeight) <= 1, 'Loading must reserve the full carousel height');
assert.equal(await works.locator('.before-after canvas').count(), 0);
await loadWorksImages();
const right=works.getByRole('button',{name:'Прокрутить работы вперёд'});
const left=works.getByRole('button',{name:'Прокрутить работы назад'});
assert.equal(await right.evaluate(button => getComputedStyle(button, '::after').visibility), 'visible');
assert.equal(await works.locator('canvas[data-ready]').count(), 0);
await left.click();
await waitForCenteredWork(4);
await right.click();
await waitForCenteredWork(1);
const slider = activeCard.getByRole('slider');
await slider.focus();await page.keyboard.press('End');
assert.equal(await slider.inputValue(), '100');
const clip = await activeCard.locator('.before-after__image--after').evaluate(img => getComputedStyle(img).clipPath);
assert.match(clip.replace(/px|%/g, ''), /^inset\(0(?: 0){0,3}\)$/);
await works.getByRole('button',{name:'Контурная пластика',exact:true}).click();
await works.getByRole('status').waitFor();
assert.equal(await works.getByRole('slider').count(),0);
await works.getByRole('button',{name:'Консультации',exact:true}).click();
await loadWorksImages();
await waitForCenteredWork(1);
await page.locator('#works').screenshot({path:join(outputDir, 'works-desktop.png')});
await page.setViewportSize({width:390,height:844});await page.locator('.works-carousel').scrollIntoViewIfNeeded();
await waitForCenteredWork(1);
assert.equal(await right.evaluate(e=>e.getBoundingClientRect().width),80);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
await right.focus();await page.keyboard.press('Enter');
await waitForCenteredWork(2);
await page.emulateMedia({reducedMotion:'reduce'});await left.click();
await waitForCenteredWork(1);
await page.locator('#works').screenshot({path:join(outputDir, 'works-mobile.png')});
await page.unroute('**/api/works');
await page.route('**/api/works', route => route.abort());
await page.goto(`${baseUrl}/`);
await works.getByText(/Не удалось обновить работы/).waitFor();
assert.equal(await activeCard.count(), 0);
assert.deepEqual(errors,[]);
console.log('PASS: WebGL optics and recovery; stable carousel loading; CSS glass; navigation; comparison; filters; API failure state; no runtime errors.');
await browser.close();
