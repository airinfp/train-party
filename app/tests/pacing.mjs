// 验证默认模式下 AI 连续出牌间隔约 4~5 秒（不传 ?pace 参数）
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
console.log('pace config:', await page.evaluate(() => ({ aiPlayPaceMs: window.__trainParty.aiPlayPaceMs, jitter: window.__trainParty.aiPaceJitter })));
await page.locator('[data-action="go-pick"]').first().click(); await page.waitForTimeout(120);
// 用 MutationObserver 记录每个 AI 主动出牌卡面飞入动画层的时刻
await page.evaluate(() => {
  window.__aiFlyTimes = []; window.__aiFlyInfo = [];
  const layer = document.querySelector('#fx-layer');
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType === 1 && n.classList.contains('fx-fly-card') && !n.classList.contains('fx-response-card')) {
        const pid = n.dataset.playerId || '', kind = n.dataset.cardKind || '';
        if (pid && pid !== 'C') { window.__aiFlyTimes.push(performance.now()); window.__aiFlyInfo.push(`${pid}:${kind}`); }
      }
    }
  }).observe(layer, { childList: true });
});
await page.locator('#btn-start-game').click(); await page.waitForSelector('#screen-game:not(.hidden)');
const t0 = Date.now();
while (Date.now() - t0 < 45000) {
  const st = await page.evaluate(() => {
    const a = window.__trainParty, g = a?.game; if (!g) return { n: 0 };
    return { n: window.__aiFlyTimes.length, times: window.__aiFlyTimes.slice(), info: window.__aiFlyInfo.slice(), over: g.over, pending: g.pendingAsk ? { type: g.pendingAsk.type, player: g.pendingAsk.playerId } : null, playable: document.querySelectorAll('#hand-cards .hand-card.playable').length };
  });
  if (st.n >= 4) break;
  if (st.over) break;
  // 自动推进：弹窗选“出/继续”，人类回合随便出一张（若没有可出的）就结束回合
  await page.evaluate(() => {
    const a = window.__trainParty, g = a?.game; if (!g) return;
    const layer = document.querySelector('#modal-layer'), m = document.querySelector('#modal-card');
    const db = document.querySelector('#decision-bar');
    if (db && !db.classList.contains('hidden')) { const b = db.querySelector('[data-action="decision-confirm"]:not([disabled])') || db.querySelector('[data-action="decision-pass"]:not([disabled])'); if (b) { b.click(); return 'option'; } return ''; }
    if (layer && !layer.classList.contains('hidden') && m) {
      if (m.querySelector('.discard-grid')) { (m.querySelector('[data-action="discard-confirm"]:not([disabled])') || m.querySelector('.discard-card:not(.selected):not(.disabled)'))?.click(); return; }
      (m.querySelector('.option-btn:not(.pass):not([disabled])') || m.querySelector('.option-btn:not([disabled])'))?.click(); return;
    }
    const t = document.querySelector('.seat.targetable .seat-inner'); if (t) { t.click(); return; }
    const c = document.querySelector('#hand-cards .hand-card.playable'); if (c) { c.click(); return; }
    const e = document.querySelector('.end-turn-btn'); if (e) { e.click(); return; }
  });
  await page.waitForTimeout(160);
}
const res = await page.evaluate(() => ({ times: window.__aiFlyTimes, info: window.__aiFlyInfo, pace: window.__trainParty.aiPlayPaceMs, jitter: window.__trainParty.aiPaceJitter }));
console.log('AI fly count:', res.times.length, 'cards:', res.info.join(', '));
if (res.times.length < 2) { console.log('NOT ENOUGH AI PLAYS'); await browser.close(); process.exit(1); }
const diffs = []; for (let i = 1; i < res.times.length; i++) diffs.push(Math.round(res.times[i] - res.times[i - 1]));
console.log('Intervals between consecutive AI plays (ms):', diffs.join(', '));
const good = diffs.filter((d) => d >= 3600 && d <= 6200);
console.log('In expected 3.6s–6.2s window:', good.length, '/', diffs.length);
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
if (!good.length || errors.length) process.exit(1);
