// 本地性格策略：没有 API 或 LLM 输出非法时的可靠后备。
// 出牌只看公开信息（小点心/手牌数/搭伙/明置身份），不读取其他玩家的暗牌。
import { CARD_DEFS, HEROES, cardName } from './data.js';

export function localRespond(player, request, game) {
  const options = request.options || [];
  const pick = (o) => o || { type: 'pass' };
  switch (request.type) {
    case 'play': return choosePlay(player, options, game);
    case 'guard': {
      const g = options.find((o) => o.type === 'guard');
      if (!g) return pick();
      const dmg = request.damagePreview || 1;
      const partner = game.partnerOf(player);
      const low = player.hp <= dmg;
      if (low || dmg >= 2 || game.finalDuel) return g;
      // 手里护很多也可以挡普通攻击
      const guards = player.hand.filter((c) => c.kind === 'guard').length;
      return guards >= 2 && player.hp <= 2 ? g : pick();
    }
    case 'negate': {
      const n = options.find((o) => o.type === 'negate'); if (!n) return pick();
      const kind = request.cardKind || '';
      if (kind === '拿来吧你') return player.hand.length >= 4 ? n : pick();
      if (kind === '吃货对决') {
        const eats = player.hand.filter((c) => CARD_DEFS[c.kind].eatLike).length;
        return eats <= 1 && player.hp <= 2 ? n : pick();
      }
      // 群体事件：如果没有应对牌或只有1点小点心才抵消
      const hasAnswer = kind === '饼从天降' ? player.hand.some((c) => CARD_DEFS[c.kind].eatLike) : player.hand.some((c) => c.kind === 'guard');
      return (!hasAnswer && player.hp <= 2) ? n : pick();
    }
    case 'eat_respond': {
      const eats = options.filter((o) => o.type === 'eat');
      if (!eats.length) return pick();
      // 优先用普通【吃】，保留特殊吃
      eats.sort((a, b) => rankEat(a.kind) - rankEat(b.kind));
      return eats[0];
    }
    case 'guard_respond': {
      const g = options.find((o) => o.type === 'guard'); return g || pick();
    }
    case 'aid': {
      const aid = options.find((o) => o.type === 'aid'); if (!aid) return pick();
      const dyingId = request.dyingId;
      if (dyingId === player.id) return aid;
      const partner = game.partnerOf(player);
      if (partner && partner.id === dyingId) return aid;
      const dying = game.byId[dyingId];
      // 不救公开的对手/伪装怀疑对象；对其他人保留一定善意
      if (dying?.id === game.hookState.sparkleSecret) return pick();
      if (player.hp >= 2 && player.hand.length <= 4 && game.rand() < 0.38) return aid;
      return pick();
    }
    case 'duel_eat': {
      const eats = options.filter((o) => o.type === 'duel');
      eats.sort((a, b) => rankEat(a.kind) - rankEat(b.kind));
      return eats[0] || pick();
    }
    case 'multi_extra': {
      const ms = options.filter((o) => o.type === 'multi');
      if (!ms.length || player.hand.length < 2) return pick();
      const partner = game.partnerOf(player);
      // 优先打残血且不是搭子的人
      ms.sort((a, b) => scoreTargetForAi(player, game.byId[a.targetId], game) - scoreTargetForAi(player, game.byId[b.targetId], game));
      const best = ms[0]; const target = game.byId[best.targetId];
      if (!game.finalDuel && target && partner && target.id === partner.id) return pick();
      // 有高价值手牌时留牌，除非能收掉残血
      if (target.hp <= 1 || player.hand.length >= 3) return best;
      return game.rand() < 0.55 ? best : pick();
    }
    case 'selective': {
      const target = game.byId[request.targetId];
      if (target && target.hand.length >= 2 && target.hp >= 2 && options.some((o) => o.type === 'discard')) {
        const d = options.find((o) => o.type === 'discard'); return d;
      }
      return options.find((o) => o.type === 'damage') || pick();
    }
    case 'discard': {
      const count = Math.min(request.count || 1, player.hand.length);
      const sorted = [...player.hand].sort((a, b) => discardScore(a) - discardScore(b));
      return { type: 'discard', cardIds: sorted.slice(0, count).map((c) => c.uid) };
    }
    default: return pick();
  }
}

function rankEat(kind) { return kind === 'eat' ? 0 : 1; }
function discardScore(c) { return ({ guard: 4, cake: 5, cute_escape: 3, eat: 2, feast: 1, feast2: 1 })[c.kind] ?? 2; }

function scoreTargetForAi(p, t, g) {
  if (!t || !t.alive) return 99;
  let s = 10;
  if (!g.finalDuel && g.partnerOf(p)?.id === t.id) s += 25;
  s -= (4 - t.hp) * 4;               // 血越少越优先
  if (t.hp === 1) s -= 6;            // 可以尝试收掉
  if (t.hand.length === 0) s -= 3;   // 空手更容易命中
  if (t.id === 'C') s -= 1;          // 人类通常会针对 AI，AI 稍微优先照顾
  if (g.currentId === t.id) s -= 2;  // 不给他回合
  if (t.heroId === 'firefly' || t.heroId === 'kafka') s -= 2;
  if (t.heroId === 'march7th') s -= 1;
  if (g.rule && g.rule.type === 'eat' && p.allySkillId === 'ally.sunday.decree_exemption') s -= 1;
  return s;
}

function choosePlay(p, options, g) {
  const playOpts = options.filter((o) => o.type !== 'end');
  if (!playOpts.length) return { type: 'end' };
  const partner = g.partnerOf(p);
  const scored = [];
  for (const o of playOpts) {
    let s = -99;
    if (o.type === 'play') {
      const kind = o.kind, def = CARD_DEFS[kind]; const target = o.targetId ? g.byId[o.targetId] : null;
      if (kind === 'surprise_box') s = 8.5;
      else if (kind === 'cake') s = g.finalDuel ? (p.hp <= 1 ? 7.5 : 0.4) : (p.hp <= 2 ? 8.4 : (p.hp === 3 && p.maxHp <= 3 ? 6.2 : (p.hp === p.maxHp - 1 && p.hand.length > p.hp ? 4.5 : 1.2)));
      else if (kind === 'feast') {
        const eats = p.hand.filter((c) => CARD_DEFS[c.kind].eatLike && c.uid !== o.cardId).length;
        s = eats >= 2 && p.hp >= 2 ? 7.4 : (eats >= 1 && p.hp <= 2 ? 5.2 : 1);
      } else if (kind === 'grab') {
        s = target && target.hand.length >= 2 ? 6.1 : 0.5;
        if (!g.finalDuel && target && partner && target.id === partner.id) s = -1;
      } else if (kind === 'cookie_shower' || kind === 'devour_storm') {
        const enemies = g.alivePlayers.filter((t) => t.id !== p.id);
        const partnersAlive = g.finalDuel ? 0 : enemies.filter((t) => partner && t.id === partner.id).length;
        s = 4.5 + enemies.length * 0.7 - partnersAlive * 3.5;
        // 自己残血时少用群攻拉仇恨
        if (p.hp <= 1) s -= 1.5;
      } else if (kind === 'foodie_duel') {
        const myEats = p.hand.filter((c) => CARD_DEFS[c.kind].eatLike).length;
        s = 3.5 + Math.min(3, myEats);
        if (!g.finalDuel && target && target.id === partner?.id) s = -1;
        if (target) s += (4 - target.hp) * 0.35;
      } else if (def.eatLike) {
        if (!target) s = 0;
        else {
          s = 8.3 - scoreTargetForAi(p, target, g) * 0.38;
          if (!g.finalDuel && partner && target.id === partner.id) s -= 9;
          if (kind === 'hearty_eat' && target.hand.length === 0) s += 2.2;
          if (kind === 'multi_eat' && p.hand.length >= 2 && g.alivePlayers.length >= 3) s += 1.2;
          if (kind === 'selective_eat' && target.hand.length >= 2) s += 0.8;
          // 手里有 feast 时，先开 feast
          if (!g.finalDuel && p.hand.some((c) => c.kind === 'feast') && !p.unlimitedEat && p.hp >= 2) s -= 1.2;
          // 如果一回合只能吃一次，把普通吃留到后面，先用特殊吃
          if (kind !== 'eat' && p.eatUsed >= 1) s += 0.3;
        }
      }
    } else if (o.type === 'skill') {
      if (o.skill === 'blade_pain') {
        const eats = p.hand.filter((c) => CARD_DEFS[c.kind].eatLike).length;
        s = (p.hp >= 3 && eats >= 1 && !g.turnFlags?.bladePain) ? 6.8 : -5;
      } else if (o.skill === 'give_cards') {
        const target = g.byId[o.targetId];
        s = (p.hand.length >= 3 && p.hp < p.maxHp) ? 6.6 : 0;
        if (!g.finalDuel && partner && target && target.id === partner.id) s += 1.2;
        if (target && target.id === 'C') s += 0.8;
        // 给了牌自己也回血，但会让对方更强；手牌太多时值得
        if (p.hand.length <= 2) s -= 3;
      } else if (o.skill === 'all_or_nothing') {
        s = p.hand.length >= 4 ? 3.8 : 0.2;
        // 如果手里全是不能出的牌（比如只有护和萌混过关），适合发动
        if (p.hand.every((c) => c.kind === 'guard' || c.kind === 'cute_escape')) s += 4;
      } else if (o.skill === 'word_spirit') {
        const target = g.byId[o.targetId], subject = g.byId[o.subjectId];
        if (!target || !subject) s = -1;
        else {
          s = 5.9;
          if (!g.finalDuel && partner && target.id === partner.id) s -= 6;
          if (!g.finalDuel && partner && subject.id === partner.id) s -= 6;
          s += (4 - subject.hp) * 0.55;
          if (target.heroId === 'trailblazer') s += 0.8; // 限制人类一个回合
          if (target.hand.length <= 1) s += 1;
        }
      }
    }
    // 加入一点随机扰动，避免每局完全一样
    scored.push({ o, s: s + g.rand() * 0.55 });
  }
  scored.sort((a, b) => b.s - a.s);
  const best = scored[0];
  if (!best || best.s < 2.2) return { type: 'end' };
  return best.o;
}
