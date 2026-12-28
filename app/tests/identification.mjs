// 火花【花火，整个花活】指认阶段回归：人类选择目标、AI投票、票数统计、揭露身份、猜对者各摸2张。
import { Game } from '../public/js/engine.js';
import { localRespond } from '../public/js/bot.js';
const bot = { respond: async (p, req, g) => localRespond(p, req, g) };
const g = new Game({ aiHeroIds: ['firefly', 'danheng', 'silverwolf', 'huohua', 'kafka'], seed: 20261228, bot });
const secret = g.players.find((p) => p.secretSparkle);
if (!secret) throw new Error('没有生成被花火顶替的角色');
const host = g.players.find((p) => p.heroId === 'huohua');
if (!host) throw new Error('缺少主持人火花');
const maskedName = secret.name;
const promise = g.runIdentification();
await Promise.resolve();
const ask = g.pendingAsk;
if (!ask || ask.type !== 'identify' || ask.playerId !== 'C') throw new Error('没有进入指认阶段询问人类');
if (ask.options.length !== 4) throw new Error(`候选人应为 4 名非火花 AI，实际 ${ask.options.length}`);
if (ask.options.some((o) => o.targetId === host.id)) throw new Error('主持人火花不应成为候选人');
if (!ask.options.some((o) => o.targetId === secret.id)) throw new Error('被顶替者不在候选列表中');
// 人类选正确答案；让固定 2400ms 的结果展示在自动测试中跳过
const humanPick = ask.options.find((o) => o.targetId === secret.id);
g.simulateHuman = true;
g.resolveAsk(humanPick);
await promise;
const res = g.identificationResult;
// result 在等待后会清空；从 hookState 验证票数
const votes = g.hookState.sparkleVotes || [];
if (!votes.length) throw new Error('没有生成任何指认票');
const allowedTargets = new Set(ask.options.map((o) => o.targetId));
if (votes.some((v) => !allowedTargets.has(v.targetPlayerId))) throw new Error('出现了不在指认候选中的投票目标（包括不可被顶替的开拓者/主持人）');
if (votes.some((v) => v.voterPlayerId === host.id)) throw new Error('主持人火花不应参与投票');
if (votes.some((v) => v.voterPlayerId === secret.id && v.targetPlayerId === secret.id)) throw new Error('被顶替者不能指认自己');
const humanVote = votes.find((v) => v.voterPlayerId === 'C');
if (!humanVote?.correct || humanVote.targetPlayerId !== secret.id) throw new Error('人类的正确指认未被记录');
const before = Object.fromEntries(g.players.map((p) => [p.id, p.hand.length]));
const correctIds = new Set(votes.filter((v) => v.correct).map((v) => v.voterPlayerId));
// 取当前日志长度，后面验证摸牌记录
const logsBefore = g.logs.length;
g.revealSparkleIfNeeded(2);
if (secret.heroId !== 'sparkle' || secret.name !== '花火' || !secret.sparkleRevealed) throw new Error('花火身份未揭露');
if (!g.logs.slice(logsBefore).some((l) => l.text === `${maskedName}揭露身份为花火。`)) throw new Error('揭露日志没有保留被顶替前的名字');
for (const p of g.players) {
  const expected = before[p.id] + (correctIds.has(p.id) && p.alive ? 2 : 0);
  if (p.hand.length !== expected) throw new Error(`${p.name}手牌应 ${expected} 张，实际 ${p.hand.length}（猜中=${correctIds.has(p.id)}）`);
}
if (!g.logs.slice(logsBefore).some((l) => l.text.includes('指认正确') && l.text.includes('摸2张牌'))) throw new Error('缺少猜对者摸2张的结算日志');
// 多种子回归：所有 AI 选票（含伪装的花火自己）都必须落在面板列出的候选人里，不能投给开拓者。
for (let i = 0; i < 24; i++) {
  const sample = new Game({ aiHeroIds: ['firefly', 'danheng', 'silverwolf', 'huohua', 'kafka'], seed: 20261228 + i * 97, bot });
  const pending = sample.runIdentification(); await Promise.resolve();
  const sampleAsk = sample.pendingAsk;
  if (!sampleAsk?.options?.length) throw new Error(`种子 ${sample.seed} 未进入人类指认`);
  sample.simulateHuman = true; sample.resolveAsk(sampleAsk.options[0]); await pending;
  const allowed = new Set(sampleAsk.options.map((o) => o.targetId));
  const bad = (sample.hookState.sparkleVotes || []).find((v) => !allowed.has(v.targetPlayerId));
  if (bad) throw new Error(`种子 ${sample.seed} 的投票越出候选范围：${bad.targetPlayerId}`);
}
console.log(`OK：指认阶段候选 ${ask.options.length} 人，票数 ${votes.length}；${maskedName}揭露为花火；猜中者 ${correctIds.size} 人各摸2张（人类猜中=${humanVote.correct}）。`);
