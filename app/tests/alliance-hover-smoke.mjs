import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.goto('http://127.0.0.1:4173/?pace=0',{waitUntil:'networkidle'});await page.evaluate(()=>localStorage.clear());await page.reload({waitUntil:'networkidle'});await page.waitForTimeout(320);await page.locator('#btn-go-pick').click();await page.waitForTimeout(280);await page.locator('#btn-start-game').click();await page.waitForSelector('#screen-game:not(.hidden)');await page.waitForTimeout(450);
const seat=page.locator('.seat[data-seat="A"]');await seat.hover();await page.waitForTimeout(180);
console.log('tip hidden?',await page.locator('#seat-skill-tip').evaluate(el=>el.classList.contains('hidden')),'|',(await page.locator('#seat-skill-tip').innerText()).slice(0,140).replace(/\n/g,' / '));
await page.screenshot({path:'train-party/shots/ui-13-seat-skill-tip.png'});
const btn=page.locator('.seat[data-seat="A"] .seat-ally-btn');console.log('ally btn',await btn.count());
if(await btn.count()){await btn.click();await page.waitForTimeout(350);console.log('invite fx',await page.locator('#fx-layer .fx-ally-icon').count(),'callout',await page.locator('#fx-layer .fx-callout.ally').count());await page.screenshot({path:'train-party/shots/ui-12-alliance-fx.png'});await page.waitForTimeout(800);console.log('bond fx',await page.locator('#fx-layer .fx-ally-link').count(),'callout',await page.locator('#fx-layer .fx-callout.ally').count());}
console.log('ERRORS',JSON.stringify(errs));await browser.close();
