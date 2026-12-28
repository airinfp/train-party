// 浏览器端到端冒烟：大厅 → 选人 → 完整打一局（本地策略）→ 结算
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = (process.env.APP_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
// 自动化测试用 ?pace=0 关闭 4.4 秒的慢节奏，避免测试脚本等太久；默认游玩不受影响
const URL = BASE_URL.includes('?') ? BASE_URL + '&pace=0' : BASE_URL + '/?pace=0';
const SHOTS = path.resolve('train-party/shots'); fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = []; const consoles = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (msg) => { if (msg.type() === 'error') consoles.push(msg.text()); });
await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(SHOTS, 'ui-01-home.png') });
console.log('HOME title:', await page.title(), '| ai badge:', await page.locator('#home-ai-badge').innerText());
await page.locator('[data-action="go-pick"]').first().click();
await page.waitForTimeout(250);
await page.screenshot({ path: path.join(SHOTS, 'ui-02-pick.png') });
console.log('PICK selected:', await page.locator('.roster-card.selected').count(), '| start disabled:', await page.locator('#btn-start-game').isDisabled());
// 试一下妙妙盒弹窗，再取消
if (await page.locator('[data-action="open-box"]').count()) {
  await page.locator('[data-action="open-box"]').first().click(); await page.waitForTimeout(150);
  console.log('PICKBOX options:', await page.locator('.pickbox-item').count());
  await page.locator('#modal-card [data-action="close-modal"]').first().click(); await page.waitForTimeout(100);
}
await page.locator('#btn-start-game').click();
await page.waitForSelector('#screen-game:not(.hidden)');
await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(SHOTS, 'ui-03-game-start.png') });
let shotMid = false, steps = 0, clickedTarget = 0, resolvedOptions = 0, discards = 0;
for (steps = 0; steps < 600; steps++) {
  const r = await page.evaluate(() => {
    const layer = document.querySelector('#modal-layer'), m = document.querySelector('#modal-card');
    const db = document.querySelector('#decision-bar');
    if (db && !db.classList.contains('hidden')) { const b = db.querySelector('[data-action="decision-confirm"]:not([disabled])') || db.querySelector('[data-action="decision-pass"]:not([disabled])'); if (b) { b.click(); return 'option'; } return ''; }
    const modal = layer && !layer.classList.contains('hidden');
    if (document.querySelector('.result-title')) return 'result';
    if (modal && m?.querySelector('.discard-grid')) {
      const ok = m.querySelector('[data-action="discard-confirm"]:not([disabled])');
      if (ok) { ok.click(); return 'discard'; }
      m.querySelector('.discard-card:not(.selected):not(.disabled)')?.click(); return 'pickdiscard';
    }
    if (modal && m?.querySelector('.option-btn')) {
      const b = m.querySelector('.option-btn:not(.pass):not([disabled])') || m.querySelector('.option-btn:not([disabled])');
      if (b) { b.click(); return 'option'; } return '';
    }
    const t = document.querySelector('.seat.targetable .seat-inner'); if (t) { t.click(); return 'target'; }
    const c = document.querySelector('#hand-cards .hand-card.playable'); if (c) { c.click(); return 'card'; }
    const e = document.querySelector('.end-turn-btn'); if (e) { e.click(); return 'end'; }
    return '';
  });
  if (r === 'result') { console.log('RESULT at step', steps); break; }
  if (r === 'option') resolvedOptions++; else if (r === 'target') clickedTarget++; else if (r === 'discard') discards++;
  await page.waitForTimeout(r === 'card' || r === 'pickdiscard' ? 160 : (r ? 330 : 420));
  if (!shotMid && steps > 12) { await page.screenshot({ path: path.join(SHOTS, 'ui-04-game-mid.png') }); shotMid = true; }
}
await page.waitForTimeout(600);
if (await page.locator('.result-title').count()) {
  await page.screenshot({ path: path.join(SHOTS, 'ui-05-result.png') });
  console.log('RESULT:', (await page.locator('.result-title').innerText()).trim(), '|', (await page.locator('.result-sub').innerText()).trim().slice(0, 80));
  console.log('STATS:', await page.locator('.result-stats').innerText());
  // 点“再来一局”，确认可以重新开始
  await page.locator('[data-action="result-again"]').click(); await page.waitForTimeout(1600);
  console.log('REMATCH turn badge:', await page.locator('#turn-badge').innerText(), '| deck:', await page.locator('#deck-count').innerText());
} else {
  console.log('NO RESULT after', steps, 'steps', await page.evaluate(() => ({ modal: window.__last || '', html: document.querySelector('#modal-card')?.innerText?.slice(0, 200), turn: document.querySelector('#turn-badge')?.innerText })));
  await page.screenshot({ path: path.join(SHOTS, 'ui-05-timeout.png') });
}
// 弹窗：开一页新的大厅做规则 / 图鉴 / 设置测试，避免被对局中的人类响应弹窗遮挡
const page2 = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page2.on('pageerror', (e) => errors.push('PAGEERROR2 ' + e.message));
page2.on('console', (msg) => { if (msg.type() === 'error') consoles.push('p2: ' + msg.text()); });
await page2.goto(URL, { waitUntil: 'networkidle' }); await page2.waitForTimeout(300);
await page2.locator('#screen-home .home-local-tools [data-action="open-rules"]').click(); await page2.waitForTimeout(200);
await page2.screenshot({ path: path.join(SHOTS, 'ui-06-rules.png') });
console.log('RULES tabs:', await page2.locator('.tab-btn').count());
await page2.locator('.tab-btn[data-tab="cards"]').click(); await page2.waitForTimeout(150);
await page2.screenshot({ path: path.join(SHOTS, 'ui-06b-codex-cards.png') });
console.log('CARD CODEX items:', await page2.locator('.oc-card-slot').count());
await page2.locator('.tab-btn[data-tab="heroes"]').click(); await page2.waitForTimeout(150);
await page2.screenshot({ path: path.join(SHOTS, 'ui-06c-codex-heroes.png') });
console.log('PARTNER entries:', await page2.locator('.oc-avatar-slot').count());
await page2.locator('#modal-card [data-action="close-modal"]').first().click(); await page2.waitForTimeout(120);
await page2.locator('#screen-home [data-action="open-settings"]').click(); await page2.waitForTimeout(200);
await page2.screenshot({ path: path.join(SHOTS, 'ui-07-settings.png') });
console.log('SETTINGS fields:', await page2.locator('#set-base-url').inputValue(), '|', await page2.locator('#set-model').inputValue());
await page2.locator('#modal-card [data-action="close-modal"]').first().click();
console.log('ERRORS', JSON.stringify(errors));
console.log('CONSOLE_ERRORS', JSON.stringify(consoles.slice(0, 8)));
console.log(JSON.stringify({ steps, clickedTarget, resolvedOptions, discards }));
await browser.close();
process.exit(errors.length ? 1 : 0);
