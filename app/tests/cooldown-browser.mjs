// 端到端验证：关闭 AI 展示节奏（?pace=0）、不接任何 LLM，本地算法也必须受规则层 3 秒硬间隔约束。
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';

const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:4173/?pace=0', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.locator('[data-action="go-pick"]').first().click();
await page.waitForTimeout(120);

await page.evaluate(() => {
  window.__localPlayTimes = [];
  const layer = document.querySelector('#fx-layer');
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType !== 1 || !n.classList.contains('fx-fly-card') || n.classList.contains('fx-response-card')) continue;
      const pid = n.dataset.playerId || '';
      if (pid && pid !== 'C') window.__localPlayTimes.push({ t: performance.now(), who: pid, kind: n.dataset.cardKind || '' });
    }
  }).observe(layer, { childList: true });
});
await page.locator('#btn-start-game').click();
await page.waitForSelector('#screen-game:not(.hidden)');
console.log('config:', await page.evaluate(() => ({ aiPlayPaceMs: window.__trainParty.aiPlayPaceMs, llm: window.__trainParty.ai.hasLLM(), playIntervalMs: window.__trainParty.game?.playIntervalMs })));

const t0 = Date.now();
while (Date.now() - t0 < 36000) {
  const st = await page.evaluate(() => {
    const g = window.__trainParty?.game; if (!g) return { n: 0 };
    return { n: window.__localPlayTimes.length, over: g.over, pending: g.pendingAsk ? { type: g.pendingAsk.type, player: g.pendingAsk.playerId } : null };
  });
  if (st.n >= 3 || st.over) break;
  await page.evaluate(() => {
    const a = window.__trainParty, g = a?.game; if (!g) return;
    const layer = document.querySelector('#modal-layer'), m = document.querySelector('#modal-card');
    const db = document.querySelector('#decision-bar');
    if (db && !db.classList.contains('hidden')) { const b = db.querySelector('[data-action="decision-confirm"]:not([disabled])') || db.querySelector('[data-action="decision-pass"]:not([disabled])'); if (b) { b.click(); return 'option'; } return ''; }
    if (layer && !layer.classList.contains('hidden') && m) {
      if (m.querySelector('.discard-grid')) {
        (m.querySelector('[data-action="discard-confirm"]:not([disabled])') || m.querySelector('.discard-card:not(.selected):not(.disabled)'))?.click();
        return;
      }
      (m.querySelector('.option-btn.pass:not([disabled])') || m.querySelector('.option-btn:not([disabled])'))?.click();
      return;
    }
    // 人类回合直接结束，避免人类出牌影响“本地 AI 连续出牌”的采样。
    if (g.pendingAsk?.playerId === 'C' && g.pendingAsk?.type === 'play') document.querySelector('.end-turn-btn')?.click();
  });
  await page.waitForTimeout(160);
}
const res = await page.evaluate(() => ({ times: window.__localPlayTimes, cooldown: window.__trainParty.game?.playIntervalMs }));
console.log('local algorithm plays:', res.times.map((x) => `${x.who}:${x.kind}`).join(', '));
if (res.times.length < 3) { console.log('NOT ENOUGH LOCAL PLAYS'); await browser.close(); process.exit(1); }
const diffs = res.times.slice(1).map((x, i) => Math.round(x.t - res.times[i].t));
const min = Math.min(...diffs);
console.log('intervals (ms):', diffs.join(', '), '| min:', min, '| rule constant:', res.cooldown);
const ok = res.cooldown === 3000 && min >= 2950 && errors.length === 0;
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
if (!ok) process.exit(1);
