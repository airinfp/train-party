// LLM 链路测试：本地模拟一个 OpenAI 兼容 /v1/chat/completions，验证设置、代理、出牌、开场白、发言回复、搭伙判断
import http from 'node:http';
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
import fs from 'node:fs'; import path from 'node:path';

const MOCK_PORT = 4199, APP = 'http://127.0.0.1:4173/?pace=0';
const calls = []; let actionCounter = 0;
const mock = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => body += c); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') { res.statusCode = 404; return res.end(JSON.stringify({ error: { message: 'not found' } })); }
    if (req.headers.authorization !== 'Bearer sk-mock-secret') { res.statusCode = 401; return res.end(JSON.stringify({ error: { message: 'bad key' } })); }
    let parsed = {}; try { parsed = JSON.parse(body); } catch {}
    const sys = parsed.messages?.[0]?.content || '', usr = parsed.messages?.[1]?.content || '';
    calls.push({ sys: sys.slice(0, 80), usr: usr.slice(0, 100) });
    const both = sys + '\n' + usr;
    let out = { ok: true, msg: '连通' };
    if (sys.includes('开局自我介绍')) out = { say: '【模拟开场白】各位，这局可别让我太失望。' };
    else if (sys.includes('出牌逻辑')) {
      let u = {}; try { u = JSON.parse(usr); } catch {}
      const cands = u.candidates || []; const usable = cands.filter((c) => c.type !== 'end');
      const pick = usable.length && actionCounter++ % 3 !== 2 ? usable[0] : { actionId: 'end' };
      out = { actionId: pick.actionId, say: '【模拟 AI 台词】这一手，我自有分寸。' };
    }
    else if (both.includes('决定是否接受开拓者的搭伙邀请')) out = { accept: true, reply: '【模拟搭伙】好，这局就先信你一次。' };
    else if (usr.includes('"must_reply":true') || both.includes('请只回应用户对你说的话')) out = { reply: '【模拟回复】听见了，开拓者。那就看我们谁先沉不住气。' };
    res.end(JSON.stringify({ id: 'mock-' + calls.length, object: 'chat.completion', model: parsed.model || 'mock-model', choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(out) }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } }));
  });
});
await new Promise((r) => mock.listen(MOCK_PORT, '127.0.0.1', r));
const SHOTS = path.resolve('train-party/shots');
const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
await page.goto(APP, { waitUntil: 'networkidle' }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle' });
await page.locator('#screen-home [data-action="open-settings"]').click(); await page.waitForTimeout(200);
await page.locator('#set-base-url').fill(`http://127.0.0.1:${MOCK_PORT}/v1`);
await page.locator('#set-api-key').fill('sk-mock-secret');
await page.locator('#set-model').fill('mock-model');
if (await page.locator('#set-use-server').isChecked()) await page.locator('#set-use-server').uncheck();
if (!(await page.locator('#set-enabled').isChecked())) await page.locator('#set-enabled').check();
await page.locator('[data-action="settings-test"]').click();
await page.waitForSelector('.test-result.ok', { timeout: 12000 });
console.log('TEST RESULT:', (await page.locator('.test-result').innerText()).trim().slice(0, 110));
await page.screenshot({ path: path.join(SHOTS, 'ui-08-settings-llm-ok.png') });
await page.locator('[data-action="settings-save"]').click(); await page.waitForTimeout(200);
console.log('BADGE:', await page.locator('#home-ai-badge').innerText());
await page.locator('[data-action="go-pick"]').first().click(); await page.waitForTimeout(150);
await page.locator('#btn-start-game').click(); await page.waitForSelector('#screen-game:not(.hidden)');
// 等人类回合（AI 用 mock 出牌）；其间若遇到响应/弃牌弹窗，自动完成
for (let i = 0; i < 200; i++) {
  const r = await page.evaluate(() => {
    const a = window.__trainParty, g = a?.game; if (!g) return 'none';
    if (g.pendingAsk?.playerId === 'C' && g.pendingAsk?.type === 'play') return 'play';
    if (g.over) return 'over';
    const layer = document.querySelector('#modal-layer'), m = document.querySelector('#modal-card');
    const db = document.querySelector('#decision-bar');
    if (db && !db.classList.contains('hidden')) { const b = db.querySelector('[data-action="decision-confirm"]:not([disabled])') || db.querySelector('[data-action="decision-pass"]:not([disabled])'); if (b) { b.click(); return 'option'; } return ''; }
    if (layer && !layer.classList.contains('hidden') && m) {
      if (m.querySelector('.discard-grid')) {
        const ok = m.querySelector('[data-action="discard-confirm"]:not([disabled])');
        if (ok) ok.click(); else m.querySelector('.discard-card:not(.selected):not(.disabled)')?.click();
        return 'modal';
      }
      const b = m.querySelector('.option-btn:not(.pass):not([disabled])') || m.querySelector('.option-btn:not([disabled])');
      if (b) { b.click(); return 'modal'; }
    }
    return 'wait';
  });
  if (r === 'play') break;
  if (r === 'over') throw new Error('game over before human reached play phase');
  await page.waitForTimeout(260);
}
if (!(await page.evaluate(() => window.__trainParty?.game?.pendingAsk?.type === 'play'))) throw new Error('human play phase not reached');
await page.waitForTimeout(300);
const summary = await page.evaluate(() => { const a = window.__trainParty, g = a.game; return { round: g.roundCount, turn: g.turnCount, current: g.currentId, history: a.ai.history.slice(0, 12).map((h) => ({ tag: h.tag, ok: h.ok, error: h.error || '' })), hasMockSay: g.logs.some((l) => l.text.includes('【模拟 AI 台词】')), hasMockOpen: g.messages.some((m) => m.text.includes('【模拟开场白】')), badge: document.querySelector('#game-ai-badge')?.textContent || '' }; });
console.log('LLM GAME:', JSON.stringify(summary));
await page.screenshot({ path: path.join(SHOTS, 'ui-09-game-llm.png') });
// 发言 + 回复
await page.locator('#chat-input').fill('@流萤 这局要不要和我搭伙？'); await page.locator('#btn-send-chat').click();
await page.waitForFunction(() => window.__trainParty?.game?.messages?.some((m) => m.text.includes('【模拟回复】')), null, { timeout: 12000 });
console.log('CHAT REPLY OK:', await page.evaluate(() => window.__trainParty.game.messages.filter((m) => m.speakerId === 'C' || m.text.includes('模拟回复')).slice(-2).map((m) => `${m.name}：${m.text}`)));
// 通过座位上的邀请搭伙按钮走 LLM 判断
await page.evaluate(() => { const a = window.__trainParty; const t = a.game.players.find((p) => p.heroId === 'firefly'); const b = document.querySelector(`.seat[data-seat="${t.id}"] .seat-ally-btn`); b.click(); });
await page.waitForFunction(() => { const g = window.__trainParty?.game; return g?.human?.allianceId && g.partnerOf(g.human); }, null, { timeout: 12000 });
console.log('ALLIANCE OK:', await page.evaluate(() => { const g = window.__trainParty.game; const p = g.partnerOf(g.human); return { partner: p.name, allySkill: g.human.allySkillId, reply: g.messages.slice(-1)[0].text, llmCalls: window.__trainParty.ai.history.filter((h) => h.ok && h.tag.startsWith('出牌')).length }; }));
await page.screenshot({ path: path.join(SHOTS, 'ui-10-game-llm-alliance.png') });
console.log('MOCK CALL COUNT:', calls.length, '| ERRORS:', JSON.stringify(errors));
await browser.close(); mock.close();
process.exit(errors.length ? 1 : 0);
