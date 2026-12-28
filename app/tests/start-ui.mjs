// 大厅 / 邀请伙伴两屏的官方式版式与互斥检查（不会同时出现两个“开始对局”画面）。
import { chromium } from 'file:///C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs';
import path from 'node:path';

const SHOTS = path.resolve('train-party/shots');
const browser = await chromium.launch({ executablePath: 'C:/Users/airinfp/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(350);

const visibleCount = async (sel) => page.locator(sel).evaluateAll((els) => els.filter((el) => {
  const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
}).length);
const snap = async (label) => {
  const info = await page.evaluate(() => {
    const vis = (id) => !document.querySelector(id).classList.contains('hidden');
    const stage = (id) => { const r = document.querySelector(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
    return { home: vis('#screen-home'), pick: vis('#screen-pick'), game: vis('#screen-game'), homeStage: stage('#home-stage'), pickStage: stage('#pick-stage'), scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight] };
  });
  console.log(label, JSON.stringify(info));
  return info;
};

const home = await snap('HOME');
const homeButtons = await visibleCount('[data-action="go-pick"]');
const hiddenPickButtons = await visibleCount('#btn-start-game');
await page.screenshot({ path: path.join(SHOTS, 'ui-01-home.png') });
if (!home.home || home.pick || home.game || homeButtons !== 1 || hiddenPickButtons !== 0) throw new Error('大厅初始画面状态异常');

await page.locator('[data-action="go-pick"]').first().click();
await page.waitForTimeout(300);
const pick = await snap('PICK');
const homeButtonsNow = await visibleCount('[data-action="go-pick"]');
const pickButtons = await visibleCount('#btn-start-game');
await page.screenshot({ path: path.join(SHOTS, 'ui-02-pick.png') });
const pickInfo = await page.evaluate(() => ({
  roster: document.querySelectorAll('#roster .roster-card').length,
  selected: document.querySelectorAll('#roster .roster-card.selected').length,
  slots: document.querySelectorAll('#invited-row .invited-slot').length,
  startDisabled: document.querySelector('#btn-start-game').disabled,
}));
console.log('PICK INFO', JSON.stringify(pickInfo));
if (pick.home || !pick.pick || pick.game || homeButtonsNow !== 0 || pickButtons !== 1) throw new Error('切换到邀请伙伴后仍残留大厅开始画面');
if (pickInfo.roster !== 11 || pickInfo.selected !== 5 || pickInfo.slots !== 5) throw new Error('邀请伙伴面板内容数量异常');
if (errors.length) throw new Error('PAGE ERRORS: ' + errors.join(' | '));
console.log('OK：大厅与邀请伙伴画面互斥，只显示当前屏的一个开始入口。');
await browser.close();
