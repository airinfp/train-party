// 列车贪吃派对 · 本地复刻版前端控制
import { CARD_DEFS, CARD_ORDER, HEROES, PARTNER_LIST, RULES, cardName, heroName } from './data.js';
import { Game, wait } from './engine.js';
import { localRespond } from './bot.js';
import { AIService, loadSettings, saveSettings, DEFAULT_SETTINGS, FALLBACK_REPLIES, extractJson } from './ai.js';
import { OFFICIAL_COLLECTION } from './official.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const LS_AI = 'trainPartyRecreation.aiSettings.v1';
const LS_SELECT = 'trainPartyRecreation.selection.v1';
const LS_BOX = 'trainPartyRecreation.box.v1';
const BOX_PICK_POOL = ['eat', 'multi_eat', 'hearty_eat', 'selective_eat', 'guard', 'cake', 'cute_escape'];
const DEFAULT_SELECTION = ['firefly', 'danheng', 'kafka', 'march7th', 'silverwolf'];
const DEFAULT_BOX = ['multi_eat', 'guard', 'cake'];
const FULL_HEROES = new Set(['aventurine', 'blade', 'danheng', 'firefly', 'guiji', 'huohua', 'kafka', 'march7th', 'silverwolf', 'sparkle', 'sunday', 'trailblazer_female', 'trailblazer_male', 'yaoguang']);
const heroFullImg = (heroId) => FULL_HEROES.has(heroId) ? `/assets/heroes/full/${heroId}.png` : `/assets/heroes/${heroId}.png`;
const FX_COLORS = { red: '#ff6b8e', blue: '#70ddff', yellow: '#ffd36b' };
const ALLY_FORM_LINES = {
  firefly: '那……这局我们一起走吧。我会尽量不让你失望的。', aventurine: '可以，朋友。这注我押在你身上。', danheng: '好。我会看着你的背后。',
  silverwolf: '行，组队申请通过。别拖我后腿。', blade: '……随便。别碍事。', kafka: '好啊，亲爱的。就让我们看看这份默契能维持多久。',
  march7th: '好耶！开拓者小分队，成立！', yaoguang: '可。既是同盟，本将自会照应。', sunday: '愿这份约定带给我们双方片刻的安宁。',
  huohua: '好耶！火花花战队正式成立，家人们快刷个666！', guiji: '呵，那就陪小家伙演完这一幕。', sparkle: '好呀，演搭子这回事，我最拿手了。', evernight: '……那就靠得再近一点吧。',
};

const app = {
  view: 'home', game: null, ai: null, token: 0, seed: 0,
  selectedHeroes: [...DEFAULT_SELECTION], boxKinds: [...DEFAULT_BOX],
  ui: {
    modal: null, targetMode: null, discardSelected: [], discardAskId: null,
    settingsTest: null, settingsTesting: false, pickBoxSelected: [...DEFAULT_BOX], rulesTab: 'rules', collectionHero: 'trailblazer', collectionCard: 'multi_eat', identifyChoice: null, identifyAskId: null, identifyChat: null,
  },
  allianceBusy: null, openingBusy: false, dealing: null, dealPaceMs: 125, typing: new Set(), thinkingText: '', humanWin: false,
  chatDraft: '', toastTimer: null, cooldownTimer: null, resultShown: false,
  // 出牌动效队列（不阻塞游戏规则）
  fxGame: null, fxSeen: 0, fxQueue: [], fxPlaying: false, fxToken: 0, fxLastOrigin: null, fxEnabled: true,
  // AI 出牌节奏：默认约 4.4 秒一次；可用 ?pace=400 覆盖（便于自动化测试）
  aiPlayPaceMs: 4400, aiPaceJitter: true, gameScale: 1, mobileUi: false,
};

// ============================================================ 初始化 / 持久化
function loadLocalSelection() {
  try {
    const a = JSON.parse(localStorage.getItem(LS_SELECT) || 'null');
    if (Array.isArray(a)) { const clean = [...new Set(a.filter((h) => PARTNER_LIST.includes(h)))].slice(0, 5); if (clean.length) app.selectedHeroes = clean; }
    const b = JSON.parse(localStorage.getItem(LS_BOX) || 'null');
    if (Array.isArray(b) && b.length === 3 && b.every((k) => BOX_PICK_POOL.includes(k))) app.boxKinds = [...b];
    app.ui.pickBoxSelected = [...app.boxKinds];
  } catch {}
}
function persistSelection() {
  try { localStorage.setItem(LS_SELECT, JSON.stringify(app.selectedHeroes)); localStorage.setItem(LS_BOX, JSON.stringify(app.boxKinds)); } catch {}
}

// ============================================================ 通用 UI
function toast(text, ms = 2600) {
  const el = $('#toast'); if (!el) return;
  el.textContent = text; el.classList.remove('hidden');
  clearTimeout(app.toastTimer); app.toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}
function showView(view) {
  app.view = view;
  for (const v of ['home', 'pick', 'game']) $('#screen-' + v).classList.toggle('hidden', v !== view);
  if (view !== 'game') { const db = $('#decision-bar'); if (db) { db.classList.add('hidden'); db.innerHTML = ''; } }
  if (view !== 'game') hideSeatSkillTip();
  if (view !== 'game') { document.body.classList.remove('mobile-chat-open'); const mb = $('#btn-mobile-chat'); if (mb) mb.textContent = '聊天'; }
  layoutStage(view);
  renderAll();
}
function layoutStage(view = app.view) {
  if (view !== 'game') { layoutStartChrome(); return; }
  layoutGameStage();
}
function layoutStartChrome() {
  // 官方前端响应式根字号：1440×900 → 79.558px；1920×1080 → 100px；1366×768 → 71.111px。
  const { w, h } = viewportSize();
  const u = Math.min(w / 18.1, h / 10.8);
  app.startRemPx = u;
  document.documentElement.style.fontSize = `${u}px`;
}
function layoutGameStage() {
  const stage = $('#game-stage'); if (!stage) return;
  const { w, h } = viewportSize();
  if (app.mobileUi) { stage.style.transform = 'none'; app.gameScale = 1; return; }
  const scale = Math.min(w / 1440, h / 900);
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  app.gameScale = scale;
}
function layoutAllStages() {
  const { w, h } = viewportSize();
  const mobile = isTouchDevice() && w > h && h <= 560;
  app.mobileUi = mobile;
  document.body.classList.toggle('mobile-ui', mobile);
  if (!mobile) { document.body.classList.remove('mobile-chat-open'); const mb = $('#btn-mobile-chat'); if (mb) mb.textContent = '聊天'; }
  layoutStartChrome();
  layoutGameStage();
}
function viewportSize() {
  const v = window.visualViewport;
  return { w: Math.max(1, v?.width || window.innerWidth), h: Math.max(1, v?.height || window.innerHeight) };
}
function isTouchDevice() {
  const mm = window.matchMedia;
  if (!mm) return (navigator.maxTouchPoints || 0) > 0;
  if (mm('(pointer: coarse)').matches) return true;
  // 带触摸屏的笔记本/一体机通常主指针仍是鼠标（any-pointer: fine），不能当作纯触屏设备。
  return !mm('(any-pointer: fine)').matches && (navigator.maxTouchPoints || 0) > 0;
}
function updateBadges() {
  const llm = app.ai?.hasLLM();
  for (const id of ['#home-ai-badge', '#game-ai-badge']) {
    const el = $(id); if (!el) continue;
    el.textContent = llm ? 'LLM' : '本地'; el.classList.toggle('llm', !!llm);
  }
}
function updateThinking() {
  const el = $('#ai-thinking'), txt = $('#ai-thinking-text'); if (!el || !txt) return;
  let s = '';
  if (app.thinkingText) s = app.thinkingText;
  else if (app.allianceBusy) { const t = app.game?.byId[app.allianceBusy]; s = `等待${t?.name || '对方'}回应搭伙邀请…`; }
  else if (app.ai?.pending > 0) s = app.typing.size ? 'AI 正在组织语言…' : 'AI 请求处理中…';
  if (s) { el.classList.remove('hidden'); txt.textContent = s; } else el.classList.add('hidden');
}
function updateTyping() {
  const el = $('#typing-line'); if (!el) return;
  const names = [...app.typing].map((id) => app.game?.byId[id]?.name || '角色');
  let s = '提示：输入 @角色名 点名发言；搭子随时可能背刺。';
  if (app.dealing?.active) s = '正在发牌：每人 4 张，稍等片刻…';
  else if (app.openingBusy) s = '伙伴们正在入场，稍等片刻…';
  else if (names.length) s = `${names.join('、')}正在输入…`;
  else if (app.allianceBusy) s = `等待${app.game?.byId[app.allianceBusy]?.name || '对方'}回应搭伙邀请…`;
  el.textContent = s;
}
function renderAll() {
  updateBadges();
  if (app.view === 'pick') renderPick();
  if (app.view === 'game') renderGame();
  renderModal(); updateThinking();
}

// ============================================================ 选人界面
function renderRoster() {
  const row1 = $('#roster-row-1'), row2 = $('#roster-row-2');
  if (!row1 || !row2) return;
  const card = (id) => {
    const sel = app.selectedHeroes.includes(id);
    return `<button class="role-card roster-card ${sel ? 'selected' : ''}" style="background-image:url('/assets/ui/official/roles-bg/${id}.jpg')" data-action="roster-toggle" data-hero="${id}" aria-label="${esc(HEROES[id].name)}" aria-pressed="${sel}">
      <img class="role-card__portrait" src="/assets/heroes/${id}.png" alt="" draggable="false"><span class="role-card__name">${esc(HEROES[id].name)}</span>
    </button>`;
  };
  // 官方 page-pick：候选名单 11 人拆成 7 + 4 两行（E.value.slice(0, 7) / slice(7)）。
  row1.innerHTML = PARTNER_LIST.slice(0, 7).map(card).join('');
  row2.innerHTML = PARTNER_LIST.slice(7).map(card).join('');
  const slots = [];
  for (let i = 0; i < 5; i++) {
    const id = app.selectedHeroes[i];
    if (id) slots.push(`<div class="team__slot"><div class="team-card invited-slot filled" data-action="remove-invited" data-hero="${id}" title="点击移除${esc(HEROES[id].name)}"><img class="team-card__art" src="${heroFullImg(id)}" alt="${esc(HEROES[id].name)}"></div></div>`);
    else slots.push(`<div class="team__slot"><div class="team-card invited-slot"><div class="team-card__pending">待邀请</div></div></div>`);
  }
  $('#invited-row').innerHTML = slots.join('');
  const cnt = app.selectedHeroes.length;
  const countEl = $('#invited-count'); if (countEl) countEl.textContent = String(cnt);
  const boxPreview = app.boxKinds.map((k) => cardName(k)).join(' · ');
  const preview = $('#pick-box-preview'); if (preview) preview.textContent = `（${boxPreview}）`;
  const deckBtn = $('.footer-actions__btn--deck'); if (deckBtn) deckBtn.setAttribute('aria-label', `调整妙妙盒（${boxPreview}）`);
  const ready = cnt === 5;
  const startBtn = $('#btn-start-game');
  if (startBtn) {
    startBtn.disabled = !ready;
    startBtn.classList.toggle('is-disabled', !ready);
    startBtn.setAttribute('aria-disabled', String(!ready));
    const imgs = startBtn.querySelectorAll('.fa-img');
    if (imgs[0]) imgs[0].src = ready ? '/assets/ui/official/pick_start.png' : '/assets/ui/official/pick_start_disabled.png';
    if (imgs[1]) imgs[1].src = ready ? '/assets/ui/official/pick_start_hover.png' : '/assets/ui/official/pick_start_disabled_hover.png';
  }
}
function renderPick() {
  renderRoster();
  updateBadges();
}

// ============================================================ 对局渲染
function latestBubble(g, p) {
  const last = g.messages[g.messages.length - 1];
  if (!last || last.speakerId !== p.id) return '';
  if ((last.kind === 'talk' || last.kind === 'chat') && Date.now() - last.ts < 7500) return last.text;
  return '';
}
function seatInner(g, p) {
  const isMe = p.id === 'C';
  const img = isMe ? '/assets/heroes/trailblazer_female.png' : `/assets/heroes/${p.heroId}.png`;
  const partner = g.partnerOf(g.human);
  const ribbon = p.allianceId ? (partner && partner.id === p.id ? '<div class="seat-ribbon mine">我的搭子</div>' : '<div class="seat-ribbon other">已搭伙</div>') : '';
  const allied = partner && partner.id === p.id;
  const hp = Array.from({ length: p.maxHp }, (_, i) => `<span class="cake-dot ${i < p.hp ? '' : 'lost'}"></span>`).join('');
  const bubble = latestBubble(g, p);
  const protectedMask = g.isDisguisedImmune(p) ? '<div class="seat-protected">??? 神秘保护</div>' : '';
  const handCount = app.dealing?.active ? (app.dealing.counts[p.id] || 0) : p.hand.length;
  let allyBtn = '';
  if (!isMe && p.alive && !g.over) {
    allyBtn = `<button class="seat-ally-btn" data-action="invite-ally" data-target="${p.id}" title="${allied ? '查看搭伙' : '邀请对方搭伙（会先解除双方现有搭伙）'}">${allied ? '已搭伙' : '邀请搭伙'}</button>`;
  }
  return `<div class="seat-inner">
    ${bubble && Date.now() - (g.messages[g.messages.length - 1]?.ts || 0) < 7500 ? `<div class="seat-bubble">${esc(bubble)}</div>` : ''}
    <div class="seat-name">${esc(p.name)}</div>
    <div class="seat-hand ${app.dealing?.active ? 'is-dealing' : ''}" title="手牌数"><span class="mini-card"></span><b>${handCount}</b></div>
    ${ribbon}${allyBtn}
    <div class="seat-portrait"><img src="${img}" class="${g.isDisguisedImmune(p) ? 'seat-hidden' : ''}" alt="${esc(p.name)}"></div>
    ${protectedMask}
    <div class="seat-hp" title="小点心 ${p.hp}/${p.maxHp}">${hp}</div>
  </div>`;
}
function renderHand(g, ask) {
  const wrap = $('#hand-cards'); const p = g.human; if (!wrap) return;
  const dealing = !!app.dealing?.active;
  const shownHand = dealing ? p.hand.slice(0, app.dealing.counts.C || 0) : p.hand;
  const cooldown = g.playCooldownRemaining ? g.playCooldownRemaining() : 0;
  const playable = new Set(ask?.type === 'play' && cooldown <= 0 ? (ask.options || []).filter((o) => o.type === 'play').map((o) => o.cardId) : []);
  const tm = app.ui.targetMode;
  if (!shownHand.length) { wrap.innerHTML = dealing ? '<div class="hand-empty dealing">正在发牌，手牌即将送达…</div>' : '<div class="hand-empty">手牌已经出完了——等待下一回合摸牌</div>'; }
  else {
    const n = shownHand.length;
    const overlap = app.mobileUi ? (n >= 10 ? -26 : n >= 9 ? -22 : n >= 8 ? -18 : n >= 7 ? -17 : n >= 6 ? -15 : n >= 5 ? -14 : -12) : (n >= 8 ? -36 : (n >= 7 ? -31 : (n >= 6 ? -27 : -21)));
    wrap.innerHTML = shownHand.map((c, i) => {
      const can = playable.has(c.uid); const sel = tm && tm.cardId === c.uid;
      const newDeal = dealing && app.dealing.humanNew && i === n - 1;
      return `<div class="hand-card ${newDeal ? 'deal-in' : ''} ${can ? 'playable' : ''} ${sel ? 'selected' : ''} ${can || dealing ? '' : 'dimmed'}" data-hand-uid="${c.uid}" style="margin-left:${i === 0 ? 0 : overlap}px" title="${esc(cardName(c.kind))}：${esc(CARD_DEFS[c.kind].desc)}">
        <div class="hand-card__body"><img src="/assets/cards/${c.kind}.png" alt="${esc(cardName(c.kind))}"><span class="card-zoom-name">${esc(cardName(c.kind))}</span></div></div>`;
    }).join('');
    if (dealing) app.dealing.humanNew = false;
  }
  const hint = $('#hand-hint'); if (!hint) return;
  if (dealing) hint.innerHTML = `<span class="dealing-hint">洗牌完成 · 正在按顺序发牌…</span>`;
  else if (tm) hint.innerHTML = `<span>正在选择【${esc(cardName(tm.kind))}】的目标… 点击高亮角色，或再次点击该牌取消</span>`;
  else if (cooldown > 0 && (ask?.type === 'play' || g.current?.isHuman)) hint.innerHTML = `${ask?.type === 'play' ? '<button class="end-turn-btn" data-action="end-turn">结束出牌</button> ' : ''}<span class="cooldown-hint">出牌间隔中 · ${Math.ceil(cooldown / 1000)} 秒后可出下一张</span>`;
  else if (ask?.type === 'play') hint.innerHTML = `<button class="end-turn-btn" data-action="end-turn">结束出牌</button> <span>点击金色描边的手牌使用 · 通常每回合只能出 1 张【吃】类牌</span>`;
  else if (ask) hint.innerHTML = app.fxEnabled && (app.fxPlaying || app.fxQueue.length) ? `<span>出牌演出中…</span>` : `<span>请先在弹窗中完成响应或选择</span>`;
  else if (g.over) hint.innerHTML = `<span>对局已结束</span>`;
  else hint.innerHTML = `<span>${esc(g.current?.isHuman ? '轮到你行动' : `等待${g.current?.name || '其他角色'}行动…`)}</span>`;
}
function logToHtml(l, g) {
  const text = (l.text || '').replace(/\n/g, ' ');
  if (l.message || l.kind === 'talk') {
    const name = g.byId[l.speakerId]?.name || (l.speakerId === 'system' ? '' : '系统');
    let body = text;
    if (name && body.startsWith(name + '：')) body = body.slice(name.length + 1);
    else if (name && body.startsWith(name + ':')) body = body.slice(name.length + 1);
    return `<div class="review-item talk ${l.speakerId === 'C' ? 'mine' : ''}">${name ? `<b>${esc(name)}：</b>` : ''}${esc(body)}</div>`;
  }
  return `<div class="review-item ${esc(l.kind || 'system')}">${esc(text)}</div>`;
}
function renderReview(g) {
  const list = $('#review-list'); if (!list) return;
  const stick = list.scrollTop + list.clientHeight >= list.scrollHeight - 36 || list.scrollHeight === 0;
  const logs = g.logs.slice(-90);
  list.innerHTML = `<div class="review-divider">—— 本局记录 ——</div>` + logs.map((l) => logToHtml(l, g)).join('');
  if (stick) list.scrollTop = list.scrollHeight;
}
function updateQuickChips(g) {
  const row = $('#quick-row'); if (!row) return;
  const cur = g && g.current && !g.current.isHuman && g.current.alive ? g.current : g.alivePlayers.find((p) => !p.isHuman);
  const guys = g ? g.alivePlayers.filter((p) => !p.isHuman && !g.partnerOf(g.human)) : [];
  const first = guys[0] || cur;
  for (const btn of row.querySelectorAll('.quick-chip')) {
    let q = btn.dataset.tpl;
    if (!q) { q = btn.dataset.quick || ''; btn.dataset.tpl = q; }
    btn.dataset.quick = q.replace(/\{cur\}/g, cur?.name || '各位').replace(/\{first\}/g, first?.name || '各位');
  }
}
function scheduleCooldownTick(g) {
  clearTimeout(app.cooldownTimer); app.cooldownTimer = null;
  const remaining = g?.playCooldownRemaining ? g.playCooldownRemaining() : 0;
  if (remaining <= 0) return;
  app.cooldownTimer = setTimeout(() => {
    app.cooldownTimer = null;
    if (app.game === g && app.view === 'game') renderGame();
  }, Math.min(250, remaining + 20));
}
function renderGame() {
  const g = app.game; if (!g || app.view !== 'game') { renderModal(); return; }
  const dealing = !!app.dealing?.active;
  $('#game-seed').textContent = g.seed.toString(16).toUpperCase().padStart(8, '0');
  $('#deck-count').textContent = dealing ? app.dealing.deckLeft : g.deck.length;
  const ask = g.pendingAsk && g.pendingAsk.playerId === 'C' ? g.pendingAsk : null;
  // 目标选择状态校验
  if (app.ui.targetMode) {
    const tm = app.ui.targetMode;
    if (!ask || ask.requestId !== tm.requestId || !ask.options.some((o) => o.cardId === tm.cardId)) app.ui.targetMode = null;
    else tm.options = ask.options.filter((o) => o.cardId === tm.cardId);
  }
  const tm = app.ui.targetMode;
  const multiState = ask?.type === 'multi_extra' && app.ui.decision?.askId === ask.requestId && app.ui.decision?.open ? app.ui.decision : null;
  const multiTargetIds = new Set(multiState ? (ask.options || []).filter((o) => o.type === 'multi' && o.cardId === multiState.cardUid).map((o) => o.targetId) : []);

  // 回合提示
  const tb = $('#turn-badge');
  const cooldown = g.playCooldownRemaining ? g.playCooldownRemaining() : 0;
  if (dealing) { tb.textContent = `正在发牌 · ${app.dealing.dealt}/24`; tb.className = 'turn-badge dealing'; }
  else if (g.over) { tb.textContent = '对局结束'; tb.className = 'turn-badge'; }
  else if (g.current) { tb.textContent = g.current.isHuman ? (cooldown > 0 ? `出牌间隔中 · ${Math.ceil(cooldown / 1000)} 秒` : '轮到你的回合了') : `轮到${g.current.name}的回合了`; tb.className = 'turn-badge' + (g.current.isHuman ? ' mine' : ''); }
  else { tb.textContent = '准备开局…'; tb.className = 'turn-badge'; }
  const rb = $('#rule-badge');
  if (g.rule) { rb.classList.remove('hidden'); rb.textContent = `星期日规则：${g.rule.type === 'eat' ? '用【吃】类牌需额外弃1张' : '用事件卡需额外弃1张'}`; } else rb.classList.add('hidden');

  // 六个座位
  for (const p of g.players) {
    const el = document.querySelector(`.seat[data-seat="${p.id}"]`); if (!el) continue;
    const partner = g.partnerOf(g.human);
    el.className = 'seat seat-' + p.id + (p.id === 'C' ? ' seat-human' : '') + (g.currentId === p.id && !g.over ? ' is-current' : '') + (!p.alive ? ' eliminated' : '') + (partner && partner.id === p.id ? ' ally-mine' : '') + ((tm && tm.options.some((o) => o.targetId === p.id)) || multiTargetIds.has(p.id) ? ' targetable' : '') + (multiTargetIds.has(p.id) && multiState?.targetId === p.id ? ' selected-target' : '');
    el.dataset.seatClick = p.id;
    el.innerHTML = seatInner(g, p);
  }

  // 桌面中央
  const wrap = $('#played-card-wrap');
  const lastPlayed = [...g.logs].reverse().find((l) => l.kind === 'card' && l.playKind);
  // 只在桌面上“最近打出的那张牌”真正变化时才重建节点；否则每次 log / 摸牌 / 对话引发的重绘都会重新插入 img，
  // 导致 cardDrop 动画反复从头播放，看起来像牌一直弹。飞行/命中动画由 #fx-layer 单独播放一次。
  const playedKey = lastPlayed ? `${lastPlayed.id}:${lastPlayed.playKind}:${lastPlayed.playerId}` : '';
  if (app.playedCardKey !== playedKey) {
    app.playedCardKey = playedKey;
    if (lastPlayed) {
      wrap.innerHTML = `<img src="/assets/cards/${lastPlayed.playKind}.png" alt=""><span class="played-by">${esc(g.byId[lastPlayed.playerId]?.name || '')}</span>`;
      $('#table-logo').classList.add('hidden');
    } else { wrap.innerHTML = ''; $('#table-logo').classList.remove('hidden'); }
  }
  const banner = $('#table-banner');
  let bannerText = '', choice = false;
  if (dealing) bannerText = `正在发牌：依次为 6 位角色各发 4 张起手牌（${app.dealing.dealt}/24）`;
  else if (tm) { bannerText = `请点击目标角色 —— 【${cardName(tm.kind)}】`; choice = true; }
  else if (ask?.type === 'play') { bannerText = '轮到你了：选择一张手牌使用，或结束出牌阶段'; choice = true; }
  else if (ask) { bannerText = ask.prompt; choice = true; }
  else if (g.over) bannerText = '对局结束';
  else if (g.current && !g.current.isHuman) bannerText = `${g.current.name}正在行动…`;
  else if (g.current?.isHuman) bannerText = '轮到你了';
  banner.className = 'table-banner' + (choice ? ' choice' : '');
  banner.innerHTML = bannerText ? `<span>${esc(bannerText)}</span>${tm ? '<button class="banner-cancel" data-action="cancel-target">取消</button>' : ''}` : '';
  const lastLine = [...g.logs].reverse().find((l) => !l.message && l.kind !== 'talk' && l.kind !== 'turn');
  $('#table-log-line').textContent = lastLine ? lastLine.text : '';
  const ms = $('#mobile-status');
  if (ms) {
    const mt = ms.querySelector('.ms-turn'), ma = ms.querySelector('.ms-action');
    if (dealing) { mt.textContent = '发牌中'; ma.textContent = bannerText; }
    else {
      mt.textContent = g.over ? '对局结束' : (g.current?.isHuman ? '你的回合' : (g.current ? `${g.current.name}的回合` : '准备'));
      let action = bannerText || tb.textContent;
      if (g.rule && !ask) action += ` · ${rb.textContent}`;
      ma.textContent = action;
    }
  }

  renderHand(g, ask);
  // 妙妙盒 / 搭伙技按钮
  const boxCount = g.human.cardBox?.cards.length || 0; $('#box-count').textContent = boxCount;
  $('#btn-box').title = `妙妙盒（${boxCount}/3）：带资进组的额外牌槽，出牌阶段可用；细节点击查看`;
  const ally = g.partnerOf(g.human);
  $('#btn-ally-skill').title = ally ? `搭伙技 • ${g.allySkillName(g.human.allySkillId)}（点击查看）` : '尚未搭伙：点击查看说明并邀请搭子';
  const pbar = $('#partner-bar');
  if (ally) pbar.innerHTML = `<button data-action="open-ally" title="查看/修改搭伙">搭伙 · ${esc(ally.name)}</button><button data-action="open-ally">修改搭伙</button>`;
  else pbar.innerHTML = `<button class="partner-empty" data-action="open-ally">暂无搭伙 · 点击邀请</button>`;

  renderReview(g); updateQuickChips(g);
  scheduleCooldownTick(g);
  renderModal(); updateTyping(); updateThinking();
}

// ============================================================ 鼠标悬停座位：显示该角色原版技能
function hideSeatSkillTip() { const el = $('#seat-skill-tip'); if (el) el.classList.add('hidden'); }
function showSeatSkillTip(seatEl) {
  const tip = $('#seat-skill-tip'), g = app.game;
  // 正在选牌目标（含手机触屏点目标）时绝不弹技能介绍，避免挡住目标选择。
  if (!tip || !g || app.view !== 'game' || !seatEl || isChoosingTarget() || g.over) { hideSeatSkillTip(); return; }
  const p = g.byId[seatEl.dataset.seatClick]; if (!p) return;
  const official = OFFICIAL_COLLECTION.heroes.find((h) => h.id === p.heroId);
  const hero = HEROES[p.heroId];
  const skills = official ? official.skills : (hero?.skills || []).map(([name, desc]) => ({ name, desc }));
  if (!skills.length) { hideSeatSkillTip(); return; }
  const allyLine = (!official && hero?.allySkillId) ? `<p><b>【搭伙技•${esc(hero.allySkillName)}】</b>${esc(hero.allySkillDesc)}</p>` : '';
  tip.innerHTML = `<div class="sst-title"><i></i><b>${esc(p.name)}</b><small>技能</small></div><div class="sst-body">${skills.map((s) => `<p><b>【${esc(s.name)}】</b>${esc(s.desc)}</p>`).join('')}${allyLine}</div>`;
  tip.classList.remove('hidden');
  const sr = seatEl.getBoundingClientRect(); const tw = tip.offsetWidth || 320, th = tip.offsetHeight || 160;
  let left = sr.right + 12; if (left + tw > window.innerWidth - 10) left = sr.left - tw - 12;
  left = Math.max(10, Math.min(window.innerWidth - tw - 10, left));
  let top = sr.top + sr.height / 2 - th / 2; top = Math.max(12, Math.min(window.innerHeight - th - 12, top));
  tip.style.left = `${left}px`; tip.style.top = `${top}px`;
}

// ============================================================ 出牌动效（官方卡面 + FLIP 飞行 / 命中 / 回复）
const fxSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function clearFxLayer() { try { const el = $('#fx-layer'); if (el) el.innerHTML = ''; } catch {} }
function resetFxState() {
  app.fxToken++; app.fxGame = null; app.fxSeen = 0; app.fxQueue = []; app.fxPlaying = false; app.fxLastOrigin = null;
  app.playedCardKey = undefined;
  clearFxLayer();
}
function collectFx(g) {
  if (!g) return;
  if (app.fxGame !== g) { app.fxGame = g; app.fxSeen = 0; app.fxQueue = []; }
  const fx = g.fx || [];
  for (let i = app.fxSeen; i < fx.length; i++) app.fxQueue.push(fx[i]);
  app.fxSeen = fx.length;
  if (app.fxQueue.length > 48) app.fxQueue.splice(0, app.fxQueue.length - 48);
  if (app.fxQueue.length) drainFx();
}
function spawnBurst(layer, x, y, color = '#fff7c2', count = 8, glyph = '✦', spread = 92) {
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span'); el.className = 'fx-spark'; el.textContent = glyph;
    el.style.color = color; el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.fontSize = (13 + Math.random() * 11) + 'px';
    layer.appendChild(el);
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const dist = spread * (0.55 + Math.random() * 0.65);
    const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist * 0.82;
    const life = 420 + Math.random() * 220;
    el.animate([
      { transform: 'translate(-50%,-50%) translate(0,0) scale(.35) rotate(0deg)', opacity: 1 },
      { transform: `translate(-50%,-50%) translate(${dx * 0.7}px, ${dy * 0.7 - 4}px) scale(1.22) rotate(90deg)`, opacity: 0.95, offset: 0.55 },
      { transform: `translate(-50%,-50%) translate(${dx}px, ${dy + 12}px) scale(.55) rotate(170deg)`, opacity: 0 },
    ], { duration: life, easing: 'cubic-bezier(.18,.7,.3,1)', fill: 'forwards' });
    setTimeout(() => el.remove(), life + 70);
  }
}
function spawnRing(layer, x, y, size = 64, color = '#fff', life = 520) {
  const el = document.createElement('div'); el.className = 'fx-ring';
  el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = size + 'px'; el.style.height = size + 'px';
  el.style.borderColor = color; layer.appendChild(el);
  el.animate([
    { transform: 'translate(-50%,-50%) scale(.38)', opacity: 0.92 },
    { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 0.55, offset: 0.6 },
    { transform: 'translate(-50%,-50%) scale(1.75)', opacity: 0 },
  ], { duration: life, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => el.remove(), life + 70);
}
function floatText(layer, x, y, html, cls, duration = 820, rise = 48) {
  const el = document.createElement('div'); el.className = cls; el.innerHTML = html;
  el.style.left = x + 'px'; el.style.top = y + 'px'; layer.appendChild(el);
  el.animate([
    { transform: 'translate(-50%,-50%) translateY(7px) scale(.76)', opacity: 0 },
    { transform: 'translate(-50%,-50%) translateY(-16px) scale(1.08)', opacity: 1, offset: 0.27 },
    { transform: `translate(-50%,-50%) translateY(-${rise}px) scale(1)`, opacity: 1, offset: 0.72 },
    { transform: `translate(-50%,-50%) translateY(-${rise + 16}px) scale(.96)`, opacity: 0 },
  ], { duration, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
  setTimeout(() => el.remove(), duration + 80);
}
function seatCenter(targetId) {
  const el = document.querySelector(`.seat[data-seat="${targetId}"] .seat-portrait`) || document.querySelector(`.seat[data-seat="${targetId}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
}
async function animPlayFx(cue, layer, token) {
  const g = app.game; if (!g || !app.fxEnabled) return;
  const p = g.byId[cue.playerId]; const def = CARD_DEFS[cue.cardKind]; if (!p || !def) return;
  const oval = document.querySelector('.table-oval') || document.querySelector('.table-center'); if (!oval) return;
  const cr = oval.getBoundingClientRect();
  const destX = cr.left + cr.width / 2, destY = cr.top + cr.height / 2 - 4;
  let sx, sy, srcScale = 0.52, srcRot = -7;
  const origin = app.fxLastOrigin; const now = Date.now();
  if (p.isHuman && origin && now - origin.ts < 1800 && (!!origin.fromBox === !!cue.fromBox)) {
    sx = origin.x; sy = origin.y; srcScale = origin.fromBox ? 0.72 : 0.92; srcRot = 0; app.fxLastOrigin = null;
  } else {
    const srcEl = cue.fromBox ? document.querySelector('#btn-box') : (p.isHuman ? document.querySelector('#hand-zone') : document.querySelector(`.seat[data-seat="${cue.playerId}"] .seat-portrait`));
    const sr = (srcEl || document.querySelector(`.seat[data-seat="${cue.playerId}"]`) || oval).getBoundingClientRect();
    sx = sr.left + sr.width / 2; sy = sr.top + sr.height / 2; srcScale = p.isHuman ? 0.8 : 0.5;
  }
  const key = FX_COLORS[def.color] ? def.color : 'yellow'; const color = FX_COLORS[key];
  const w = 92, h = 124;
  const img = document.createElement('img'); img.className = `fx-fly-card color-${key}`; img.src = `/assets/cards/${cue.cardKind}.png`; img.alt = '';
  img.dataset.playerId = cue.playerId || ''; img.dataset.cardKind = cue.cardKind || '';
  const aura = document.createElement('div'); aura.className = `fx-aura color-${key}`;
  layer.append(aura, img);
  const midX = sx + (destX - sx) * 0.52, midY = sy + (destY - sy) * 0.52 - 56;
  const startT = `translate(${sx - w / 2}px, ${sy - h / 2}px) scale(${srcScale}) rotate(${srcRot}deg)`;
  const midT = `translate(${midX - w / 2}px, ${midY - h / 2}px) scale(${Math.max(0.8, srcScale) * 1.3}) rotate(${srcRot * 0.3 - 5}deg)`;
  const landT = `translate(${destX - w / 2}px, ${destY - h / 2}px) scale(1.3) rotate(0deg)`;
  const restT = `translate(${destX - w / 2}px, ${destY - h / 2 - 2}px) scale(1.13) rotate(0deg)`;
  img.animate([
    { transform: startT, opacity: 0.18, filter: 'brightness(1.35) saturate(1.15)' },
    { transform: midT, opacity: 1, filter: 'brightness(1.2)', offset: 0.5 },
    { transform: landT, opacity: 1, filter: 'brightness(1.12)', offset: 0.9 },
    { transform: restT, opacity: 1, filter: 'brightness(1)' },
  ], { duration: 430, easing: 'cubic-bezier(.18,.8,.2,1)', fill: 'forwards' });
  const auraT = (x, y, s) => `translate(${x - w / 2 - 30}px, ${y - h / 2 - 30}px) scale(${s})`;
  aura.animate([
    { transform: auraT(sx, sy, 0.66), opacity: 0.35 },
    { transform: auraT(midX, midY, 1.2), opacity: 0.8, offset: 0.5 },
    { transform: auraT(destX, destY, 1.36), opacity: 0.9, offset: 0.9 },
    { transform: auraT(destX, destY, 1.12), opacity: 0.65 },
  ], { duration: 430, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => { if (token === app.fxToken) spawnRing(layer, sx, sy, 44, color, 360); }, 16);
  await fxSleep(335);
  if (token !== app.fxToken) { img.remove(); aura.remove(); return; }
  oval.classList.remove('fx-table-pulse'); void oval.offsetWidth; oval.classList.add('fx-table-pulse');
  setTimeout(() => oval.classList.remove('fx-table-pulse'), 500);
  const banner = document.querySelector('#table-banner');
  if (banner) { banner.classList.remove('fx-banner-pop'); void banner.offsetWidth; banner.classList.add('fx-banner-pop'); setTimeout(() => banner.classList.remove('fx-banner-pop'), 480); }
  spawnRing(layer, destX, destY, 96, color, 560);
  spawnBurst(layer, destX, destY, color, 10, '✦', 104);
  // 对每个目标飞出一颗星，抵达时在目标座位绽放一圈光环（伤害数字由 damage 提示随后出现）
  for (const tid of (cue.targetIds || [])) {
    if (!tid || tid === cue.playerId) continue;
    const tc = seatCenter(tid); if (!tc) continue;
    const sp = document.createElement('span'); sp.className = 'fx-spark'; sp.textContent = '✦'; sp.style.color = color; sp.style.left = '0'; sp.style.top = '0'; sp.style.fontSize = '22px';
    layer.appendChild(sp);
    sp.animate([
      { transform: `translate(${destX}px, ${destY}px) translate(-50%,-50%) scale(.55) rotate(0deg)`, opacity: 0.95 },
      { transform: `translate(${tc.x}px, ${tc.y}px) translate(-50%,-50%) scale(1.55) rotate(170deg)`, opacity: 1 },
    ], { duration: 210, delay: 35, easing: 'cubic-bezier(.25,.6,.3,1)', fill: 'forwards' });
    setTimeout(() => { if (token === app.fxToken) spawnRing(layer, tc.x, tc.y, 62, color, 380); sp.remove(); }, 265);
  }
  await fxSleep(95);
  if (token !== app.fxToken) { img.remove(); aura.remove(); return; }
  img.animate([{ opacity: 1, transform: restT }, { opacity: 0, transform: restT + ' translateY(-8px)' }], { duration: 150, fill: 'forwards' });
  aura.animate([{ opacity: 0.65 }, { opacity: 0 }], { duration: 150, fill: 'forwards' });
  await fxSleep(165); img.remove(); aura.remove();
}
async function animResponseFx(cue, layer, token) {
  if (!app.fxEnabled) return;
  const g = app.game; const p = g?.byId[cue.playerId]; if (!p) return;
  const def = CARD_DEFS[cue.cardKind]; if (!def) return;
  const oval = document.querySelector('.table-oval') || document.querySelector('.table-center'); if (!oval) return;
  const cr = oval.getBoundingClientRect(); const destX = cr.left + cr.width / 2, destY = cr.top + cr.height / 2;
  const sc = seatCenter(cue.playerId); if (!sc) return;
  const key = FX_COLORS[def.color] ? def.color : 'blue'; const color = FX_COLORS[key];
  const w = 72, h = 96;
  const img = document.createElement('img'); img.className = `fx-fly-card fx-response-card color-${key}`; img.src = `/assets/cards/${cue.cardKind}.png`; img.alt = '';
  img.dataset.response = '1';
  layer.appendChild(img);
  const startT = `translate(${sc.x - w / 2}px, ${sc.y - h / 2}px) scale(.5) rotate(-9deg)`;
  const endT = `translate(${destX - w / 2}px, ${destY - h / 2}px) scale(1.02) rotate(0deg)`;
  img.animate([
    { transform: startT, opacity: 0.35, filter: 'brightness(1.35)' },
    { transform: `translate(${(sc.x + destX) / 2 - w / 2}px, ${(sc.y + destY) / 2 - h / 2 - 38}px) scale(.9) rotate(-4deg)`, opacity: 1, filter: 'brightness(1.2)', offset: 0.55 },
    { transform: endT, opacity: 1, filter: 'brightness(1.08)' },
  ], { duration: 250, easing: 'cubic-bezier(.18,.8,.2,1)', fill: 'forwards' });
  await fxSleep(195);
  if (token !== app.fxToken) { img.remove(); return; }
  spawnRing(layer, destX, destY, 68, color, 430);
  spawnBurst(layer, destX, destY, color, 6, '✦', 66);
  floatText(layer, destX, destY - 64, esc(cue.label || `【${def.name}】`), 'fx-callout', 640, 28);
  await fxSleep(85);
  if (token !== app.fxToken) { img.remove(); return; }
  img.animate([{ opacity: 1 }, { opacity: 0, transform: endT + ' scale(1.1)' }], { duration: 150, fill: 'forwards' });
  await fxSleep(160); img.remove();
}
function animDamageFx(cue, layer) {
  const c = seatCenter(cue.targetId); if (!c) return;
  const seat = document.querySelector(`.seat[data-seat="${cue.targetId}"] .seat-inner`);
  if (seat) { seat.classList.remove('fx-hit'); void seat.offsetWidth; seat.classList.add('fx-hit'); setTimeout(() => seat.classList.remove('fx-hit'), 500); }
  const cols = ['#ff7899', '#ffb4c5', '#fff0b5'];
  spawnBurst(layer, c.x, c.y, cols[0], Math.min(8, 4 + cue.amount), '✦', 68);
  floatText(layer, c.x, c.y - 10, `-${cue.amount}<small>小点心</small>`, 'fx-dmg', 900, 42);
}
function animHealFx(cue, layer) {
  const c = seatCenter(cue.targetId); if (!c) return;
  const seat = document.querySelector(`.seat[data-seat="${cue.targetId}"] .seat-inner`);
  if (seat) { seat.classList.remove('fx-heal-glow'); void seat.offsetWidth; seat.classList.add('fx-heal-glow'); setTimeout(() => seat.classList.remove('fx-heal-glow'), 760); }
  spawnBurst(layer, c.x, c.y, '#b5ffd0', 6, '＋', 62);
  floatText(layer, c.x, c.y - 10, `+${cue.amount || 1}<small>小点心</small>`, 'fx-dmg heal', 860, 40);
}
function animFloatFx(cue, layer) {
  const c = seatCenter(cue.targetId); if (!c) return;
  const tone = cue.tone === 'buff' ? ' buff' : (cue.tone === 'draw' ? ' draw' : '');
  floatText(layer, c.x, c.y - 34, esc(cue.text || ''), 'fx-dmg' + tone, 850, 36);
}
async function animAnnounceFx(cue, layer, token) {
  const el = document.createElement('div'); el.className = 'fx-announce';
  el.innerHTML = `<b>${esc(cue.title || '')}</b><small>${esc(cue.subtitle || '')}</small>`;
  layer.appendChild(el);
  el.animate([
    { opacity: 0, transform: 'translate(-50%,-50%) scale(1.35)' },
    { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.2 },
    { opacity: 1, transform: 'translate(-50%,-50%) scale(1.015)', offset: 0.72 },
    { opacity: 0, transform: 'translate(-50%,-50%) scale(.96)' },
  ], { duration: 1500, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
  spawnBurst(layer, window.innerWidth / 2, window.innerHeight * 0.36, '#ffe28a', 14, '✦', 230);
  await fxSleep(1550); if (el.isConnected) el.remove();
}
async function drainFx() {
  if (app.fxPlaying || !app.fxEnabled) return;
  const token = app.fxToken; app.fxPlaying = true;
  const layer = $('#fx-layer'); if (!layer) { app.fxPlaying = false; return; }
  while (app.fxQueue.length) {
    if (token !== app.fxToken || !app.game || app.fxGame !== app.game || app.view !== 'game') { if (token === app.fxToken) app.fxQueue = []; break; }
    const cue = app.fxQueue.shift();
    try {
      if (cue.type === 'play') await animPlayFx(cue, layer, token);
      else if (cue.type === 'response') await animResponseFx(cue, layer, token);
      else if (cue.type === 'damage') { animDamageFx(cue, layer); await fxSleep(105); }
      else if (cue.type === 'heal') { animHealFx(cue, layer); await fxSleep(95); }
      else if (cue.type === 'float') { animFloatFx(cue, layer); await fxSleep(60); }
      else if (cue.type === 'announce') await animAnnounceFx(cue, layer, token);
    } catch (e) { console.warn('fx error', e); }
  }
  if (token === app.fxToken) {
    app.fxPlaying = false;
    // 若刚才因为等待动画而暂缓了人类的响应/弃牌弹窗，现在把它显示出来
    if (app.view === 'game' && app.game) {
      renderModal();
      const g = app.game; renderHand(g, g.pendingAsk && g.pendingAsk.playerId === 'C' ? g.pendingAsk : null);
    }
  }
}

// ============================================================ 弹层
function identifyModalHtml(ask, g) {
  if (app.ui.identifyAskId !== ask.requestId) { app.ui.identifyAskId = ask.requestId; app.ui.identifyChoice = null; }
  const opts = ask.options || [], pick = app.ui.identifyChoice;
  const chosen = opts.find((o) => o.targetId === pick);
  const chatHtml = identifyChatHtml(g, ask);
  return `<div class="identify-stage${chatHtml ? ' has-chat' : ''}">
    <div class="identify-head"><div class="identify-mask"><img src="/assets/heroes/sparkle.png" alt="花火"></div><div><h2>${esc(ask.prompt || '请选择花火扮演的玩家！')}</h2><p>${esc(ask.subtitle || '花火藏得够久了，让我们把她揪出来吧！')}</p></div></div>
    <div class="identify-rule"><span>每人限指认 1 次</span><span>猜对的玩家将在花火揭露身份后各摸 2 张牌</span></div>
    <div class="identify-candidates" role="radiogroup" aria-label="花火候选人">${opts.map((o) => {
      const p = g.byId[o.targetId]; if (!p) return '';
      const sel = o.targetId === pick;
      return `<button type="button" class="identify-candidate ${sel ? 'is-selected' : ''}" data-action="identify-pick" data-target="${o.targetId}" role="radio" aria-checked="${sel}" aria-label="${esc(p.name)}"><span class="identify-portrait"><img src="/assets/heroes/${p.heroId}.png" alt=""></span><b>${esc(p.name)}</b><i class="identify-check">✓</i></button>`;
    }).join('')}</div>
    ${chatHtml}
    <div class="identify-foot"><span class="identify-picked">${chosen ? `你怀疑的是：<b>${esc(g.byId[chosen.targetId]?.name || '')}</b>` : '点击角色头像，选出你认为被花火顶替的玩家'}</span><button type="button" class="decision-button decision-button--confirm identify-confirm-btn" data-action="identify-confirm" ${chosen ? '' : 'disabled'}><span>确认指认</span></button></div>
  </div>`;
}
function ensureIdentifyChatState(ask, g) {
  let st = app.ui.identifyChat;
  const targets = g.alivePlayers.filter((p) => !p.isHuman);
  const preferred = targets.find((p) => p.heroId === 'huohua') || targets[0] || null;
  if (!st || st.askId !== ask.requestId) st = app.ui.identifyChat = { askId: ask.requestId, targetId: preferred?.id || null, draft: '', sending: false };
  if (!targets.some((p) => p.id === st.targetId)) st.targetId = preferred?.id || null;
  return st;
}
function identifyChatHtml(g, ask) {
  if (!app.ai?.hasLLM()) return '';
  const st = ensureIdentifyChatState(ask, g);
  const targets = g.alivePlayers.filter((p) => !p.isHuman);
  const target = g.byId[st.targetId];
  if (!target) return '';
  const thread = g.messages.filter((m) => m.phase === 'identify').slice(-24);
  const msgHtml = (m) => {
    const mine = m.speakerId === 'C';
    const p = g.byId[m.speakerId];
    const img = mine ? '/assets/heroes/trailblazer_female.png' : `/assets/heroes/${p?.heroId || 'sparkle'}.png`;
    return `<div class="identify-chat-msg ${mine ? 'mine' : ''}"><img src="${img}" alt=""><div class="identify-chat-bubble"><small>${esc(m.name)}</small><span>${esc(m.text)}</span></div></div>`;
  };
  const typingHtml = st.sending ? `<div class="identify-chat-msg typing"><img src="/assets/heroes/${target.heroId}.png" alt=""><div class="identify-chat-bubble"><small>${esc(target.name)}</small><span>正在思考…</span></div></div>` : '';
  return `<section class="identify-chat" aria-label="指认阶段与大模型对话">
    <div class="identify-chat-head"><b>✦ 现场发言</b><span class="identify-chat-badge">LLM 已接入</span><small>可以直接问他们</small></div>
    <div class="identify-chat-targets" role="group" aria-label="选择对话对象"><span>对谁说</span>${targets.map((p) => `<button type="button" class="identify-chat-target ${p.id === target.id ? 'is-active' : ''}" data-action="identify-chat-target" data-target="${p.id}" aria-pressed="${p.id === target.id}" ${st.sending ? 'disabled' : ''}><img src="/assets/heroes/${p.heroId}.png" alt=""><span>${esc(p.name)}</span></button>`).join('')}</div>
    <div class="identify-chat-thread" id="identify-chat-thread" role="log" aria-live="polite">${thread.map(msgHtml).join('')}${typingHtml}</div>
    <div class="identify-chat-composer">
      <input id="identify-chat-input" type="text" maxlength="140" autocomplete="off" spellcheck="false" placeholder="对${esc(target.name)}说点什么…" aria-label="对${esc(target.name)}发言" value="${esc(st.draft)}" ${st.sending ? 'disabled' : ''}>
      <button type="button" class="identify-chat-send" data-action="identify-chat-send" ${st.sending || !st.draft.trim() ? 'disabled' : ''}>${st.sending ? '等待回复' : '发送'}</button>
    </div>
  </section>`;
}
function identificationResultHtml(g) {
  const r = g.identificationResult; if (!r) return '';
  const portrait = (p) => `/assets/heroes/${!p || p.heroId === 'trailblazer' ? 'trailblazer_female' : p.heroId}.png`;
  const byTarget = new Map();
  for (const v of r.votes || []) { if (!byTarget.has(v.targetPlayerId)) byTarget.set(v.targetPlayerId, []); byTarget.get(v.targetPlayerId).push(v); }
  const ids = [...new Set([...r.votes.map((v) => v.targetPlayerId), ...r.candidates])].sort((a, b) => (byTarget.get(b)?.length || 0) - (byTarget.get(a)?.length || 0));
  return `<div class="identify-result-stage">
    <div class="identify-result-title"><span class="identify-result-mask"><img src="/assets/heroes/sparkle.png" alt=""></span><div><h2>大家的选择是...</h2><p>票数最多的就是真正的花火吗？</p></div></div>
    <div class="identify-result-grid">${ids.map((id) => {
      const p = g.byId[id]; if (!p) return ''; const vs = byTarget.get(id) || [];
      return `<div class="identify-result-card ${vs.length ? 'has-votes' : ''}"><div class="irc-top"><img src="${portrait(p)}" alt=""><div><b>${esc(p.name)}</b><strong>${vs.length} 票</strong></div></div><div class="irc-voters">${vs.length ? vs.map((v) => `<span>${esc(g.byId[v.voterPlayerId]?.name || '')}</span>`).join('') : '<span class="none">无人指认</span>'}</div></div>`;
    }).join('')}</div>
    <div class="identify-result-hint">花火即将揭露真身…</div>
  </div>`;
}
function rulesModalHtml() {
  const tab = app.ui.modal?.tab || 'rules';
  const H = OFFICIAL_COLLECTION.heroes, C = OFFICIAL_COLLECTION.cards;
  const hero = H.find((h) => h.id === app.ui.collectionHero) || H[0];
  const card = C.find((c) => c.kind === app.ui.collectionCard) || C[0];
  let body = '';
  if (tab === 'rules') {
    body = `<div class="oc-rule-view"><div class="oc-rule-scroll">${OFFICIAL_COLLECTION.rules.map((r) => `<section class="oc-rule-section">${r.title ? `<h3>${esc(r.title)}</h3>` : ''}${r.body}</section>`).join('')}</div></div>`;
  } else if (tab === 'cards') {
    body = `<div class="oc-codex-view">
      <div class="oc-codex-grid-panel"><div class="oc-codex-grid">${C.map((c) => {
        const d = CARD_DEFS[c.kind]; const tone = { red: '红', blue: '蓝', yellow: '黄' }[d.color] || '';
        return `<button class="oc-card-slot ${c.kind === card.kind ? 'is-selected' : ''}" data-action="collection-card" data-kind="${c.kind}" aria-pressed="${c.kind === card.kind}"><img src="/assets/cards/${c.kind}.png" alt="${esc(c.name)}"><span class="oc-card-slot__name">${esc(c.name)}</span><span class="oc-card-slot__tone tone-${d.color}">${tone}</span></button>`;
      }).join('')}</div></div>
      <div class="oc-codex-detail"><div class="oc-detail-title">卡牌介绍</div><div class="oc-detail-content">
        <img class="oc-detail-card" src="/assets/cards/${card.kind}.png" alt="${esc(card.name)}">
        <div class="oc-detail-name">${esc(card.name)}</div>
        <div class="oc-detail-grid">
          <div class="oc-field"><label>卡牌类型</label><p>${esc(card.type)}</p></div>
          <div class="oc-field"><label>使用时机</label><p>${esc(card.timing)}</p></div>
          <div class="oc-field"><label>使用目标</label><p>${esc(card.target)}</p></div>
          <div class="oc-field"><label>使用效果</label><div class="oc-field-html">${card.effect}</div></div>
          <div class="oc-field"><label>收集条件</label><p>${esc(card.condition.join(' · '))}</p></div>
        </div>
      </div></div>
    </div>`;
  } else {
    body = `<div class="oc-partner-view">
      <div class="oc-partner-list-panel"><div class="oc-partner-list">${H.map((h) => `<button class="oc-avatar-slot ${h.id === hero.id ? 'is-selected' : ''}" data-action="collection-hero" data-hero="${h.id}" aria-pressed="${h.id === hero.id}"><img src="/assets/heroes/${h.id === 'trailblazer' ? 'trailblazer_female' : h.id}.png" alt="${esc(h.name)}"><span>${esc(h.name)}</span></button>`).join('')}</div></div>
      <div class="oc-partner-detail">
        <div class="oc-partner-art"><img src="${heroFullImg(hero.id === 'trailblazer' ? 'trailblazer_female' : hero.id)}" alt="${esc(hero.name)}"></div>
        <div class="oc-partner-info">
          <h3 class="oc-partner-name">${esc(hero.name)}${hero.id !== 'trailblazer' ? '<small>合拍度</small>' : ''}</h3>
          <p class="oc-partner-bio">${esc(hero.bio)}</p>
          <div class="oc-partner-tag">技能</div>
          <div class="oc-partner-skills">${hero.skills.map((s) => `<p><b>【${esc(s.name)}】</b>${esc(s.desc)}</p>`).join('')}</div>
        </div>
      </div>
    </div>`;
  }
  return `<div class="modal-head oc-head"><h2>伙伴列表<span class="oc-slash">/</span>图鉴<span class="oc-slash">/</span>规则<small>原版内容</small></h2><button class="modal-close" data-action="close-modal" aria-label="返回">×</button></div>
    <div class="modal-body oc-body"><div class="tabs oc-tabs">
      <button class="tab-btn ${tab === 'heroes' ? 'active' : ''}" data-action="rules-tab" data-tab="heroes">伙伴列表</button>
      <button class="tab-btn ${tab === 'cards' ? 'active' : ''}" data-action="rules-tab" data-tab="cards">图鉴</button>
      <button class="tab-btn ${tab === 'rules' ? 'active' : ''}" data-action="rules-tab" data-tab="rules">规则</button>
    </div>${body}</div>
    <div class="modal-foot oc-foot"><span>当前为测试版本，对白和互动基于AI生成，不代表官方立场及最终品质</span><button class="btn" data-action="close-modal">返回</button></div>`;
}
function settingsModalHtml() {
  const s = app.ai.settings; const sc = app.ai.serverConfig || {}; const test = app.ui.settingsTest; const testing = app.ui.settingsTesting;
  const history = app.ai.history.length ? app.ai.history.map((h) => `<div class="${h.ok ? 'good' : 'bad'}">${new Date(h.ts).toLocaleTimeString()} · ${esc(h.tag || '请求')} · ${h.ok ? `成功 ${h.ms || '?'}ms / ${h.chars || 0}字` : '失败：' + esc(h.error || '未知')}</div>`).join('') : '<div>还没有 API 调用记录。</div>';
  return `<div class="modal-head"><h2>AI 与 API 设置<small>OpenAI 兼容接口 · 只保存在本机浏览器</small></h2><button class="modal-close" data-action="close-modal">×</button></div>
  <div class="modal-body"><div class="settings-grid">
    <div><label class="field-label" for="set-base-url">API 地址 <small>例如 https://api.openai.com/v1、https://openrouter.ai/api/v1、https://api.deepseek.com/v1</small></label>
      <input class="text-input" id="set-base-url" value="${esc(s.baseUrl)}" placeholder="https://api.openai.com/v1" autocomplete="off"></div>
    <div><label class="field-label" for="set-api-key">API Key <small>只通过本地代理转发；不会写进项目文件</small></label>
      <input class="text-input" id="set-api-key" type="password" value="${esc(s.apiKey)}" placeholder="sk-..." autocomplete="off"></div>
    <div class="field-row">
      <div style="flex:1;min-width:200px"><label class="field-label" for="set-model">模型名 <small>需支持 Chat Completions</small></label>
        <input class="text-input" id="set-model" value="${esc(s.model)}" placeholder="gpt-4o-mini" autocomplete="off"></div>
      <div style="flex:0 0 100px"><label class="field-label" for="set-temp">温度</label><input class="text-input" id="set-temp" type="number" step="0.05" min="0" max="2" value="${esc(s.temperature)}"></div>
      <div style="flex:0 0 108px"><label class="field-label" for="set-maxtok">最大输出</label><input class="text-input" id="set-maxtok" type="number" step="20" min="64" max="4096" value="${esc(s.maxTokens)}"></div>
    </div>
    <label class="check-label"><input type="checkbox" id="set-enabled" ${s.enabled ? 'checked' : ''}> 启用 LLM 驱动 AI 对手（关闭后全部使用本地性格策略；对局仍可正常进行）</label>
    <label class="check-label"><input type="checkbox" id="set-use-server" ${s.useServer ? 'checked' : ''}> 使用服务端环境变量里的 API 地址 / Key / 模型 <small style="color:${sc.hasServerKey ? '#b8f3d6' : '#ffb8c8'}">当前${sc.hasServerKey ? '已检测到服务端 Key' : '未检测到服务端 Key（可在 app/.env 配置 LLM_API_KEY 等）'}</small></label>
    <div class="hint-box"><b>它怎样出牌：</b>轮到 AI 时，会把角色设定、当前小点心/手牌数/搭伙关系、自己的手牌、最近对话与合法动作列表发给模型；模型只返回 <span class="code">{"actionId":"…","say":"…"}</span>。若输出非法、超时或未配置 Key，会自动退回本地策略，不会卡死对局。AI 的回应、开场白、搭伙判断和聊天回复也同样走这个接口。<br><b>提示：</b>想让节奏更快，可填响应较快的模型，或把“最大输出”调小（如 180）。</div>
    <div class="field-row"><button class="btn small primary" data-action="settings-test" ${testing ? 'disabled' : ''}>${testing ? '测试中…' : '保存并测试连接'}</button><button class="btn small" data-action="reset-settings">恢复默认</button><span style="font-size:12px;color:#c7ccf6">模型当前状态：${app.ai.hasLLM() ? 'LLM 出牌 + 本地兜底' : '本地性格策略'}</span></div>
    ${test ? `<div class="test-result show ${test.ok ? 'ok' : 'err'}">${esc(test.text)}</div>` : ''}
    <div><label class="field-label">最近 API 调用 <small>只保留最近 30 条；成功/失败与耗时有助于排查中转站</small></label><div class="settings-history" id="settings-history">${history}</div></div>
  </div></div>
  <div class="modal-foot"><button class="btn" data-action="close-modal">取消</button><button class="btn primary" data-action="settings-save">保存并关闭</button></div>`;
}
function pickBoxModalHtml() {
  const sel = app.ui.pickBoxSelected;
  return `<div class="modal-head"><h2>调整妙妙盒<small>选择 3 张带入局内 · 不占手牌、打出即消耗</small></h2><button class="modal-close" data-action="close-modal">×</button></div>
  <div class="modal-body"><p class="modal-prompt">妙妙盒是开拓者的 3 个额外牌槽。除了开局的这 3 张，你每让其他角色实际失去小点心，就会补入 1 张基础牌（最多 3 张）。</p>
    <div class="pickbox-grid">${BOX_PICK_POOL.map((k) => { const i = sel.indexOf(k); return `<div class="pickbox-item ${i >= 0 ? 'selected' : ''}" data-action="pickbox-toggle" data-kind="${k}">${i >= 0 ? `<span class="num">${i + 1}</span>` : ''}<img src="/assets/cards/${k}.png" alt=""><span>${esc(cardName(k))}</span></div>`; }).join('')}</div>
    <div class="modal-sub" style="margin-top:12px">可选：${BOX_PICK_POOL.map((k) => `【${cardName(k)}】`).join('')}。已选 ${sel.length}/3：${sel.length ? sel.map((k) => esc(cardName(k))).join('、') : '还没有选择'}。${sel.includes('guard') || sel.includes('cute_escape') ? '【护】【萌混过关】只能用于响应，不能主动打出（妙妙盒中的【护】可在响应时使用）。' : ''}</div>
    <div class="hint-box">与原版一致，妙妙盒里带出的牌不计入手牌上限与每回合【吃】次数。复刻版中，妙妙盒中的【吃】类牌可以在出牌阶段使用，【护】和【萌混过关】可在相应响应窗口使用，【糕】可在援助窗口使用；使用后移出本局。</div>
  </div>
  <div class="modal-foot"><button class="btn" data-action="close-modal">取消</button><button class="btn primary" data-action="pickbox-confirm">确认（${sel.length}/3）</button></div>`;
}
function boxModalHtml(g) {
  const box = g.human.cardBox; const ask = g.pendingAsk;
  const canPlay = ask && ask.playerId === 'C' && ask.type === 'play';
  const cards = (box?.cards || []).map((c) => {
    const optCount = canPlay ? ask.options.filter((o) => o.type === 'play' && o.cardId === c.uid).length : 0;
    return `<div class="box-card ${optCount ? 'playable' : ''}" data-action="use-box-card" data-uid="${c.uid}" title="${esc(CARD_DEFS[c.kind].desc)}">
      <img src="/assets/cards/${c.kind}.png" alt=""><span>${esc(cardName(c.kind))}</span><small>${optCount ? '点击使用' : (canPlay ? '现在不能主动打出' : '出牌阶段使用')}</small></div>`;
  }).join('');
  return `<div class="modal-head"><h2>妙妙盒<small>带资进组 · ${box?.cards.length || 0}/${box?.capacity || 3}</small></h2><button class="modal-close" data-action="close-modal">×</button></div>
  <div class="modal-body"><p class="modal-prompt">妙妙盒里的牌不占手牌、不计入【吃】次数上限；使用后移出本局。</p>
    <div class="box-cards">${cards || '<div class="box-empty">妙妙盒是空的。让你的一张牌吃掉别人的小点心后，这里会补进新的基础牌。</div>'}</div>
    <div class="hint-box"><b>带资进组：</b>你每令其他角色实际失去 1 点小点心，妙妙盒补充 1 张基础牌，最多 3 张。<br><b>注意：</b>【护】【萌混过关】不能主动打出，只能在响应窗口使用；【糕】在濒死援助窗口会自动列入可选回应。${canPlay ? '' : '<br><b>现在不是你的出牌阶段：</b>你可以查看，但要等到自己行动时才能使用其中的牌。'}</div>
  </div><div class="modal-foot"><button class="btn" data-action="close-modal">关闭</button></div>`;
}
function allyModalHtml(g) {
  const partner = g.partnerOf(g.human);
  const rows = g.players.filter((p) => !p.isHuman).map((p) => {
    const theirs = g.partnerOf(p); const mine = partner && partner.id === p.id;
    const skillName = HEROES[p.heroId]?.allySkillName || ''; const skillDesc = HEROES[p.heroId]?.allySkillDesc || '';
    return `<div class="ally-row"><img src="/assets/heroes/${p.heroId}.png" alt="">
      <div class="info"><b>${esc(p.name)} ${!p.alive ? '<small style="color:#ffb3c4">已离场</small>' : (mine ? '<small style="color:#9df1ff">我的搭子</small>' : (theirs ? `<small>当前搭子：${esc(theirs.name)}</small>` : '<small>暂无搭子</small>'))}</b>
      <small>【${esc(skillName || '无搭伙技')}】${esc(skillDesc)}</small></div>
      ${!p.alive ? '' : (mine ? `<button class="btn small danger" data-action="break-ally">解除</button>` : `<button class="btn small primary" data-action="invite-ally" data-target="${p.id}" ${app.allianceBusy ? 'disabled' : ''}>${theirs ? '邀请（换搭子）' : '邀请搭伙'}</button>`)}
    </div>`;
  }).join('');
  return `<div class="modal-head"><h2>搭伙<small>${partner ? `当前：${esc(partner.name)} · 搭伙技【${esc(g.allySkillName(g.human.allySkillId))}】` : '尚无搭子'}</small></h2><button class="modal-close" data-action="close-modal">×</button></div>
  <div class="modal-body"><p class="modal-prompt">搭伙后，你立刻获得对方的“搭伙技•”被动；如果对方已有搭子，或你已有搭子，会先解除原来的关系。好感与利益都会变——最终只有一个人能留下。</p>
    <div class="ally-list">${rows}</div>
    ${app.allianceBusy ? '<div class="modal-sub" style="margin-top:12px">正在等待对方给出答复…</div>' : ''}
  </div><div class="modal-foot"><button class="btn" data-action="close-modal">关闭</button></div>`;
}
function resultModalHtml(g) {
  const winner = g.byId[g.winnerIds[0]]; const win = g.winnerIds.includes('C'); const human = g.byId.C;
  const img = winner ? (winner.isHuman ? heroFullImg('trailblazer_female') : heroFullImg(winner.heroId)) : heroFullImg('trailblazer_female');
  const badges = [];
  if (win) badges.push('超级大胃王'); else badges.push(human.alive ? '幸运来宾' : '先行糕辞');
  if (human.allianceId) badges.push('最佳搭子'); else badges.push('糕冷到底');
  if (g.roundCount > 10) badges.push('长夜漫漫');
  return `<div class="modal-head"><h2>对局结算<small>种子 ${g.seed.toString(16).toUpperCase()}</small></h2></div>
  <div class="modal-body result-card">
    <div class="result-kicker">${win ? 'LAST ONE STANDING' : 'THE PARTY GOES ON'}</div>
    <h2 class="result-title ${win ? '' : 'lose'}">${win ? '大胃王诞生！' : '惜败一糕'}</h2>
    <p class="result-sub">${win ? '你吃到了最后——至少这一局，没人能再动你的小点心。' : `最后的赢家是${esc(winner?.name || '某位角色')}。下一局，再把他们的点心一盘端走。`}</p>
    <div class="result-winner"><div class="rw-art"><img class="rw-glow" src="/assets/ui/result_winner_bg.png" alt=""><img class="rw-portrait" src="${img}" alt=""></div><div class="rw-text"><b>最终赢家：${esc(winner?.name || '无人')}</b><small>你的小点心：${human.hp}/${human.maxHp} · 仅剩 ${g.alivePlayers.length} 人<br>${g.finalDuel ? '本局触发了最终对决' : '本局未进入最终对决'}</small></div></div>
    <div class="result-stats">
      <div class="result-stat"><b>${g.roundCount}</b><span>轮数</span></div>
      <div class="result-stat"><b>${g.turnCount}</b><span>回合数</span></div>
      <div class="result-stat"><b>${g.logs.filter((l) => l.kind === 'eliminated').length}</b><span>离场人数</span></div>
      <div class="result-stat"><b>${g.drawBonusIds?.size ?? 0}</b><span>上签受益者</span></div>
    </div>
    <div>${badges.map((b) => `<span class="result-badge">${esc(b)}</span>`).join(' ')}</div>
  </div>
  <div class="modal-foot" style="justify-content:center"><button class="btn primary" data-action="result-again">再来一局</button><button class="btn" data-action="result-home">返回大厅</button></div>`;
}
function askModalHtml(ask, g) {
  const human = g.human;
  if (ask.type === 'discard') {
    if (app.ui.discardAskId !== ask.requestId) { app.ui.discardAskId = ask.requestId; app.ui.discardSelected = []; }
    const selected = app.ui.discardSelected.filter((uid) => human.hand.some((c) => c.uid === uid));
    app.ui.discardSelected = selected;
    const cards = human.hand.map((c) => {
      const sel = selected.includes(c.uid); const full = !sel && selected.length >= ask.count;
      return `<button class="discard-card ${sel ? 'selected' : ''} ${full ? 'disabled' : ''}" data-action="discard-toggle" data-uid="${c.uid}" ${full ? 'disabled' : ''}><img src="/assets/cards/${c.kind}.png" alt=""><span>${esc(cardName(c.kind))}</span></button>`;
    }).join('');
    return `<div class="modal-head"><h2>弃牌阶段<small>手牌上限 = 当前小点心数</small></h2></div>
      <div class="modal-body"><p class="modal-prompt">${esc(ask.prompt)}（已选 ${selected.length}/${ask.count}）</p><div class="discard-grid">${cards}</div>
      <p class="modal-sub" style="text-align:center">弃掉暂时用不上的牌，留住【糕】【护】和能收尾的【吃】。</p></div>
      <div class="modal-foot"><button class="btn primary" data-action="discard-confirm" data-ask-id="${ask.requestId}" ${selected.length === ask.count ? '' : 'disabled'}>确认弃置（${selected.length}/${ask.count}）</button></div>`;
  }
  const titles = { guard: '等待响应', guard_respond: '响应【暴风吸入】', eat_respond: '响应【饼从天降】', negate: '响应事件卡', aid: '援助窗口', duel_eat: '吃货对决', selective: '【挑•吃】命中', multi_extra: '【多•吃】追击', choose: '请选择' };
  const kindOf = (o) => o.type === 'pass' ? 'pass' : '';
  const subOf = (o) => {
    if (o.type === 'pass') return '保留手牌，放弃这次机会';
    if (ask.type === 'guard') return `将承受 ${ask.damagePreview ?? 1} 点小点心伤害（可被技能修正）`;
    if (ask.type === 'guard_respond' || ask.type === 'eat_respond') return '打出后化解这次效果';
    return '';
  };
  const opts = (ask.options || []).map((o, i) => {
    const sub = subOf(o);
    return `<button class="btn option-btn ${kindOf(o)}" data-action="resolve-option" data-index="${i}" data-ask-id="${ask.requestId}">${esc(o.label)}${sub ? `<span class="opt-sub">${esc(sub)}</span>` : ''}</button>`;
  }).join('');
  return `<div class="modal-head"><h2>${esc(titles[ask.type] || '请选择')}</h2></div>
    <div class="modal-body"><p class="modal-prompt">${esc(ask.prompt || '')}</p><div>${opts}</div></div>`;
}
// ============================================================ 原版式响应条：不弹全屏遮罩，在牌桌上直接“不出 / 出”，多张可用响应牌时在条内选小卡
const BAR_ASKS = new Set(['guard', 'guard_respond', 'eat_respond', 'negate', 'duel_eat', 'aid', 'selective', 'multi_extra', 'pay_discard']);
const isDecisionAsk = (ask) => !!ask && ask.playerId === 'C' && BAR_ASKS.has(ask.type);
function isChoosingTarget() {
  if (app.ui.targetMode) return true;
  const ask = app.game?.pendingAsk;
  return !!(ask?.type === 'multi_extra' && ask.playerId === 'C' && app.ui.decision?.askId === ask.requestId && app.ui.decision?.open);
}
function decisionPromptOf(ask, g) {
  const p = ask.prompt || '';
  if (ask.type === 'guard') {
    const m = p.match(/^(.+?)对.+?使用【(.+?)】/);
    if (m) return `${m[1]}使用【${m[2]}】，等待你的响应`;
  }
  if (ask.type === 'guard_respond' || ask.type === 'eat_respond') {
    const m = p.match(/^(.+?)的【(.+?)】/);
    if (m) return `${m[1]}使用【${m[2]}】，等待你的响应`;
  }
  return p;
}
function decisionKind(ask, o) {
  if (o.kind) return o.kind;
  if (ask.type === 'guard' || ask.type === 'guard_respond') return 'guard';
  if (ask.type === 'negate') return 'cute_escape';
  if (ask.type === 'aid') return 'cake';
  return '';
}
function renderDecisionBar(g = app.game) {
  const bar = $('#decision-bar'); if (!bar) return;
  const ask = g && g.pendingAsk && g.pendingAsk.playerId === 'C' ? g.pendingAsk : null;
  const waitingFx = !!(app.fxEnabled && (app.fxPlaying || app.fxQueue.length));
  if (!g || app.game !== g || app.view !== 'game' || g.over || !isDecisionAsk(ask) || app.ui.modal || waitingFx) {
    bar.classList.add('hidden'); bar.innerHTML = ''; return;
  }
  // 星期日【开始吟唱】等“需额外弃 1 张手牌”的代价：由玩家在决策条里亲自点选要弃的牌。
  if (ask.type === 'pay_discard') {
    const opts = ask.options || [];
    bar.innerHTML = `<div class="decision-prompt cost-prompt"><span>${esc(ask.prompt || '请选择要弃置的手牌')}</span></div>
      <div class="pay-discard-panel">
        <div class="pay-discard-cards">${opts.map((o) => `<button type="button" class="pay-discard-choice option-btn" data-action="decision-pay-card" data-uid="${o.cardId}" title="弃置【${esc(cardName(o.kind))}】" aria-label="弃置【${esc(cardName(o.kind))}】"><span class="pay-card-art"><img src="/assets/cards/${o.kind}.png" alt=""></span><b>${esc(cardName(o.kind))}</b></button>`).join('')}</div>
        <small>必须额外弃置 1 张手牌 · 点击卡面选择要弃掉的牌</small>
      </div>`;
    bar.classList.remove('hidden'); return;
  }
  // 挑•吃命中后：官方式二选一决策条（蓝按钮 / 金按钮），不再弹通用深色框。
  if (ask.type === 'selective') {
    const short = (o) => {
      let s = String(o.label || '');
      if (o.type === 'damage') s = s.replace('小点心', '');
      if (o.type === 'discard') s = s.replace('随机', '');
      return s;
    };
    const opts = ask.options || [];
    bar.innerHTML = `<div class="decision-prompt"><span>${esc(ask.prompt || '')}</span></div>
      <div class="decision-buttons selective-buttons">${opts.map((o, i) => `<button type="button" class="decision-button decision-button--choice option-btn ${i === 0 ? 'decision-button--cancel' : 'decision-button--confirm'}" data-action="decision-pick" data-option-index="${i}"><span>${esc(short(o))}</span></button>`).join('')}</div>`;
    bar.classList.remove('hidden'); return;
  }
  // 多•吃追加：官方式分步选择器——先在决策条里选要弃的手牌、再选追加目标（桌面也可直接点高亮座位）。
  if (ask.type === 'multi_extra') {
    let st = app.ui.decision;
    if (!st || st.askId !== ask.requestId) st = app.ui.decision = { askId: ask.requestId, open: false, cardUid: null, targetId: null };
    const options = (ask.options || []).map((o, i) => ({ o, i }));
    const pass = options.find(({ o }) => o.type === 'pass');
    const avail = options.filter(({ o }) => o.type === 'multi');
    const cards = [];
    for (const { o } of avail) if (!cards.some((c) => c.uid === o.cardId)) cards.push({ uid: o.cardId, card: g.human.hand.find((c) => c.uid === o.cardId) });
    if (!st.open) {
      bar.innerHTML = `<div class="decision-prompt"><span>${esc(ask.prompt || '')}</span></div>
        <div class="decision-buttons">
          <button type="button" class="decision-button decision-button--cancel option-btn pass" data-action="decision-pass"><span>不追加</span></button>
          <button type="button" class="decision-button decision-button--confirm option-btn" data-action="decision-confirm" ${avail.length ? '' : 'disabled'}><span>追加</span></button>
        </div>`;
      bar.classList.remove('hidden'); return;
    }
    if (cards.length && !cards.some((c) => c.uid === st.cardUid)) st.cardUid = cards[0].uid;
    const targetOpts = avail.filter(({ o }) => o.cardId === st.cardUid);
    if (!targetOpts.some(({ o }) => o.targetId === st.targetId)) st.targetId = targetOpts[0]?.o.targetId || null;
    const cardButtons = cards.map(({ uid, card }) => {
      const k = card?.kind; const label = k ? cardName(k) : '手牌';
      return k ? `<button type="button" class="choice-card ${uid === st.cardUid ? 'is-active' : ''}" data-action="decision-pick-card" data-uid="${uid}" title="弃置【${esc(label)}】" aria-label="弃置【${esc(label)}】" aria-pressed="${uid === st.cardUid}"><img class="choice-card__img" src="/assets/cards/${k}.png" alt=""></button>` : '';
    }).join('');
    const seen = new Set(); const targetButtons = targetOpts.map(({ o }) => o.targetId).filter((tid) => { if (seen.has(tid)) return false; seen.add(tid); return true; }).map((tid) => {
      const p = g.byId[tid]; if (!p) return '';
      return `<button type="button" class="multi-target-chip ${tid === st.targetId ? 'is-active' : ''}" data-action="decision-pick-target" data-target="${tid}" aria-pressed="${tid === st.targetId}"><img src="/assets/heroes/${p.heroId === 'trailblazer' ? 'trailblazer_female' : p.heroId}.png" alt=""><span>${esc(p.name)}</span></button>`;
    }).join('');
    bar.innerHTML = `<div class="decision-prompt"><span>${esc(ask.prompt || '')}</span></div>
      <div class="multi-selector">
        <div class="multi-row"><label>弃置 1 张手牌</label><div class="respond__choices multi-card-choices">${cardButtons || '<span class="multi-empty">没有可弃置的手牌</span>'}</div></div>
        <div class="multi-row"><label>追加目标</label><div class="multi-targets">${targetButtons || '<span class="multi-empty">没有可选目标</span>'}</div></div>
      </div>
      <div class="decision-buttons">
        <button type="button" class="decision-button decision-button--cancel option-btn pass" data-action="decision-pass"><span>不追加</span></button>
        <button type="button" class="decision-button decision-button--confirm option-btn" data-action="decision-confirm" ${st.cardUid && st.targetId ? '' : 'disabled'}><span>追加攻击</span></button>
      </div>`;
    bar.classList.remove('hidden'); return;
  }
  let st = app.ui.decision;
  if (!st || st.askId !== ask.requestId) { st = app.ui.decision = { askId: ask.requestId, open: false, optIndex: null }; }
  const indexed = (ask.options || []).map((o, i) => ({ o, i }));
  const avail = indexed.filter(({ o }) => o.type !== 'pass');
  const pass = indexed.find(({ o }) => o.type === 'pass');
  if (avail.length && !avail.some(({ i }) => i === st.optIndex)) st.optIndex = avail[0].i;
  const kind = (o) => decisionKind(ask, o);
  const choices = st.open && avail.length > 1 ? `<div class="respond__choices" role="group" aria-label="可选回应">${avail.map(({ o, i }) => {
    const k = kind(o); const icon = k ? `/assets/cards/${k}.png` : '';
    const title = String(o.label || cardName(k) || '可选回应').replace(/^打出/, '');
    return icon ? `<button type="button" class="choice-card ${i === st.optIndex ? 'is-active' : ''}" data-action="decision-card" data-opt-index="${i}" title="${esc(title)}" aria-label="${esc(title)}" aria-pressed="${i === st.optIndex}"><img class="choice-card__img" src="${icon}" alt=""></button>` : `<button type="button" class="choice-card decision-button decision-button--choice ${i === st.optIndex ? 'is-active' : ''}" data-action="decision-card" data-opt-index="${i}" aria-pressed="${i === st.optIndex}"><span>${esc(o.label || '')}</span></button>`;
  }).join('')}</div>` : '';
  const confirmText = avail.length === 1 ? '出' : (st.open ? '出' : '出');
  const passDisabled = pass ? '' : 'disabled';
  bar.innerHTML = `<div class="decision-prompt"><span>${esc(decisionPromptOf(ask, g))}</span></div>${choices}
    <div class="decision-buttons">
      <button type="button" class="decision-button decision-button--cancel option-btn pass" data-action="decision-pass" ${passDisabled}><span>不出</span></button>
      <button type="button" class="decision-button decision-button--confirm option-btn" data-action="decision-confirm" ${avail.length ? '' : 'disabled'}><span>${confirmText}</span></button>
    </div>`;
  bar.classList.remove('hidden');
}
function renderModal() {
  const layer = $('#modal-layer'), card = $('#modal-card'); if (!layer || !card) return;
  const g = app.game; const m = app.ui.modal;
  let html = '', narrow = false, wide = false, identify = false;
  if (m) {
    if (m.type === 'rules') { html = rulesModalHtml(); wide = true; }
    else if (m.type === 'settings') html = settingsModalHtml();
    else if (m.type === 'pickbox') { html = pickBoxModalHtml(); narrow = true; }
    else if (m.type === 'box') { html = boxModalHtml(g); narrow = true; }
    else if (m.type === 'ally') { html = allyModalHtml(g); narrow = true; }
    else if (m.type === 'result') html = resultModalHtml(g);
    else if (m.type === 'confirm-abandon') {
      html = `<div class="modal-head"><h2>退出当前对局？</h2><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body"><p class="modal-prompt">本局进度不会保留。你可以回到大厅，调整伙伴或 AI 设置后再开一局。</p></div><div class="modal-foot"><button class="btn" data-action="close-modal">继续对局</button><button class="btn danger" data-action="confirm-abandon">确认退出</button></div>`;
      narrow = true;
    }
  } else if (g && app.view === 'game' && g.pendingAsk?.playerId === 'C' && g.pendingAsk.type === 'identify') {
    html = identifyModalHtml(g.pendingAsk, g); identify = true;
  } else if (g && app.view === 'game' && g.identificationResult) {
    html = identificationResultHtml(g); identify = true;
  } else if (g && app.view === 'game' && g.pendingAsk && g.pendingAsk.playerId === 'C' && g.pendingAsk.type !== 'play' && !isDecisionAsk(g.pendingAsk)) {
    // 让“出牌 → 命中/回复”的动画先完整落地，再弹出响应窗口；否则全屏遮罩会挡住动画
    if (app.fxEnabled && (app.fxPlaying || app.fxQueue.length)) { layer.classList.add('hidden'); card.innerHTML = ''; return; }
    html = askModalHtml(g.pendingAsk, g); narrow = g.pendingAsk.type === 'discard';
  }
  if (!html) { layer.classList.add('hidden'); card.innerHTML = ''; renderDecisionBar(g); return; }
  layer.classList.remove('hidden');
  card.className = 'modal-card' + (narrow ? ' narrow' : '') + (wide ? ' wide' : '') + (m?.type === 'rules' ? ' official-collection' : '') + (identify ? ' identify-modal' : '');
  card.innerHTML = html;
  const chatThread = $('#identify-chat-thread'); if (chatThread) chatThread.scrollTop = chatThread.scrollHeight;
  renderDecisionBar(g);
}

// ============================================================ 设置读写
function readSettingsForm() {
  const val = (id) => document.getElementById(id)?.value;
  const cur = app.ai.settings;
  const temp = Number(val('set-temp')); const maxtok = Number(val('set-maxtok'));
  return {
    ...cur,
    baseUrl: (val('set-base-url') ?? cur.baseUrl).trim() || DEFAULT_SETTINGS.baseUrl,
    apiKey: (val('set-api-key') ?? cur.apiKey).trim(),
    model: (val('set-model') ?? cur.model).trim() || DEFAULT_SETTINGS.model,
    useServer: !!document.getElementById('set-use-server')?.checked,
    enabled: !!document.getElementById('set-enabled')?.checked,
    temperature: Number.isFinite(temp) ? Math.min(2, Math.max(0, temp)) : cur.temperature,
    maxTokens: Number.isFinite(maxtok) ? Math.min(4096, Math.max(64, maxtok)) : cur.maxTokens,
  };
}
async function testSettings() {
  if (app.ui.settingsTesting) return;
  const s = readSettingsForm(); app.ai.updateSettings(s);
  app.ui.settingsTesting = true; app.ui.settingsTest = null; renderModal(); updateBadges(); updateThinking();
  const res = await app.ai.callLLM([
    { role: 'system', content: '你是连接测试助手。只回复 JSON：{"ok":true,"msg":"连通"}' },
    { role: 'user', content: 'test' },
  ], { tag: '连接测试', maxTokens: 40, temperature: 0 });
  app.ui.settingsTesting = false;
  if (res.ok) app.ui.settingsTest = { ok: true, text: `连接成功（${res.elapsedMs ?? '?'}ms，模型 ${res.model || s.model}）：${String(res.content || '').slice(0, 120)}` };
  else app.ui.settingsTest = { ok: false, text: `连接失败：${res.error || '未知错误'}` };
  updateBadges(); renderModal(); updateThinking();
}
function closeModal() {
  const m = app.ui.modal;
  if (!m) return;
  app.ui.modal = null; app.ui.settingsTest = null; app.ui.settingsTesting = false;
  if (app.view === 'game') renderGame(); else renderAll();
}

// ============================================================ 对局操作
function findPendingHuman() {
  const g = app.game; if (!g) return null;
  return g.pendingAsk && g.pendingAsk.playerId === 'C' ? g.pendingAsk : null;
}
function onHandCardClick(uid) {
  const g = app.game; const ask = findPendingHuman(); if (!g || !ask) { toast(g?.over ? '对局已经结束了' : '还没轮到你操作'); return; }
  if (ask.type !== 'play') { toast('请先在弹窗中完成当前响应'); return; }
  const cooldown = g.playCooldownRemaining ? g.playCooldownRemaining() : 0;
  if (cooldown > 0) { toast(`出牌间隔中：再过 ${Math.ceil(cooldown / 1000)} 秒才能出下一张`); return; }
  const options = ask.options.filter((o) => o.type === 'play' && o.cardId === uid);
  const card = g.human.hand.find((c) => c.uid === uid);
  if (!card) return;
  if (!options.length) { toast(explainUnplayable(g, card)); return; }
  const cel = document.querySelector(`.hand-card[data-hand-uid="${uid}"] .hand-card__body`) || document.querySelector(`.hand-card[data-hand-uid="${uid}"]`);
  if (cel) { const r = cel.getBoundingClientRect(); app.fxLastOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2, fromBox: false, ts: Date.now() }; }
  if (app.ui.targetMode && app.ui.targetMode.cardId === uid) { app.ui.targetMode = null; renderGame(); return; }
  if (options.length === 1) { app.ui.targetMode = null; g.resolveAsk(options[0]); return; }
  hideSeatSkillTip();
  app.ui.targetMode = { cardId: uid, kind: card.kind, requestId: ask.requestId, options, fromBox: false };
  renderGame();
}
function explainUnplayable(g, card) {
  const d = CARD_DEFS[card.kind]; const p = g.human;
  if (!d.active) return `【${d.name}】不能在出牌阶段主动使用，请在对应响应窗口打出`;
  if (d.eatLike && !p.unlimitedEat && p.eatUsed >= g.eatLimit) return `本回合的【吃】类牌次数已用完（${p.eatUsed}/${g.eatLimit}）`;
  if (card.kind === 'cake' && p.hp >= p.maxHp) return '你的小点心已经满了，不需要吃【糕】';
  if (g.needsRulePayment(p, card) && p.hand.length < 2) return `星期日的规则要求额外弃1张手牌，你的手牌不足`;
  if (d.targetMode === 'single' && g.alivePlayers.filter((t) => t.id !== 'C' && t.alive).length === 0) return '没有可以指定的目标';
  return `现在无法使用【${d.name}】`;
}
function onSeatClick(seatId) {
  const g = app.game; const tm = app.ui.targetMode;
  if (!g) return;
  const pending = findPendingHuman(), dst = app.ui.decision;
  if (pending?.type === 'multi_extra' && dst?.askId === pending.requestId && dst.open) {
    hideSeatSkillTip();
    const opt = (pending.options || []).find((o) => o.type === 'multi' && o.cardId === dst.cardUid && o.targetId === seatId);
    if (opt) { dst.targetId = seatId; renderGame(); }
    return;
  }
  if (tm) {
    hideSeatSkillTip();
    const opt = tm.options.find((o) => o.targetId === seatId);
    const ask = findPendingHuman();
    if (!opt || !ask || ask.requestId !== tm.requestId) { app.ui.targetMode = null; renderGame(); return; }
    app.ui.targetMode = null; g.resolveAsk(opt); return;
  }
  const p = g.byId[seatId];
  if (p && !p.isHuman) {
    if (!p.alive) toast(`${p.name}已经离场，正在围观。你仍然可以 @${p.name} 与对方说话`);
    else if (!g.pendingAsk) toast(`${p.name}：小点心 ${p.hp}/${p.maxHp}，手牌 ${p.hand.length} 张${g.partnerOf(p) ? `，搭子：${g.partnerOf(p).name}` : ''}`);
  }
}
function endTurn() {
  const g = app.game, ask = findPendingHuman();
  if (!ask || ask.type !== 'play') return;
  const endOpt = ask.options.find((o) => o.type === 'end') || { type: 'end' };
  app.ui.targetMode = null; g.resolveAsk(endOpt);
}
function onBoxCardClick(uid) {
  const g = app.game, ask = findPendingHuman();
  const box = g.human.cardBox?.cards || []; const card = box.find((c) => c.uid === uid); if (!card) return;
  if (!ask) { toast('现在不是你的出牌阶段：妙妙盒中的牌要在你行动时使用'); return; }
  if (ask.type !== 'play') { toast('请先完成当前响应/选择，再使用妙妙盒'); return; }
  const cooldown = g.playCooldownRemaining ? g.playCooldownRemaining() : 0;
  if (cooldown > 0) { toast(`出牌间隔中：再过 ${Math.ceil(cooldown / 1000)} 秒才能出下一张`); return; }
  const options = ask.options.filter((o) => o.type === 'play' && o.cardId === uid);
  if (!options.length) { toast(explainUnplayable(g, card)); return; }
  const cel = document.querySelector(`.box-card[data-uid="${uid}"]`);
  if (cel) { const r = cel.getBoundingClientRect(); app.fxLastOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2, fromBox: true, ts: Date.now() }; }
  app.ui.modal = null;
  if (options.length === 1) { app.ui.targetMode = null; g.resolveAsk(options[0]); return; }
  hideSeatSkillTip();
  app.ui.targetMode = { cardId: uid, kind: card.kind, requestId: ask.requestId, options, fromBox: true };
  renderGame();
}

// ============================================================ 搭伙
// 搭伙动画：官方 ally_icon 从你的座位飞向对方，落点展开光环；答应后丝带连接双方座位并飘出“搭伙成功”。
async function playAllianceInviteFx(targetId) {
  const g = app.game; if (!g || app.view !== 'game') return;
  const a = seatCenter('C'), b = seatCenter(targetId), layer = $('#fx-layer'); if (!a || !b || !layer) return;
  const icon = document.createElement('img'); icon.className = 'fx-ally-icon'; icon.src = '/assets/ui/ally_icon.png'; icon.alt = '';
  layer.appendChild(icon);
  const dx = b.x - a.x, dy = b.y - a.y, mx = a.x + dx * 0.5, my = a.y + dy * 0.5 - Math.min(120, Math.abs(dx) * 0.22 + 42);
  const pos = (x, y, s, r) => `translate(${x - 30}px, ${y - 30}px) scale(${s}) rotate(${r}deg)`;
  icon.animate([
    { transform: pos(a.x, a.y, 0.34, -18), opacity: 0, filter: 'brightness(1.5)' },
    { transform: pos(mx, my, 1.28, 12), opacity: 1, offset: 0.56, filter: 'brightness(1.2)' },
    { transform: pos(b.x, b.y, 0.98, 0), opacity: 1, filter: 'brightness(1)' },
  ], { duration: 720, easing: 'cubic-bezier(.22,.8,.25,1)', fill: 'forwards' });
  floatText(layer, a.x, a.y - 46, '发起搭伙邀请', 'fx-callout ally', 760, 26);
  spawnRing(layer, a.x, a.y, 56, '#ffe38a', 520);
  for (let i = 0; i < 3; i++) { await wait(135); if (app.game !== g) { icon.remove(); return; } spawnRing(layer, a.x + dx * (i + 1) * 0.22, a.y + dy * (i + 1) * 0.22 - 22 * Math.sin((i + 1) * 0.9), 30 + i * 8, i === 2 ? '#ff9ecf' : '#fff2b0', 430); }
  await wait(Math.max(0, 720 - 405));
  if (app.game !== g) { icon.remove(); return; }
  spawnRing(layer, b.x, b.y, 74, '#ffe38a', 560); spawnBurst(layer, b.x, b.y, '#ffe7a0', 10, '♥', 78);
  icon.animate([{ opacity: 1 }, { opacity: 0, transform: pos(b.x, b.y, 1.16, 0) }], { duration: 190, fill: 'forwards' });
  await wait(190); icon.remove();
}
async function playAllianceBondFx(targetId, accepted) {
  const g = app.game; if (!g || app.view !== 'game') return;
  const a = seatCenter('C'), b = seatCenter(targetId), layer = $('#fx-layer'); if (!a || !b || !layer) return;
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) * 180 / Math.PI;
  const line = document.createElement('div'); line.className = 'fx-ally-link' + (accepted ? '' : ' rejected');
  line.style.left = `${a.x}px`; line.style.top = `${a.y}px`; line.style.width = `${len}px`; line.style.transform = `rotate(${ang}deg) scaleX(0)`;
  layer.appendChild(line);
  const s0 = `rotate(${ang}deg) scaleX(0)`, s1 = `rotate(${ang}deg) scaleX(1)`;
  line.animate([{ transform: s0, opacity: 0 }, { transform: s1, opacity: 1, offset: 0.55 }, { transform: s1, opacity: 1, offset: 0.8 }, { transform: s1, opacity: 0 }], { duration: accepted ? 1450 : 900, easing: 'cubic-bezier(.2,.75,.3,1)', fill: 'forwards' });
  spawnRing(layer, a.x, a.y, accepted ? 92 : 66, accepted ? '#ffe58c' : '#b7b8d0', 760);
  if (accepted) {
    spawnRing(layer, b.x, b.y, 104, '#ffa6d4', 780); spawnRing(layer, b.x, b.y, 132, '#ffe58c', 880);
    spawnBurst(layer, b.x, b.y, '#ffd3ea', 11, '♥', 102); spawnBurst(layer, a.x, a.y, '#fff0b0', 9, '✦', 86);
    spawnBurst(layer, (a.x + b.x) / 2, (a.y + b.y) / 2, '#ffe58c', 14, '♥', 138);
    floatText(layer, b.x, b.y - 56, '♥ 搭伙成功 ♥', 'fx-callout ally', 1180, 34);
  } else {
    floatText(layer, b.x, b.y - 48, '搭伙未接受', 'fx-callout ally rejected', 900, 24);
  }
  await wait(accepted ? 930 : 700); line.remove();
}
async function requestAlliance(targetId) {
  const g = app.game; if (!g || g.over || app.allianceBusy) return;
  const target = g.byId[targetId]; const human = g.human;
  if (!target?.alive || target.isHuman) { toast('无法向该角色发出邀请'); return; }
  if (!human.alive) { toast('你已经离场，不能再搭伙'); return; }
  const current = g.partnerOf(human);
  if (current && current.id === targetId) { app.ui.modal = { type: 'ally' }; renderModal(); return; }
  app.allianceBusy = targetId; app.ui.modal = null;
  if (app.view === 'game') renderGame(); updateThinking();
  const inviteFx = app.view === 'game' ? playAllianceInviteFx(targetId).catch(() => {}) : Promise.resolve();
  let decision;
  try { [decision] = await Promise.all([app.ai.decideAlliance(target.heroId, g, human), inviteFx]); }
  catch (e) { decision = { accept: false, reply: '……让我再想想。' }; await inviteFx; }
  if (app.game !== g) return;
  app.allianceBusy = null;
  g.addMessage(target, decision.reply || (decision.accept ? '好，那就试试看吧。' : '现在还不是时候。'), 'talk');
  if (decision.accept) {
    if (human.allianceId) g.breakAlliance(human.id, true);
    if (target.allianceId) g.breakAlliance(target.id, true);
    g.formAlliance(human.id, target.id, '接受邀请');
    if (app.view === 'game') renderGame();
    await playAllianceBondFx(targetId, true).catch(() => {});
    toast(`与${target.name}搭伙成功，获得【搭伙技•${g.allySkillName(human.allySkillId)}】`);
  } else {
    await playAllianceBondFx(targetId, false).catch(() => {});
    toast(`${target.name}拒绝了搭伙邀请`);
  }
  if (app.view === 'game') renderGame(); updateThinking();
}

// ============================================================ 发言 / 聊天
function resolveMentionedTargets(g, text) {
  const all = g.players.filter((p) => !p.isHuman);
  const byName = all.filter((p) => text.includes('@' + p.name) || (p.originalHeroId !== p.heroId && text.includes('@' + HEROES[p.originalHeroId].name)));
  const uniq = [...new Map(byName.map((p) => [p.id, p])).values()];
  if (uniq.length) return uniq;
  const cur = g.current;
  if (cur && !cur.isHuman) return [cur];
  return [];
}
// 聊天框 @ 指定角色：输入 @ 或 @名字前缀时弹出本局 AI 角色候选，点击/回车插入。
function hideMentionPop() {
  const pop = $('#mention-pop'); if (pop) { pop.classList.add('hidden'); pop.innerHTML = ''; }
  if (app.ui.mention) app.ui.mention = null;
}
function updateMentionPop() {
  const g = app.game, input = $('#chat-input'), pop = $('#mention-pop'); if (!g || !input || !pop || app.view !== 'game') { hideMentionPop(); return; }
  const pos = input.selectionStart ?? input.value.length;
  const m = input.value.slice(0, pos).match(/(?:^|\s)@([^\s@]{0,12})$/);
  if (!m) { hideMentionPop(); return; }
  const query = m[1] || '';
  const candidates = g.alivePlayers.filter((p) => !p.isHuman && (!query || p.name.startsWith(query) || p.name.includes(query)));
  candidates.sort((a, b) => Number(b.name.startsWith(query)) - Number(a.name.startsWith(query)));
  if (!candidates.length) { hideMentionPop(); return; }
  let st = app.ui.mention;
  if (!st || st.query !== query || st.pos !== pos) { st = app.ui.mention = { query, pos, items: candidates.map((p) => p.id), index: 0 }; }
  st.index = Math.max(0, Math.min(candidates.length - 1, st.index || 0));
  pop.innerHTML = `<div class="mention-title">选择要 @ 的角色 <small>被点名的人会回答你</small></div>${candidates.map((p, i) => {
    const official = OFFICIAL_COLLECTION.heroes.find((x) => x.id === p.heroId); const skill = official?.skills?.[0]?.name || HEROES[p.heroId]?.skills?.[0]?.[0] || '角色';
    return `<button type="button" class="mention-item ${i === st.index ? 'active' : ''}" data-action="mention-pick" data-name="${esc(p.name)}" role="option" aria-selected="${i === st.index}"><img src="/assets/heroes/${p.heroId === 'trailblazer' ? 'trailblazer_female' : p.heroId}.png" alt=""><b>@${esc(p.name)}</b><small>${esc(skill)}</small></button>`;
  }).join('')}`;
  pop.classList.remove('hidden');
}
function pickMention(name) {
  const input = $('#chat-input'); if (!input) return;
  const pos = input.selectionStart ?? input.value.length; const before = input.value.slice(0, pos);
  const m = before.match(/@([^\s@]*)$/); const insert = `@${name} `;
  if (m) input.value = before.slice(0, pos - m[0].length) + insert + input.value.slice(pos).replace(/^\s+/, '');
  else input.value = before + insert + input.value.slice(pos);
  const cp = (m ? pos - m[0].length : pos) + insert.length;
  input.focus(); input.setSelectionRange(cp, cp); app.chatDraft = input.value; hideMentionPop();
}
async function sendChat(presetText = null) {
  const g = app.game; if (!g || g.over) { toast('对局已结束，不能再发言'); return; }
  const input = $('#chat-input'); if (!input) return;
  const text = String(presetText ?? input.value).trim().slice(0, 140);
  if (!text) return;
  hideMentionPop();
  if (presetText == null) input.value = '';
  const msg = g.addMessage('C', text, 'chat');
  let targets = resolveMentionedTargets(g, text);
  if (!targets.length) {
    // 没有点名且不是 AI 回合：让一位还活着的 AI 随意接一句（有 API 时由模型决定内容）
    const alive = g.alivePlayers.filter((p) => !p.isHuman);
    if (alive.length && text.length >= 6) targets = [alive[Math.floor(Math.random() * alive.length)]];
  }
  if (!targets.length) return;
  for (const t of targets) app.typing.add(t.id);
  updateTyping(); updateThinking();
  const context = {
    human_message: text, recent_chat: g.messages.slice(-10).map((m) => `${m.name}：${m.text}`),
    table: g.players.map((p) => ({ id: p.id, name: p.name, hero: heroName(p.heroId), hp: p.hp, max_hp: p.maxHp, alive: p.alive, is_human: p.isHuman })),
    current_player: g.current?.name, round: g.roundCount,
  };
  await Promise.all(targets.map(async (t) => {
    let reply = '';
    try { reply = await app.ai.generateChatReply(t.heroId, '开拓者', { ...context, you_are: t.name, your_persona: HEROES[t.heroId]?.persona }); }
    catch (e) { reply = ''; }
    if (app.game !== g) return;
    app.typing.delete(t.id);
    if (!reply) {
      const pool = FALLBACK_REPLIES[t.heroId] || FALLBACK_REPLIES.sparkle;
      reply = pool[Math.floor(Math.random() * pool.length)];
    }
    g.addMessage(t, reply, 'talk');
    updateTyping(); updateThinking();
  }));
  if (app.game === g) { updateTyping(); updateThinking(); }
}

// 指认阶段的现场发言：只有接入 LLM 时显示；回复只属于当前指认阶段，不推进对局。
async function sendIdentifyChat() {
  const g = app.game, ask = g?.pendingAsk;
  if (!g || !ask || ask.type !== 'identify' || ask.playerId !== 'C' || !app.ai?.hasLLM()) return;
  const st = ensureIdentifyChatState(ask, g);
  if (st.sending) return;
  const target = g.byId[st.targetId]; if (!target) return;
  const input = $('#identify-chat-input');
  const text = String(input?.value ?? st.draft).trim().slice(0, 140);
  if (!text) return;
  const refocus = !app.mobileUi || document.activeElement?.id === 'identify-chat-input';
  st.draft = ''; st.sending = true;
  g.addMessage('C', text, 'chat', { phase: 'identify' });
  app.typing.add(target.id); updateTyping();
  let reply = '';
  try { reply = await app.ai.generateIdentifyReply(target, g, text); } catch (e) { reply = ''; }
  app.typing.delete(target.id);
  if (app.game !== g || g.pendingAsk?.requestId !== ask.requestId || app.ui.identifyChat !== st) { updateTyping(); updateThinking(); return; }
  if (!reply) reply = (FALLBACK_REPLIES[target.heroId] || FALLBACK_REPLIES.sparkle)[Math.floor(Math.random() * 3)];
  st.sending = false;
  updateTyping(); updateThinking();
  g.addMessage(target, reply, 'talk', { phase: 'identify' });
  if (refocus) requestAnimationFrame(() => {
    if (app.game !== g || app.ui.identifyChat !== st || g.pendingAsk?.requestId !== ask.requestId) return;
    const el = $('#identify-chat-input'); if (!el || el.disabled) return;
    el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch {}
  });
}

// ============================================================ 开始 / 结束 / 重开
function killCurrentGame() {
  const g = app.game; if (!g) return;
  clearTimeout(app.cooldownTimer); app.cooldownTimer = null;
  app.token++;
  try { if (g.pendingAsk) { const pa = g.pendingAsk; g.pendingAsk = null; pa.resolve({ type: 'end' }); } } catch {}
  g.over = true; g.running = false;
  app.game = null; app.thinkingText = ''; app.typing.clear(); app.allianceBusy = null; app.openingBusy = false; app.dealing = null; app.ui.targetMode = null; app.ui.modal = null; app.ui.identifyChat = null;
}
const bot = {
  async respond(p, req, g) {
    if (req.type === 'play') {
      const decisionStart = performance.now();
      const pace = app.aiPlayPaceMs;
      const targetGap = pace + (app.aiPaceJitter ? Math.round((Math.random() - 0.5) * 500) : 0);
      app.thinkingText = `${p.name}正在思考出牌…`; updateThinking();
      let d;
      try { d = await app.ai.decidePlay(p, req.options, g); }
      catch (e) { d = { option: localRespond(p, req, g), say: '', source: 'local', error: e.message }; }
      if (app.game !== g) return { type: 'end' };
      const opt = d.option && req.options.find((o) => o.id === d.option.id);
      const chosen = opt || req.options.find((o) => o.type === 'end') || { type: 'end' };
      // 结束回合不拖节奏；真正要打牌 / 发动技能时，才把这一手与上一手之间拉开到约 4.4 秒
      if (chosen.type !== 'end' && pace > 0) {
        const minWait = pace >= 2000 ? 900 : 0; // LLM 很慢时仍留一点呼吸时间；本地策略则补足到目标间隔
        const remain = Math.max(minWait, targetGap - (performance.now() - decisionStart));
        if (remain > 0) await wait(remain);
        if (app.game !== g) return { type: 'end' };
      }
      if (d.say) g.addMessage(p, d.say, 'talk');
      app.thinkingText = ''; updateThinking();
      return chosen;
    }
    return localRespond(p, req, g);
  },
};
// 开局发牌过程：牌背从牌堆依次飞向 A→B→C→D→E→F，共 4 轮 24 张；发完前不启动首回合。
function spawnDealCard(seatId, token, index) {
  const layer = $('#fx-layer'), deckEl = $('.deck-badge'); if (!layer || !deckEl) return;
  const target = seatCenter(seatId), dr = deckEl.getBoundingClientRect(); if (!target) return;
  const sx = dr.left + dr.width / 2, sy = dr.top + dr.height / 2, tx = target.x, ty = target.y;
  const dx = tx - sx, dy = ty - sy, dist = Math.hypot(dx, dy);
  const mx = sx + dx * 0.52, my = sy + dy * 0.52 - Math.min(105, dist * 0.17 + 26);
  const w = 46, h = 66, rot = (index % 2 ? 1 : -1) * (8 + (index % 3) * 3);
  const img = document.createElement('img'); img.className = 'fx-deal-card'; img.src = '/assets/ui/card_back.png'; img.alt = ''; img.draggable = false;
  layer.appendChild(img);
  const at = (x, y, s, r, extra = 0) => `translate(${x - w / 2}px, ${y - h / 2 - extra}px) scale(${s}) rotate(${r}deg)`;
  img.animate([
    { transform: at(sx, sy, 0.34, -rot - 12), opacity: 0.25, filter: 'brightness(1.35)' },
    { transform: at(mx, my, 1.08, rot), opacity: 1, offset: 0.52, filter: 'brightness(1.15)' },
    { transform: at(tx, ty, 0.86, 0), opacity: 1, offset: 0.92, filter: 'brightness(1)' },
    { transform: at(tx, ty, 0.72, 0, 3), opacity: 0, filter: 'brightness(1)' },
  ], { duration: 330, easing: 'cubic-bezier(.2,.72,.25,1)', fill: 'forwards' });
  setTimeout(() => { img.remove(); if (token === app.token) spawnRing(layer, tx, ty, 34, '#ffe9a8', 260); }, 316);
}
async function playDealAnimation(g, token) {
  const seats = ['A', 'B', 'C', 'D', 'E', 'F'];
  const pace = Math.max(0, app.dealPaceMs ?? 125);
  await wait(360);
  if (app.game !== g || token !== app.token) return false;
  let index = 0;
  for (let round = 0; round < 4; round++) {
    for (const seatId of seats) {
      if (app.game !== g || token !== app.token) return false;
      app.dealing.counts[seatId] = (app.dealing.counts[seatId] || 0) + 1;
      app.dealing.deckLeft = Math.max(0, app.dealing.deckLeft - 1);
      app.dealing.dealt++;
      if (seatId === 'C') app.dealing.humanNew = true;
      renderGame();
      spawnDealCard(seatId, token, index++);
      await wait(pace);
    }
  }
  await wait(360);
  if (app.game !== g || token !== app.token) return false;
  return true;
}
async function startGame() {
  if (app.selectedHeroes.length !== 5) { toast('请先选满 5 位伙伴'); return; }
  if (app.boxKinds.length !== 3) { toast('妙妙盒需要选择 3 张牌'); return; }
  killCurrentGame();
  const token = ++app.token; app.resultShown = false; app.humanWin = false;
  app.ui.modal = null; app.ui.targetMode = null; app.ui.discardSelected = []; app.ui.discardAskId = null;
  resetFxState();
  persistSelection();
  const seed = Math.floor(Math.random() * 0xffffffff) >>> 0; app.seed = seed;
  const g = new Game({
    aiHeroIds: [...app.selectedHeroes], boxKinds: [...app.boxKinds], seed, bot, humanName: '开拓者',
    hooks: {
      onRoundStart: async (game, round) => {
        if (app.game !== game) return;
        // 第 2~6 轮：若有多名未搭伙的 AI，偶尔自行组队
        if (round >= 2 && round <= 6 && Math.random() < 0.62) {
          const unpaired = game.alivePlayers.filter((p) => !p.isHuman && !p.allianceId && !game.isDisguisedImmune(p));
          if (unpaired.length >= 2) {
            const a = unpaired[Math.floor(Math.random() * unpaired.length)];
            const others = unpaired.filter((x) => x.id !== a.id);
            const b = others[Math.floor(Math.random() * others.length)];
            // 不让同一个角色在同轮内被连续邀请两次
            if (a && b) {
              game.formAlliance(a.id, b.id, `第${round}轮`);
              const line = ALLY_FORM_LINES[a.heroId] || '要不要搭个伙？这局我们一起走。';
              game.addMessage(a, line, 'talk');
            }
          }
        }
      },
      onGameEnd: async (game) => {
        if (app.game !== game) return;
        app.humanWin = game.winnerIds.includes('C');
        app.ui.modal = { type: 'result' }; app.ui.targetMode = null; app.resultShown = true;
        renderGame(); renderModal();
      },
    },
  });
  app.game = g; app.ai.setGame(g);
  g.onUpdate = (game) => {
    if (app.game !== game || app.view !== 'game') { updateThinking(); return; }
    // 先收集动效提示再渲染：这样新打出的牌会先播放动画，响应弹窗在动画结束后才出现
    collectFx(game);
    renderGame();
  };
  app.openingBusy = true;
  app.dealing = { active: true, counts: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 }, deckLeft: 148, dealt: 0, humanNew: false };
  showView('game');
  // 开场白请求与发牌并行；发牌结束前绝不启动首回合。
  const aiPlayers = g.players.filter((p) => !p.isHuman);
  const openersPromise = (async () => {
    try {
      if (app.ai.hasLLM()) return await Promise.all(aiPlayers.map(async (p) => ({ p, text: await app.ai.generateOpening(p.heroId, g) })));
      return aiPlayers.map((p) => ({ p, text: '' }));
    } catch { return aiPlayers.map((p) => ({ p, text: '' })); }
  })();
  const dealt = await playDealAnimation(g, token);
  if (app.game !== g || token !== app.token) return;
  if (!dealt) return;
  app.dealing = null;
  renderGame();
  const openers = await openersPromise;
  if (app.game !== g || token !== app.token) return;
  app.openingBusy = false;
  // 本地开场白从 ai.js 取不到时，这里直接用对象生成
  for (const o of openers) {
    let text = o.text;
    if (!text) text = fallbackOpening(o.p.heroId);
    if (text) g.addMessage(o.p, text, 'talk');
  }
  renderGame();
  g.run().catch((err) => {
    console.error('game run error', err);
    if (app.game === g) {
      g.log(`对局推进出现异常：${err.message}`, 'system');
      g.over = true; app.thinkingText = ''; renderGame(); toast('对局推进异常：' + err.message, 4200);
    }
  });
}
const LOCAL_OPENERS = {
  firefly: '开拓者，这局和我一起吧。点心和手牌，我都愿意和你分享。', aventurine: '朋友，要不要和我押同一注？风险越大，回报才越有意思。',
  danheng: '我会看着局面。需要的时候，说一声。', silverwolf: '这局就当排位打。谁动我手牌，我可要读档重来了。',
  blade: '……开始吧。', kafka: '难得与你同桌呢。要不要来我这边？我会好好“引导”你的。',
  march7th: '开拓者！这局咱们必须搭伙，谁反对我就先拍谁！', yaoguang: '牌局如棋，落子之前先看三步。开拓者，可愿与我对坐同谋？',
  sunday: '愿这场小小牌局也有秩序可循。开拓者，我们可以彼此照应。', huohua: '家人们！火花花今天也开播啦！要不要和主播组个车队一起上分？',
  guiji: '多可爱的牌局，多脆弱的点心。小家伙，尽情取悦我吧。', sparkle: '要不要陪我演一出好戏？别担心，剧本随时可以改哦。', evernight: '夜色还长……这一局，我会看着你。',
};
function fallbackOpening(heroId) { return LOCAL_OPENERS[heroId] || '要不要和我搭个伙？'; }
function leaveToHome() {
  killCurrentGame(); resetFxState(); showView('home');
}

// ============================================================ 动作分发
async function handleAction(action, el) {
  const g = app.game;
  switch (action) {
    case 'go-pick': showView('pick'); break;
    case 'go-home': case 'result-home': leaveToHome(); break;
    case 'roster-toggle': {
      const id = el.dataset.hero; const i = app.selectedHeroes.indexOf(id);
      if (i >= 0) app.selectedHeroes.splice(i, 1);
      else if (app.selectedHeroes.length >= 5) { toast('最多邀请 5 位伙伴，先移除一位再选'); break; }
      else app.selectedHeroes.push(id);
      persistSelection(); renderRoster(); break;
    }
    case 'remove-invited': case 'slot-remove': { const id = el.dataset.hero; app.selectedHeroes = app.selectedHeroes.filter((h) => h !== id); persistSelection(); renderRoster(); break; }
    case 'fill-random': {
      const rest = shuffle(PARTNER_LIST.filter((h) => !app.selectedHeroes.includes(h)));
      while (app.selectedHeroes.length < 5) app.selectedHeroes.push(rest.shift());
      persistSelection(); renderRoster(); break;
    }
    case 'open-box': {
      if (app.view === 'pick') { app.ui.pickBoxSelected = [...app.boxKinds]; app.ui.modal = { type: 'pickbox' }; renderModal(); }
      else { if (!g) break; app.ui.modal = { type: 'box' }; renderModal(); }
      break;
    }
    case 'pickbox-toggle': {
      const k = el.dataset.kind; const sel = app.ui.pickBoxSelected; const i = sel.indexOf(k);
      if (i >= 0) sel.splice(i, 1);
      else if (sel.length >= 3) { toast('妙妙盒只能选择 3 张牌'); break; }
      else sel.push(k);
      renderModal(); break;
    }
    case 'pickbox-confirm': {
      if (app.ui.pickBoxSelected.length !== 3) { toast('请选择刚好 3 张牌'); break; }
      app.boxKinds = [...app.ui.pickBoxSelected]; persistSelection(); app.ui.modal = null; renderAll(); toast('妙妙盒已调整：' + app.boxKinds.map(cardName).join(' / ')); break;
    }
    case 'start-game': await startGame(); break;
    case 'open-rules': app.ui.modal = { type: 'rules', tab: el?.dataset?.tab || 'rules' }; renderModal(); break;
    case 'rules-tab': if (app.ui.modal?.type === 'rules') { app.ui.modal.tab = el.dataset.tab; renderModal(); } break;
    case 'collection-hero': if (app.ui.modal?.type === 'rules') { app.ui.collectionHero = el.dataset.hero; renderModal(); } break;
    case 'collection-card': if (app.ui.modal?.type === 'rules') { app.ui.collectionCard = el.dataset.kind; renderModal(); } break;
    case 'open-settings': app.ui.settingsTest = null; app.ui.settingsTesting = false; app.ui.modal = { type: 'settings' }; renderModal(); break;
    case 'close-modal': closeModal(); break;
    case 'settings-test': await testSettings(); break;
    case 'settings-save': {
      const s = readSettingsForm(); app.ai.updateSettings(s); app.ui.modal = null; app.ui.settingsTest = null; app.ui.settingsTesting = false;
      updateBadges(); updateThinking(); if (app.view === 'game') renderGame(); else renderAll(); toast(`设置已保存 · 当前：${app.ai.statusText()}`); break;
    }
    case 'reset-settings': {
      const s = { ...DEFAULT_SETTINGS }; if (app.ai.serverConfig?.hasServerKey) s.useServer = true;
      app.ai.updateSettings(s); app.ui.settingsTest = null; updateBadges(); renderModal(); updateThinking(); toast('已恢复默认 API 设置'); break;
    }
    case 'open-ally': app.ui.modal = { type: 'ally' }; renderModal(); break;
    case 'invite-ally': await requestAlliance(el.dataset.target); break;
    case 'break-ally': {
      if (!g) break; if (!g.human.allianceId) { toast('当前没有搭伙'); break; }
      const partner = g.partnerOf(g.human);
      g.breakAlliance('C', false); app.ui.modal = null; renderGame(); toast(`已与${partner?.name || '搭子'}解除搭伙`); break;
    }
    case 'end-turn': endTurn(); break;
    case 'decision-pass': {
      const ask = findPendingHuman(); if (!ask || !isDecisionAsk(ask) || !g) break;
      const p = (ask.options || []).find((o) => o.type === 'pass') || { type: 'pass' };
      app.ui.decision = null; g.resolveAsk(p); break;
    }
    case 'decision-pick': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'selective' || !g) break;
      const opt = (ask.options || [])[Number(el.dataset.optionIndex)]; if (!opt) break;
      app.ui.decision = null; g.resolveAsk(opt); break;
    }
    case 'identify-pick': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'identify') break;
      if (!(ask.options || []).some((o) => o.targetId === el.dataset.target)) break;
      app.ui.identifyChoice = el.dataset.target; renderModal(); break;
    }
    case 'identify-confirm': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'identify' || !g) break;
      const opt = (ask.options || []).find((o) => o.targetId === app.ui.identifyChoice); if (!opt) break;
      app.ui.identifyChoice = null; app.ui.identifyAskId = null; app.ui.identifyChat = null; g.resolveAsk(opt); break;
    }
    case 'identify-chat-target': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'identify' || !g) break;
      const st = ensureIdentifyChatState(ask, g); if (st.sending) break;
      if (!g.alivePlayers.some((p) => p.id === el.dataset.target && !p.isHuman)) break;
      st.targetId = el.dataset.target; renderModal();
      if (!app.mobileUi) { const inp = $('#identify-chat-input'); if (inp && !inp.disabled) inp.focus(); }
      break;
    }
    case 'identify-chat-send': await sendIdentifyChat(); break;
    case 'decision-pay-card': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'pay_discard' || !g) break;
      const opt = (ask.options || []).find((o) => o.cardId === el.dataset.uid); if (!opt) break;
      app.ui.decision = null; g.resolveAsk(opt); break;
    }
    case 'decision-pick-card': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'multi_extra' || !g) break;
      const st = app.ui.decision; const uid = el.dataset.uid; if (!st || st.askId !== ask.requestId) break;
      st.cardUid = uid;
      const first = (ask.options || []).find((o) => o.type === 'multi' && o.cardId === uid);
      st.targetId = first?.targetId || null;
      renderGame(); break;
    }
    case 'decision-pick-target': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'multi_extra' || !g) break;
      const st = app.ui.decision; if (!st || st.askId !== ask.requestId) break;
      st.targetId = el.dataset.target; renderGame(); break;
    }
    case 'decision-card': {
      const ask = findPendingHuman(); if (!ask || !isDecisionAsk(ask) || !g) break;
      app.ui.decision = { askId: ask.requestId, open: true, optIndex: Number(el.dataset.optIndex) };
      renderDecisionBar(g); break;
    }
    case 'decision-confirm': {
      const ask = findPendingHuman(); if (!ask || !isDecisionAsk(ask) || !g) break;
      if (ask.type === 'multi_extra') {
        const availMulti = (ask.options || []).filter((o) => o.type === 'multi');
        if (!availMulti.length) break;
        let st = app.ui.decision;
        if (!st || st.askId !== ask.requestId) st = app.ui.decision = { askId: ask.requestId, open: false, cardUid: null, targetId: null };
        if (!st.open) {
          st.open = true;
          if (!st.cardUid) st.cardUid = availMulti[0].cardId;
          const tops = availMulti.filter((o) => o.cardId === st.cardUid);
          if (!tops.some((o) => o.targetId === st.targetId)) st.targetId = tops[0]?.targetId || null;
          renderGame(); break;
        }
        const sel = availMulti.find((o) => o.cardId === st.cardUid && o.targetId === st.targetId);
        if (sel) { app.ui.decision = null; g.resolveAsk(sel); }
        else renderDecisionBar(g);
        break;
      }
      const avail = (ask.options || []).map((o, i) => ({ o, i })).filter(({ o }) => o.type !== 'pass');
      if (!avail.length) break;
      if (avail.length === 1) { const chosen = avail[0].o; app.ui.decision = null; g.resolveAsk(chosen); break; }
      let st = app.ui.decision;
      if (!st || st.askId !== ask.requestId) st = app.ui.decision = { askId: ask.requestId, open: false, optIndex: avail[0].i };
      if (!st.open) { st.open = true; if (!avail.some(({ i }) => i === st.optIndex)) st.optIndex = avail[0].i; renderDecisionBar(g); break; }
      const sel = avail.find(({ i }) => i === st.optIndex); if (!sel) { st.optIndex = avail[0].i; renderDecisionBar(g); break; }
      app.ui.decision = null; g.resolveAsk(sel.o); break;
    }
    case 'cancel-target': app.ui.targetMode = null; renderGame(); break;
    case 'resolve-option': {
      const ask = findPendingHuman(); const idx = Number(el.dataset.index);
      if (!ask || !ask.options || ask.requestId !== el.dataset.askId) { renderModal(); break; }
      const opt = ask.options[idx]; if (!opt) break;
      app.ui.targetMode = null; g.resolveAsk(opt); break;
    }
    case 'discard-toggle': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'discard') break;
      const uid = el.dataset.uid; const sel = app.ui.discardSelected;
      const i = sel.indexOf(uid); if (i >= 0) sel.splice(i, 1); else if (sel.length < ask.count) sel.push(uid); else { toast(`只需弃置 ${ask.count} 张手牌`); break; }
      renderModal(); break;
    }
    case 'discard-confirm': {
      const ask = findPendingHuman(); if (!ask || ask.type !== 'discard' || ask.requestId !== el.dataset.askId) break;
      if (app.ui.discardSelected.length !== ask.count) { toast(`请选择 ${ask.count} 张手牌`); break; }
      const ids = [...app.ui.discardSelected]; app.ui.discardSelected = []; g.resolveAsk({ type: 'discard', cardIds: ids }); break;
    }
    case 'use-box-card': onBoxCardClick(el.dataset.uid); break;
    case 'mention-pick': pickMention(el.dataset.name); break;
    case 'quick': await sendChat(el.dataset.quick); break;
    case 'send-chat': await sendChat(); break;
    case 'toggle-mobile-chat': {
      if (!app.mobileUi) break;
      const open = document.body.classList.toggle('mobile-chat-open');
      const mb = $('#btn-mobile-chat'); if (mb) mb.textContent = open ? '收起聊天' : '聊天';
      hideSeatSkillTip();
      if (open) setTimeout(() => { const list = $('#review-list'); if (list) list.scrollTop = list.scrollHeight; }, 30);
      break;
    }
    case 'abandon-game': app.ui.modal = { type: 'confirm-abandon' }; renderModal(); break;
    case 'confirm-abandon': leaveToHome(); break;
    case 'result-again': app.ui.modal = null; await startGame(); break;
    default: break;
  }
}

// ============================================================ 事件绑定
function bindEvents() {
  document.addEventListener('click', (e) => {
    const act = e.target.closest('[data-action]');
    if (act) { e.preventDefault(); handleAction(act.dataset.action, act); return; }
    const hand = e.target.closest('[data-hand-uid]');
    if (hand) { onHandCardClick(hand.dataset.handUid); return; }
    const seat = e.target.closest('[data-seat-click]');
    if (seat) { onSeatClick(seat.dataset.seat); return; }
    if (!e.target.closest?.('#mention-pop') && e.target.id !== 'chat-input') hideMentionPop();
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'chat-input') { app.chatDraft = e.target.value; updateMentionPop(); }
    else if (e.target.id === 'identify-chat-input') {
      const st = app.ui.identifyChat;
      if (st) {
        st.draft = e.target.value;
        const btn = document.querySelector('.identify-chat-send');
        if (btn) btn.disabled = st.sending || !st.draft.trim();
      }
    }
  });
  document.addEventListener('click', (e) => { if (e.target.id === 'chat-input') updateMentionPop(); });
  document.addEventListener('mouseover', (e) => {
    if (app.view !== 'game' || app.ui.modal) return;
    const seat = e.target.closest?.('.seat[data-seat-click]');
    if (isChoosingTarget()) { hideSeatSkillTip(); return; }
    if (seat) showSeatSkillTip(seat);
  });
  document.addEventListener('mouseout', (e) => {
    const seat = e.target.closest?.('.seat[data-seat-click]');
    if (seat && !seat.contains(e.relatedTarget)) hideSeatSkillTip();
  });
  window.addEventListener('resize', layoutAllStages);
  window.addEventListener('orientationchange', () => { layoutAllStages(); setTimeout(layoutAllStages, 180); setTimeout(layoutAllStages, 520); });
  window.visualViewport?.addEventListener('resize', layoutAllStages);
  document.addEventListener('keydown', (e) => {
    if (document.activeElement?.id === 'identify-chat-input') {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendIdentifyChat(); return; }
    }
    if (document.activeElement?.id === 'chat-input') {
      const pop = $('#mention-pop'); const st = app.ui.mention;
      if (pop && !pop.classList.contains('hidden') && st) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = st.items.length; st.index = (st.index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; updateMentionPop(); return; }
        if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); const target = app.game?.byId[st.items[st.index]]; if (target) pickMention(target.name); return; }
        if (e.key === 'Escape') { e.preventDefault(); hideMentionPop(); return; }
      }
      if (e.key === 'Enter') { e.preventDefault(); sendChat(); return; }
    }
    if (e.key === 'Escape') {
      if (app.ui.targetMode) { app.ui.targetMode = null; renderGame(); }
      else if (app.ui.modal && app.ui.modal.type !== 'result') closeModal();
    }
  });
  // 对话回顾：用户向上翻阅时不要强行拉到底部（下一次新消息时若已回到底部会自动恢复）
}

// ============================================================ 启动
async function boot() {
  loadLocalSelection();
  // 默认 4.4 秒左右出一张牌；?pace=NNN 可覆盖（自动化测试用，正常游玩不需要带参数）
  try {
    const qp = new URLSearchParams(location.search).get('pace');
    if (qp !== null && qp !== '' && Number.isFinite(Number(qp))) { app.aiPlayPaceMs = Math.max(0, Math.min(15000, Number(qp))); app.aiPaceJitter = false; }
  } catch {}
  app.ai = new AIService(null);
  app.ai.onStatus = () => updateThinking();
  try {
    const resp = await fetch('/api/config'); const cfg = await resp.json(); app.ai.serverConfig = cfg;
    const hadSaved = !!localStorage.getItem(LS_AI);
    if (cfg.hasServerKey && !hadSaved) { app.ai.updateSettings({ ...app.ai.settings, useServer: true, baseUrl: cfg.baseUrl || app.ai.settings.baseUrl, model: cfg.model || app.ai.settings.model }); }
  } catch (e) { /* 静态打开时没有 /api/config，也不影响 */ }
  bindEvents();
  renderPick(); updateBadges(); updateTyping(); layoutAllStages(); showView('home');
  // 如果上一次会话留下了 AI 输入，恢复提示
  if (app.chatDraft) { const inp = $('#chat-input'); if (inp) inp.value = app.chatDraft; }
}
boot();
// 便于本地排查与自动化测试（不参与游戏逻辑）
window.__trainParty = app;
