// 列车贪吃派对 · 本地复刻版 —— 规则引擎（浏览器 / Node 均可运行）
import { CARD_DEFS, DECK_RECIPE, BOX_POOL, HEROES, PARTNER_LIST, EXTRA_POOL, PLAYER_IDS, HUMAN_ID, cardName, heroName } from './data.js';

let UID = 0;
export const nextUid = (prefix = 'c') => `${prefix}${++UID}`;
// 规则层硬间隔：任意一次主动出牌 / 主动技能开始后，3 秒内不得进行下一次主动操作。
// 人类、本地策略、LLM 对手全部走 executeAction，因此都受这一条约束；响应牌不另计。
export const PLAY_INTERVAL_MS = 3000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class Game {
  constructor(opts = {}) {
    this.seed = (opts.seed ?? Date.now()) >>> 0;
    this.rng = mulberry32(this.seed);
    this.rand = () => this.rng();
    this.onUpdate = opts.onUpdate || null;
    this.bot = opts.bot || null;
    this.hooks = opts.hooks || {};
    this.simulateHuman = !!opts.simulateHuman;
    this.paceMs = opts.paceMs ?? 0;
    this.playIntervalMs = opts.playIntervalMs ?? PLAY_INTERVAL_MS;
    this.lastActivePlayAt = 0;
    this.playLockedUntil = 0;
    this.humanId = HUMAN_ID;
    this.over = false;
    this.running = false;
    this.startedAt = Date.now();
    this.endedAt = null;
    this.roundCount = 1;
    this.turnCount = 0;
    this.currentId = null;
    this.phase = 'setup';
    this.finalDuel = false;
    this.rule = null;            // 星期日的【开始吟唱】
    this.drawBonusIds = new Set();
    this.pendingAsk = null;
    this.askSeq = 0;
    this.logSeq = 0;
    this.logs = [];
    this.messages = [];
    this.winnerIds = [];
    this.result = null;
    this.lastEvent = null;
    this.fx = [];                // 界面动效提示（纯数据，不影响规则；由 app.js 消费）
    this.fxSeq = 0;
    this.hookState = {};
    this.turnFlags = {};

    // 组装 6 人：A、B、C(你)、D、E、F。你固定在 C 位（与录制画面一致）。
    const chosen = [...new Set((opts.aiHeroIds || []).filter((h) => PARTNER_LIST.includes(h)))].slice(0, 5);
    const fillerPool = shuffle([...PARTNER_LIST, ...EXTRA_POOL].filter((h) => !chosen.includes(h)), this.rng);
    while (chosen.length < 5) chosen.push(fillerPool.shift() || 'firefly');
    const seatHeroes = [chosen[0], chosen[1], 'trailblazer', chosen[2], chosen[3], chosen[4]];
    this.players = PLAYER_IDS.map((id, seat) => {
      const heroId = seatHeroes[seat];
      const hd = HEROES[heroId];
      const p = {
        id, seat, heroId, name: hd.name, isHuman: id === HUMAN_ID, maxHp: hd.maxHp, hp: hd.maxHp,
        alive: true, dying: false, hand: [], skillIds: [], allySkillId: null, allianceId: null,
        eatUsed: 0, unlimitedEat: false, damageDealtThisTurn: 0, skipPlay: [], nextDrawBonus: 0,
        flags: {}, statuses: {}, transformed: false, secretSparkle: false, sparkleRevealed: false,
        originalHeroId: heroId, introDone: false,
      };
      if (heroId === 'trailblazer') {
        p.skillIds = ['trailblazer.card_box', 'trailblazer.duel_damage_steal'];
        const boxKinds = (opts.boxKinds && opts.boxKinds.length ? opts.boxKinds : ['multi_eat', 'guard', 'cake']).slice(0, 3);
        p.cardBox = { capacity: 3, cards: boxKinds.map((k) => ({ uid: nextUid('b'), kind: k, color: CARD_DEFS[k].color })) };
      } else if (heroId === 'sparkle') {
        p.skillIds = ['sparkle.reveal_doll'];
      } else if (heroId === 'evernight') {
        p.skillIds = ['march7th.replay_card', 'march7th.rest', 'march7th.transform'];
        p.transformed = true; p.flags.transformed = true;
      } else {
        p.skillIds = hd.skills.map((_, i) => `${heroId}.skill${i + 1}`);
      }
      return p;
    });
    this.byId = Object.fromEntries(this.players.map((p) => [p.id, p]));

    // 牌堆
    this.deck = [];
    for (const [kind, count] of Object.entries(DECK_RECIPE)) {
      for (let i = 0; i < count; i++) this.deck.push({ uid: nextUid(), kind, color: CARD_DEFS[kind].color });
    }
    shuffle(this.deck, this.rng);
    this.discard = [];
    this.removed = [];

    // 初始手牌：每人 4 张
    for (const p of this.players) {
      for (let i = 0; i < 4; i++) p.hand.push(this.deck.pop());
    }
    this.openingDeckCount = this.deck.length; // 124

    // 爻光【上签在手】：全场摸牌 +1
    if (this.players.some((p) => p.heroId === 'yaoguang')) {
      this.drawBonusIds = new Set(this.players.map((p) => p.id));
    }
    // 火花【花火，整个花活】：随机顶替一名非火花的 AI，第 2 轮揭露前不会失去小点心
    if (this.players.some((p) => p.heroId === 'huohua')) {
      const cand = this.players.filter((p) => !p.isHuman && p.heroId !== 'huohua');
      if (cand.length) {
        const secret = cand[Math.floor(this.rng() * cand.length)];
        secret.secretSparkle = true;
        this.hookState.sparkleSecret = secret.id;
      }
    }
  }

  // ---------- 基础工具 ----------
  get human() { return this.byId[this.humanId]; }
  get alivePlayers() { return this.players.filter((p) => p.alive); }
  get current() { return this.byId[this.currentId]; }
  get playerCount() { return this.alivePlayers.length; }
  get deckCount() { return this.deck.length; }
  get eatLimit() { return 1 + (this.current?.flags?.bladePain ? 1 : 0); }
  get now() { return Date.now(); }

  notify() { try { this.onUpdate?.(this); } catch (e) { console.error('onUpdate', e); } }
  emit(type, data = {}) { this.lastEvent = { type, ...data, ts: this.now }; this.notify(); }
  pushFx(cue) {
    const entry = { id: ++this.fxSeq, ts: this.now, ...cue };
    this.fx.push(entry);
    if (this.fx.length > 240) this.fx.splice(0, this.fx.length - 240);
    return entry;
  }
  log(text, kind = 'system', extra = {}) {
    const entry = { id: ++this.logSeq, ts: this.now, kind, text, ...extra };
    this.logs.push(entry);
    if (this.logs.length > 300) this.logs.splice(0, this.logs.length - 300);
    return entry;
  }
  addMessage(speakerId, text, kind = 'talk', meta = {}) {
    if (!text || !String(text).trim()) return null;
    const p = typeof speakerId === 'string' ? this.byId[speakerId] : speakerId;
    const name = p ? p.name : (speakerId?.name || String(speakerId || '系统'));
    const msg = { id: nextUid('m'), ts: this.now, speakerId: p?.id || speakerId || 'system', name, text: String(text).trim(), kind, ...meta };
    this.messages.push(msg);
    if (this.messages.length > 160) this.messages.splice(0, this.messages.length - 160);
    this.log(`${name}：${msg.text}`, kind === 'system' ? 'system' : 'talk', { speakerId: msg.speakerId, message: true });
    this.notify();
    return msg;
  }
  addSystemMessage(text, kind = 'system') { return this.log(text, kind); }
  allySkillIdOf(p) {
    if (!p?.allianceId) return null;
    const ally = this.players.find((x) => x.allianceId === p.allianceId && x.id !== p.id && x.alive);
    return ally ? HEROES[ally.heroId]?.allySkillId || null : null;
  }
  partnerOf(p) {
    if (!p?.allianceId) return null;
    return this.players.find((x) => x.alive && x.allianceId === p.allianceId && x.id !== p.id) || null;
  }
  hasAlly(p, skillId) { return p?.allySkillId === skillId; }
  hasSnackHunter(p) { return p.heroId === 'firefly' || p.allySkillId === 'ally.firefly.snack_hunter'; }
  hasEmptyHandGuard(p) { return p.heroId === 'aventurine' || p.allySkillId === 'ally.aventurine.empty_hand_guard'; }
  hasDragonPeck(p) { return p.heroId === 'danheng' || p.allySkillId === 'ally.danheng.dragon_peck'; }
  hasTrickDraw(p) { return p.heroId === 'silverwolf' || p.allySkillId === 'ally.silverwolf.trick_draw'; }
  hasBladeLossDraw(p) { return p.heroId === 'blade' || p.allySkillId === 'ally.blade.hp_loss_draw'; }
  hasMarchRest(p) { return p.heroId === 'march7th' || p.allySkillId === 'ally.march_rest'; }
  hasYaoguangExtraDraw(p) { return p.allySkillId === 'ally.yaoguang.extra_draw'; }
  hasSundayExemption(p) { return p.allySkillId === 'ally.sunday.decree_exemption'; }
  hasHuohuaInsight(p) { return p.allySkillId === 'ally.huohua.trick_insight'; }
  hasKafkaEcho(p) { return p.allySkillId === 'ally.kafka.word_spirit_echo'; }
  isDisguisedImmune(p) { return !!(p.secretSparkle && !p.sparkleRevealed); }

  draw(p, n, reason = '') {
    let got = 0;
    for (let i = 0; i < n; i++) {
      if (this.deck.length === 0) {
        if (this.discard.length === 0) break;
        this.deck = shuffle(this.discard.splice(0), this.rng);
        this.log('牌堆已空，弃牌堆洗回牌堆。', 'system');
      }
      const c = this.deck.pop(); if (!c) break;
      p.hand.push(c); got++;
    }
    if (got) this.log(`${p.name}摸了${got}张牌${reason ? `（${reason}）` : ''}。`, 'draw', { playerId: p.id });
    return got;
  }
  removeCardFromHand(p, card) {
    const i = p.hand.findIndex((c) => c.uid === card.uid);
    if (i < 0) return null;
    return p.hand.splice(i, 1)[0];
  }
  discardCard(card) { this.discard.push(card); }
  randomCardOfKind(cards, kinds) {
    const m = cards.filter((c) => (Array.isArray(kinds) ? kinds.includes(c.kind) : c.kind === kinds));
    return m.length ? m[Math.floor(this.rng() * m.length)] : null;
  }
  randomChoose(arr) { return arr.length ? arr[Math.floor(this.rng() * arr.length)] : null; }
  // 响应时可用：手牌 + 妙妙盒中的牌（仅开拓者）
  responseCards(p, pred) {
    const arr = [];
    for (const c of p.hand) if (pred(c)) arr.push({ ...c, fromBox: false });
    if (p.cardBox?.cards) for (const c of p.cardBox.cards) if (pred(c)) arr.push({ ...c, fromBox: true });
    return arr;
  }
  consumeCard(p, uid) {
    let i = p.hand.findIndex((c) => c.uid === uid);
    if (i >= 0) { const c = p.hand.splice(i, 1)[0]; this.discard.push(c); return { kind: c.kind, fromBox: false }; }
    if (p.cardBox?.cards) {
      i = p.cardBox.cards.findIndex((c) => c.uid === uid);
      if (i >= 0) { const c = p.cardBox.cards.splice(i, 1)[0]; this.removed.push(c); return { kind: c.kind, fromBox: true }; }
    }
    return null;
  }
  nextAliveFrom(playerId) {
    const p = this.byId[playerId]; if (!p) return null;
    for (let i = 1; i <= 6; i++) { const q = this.players[(p.seat + i) % 6]; if (q.alive) return q; }
    return null;
  }
  addBoxCard(p, n = 1) {
    if (!p.cardBox || p.heroId !== 'trailblazer') return;
    for (let i = 0; i < n; i++) {
      if (p.cardBox.cards.length >= p.cardBox.capacity) break;
      const kind = this.randomChoose(BOX_POOL);
      p.cardBox.cards.push({ uid: nextUid('b'), kind, color: CARD_DEFS[kind].color });
      this.log(`${p.name}的【带资进组】向妙妙盒补充了1张【${cardName(kind)}】。`, 'skill');
    }
  }

  // ---------- 人类 / AI 询问 ----------
  async ask(player, request) {
    request = { ...request, playerId: player.id, requestId: nextUid('ask') };
    if (player.isHuman && !this.simulateHuman) {
      this.pendingAsk = { ...request, playerId: player.id };
      this.notify();
      return await new Promise((resolve) => { this.pendingAsk.resolve = resolve; });
    }
    if (!this.bot) throw new Error('AI bot 未配置');
    return await this.bot.respond(player, request, this);
  }
  resolveAsk(value) {
    const pa = this.pendingAsk; if (!pa) return false;
    this.pendingAsk = null; pa.resolve(value); this.notify(); return true;
  }
  sleep(ms) { return this.paceMs > 0 ? wait(ms) : Promise.resolve(); }
  playCooldownRemaining(now = Date.now()) {
    if (!(this.playIntervalMs > 0) || !this.lastActivePlayAt) return 0;
    return Math.max(0, this.lastActivePlayAt + this.playIntervalMs - now);
  }
  async waitForPlayInterval() {
    const remaining = this.playCooldownRemaining();
    if (remaining > 0) {
      this.playLockedUntil = this.lastActivePlayAt + this.playIntervalMs;
      this.notify();
      await wait(remaining);
      if (this.over) return remaining;
    }
    this.playLockedUntil = 0;
    return remaining;
  }

  // ---------- 搭伙 ----------
  breakAlliance(playerId, silent = false) {
    const p = this.byId[playerId]; if (!p?.allianceId) return;
    const id = p.allianceId;
    const members = this.players.filter((x) => x.allianceId === id);
    for (const m of members) { m.allianceId = null; m.allySkillId = null; }
    if (!silent) {
      this.log(`${members.map((m) => m.name).join('和')}的搭伙关系解除了。`, 'alliance');
      this.emit('alliance', { action: 'broken', ids: members.map((m) => m.id) });
    }
  }
  refreshAllySkills() {
    for (const p of this.players) p.allySkillId = this.allySkillIdOf(p);
  }
  formAlliance(idA, idB, reason = '') {
    const a = this.byId[idA], b = this.byId[idB];
    if (!a || !b || a.id === b.id || !a.alive || !b.alive) return false;
    if (a.allianceId) this.breakAlliance(a.id, true);
    if (b.allianceId) this.breakAlliance(b.id, true);
    const allianceId = nextUid('alliance');
    a.allianceId = b.allianceId = allianceId;
    // 不覆盖自身技能型数据：搭伙技独立保存在 allySkillId
    this.refreshAllySkills();
    this.log(`${a.name}、${b.name}搭伙${reason ? `（${reason}）` : ''}。`, 'alliance', { ids: [a.id, b.id] });
    const aSkill = this.allySkillIdOf(a), bSkill = this.allySkillIdOf(b);
    if (aSkill) this.log(`${a.name}获得【搭伙技•${this.allySkillName(aSkill)}】。`, 'skill');
    if (bSkill) this.log(`${b.name}获得【搭伙技•${this.allySkillName(bSkill)}】。`, 'skill');
    this.emit('alliance', { action: 'formed', ids: [a.id, b.id] });
    return true;
  }
  allySkillName(skillId) {
    for (const h of Object.values(HEROES)) if (h.allySkillId === skillId) return h.allySkillName;
    return '特殊效果';
  }

  // ---------- 回合主循环 ----------
  async run() {
    if (this.running) return; this.running = true;
    this.log('对局开始。', 'system');
    this.log(`牌堆初始共148张，发完初始手牌后剩余${this.deck.length}张。`, 'system');
    if (this.hookState.sparkleSecret) this.addMessage(this.byId.huohuaInGameId || this.players.find((p) => p.heroId === 'huohua'), '哪有什么阴谋嘛，只是旧型号伪装成某人混进你们中间啦，不知道是谁呢~猜猜看吧！');
    this.notify();
    let firstIdx = 0;
    let round = 1;
    while (!this.over) {
      this.roundCount = round;
      if (round > 1) {
        // 回合间钩子（由界面层安排 AI 之间自行搭伙）
        try { await this.hooks.onRoundStart?.(this, round); } catch (e) { console.warn('onRoundStart', e); }
        if (!this.over) this.log(`第${round}轮开始。`, 'system');
        this.notify();
        // 第2轮开始、首名角色行动前：进入火花【花火，整个花活】的指认阶段。
        if (!this.over && round === 2 && this.players.some((p) => p.secretSparkle && !p.sparkleRevealed)) {
          await this.runIdentification();
        }
        if (!this.over) this.revealSparkleIfNeeded(round);
      }
      const inRound = this.alivePlayers.map((p) => p.id);
      const unacted = new Set(inRound);
      let cursor = firstIdx;
      while (!this.over && unacted.size > 0) {
        let picked = null, pickedIdx = -1;
        for (let i = 0; i < 6; i++) {
          const idx = (cursor + i) % 6;
          const p = this.players[idx];
          if (unacted.has(p.id) && p.alive) { picked = p; pickedIdx = idx; break; }
        }
        if (!picked) break;
        unacted.delete(picked.id);
        await this.playTurn(picked);
        cursor = (pickedIdx + 1) % 6;
        firstIdx = pickedIdx; // 记住本轮最后一个行动者，便于轮转先手
        if (this.over || this.alivePlayers.length <= 1) break;
      }
      if (this.over) break;
      this.log(`第${round}轮结束。`, 'system');
      round++;
      // 下一轮由本轮最后行动者的下一位存活角色先手
      const next = this.nextAliveFrom(this.players[firstIdx].id);
      firstIdx = next ? next.seat : 0;
      this.notify();
    }
    this.endedAt = Date.now();
    this.phase = 'ended'; this.pendingAsk = null; this.running = false;
    this.notify();
    try { await this.hooks.onGameEnd?.(this); } catch (e) { console.warn(e); }
  }

  // 火花的指认阶段：除主持人火花外，每名存活玩家（包括被顶替者本人）各指认1次；
  // 指认正确的玩家，在花火揭露身份后各摸2张牌。
  async runIdentification() {
    const secret = this.players.find((p) => p.secretSparkle && !p.sparkleRevealed);
    if (!secret || this.over) return false;
    const host = this.players.find((p) => p.heroId === 'huohua');
    if (host) this.addMessage(host, '花火藏得够久了，让我们把她揪出来吧！', 'talk', { phase: 'identify' });
    this.log('指认阶段开始：请选择花火扮演的玩家！', 'system');
    const candidates = this.alivePlayers.filter((p) => !p.isHuman && p.heroId !== 'huohua');
    const human = this.human;
    let humanVote = null;
    if (human?.alive && candidates.length) {
      const choice = await this.ask(human, {
        type: 'identify', prompt: '请选择花火扮演的玩家！', subtitle: '花火藏得够久了，让我们把她揪出来吧！',
        candidates: candidates.map((p) => ({ id: p.id, name: p.name, heroId: p.heroId })),
        options: candidates.map((p) => ({ type: 'identify', targetId: p.id, label: p.name })),
      });
      if (this.over) return false;
      if (choice?.type === 'identify' && candidates.some((p) => p.id === choice.targetId)) humanVote = choice.targetId;
    }
    const voters = this.alivePlayers.filter((p) => p.heroId !== 'huohua');
    const votes = [];
    const addVote = (voter, targetId) => { if (voter && targetId) votes.push({ voterPlayerId: voter.id, targetPlayerId: targetId, correct: targetId === secret.id }); };
    if (human?.alive) addVote(human, humanVote || this.randomChoose(candidates.filter((p) => p.id !== human.id))?.id);
    for (const voter of voters) {
      if (voter.isHuman) continue;
      // 被顶替者自己也要伪装：不能投自己；其余 AI 也只能从指认候选（除自己和主持人火花外的非人类角色）里选。
      const pool = candidates.filter((p) => p.id !== voter.id);
      if (!pool.length) continue;
      let target = null;
      if (voter.id === secret.id) target = this.randomChoose(pool);
      else {
        // 普通AI根据场上表象怀疑：从没掉过小点心的角色更可疑，但仍保留猜错的可能。
        let total = 0; const weighted = pool.map((p) => { let w = 1; if (p.secretSparkle && p.hp === p.maxHp) w += 1.4; else if (p.hp === p.maxHp) w += 0.5; if (p.id === human?.id) w += 0.15; total += w; return { p, w }; });
        let roll = this.rng() * total; target = weighted[weighted.length - 1].p;
        for (const it of weighted) { roll -= it.w; if (roll <= 0) { target = it.p; break; } }
      }
      if (target) addVote(voter, target.id);
    }
    // 展示所有指认结果（人形仍是伪装身份）。
    for (const v of votes) {
      const voter = this.byId[v.voterPlayerId], target = this.byId[v.targetPlayerId];
      this.log(`${voter.name}指认${target.name}为花火，结果${v.correct ? '正确' : '错误'}。`, 'system');
    }
    const data = { requestId: `identify:${this.roundCount}`, secretId: secret.id, candidates: candidates.map((p) => p.id), votes };
    this.hookState.sparkleVotes = votes;
    this.identificationResult = data;
    this.emit('identification', data);
    // 真实玩家对局中让“大家的选择是…”停留片刻；纯逻辑自动模拟不等待。
    if (!this.simulateHuman) await wait(2400);
    else await Promise.resolve();
    this.identificationResult = null;
    this.notify();
    return true;
  }

  revealSparkleIfNeeded(round) {
    if (round < 2) return;
    const p = this.players.find((x) => x.secretSparkle && !x.sparkleRevealed);
    if (!p) return;
    const maskedName = p.name; // 例如“归寂”：她原本顶替的身份
    p.sparkleRevealed = true;
    p.originalHeroId = p.heroId;
    p.heroId = 'sparkle'; p.name = '花火'; p.skillIds = ['sparkle.reveal_doll'];
    p.maxHp = 3; p.hp = Math.min(p.hp, 3);
    this.log(`${maskedName}揭露身份为花火。`, 'reveal', { playerId: p.id });
    this.addMessage(p, '锵锵——惊喜揭晓！一直被蒙在鼓里的各位，有没有觉得这场游戏更有趣了一点？', 'talk');
    const correctIds = [...new Set((this.hookState.sparkleVotes || []).filter((v) => v.correct && v.voterPlayerId !== p.id).map((v) => v.voterPlayerId))];
    for (const vid of correctIds) {
      const voter = this.byId[vid]; if (!voter?.alive) continue;
      this.log(`${voter.name}指认正确，触发【花火，整个花活】摸2张牌。`, 'skill', { playerId: vid });
      this.draw(voter, 2, '花火，整个花活');
    }
    this.emit('reveal', { playerId: p.id });
  }

  async playTurn(p) {
    if (!p.alive || this.over) return;
    this.turnCount++; this.currentId = p.id; this.phase = 'turn_start';
    p.eatUsed = 0; p.unlimitedEat = false; p.damageDealtThisTurn = 0;
    p.flags.bladePain = false;
    p.flags.usedAllInThisTurn = false;
    if (p.flags.allInLocked) { p.flags.allInLocked = false; }
    if (p.flags.giftGivenTo) p.flags.giftGivenTo = [];
    if (p.flags.usedHuohuaInsightTurn) p.flags.usedHuohuaInsightTurn = false;
    p.flags.kafkaEchoTurn = false;
    p.flags.usedReplayThisTurn = false;
    p.flags.firstTransformDone = false;
    this.turnFlags = {};
    this.log(`—— 第${this.turnCount}回合，${p.name}行动 ——`, 'turn');
    this.emit('turn', { playerId: p.id });
    if (this.paceMs) await wait(this.paceMs);

    // 判定阶段：简化处理，无延时判定（花火伪装在第2轮开始统一揭露）
    this.phase = 'draw';
    // 摸牌阶段
    let n = 2;
    const bonusReasons = [];
    if (p.nextDrawBonus > 0) { n += p.nextDrawBonus; bonusReasons.push(`孤注一掷 +${p.nextDrawBonus}`); p.nextDrawBonus = 0; }
    if (p.allySkillId === 'ally.yaoguang.extra_draw') { n += 1; bonusReasons.push('上签在手 +1'); }
    if (this.drawBonusIds.has(p.id)) { n += 1; bonusReasons.push('爻光的上签 +1'); }
    this.draw(p, n, bonusReasons.join('，'));
    if (!p.alive || this.over) return;

    this.phase = 'play'; this.notify();

    // 卡芙卡【言灵】：跳过出牌阶段并被视作使用基础【吃】
    if (p.skipPlay && p.skipPlay.length) {
      const pending = p.skipPlay.splice(0);
      this.log(`${p.name}受【言灵】影响，跳过出牌阶段。`, 'skill');
      for (const cmd of pending) {
        const target = this.byId[cmd.targetId];
        this.log(`${p.name}视作对${target?.name || '目标'}使用1张基础【吃】。`, 'skill');
        if (target?.alive && !this.over) {
          const oldId = this.currentId; this.currentId = p.id;
          await this.resolveEatAttack(p, target, 'eat', { virtual: true, skipDragon: true });
        }
      }
    } else {
      // 三月七 → 长夜月：原版是在只剩最后 1 点小点心时立即变身并发动登场技，由 maybeTransformMarch7th 在伤害结算中触发。
      // 星期日【开始吟唱】
      if (p.heroId === 'sunday' && p.alive && !this.over) {
        const eatCount = p.hand.filter((c) => CARD_DEFS[c.kind].eatLike).length;
        const trickCount = p.hand.filter((c) => CARD_DEFS[c.kind].type === 'trick' && CARD_DEFS[c.kind].active).length;
        const type = trickCount > eatCount ? 'trick' : 'eat';
        this.rule = { type, sourceId: p.id, round: this.roundCount };
        const text = type === 'eat' ? '使用【吃】类牌时，需要弃置一张牌' : '使用【事件卡】时，需要弃置一张牌';
        this.log(`星期日发布规则：${text}。`, 'rule');
        this.addMessage(p, type === 'eat' ? '愿秩序庇佑各位——此后使用【吃】类牌前，请先舍弃一张手牌。' : '愿秩序庇佑各位——此后主动使用事件卡前，请先舍弃一张手牌。', 'talk');
      }
      // AI 星锑/砂金【所有，或一无所有】是出牌阶段的自愿动作，由 bot 在 play 选项中选择
      let safety = 0;
      while (!this.over && p.alive && this.currentId === p.id) {
        if (++safety > 80) { this.log('自动保护：单回合动作过多，结束出牌阶段。', 'system'); break; }
        const options = this.getPlayActions(p);
        const req = { type: 'play', options, prompt: '选择要使用的手牌 / 技能，或结束回合' };
        const action = await this.ask(p, req);
        if (this.over || !p.alive) break;
        if (!action || action.type === 'end') break;
        const res = await this.executeAction(p, action);
        if (!res.success) {
          if (!action?._silent) this.log(`操作未生效：${res.reason || '非法操作'}`, 'system');
          if (!p.isHuman && action?.type === 'invalid') break;
        }
        if (this.paceMs) await wait(this.paceMs);
      }
    }
    if (this.over || !p.alive) return;
    // 弃牌阶段
    this.phase = 'discard'; this.notify();
    const overCount = p.hand.length - p.hp;
    if (this.hasMarchRest(p) && p.damageDealtThisTurn === 0) {
      this.log(`${p.name}本回合未吃掉他人的小点心，触发【少吃碳水化合物】：跳过弃牌并摸1张牌。`, 'skill');
      this.draw(p, 1, '少吃碳水化合物');
    } else if (overCount > 0) {
        const req = { type: 'discard', count: Math.min(overCount, p.hand.length), min: overCount, prompt: `手牌上限为${p.hp}，请弃置${overCount}张手牌`, hand: p.hand.map((c) => ({ uid: c.uid, kind: c.kind, name: cardName(c.kind) })) };
        const choice = await this.ask(p, req);
        const ids = Array.isArray(choice?.cardIds) ? choice.cardIds.slice(0, overCount) : [];
        for (const id of ids) { const c = p.hand.find((x) => x.uid === id); if (c) { this.removeCardFromHand(p, c); this.discard.push(c); } }
        // 若 AI 给少了，自动补齐
        while (p.hand.length > p.hp && !this.over) { const c = p.hand.pop(); this.discard.push(c); }
        if (ids.length) this.log(`${p.name}弃置了${ids.length}张手牌。`, 'discard', { playerId: p.id });
    }
    this.phase = 'turn_end'; this.notify();
  }

  // ---------- 可执行动作 ----------
  needsRulePayment(p, card) {
    if (!this.rule || p.allySkillId === 'ally.sunday.decree_exemption') return false;
    if (this.rule.type === 'eat' && CARD_DEFS[card.kind].eatLike) return true;
    if (this.rule.type === 'trick' && CARD_DEFS[card.kind].type === 'trick' && card.kind !== 'cute_escape') return true;
    return false;
  }

  getPlayActions(p) {
    const options = [{ type: 'end', label: '结束回合', id: 'end' }];
    if (!p || !p.alive || this.over) return options;
    const add = (o) => options.push({ ...o, id: `${o.type}:${o.skill || o.cardId || ''}:${o.targetId || ''}:${o.subjectId || ''}` });
    for (const c of p.hand) {
      const def = CARD_DEFS[c.kind]; if (!def.active) continue;
      if (def.eatLike) {
        if (!p.unlimitedEat && p.eatUsed >= this.eatLimit) continue;
        if (this.needsRulePayment(p, c) && p.hand.length < 2) continue;
      }
      if (c.kind === 'feast' && p.unlimitedEat) continue;
      if (this.needsRulePayment(p, c) && p.hand.length < 2) continue;
      if (c.kind === 'cake') {
        if (p.hp >= p.maxHp) continue;
        add({ type: 'play', cardId: c.uid, kind: c.kind, targetId: null, label: `使用【${def.name}】回复1点小点心` });
        continue;
      }
      if (def.targetMode === 'self' || def.targetMode === 'allOthers') {
        add({ type: 'play', cardId: c.uid, kind: c.kind, targetId: null, label: def.targetMode === 'self' ? `使用【${def.name}】` : `使用【${def.name}】（全体其他角色）` });
        continue;
      }
      if (def.targetMode === 'single') {
        const targets = this.alivePlayers.filter((t) => {
          if (t.id === p.id) return false;
          if (def.eatLike && this.hasEmptyHandGuard(t) && t.hand.length === 0 && !this.isDisguisedImmune(t)) return false;
          return true;
        });
        for (const t of targets) add({ type: 'play', cardId: c.uid, kind: c.kind, targetId: t.id, label: `对${t.name}使用【${def.name}】` });
      }
    }
    // 开拓者【带资进组】：妙妙盒中的牌（不占手牌、不计入【吃】次数上限）
    if (p.heroId === 'trailblazer' && p.cardBox?.cards?.length) {
      for (const c of p.cardBox.cards) {
        const def = CARD_DEFS[c.kind]; if (!def.active) continue;
        if (this.needsRulePayment(p, c) && p.hand.length < 1) continue;
        if (c.kind === 'feast' && p.unlimitedEat) continue;
        if (c.kind === 'cake') {
          if (p.hp >= p.maxHp) continue;
          add({ type: 'play', cardId: c.uid, kind: c.kind, targetId: null, fromBox: true, label: `使用妙妙盒中的【${def.name}】回复1点小点心` });
          continue;
        }
        if (def.targetMode === 'self' || def.targetMode === 'allOthers') {
          add({ type: 'play', cardId: c.uid, kind: c.kind, targetId: null, fromBox: true, label: `使用妙妙盒中的【${def.name}】` });
          continue;
        }
        if (def.targetMode === 'single') {
          const targets = this.alivePlayers.filter((t) => t.id !== p.id && !(def.eatLike && this.hasEmptyHandGuard(t) && t.hand.length === 0 && !this.isDisguisedImmune(t)));
          for (const t of targets) add({ type: 'play', cardId: c.uid, kind: c.kind, targetId: t.id, fromBox: true, label: `用妙妙盒的【${def.name}】对${t.name}使用` });
        }
      }
    }
    // 角色主动技
    if (p.heroId === 'blade' && !p.flags.bladePain && p.hp > 1) {
      add({ type: 'skill', skill: 'blade_pain', label: '主动失去1点小点心（本回合【吃】次数上限+1，并摸2张牌）' });
    }
    if (p.heroId === 'firefly') {
      const given = p.flags.giftGivenTo || [];
      if (p.hand.length >= 2) {
        for (const t of this.alivePlayers) {
          if (t.id !== p.id && !given.includes(t.id)) add({ type: 'skill', skill: 'give_cards', targetId: t.id, label: `【好伙伴，一起萤】交给${t.name}2张手牌并回复1点` });
        }
      }
    }
    if (p.heroId === 'aventurine' && !p.flags.allInLocked && !p.flags.usedAllInThisTurn && p.hand.length >= 1) {
      add({ type: 'skill', skill: 'all_or_nothing', label: `【所有，或一无所有】弃置全部${p.hand.length}张手牌，下回合额外摸${2 * Math.min(5, p.hand.length)}张` });
    }
    if (p.heroId === 'kafka') {
      const reds = p.hand.filter((c) => c.color === 'red');
      const others = this.alivePlayers.filter((t) => t.id !== p.id && (!t.skipPlay || t.skipPlay.length === 0));
      for (const r of reds) for (const t of others) for (const sub of this.alivePlayers) {
        if (sub.id === p.id || sub.id === t.id) continue;
        // 选项太多，留给 AI 时截断
        add({ type: 'skill', skill: 'word_spirit', cardId: r.uid, targetId: t.id, subjectId: sub.id, label: `【听我说】把红牌交给${t.name}，令其下回合视作对${sub.name}出【吃】` });
      }
    }
    return options;
  }

  async executeAction(p, action) {
    if (!action || action.type === 'end') return { success: true, end: true };
    // 所有主动操作（人类 / 本地 AI / LLM AI 的唯一执行入口）都先过规则层的 3 秒间隔。
    await this.waitForPlayInterval();
    if (this.over || !p.alive) return { success: false, reason: '对局已结束' };
    this.lastActivePlayAt = Date.now();
    this.playLockedUntil = this.playIntervalMs > 0 ? this.lastActivePlayAt + this.playIntervalMs : 0;
    if (action.type === 'skill') return await this.executeSkill(p, action);
    if (action.type !== 'play') return { success: false, reason: '未知操作' };
    let fromBox = false;
    let card = p.hand.find((c) => c.uid === action.cardId);
    if (!card && p.cardBox?.cards) { card = p.cardBox.cards.find((c) => c.uid === action.cardId); fromBox = !!card; }
    const def = CARD_DEFS[action.kind] || (card ? CARD_DEFS[card.kind] : null);
    if (!card || !def) return { success: false, reason: '手牌已不存在' };
    return await this.playCard(p, card, action.targetId || null, { fromBox });
  }

  async executeSkill(p, action) {
    if (action.skill === 'blade_pain') {
      if (p.heroId !== 'blade' || p.flags.bladePain || p.hp <= 1) return { success: false, reason: '当前无法发动' };
      p.flags.bladePain = true;
      this.log(`${p.name}发动【吃亏是芝麻糊】，主动失去1点小点心。`, 'skill');
      const res = await this.damage(p, 1, p, '吃亏是芝麻糊', { selfInflicted: true, ignoreImmune: true, noBox: true });
      if (p.alive) this.draw(p, 2, '吃亏是芝麻糊');
      this.notify(); return { success: true, res };
    }
    if (action.skill === 'give_cards') {
      const target = this.byId[action.targetId];
      if (p.heroId !== 'firefly' || !target?.alive || target.id === p.id || p.hand.length < 2) return { success: false, reason: '当前无法发动' };
      if ((p.flags.giftGivenTo || []).includes(target.id)) return { success: false, reason: '本回合已给过该角色' };
      // 优先给较差的牌（AI 选择），人类不拥有此技能
      const sorted = [...p.hand].sort((a, b) => this.cardValue(a) - this.cardValue(b));
      const give = sorted.slice(0, 2);
      for (const c of give) { this.removeCardFromHand(p, c); target.hand.push(c); }
      p.flags.giftGivenTo = [...(p.flags.giftGivenTo || []), target.id];
      this.log(`${p.name}发动【好伙伴，一起萤】，交给${target.name}2张手牌。`, 'skill');
      if (p.hp < p.maxHp && p.alive) {
        p.hp += 1; this.log(`${p.name}回复1点小点心。`, 'heal', { playerId: p.id });
        this.pushFx({ type: 'heal', targetId: p.id, amount: 1 });
      }
      this.notify(); return { success: true };
    }
    if (action.skill === 'all_or_nothing') {
      if (p.heroId !== 'aventurine' || p.flags.allInLocked || p.flags.usedAllInThisTurn || !p.hand.length) return { success: false, reason: '当前无法发动' };
      const x = Math.min(5, p.hand.length);
      for (const c of p.hand.splice(0)) this.discard.push(c);
      p.nextDrawBonus = 2 * x; p.flags.usedAllInThisTurn = true; p.flags.allInLocked = true;
      this.log(`${p.name}发动【所有，或一无所有】，弃置全部手牌；下回合将额外摸${2 * x}张牌。`, 'skill');
      this.notify(); return { success: true };
    }
    if (action.skill === 'word_spirit') {
      if (p.heroId !== 'kafka') return { success: false, reason: '无此技能' };
      const card = p.hand.find((c) => c.uid === action.cardId && c.color === 'red');
      const recipient = this.byId[action.targetId], subject = this.byId[action.subjectId];
      if (!card || !recipient?.alive || !subject?.alive || recipient.id === p.id || subject.id === p.id || subject.id === recipient.id) return { success: false, reason: '目标非法' };
      this.removeCardFromHand(p, card); recipient.hand.push(card);
      recipient.skipPlay = [...(recipient.skipPlay || []), { by: p.id, subjectId: subject.id, targetId: subject.id }];
      this.log(`${p.name}发动【听我说】，将一张红色手牌交给${recipient.name}——${recipient.name}下回合将视作对${subject.name}使用基础【吃】。`, 'skill');
      this.addMessage(p, `听我说，${recipient.name}。下个回合，把这张【吃】送给${subject.name}吧。`, 'talk');
      this.notify(); return { success: true };
    }
    return { success: false, reason: '未知技能' };
  }

  cardValue(card) {
    // AI 弃牌估值
    return ({ guard: 5, cake: 5, cute_escape: 4, eat: 3, hearty_eat: 4, multi_eat: 4, selective_eat: 4, surprise_box: 3, grab: 3, feast: 3, foodie_duel: 3, cookie_shower: 3, devour_storm: 3 })[card.kind] || 2;
  }

  async payRuleCost(p, card) {
    if (!this.needsRulePayment(p, card)) return true;
    const candidates = p.hand.filter((c) => c.uid !== card.uid);
    if (!candidates.length) return false;
    // 人类玩家：所有“需额外弃置 1 张手牌”的代价都由玩家自己点选，不自动替玩家弃牌。
    if (p.isHuman && !this.simulateHuman) {
      const usedName = CARD_DEFS[card.kind]?.name || cardName(card.kind);
      const options = candidates.map((c) => ({ type: 'discard_cost', cardId: c.uid, kind: c.kind, label: `弃置【${cardName(c.kind)}】` }));
      const choice = await this.ask(p, {
        type: 'pay_discard', reason: 'rule', usedCardId: card.uid, usedKind: card.kind,
        prompt: `受星期日【开始吟唱】影响，使用【${usedName}】需额外弃置 1 张手牌。请选择要弃置的手牌：`,
        options,
      });
      const pay = choice?.cardId ? p.hand.find((c) => c.uid === choice.cardId) : null;
      if (!pay) return false;
      this.removeCardFromHand(p, pay); this.discard.push(pay);
      this.log(`受星期日的规则影响，${p.name}额外弃置了【${cardName(pay.kind)}】。`, 'rule');
      this.notify();
      return true;
    }
    candidates.sort((a, b) => this.cardValue(a) - this.cardValue(b));
    const pay = candidates[0];
    this.removeCardFromHand(p, pay); this.discard.push(pay);
    this.log(`受星期日的规则影响，${p.name}额外弃置了1张手牌。`, 'rule');
    return true;
  }

  async playCard(p, card, targetId, opts = {}) {
    if (this.over || !p.alive) return { success: false, reason: '对局已结束' };
    const def = CARD_DEFS[card.kind];
    if (!def?.active) return { success: false, reason: '这张牌不能主动使用' };
    if (def.eatLike && !p.unlimitedEat && p.eatUsed >= this.eatLimit && !opts.fromBox) return { success: false, reason: '本回合【吃】类牌次数已达上限' };
    if (card.kind === 'cake' && p.hp >= p.maxHp) return { success: false, reason: '小点心已满' };
    const target = def.targetMode === 'single' ? this.byId[targetId] : null;
    if (def.targetMode === 'single' && (!target || !target.alive || target.id === p.id)) return { success: false, reason: '目标不合法' };
    if (def.eatLike && target && this.hasEmptyHandGuard(target) && target.hand.length === 0) return { success: false, reason: `${target.name}空手触发【破产保护】` };
    if (this.needsRulePayment(p, card) && p.hand.length < (opts.fromBox ? 1 : 2)) return { success: false, reason: '需要额外弃置1张手牌，手牌不足' };
    if (def.eatLike && !opts.free && !opts.fromBox) p.eatUsed += 1;

    // 归寂：主动使用的牌被牌堆顶牌替代
    if (p.heroId === 'guiji' && !opts.noRewrite && !opts.virtual) {
      this.removeCardFromHand(p, card); this.discard.push(card);
      const top = this.deck.pop();
      if (!top) { this.log(`${p.name}的【前方掉骰】无牌可翻，原牌失效。`, 'skill'); return { success: true }; }
      this.discard.push(top);
      this.log(`${p.name}触发【前方掉骰】，将手牌【${def.name}】改写为牌堆顶的【${cardName(top.kind)}】。`, 'skill');
      await this.sleep(200);
      const topDef = CARD_DEFS[top.kind];
      if (!topDef?.active) { this.log(`翻出的【${topDef.name}】不能主动使用，效果落空。`, 'system'); this.notify(); return { success: true }; }
      if (topDef.eatLike) {
        if (!opts.free && this.needsRulePayment(p, top) && p.hand.length < 1) { this.notify(); return { success: true }; }
        if (!opts.free) { const ok = await this.payRuleCost(p, top); if (!ok) return { success: false, reason: '无法支付规则代价' }; }
      }
      let tgt = null;
      if (topDef.targetMode === 'single') {
        const cand = this.alivePlayers.filter((t) => t.id !== p.id && !(topDef.eatLike && this.hasEmptyHandGuard(t) && t.hand.length === 0));
        const enemies = cand.filter((t) => this.partnerOf(p)?.id !== t.id);
        tgt = this.randomChoose(enemies.length ? enemies : cand);
        if (!tgt) { this.log(`没有合法目标，【${topDef.name}】失效。`, 'system'); this.notify(); return { success: true }; }
      }
      this.pushFx({ type: 'play', playerId: p.id, cardKind: top.kind, rewritten: true, targetIds: tgt ? [tgt.id] : (topDef.targetMode === 'allOthers' ? this.alivePlayers.filter((x) => x.id !== p.id).map((x) => x.id) : []) });
      this.notify();
      const res = await this.resolveCardEffect(p, { ...top, kind: top.kind }, tgt?.id || null, { ...opts, fromRoll: true });
      return res;
    }

    if (opts.fromBox) {
      const bi = p.cardBox?.cards.findIndex((c) => c.uid === card.uid) ?? -1;
      if (bi < 0) return { success: false, reason: '妙妙盒中的牌已不存在' };
      const bc = p.cardBox.cards.splice(bi, 1)[0]; this.removed.push(bc);
    } else {
      this.removeCardFromHand(p, card);
    }
    if (!opts.free && this.needsRulePayment(p, card)) {
      const ok = await this.payRuleCost(p, card); if (!ok) return { success: false, reason: '无法支付规则代价' };
    }
    this.log(`${p.name}使用【${def.name}】${target ? `，目标：${target.name}` : def.targetMode === 'allOthers' ? '（全体其他角色）' : ''}。`, 'card', { playerId: p.id, playKind: card.kind });
    const fxTargets = def.targetMode === 'single' && target ? [target.id] : (def.targetMode === 'allOthers' ? this.alivePlayers.filter((x) => x.id !== p.id).map((x) => x.id) : []);
    this.pushFx({ type: 'play', playerId: p.id, cardKind: card.kind, fromBox: !!opts.fromBox, targetIds: fxTargets });
    this.notify();
    await this.resolveCardEffect(p, card, targetId, opts);
    if (!opts.fromBox) this.discard.push(card);
    // 薅羊毛：使用事件卡摸1张
    const activeTrick = def.type === 'trick' && card.kind !== 'cute_escape';
    if (activeTrick && this.hasTrickDraw(p) && p.alive) { this.log(`${p.name}触发【薅羊毛】。`, 'skill'); this.draw(p, 1, '薅羊毛'); }
    // 灵光：使用吃类/吃货对决且未造成伤害，摸1张（每个自己的回合限一次）
    if (card.kind === 'foodie_duel' || def.eatLike) {
      if (this.hasHuohuaInsight(p) && !p.flags.usedHuohuaInsightTurn && p.flags.lastPlayDamaged === false && p.alive) {
        p.flags.usedHuohuaInsightTurn = true; this.log(`${p.name}触发【连麦奖励】，摸1张牌。`, 'skill'); this.draw(p, 1, '连麦奖励');
      }
    }
    this.notify();
    return { success: true };
  }

  async resolveCardEffect(p, card, targetId, opts = {}) {
    const def = CARD_DEFS[card.kind]; const kind = card.kind;
    p.flags.lastPlayDamaged = false;
    if (kind === 'cake') {
      if (p.hp < p.maxHp) { p.hp += 1; this.log(`${p.name}吃下【糕】，回复1点小点心。`, 'heal', { playerId: p.id }); this.pushFx({ type: 'heal', targetId: p.id, amount: 1 }); }
      return { success: true };
    }
    if (kind === 'feast') {
      p.unlimitedEat = true;
      this.log(`${p.name}【敞开肚皮】生效：本回合使用【吃】类牌不再受次数上限。`, 'buff');
      this.pushFx({ type: 'float', targetId: p.id, text: '敞开肚皮！', tone: 'buff' });
      return { success: true };
    }
    if (kind === 'surprise_box') {
      this.draw(p, 2, '惊喜盲盒');
      this.pushFx({ type: 'float', targetId: p.id, text: '摸 2 张牌', tone: 'draw' });
      return { success: true };
    }
    if (['eat', 'hearty_eat', 'selective_eat', 'multi_eat'].includes(kind)) {
      const target = this.byId[targetId]; if (!target?.alive) return { success: false, reason: '目标已离场' };
      await this.resolveEatAttack(p, target, kind, opts);
      return { success: true };
    }
    if (kind === 'grab') {
      const target = this.byId[targetId];
      if (!target?.alive) return { success: true };
      if (await this.tryNegate(target, p, '拿来吧你')) return { success: true };
      if (!target.hand.length) { this.log(`${target.name}没有手牌，【拿来吧你】没有获得任何牌。`, 'system'); return { success: true }; }
      const stolen = target.hand[this.randInt(target.hand.length)];
      this.removeCardFromHand(target, stolen); p.hand.push(stolen);
      this.log(`${p.name}的【拿来吧你】随机获得了${target.name}的1张手牌。`, 'card');
      this.notify(); return { success: true };
    }
    if (kind === 'foodie_duel') {
      const target = this.byId[targetId];
      if (!target?.alive) return { success: true };
      if (await this.tryNegate(target, p, '吃货对决')) return { success: true };
      await this.resolveDuel(p, target); return { success: true };
    }
    if (kind === 'cookie_shower') {
      const targets = this.orderedAliveFrom(p.id).filter((t) => t.id !== p.id);
      for (const t of targets) {
        if (!t.alive || this.over || p.hp <= 0) continue;
        if (await this.tryNegate(t, p, '饼从天降')) continue;
        if (this.isDisguisedImmune(t)) { this.log(`【饼从天降】将要影响${t.name}，但特殊保护效果生效。`, 'prevent'); continue; }
        const rep = await this.maybeGuijiReplace(t, p, '饼从天降'); if (rep.handled) continue;
        const eats = this.responseCards(t, (c) => CARD_DEFS[c.kind].eatLike);
        let avoided = false;
        if (eats.length) {
          const choice = await this.ask(t, { type: 'eat_respond', prompt: `${p.name}的【饼从天降】：打出一张【吃】类牌应对，否则失去1点小点心`, cardKind: 'cookie_shower', options: [...eats.map((c) => ({ type: 'eat', cardId: c.uid, kind: c.kind, fromBox: c.fromBox, label: `打出【${cardName(c.kind)}】${c.fromBox ? '（妙妙盒）' : ''}` })), { type: 'pass', label: '不出，失去1点小点心' }] });
          if (choice?.type === 'eat') {
            const used = this.consumeCard(t, choice.cardId);
            if (used) { avoided = true; this.log(`${t.name}打出${used.fromBox ? '妙妙盒中的' : ''}【${cardName(used.kind)}】化解了【饼从天降】。`, 'card'); this.pushFx({ type: 'response', playerId: t.id, cardKind: used.kind, label: '化解【饼从天降】' }); this.notify(); }
          }
        }
        if (!avoided) await this.damage(t, 1, p, '饼从天降');
        await this.sleep(60);
      }
      return { success: true };
    }
    if (kind === 'devour_storm') {
      const targets = this.orderedAliveFrom(p.id).filter((t) => t.id !== p.id);
      for (const t of targets) {
        if (!t.alive || this.over || p.hp <= 0) continue;
        if (await this.tryNegate(t, p, '暴风吸入')) continue;
        if (this.isDisguisedImmune(t)) { this.log(`【暴风吸入】将要影响${t.name}，但特殊保护效果生效。`, 'prevent'); continue; }
        const rep = await this.maybeGuijiReplace(t, p, '暴风吸入'); if (rep.handled) continue;
        const guards = this.responseCards(t, (c) => c.kind === 'guard');
        let avoided = false;
        if (guards.length) {
          const choice = await this.ask(t, { type: 'guard_respond', prompt: `${p.name}的【暴风吸入】：打出一张【护】应对，否则失去1点小点心`, options: [...guards.map((c) => ({ type: 'guard', cardId: c.uid, label: `打出【护】${c.fromBox ? '（妙妙盒）' : ''}` })), { type: 'pass', label: '不出，失去1点小点心' }] });
          if (choice?.type === 'guard') {
            const used = this.consumeCard(t, choice.cardId);
            if (used) { avoided = true; this.log(`${t.name}打出${used.fromBox ? '妙妙盒中的' : ''}【护】化解了【暴风吸入】。`, 'card'); this.pushFx({ type: 'response', playerId: t.id, cardKind: 'guard', label: '化解【暴风吸入】' }); this.notify(); }
          }
        }
        if (!avoided) await this.damage(t, 1, p, '暴风吸入');
        await this.sleep(60);
      }
      return { success: true };
    }
    return { success: false, reason: '未实现的卡牌' };
  }

  randInt(n) { return Math.floor(this.rng() * n); }
  orderedAliveFrom(playerId) {
    const p = this.byId[playerId]; const arr = [];
    for (let i = 0; i < 6; i++) { const q = this.players[(p.seat + i) % 6]; if (q.alive) arr.push(q); }
    return arr;
  }

  async maybeGuijiReplace(target, source, effectName) {
    // 若归寂拥有【前方掉骰】且不是伪装者
    if (target.heroId !== 'guiji' || !target.alive) return { handled: false };
    const top = this.deck.pop(); if (!top) return { handled: false };
    this.discard.push(top);
    this.log(`${target.name}触发【前方掉骰】，从牌堆翻出【${cardName(top.kind)}】来替代【${effectName}】。`, 'skill');
    const def = CARD_DEFS[top.kind];
    if (def.eatLike) {
      // 替代为对应吃类牌针对归寂结算
      await this.resolveEatAttack(source, target, top.kind, { fromRoll: true, skipGuiji: true });
      return { handled: true };
    }
    this.log(`【${cardName(top.kind)}】不是【吃】类牌，【${effectName}】对${target.name}的效果被替代。`, 'prevent');
    return { handled: true };
  }

  // ---------- 吃类攻击结算 ----------
  async resolveEatAttack(attacker, target, kind, opts = {}) {
    if (!target.alive || this.over) return;
    let actualKind = kind;
    if (!opts.skipGuiji && target.heroId === 'guiji') {
      const handled = await this.maybeGuijiReplace(target, attacker, cardName(kind));
      // maybeGuijiReplace 会重新调用 resolveEatAttack 并设置 skipGuiji；不管结果如何，本张原牌不再另算
      return;
    }
    const def = CARD_DEFS[actualKind];
    let dmg = 1;
    if (this.hasSnackHunter(attacker)) dmg += 1;
    // 爽•吃：目标没有手牌时额外 +1（在响应前判断，空手也无法出护）
    if (actualKind === 'hearty_eat' && target.hand.length === 0) dmg += 1;

    // 护：丹恒的龙啄封锁响应
    const fish = this.hasDragonPeck(attacker) && target.hp >= attacker.hp;
    if (fish) this.log(`【苍龙啄食】：${target.name}小点心不少于${attacker.name}，无法打出【护】响应。`, 'skill');
    let guarded = false;
    const guards = this.responseCards(target, (c) => c.kind === 'guard');
    if (!fish && guards.length && !this.isDisguisedImmune(target)) {
      const choice = await this.ask(target, {
        type: 'guard', prompt: `${attacker.name}对${target.name}使用【${def.name}】，是否打出【护】？`,
        damagePreview: dmg, cardKind: actualKind,
        options: [...guards.map((c) => ({ type: 'guard', cardId: c.uid, label: `打出【护】${c.fromBox ? '（妙妙盒）' : ''}` })), { type: 'pass', label: '不出，承受伤害' }],
      });
      if (choice?.type === 'guard') {
        const used = this.consumeCard(target, choice.cardId);
        if (used) {
          guarded = true; this.log(`${target.name}打出${used.fromBox ? '妙妙盒中的' : ''}【护】，抵消了${attacker.name}的【${def.name}】。`, 'card');
          this.pushFx({ type: 'response', playerId: target.id, cardKind: 'guard', label: '抵消【吃】' }); this.notify();
        }
      }
    }
    if (guarded) return;
    if (this.isDisguisedImmune(target)) {
      this.log(`【${def.name}】将要命中${target.name}，但特殊保护效果生效，${target.name}免于失去小点心。`, 'prevent');
      attacker.flags.lastPlayDamaged = false; return;
    }

    // 挑•吃：命中后改为弃牌
    if (actualKind === 'selective_eat') {
      let choice = { type: 'damage' };
      if (target.hand.length > 0) {
        choice = await this.ask(attacker, {
          type: 'selective', prompt: `【挑•吃】已命中${target.name}：造成1点伤害，或改为随机弃置其至多2张手牌？`, targetId: target.id,
          options: [{ type: 'damage', label: `造成${dmg}点小点心伤害` }, { type: 'discard', label: `随机弃置${Math.min(2, target.hand.length)}张手牌` }],
        });
      }
      if (choice?.type === 'discard' && target.hand.length) {
        const removed = [];
        for (let i = 0; i < 2 && target.hand.length; i++) {
          const c = target.hand[this.randInt(target.hand.length)]; this.removeCardFromHand(target, c); this.discard.push(c); removed.push(c);
        }
        this.log(`${attacker.name}的【挑•吃】命中后改为弃置：${target.name}随机失去${removed.length}张手牌。`, 'card');
        attacker.flags.lastPlayDamaged = false; this.notify(); return;
      }
    }

    // 多•吃：主伤害前保存是否成功
    const lost = await this.damage(target, dmg, attacker, def.name, { actualKind });
    if (lost > 0) {
      attacker.flags.lastPlayDamaged = true;
      if (this.hasSnackHunter(attacker)) this.log(`${attacker.name}触发【点心猎手】，【${def.name}】本次将额外造成1点小点心伤害。`, 'skill');
      if (this.hasKafkaEcho(attacker) && !attacker.flags.kafkaEchoTurn) {
        attacker.flags.kafkaEchoTurn = true;
        const candidates = this.alivePlayers.filter((x) => x.id !== attacker.id);
        if (candidates.length) {
          const poor = candidates.sort((a, b) => a.hand.length - b.hand.length)[0];
          if (poor.hand.length) {
            const c = poor.hand[this.randInt(poor.hand.length)]; this.removeCardFromHand(poor, c); this.discard.push(c);
            this.log(`${attacker.name}的【也听我说】触发：${poor.name}随机弃置1张手牌。`, 'skill');
          }
        }
      }
    }
    if (actualKind === 'multi_eat' && lost > 0 && attacker.alive && target.alive) {
      const others = this.alivePlayers.filter((x) => x.id !== attacker.id && x.id !== target.id);
      const handChoices = attacker.hand;
      if (others.length && handChoices.length) {
        const options = [];
        for (const c of handChoices) for (const t of others) options.push({ type: 'multi', cardId: c.uid, targetId: t.id, label: `弃1张手牌，令${t.name}失去1点小点心` });
        options.push({ type: 'pass', label: '不追加攻击' });
        const ch = await this.ask(attacker, { type: 'multi_extra', prompt: `【多•吃】命中${target.name}！是否弃置1张手牌，令另一名角色失去1点小点心？`, options });
        if (ch?.type === 'multi') {
          const pay = attacker.hand.find((c) => c.uid === ch.cardId), t2 = this.byId[ch.targetId];
          if (pay && t2?.alive) { this.removeCardFromHand(attacker, pay); this.discard.push(pay); this.log(`${attacker.name}弃置1张手牌，发动【多•吃】追加攻击${t2.name}。`, 'card'); await this.damage(t2, 1, attacker, '多•吃·追加'); }
        }
      }
    }
    this.notify();
  }

  async tryNegate(target, source, cardNameText) {
    if (this.isDisguisedImmune(target)) return false;
    const cards = this.responseCards(target, (c) => c.kind === 'cute_escape');
    if (!cards.length) return false;
    const choice = await this.ask(target, {
      type: 'negate', prompt: `${source.name}对${target.name}使用了事件卡【${cardNameText}】，是否打出【萌混过关】抵消？`, cardKind: cardNameText,
      options: [...cards.map((c) => ({ type: 'negate', cardId: c.uid, label: `打出【萌混过关】${c.fromBox ? '（妙妙盒）' : ''}` })), { type: 'pass', label: '不出' }],
    });
    if (choice?.type === 'negate') {
      const used = this.consumeCard(target, choice.cardId);
      if (used) {
        this.log(`${target.name}打出【萌混过关】，抵消了${source.name}的【${cardNameText}】。`, 'card');
        this.pushFx({ type: 'response', playerId: target.id, cardKind: 'cute_escape', label: '萌混过关！' }); this.notify();
        if (this.hasTrickDraw(target) && target.alive) { this.log(`${target.name}触发【薅羊毛】，摸1张牌。`, 'skill'); this.draw(target, 1, '薅羊毛'); }
        return true;
      }
    }
    return false;
  }

  async resolveDuel(attacker, target) {
    this.log(`${attacker.name}与${target.name}开始【吃货对决】，由${target.name}先出【吃】。`, 'card');
    let turnP = target, other = attacker, round = 0;
    while (!this.over && round++ < 12) {
      const eats = turnP.hand.filter((c) => CARD_DEFS[c.kind].eatLike);
      let played = null;
      if (eats.length) {
        const choice = await this.ask(turnP, {
          type: 'duel_eat', prompt: `【吃货对决】：轮到你打出【吃】类牌，否则失去1点小点心`, options: [...eats.map((c) => ({ type: 'duel', cardId: c.uid, kind: c.kind, label: `打出【${cardName(c.kind)}】` })), { type: 'pass', label: '不出，认输' }],
        });
        if (choice?.type === 'duel') played = turnP.hand.find((c) => c.uid === choice.cardId) || null;
      }
      if (!played) {
        this.log(`${turnP.name}没有继续打出【吃】，【吃货对决】落败。`, 'card');
        await this.damage(turnP, 1, other, '吃货对决', { actualKind: 'foodie_duel' });
        if (other.isHuman && turnP.id !== attacker.id || (other.id === attacker.id && attacker.isHuman)) { /* 不补妙妙盒给旁观者 */ }
        // 仅当落败者不是发动者时，伤害来源（发动者）计入其本回合伤害；反之算目标反击
        if (other.id === attacker.id) attacker.flags.lastPlayDamaged = true;
        else target.flags.lastPlayDamaged = true;
        return;
      }
      this.removeCardFromHand(turnP, played); this.discard.push(played);
      this.log(`${turnP.name}打出【${cardName(played.kind)}】应战。`, 'card');
      this.pushFx({ type: 'response', playerId: turnP.id, cardKind: played.kind, label: '吃货对决' }); this.notify();
      [turnP, other] = [other, turnP];
      await this.sleep(50);
    }
    if (round >= 12) this.log('【吃货对决】达到最大回合数，平局结束。', 'system');
  }

  // ---------- 伤害 / 濒死 / 结算 ----------
  async damage(target, amount, source, effectName = '', opts = {}) {
    if (this.over || !target?.alive) return 0;
    const p = target;
    if (this.isDisguisedImmune(p) && !opts.ignoreImmune) {
      this.log(`【特殊保护】${p.name}在揭露前不会失去小点心。`, 'prevent'); return 0;
    }
    // 搭伙技•前方掉骰（与归寂搭伙的开拓者）：每轮首次即将因他人效果失去小点心时翻牌
    if (p.isHuman && p.allySkillId === 'ally.guiji.card_replacement' && !opts.selfInflicted && source?.id !== p.id && p.flags.allyRollRound !== this.roundCount) {
      const top = this.deck.pop();
      if (top) {
        this.discard.push(top);
        p.flags.allyRollRound = this.roundCount;
        const def = CARD_DEFS[top.kind];
        this.log(`你触发搭伙技【前方掉骰】，翻开牌堆顶【${def.name}】。`, 'skill');
        if (!def.eatLike) {
          this.log(`翻出的不是【吃】类牌，${effectName || '本次效果'}的伤害被改写，你不会失去小点心。`, 'prevent');
          return 0;
        }
        this.log(`翻出的是【吃】类牌，未能改写本次伤害。`, 'system');
      }
    }
    // 最终对决不改变任何卡牌的伤害数值（只有最终对决状态本身，供提示、AI 策略与结算使用）
    const actual = Math.min(p.hp, Math.max(0, amount));
    if (actual <= 0) return 0;
    p.hp -= actual;
    this.log(`${source?.name || '系统'}的【${effectName || '效果'}】命中${p.name}，${p.name}失去${actual}点小点心（剩余${p.hp}/${p.maxHp}）。`, 'damage', { targetId: p.id, sourceId: source?.id, amount: actual, hp: p.hp });
    this.pushFx({ type: 'damage', targetId: p.id, amount: actual, sourceId: source?.id });
    p.flags.lastDamagedBy = source?.id || null;
    // 刃 / 搭伙技：实际每失去1点摸2张
    if (this.hasBladeLossDraw(p) && p.alive) { this.log(`${p.name}触发【吃亏是芝麻糊】，摸${actual * 2}张牌。`, 'skill'); this.draw(p, actual * 2, '吃亏是芝麻糊'); }
    // 爻光的【上签在手】
    if (p.heroId === 'yaoguang' && source?.alive) {
      if (this.drawBonusIds.delete(source.id)) this.log(`${source.name}吃掉了爻光的小点心，失去爻光的摸牌增益。`, 'skill');
      this.draw(p, 1, '上签在手');
    }
    // 受伤者若是归寂？已在攻击前替换，不重复处理
    // 来源的回合统计与妙妙盒
    if (source && source.alive) {
      if (this.currentId === source.id) { source.damageDealtThisTurn = (source.damageDealtThisTurn || 0) + actual; source.flags.lastPlayDamaged = true; }
      if (source.isHuman && !opts.noBox && source.heroId === 'trailblazer') this.addBoxCard(source, 1);
    }
    // 来源若是卡芙卡【现吃现做刃师傅】？刃自身回血在攻击命中后处理
    if (source?.heroId === 'blade' && source.alive && CARD_DEFS[opts.actualKind]?.eatLike && source.hp < source.maxHp) {
      source.hp += 1; this.log(`${source.name}触发【现吃现做刃师傅】，回复1点小点心。`, 'skill');
      this.pushFx({ type: 'heal', targetId: source.id, amount: 1 });
    }
    this.notify();
    if (p.alive && p.hp === 1) await this.maybeTransformMarch7th(p);
    if (p.hp <= 0) await this.handleDying(p, source, effectName);
    return actual;
  }

  // 三月七原版变身时机：第一次只剩最后 1 点小点心时（不是回合开始）。变身立即生效并依次对其他角色使用基础【吃】。
  async maybeTransformMarch7th(p) {
    if (!p?.alive || p.heroId !== 'march7th' || p.flags.transformed || p.hp !== 1 || this.over) return false;
    p.flags.transformed = true; p.transformed = true;
    p.heroId = 'evernight'; p.name = '长夜月';
    this.log(`三月七只剩最后1点小点心，变身【长夜月】，发动登场技！`, 'skill', { playerId: p.id });
    this.addMessage(p, '夜色已至……让我看看，谁还醒着。', 'talk');
    this.pushFx({ type: 'float', targetId: p.id, text: '长夜月 · 登场！', tone: 'buff' });
    this.notify();
    const targets = this.alivePlayers.filter((x) => x.id !== p.id);
    for (const t of targets) {
      if (this.over || !p.alive || p.hp <= 0 || !t.alive) break;
      this.log(`长夜月发动【登场技】，视为对${t.name}使用【吃】。`, 'skill');
      await this.resolveEatAttack(p, t, 'eat', { virtual: true });
    }
    this.notify();
    return true;
  }

  async handleDying(p, source, effectName) {
    if (!p.alive || this.over) return;
    p.dying = true;
    this.log(`${p.name}的小点心归零，等待援助（需要回复1点小点心）。`, 'dying', { playerId: p.id });
    this.notify();
    const order = this.orderedAliveFrom(p.id); // 从濒死者自己开始，再按座位顺序
    let saved = false;
    for (const helper of order) {
      if (!helper.alive || (helper.hp <= 0 && helper.id !== p.id)) continue;
      const handCakes = helper.hand.filter((c) => c.kind === 'cake').map((c) => ({ ...c, fromBox: false }));
      const boxCakes = (helper.isHuman && helper.cardBox ? helper.cardBox.cards.filter((c) => c.kind === 'cake').map((c) => ({ ...c, fromBox: true })) : []);
      const cakes = [...handCakes, ...boxCakes];
      if (!cakes.length) continue;
      const choice = await this.ask(helper, {
        type: 'aid', dyingId: p.id, prompt: helper.id === p.id ? '你濒死了，是否用【糕】自救？' : `${p.name}没有小点心了，是否用【糕】援助？`,
        options: [...cakes.map((c) => ({ type: 'aid', cardId: c.uid, fromBox: c.fromBox, label: (helper.id === p.id ? '自救' : `援助${p.name}`) + `：打出【糕】${c.fromBox ? '（妙妙盒）' : ''}` })), { type: 'pass', label: '不援助' }],
      });
      if (choice?.type === 'aid') {
        const chosen = cakes.find((x) => x.uid === choice.cardId);
        if (chosen) {
          if (chosen.fromBox) {
            const bi = helper.cardBox.cards.findIndex((x) => x.uid === chosen.uid);
            if (bi >= 0) { const bc = helper.cardBox.cards.splice(bi, 1)[0]; this.removed.push(bc); }
          } else {
            const c = helper.hand.find((x) => x.uid === chosen.uid);
            if (c) { this.removeCardFromHand(helper, c); this.discard.push(c); }
          }
          p.hp += 1; p.dying = false; saved = true;
          this.log(`${helper.name}打出【糕】${helper.id === p.id ? '自救' : `援助${p.name}`}，${p.name}回复1点小点心。`, 'heal');
          this.pushFx({ type: 'response', playerId: helper.id, cardKind: 'cake', label: helper.id === p.id ? '自救' : '援助' });
          this.pushFx({ type: 'heal', targetId: p.id, amount: 1 });
          if (helper.isHuman) this.addMessage(helper, `给${p.name}递一块糕——可别这么早退场。`, 'talk');
          break;
        }
      }
    }
    if (saved) { p.dying = false; this.notify(); return; }
    p.dying = false; p.alive = false; p.hp = 0;
    this.log(`${p.name}援助失败，离开牌桌，进入围观。`, 'eliminated', { playerId: p.id });
    this.addSystemMessage(`${p.name}离开了牌桌。`, 'system');
    for (const c of p.hand.splice(0)) this.discard.push(c);
    if (p.cardBox) { for (const c of p.cardBox.cards.splice(0)) this.discard.push({ uid: c.uid, kind: c.kind, color: c.color }); }
    if (p.allianceId) this.breakAlliance(p.id, false);
    // 爻光离场：上签增益消失
    if (p.heroId === 'yaoguang') this.drawBonusIds.clear();
    const alive = this.alivePlayers;
    if (alive.length <= 1) {
      await this.endGame(alive[0] || null); return;
    }
    if (alive.length === 2 && !this.finalDuel) {
      this.finalDuel = true;
      this.pushFx({ type: 'announce', title: '最终对决', subtitle: '只剩最后两人' });
      this.log(`场上仅剩${alive.map((x) => x.name).join('与')}——【最终对决】开始！`, 'final', { ids: alive.map((x) => x.id) });
      this.addMessage(null, '只剩最后两人，最终对决开始！', 'system');
    }
    this.notify();
  }

  async endGame(winner) {
    if (this.over) return;
    this.over = true; this.phase = 'ended'; this.endedAt = Date.now();
    this.winnerIds = winner ? [winner.id] : [];
    this.currentId = winner?.id || null;
    this.result = { winners: this.winnerIds, winnerName: winner?.name || '', winnerHero: winner?.heroId || '', finalDuel: this.finalDuel, rounds: this.roundCount, turns: this.turnCount };
    this.log(`${winner ? winner.name : '无人'}获得了最终胜利！`, 'result');
    this.emit('gameover', { winnerId: winner?.id || null });
    this.notify();
  }

  // ---------- 界面辅助统计 ----------
  publicSnapshotFor(p) {
    return {
      self: { id: p.id, name: p.name, heroId: p.heroId, hp: p.hp, maxHp: p.maxHp, handCount: p.hand.length, skillIds: p.skillIds, allySkillId: p.allySkillId, allianceId: p.allianceId, alive: p.alive },
      players: this.players.map((x) => ({ id: x.id, name: x.name, heroId: x.heroId, hp: x.hp, maxHp: x.maxHp, handCount: x.hand.length, alive: x.alive, allianceId: x.allianceId, allySkillId: x.allySkillId, eatUsed: x.eatUsed, unlimitedEat: x.unlimitedEat })),
      deckCount: this.deck.length, discardCount: this.discard.length, round: this.roundCount, turn: this.turnCount, currentId: this.currentId,
      phase: this.phase, finalDuel: this.finalDuel, rule: this.rule, pendingAsk: this.pendingAsk,
    };
  }
}

export { wait };
