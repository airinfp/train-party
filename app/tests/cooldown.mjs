// 规则层回归：主动出一张牌 / 发动一次主动技能后，下一次主动操作必须等满 3 秒。
import { Game, PLAY_INTERVAL_MS } from '../public/js/engine.js';
import { localRespond } from '../public/js/bot.js';

const bot = { respond: async (p, req, g) => localRespond(p, req, g) };
if (PLAY_INTERVAL_MS !== 3000) throw new Error(`规则常量应为 3000ms，实际 ${PLAY_INTERVAL_MS}`);

const g = new Game({
  aiHeroIds: ['firefly', 'danheng', 'silverwolf', 'kafka', 'march7th'],
  seed: 42, bot, simulateHuman: true, paceMs: 0,
});
if (g.playIntervalMs !== 3000) throw new Error(`对局默认出牌间隔应为 3000ms，实际 ${g.playIntervalMs}`);

const p = g.byId.A;
p.hand.push({ uid: 'cooldown-feast', kind: 'feast', color: 'yellow' });
p.hand.push({ uid: 'cooldown-box', kind: 'surprise_box', color: 'yellow' });

const r1 = await g.executeAction(p, { type: 'play', cardId: 'cooldown-feast', kind: 'feast' });
if (!r1.success) throw new Error('第一张牌出牌失败：' + r1.reason);
const t1 = Date.now();
if (g.playCooldownRemaining() < 2900) throw new Error('第一张牌后没有立即进入 3 秒间隔');

const r2 = await g.executeAction(p, { type: 'play', cardId: 'cooldown-box', kind: 'surprise_box' });
if (!r2.success) throw new Error('第二张牌出牌失败：' + r2.reason);
const elapsed = Date.now() - t1;
if (elapsed < 2950) throw new Error(`规则层未拦住连续出牌：间隔仅 ${elapsed}ms`);
console.log(`OK：规则层强制间隔 ${elapsed}ms（要求 ≥ 3000ms；同一执行入口覆盖人类 / 本地策略 / LLM）。`);
