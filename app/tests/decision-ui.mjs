import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.goto('http://127.0.0.1:4173/?pace=0',{waitUntil:'networkidle'});await page.evaluate(()=>localStorage.clear());await page.reload({waitUntil:'networkidle'});await page.waitForTimeout(350);
await page.locator('#btn-go-pick').click();await page.waitForTimeout(300);await page.locator('#btn-start-game').click();await page.waitForSelector('#screen-game:not(.hidden)');
await page.evaluate(()=>{window.__barSeen=[];window.__wrapImgs=[];const bar=document.querySelector('#decision-bar');new MutationObserver(()=>{if(!bar.classList.contains('hidden'))window.__barSeen.push({t:performance.now(),prompt:bar.querySelector('.decision-prompt')?.innerText||''});}).observe(bar,{childList:true,attributes:true,attributeFilter:['class']});const wrap=document.querySelector('#played-card-wrap');new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1&&n.tagName==='IMG')window.__wrapImgs.push(n.dataset.src);}).observe(wrap,{childList:true});});
let shot=false, persist=false, steps=0;
for(let steps=0;steps<420;steps++){
 const r=await page.evaluate(async(persist)=>{
  const g=window.__trainParty?.game; if(!g)return '';
  if(document.querySelector('.result-title'))return 'result';
  if(!persist&&g.logs.some(l=>l.kind==='card'&&l.playKind)){const wrap=document.querySelector('#played-card-wrap');const img=wrap.querySelector('img');if(img){const before=wrap.querySelectorAll('img').length;window.__ref=img;g.notify();await new Promise(r=>setTimeout(r,120));if(document.querySelector('#played-card-wrap img')===window.__ref)window.__persistOk=true;}}
  const db=document.querySelector('#decision-bar');
  if(db&&!db.classList.contains('hidden')){document.querySelector('#btn-decision-test')?.remove();const b=db.querySelector('[data-action="decision-confirm"]:not([disabled])')||db.querySelector('[data-action="decision-pass"]:not([disabled])');if(b){b.click();return 'bar';}return '';}
  const layer=document.querySelector('#modal-layer'),m=document.querySelector('#modal-card');
  if(layer&&!layer.classList.contains('hidden')&&m){if(m.querySelector('.discard-grid')){(m.querySelector('[data-action="discard-confirm"]:not([disabled])')||m.querySelector('.discard-card:not(.selected):not(.disabled)'))?.click();return 'discard';}(m.querySelector('.option-btn:not(.pass):not([disabled])')||m.querySelector('.option-btn:not([disabled])'))?.click();return 'modal';}
  const t=document.querySelector('.seat.targetable .seat-inner');if(t){t.click();return 'target';}const c=document.querySelector('#hand-cards .hand-card.playable');if(c){c.click();return 'card';}const e=document.querySelector('.end-turn-btn');if(e){e.click();return 'end';}return '';
 },persist);
 if(r==='bar'&&!shot){shot=true;await page.waitForTimeout(80);await page.screenshot({path:'train-party/shots/ui-11-decision-bar.png'});}
 if(r==='card')persist=await page.evaluate(()=>!!window.__persistOk);
 if(r==='result')break;
 await page.waitForTimeout(r==='card'?150:r?240:350);
 persist=await page.evaluate(()=>!!window.__persistOk);
 if(await page.evaluate(()=>window.__barSeen.length>=2)&&persist&&shot)break;
}
const res=await page.evaluate(()=>({bars:window.__barSeen,prompts:window.__barSeen.map(x=>x.prompt),wrapAdds:window.__wrapImgs.length,refSame:!!(window.__ref&&document.querySelector('#played-card-wrap img')===window.__ref),persist:!!window.__persistOk,over:window.__trainParty.game?.over,barHtml:document.querySelector('#decision-bar')?.innerHTML.slice(0,280)}));
console.log(JSON.stringify({steps,persist,res,errs},null,1));
await browser.close();
