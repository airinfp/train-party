// 小规则回归测试：确认最终对决不会给伤害额外 +1
import { Game } from '../public/js/engine.js';
import { localRespond } from '../public/js/bot.js';
import { RULES } from '../public/js/data.js';

const bot = { respond: async (p, req, g) => localRespond(p, req, g) };
const g = new Game({ aiHeroIds: ['firefly', 'danheng', 'silverwolf', 'kafka', 'march7th'], seed: 42, bot, simulateHuman: true });
const target = g.byId.F; const source = g.byId.A;
g.over = false; g.currentId = source.id; target.hp = target.maxHp;
g.finalDuel = true;
const lostInFinalDuel = await g.damage(target, 1, source, '【吃】', { noBox: true, ignoreImmune: true });
if (lostInFinalDuel !== 1 || target.hp !== target.maxHp - 1) throw new Error(`最终对决伤害异常：lost=${lostInFinalDuel}, hp=${target.hp}`);
target.hp = target.maxHp; g.finalDuel = false;
const lostNormal = await g.damage(target, 1, source, '【吃】', { noBox: true, ignoreImmune: true });
if (lostNormal !== 1 || target.hp !== target.maxHp - 1) throw new Error(`普通伤害异常：lost=${lostNormal}, hp=${target.hp}`);
const finalRule = RULES.find(([t]) => t === '最终对决')?.[1] || '';
if (!finalRule.includes('不额外增加') || /最终对决[\s\S]*伤害\s*\+/.test(finalRule)) throw new Error('规则文本仍写着最终对决加伤害：' + finalRule);
console.log('OK：最终对决中 1 点伤害仍只造成 1 点损失；普通阶段同样；规则文本一致。');
