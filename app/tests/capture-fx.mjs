// 抓取一张“卡牌飞行中”的截图，确认官方卡面 + 出牌动画实际工作
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
import path from 'node:path';
const SHOTS = path.resolve('train-party/shots');
const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await page.goto('http://127.0.0.1:4173/?pace=1400', { waitUntil: 'networkidle' }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
await page.locator('[data-action="go-pick"]').first().click(); await page.waitForTimeout(120); await page.locator('#btn-start-game').click();
await page.waitForSelector('#screen-game:not(.hidden)');
// 等第一张 AI 出牌飞行
try { await page.waitForSelector('.fx-fly-card', { timeout: 16000 }); await page.waitForTimeout(90); await page.screenshot({ path: path.join(SHOTS, 'fx-01-ai-fly.png') }); console.log('captured ai fly'); } catch (e) { console.log('no ai fly:', e.message.slice(0, 80)); }
// 等人类可出牌，点第一张可出的牌并抓飞行帧
for (let i = 0; i < 240; i++) {
  const r = await page.evaluate(() => {
    const a = window.__trainParty, g = a?.game; if (!g) return 'none';
    if (g.over) return 'over';
    if (g.pendingAsk?.playerId === 'C' && g.pendingAsk?.type === 'play') return document.querySelector('#hand-cards .hand-card.playable') ? 'ready' : 'wait';
    const layer = document.querySelector('#modal-layer'), m = document.querySelector('#modal-card');
    if (layer && !layer.classList.contains('hidden') && m) {
      if (m.querySelector('.discard-grid')) { (m.querySelector('[data-action="discard-confirm"]:not([disabled])') || m.querySelector('.discard-card:not(.selected):not(.disabled)'))?.click(); return 'modal'; }
      (m.querySelector('.option-btn:not(.pass):not([disabled])') || m.querySelector('.option-btn:not([disabled])'))?.click(); return 'modal';
    }
    return 'wait';
  });
  if (r === 'ready') break; if (r === 'over') break; await page.waitForTimeout(200);
}
const card = page.locator('#hand-cards .hand-card.playable').first();
if (await card.count()) {
  // 等演出结束、没有弹窗时截一张干净的“人类回合”界面图（README 主图）
  await page.waitForFunction(() => { const a = window.__trainParty; return a && a.fxPlaying === false && a.fxQueue.length === 0 && a.game?.pendingAsk?.type === 'play'; }, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(620);
  await page.screenshot({ path: path.join(SHOTS, 'ui-04-game-mid.png') });
  await card.click(); // 进入选目标或直接打出
  if (await page.locator('.seat.targetable').count()) { await page.locator('.seat.targetable .seat-inner').first().click(); }
  try { await page.waitForSelector('.fx-fly-card', { timeout: 1500 }); await page.waitForTimeout(120); await page.screenshot({ path: path.join(SHOTS, 'fx-02-human-fly.png') }); console.log('captured human fly'); } catch (e) { console.log('no human fly:', e.message.slice(0, 80)); }
  await page.waitForTimeout(380); await page.screenshot({ path: path.join(SHOTS, 'fx-03-impact.png') });
}
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
