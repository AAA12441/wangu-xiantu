// 人际关系：好感、信任、恩怨与各类互动。
import type { GameState, NPC, Relation, RelTag } from '../core/types';
import { chance, clamp, ri } from '../core/rng';
import { REALMS, wealthAt, lvOf } from '../data/realms';
import { ITEM } from '../data/items';
import { TECH, TECHS } from '../data/techniques';
import { npcPower, npcBio, addHistory } from './world';
import { playerPower, takeItem, hasPerk, bump } from './player';
import { addInsight, learnTech } from './cultivate';
import { log } from './state';

export function relOf(g: GameState, id: number): Relation {
  const p = g.player; let r = p.rel[id];
  if (!r) { r = p.rel[id] = { favor: 0, trust: 0, grudge: 0, debt: 0, tags: [], met: g.day, last: g.day }; const n = g.world.npcs[id]; if (n) n.known = true; }
  return r;
}
export const hasTag = (g: GameState, id: number, t: RelTag) => !!g.player.rel[id]?.tags.includes(t);
export function addTag(g: GameState, id: number, t: RelTag) { const r = relOf(g, id); if (!r.tags.includes(t)) r.tags.push(t); }
export function removeTag(g: GameState, id: number, t: RelTag) { const r = relOf(g, id); r.tags = r.tags.filter(x => x !== t); }
export const TAG_NAMES: Record<RelTag, string> = { master: '师父', disciple: '弟子', friend: '道友', daolv: '道侣', sworn: '结义', fellow: '同门', partner: '生意伙伴', rival: '对手', nemesis: '宿敌' };
export function attitude(r: Relation | undefined): string { if (!r) return '素不相识'; if (r.grudge >= 60) return '不共戴天'; if (r.grudge >= 30) return '心怀怨恨'; if (r.favor >= 80) return '生死之交'; if (r.favor >= 50) return '至交好友'; if (r.favor >= 20) return '颇有好感'; if (r.favor <= -40) return '厌恶'; if (r.favor <= -10) return '冷淡'; return '点头之交'; }
const cd = (g: GameState, id: number, key: string, days: number) => { const k = `cd_${key}_${id}`; if ((g.player.flags[k] ?? -1e9) > g.day) return false; g.player.flags[k] = g.day + days; return true; };
const gain = (g: GameState, v: number) => v * (g.player.talents.includes('qinhe') ? 1.3 : 1);
export interface ActResult { ok: boolean; text: string }
const R = (ok: boolean, text: string): ActResult => ({ ok, text });

/** 交谈：小幅提升好感，可能听到消息 */
export function talk(g: GameState, n: NPC): ActResult {
  const r = relOf(g, n.id); r.last = g.day;
  if (!cd(g, n.id, 'talk', 10)) return R(false, `${n.name}：「方才不是刚聊过么？」`);
  const v = gain(g, ri(g, 1, 4) + (n.personality === 'kind' ? 2 : n.personality === 'aloof' || n.personality === 'proud' ? -1 : 0));
  r.favor = clamp(r.favor + v, -100, 100);
  const lines: Record<string, string[]> = {
    righteous: ['「修行先修心，道友切记。」', '「近来魔道蠢蠢欲动，出门当心。」'], ruthless: ['「弱者才需要朋友。」', '「挡我路者，死。」'], cautious: ['「小心驶得万年船。」', '「财不露白，这话到哪都不过时。」'],
    greedy: ['「有好货记得先想着我。」', '「听说又有秘境要开了，里面的东西……嘿。」'], proud: ['「同辈之中，能入我眼的不过三五人。」', '「你？勉强算半个。」'], kind: ['「有难处尽管开口。」', '「这瓶丹药你拿着，我用不上了。」'],
    scheming: ['「这世上没有白来的好处，你说呢？」', '「有些话，不便在这里说。」'], wild: ['「喝酒！修什么仙！」', '「走，打一架去！」'], loyal: ['「宗门待我恩重如山。」', '「答应过的事，我一定办到。」'], aloof: ['「……」', '「嗯。」'],
  };
  return R(true, `${n.name}：${lines[n.personality][ri(g, 0, 1)]}（好感 +${v.toFixed(0)}）`);
}
/** 赠礼：按物品价值与对方身家折算 */
export function gift(g: GameState, n: NPC, item: string, count = 1): ActResult {
  const d = ITEM[item]; if (!d || !takeItem(g, item, count)) return R(false, '物品不足');
  const r = relOf(g, n.id); const worth = d.price * count / Math.max(20, wealthAt(n.realm) * 0.05);
  let v = clamp(worth * 6, 1, 25); if (n.personality === 'greedy') v *= 1.5; if (n.personality === 'proud' && worth < 0.5) v = -2;
  v = gain(g, v); r.favor = clamp(r.favor + v, -100, 100); r.trust = clamp(r.trust + v / 3, -100, 100); if (worth > 2) r.debt = clamp(r.debt + 5, -100, 100);
  n.wealth += d.price * count * 0.5; r.grudge = Math.max(0, r.grudge - v / 2);
  return R(true, v > 0 ? `${n.name}收下了${d.name}，神色缓和了不少。（好感 +${v.toFixed(0)}）` : `${n.name}瞥了一眼：「就这？」（好感 ${v.toFixed(0)}）`);
}
/** 论道：双方境界相近收益最大，获得感悟 */
export function discuss(g: GameState, n: NPC): ActResult {
  const p = g.player, r = relOf(g, n.id);
  if (r.favor < 10) return R(false, `${n.name}无意与你深谈。（需要好感 10）`);
  if (!cd(g, n.id, 'dao', 180)) return R(false, '半年之内，彼此都没有新的心得可以交流。');
  const diff = n.realm - p.realm; const v = clamp(6 + diff * 3 + (n.talent - 50) / 10, 2, 18);
  const got = p.realm >= 3 ? addInsight(g, v) : 0; r.favor = clamp(r.favor + gain(g, 3), -100, 100); r.trust = clamp(r.trust + 3, -100, 100);
  if (hasPerk(p, 'dual', 3) && r.tags.includes('daolv')) addInsight(g, v * 0.5);
  return R(true, `你与${n.name}煮茶论道，${diff > 0 ? '对方的见解令你茅塞顿开' : diff < 0 ? '为对方解惑时，自己也有所印证' : '彼此印证，颇有所得'}。${got ? `（瓶颈感悟 +${got.toFixed(1)}%）` : ''}`);
}
/** 请教：向高阶且关系好的 NPC 学一门功法 */
export function askTeach(g: GameState, n: NPC): ActResult {
  const p = g.player, r = relOf(g, n.id);
  if (n.realm <= p.realm) return R(false, `${n.name}的修为并不比你高。`);
  const need = r.tags.includes('master') ? 20 : 60; if (r.favor < need) return R(false, `交情还不够。（需要好感 ${need}）`);
  if (!cd(g, n.id, 'teach', 720)) return R(false, `${n.name}：「贪多嚼不烂，先把学过的练好。」`);
  const pool = TECHS.filter(t => !p.techs[t.id] && t.reqRealm <= p.realm + 1 && (t.path === n.path || t.elem === n.elem) && t.grade <= Math.max(2, Math.min(n.realm - 2, p.realm)) && !t.src.includes('legacy'));
  if (!pool.length) return R(false, `${n.name}想了想：「我会的，你都学不了，或是已经会了。」`);
  const t = pool.sort((a, b) => b.grade - a.grade)[Math.min(pool.length - 1, ri(g, 0, 2))]; const err = learnTech(g, t.id);
  if (err) return R(false, err); r.debt = clamp(r.debt - 10, -100, 100);
  return R(true, `${n.name}将《${t.name}》倾囊相授。你欠下一份恩情。`);
}
/** 拜师 */
export function askMaster(g: GameState, n: NPC): ActResult {
  const p = g.player, r = relOf(g, n.id);
  if (Object.values(p.rel).some(x => x.tags.includes('master'))) return R(false, '你已有师承，改换门庭是大忌。');
  if (n.realm < p.realm + 2) return R(false, `${n.name}的境界至少要高出你两个大境界，才够资格为师。`);
  const score = r.favor + (p.attrs.wu - 50) + (p.attrs.bone - 50) / 2 + (p.sect && n.sect === p.sect.id ? 25 : 0) - (n.personality === 'proud' ? 20 : 0) - n.disciples.length * 8;
  if (!cd(g, n.id, 'master', 360)) return R(false, `${n.name}：「此事休要再提，一年后再说。」`);
  if (score < 45) return R(false, `${n.name}打量你片刻，摇了摇头：「你我没有师徒缘分。」（好感、悟性与根骨越高越容易）`);
  addTag(g, n.id, 'master'); n.disciples.push(-1); if (p.sect && n.sect === p.sect.id) p.sect.master = n.id;
  r.favor = clamp(r.favor + 15, -100, 100); r.trust = clamp(r.trust + 20, -100, 100);
  npcBio(n, g.day, `收${p.name}为徒。`); log(g, `你拜${n.name}为师。`, 'good');
  return R(true, `${n.name}受了你三拜：「从今日起，你便是我门下弟子。」`);
}
/** 收徒 */
export function takeDisciple(g: GameState, n: NPC): ActResult {
  const p = g.player, r = relOf(g, n.id);
  if (p.realm < 6) return R(false, '金丹之前，自身道途未明，不宜误人子弟。');
  if (n.realm > p.realm - 2) return R(false, `${n.name}的修为与你相差不够大。`);
  if (n.master !== undefined) return R(false, `${n.name}已有师承。`);
  if (r.favor < 30) return R(false, '对方对你还不够敬服。（需要好感 30）');
  addTag(g, n.id, 'disciple'); n.master = -1; r.trust = clamp(r.trust + 20, -100, 100); n.talent = clamp(n.talent + 3, 1, 100);
  if (p.ownSect) { n.sect = p.ownSect; n.rank = 2; }
  npcBio(n, g.day, `拜入${p.name}门下。`); bump(g, 'disciples'); log(g, `${n.name}成为你的弟子。`, 'good');
  return R(true, `${n.name}跪下磕了三个头：「弟子拜见师尊！」`);
}
/** 结为道侣 */
export function proposeDaolv(g: GameState, n: NPC): ActResult {
  const p = g.player, r = relOf(g, n.id);
  if (Object.values(p.rel).some(x => x.tags.includes('daolv'))) return R(false, '你已有道侣。');
  if (n.spouse !== undefined) return R(false, `${n.name}已有道侣。`);
  if (r.favor < 80 || r.trust < 40) return R(false, '情分未到。（需要好感 80、信任 40）');
  if (Math.abs(n.realm - p.realm) > 2) return R(false, '境界相差悬殊，寿元不相称，难以长久。');
  addTag(g, n.id, 'daolv'); n.spouse = -1; npcBio(n, g.day, `与${p.name}结为道侣。`);
  addHistory(g, { kind: 'social', text: `${p.name}与${n.name}结为道侣。`, npc: n.id }); p.mood = clamp(p.mood + 15, 0, 100);
  return R(true, `${n.name}与你对天盟誓，结为道侣，从此大道同行。`);
}
/** 结拜 */
export function swear(g: GameState, n: NPC): ActResult {
  const r = relOf(g, n.id);
  if (r.tags.includes('sworn')) return R(false, '你们早已结义。');
  if (r.favor < 60 || r.trust < 30) return R(false, '交情未到。（需要好感 60、信任 30）');
  addTag(g, n.id, 'sworn'); (n.sworn ??= []).push(-1); npcBio(n, g.day, `与${g.player.name}义结金兰。`);
  return R(true, `你与${n.name}撮土为香，义结金兰：不求同年同月同日生……`);
}
/** NPC 是否愿意在战斗中相助 */
export function willHelp(g: GameState, n: NPC): boolean { const r = g.player.rel[n.id]; return !!r && n.alive && (r.tags.some(t => ['daolv', 'sworn', 'master', 'disciple'].includes(t)) || r.favor >= 70); }
/** 战力对比的描述 */
export function sizeUp(g: GameState, n: NPC): string { const k = npcPower(n) / Math.max(1, playerPower(g)); return k > 3 ? '深不可测' : k > 1.6 ? '远胜于你' : k > 1.15 ? '略胜一筹' : k > 0.85 ? '旗鼓相当' : k > 0.5 ? '不如你' : '不堪一击'; }
/** 每日关系自然变化（由时间系统按 dt 调用） */
export function tickRelations(g: GameState, dt: number) {
  const p = g.player;
  for (const id in p.rel) {
    const r = p.rel[id], n = g.world.npcs[+id];
    if (!n || !n.alive) continue;
    // 久不往来，好感向 0 缓慢回落（至交与亲缘除外）
    if (!r.tags.length && g.day - r.last > 720) r.favor -= Math.sign(r.favor) * Math.min(Math.abs(r.favor), 0.002 * dt);
    if (r.grudge > 0 && n.personality !== 'ruthless' && n.personality !== 'scheming') r.grudge = Math.max(0, r.grudge - 0.001 * dt);
  }
  void REALMS; void TECH; void chance; void lvOf;
}
