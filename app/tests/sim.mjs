// 规则引擎无界面压力测试：让本地性格策略代打全部 6 人，跑 N 局，检查异常、死循环与结算。
import { Game } from '../public/js/engine.js';
import { localRespond } from '../public/js/bot.js';
import { PARTNER_LIST } from '../public/js/data.js';

const N = Number(process.argv[2] || 20);
const bot = { respond: async (p, req, g) => localRespond(p, req, g) };
const stats = { games: 0, failed: 0, humanWins: 0, rounds: [], turns: [], errors: [], heroWins: {}, timeout: 0 };

function heroSets(i) {
  const lists = [
    ['firefly', 'danheng', 'silverwolf', 'kafka', 'march7th'],
    ['aventurine', 'blade', 'yaoguang', 'sunday', 'huohua'],
    ['guiji', 'kafka', 'march7th', 'firefly', 'silverwolf'],
    ['sparkle', 'evernight', 'danheng', 'blade', 'huohua'],
  ];
  return lists[i % lists.length];
}

for (let i = 0; i < N; i++) {
  // 纯规则压力模拟不需要真实等待 3 秒硬间隔；默认对局始终使用 engine.js 的 PLAY_INTERVAL_MS。
  const g = new Game({ aiHeroIds: heroSets(i), seed: 1000 + i * 7919, bot, simulateHuman: true, paceMs: 0, playIntervalMs: 0 });
  let timer;
  try {
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('TIMEOUT')), 8000); });
    await Promise.race([g.run(), timeout]);
    clearTimeout(timer);
    if (!g.over || !g.result?.winners?.length) throw new Error('对局未正常结束');
    stats.games++; stats.rounds.push(g.roundCount); stats.turns.push(g.turnCount);
    if (g.winnerIds.includes('C')) stats.humanWins++;
    const h = g.byId[g.winnerIds[0]].heroId; stats.heroWins[h] = (stats.heroWins[h] || 0) + 1;
    if (i === 0) console.log('SAMPLE LOG TAIL:\n' + g.logs.slice(-14).map((l) => l.text).join('\n'));
  } catch (e) {
    clearTimeout(timer); stats.failed++;
    if (String(e.message).includes('TIMEOUT')) stats.timeout++;
    stats.errors.push({ seed: 1000 + i * 7919, msg: e.stack || String(e), lastLogs: g.logs.slice(-8).map((l) => l.text), pendingAsk: g.pendingAsk?.type, current: g.currentId, turn: g.turnCount, ctx: g.logs.slice(-3).map(l=>l.text) });
    if (stats.failed <= 3) console.log('FAIL', stats.errors[stats.failed - 1]);
  }
}
const avg = (a) => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-';
console.log(JSON.stringify({ ...stats, errors: stats.errors.map((e) => ({ seed: e.seed, msg: String(e.msg).split('\n')[0], lastLogs: e.lastLogs.slice(-3), pendingAsk: e.pendingAsk, current: e.current, turn: e.turn, ctx: e.ctx })), avgRounds: avg(stats.rounds), avgTurns: avg(stats.turns) }, null, 1));
process.exit(stats.failed ? 1 : 0);
