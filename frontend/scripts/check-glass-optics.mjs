import { join } from 'node:path';
import { tmpdir } from 'node:os';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const baseUrl = process.env.GLASS_TEST_URL || 'http://127.0.0.1:4173';
const outputDir = process.env.GLASS_TEST_OUTPUT || tmpdir();
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1000,height:800},deviceScaleFactor:2});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(`${baseUrl}/glass-check.html`);
const lens=page.locator('.lens').first();
// Figma: the card edge is 8px to the right of the button's centre (220px here).
async function source(split){await lens.locator('figure img').evaluate(async(img,split)=>{img.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="280" height="220"><rect width="280" height="220" fill="#252525"/>${split?'<rect x="228" width="52" height="220" fill="#dadada"/>':''}</svg>`);await img.decode()},split);await page.waitForTimeout(150)}
async function read(){return lens.locator('canvas').evaluate(c=>{const gl=c.getContext('webgl');const a=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,a);return Array.from(a)})}
await page.waitForFunction(()=>[...document.querySelectorAll('canvas')].every(c=>c.dataset.ready));
await source(true);const split=await read();
await lens.screenshot({path:join(outputDir, 'optics-split.png')});
await source(false);const solid=await read();
await lens.screenshot({path:join(outputDir, 'optics-solid.png')});
let changed=0,maxSolid=0;for(let y=25;y<135;y++)for(let x=25;x<135;x++){const i=(y*160+x)*4;if(split[i]-solid[i]>40)changed++;if(Math.hypot(x-80,y-80)<60)maxSolid=Math.max(maxSolid,solid[i]);}
assert(changed>100,'Light silhouette must come from background');assert(maxSolid<130,'Solid dark source must not produce a white blob');
const threshold=y=>{for(let x=85;x<145;x++)if(split[(y*160+x)*4]>130)return x;return null;};
const middle=threshold(80),upper=threshold(45);console.log({changed,maxSolid,middle,upper});assert(middle!==upper,'Straight source edge must curve beneath lens');
assert.equal(await lens.locator('.glass-arrow__inner').evaluate(e=>getComputedStyle(e).backgroundImage),'none');
await page.route('**/api/v1/works', route => route.fulfill({ json: Array.from({length: 8}, (_, id) => ({
  id: String(id), title: 'Проверка стекла', serviceIds: [], categoryId: 'consultations', category: 'Консультации',
  before: '/src/features/works/assets/before.png', after: '/src/features/works/assets/after.png',
})) }));
await page.goto(baseUrl);await page.setViewportSize({width:1920,height:1300});await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#works').scrollIntoViewIfNeeded();
const activeCard = page.locator('#works-carousel .works-card').first();
await activeCard.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));await page.waitForTimeout(200);
const label=activeCard.locator('.before-after__label').nth(1);await label.screenshot({path:join(outputDir, 'glass-label.png')});
await activeCard.locator('.before-after__divider').screenshot({path:join(outputDir, 'glass-divider.png')});
await page.getByRole('button',{name:'Следующие работы'}).screenshot({path:join(outputDir, 'glass-arrow.png')});
assert.deepEqual(errors,[]);await browser.close();console.log('PASS: no fixed blob; source-dependent silhouette; curved source edge; no runtime errors.');
