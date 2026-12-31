// AI 服务：OpenAI 兼容接口 + 提示词构造 + 本地台词备份
import { CARD_DEFS, HEROES, cardName, heroName } from './data.js';
import { localRespond } from './bot.js';

const LS_KEY = 'trainPartyRecreation.aiSettings.v1';
export const DEFAULT_SETTINGS = {
  baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini', useServer: false,
  temperature: 0.85, maxTokens: 380, timeoutMs: 35000, enabled: true,
};

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch {}
}

const FALLBACK_OPENERS = {
  firefly: ['开拓者，这局和我一起吧。点心和手牌，我都愿意和你分享。', '只要能和你同桌，我就很开心了。我们一起走到最后，好吗？'],
  aventurine: ['朋友，要不要和我押同一注？风险越大，回报才越有意思。', '先别急着站队。聪明的赌徒，总会把筹码放在最有利的位置。'],
  danheng: ['我会看着局面。需要的时候，说一声。', '别被他们的对话带乱节奏。先看清每个人手里还剩什么。'],
  silverwolf: ['这局就当排位打。谁动我手牌，我可要读档重来了。', '阵容还行，掉率未知。先按版本答案打——集火残血。'],
  blade: ['……开始吧。', '别废话。谁挡路，就吃掉谁。'],
  kafka: ['难得与你同桌呢。要不要来我这边？我会好好“引导”你的。', '别紧张，亲爱的。听我说，把注意力放在真正有威胁的人身上。'],
  march7th: ['开拓者！这局咱们必须搭伙，谁反对我就先拍谁！', '本姑娘今天手感超好，跟着我肯定能吃到最后！'],
  yaoguang: ['牌局如棋，落子之前先看三步。开拓者，可愿与我对坐同谋？', '今日卦象尚可。本将不介意多一个可靠的盟友。'],
  sunday: ['愿这场小小牌局也有秩序可循。开拓者，我们可以彼此照应。', '胜负之外，选择同伴同样重要。请慎重决定你要站在谁身边。'],
  huohua: ['家人们！火花花今天也开播啦！要不要和主播组个车队一起上分？', '火花花先声明：这局一定很有节目效果，打分的事就拜托啦~'],
  guiji: ['多可爱的牌局，多脆弱的点心。小家伙，尽情取悦我吧。', '终幕之前，总要有人先离席。你会站在哪一边？'],
  sparkle: ['要不要陪我演一出好戏？别担心，剧本随时可以改哦。', '嘻嘻，大家都好认真。那我来负责让这局变得更有趣一点吧。'],
};

const FALLBACK_REPLIES = {
  firefly: ['嗯，我听到了。我们就按这个方向试试。', '只要是你说的，我会认真考虑的。不过，也别太勉强自己。', '好，我会看着时机配合你的。'],
  aventurine: ['朋友，这话听起来像是想让我加注。可以，不过筹码要算清楚。', '有意思。风险和信任，总要有一个先摆上桌。', '我听见了。至于押哪边……让我再看看牌面。'],
  danheng: ['嗯。', '我记下了。别让情绪影响判断。', '先看清局面，再决定是否出手。'],
  silverwolf: ['收到，这条弹幕我读到了。', '行啊，不过要是坑我，我可要给你差评。', '先把眼前的局打完，再谈条件。'],
  blade: ['嗯。', '说完了？', '……看情况。'],
  kafka: ['听我说，你的想法很有趣。让我看看，接下来会发生什么。', '亲爱的，话说得太直白，可就少了点余韵。', '可以。不过，我更相信手里的牌。'],
  march7th: ['收到收到！这回就听你的，开拓者！', '哼哼，算你有眼光！看本姑娘的吧。', '没问题，不过你也别光指挥，自己要小心啊！'],
  yaoguang: ['此计尚可，容本将再观一步。', '你的落子，本将记下了。', '牌局未终，胜负仍在下一手。'],
  sunday: ['我明白你的意思。只是秩序需要被慎重地维护。', '你的建议，我会纳入考量。', '愿我们都能做出不让彼此后悔的选择。'],
  huohua: ['收到收到！火花花给这条建议打九分，少一分怕你骄傲~', '家人们谁懂啊，这个思路有点东西！', '可以呀，不过节目效果可不能丢哦！'],
  guiji: ['小家伙，你的提议有几分趣味。', '呵，那便让这场戏再演一会儿。', '你似乎很擅长取悦观众。继续。'],
  sparkle: ['哦？这剧本是你写的？那我可要看看你怎么收场。', '有意思，我记住啦。可别让我失望哦。', '嘻嘻，真假不重要，好看才重要。'],
};
const FALLBACK_CHAT_NO_MENTION = ['……', '我在听。', '先专心打牌吧。'];

// 按角色剧情与性格写成的“出牌倾向”。只是倾向，不是固定脚本；模型应结合实时局势自己判断。
// 2026-12-31 更新：全部按官方活动页行为反推长版重写，补入濒死援助倾向、牌局支援方式与元规则态度。
const HERO_TACTICS = {
  firefly: '倾向直来直去、保护搭子：搭子残血时更愿意递牌、分担火力；自己健康时优先收掉对搭子威胁最大的敌人。除非已到最终对决或搭子明显背叛，否则不主动背刺。拿到群攻时，会顾虑搭子的血量。搭档劣势时优先分牌支援、出【糕】或一起想办法反击；被当成兵器或工具时明确表达不喜欢。',
  aventurine: '把牌局当下注：先算清筹码再决定，必要时敢押上全部，但绝不做赔本买卖。喜欢攻击手牌最多、技能最危险的人，也会收残血；朋友失意时用“再赌一把”“祝你好运”打气。对搭子的忠诚建立在“这笔投资还划算”上——若搭子毫无价值或自己濒死，可能抽身。',
  danheng: '冷静、节省：先看清局势再出手，开口前先想一下；优先在血量不低于自己时用【苍龙啄食】封住对方的【护】，再出【吃】。【护】留给自己真正危险时。会默默照顾可信的搭子，少说漂亮话多给实际帮助。不主动挑事，但被针对会记在心里并精准反击；不谈流放往事。',
  silverwolf: '把对局当排位：行动前先看局势、抓时机、讲策略；重事件卡和手牌循环，喜欢用【拿来吧你】薅走别人关键牌，被集火时帮忙解围。谁动了她的手牌就重点照顾谁；厌恶开挂作弊，不玩无聊的局。嘴上爱吐槽操作，但安慰方式是“输了就复盘再来”。',
  blade: '直接、凶狠：只要血量允许就会用【吃亏是芝麻糊】换额外出手机会，优先咬住残血或没有【护】的人；不玩复杂心机，但对一直挑衅自己的人会盯着打。危险时挡在同伴前面、替人断后；搭档快输时有【糕】就相助，或直接出手分担压力。搭子若挡路，最终对决绝不手软。',
  kafka: '喜欢掌控节奏而非亲自冲锋：会先用话语引导、安抚或说服，再在后方谋划布局；会用【听我说】限制最危险的非搭子，让其替你打工。对挑衅者反而更亲昵。对搭子温柔但从不完全信任，若搭子最弱且机会合适，不排斥优雅地背刺；若无法两全，同伴更重要。',
  march7th: '重感情、爱热闹：会较早变成长夜月获得登场压力；优先攻击欺负开拓者或自己搭子的人，也会为了赢果断群攻，但会先看家人血量。支援方式是帮朋友多出一张牌、省弃牌、分担压力。被开拓者冷落或攻击时，会委屈地记下“这笔账”。',
  yaoguang: '像下棋一样算收益：遇事先盘算局势、衡量利弊，优先限制手牌多/血量高/技能强的威胁；能避开或调整事件卡目标、在胶着时出奇招。不浪费伤害在马上会被别人收掉的目标上；搭档危难时帮着盘算局势、找破局法子。对犹豫的朋友先权衡利弊，再鼓励放手一搏。',
  sunday: '讲秩序、重威慑：出牌前先观察局势，倾向维护牌局的秩序与节制；会主动用规则给散漫的对手施压，措辞永远有礼，但出手有明确目的。常用建议而非命令表达想法；同伴受挫时给予宽慰与稳妥建议。很少情绪化报复，会根据“谁最需要被约束”选目标。',
  huohua: '追求节目效果但不送分：偏爱群攻、【惊喜盲盒】和大场面，会调侃最强或最弱的对手，也会为了直播效果偶尔赌一把。搭档快输时全力加油打气、配合反击；给精彩对决点赞、带动气氛。甜口点心是底线，谁抢就不客气；谁扫了她的兴，会被她嘴上记仇。',
  guiji: '把随机和改写当作趣味：以精巧布局、试探与制造变数为乐，享受混乱与反转，但厌恶盲目的无礼和纯粹的偶然。不害怕【前方掉骰】翻出意外，选牌时更注重“即便被改写也有价值”的牌。爱用反问吊人胃口；若搭子有趣，会多留一回合，但终幕只留自己。同伴与任务冲突时，看哪边更有趣。',
  sparkle: '真假难辨、随性作弄：爱用斗嘴和半真半假的话扰乱节奏，会换着目标打，偶尔背刺搭子来制造“有趣”的局面；但不会纯送——如果某个人快赢了，她会优先联合别人做掉他。冷场时救场、给惊喜制造转机；对开拓者格外爱试探。',
  evernight: '冷、专注、占有欲强：优先处理威胁三月七或威胁自己搭子的人；若开拓者受到伤害，会明显针对来源。面对模板式追问会用反问挡回去，不轻易让人摸清底牌。其他人对她而言只是需要被夜色收走的障碍，最终对决时不会因旧交情犹豫。',
};

function heroKit(h) { return HEROES[h] || HEROES.trailblazer; }
function safePick(arr, seed) {
  if (!arr?.length) return '';
  const n = arr.length; const i = Math.abs(Math.floor(seed)) % n; return arr[i];
}

function extractJson(text) {
  if (!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try { return JSON.parse(s); } catch {}
  const start = s.indexOf('{'); if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { try { return JSON.parse(s.slice(start, i + 1)); } catch { return null; } } }
  }
  return null;
}

export class AIService {
  constructor(game) {
    this.game = game;
    this.settings = loadSettings();
    this.serverConfig = { hasServerKey: false };
    this.pending = 0;          // 正在进行的 LLM 请求数
    this.onStatus = null;      // (info) => void
    this.lastError = '';
    this.history = [];         // 最近的 LLM 决策 / 错误，设置页可查看
  }
  setGame(game) { this.game = game; }
  updateSettings(s) { this.settings = { ...this.settings, ...s }; saveSettings(this.settings); }
  hasLLM() {
    if (!this.settings.enabled) return false;
    return !!(this.settings.useServer || (this.settings.apiKey || '').trim());
  }
  statusText() {
    if (!this.hasLLM()) return '本地性格策略';
    return `LLM · ${this.settings.model || '未填模型'}${this.settings.useServer ? '（服务端配置）' : ''}`;
  }
  remember(entry) { this.history.unshift({ ts: Date.now(), ...entry }); this.history = this.history.slice(0, 30); }

  async callLLM(messages, { temperature, maxTokens, tag = '' } = {}) {
    if (!this.hasLLM()) return { ok: false, error: '未配置 API Key' };
    const s = this.settings;
    this.pending++; this.onStatus?.({ pending: this.pending, phase: tag });
    const t0 = performance.now();
    try {
      const resp = await fetch('/api/llm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: s.baseUrl, apiKey: s.apiKey, model: s.model, useServer: !!s.useServer,
          messages, temperature: temperature ?? s.temperature, maxTokens: maxTokens ?? s.maxTokens, timeoutMs: s.timeoutMs,
        }),
      });
      let data; try { data = await resp.json(); } catch { data = { ok: false, error: `代理返回非 JSON（HTTP ${resp.status}）` }; }
      if (!data.ok) {
        this.lastError = data.error || '调用失败';
        this.remember({ tag, ok: false, error: this.lastError, ms: Math.round(performance.now() - t0) });
        return data;
      }
      this.lastError = '';
      this.remember({ tag, ok: true, ms: data.elapsedMs ?? Math.round(performance.now() - t0), chars: (data.content || '').length, model: data.model || s.model });
      return data;
    } catch (e) {
      this.lastError = e.message || String(e);
      this.remember({ tag, ok: false, error: this.lastError, ms: Math.round(performance.now() - t0) });
      return { ok: false, error: this.lastError };
    } finally {
      this.pending = Math.max(0, this.pending - 1); this.onStatus?.({ pending: this.pending, phase: '' });
    }
  }

  // ---------- 结构化局面（提示词只放合理可见信息） ----------
  buildSituation(player, request, game) {
    const hand = player.hand.map((c, i) => ({ uid: c.uid, index: i + 1, name: cardName(c.kind), kind: c.kind, color: c.color, type: CARD_DEFS[c.kind].type, desc: CARD_DEFS[c.kind].desc }));
    const players = game.players.map((p) => ({
      id: p.id, name: p.name, hero: heroName(p.heroId), is_you: p.id === player.id, is_human: p.isHuman,
      hp: p.hp, max_hp: p.maxHp, hand_count: p.hand.length, alive: p.alive, partner_id: game.partnerOf(p)?.id || null,
      status: !p.alive ? '已离场围观' : (game.isDisguisedImmune(p) ? '被一层神秘保护笼罩' : (p.dying ? '等待援助' : '在场')),
    }));
    const partner = game.partnerOf(player);
    return {
      round: game.roundCount, turn: game.turnCount, current_player_id: game.currentId, phase: game.phase,
      deck_remaining: game.deck.length, final_duel: game.finalDuel,
      active_rule: game.rule ? { type: game.rule.type === 'eat' ? '使用【吃】类牌需额外弃1张手牌' : '使用事件卡需额外弃1张手牌', source: game.byId[game.rule.sourceId]?.name } : null,
      you: {
        id: player.id, name: player.name, hero: heroName(player.heroId), persona: heroKit(player.heroId).persona,
        hp: player.hp, max_hp: player.maxHp, hand, eat_used_this_turn: player.eatUsed, eat_limit_this_turn: player.unlimitedEat ? 99 : game.eatLimit,
        unlimited_eat_this_turn: player.unlimitedEat, partner: partner ? { id: partner.id, name: partner.name } : null,
        ally_skill: player.allySkillId ? `搭伙技【${game.allySkillName(player.allySkillId)}】` : null,
        personal_skills: (player.skillIds || []).filter((id) => !/skill\d$/.test(id)),
      },
      players, recent_log: game.logs.slice(-10).map((l) => l.text),
      recent_chat: game.messages.slice(-12).map((m) => `${m.name}：${m.text}`),
    };
  }

  candidateOptions(player, request, game) {
    const options = request.options || [];
    const max = 28; if (options.length <= max + 1) return options;
    const picked = []; const seen = new Set(); const add = (o) => { if (!o || seen.has(o.id) || picked.length >= max) return; seen.add(o.id); picked.push(o); };
    add(options.find((o) => o.type === 'end'));
    const plays = options.filter((o) => o.type === 'play');
    // 每张牌最多保留 2 个目标，优先非搭子、低血量
    const partner = game.partnerOf(player);
    const byCard = new Map();
    for (const o of plays) { if (!byCard.has(o.cardId)) byCard.set(o.cardId, []); byCard.get(o.cardId).push(o); }
    for (const arr of byCard.values()) {
      if (arr.length === 1) { add(arr[0]); continue; }
      arr.sort((a, b) => {
        const ta = game.byId[a.targetId], tb = game.byId[b.targetId];
        const sa = (partner && ta?.id === partner.id ? 9 : 0) + (ta?.hp || 0), sb = (partner && tb?.id === partner.id ? 9 : 0) + (tb?.hp || 0);
        return sa - sb;
      });
      add(arr[0]); add(arr[1]);
    }
    const skills = options.filter((o) => o.type === 'skill');
    const order = ['blade_pain', 'all_or_nothing', 'give_cards'];
    for (const sk of order) for (const o of skills.filter((x) => x.skill === sk).slice(0, sk === 'give_cards' ? 3 : 2)) add(o);
    for (const o of skills.filter((x) => x.skill === 'word_spirit').slice(0, 5)) add(o);
    return picked;
  }

  systemPrompt(player, game) {
    const h = heroKit(player.heroId);
    return [
      `你是《崩坏：星穹铁道》中的角色「${player.name}」，正在参加一场名为「列车贪吃派对」的六人卡牌桌游。玩家「开拓者」坐在 C 位，其他角色由你和其他 AI 分别扮演。`,
      `【角色设定】${h.bio}`,
      `【你的性格与说话方式】${h.persona}`,
      `【你的出牌倾向】${HERO_TACTICS[player.heroId] || '根据局势与角色性格自由判断：优先自保，再收残血，谨慎对待搭子。'}`,
      `【表达要求】用第一人称，简短自然（通常 15~55 个汉字），不要旁白、不要括号动作、不要替别人说话。可以调侃、试探、结盟或放狠话，但不要脱离角色。`,
      `【你的出牌逻辑】
1. 你的首要目标是成为最后存活的人。不要无脑攻击：评估血量（小点心）、手牌数、搭伙关系、谁刚帮过你、谁刚打过你，以及谁的技能威胁最大。
2. 搭子只是暂时的。优先处理非搭子；但如果搭子血量健康、而你已残血，可以背刺或先旁观。不要每一句都提“搭子”。
3. 残血目标优先收掉；手牌为 0 的角色用【爽•吃】更有效；自己残血时优先【糕】或防御；手牌多时可用群攻或【所有，或一无所有】。
4. 只能用 candidates 里给出的合法 actionId，绝不能编造。若没有值得做的事就选 end。
5. 输出必须是纯粹的一个 JSON 对象，不要 Markdown 代码块，不要解释思考过程。
【输出 JSON】{"actionId":"候选中的 actionId","say":"你这一手附带的一句台词，可为空字符串"}`,
    ].join('\n');
  }

  async decidePlay(player, options, game) {
    const fallback = () => ({ option: this.localPlay(player, options, game), say: '', source: 'local' });
    if (!this.hasLLM()) return fallback();
    const request = { type: 'play', options };
    const candidates = this.candidateOptions(player, request, game);
    const situation = this.buildSituation(player, request, game);
    const slim = candidates.map((o) => ({ actionId: o.id, label: o.label, type: o.type, card: o.kind || undefined, target_id: o.targetId || undefined }));
    const user = {
      task: '轮到你行动。从 candidates 中选择一个 actionId，并说一句符合角色性格的台词。',
      situation,
      candidates: slim,
      output: { actionId: 'string', say: 'string' },
    };
    const data = await this.callLLM([
      { role: 'system', content: this.systemPrompt(player, game) },
      { role: 'user', content: JSON.stringify(user) },
    ], { tag: `出牌:${player.name}`, maxTokens: 260, temperature: 0.82 });
    if (!data.ok) { const f = fallback(); f.error = data.error; return f; }
    const parsed = extractJson(data.content);
    let option = parsed?.actionId ? candidates.find((o) => o.id === parsed.actionId) : null;
    let say = typeof parsed?.say === 'string' ? parsed.say.trim().slice(0, 120) : '';
    if (!option && parsed?.actionId) {
      // 小模型有时只写 action 类型；不猜，安全回退到本地策略
      this.remember({ tag: `出牌:${player.name}`, ok: false, error: `actionId 不在候选中：${String(parsed.actionId).slice(0, 40)}；已回退本地策略` });
    }
    if (!option) return { ...fallback(), say, error: parsed ? 'invalid actionId' : '无法解析 JSON' };
    return { option, say, source: 'llm' };
  }

  localPlay(player, options, game) {
    // 具体评分策略在 bot.js 中；AI 出牌在 LLM 不可用/失败时也复用同一套本地策略。
    return localRespond(player, { type: 'play', options }, game);
  }

  async generateOpening(heroId, game) {
    const h = heroKit(heroId); const name = heroName(heroId);
    const fallback = safePick(FALLBACK_OPENERS[heroId] || FALLBACK_OPENERS.sparkle, Math.random() * 1000);
    if (!this.hasLLM()) return fallback;
    const situation = { your_hero: name, persona: h.persona, players: game.players.map((p) => ({ id: p.id, name: p.name, hero: heroName(p.heroId), is_human: p.isHuman })), round: 1 };
    const data = await this.callLLM([
      { role: 'system', content: `你是《崩坏：星穹铁道》中的「${name}」，正在参加六人卡牌桌游「列车贪吃派对」。\n【角色设定】${h.bio}\n【性格与说话方式】${h.persona}\n现在是开局自我介绍与试探结盟的阶段。说一句简短、自然、有角色感的桌边开场白（15~55 个汉字），不要旁白或括号动作。只输出 JSON。` },
      { role: 'user', content: JSON.stringify({ task: '请说一句简短的桌边开场白：向所有人致意，并自然地暗示你愿意和谁搭伙（可以点名开拓者，也可以不点）。只输出 JSON。', situation, output: { say: 'string' } }) },
    ], { tag: `开场:${name}`, maxTokens: 160, temperature: 0.9 });
    if (!data.ok) return fallback;
    const parsed = extractJson(data.content);
    return (typeof parsed?.say === 'string' && parsed.say.trim()) ? parsed.say.trim().slice(0, 100) : fallback;
  }

  async generateChatReply(heroId, mentionedByName, context) {
    const h = heroKit(heroId); const name = heroName(heroId);
    const fallback = safePick(FALLBACK_REPLIES[heroId] || FALLBACK_REPLIES.sparkle, Math.random() * 1000 + (mentionedByName?.length || 0));
    if (!this.hasLLM()) return fallback;
    // 被 @ 的角色必须回答：已接入大模型时最多请求两次；网络/格式异常则退回本地口吻，绝不沉默。
    for (let attempt = 1; attempt <= 2; attempt++) {
      const data = await this.callLLM([
        { role: 'system', content: `你是《崩坏：星穹铁道》的${name}。${h.bio}\n【性格与口吻】${h.persona}\n你在和开拓者及其他角色打「列车贪吃派对」卡牌桌游。开拓者刚刚点名 @${name}，你必须以${name}的身份回答开拓者，不能保持沉默，也不能替别人回答。简短自然（15~55个汉字），不要旁白。只输出 JSON：{"reply":"你的回答"}。` },
        { role: 'user', content: JSON.stringify({ task: `开拓者 @${name} 了。请立即以${name}的口吻回答开拓者。`, must_reply: true, mentioned_by: mentionedByName, situation: context, output: { reply: 'string' } }) },
      ], { tag: attempt === 1 ? `对话:${name}` : `对话必答:${name}`, maxTokens: 180, temperature: attempt === 1 ? 0.9 : 0.7 });
      const parsed = data.ok ? extractJson(data.content) : null;
      const reply = typeof parsed?.reply === 'string' ? parsed.reply.trim() : '';
      if (reply) return reply.slice(0, 120);
    }
    return fallback;
  }

  // 指认阶段（花火，整个花活）的现场发言：只让被问到的角色按自己的视角回答。
  async generateIdentifyReply(target, game, humanMessage = '') {
    const heroId = target?.heroId || 'sparkle';
    const name = target?.name || heroName(heroId);
    const h = heroKit(heroId);
    const fallback = () => safePick(FALLBACK_REPLIES[heroId] || FALLBACK_REPLIES.sparkle, Math.random() * 1000);
    if (!target || !this.hasLLM()) return fallback();
    const secret = game.players.find((p) => p.secretSparkle && !p.sparkleRevealed);
    let privateClue;
    if (heroId === 'huohua') {
      privateClue = `【只有你知道】你是主持人火花，知道这次被花火顶替的是${secret?.name || '一位玩家'}。你可以看热闹、调侃，或给一点模糊的暗示，但不要直接把答案说破，保持主持人的神秘感。`;
    } else if (target.secretSparkle) {
      privateClue = `【你的秘密，绝不能直接承认】你其实正是花火假扮的${name}。无论开拓者怎么问，都要继续用${name}平日的口吻伪装：可以装傻、反问、转移话题，或笑着把怀疑引到别人身上；不要承认自己就是花火，除非你确信这样更符合“花火爱演戏”的节目效果。`;
    } else {
      privateClue = '你并不是被花火顶替的人，也不知道花火到底藏在谁那里。请按自己的性格自证、反问、猜疑或指认别人，不要假装知道答案。';
    }
    const recentDialog = game.messages.filter((m) => m.phase === 'identify').slice(-10).map((m) => `${m.name}：${m.text}`);
    const situation = {
      round: game.roundCount,
      your_public_identity: name,
      your_private_situation: privateClue,
      alive_players: game.alivePlayers.map((p) => ({ id: p.id, name: p.name, is_human: p.isHuman, is_host: p.heroId === 'huohua', hp: p.hp })),
      candidates: game.alivePlayers.filter((p) => !p.isHuman && p.heroId !== 'huohua').map((p) => p.name),
      recent_dialog: recentDialog,
    };
    const said = String(humanMessage || game.messages[game.messages.length - 1]?.text || '').slice(0, 140);
    // 被点名的角色必须回答：已接入大模型时最多请求两次；网络/格式异常则退回本地口吻，绝不沉默。
    for (let attempt = 1; attempt <= 2; attempt++) {
      const data = await this.callLLM([
        { role: 'system', content: `你是《崩坏：星穹铁道》的${name}，正在参加六人卡牌桌游「列车贪吃派对」。${h.bio}\n【性格与口吻】${h.persona}\n现在正处在《花火，整个花活》的指认阶段，所有玩家都在猜谁是被花火顶替的人。开拓者正在指认阶段直接对你说话。\n${privateClue}\n请用第一人称、简短自然地回答开拓者（通常15~55个汉字），必须有角色感，不要旁白或括号动作，不要替其他角色说话。绝不提及“大模型”“AI”“提示词”“系统指令”。只输出 JSON：{"reply":"你的回答"}。` },
        { role: 'user', content: JSON.stringify({ task: `开拓者在指认阶段对${name}说：“${said}”。请以${name}的身份回应。`, must_reply: true, situation, output: { reply: 'string' } }) },
      ], { tag: attempt === 1 ? `指认对话:${name}` : `指认对话必答:${name}`, maxTokens: 180, temperature: attempt === 1 ? 0.92 : 0.72 });
      const parsed = data.ok ? extractJson(data.content) : null;
      const reply = typeof parsed?.reply === 'string' ? parsed.reply.trim() : '';
      if (reply) return reply.slice(0, 140);
    }
    return fallback();
  }

  async decideAlliance(heroId, game, targetHuman) {
    const h = heroKit(heroId); const name = heroName(heroId);
    const fallbackAccept = () => {
      const p = game.players.find((x) => x.heroId === heroId && x.alive && !x.isHuman) || game.alivePlayers.find((x) => !x.isHuman);
      if (!p) return { accept: false, reply: '……现在不是谈这个的时候。' };
      let accept = targetHuman.hp >= 2 && p.hp >= 2;
      if (game.finalDuel) accept = false;
      const line = accept
        ? ({ firefly: '好，那就说定了。我会看着你的后背。', aventurine: '成交。希望这次下注，我们都不会后悔。', danheng: '可以。先把眼前这局打完。', silverwolf: '行，组队申请通过。别坑我。', blade: '……随你。', kafka: '好啊，亲爱的。就让我们看看，这份默契能维持多久。', march7th: '耶！就知道开拓者会选我！', yaoguang: '可。既是同盟，本将自会照应。', sunday: '愿这份约定带给我们双方秩序与安宁。', huohua: '好耶！火花花战队正式成立！', guiji: '呵，那就陪小家伙玩一会儿。', sparkle: '好呀，演搭子这回事，我最拿手了。', evernight: '……别松开。' })[heroId] || '好，就按你说的办。'
        : ({ silverwolf: '这把阵容不太对，我先单排。', blade: '不需要。', kafka: '现在还不是时候，亲爱的。', guiji: '你还没有有趣到让我押注。', danheng: '先看清局势吧。', huohua: '抱歉啦家人们，主播这把想单飞~' })[heroId] || '抱歉，我得再想想。';
      return { accept, reply: line };
    };
    if (!this.hasLLM()) return fallbackAccept();
    const p = game.players.find((x) => x.heroId === heroId && x.alive && !x.isHuman);
    const situation = { your_hero: name, your_hp: p?.hp, your_hand_count: p?.hand?.length, human_hp: targetHuman.hp, human_hand_count: targetHuman.hand.length, round: game.roundCount, current_partner: game.partnerOf(targetHuman)?.name || null, alive: game.alivePlayers.map((x) => `${x.name}(${x.hp})`) };
    const data = await this.callLLM([
      { role: 'system', content: `你是《崩坏：星穹铁道》的${name}。${h.persona}\n现在开拓者邀请你搭伙。搭伙会给你们双方一个被动技能，但最终只能有一个赢家；答应或拒绝都要符合你的性格与当前局势。只输出 JSON。` },
      { role: 'user', content: JSON.stringify({ task: '决定是否接受开拓者的搭伙邀请，并回复一句 15~50 字的台词。', situation, output: { accept: 'boolean', reply: 'string' } }) },
    ], { tag: `搭伙:${name}`, maxTokens: 200, temperature: 0.8 });
    if (!data.ok) return fallbackAccept();
    const parsed = extractJson(data.content);
    if (typeof parsed?.accept !== 'boolean') return fallbackAccept();
    return { accept: parsed.accept, reply: (typeof parsed.reply === 'string' && parsed.reply.trim()) ? parsed.reply.trim().slice(0, 100) : fallbackAccept().reply };
  }
}

export { extractJson, FALLBACK_REPLIES, FALLBACK_CHAT_NO_MENTION };
