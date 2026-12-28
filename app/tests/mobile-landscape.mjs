import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',headless:true});
const errs=[];
// 1) Phone held in portrait: must show rotate gate
{
 const ctx=await browser.newContext({viewport:{width:390,height:844},screen:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'});
 const page=await ctx.newPage();page.on('pageerror',e=>errs.push('portrait: '+e.message));
 await page.goto('http://127.0.0.1:4173',{waitUntil:'networkidle'});await page.waitForTimeout(400);
 const st=await page.evaluate(()=>{const g=document.querySelector('#mobile-rotate-gate'),r=g.getBoundingClientRect();return {display:getComputedStyle(g).display,orientation:matchMedia('(orientation: portrait)').matches,coarse:matchMedia('(pointer: coarse)').matches,size:[r.width,r.height],text:g.innerText.replace(/\n/g,' / '),vw:visualViewport.width,vh:visualViewport.height};});
 const gateBtnCount=await page.locator('#mobile-rotate-gate button, #mobile-rotate-gate [data-action="rotate-landscape"]').count();console.log('PORTRAIT',JSON.stringify({...st,gateBtnCount}));if(gateBtnCount)throw new Error('竖屏提示层不应再有请求全屏按钮');if(st.text.includes('全屏'))throw new Error('竖屏提示不应再出现全屏文案');await page.screenshot({path:'train-party/shots/mobile-portrait-rotate.png'});await page.waitForTimeout(150);await ctx.close();
}
// 2) Phone landscape: gate hidden, home/pick/game usable by touch
{
 const ctx=await browser.newContext({viewport:{width:844,height:390},screen:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2,userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'});
 const page=await ctx.newPage();page.on('pageerror',e=>errs.push('landscape: '+e.message));
 await page.goto('http://127.0.0.1:4173/?pace=0',{waitUntil:'networkidle'});await page.evaluate(()=>localStorage.clear());await page.reload({waitUntil:'networkidle'});await page.waitForTimeout(350);
 const info=async()=>page.evaluate(()=>{const r=(s)=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(x=>+x.toFixed(1));};return {gate:getComputedStyle(document.querySelector('#mobile-rotate-gate')).display,inner:[innerWidth,innerHeight],vv:[visualViewport.width,visualViewport.height],root:getComputedStyle(document.documentElement).fontSize,homeStart:r('.home__start'),side:r('.home__side--partner'),pick:document.querySelector('#screen-pick')?.className,game:document.querySelector('#screen-game')?.className,stage:r('#game-stage'),dealing:!!window.__trainParty.dealing?.active,dealt:window.__trainParty.dealing?.dealt,hidden:document.hidden,fullscreen:!!document.fullscreenElement};});
 console.log('LAND HOME',JSON.stringify(await info()));await page.screenshot({path:'train-party/shots/mobile-landscape-home.png'});
 await page.locator('#btn-go-pick').tap();await page.waitForTimeout(300);console.log('LAND PICK',JSON.stringify(await info()));await page.screenshot({path:'train-party/shots/mobile-landscape-pick.png'});
 await page.locator('#btn-start-game').tap();await page.waitForSelector('#screen-game:not(.hidden)');await page.waitForTimeout(900);console.log('LAND DEAL',JSON.stringify(await info()));await page.screenshot({path:'train-party/shots/mobile-landscape-dealing.png'});
 await page.waitForFunction(()=>!window.__trainParty.dealing,{timeout:9000});await page.waitForTimeout(500);console.log('LAND GAME',JSON.stringify(await info()));await page.screenshot({path:'train-party/shots/mobile-landscape-game.png'});
 await ctx.close();
}
console.log('ERRORS',JSON.stringify(errs));await browser.close();
