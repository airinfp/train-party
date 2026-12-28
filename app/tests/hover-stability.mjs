// 手牌悬停稳定性：鼠标停在灰色手牌下沿，命中区不能移动；上浮的是内层卡面，不是命中框。
import assert from 'node:assert/strict';
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';

const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:4173/?pace=0', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#btn-go-pick').click();
  await page.waitForTimeout(160);
  await page.locator('#btn-start-game').click();
  await page.waitForFunction(() => !!window.__trainParty.game && !!window.__trainParty.dealing?.active, null, { timeout: 3000 });
  // 把第一名 AI 的选择挂起：此时没有待人类处理的牌，自己的全部手牌保持灰色不可出。
  await page.evaluate(() => { window.__trainParty.ai.decidePlay = () => new Promise(() => {}); });
  await page.waitForFunction(() => {
    const a = window.__trainParty, g = a.game;
    return g && !a.dealing && g.currentId && g.currentId !== 'C' && !g.pendingAsk && document.querySelectorAll('#hand-cards .hand-card.dimmed').length > 0 && String(a.thinkingText).includes('正在思考出牌');
  }, null, { timeout: 10000 });
  await page.waitForTimeout(120);

  const target = await page.evaluate(() => {
    const root = [...document.querySelectorAll('#hand-cards .hand-card')].at(-1);
    const rr = root.getBoundingClientRect(), br = root.querySelector('.hand-card__body').getBoundingClientRect();
    return { uid: root.dataset.handUid, dimmed: root.classList.contains('dimmed'), playable: root.classList.contains('playable'), root: [rr.left, rr.top, rr.width, rr.height], body: [br.left, br.top, br.width, br.height] };
  });
  assert.equal(target.dimmed, true);
  assert.equal(target.playable, false);
  const x = target.root[0] + target.root[2] / 2;
  const y = target.root[1] + target.root[3] - 2; // 最容易触发“上浮后脱离鼠标又落下”的下沿位置
  await page.mouse.move(x, y);
  await page.waitForTimeout(320);
  const samples = [];
  for (let i = 0; i < 18; i++) {
    samples.push(await page.evaluate((uid) => {
      const root = document.querySelector(`#hand-cards .hand-card[data-hand-uid="${uid}"]`);
      const body = root.querySelector('.hand-card__body');
      const rr = root.getBoundingClientRect(), br = body.getBoundingClientRect();
      return { hover: root.matches(':hover'), root: [rr.left, rr.top, rr.width, rr.height], body: [br.left, br.top, br.width, br.height], transform: getComputedStyle(body).transform, zoomDisplay: getComputedStyle(root.querySelector('.card-zoom-name')).display, dimmed: root.classList.contains('dimmed') };
    }, target.uid));
    await page.waitForTimeout(55);
  }
  const spread = (arr, idx) => Math.max(...arr.map((s) => s[idx])) - Math.min(...arr.map((s) => s[idx]));
  console.log('GRAY hover samples', JSON.stringify({ count: samples.length, hovered: samples.filter((s) => s.hover).length, lastRoot: samples.at(-1).root.map((n) => +n.toFixed(2)), lastBody: samples.at(-1).body.map((n) => +n.toFixed(2)), bodyLift: +(target.body[1] - samples.at(-1).body[1]).toFixed(2), transform: samples.at(-1).transform, zoom: samples.at(-1).zoomDisplay, rootSpread: samples[0].root.map((_, i) => +spread(samples.map((s) => s.root), i).toFixed(3)), bodySpread: samples[0].body.map((_, i) => +spread(samples.map((s) => s.body), i).toFixed(3)) }));
  assert.equal(samples.every((s) => s.hover), true, '鼠标停在卡片下沿时应持续保持悬停，不能反复离开');
  assert.deepEqual(samples[0].root.map((_, i) => +spread(samples.map((s) => s.root), i).toFixed(3)), [0, 0, 0, 0], '手牌命中框的位置和尺寸必须完全固定');
  assert.deepEqual(samples[0].body.map((_, i) => +spread(samples.map((s) => s.body), i).toFixed(3)), [0, 0, 0, 0], '上浮后的卡面须稳定停住，不能上下弹跳');
  assert.equal(samples.every((s) => s.transform !== 'none'), true);
  assert.equal(samples.every((s) => s.dimmed), true, '别人行动时手牌仍保持灰色');
  assert.ok(target.body[1] - samples.at(-1).body[1] > 12, '灰色手牌只上浮一次并停留在抬起位置');
  assert.equal(samples.every((s) => s.zoomDisplay === 'block'), true, '卡名提示也应稳定显示、不闪烁');
  await page.screenshot({ path: 'train-party/shots/ui-22-hand-hover-stable.png' });

  // 自己的出牌阶段：真正可出的牌仍保持上浮、金色描边与稳定命中区。
  await page.mouse.move(20, 20);
  await page.waitForTimeout(220);
  const playable = await page.evaluate((uid) => {
    const a = window.__trainParty, g = a.game;
    g.pendingAsk = { type: 'play', playerId: 'C', requestId: 'hover-test', prompt: '你的出牌阶段', options: [{ type: 'play', cardId: uid, label: '打出' }, { type: 'end', label: '结束出牌' }], resolve: () => {} };
    g.currentId = 'C'; g.notify();
    const root = document.querySelector(`#hand-cards .hand-card[data-hand-uid="${uid}"]`);
    const rr = root.getBoundingClientRect(), br = root.querySelector('.hand-card__body').getBoundingClientRect();
    return { isPlayable: root.classList.contains('playable'), dimmed: root.classList.contains('dimmed'), root: [rr.left, rr.top, rr.width, rr.height], body: [br.left, br.top, br.width, br.height] };
  }, target.uid);
  assert.equal(playable.isPlayable, true);
  assert.equal(playable.dimmed, false);
  const px = playable.root[0] + playable.root[2] / 2, py = playable.root[1] + playable.root[3] - 2;
  await page.mouse.move(px, py);
  await page.waitForTimeout(320);
  const active = await page.evaluate((uid) => {
    const root = document.querySelector(`#hand-cards .hand-card[data-hand-uid="${uid}"]`);
    const body = root.querySelector('.hand-card__body');
    const rr = root.getBoundingClientRect(), br = body.getBoundingClientRect();
    const after = getComputedStyle(body, '::after');
    return { hover: root.matches(':hover'), root: [rr.left, rr.top, rr.width, rr.height], bodyTop: br.top, transform: getComputedStyle(body).transform, border: after.borderTopColor, zoom: getComputedStyle(root.querySelector('.card-zoom-name')).display };
  }, target.uid);
  console.log('PLAYABLE hover', JSON.stringify({ hover: active.hover, rootUnchanged: JSON.stringify(active.root) === JSON.stringify(playable.root), bodyLift: +(playable.body[1] - active.bodyTop).toFixed(2), transform: active.transform, border: active.border, zoom: active.zoom }));
  assert.equal(active.hover, true);
  assert.deepEqual(active.root, playable.root, '可出牌时外层的点击命中区也不能移动');
  assert.ok(playable.body[1] - active.bodyTop > 12);
  assert.notEqual(active.transform, 'none');
  assert.equal(active.zoom, 'block');
  assert.deepEqual(errors, []);
  console.log('OK：灰色手牌与可出手牌悬停均稳定，不再反复弹起落下。');
} finally {
  await browser.close();
}
