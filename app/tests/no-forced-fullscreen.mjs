// 所有设备（普通电脑、触屏电脑、横屏手机、竖屏手机）都不得请求全屏或锁定屏幕方向。
import assert from 'node:assert/strict';
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';

const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const APP = 'http://127.0.0.1:4173/?pace=0';
try {
  async function makePage(options, { fakeCoarse = false } = {}) {
    const context = await browser.newContext(options);
    await context.addInitScript(({ fakeCoarse }) => {
      window.__fsAttempts = 0; window.__lockAttempts = 0;
      try { Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 10, configurable: true }); } catch {}
      if (fakeCoarse) {
        const original = window.matchMedia.bind(window);
        window.matchMedia = (query) => {
          if (query === '(pointer: coarse)') return { matches: true, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } };
          return original(query);
        };
      }
      Element.prototype.requestFullscreen = function () { window.__fsAttempts++; return Promise.resolve(); };
      try {
        const proto = screen.orientation && Object.getPrototypeOf(screen.orientation);
        if (proto && 'lock' in proto) Object.defineProperty(proto, 'lock', { value: function () { window.__lockAttempts++; return Promise.resolve(); }, configurable: true });
      } catch {}
    }, { fakeCoarse });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
    await page.goto(APP, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(150);
    return { context, page, errors };
  }
  const desktopUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

  // 1) 普通电脑 + 带触摸屏的电脑：仍可完整进入选人和开局，但全屏/锁方向调用均为 0。
  for (const fakeCoarse of [false, true]) {
    const { context, page, errors } = await makePage({ viewport: { width: 1440, height: 900 }, userAgent: desktopUA }, { fakeCoarse });
    await page.locator('#btn-go-pick').click();
    await page.waitForTimeout(220);
    await page.locator('#btn-start-game').click();
    await page.waitForSelector('#screen-game:not(.hidden)', { timeout: 3000 });
    await page.waitForTimeout(350);
    const info = await page.evaluate(() => ({ fsAttempts: window.__fsAttempts, lockAttempts: window.__lockAttempts, fullscreenElement: !!document.fullscreenElement, mobileUI: document.body.classList.contains('mobile-ui'), view: window.__trainParty.view, gameStarted: !!window.__trainParty.game }));
    console.log('DESKTOP', fakeCoarse ? 'fake-coarse/touch' : 'mouse', JSON.stringify(info));
    assert.deepEqual([info.fsAttempts, info.lockAttempts], [0, 0], '电脑端不得请求全屏或锁定方向');
    assert.equal(info.fullscreenElement, false);
    assert.equal(info.mobileUI, false);
    assert.equal(info.gameStarted, true);
    assert.deepEqual(errors, []);
    await context.close();
  }

  // 2) 手机横屏：独立手机 UI 正常，但点击选人与开局不再进入全屏。
  const mobileUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
  const phoneOpts = { screen: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: mobileUA };
  const phone = await makePage({ ...phoneOpts, viewport: { width: 844, height: 390 } }, { fakeCoarse: true });
  await phone.page.locator('#btn-go-pick').tap();
  await phone.page.waitForTimeout(280);
  const afterPick = await phone.page.evaluate(() => ({ fsAttempts: window.__fsAttempts, lockAttempts: window.__lockAttempts, fullscreenElement: !!document.fullscreenElement, view: window.__trainParty.view }));
  await phone.page.locator('#btn-start-game').tap();
  await phone.page.waitForSelector('#screen-game:not(.hidden)', { timeout: 3000 });
  await phone.page.waitForTimeout(350);
  const afterStart = await phone.page.evaluate(() => ({ fsAttempts: window.__fsAttempts, lockAttempts: window.__lockAttempts, fullscreenElement: !!document.fullscreenElement, mobileUI: document.body.classList.contains('mobile-ui'), gameStarted: !!window.__trainParty.game, hasLegacyButton: !!document.querySelector('[data-action="rotate-landscape"]') }));
  console.log('PHONE landscape', JSON.stringify({ afterPick, afterStart }));
  assert.deepEqual([afterPick.fsAttempts, afterPick.lockAttempts], [0, 0], '手机进入选人时也不得请求全屏或锁定方向');
  assert.deepEqual([afterStart.fsAttempts, afterStart.lockAttempts], [0, 0], '手机开始对局时也不得请求全屏或锁定方向');
  assert.equal(afterStart.fullscreenElement, false);
  assert.equal(afterStart.mobileUI, true);
  assert.equal(afterStart.gameStarted, true);
  assert.equal(afterStart.hasLegacyButton, false, '全屏按钮必须移除');
  assert.deepEqual(phone.errors, []);
  await phone.context.close();

  // 3) 竖屏手机：只显示「请横屏游玩」的文字引导，不再有请求全屏按钮。
  const portrait = await makePage({ ...phoneOpts, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } }, { fakeCoarse: true });
  await portrait.page.waitForTimeout(250);
  const gate = await portrait.page.evaluate(() => {
    const g = document.querySelector('#mobile-rotate-gate');
    return { display: getComputedStyle(g).display, text: g.innerText.replace(/\n+/g, ' / '), buttons: g.querySelectorAll('button').length, legacyButton: !!g.querySelector('[data-action="rotate-landscape"]'), fsAttempts: window.__fsAttempts, lockAttempts: window.__lockAttempts };
  });
  console.log('PHONE portrait', JSON.stringify(gate));
  assert.equal(gate.display, 'flex');
  assert.ok(gate.text.includes('请横屏游玩') && gate.text.includes('将手机旋转为横向，画面会自动适配'));
  assert.ok(!gate.text.includes('全屏'), '竖屏提示不应再要求或提供全屏');
  assert.equal(gate.buttons, 0);
  assert.equal(gate.legacyButton, false);
  assert.deepEqual([gate.fsAttempts, gate.lockAttempts], [0, 0]);
  assert.deepEqual(portrait.errors, []);
  await portrait.context.close();

  console.log('OK：电脑、触屏电脑、横屏手机、竖屏手机均未请求全屏或锁定方向；手机横屏 UI 与竖屏旋转提示正常。');
} finally {
  await browser.close();
}
