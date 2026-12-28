// 多分辨率 UI 对齐回归：抓取 1920x1080 / 1536x864 / 1366x768 / 1440x900 的大厅、选人、对局截图
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
import path from 'node:path';
const SHOTS = path.resolve('train-party/shots');
const sizes = [[1920, 1080], [1536, 864], [1366, 768], [1440, 900]];
const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const errors = [];
for (const [w, h] of sizes) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => errors.push(`${w}x${h}: ${e.message}`));
  await page.goto('http://127.0.0.1:4173/?pace=0', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, `vp-${w}x${h}-home.png`) });
  await page.locator('[data-action="go-pick"]').first().click(); await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, `vp-${w}x${h}-pick.png`) });
  await page.locator('#btn-start-game').click(); await page.waitForSelector('#screen-game:not(.hidden)');
  // 前进到人类可出牌（期间自动处理响应弹窗）
  for (let i = 0; i < 160; i++) {
    const r = await page.evaluate(() => {
      const a = window.__trainParty, g = a?.game; if (!g) return 'none';
      if (g.pendingAsk?.playerId === 'C' && g.pendingAsk?.type === 'play') return document.querySelector('#hand-cards .hand-card.playable') ? 'ready' : 'wait';
      if (g.over) return 'over';
      const layer = document.querySelector('#modal-layer'), m = document.querySelector('#modal-card');
    const db = document.querySelector('#decision-bar');
    if (db && !db.classList.contains('hidden')) { const b = db.querySelector('[data-action="decision-confirm"]:not([disabled])') || db.querySelector('[data-action="decision-pass"]:not([disabled])'); if (b) { b.click(); return 'option'; } return ''; }
      if (layer && !layer.classList.contains('hidden') && m) {
        if (m.querySelector('.discard-grid')) { (m.querySelector('[data-action="discard-confirm"]:not([disabled])') || m.querySelector('.discard-card:not(.selected):not(.disabled)'))?.click(); return 'modal'; }
        (m.querySelector('.option-btn:not(.pass):not([disabled])') || m.querySelector('.option-btn:not([disabled])'))?.click(); return 'modal';
      }
      return 'wait';
    });
    if (r === 'ready' || r === 'over') break;
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, `vp-${w}x${h}-game.png`) });
  // 点击一张有多目标的牌，检查“请选择目标 / 取消”横幅与高亮
  const entered = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#hand-cards .hand-card.playable')];
    const a = window.__trainParty, g = a?.game; const ask = g?.pendingAsk;
    if (!ask || ask.type !== 'play') return false;
    for (const c of cards) {
      const n = ask.options.filter((o) => o.type === 'play' && o.cardId === c.dataset.handUid).length;
      if (n > 1) { c.click(); return true; }
    }
    return false;
  });
  if (entered) {
    await page.waitForTimeout(220);
    await page.screenshot({ path: path.join(SHOTS, `vp-${w}x${h}-target.png`) });
    await page.keyboard.press('Escape'); await page.waitForTimeout(120);
  }
  const info = await page.evaluate(() => { const a = window.__trainParty; const stage = document.querySelector('#game-stage'); const r = stage?.getBoundingClientRect(); return { scale: a.gameScale, stage: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, inner: [window.innerWidth, window.innerHeight], enteredTarget: !!document.querySelector('.banner-cancel') }; });
  console.log(`${w}x${h}`, JSON.stringify(info));
  await page.close();
}
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
