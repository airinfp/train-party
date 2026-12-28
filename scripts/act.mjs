// 通过 CDP 连接到正在运行的记录浏览器（9333），执行一次简单动作。
// 用法: node act.mjs <cmd> [arg]
//   text                   打印当前活动页可见文本
//   eval <js表达式>         在页面执行并打印 JSON 结果
//   click <可见文字>        点击文本完全匹配（或包含）的最内层可点击元素
//   clickcss <selector>    点击 CSS 选择器首个可见元素
//   shot <file>            截图
//   clickxy <x> <y>        按坐标点击（视口坐标）
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core');
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];
const pages = ctx.pages().filter((p) => !p.isClosed());
let page = pages[pages.length - 1];
for (const p of pages) { try { if ((await p.title()) && p.url() !== 'about:blank') page = p; } catch {} }
const cmd = process.argv[2];
let out;
if (cmd === 'text') {
  out = await page.evaluate(() => document.body.innerText);
} else if (cmd === 'eval') {
  out = await page.evaluate(process.argv[3]);
} else if (cmd === 'click') {
  const want = process.argv[3];
  out = await page.evaluate((want) => {
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const all = [...document.querySelectorAll('button,a,div,span,li,p,label')].filter(vis).filter((e) => (e.innerText || e.textContent || '').trim() === want);
    let el = all[all.length - 1];
    if (!el) { const inc = [...document.querySelectorAll('button,a,div,span,li,p,label')].filter(vis).filter((e) => (e.innerText || '').includes(want)); el = inc[inc.length - 1]; }
    if (!el) return { ok: false, reason: 'not found' };
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    el.click();
    return { ok: true, tag: el.tagName, cls: el.className, rect: { x: r.x, y: r.y, w: r.width, h: r.height } };
  }, want);
  await page.waitForTimeout(1500);
} else if (cmd === 'clickcss') {
  const el = await page.$(process.argv[3]);
  if (el) { await el.click(); out = { ok: true }; await page.waitForTimeout(1000); } else out = { ok: false };
} else if (cmd === 'shot') {
  const f = path.resolve(process.argv[3]);
  await page.screenshot({ path: f, type: 'png' });
  out = { ok: true, file: f };
} else if (cmd === 'clickxy') {
  const x = Number(process.argv[3]), y = Number(process.argv[4]);
  await page.mouse.click(x, y); out = { ok: true, x, y }; await page.waitForTimeout(800);
} else if (cmd === 'url') {
  out = { url: page.url(), title: await page.title() };
} else out = { err: 'unknown cmd' };
console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 2));
// 只断开 CDP 连接，不关闭浏览器窗口
process.exit(0);
