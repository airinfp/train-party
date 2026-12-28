// 针对人类玩家 UI 的小功能测试：妙妙盒出牌、聊天回复、规则/设置无 Key 错误提示
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:4173/?pace=0', { waitUntil: 'networkidle' }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
// 1) 无 Key 测试连接应显示错误
await page.locator('#screen-home [data-action="open-settings"]').click(); await page.waitForTimeout(150);
await page.locator('[data-action="settings-test"]').click(); await page.waitForSelector('.test-result.show.err', { timeout: 8000 });
console.log('NO-KEY TEST:', (await page.locator('.test-result').innerText()).trim().slice(0, 100));
await page.locator('#modal-card [data-action="close-modal"]').first().click(); await page.waitForTimeout(100);
// 2) 开局并等人类回合
await page.locator('[data-action="go-pick"]').first().click(); await page.waitForTimeout(100); await page.locator('#btn-start-game').click();
// 人类回合前可能先遇到需要响应的弹窗（例如被【饼从天降】指定），自动选择“出”直到真正进入自己的出牌阶段
for (let i = 0, found = false; i < 180 && !found; i++) {
  const r = await page.evaluate(() => {
    const a = window.__trainParty, g = a?.game; if (!g) return 'none';
    if (g.pendingAsk?.playerId === 'C' && g.pendingAsk?.type === 'play') return 'play';
    const layer = document.querySelector('#modal-layer'), m = document.querySelector('#modal-card');
    const db = document.querySelector('#decision-bar');
    if (db && !db.classList.contains('hidden')) { const b = db.querySelector('[data-action="decision-confirm"]:not([disabled])') || db.querySelector('[data-action="decision-pass"]:not([disabled])'); if (b) { b.click(); return 'option'; } return ''; }
    if (layer && !layer.classList.contains('hidden') && m) {
      const b = m.querySelector('.option-btn:not(.pass):not([disabled])') || m.querySelector('.option-btn:not([disabled])');
      if (b) { b.click(); return 'option'; }
    }
    return 'wait';
  });
  if (r === 'play') { found = true; break; }
  await page.waitForTimeout(260);
}
// 3) 发送聊天（本地回复）
const beforeMsgs = await page.evaluate(() => window.__trainParty.game.messages.length);
await page.locator('#chat-input').fill('@银狼 别拿我的牌啦！'); await page.locator('#btn-send-chat').click();
await page.waitForFunction((n) => window.__trainParty.game.messages.length >= n + 2, beforeMsgs, { timeout: 8000 });
console.log('LOCAL CHAT:', await page.evaluate(() => window.__trainParty.game.messages.slice(-2).map((m) => `${m.name}：${m.text}`)));
// 4) 妙妙盒使用
const beforeBox = await page.evaluate(() => ({ n: window.__trainParty.game.human.cardBox.cards.length, hp: window.__trainParty.game.human.hp }));
await page.locator('#btn-box').click(); await page.waitForTimeout(150);
const playableBox = await page.locator('.box-card.playable').count();
console.log('BOX modal playable cards:', playableBox, '| box before:', beforeBox);
if (playableBox > 0) {
  await page.locator('.box-card.playable').first().click(); await page.waitForTimeout(250);
  // 如果需要选目标，点第一个高亮座位
  if (await page.locator('.seat.targetable').count()) { await page.locator('.seat.targetable .seat-inner').first().click(); await page.waitForTimeout(400); }
  const after = await page.evaluate(() => ({ n: window.__trainParty.game.human.cardBox.cards.length, logs: window.__trainParty.game.logs.slice(-4).map((l) => l.text), pending: window.__trainParty.game.pendingAsk?.type || null, modal: window.__trainParty.ui.modal?.type || null }));
  console.log('BOX after:', JSON.stringify(after));
}
// 5) 打开搭伙面板（不实际邀请，避免依赖随机接受）；确认列出 AI 及搭伙技
await page.evaluate(() => { const a = window.__trainParty; if (a.game.pendingAsk) { a.ui.modal = { type: 'ally' }; } });
if (await page.evaluate(() => window.__trainParty.ui.modal?.type === 'ally')) { await page.waitForTimeout(100); console.log('ALLY rows:', await page.locator('.ally-row').count()); }
console.log('ERRORS', JSON.stringify(errors));
await browser.close(); process.exit(errors.length ? 1 : 0);
