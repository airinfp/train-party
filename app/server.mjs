// 列车贪吃派对 · 本地复刻版服务
// 仅使用 Node 内置模块：静态站点 + OpenAI 兼容 LLM 代理（避免浏览器 CORS 与 Key 直接暴露给第三方）。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

// 读取 app/.env（若存在）——非常小的 KEY=VALUE 解析器，不依赖 dotenv
function loadDotEnv() {
  const f = path.join(__dirname, '.env');
  if (!fs.existsSync(f)) return;
  for (const raw of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('='); const k = line.slice(0, i).trim(); let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(k in process.env)) process.env[k] = v;
  }
}
loadDotEnv();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
};

function sendJson(res, status, obj) {
  const data = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(data);
}
function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('请求体过大')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function endpointOf(base) {
  let b = String(base || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(b)) throw new Error('API 地址必须以 http:// 或 https:// 开头');
  if (/\/chat\/completions$/i.test(b)) return b;
  return b + '/chat/completions';
}

async function handleLLM(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) { return sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON' }); }
  const useServer = !!body.useServer;
  const baseUrl = useServer ? (process.env.LLM_BASE_URL || body.baseUrl) : (body.baseUrl || process.env.LLM_BASE_URL);
  const apiKey = useServer ? process.env.LLM_API_KEY : (body.apiKey || '');
  const model = (useServer ? (process.env.LLM_MODEL || body.model) : body.model) || 'gpt-4o-mini';
  if (!baseUrl) return sendJson(res, 400, { ok: false, error: '未填写 API 地址' });
  if (!apiKey) return sendJson(res, 400, { ok: false, error: useServer ? '服务端未设置 LLM_API_KEY' : '未填写 API Key（或勾选“使用服务端配置”并设置 .env）' });
  if (!Array.isArray(body.messages) || !body.messages.length) return sendJson(res, 400, { ok: false, error: 'messages 不能为空' });
  let endpoint;
  try { endpoint = endpointOf(baseUrl); } catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
  const payload = {
    model,
    messages: body.messages,
    temperature: typeof body.temperature === 'number' ? Math.min(2, Math.max(0, body.temperature)) : 0.8,
    max_tokens: Math.min(4096, Math.max(64, Number(body.maxTokens) || 420)),
    stream: false,
  };
  if (body.topP != null) payload.top_p = body.topP;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Math.min(90000, Number(body.timeoutMs) || 45000));
  const t0 = Date.now();
  try {
    const resp = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, 'Accept': 'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal });
    const text = await resp.text();
    let data = null; try { data = JSON.parse(text); } catch {}
    if (!resp.ok || !data) {
      return sendJson(res, 200, { ok: false, status: resp.status, error: (data?.error?.message || data?.message || text || `HTTP ${resp.status}`).slice(0, 800), endpoint, elapsedMs: Date.now() - t0 });
    }
    const choice = data.choices?.[0];
    const content = choice?.message?.content ?? choice?.text ?? '';
    return sendJson(res, 200, { ok: true, content: typeof content === 'string' ? content : JSON.stringify(content), finishReason: choice?.finish_reason || '', usage: data.usage || null, model: data.model || model, endpoint, elapsedMs: Date.now() - t0 });
  } catch (e) {
    const msg = e.name === 'AbortError' ? '请求超时（可检查 API 地址/网络，或在设置中调高模型响应速度）' : (e.cause?.code ? `${e.message}（${e.cause.code}）` : e.message);
    return sendJson(res, 200, { ok: false, error: msg, endpoint, elapsedMs: Date.now() - t0 });
  } finally { clearTimeout(timer); }
}

const server = http.createServer(async (req, res) => {
  let u;
  try { u = new URL(req.url, `http://${req.headers.host || 'localhost'}`); } catch { res.writeHead(400); return res.end('bad request'); }
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }); return res.end(); }
  if (u.pathname === '/api/health') return sendJson(res, 200, { ok: true, app: 'train-party-recreation', time: new Date().toISOString(), node: process.version });
  if (u.pathname === '/api/config' && req.method === 'GET') {
    return sendJson(res, 200, { baseUrl: process.env.LLM_BASE_URL || 'https://api.openai.com/v1', model: process.env.LLM_MODEL || 'gpt-4o-mini', hasServerKey: !!process.env.LLM_API_KEY, serverKeyRequired: false });
  }
  if (u.pathname === '/api/llm' && req.method === 'POST') return handleLLM(req, res);
  if (u.pathname === '/api/llm' && req.method === 'GET') return sendJson(res, 405, { ok: false, error: '请使用 POST' });

  // 静态文件
  let pathname; try { pathname = decodeURIComponent(u.pathname); } catch { res.writeHead(400); return res.end('bad url'); }
  if (pathname === '/') pathname = '/index.html';
  const target = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!target.startsWith(PUBLIC_DIR + path.sep) && target !== PUBLIC_DIR) { res.writeHead(403); return res.end('forbidden'); }
  fs.stat(target, (err, st) => {
    if (err || !st.isFile()) {
      // SPA fallback 到 index.html（仅无扩展名的路径）
      if (!path.extname(pathname)) {
        const index = path.join(PUBLIC_DIR, 'index.html');
        return fs.readFile(index, (e2, d2) => { if (e2) { res.writeHead(404); return res.end('not found'); } res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }); res.end(d2); });
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found');
    }
    const ext = path.extname(target).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size };
    // 代码与样式不缓存，确保规则调整后刷新页面即可生效；图片等素材缓存 1 小时
    headers['Cache-Control'] = ['.html', '.js', '.mjs', '.css'].includes(ext) ? 'no-cache, must-revalidate' : 'public, max-age=3600';
    res.writeHead(200, headers); fs.createReadStream(target).pipe(res);
  });
});
server.requestTimeout = 100000;
server.listen(PORT, HOST, () => {
  console.log(`\n  列车贪吃派对 · 本地复刻版已启动`);
  console.log(`  → http://${HOST}:${PORT}`);
  console.log(`  → 服务端 LLM 密钥：${process.env.LLM_API_KEY ? '已配置' : '未配置（可在页面“AI 与 API 设置”里填写）'}\n`);
});
