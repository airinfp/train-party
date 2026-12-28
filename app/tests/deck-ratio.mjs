// 牌库比例回归：保留特殊吃与敞开肚皮；普通吃:特殊吃 = 2:1；敞开肚皮 = 4 张；其余按三国杀同规则权重。
import { DECK_RECIPE, CARD_ORDER } from '../public/js/data.js';
const expect = { eat: 38, multi_eat: 8, hearty_eat: 6, selective_eat: 5, feast: 4, guard: 31, cake: 16, cute_escape: 8, foodie_duel: 6, grab: 10, surprise_box: 8, cookie_shower: 6, devour_storm: 2 };
const total = Object.values(DECK_RECIPE).reduce((a, b) => a + b, 0);
if (total !== 148) throw new Error(`牌库总数 ${total} ≠ 148`);
for (const k of CARD_ORDER) { if ((DECK_RECIPE[k] || 0) !== (expect[k] || 0)) throw new Error(`${k} 数量 ${DECK_RECIPE[k]} ≠ ${expect[k] || 0}`); }
const normal = DECK_RECIPE.eat, special = DECK_RECIPE.multi_eat + DECK_RECIPE.hearty_eat + DECK_RECIPE.selective_eat;
if (normal !== special * 2) throw new Error(`普通吃:特殊吃 = ${normal}:${special}，不是 2:1`);
if (DECK_RECIPE.feast !== 4) throw new Error(`敞开肚皮应为 4 张，实际 ${DECK_RECIPE.feast}`);
// 其余八类保持上一版三国杀同规则权重放大后的张数
const other = { guard: 31, cake: 16, cute_escape: 8, foodie_duel: 6, grab: 10, surprise_box: 8, cookie_shower: 6, devour_storm: 2 };
for (const [k, n] of Object.entries(other)) if (DECK_RECIPE[k] !== n) throw new Error(`${k} 张数偏离：${DECK_RECIPE[k]} ≠ ${n}`);
console.log(`OK：148 张牌库；普通吃 ${normal}、特殊吃 ${special}（多•吃${DECK_RECIPE.multi_eat}/爽•吃${DECK_RECIPE.hearty_eat}/挑•吃${DECK_RECIPE.selective_eat}），比例 ${normal}:${special} = 2:1；敞开肚皮 ${DECK_RECIPE.feast} 张；其余牌张数保持不变。`);
