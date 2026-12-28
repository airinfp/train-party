// 列车贪吃派对 · 游玩过程记录器
// 作用：用有界面的 Chromium 打开活动页并保持窗口给用户玩；同时后台记录
//   1) 每 ~2s 的页面截图（frames/）  2) DOM 可见文本变化（text_timeline.jsonl）
//   3) 所有网络响应与资源本体（network.jsonl + assets/） 4) 控制台/报错/WebSocket 帧
// 用法：node recorder.mjs <eventUrl> [outputDir]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const PW = 'C:/Users/airinfp/.dsh/profiles/desktop/node_modules/playwright-core';
const { chromium } = require(PW);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[3] || path.join(ROOT, 'recording'));
const URL_ = process.argv[2] || 'https://act.mihoyo.com/sr/event/aigameplay-xc87kl/index.html';
const PROFILE = path.join(ROOT, 'profile');
const FRAMES = path.join(OUT, 'frames');
const ASSETS = path.join(OUT, 'assets');
for (const d of [FRAMES, ASSETS, path.join(OUT, 'assets', 'img'), path.join(OUT, 'assets', 'media'), path.join(OUT, 'assets', 'fetch'), path.join(OUT, 'assets', 'other')]) fs.mkdirSync(d, { recursive: true });

const logStream = fs.createWriteStream(path.join(OUT, 'recorder.log'), { flags: 'a' });
const log = (...a) => { const line = `[${new Date().toISOString()}] ${a.join(' ')}`; logStream.write(line + '\n'); console.log(line); };
const writeJsonl = (file, obj) => fs.appendFileSync(path.join(OUT, file), JSON.stringify(obj) + '\n');
const sha1 = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 10);
const now = () => new Date().toISOString();

const EXT_BY_MIME = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/x-icon': '.ico', 'image/avif': '.avif', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/ogg': '.ogg', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'video/mp4': '.mp4', 'video/webm': '.webm', 'application/json': '.json', 'text/css': '.css', 'application/javascript': '.js', 'text/javascript': '.js', 'font/woff2': '.woff2', 'font/woff': '.woff', 'font/ttf': '.ttf', 'application/octet-stream': '.bin', 'application/wasm': '.wasm', 'text/plain': '.txt', 'text/html': '.html', 'application/xml': '.xml', 'text/xml': '.xml' };
const EXT_BY_TYPE = { png: 'png', jpeg: 'jpg', jpg: 'jpg', webp: 'webp', gif: 'gif', svg: 'svg', avif: 'avif', mp3: 'mp3', mp4: 'mp4', webm: 'webm', ogg: 'ogg', wav: 'wav', woff: 'woff', woff2: 'woff2', ttf: 'ttf', otf: 'otf' };

function pickName(url, mime, resourceType) {
  let u; try { u = new URL(url); } catch { u = null; }
  let base = '';
  if (u) {
    const segs = u.pathname.split('/').filter(Boolean);
    base = segs.length ? segs[segs.length - 1] : 'index';
    try { base = decodeURIComponent(base); } catch {}
  }
  base = base.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 90) || 'index';
  let ext = path.extname(base).toLowerCase();
  const m = /^data:([^;,]+)/.exec(url);
  if (m) { ext = EXT_BY_MIME[m[1]] || ''; base = 'data_' + (m[1].split('/').pop() || 'bin'); }
  if (!ext) {
    ext = (mime && EXT_BY_MIME[mime.split(';')[0].trim()]) || (resourceType && EXT_BY_TYPE[resourceType]) || '.bin';
    base += ext;
  }
  return `${sha1(url)}-${base}`;
}

const context = await chromium.launchPersistentContext(PROFILE, {
  executablePath: path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe'),
  headless: false,
  viewport: { width: 1440, height: 900 },
  locale: 'zh-CN',
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-blink-features=AutomationControlled', '--remote-debugging-port=9333', '--start-maximized', '--disable-features=Translate'],
});
context.setDefaultTimeout(15000);

let seq = 0;
const seenBodies = new Set();
const attached = new WeakSet();

async function saveResponse(resp) {
  let req; try { req = resp.request(); } catch { return; }
  const rt = req.resourceType();
  let url = resp.url();
  let status = 0, headers = {}, mime = '';
  try { status = resp.status(); headers = resp.headers(); mime = headers['content-type'] || ''; } catch {}
  // 只记录 http(s)，跳过内联 data: 的重复
  if (!/^https?:/i.test(url)) return;
  const entry = { t: now(), url, status, resourceType: rt, mime, method: req.method() };
  let bodyBuf = null;
  try { bodyBuf = await resp.body(); } catch (e) { entry.bodyError = String(e.message || e).slice(0, 160); }
  if (bodyBuf && bodyBuf.length) {
    const key = sha1(url + '|' + bodyBuf.length);
    let sub = 'other';
    if (rt === 'image' || /^image\//.test(mime)) sub = 'img';
    else if (rt === 'media' || /^(audio|video)\//.test(mime)) sub = 'media';
    else if (rt === 'fetch' || rt === 'xhr') sub = 'fetch';
    const name = pickName(url, mime, rt);
    const rel = path.join('assets', sub, name);
    if (!seenBodies.has(key)) {
      seenBodies.add(key);
      try { fs.writeFileSync(path.join(OUT, rel), bodyBuf); entry.saved = rel; } catch (e) { entry.saveError = String(e.message || e).slice(0, 160); }
    } else entry.dup = true;
    entry.bytes = bodyBuf.length;
  }
  writeJsonl('network.jsonl', entry);
}

context.on('response', (resp) => { saveResponse(resp).catch((e) => log('saveResponse err', e.message)); });
context.on('requestfailed', (req) => { try { writeJsonl('network.jsonl', { t: now(), url: req.url(), failed: req.failure()?.errorText || 'unknown', resourceType: req.resourceType() }); } catch {} });

function attachPage(page) {
  if (attached.has(page)) return; attached.add(page);
  log('attachPage', page.url());
  page.on('console', (msg) => { try { writeJsonl('console.jsonl', { t: now(), page: page.url(), type: msg.type(), text: msg.text().slice(0, 2000) }); } catch {} });
  page.on('pageerror', (err) => { try { writeJsonl('console.jsonl', { t: now(), page: page.url(), type: 'pageerror', text: (err.stack || err.message || String(err)).slice(0, 4000) }); } catch {} });
  page.on('websocket', (ws) => {
    const wsUrl = ws.url();
    log('websocket', wsUrl);
    try { writeJsonl('websocket.jsonl', { t: now(), event: 'open', url: wsUrl }); } catch {}
    ws.on('framesent', (f) => { try { writeJsonl('websocket.jsonl', { t: now(), ws: wsUrl, dir: 'sent', payload: typeof f.payload === 'string' ? f.payload.slice(0, 8000) : `<binary ${f.payload?.length || 0}B>` }); } catch {} });
    ws.on('framereceived', (f) => { try { writeJsonl('websocket.jsonl', { t: now(), ws: wsUrl, dir: 'recv', payload: typeof f.payload === 'string' ? f.payload.slice(0, 8000) : `<binary ${f.payload?.length || 0}B>` }); } catch {} });
    ws.on('close', () => { try { writeJsonl('websocket.jsonl', { t: now(), event: 'close', url: wsUrl }); } catch {} });
  });
  page.on('popup', () => {});
}
context.pages().forEach(attachPage);
context.on('page', attachPage);

let page = context.pages()[0] || await context.newPage();
log('launching', URL_);
try {
  await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
} catch (e) { log('goto warning', e.message); }
await page.waitForTimeout(4000);
let info = { url: page.url(), title: '' };
try { info = { url: page.url(), title: await page.title() }; } catch {}
log('READY', JSON.stringify(info));
fs.writeFileSync(path.join(OUT, 'ready.json'), JSON.stringify({ ...info, at: now(), pid: process.pid }, null, 2));

// —— 定时观察：截图 + 可见文本 ——
let lastTextHash = '';
let lastUrl = '';
const busy = { v: false };
async function tick() {
  if (busy.v) return; busy.v = true;
  try {
    // 活动页可能新开 tab / 跳转；以最近活跃的页面为准
    const pages = context.pages().filter((p) => !p.isClosed());
    let target = page;
    for (const p of pages) { try { if (p.url() && p.url() !== 'about:blank') target = p; } catch {} }
    if (target.isClosed()) return;
    let state = { t: now() };
    try { state.url = target.url(); state.title = await target.title(); } catch {}
    try {
      state.text = await target.evaluate(() => {
        const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
        const txt = document.body ? document.body.innerText : '';
        const canvases = [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight, vis: vis(c) }));
        const videos = [...document.querySelectorAll('video')].map((v) => ({ src: v.currentSrc || v.src, w: v.videoWidth, h: v.videoHeight, paused: v.paused, t: v.currentTime }));
        const imgs = [...document.querySelectorAll('img')].filter(vis).map((i) => ({ src: i.currentSrc || i.src, alt: i.alt, w: i.naturalWidth, h: i.naturalHeight })).slice(0, 80);
        const iframes = [...document.querySelectorAll('iframe')].map((f) => ({ src: f.src, w: f.clientWidth, h: f.clientHeight, vis: vis(f) }));
        return { txt: txt.slice(0, 12000), canvases, videos, imgs, iframes, scrollY: scrollY, docH: document.documentElement.scrollHeight };
      });
    } catch (e) { state.evalError = String(e.message || e).slice(0, 200); }
    const h = sha1((state.url || '') + '|' + (state.text?.txt || ''));
    state.seq = ++seq;
    fs.writeFileSync(path.join(OUT, 'latest_state.json'), JSON.stringify(state, null, 2));
    if (h !== lastTextHash) {
      lastTextHash = h; lastUrl = state.url || '';
      writeJsonl('text_timeline.jsonl', { t: state.t, seq, url: state.url, title: state.title, text: state.text?.txt || '', canvases: state.text?.canvases, videos: state.text?.videos, iframes: state.text?.iframes, docH: state.text?.docH });
    }
    // 截图（仅活动页可见时）
    const shot = path.join(FRAMES, `f_${String(seq).padStart(6, '0')}.jpg`);
    try { await target.screenshot({ path: shot, type: 'jpeg', quality: 72, timeout: 5000 }); } catch (e) { try { fs.unlinkSync(shot); } catch {} }
    if (seq % 15 === 0) log('tick', seq, state.url, 'textLen', (state.text?.txt || '').length);
  } catch (e) { log('tick err', String(e.message || e).slice(0, 200)); }
  finally { busy.v = false; }
}
const timer = setInterval(tick, 2000);
tick();

context.on('close', () => { clearInterval(timer); log('context closed'); });
process.on('SIGTERM', async () => { try { await context.close(); } catch {} process.exit(0); });
process.on('uncaughtException', (e) => log('uncaught', e.stack || String(e)));
process.on('unhandledRejection', (e) => log('unhandledRejection', String(e)));
log('recorder running pid', process.pid);
