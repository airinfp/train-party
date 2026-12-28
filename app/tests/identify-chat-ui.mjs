// 指认阶段 LLM 现场发言：桌面端 + 手机横屏
import http from 'node:http';
import assert from 'node:assert/strict';
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';

const APP = 'http://127.0.0.1:4173/?pace=0';
const MOCK_KEY = 'sk-mock-identify';
const calls = [];
const mock = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url !== '/v1/chat/completions' || req.method !== 'POST') { res.statusCode = 404; return res.end('{"error":{"message":"not found"}}'); }
    if (req.headers.authorization !== `Bearer ${MOCK_KEY}`) { res.statusCode = 401; return res.end('{"error":{"message":"bad key"}}'); }
    let parsed = {}; try { parsed = JSON.parse(body); } catch {}
    const sys = parsed.messages?.[0]?.content || '';
    const usr = parsed.messages?.[1]?.content || '';
    let task = null; try { task = JSON.parse(usr); } catch {}
    calls.push({ sys, usr, task });
    let out = { ok: true, msg: '连通' };
    if (sys.includes('开局自我介绍')) out = { say: '【模拟开场白】各位，这局可别让我太失望。' };
    else if (sys.includes('指认阶段直接对你说话')) {
      const identity = task?.situation?.your_public_identity || '角色';
      out = { reply: `【模拟指认回复】${identity}：想套我的话？先拿出点诚意来呀。` };
    } else if (usr.includes('"must_reply":true')) out = { reply: '【模拟回复】听见了，开拓者。' };
    const payload = JSON.stringify({ id: `mock-${calls.length}`, object: 'chat.completion', model: parsed.model || 'mock-model', choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(out) }, finish_reason: 'stop' }] });
    // “慢一点回答”用于验证等待模型回复期间仍可确认指认，迟到的回复不会污染下一阶段。
    const slow = sys.includes('指认阶段直接对你说话') && usr.includes('慢一点回答');
    setTimeout(() => res.end(payload), slow ? 500 : 0);
  });
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const MOCK_PORT = mock.address().port;

let browser;
try {
  browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });

  async function startIdentify(contextOptions, label) {
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label} console: ${m.text().slice(0, 200)}`); });
    page.on('response', (r) => { if (r.status() >= 400) errors.push(`${label} HTTP ${r.status()}: ${r.url()}`); });
    await page.goto(APP, { waitUntil: 'networkidle' });
    await page.evaluate(({ port, key }) => {
      localStorage.clear();
      localStorage.setItem('trainPartyRecreation.aiSettings.v1', JSON.stringify({
        baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: key, model: 'mock-model', useServer: false,
        temperature: 0.85, maxTokens: 380, timeoutMs: 35000, enabled: true,
      }));
    }, { port: MOCK_PORT, key: MOCK_KEY });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(150);
    await page.locator('#btn-go-pick').click();
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.__trainParty.selectedHeroes = ['huohua', 'firefly', 'danheng', 'kafka', 'march7th']; });
    assert.equal(await page.evaluate(() => window.__trainParty.ai.hasLLM()), true, `${label}: LLM 应已启用`);
    await page.locator('#btn-start-game').click();
    await page.waitForFunction(() => !!window.__trainParty.game && !!window.__trainParty.dealing?.active, null, { timeout: 3000 });
    // 冻结普通出牌 AI，保证本测试只观察指认阶段，无需等待整局推进。
    await page.evaluate(() => { window.__trainParty.ai.decidePlay = () => new Promise(() => {}); });
    await page.waitForFunction(() => !window.__trainParty.dealing, null, { timeout: 10000 });
    await page.waitForTimeout(200);
    const setup = await page.evaluate(() => {
      const a = window.__trainParty, g = a.game;
      a.fxEnabled = false; a.fxPlaying = false; a.fxQueue.length = 0;
      window.__idDone = null;
      window.__idPromise = g.runIdentification().then((v) => { window.__idDone = v; return v; });
      const secret = g.players.find((p) => p.secretSparkle);
      const host = g.players.find((p) => p.heroId === 'huohua');
      const other = g.alivePlayers.find((p) => !p.isHuman && p.heroId !== 'huohua' && p.id !== secret.id);
      return { secretId: secret.id, secretName: secret.name, hostId: host.id, hostName: host.name, otherId: other.id, otherName: other.name };
    });
    await page.waitForSelector('#modal-card.identify-modal .identify-chat', { timeout: 3000 });
    await page.waitForTimeout(120);
    return { context, page, errors, setup };
  }

  // ---------- 桌面端 ----------
  {
    const { context, page, errors, setup } = await startIdentify({ viewport: { width: 1440, height: 900 } }, 'desktop');
    const initial = await page.evaluate(() => {
      const txt = (e) => e?.innerText.replace(/\n+/g, ' / ').trim();
      return {
        title: txt(document.querySelector('.identify-head h2')),
        badge: txt(document.querySelector('.identify-chat-badge')),
        targets: [...document.querySelectorAll('.identify-chat-target')].map((e) => e.innerText.trim()),
        active: txt(document.querySelector('.identify-chat-target.is-active')),
        thread: [...document.querySelectorAll('.identify-chat-msg:not(.typing)')].map(txt),
        placeholder: document.querySelector('#identify-chat-input')?.placeholder,
        sendDisabled: document.querySelector('.identify-chat-send')?.disabled,
        inputFont: getComputedStyle(document.querySelector('#identify-chat-input')).fontSize,
        modal: (() => { const r = document.querySelector('#modal-card').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height }; })(),
      };
    });
    console.log('DESKTOP initial', JSON.stringify(initial));
    assert.equal(initial.title, '请选择花火扮演的玩家！');
    assert.equal(initial.badge, 'LLM 已接入');
    assert.deepEqual(initial.targets, [setup.hostName, '流萤', '丹恒', '卡芙卡', '三月七']);
    assert.equal(initial.active, setup.hostName);
    assert.equal(initial.thread.length, 1);
    assert.ok(initial.thread[0].includes(setup.hostName) && initial.thread[0].includes('花火藏得够久了'));
    assert.ok(initial.placeholder.includes(setup.hostName));
    assert.equal(initial.sendDisabled, true);
    assert.ok(initial.modal.top >= 0 && initial.modal.bottom <= 900 && initial.modal.left >= 0 && initial.modal.right <= 1440, '桌面弹层应完整显示');

    // 先选好怀疑对象，之后聊天不能丢失这个选择。
    await page.locator(`.identify-candidate[data-target="${setup.secretId}"]`).click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.identify-candidate.is-selected').getAttribute('data-target'), setup.secretId);
    assert.equal(await page.locator('.identify-confirm-btn').isDisabled(), false);

    // 1) 对主持人火花发言：Enter 发送
    const askHost = '火花，你偷偷告诉我，谁是花火？';
    await page.locator('#identify-chat-input').fill(askHost);
    assert.equal(await page.locator('.identify-chat-send').isDisabled(), false);
    await page.locator('#identify-chat-input').press('Enter');
    await page.waitForFunction(() => window.__trainParty.game.messages.some((m) => m.phase === 'identify' && m.kind === 'talk' && m.text.includes('【模拟指认回复】火花')));
    let state = await page.evaluate(() => {
      const a = window.__trainParty, g = a.game;
      return {
        msgs: g.messages.filter((m) => m.phase === 'identify').map((m) => ({ name: m.name, kind: m.kind, text: m.text })),
        thread: [...document.querySelectorAll('.identify-chat-msg:not(.typing)')].map((e) => e.innerText.replace(/\n+/g, ' / ')),
        selected: document.querySelector('.identify-candidate.is-selected')?.dataset.target,
        confirmDisabled: document.querySelector('.identify-confirm-btn')?.disabled,
        inputValue: document.querySelector('#identify-chat-input')?.value,
        inputDisabled: document.querySelector('#identify-chat-input')?.disabled,
        typing: a.typing.size, pending: g.pendingAsk?.type, result: g.identificationResult ?? null,
      };
    });
    console.log('DESKTOP host reply', JSON.stringify(state));
    assert.equal(state.msgs.length, 3);
    assert.deepEqual(state.msgs.map((m) => m.kind), ['talk', 'chat', 'talk']);
    assert.equal(state.msgs[1].name, '开拓者');
    assert.equal(state.msgs[1].text, askHost);
    assert.equal(state.msgs[2].name, setup.hostName);
    assert.ok(state.msgs[2].text.includes('【模拟指认回复】火花'));
    assert.equal(state.thread.length, 3);
    assert.equal(state.selected, setup.secretId);
    assert.equal(state.confirmDisabled, false);
    assert.equal(state.inputValue, '');
    assert.equal(state.inputDisabled, false);
    assert.equal(state.typing, 0);
    assert.equal(state.pending, 'identify');
    assert.equal(state.result, null);
    const hostCall = calls.filter((c) => c.sys.includes('指认阶段直接对你说话')).at(-1);
    assert.ok(hostCall.sys.includes('你是主持人火花'));
    assert.ok(hostCall.sys.includes(setup.secretName));
    assert.ok(hostCall.sys.includes('不要直接把答案说破'));
    assert.equal(hostCall.task?.task.includes(askHost), true);
    assert.equal(hostCall.task?.must_reply, true);

    // 2) 对被顶替的候选人本人发言：她知道自己是花火，但应继续伪装
    await page.locator(`.identify-chat-target[data-target="${setup.secretId}"]`).click();
    await page.waitForTimeout(80);
    let active = await page.locator('.identify-chat-target.is-active').innerText();
    assert.equal(active.trim(), setup.secretName);
    assert.ok((await page.locator('#identify-chat-input').getAttribute('placeholder')).includes(setup.secretName));
    await page.locator('#identify-chat-input').fill('那你是花火吗？');
    await page.locator('.identify-chat-send').click();
    await page.waitForFunction((name) => window.__trainParty.game.messages.some((m) => m.phase === 'identify' && m.kind === 'talk' && m.text.includes(`【模拟指认回复】${name}`)), setup.secretName);
    const secretCall = calls.filter((c) => c.sys.includes('指认阶段直接对你说话')).at(-1);
    assert.ok(secretCall.sys.includes(`你其实正是花火假扮的${setup.secretName}`), '隐藏花火应拿到自己的秘密视角');
    assert.ok(secretCall.sys.includes('不要承认自己就是花火'));
    assert.equal(secretCall.task?.situation?.your_public_identity, setup.secretName);
    assert.ok(secretCall.task?.situation?.recent_dialog.some((l) => l.includes(askHost)), '模型应看到本阶段此前的对话');
    assert.equal(await page.locator('.identify-candidate.is-selected').getAttribute('data-target'), setup.secretId);
    assert.equal(await page.evaluate(() => window.__trainParty.game.pendingAsk?.type), 'identify');

    // 3) 对普通候选人发言：不知道答案，不能获得上帝视角
    await page.locator(`.identify-chat-target[data-target="${setup.otherId}"]`).click();
    await page.waitForTimeout(80);
    await page.locator('#identify-chat-input').fill('你觉得谁最可疑？');
    await page.locator('.identify-chat-send').click();
    await page.waitForFunction((name) => window.__trainParty.game.messages.some((m) => m.phase === 'identify' && m.kind === 'talk' && m.text.includes(`【模拟指认回复】${name}`)), setup.otherName);
    const otherCall = calls.filter((c) => c.sys.includes('指认阶段直接对你说话')).at(-1);
    assert.ok(otherCall.sys.includes('你并不是被花火顶替的人'));
    assert.ok(otherCall.sys.includes('也不知道花火到底藏在谁那里'));
    assert.ok(!otherCall.sys.includes(`你其实正是花火假扮的${setup.secretName}`));
    const finalState = await page.evaluate(() => {
      const a = window.__trainParty, g = a.game;
      const msgs = g.messages.filter((m) => m.phase === 'identify');
      return {
        kinds: msgs.map((m) => m.kind), speakers: msgs.map((m) => m.name),
        threadCount: document.querySelectorAll('.identify-chat-msg').length,
        typing: a.typing.size, history: a.ai.history.filter((h) => h.tag.startsWith('指认对话')).map((h) => ({ tag: h.tag, ok: h.ok })),
        selected: document.querySelector('.identify-candidate.is-selected')?.dataset.target,
      };
    });
    console.log('DESKTOP after 3 exchanges', JSON.stringify(finalState));
    assert.deepEqual(finalState.kinds, ['talk', 'chat', 'talk', 'chat', 'talk', 'chat', 'talk']);
    assert.equal(finalState.threadCount, 7);
    assert.equal(finalState.typing, 0);
    // ai.history 按最新调用倒序：第三问 → 第二问 → 第一问
    assert.deepEqual(finalState.history.map((h) => h.tag), [`指认对话:${setup.otherName}`, `指认对话:${setup.secretName}`, '指认对话:火花']);
    assert.ok(finalState.history.every((h) => h.ok));
    assert.equal(finalState.selected, setup.secretId);
    await page.screenshot({ path: 'train-party/shots/ui-21-identify-chat.png' });

    // 模型还在回答时也可以直接确认指认；迟到的回复不得写进票数揭晓/后续阶段。
    await page.locator('#identify-chat-input').fill('慢一点回答：我再想想');
    await page.locator('.identify-chat-send').click();
    await page.waitForSelector('.identify-chat-msg.typing', { timeout: 1000 });
    assert.equal(await page.locator('#identify-chat-input').isDisabled(), true);
    assert.equal(await page.locator('.identify-chat-send').isDisabled(), true);
    assert.equal(await page.locator('.identify-confirm-btn').isDisabled(), false, '等待模型回复时仍可直接确认指认');

    // 指认仍按原流程结算，不因聊天卡住。
    await page.locator('.identify-confirm-btn').click();
    await page.waitForSelector('.identify-result-stage', { timeout: 2000 });
    await page.waitForFunction(() => window.__idDone !== null, null, { timeout: 5000 });
    const done = await page.evaluate(() => {
      const a = window.__trainParty, g = a.game;
      const phaseMsgs = g.messages.filter((m) => m.phase === 'identify');
      return { done: window.__idDone, chatCleared: a.ui.identifyChat === null, modalHasChat: !!document.querySelector('.identify-chat'), result: !!g.identificationResult, ask: g.pendingAsk?.type || null, typing: a.typing.size, identifyCount: phaseMsgs.length, lastIdentify: phaseMsgs.at(-1) ? { kind: phaseMsgs.at(-1).kind, speakerId: phaseMsgs.at(-1).speakerId, text: phaseMsgs.at(-1).text } : null };
    });
    console.log('DESKTOP settle', JSON.stringify(done));
    assert.equal(done.done, true);
    assert.equal(done.chatCleared, true);
    assert.equal(done.modalHasChat, false);
    assert.equal(done.typing, 0);
    assert.equal(done.identifyCount, 8, '等待中的回复应被丢弃，不能多出一条迟到的 AI 发言');
    assert.deepEqual(done.lastIdentify, { kind: 'chat', speakerId: 'C', text: '慢一点回答：我再想想' });
    assert.deepEqual(errors, [], '桌面端不应有页面错误');
    await context.close();
  }

  // ---------- 手机横屏 ----------
  {
    const mobileUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
    const { context, page, errors, setup } = await startIdentify({
      viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: mobileUA,
    }, 'mobile');
    assert.equal(await page.evaluate(() => document.body.classList.contains('mobile-ui')), true);
    await page.locator(`.identify-candidate[data-target="${setup.secretId}"]`).tap();
    await page.waitForTimeout(100);
    await page.locator(`.identify-chat-target[data-target="${setup.secretId}"]`).tap();
    await page.waitForTimeout(100);
    await page.locator('#identify-chat-input').fill('手机也能直接问你吗？');
    await page.locator('.identify-chat-send').tap();
    await page.waitForFunction((name) => window.__trainParty.game.messages.some((m) => m.phase === 'identify' && m.kind === 'talk' && m.text.includes(`【模拟指认回复】${name}`)), setup.secretName);
    await page.waitForTimeout(120);
    const layout = await page.evaluate(() => {
      const R = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10); };
      const modal = document.querySelector('#modal-card').getBoundingClientRect();
      const confirm = document.querySelector('.identify-confirm-btn').getBoundingClientRect();
      const send = document.querySelector('.identify-chat-send').getBoundingClientRect();
      const input = document.querySelector('#identify-chat-input').getBoundingClientRect();
      return {
        vw: innerWidth, vh: innerHeight, modal: R('#modal-card'), stage: R('.identify-stage'), candidates: R('.identify-candidates'), chat: R('.identify-chat'), thread: R('#identify-chat-thread'), input: R('#identify-chat-input'), send: R('.identify-chat-send'), confirm: R('.identify-confirm-btn'),
        modalInView: modal.left >= 0 && modal.top >= 0 && modal.right <= innerWidth + .5 && modal.bottom <= innerHeight + .5,
        confirmInModal: confirm.top >= modal.top && confirm.bottom <= modal.bottom + .5 && confirm.left >= modal.left && confirm.right <= modal.left + modal.width + .5,
        sendInModal: send.top >= modal.top && send.bottom <= modal.bottom + .5 && send.right <= modal.right + .5,
        inputInside: input.left >= modal.left && input.right <= modal.right + .5,
        inputFont: getComputedStyle(document.querySelector('#identify-chat-input')).fontSize,
        selected: document.querySelector('.identify-candidate.is-selected')?.dataset.target,
        last: [...document.querySelectorAll('.identify-chat-msg:not(.typing)')].at(-1)?.innerText.replace(/\n+/g, ' / '),
        msgs: window.__trainParty.game.messages.filter((m) => m.phase === 'identify').map((m) => `${m.name}：${m.text}`),
      };
    });
    console.log('MOBILE layout', JSON.stringify(layout));
    assert.equal(layout.modalInView, true, '手机指认弹层必须完整留在视口内');
    assert.equal(layout.confirmInModal, true, '手机确认指认按钮不能被聊天区挤出弹层');
    assert.equal(layout.sendInModal, true, '手机发送按钮必须在弹层内');
    assert.equal(layout.inputInside, true, '手机输入框必须在弹层内');
    assert.equal(layout.inputFont, '16px');
    assert.equal(layout.selected, setup.secretId);
    assert.ok(layout.last?.includes(`【模拟指认回复】${setup.secretName}`));
    assert.equal(layout.msgs.length, 3);
    assert.ok(layout.chat[1] + layout.chat[3] <= 390, '手机发言区应在屏幕高度内');
    await page.screenshot({ path: 'train-party/shots/mobile-identify-chat.png' });
    await page.locator('.identify-confirm-btn').tap();
    await page.waitForSelector('.identify-result-stage', { timeout: 2000 });
    await page.waitForFunction(() => window.__idDone !== null, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__idDone), true);
    assert.deepEqual(errors, [], '手机端不应有页面错误');
    await context.close();
  }

  console.log('OK：指认阶段 LLM 发言已在桌面端与手机横屏通过；LLM 调用', calls.filter((c) => c.sys.includes('指认阶段直接对你说话')).length, '次；错误 []');
} catch (e) {
  console.error('FAIL', e.stack || String(e));
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } catch {}
  await new Promise((resolve) => mock.close(resolve));
}
