// 开局前「调整妙妙盒」：重新选牌后，确认 / 取消 / × 都必须真正关闭弹层并同步状态。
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
  await page.waitForTimeout(180);

  const original = await page.evaluate(() => window.__trainParty.boxKinds.slice());
  const originalPreview = await page.locator('#pick-box-preview').innerText();
  const openBox = async () => {
    await page.locator('.footer-actions__btn--deck').click();
    await page.waitForSelector('#modal-layer:not(.hidden) .pickbox-item', { timeout: 2000 });
  };
  const selected = async () => page.locator('.pickbox-item.selected').evaluateAll((els) => els.map((e) => e.dataset.kind));
  const isClosed = async () => page.evaluate(() => window.__trainParty.ui.modal === null && document.querySelector('#modal-layer').classList.contains('hidden') && document.querySelector('#modal-card').innerHTML === '');

  // 1) 打开后取消一张、换一张，再用右上角 × 关闭。
  await openBox();
  assert.equal(await page.locator('.pickbox-item').count(), 7);
  assert.deepEqual((await selected()).sort(), [...original].sort());
  await page.locator('.pickbox-item[data-kind="guard"]').click();
  assert.equal(await page.locator('.pickbox-item.selected').count(), 2);
  await page.locator('.pickbox-item[data-kind="hearty_eat"]').click();
  assert.equal(await page.locator('.pickbox-item.selected').count(), 3);
  const heartyLabel = (await page.locator('.pickbox-item[data-kind="hearty_eat"] > span').last().innerText()).trim();
  const edited = await selected();
  assert.ok(edited.includes('hearty_eat') && !edited.includes('guard'));
  await page.locator('#modal-card .modal-head [data-action="close-modal"]').click();
  await page.waitForFunction(() => window.__trainParty.ui.modal === null && document.querySelector('#modal-layer').classList.contains('hidden'));
  assert.equal(await isClosed(), true, '点 × 后应真正关闭并清空弹层');
  assert.deepEqual(await page.evaluate(() => window.__trainParty.boxKinds), original, '取消不应改动已保存的妙妙盒');
  assert.equal(await page.locator('#pick-box-preview').innerText(), originalPreview);

  // 2) 重新打开、改牌并点「确认」：弹层必须消失，预览与持久化同步。
  await openBox();
  await page.locator('.pickbox-item[data-kind="guard"]').click();
  await page.locator('.pickbox-item[data-kind="hearty_eat"]').click();
  const expected = await page.evaluate(() => window.__trainParty.ui.pickBoxSelected.slice());
  await page.locator('[data-action="pickbox-confirm"]').click();
  await page.waitForFunction(() => window.__trainParty.ui.modal === null && document.querySelector('#modal-layer').classList.contains('hidden'), null, { timeout: 2000 });
  assert.equal(await isClosed(), true, '确认后应真正关闭并清空弹层，而不是留下一个关不掉的弹窗');
  const saved = await page.evaluate(() => ({ app: window.__trainParty.boxKinds.slice(), ls: JSON.parse(localStorage.getItem('trainPartyRecreation.box.v1') || 'null') }));
  assert.deepEqual(saved.app, expected);
  assert.deepEqual(saved.ls, expected);
  const preview = await page.locator('#pick-box-preview').innerText();
  assert.notEqual(preview, originalPreview);
  assert.ok(preview.includes(heartyLabel), '底部妙妙盒预览应更新为新选的牌');

  // 3) 确认后仍能再次打开；这次用底部「取消」关闭。
  await openBox();
  assert.deepEqual((await selected()).sort(), [...expected].sort(), '重新打开应显示刚确认的选择');
  await page.locator('#modal-card .modal-foot [data-action="close-modal"]').click();
  await page.waitForFunction(() => window.__trainParty.ui.modal === null && document.querySelector('#modal-layer').classList.contains('hidden'));
  assert.equal(await isClosed(), true, '确认过后弹层仍须可正常关闭');
  assert.deepEqual(await page.evaluate(() => window.__trainParty.boxKinds), expected);
  assert.deepEqual(errors, []);
  console.log('OK：妙妙盒重新选牌后，× / 确认 / 再次打开后取消均可关闭；选择已同步预览与本地存储。');
} finally {
  await browser.close();
}
