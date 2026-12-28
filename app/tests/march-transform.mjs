import { Game } from '../public/js/engine.js';
import { localRespond } from '../public/js/bot.js';
const bot = { respond: async (p, req, g) => localRespond(p, req, g) };
const g = new Game({ aiHeroIds: ['march7th','firefly','danheng','silverwolf','kafka'], seed: 7, bot, simulateHuman: true });
const p = g.players.find(x=>x.heroId==='march7th'); const src = g.byId.D;
g.currentId = src.id; p.hp = 3;
await g.damage(p,1,src,'测试',{noBox:true,ignoreImmune:true});
console.log('after hp2:',p.hp,p.heroId,p.flags.transformed);
await g.damage(p,1,src,'测试',{noBox:true,ignoreImmune:true});
console.log('after hp1:',p.hp,p.heroId,p.name,p.flags.transformed,'logs',g.logs.filter(l=>l.text.includes('长夜月')||l.text.includes('变身')).map(l=>l.text).slice(0,10));
if(p.heroId!=='evernight'||!p.flags.transformed||p.hp>1) throw new Error('transform failed');

