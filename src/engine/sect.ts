// 玩家与宗门：入门、任务、贡献、藏经阁、晋升、大比、夺位、开宗立派与经营。
import type { GameState, SectState, SectTask, SectBuilding, NPC } from '../core/types';
import { chance, clamp, pick, ri } from '../core/rng';
import { SECT, SECT_BUILDINGS } from '../data/sects';
import { REGION } from '../data/regions';
import { REALMS, RANK_NAMES, wealthAt, lvOf, gradeRealm, realmGrade } from '../data/realms';
import { TECH, TECHS } from '../data/techniques';
import { ITEM, ITEMS, BEAST } from '../data/items';
import { ATTR_NAMES } from '../data/traits';
import { genSectName } from '../data/names';
import { fmt } from '../core/fmt';
import { DAYS_YEAR } from '../core/time';
import { addItem, takeItem, countItem, spend, addLingshi, ageOfPlayer, bump, playerPower } from './player';
import { learnTech } from './cultivate';
import { log, report } from './state';
import { addHistory, sectMembers, sectPower, npcPower, npcBio } from './world';
import { startBattle } from './encounter';
import { relOf, addTag } from './relations';
import type { Res } from './actions';

const OK = (msg: string): Res => ({ ok: true, msg }), NO = (msg: string): Res => ({ ok: false, msg });
export const mySect = (g: GameState): SectState | undefined => (g.player.sect ? g.world.sects[g.player.sect.id] : undefined);
/** 身份晋升条件：[贡献, 大境界] */
export function rankReq(s: SectState, rank: number): { contrib: number; realm: number } {
  const base = s.world === 0 ? 0 : s.world === 1 ? 4 : s.world === 2 ? 8 : 13;
  return { contrib: [0, 50, 200, 600, 1500, 3500, 8000, 20000, 60000][rank] * (1 + s.world), realm: [0, 0, 1, 2, 3, 3, 4, 5, 5][rank] + base + (s.world === 0 && rank >= 2 ? Math.min(2, rank - 1) + 1 : 0) };
}
export function canJoin(g: GameState, id: string): string | null {
  const p = g.player, d = SECT[id], s = g.world.sects[id]; if (!s?.alive) return '此宗已不存于世';
  if (p.sect) return '你已有宗门在身'; if (p.ownSect) return '你已自立门户';
  if ((p.flags['expelled_' + id] ?? 0) > 0) return '你曾被此宗除名';
  if (!d) return p.realm >= 4 ? null : '需炼气以上';
  const j = d.join;
  if (p.realm < j.realmMin) return `修为不足，需${REALMS[j.realmMin].name}以上`;
  if (p.realm > j.realmMax) return `修为已超出收徒范围（${REALMS[Math.min(27, j.realmMax)].name}以下），可尝试以客卿身份结交`;
  if (j.attr && p.attrs[j.attr] < (j.attrMin ?? 0)) return `${ATTR_NAMES[j.attr]}不足（需 ${j.attrMin}，你 ${p.attrs[j.attr]}）`;
  if (j.ageMax && ageOfPlayer(g) > j.ageMax && p.realm < 4) return `年岁已长（${j.ageMax} 岁以下）`;
  if (d.align === 'demonic' && p.karma > -5 && p.demon < 30 && p.physique !== 'tunling' && p.physique !== 'jiuyou') return '你身上没有血腥气，魔门不收（业力为负或心魔深重）';
  if (d.kind === 'buddha' && p.karma < 0) return '业障缠身，佛门不纳';
  if (d.align === 'righteous' && p.karma <= -40) return '恶名在外，正道不容';
  if (id === 'luoshi' && !p.discovered.includes('luoshi')) return '需先寻得洛氏祖地';
  if (id === 'sanxiu' && p.lingshi < 10) return '需缴纳 10 灵石会费';
  if ((p.flags['sectRel_' + id] ?? 0) <= -30) return '此宗对你观感极差';
  return null;
}
export function joinSect(g: GameState, id: string): Res {
  const err = canJoin(g, id); if (err) return NO(err); const p = g.player, s = g.world.sects[id];
  if (id === 'sanxiu') spend(g, 10);
  const rank = p.realm >= REALMS.length ? 0 : p.realm >= (s.world === 0 ? 4 : 6 + s.world * 3) ? 2 : p.flags.sectKin || p.realm >= (s.world === 0 ? 2 : 5) ? 1 : 0;
  p.sect = { id, rank, contrib: 0, joined: g.day, tasks: [], taskDay: -999, lastTourney: g.day };
  for (const n of sectMembers(g, id)) if (p.rel[n.id]) addTag(g, n.id, 'fellow');
  // 入门即授基础功法
  const basic = TECHS.filter(t => t.src.includes('sect:' + id) && t.kind === 'main').sort((a, b) => a.grade - b.grade)[0];
  const lines = [`身份：${RANK_NAMES[rank]}`]; if (basic && !p.techs[basic.id] && !learnTech(g, basic.id)) lines.push(`获授入门功法《${basic.name}》`);
  else if (!p.mainTech && TECH.tunaju && !learnTech(g, 'tunaju')) lines.push('获授《吐纳诀》');
  log(g, `拜入${s.name}，成为${RANK_NAMES[rank]}。`, 'good'); addHistory(g, { kind: 'player', text: `${p.name}拜入${s.name}。`, sect: id });
  report(g, `拜入${s.name}`, SECT[id]?.desc ?? '山门在身后缓缓合拢。从今往后，这里便是你的宗门。', lines, 'good', 'scene_sect');
  return OK('');
}
export function leaveSect(g: GameState): Res {
  const p = g.player, s = mySect(g); if (!p.sect || !s) return NO('你没有宗门');
  const betray = p.sect.rank >= 3; p.flags['expelled_' + s.id] = 1; p.flags['sectRel_' + s.id] = (p.flags['sectRel_' + s.id] ?? 0) - (betray ? 50 : 15);
  for (const id in p.rel) p.rel[id].tags = p.rel[id].tags.filter(t => t !== 'fellow');
  if (betray) { p.rep.fame -= 10; p.karma -= 5; for (const n of sectMembers(g, s.id).slice(0, 3)) { relOf(g, n.id).grudge += 30; } }
  log(g, betray ? `叛出${s.name}，此后与其势同水火。` : `退出了${s.name}。`, betray ? 'bad' : 'info'); p.sect = undefined; return OK(betray ? '核心弟子叛出宗门是大忌，你已被列为叛徒。' : '你交还了身份令牌。');
}
// ───────── 任务 ─────────
let TASK_SEQ = 1;
export function refreshTasks(g: GameState, force = false) {
  const p = g.player, s = mySect(g); if (!p.sect || !s) return;
  p.sect.tasks = p.sect.tasks.filter(t => t.accepted && t.expire > g.day);
  if (!force && g.day - p.sect.taskDay < 30 && p.sect.tasks.some(t => !t.accepted)) return;
  p.sect.taskDay = g.day; const home = REGION[s.home], lv = lvOf(p.realm, p.stage), gr = realmGrade(p.realm), W = wealthAt(Math.max(1, p.realm));
  const near = [home, ...home.links.map(l => REGION[l.to])].filter(Boolean);
  const mk = (t: Omit<SectTask, 'id' | 'expire'>): SectTask => ({ ...t, id: (TASK_SEQ = Math.max(TASK_SEQ, ...p.sect!.tasks.map(x => x.id)) + 1), expire: g.day + 120 });
  const out: SectTask[] = [];
  const beastReg = near.filter(r => r.beasts?.length), gatherReg = near.filter(r => r.gather?.length);
  if (beastReg.length) { const r = pick(g, beastReg), b = pick(g, r.beasts!); out.push(mk({ kind: 'hunt', title: `清剿${r.name}的妖兽`, desc: `${r.name}近来有${BEAST[b]?.name ?? '妖兽'}伤人，前去除害。`, region: r.id, beast: b, lv: Math.max(r.danger, lv - 2), reward: { contrib: 30 + lv * 3, lingshi: Math.round(W * 0.1) }, days: 3 })); }
  if (gatherReg.length) { const r = pick(g, gatherReg), it = pick(g, r.gather!).item, n = ri(g, 3, 6); if (ITEM[it]) out.push(mk({ kind: 'gather', title: `上缴${ITEM[it].name}`, desc: `宗门需要 ${n} 份${ITEM[it].name}（${r.name}可采）。`, item: it, n, region: r.id, reward: { contrib: 15 + n * 4 + ITEM[it].grade * 6, lingshi: Math.round(ITEM[it].price * n * 0.5) }, days: 0 })); }
  out.push(mk({ kind: 'patrol', title: '巡守山门', desc: '在山门值守一个月，不得擅离。', reward: { contrib: 20 + lv, lingshi: Math.round(W * 0.04) }, days: 30 }));
  if (s.kind === 'alchemy' || chance(g, 0.4)) { const pill = pick(g, ITEMS.filter(i => i.cat === 'pill' && i.grade <= gr && i.grade >= gr - 1)); if (pill) out.push(mk({ kind: 'craft', title: `炼制${pill.name}`, desc: `丹房缺 2 枚${pill.name}，自行炼制或购得皆可。`, item: pill.id, n: 2, reward: { contrib: 40 + pill.grade * 12, lingshi: Math.round(pill.price * 1.2) }, days: 0 })); }
  if (chance(g, 0.5) && home.links.length) { const to = REGION[pick(g, home.links).to]; out.push(mk({ kind: 'escort', title: `护送物资至${to.name}`, desc: `押送一批宗门物资前往${to.name}，路上恐有劫修。`, region: to.id, lv: Math.max(to.danger, lv - 1), reward: { contrib: 45 + lv * 3, lingshi: Math.round(W * 0.15) }, days: 6 })); }
  p.sect.tasks.push(...out.slice(0, 4));
}
export function acceptTask(g: GameState, id: number): Res { const t = g.player.sect?.tasks.find(x => x.id === id); if (!t) return NO('任务不存在'); if (g.player.sect!.tasks.filter(x => x.accepted).length >= 3) return NO('最多同时接取三个任务'); t.accepted = true; t.progress = 0; return OK('已接取'); }
export function abandonTask(g: GameState, id: number) { const p = g.player; if (p.sect) { p.sect.tasks = p.sect.tasks.filter(t => t.id !== id); p.sect.contrib = Math.max(0, p.sect.contrib - 5); } }
/** 执行/交付任务 */
export function doTask(g: GameState, id: number): Res {
  const p = g.player, s = mySect(g), t = p.sect?.tasks.find(x => x.id === id); if (!t || !s || !t.accepted) return NO('任务不存在');
  const finish = () => { completeTask(g, t.id); return OK('任务完成'); };
  switch (t.kind) {
    case 'gather': case 'craft': if (countItem(g, t.item!) < t.n!) return NO(`还差 ${t.n! - countItem(g, t.item!)} 份${ITEM[t.item!].name}`); takeItem(g, t.item!, t.n!); return finish();
    case 'patrol': if (p.loc !== s.home) return NO(`需先回到${REGION[s.home].name}`); p.flags.patrolTask = t.id; p.flags.patrolUntil = g.day + t.days; p.activity = { kind: 'cultivate' }; return OK(`开始值守，${t.days} 天后自动完成（期间可照常修炼，离开则作废）。`);
    case 'hunt': if (p.loc !== t.region) return NO(`需先前往${REGION[t.region!].name}`); startBattle(g, { kind: t.beast!, lv: t.lv, rank: 'elite' }, { title: t.title, win: [{ t: 'flag', k: 'taskDone_' + t.id, v: 1 }] }); return OK('');
    case 'escort': if (p.loc !== s.home && !t.progress) return NO(`需从${REGION[s.home].name}出发`); if (!t.progress) { t.progress = 1; return OK(`物资已装车。前往${REGION[t.region!].name}后再次交付。`); } if (p.loc !== t.region) return NO(`尚未抵达${REGION[t.region!].name}`);
      if (chance(g, 0.5)) { startBattle(g, { kind: 'human', lv: t.lv, n: chance(g, 0.4) ? 2 : 1 }, { title: '劫修拦路', win: [{ t: 'flag', k: 'taskDone_' + t.id, v: 1 }], canTalk: false }); return OK(''); } return finish();
    case 'explore': case 'deliver': return finish();
  }
}
export function completeTask(g: GameState, id: number) {
  const p = g.player, t = p.sect?.tasks.find(x => x.id === id); if (!p.sect || !t) return;
  p.sect.tasks = p.sect.tasks.filter(x => x.id !== id); p.sect.contrib += t.reward.contrib; addLingshi(g, t.reward.lingshi); if (t.reward.item) addItem(g, t.reward.item, 1);
  const s = mySect(g); if (s) { s.wealth += t.reward.lingshi; s.prestige += 0.2; } bump(g, 'tasks'); delete p.flags['taskDone_' + id];
  log(g, `完成宗门任务「${t.title}」：贡献 +${t.reward.contrib}，灵石 +${fmt(t.reward.lingshi)}。`, 'good');
}
// ───────── 藏经阁与兑换 ─────────
export function sectTechs(g: GameState): { id: string; rank: number; cost: number; ok: boolean }[] {
  const p = g.player; if (!p.sect) return [];
  return TECHS.filter(t => t.src.includes('sect:' + p.sect!.id)).sort((a, b) => a.grade - b.grade).map((t, i, arr) => { const lo = arr[0].grade, rank = clamp((t.grade - lo) * 2 + (t.kind === 'divine' || t.kind === 'forbidden' ? 1 : 0), 0, 7); return { id: t.id, rank, cost: Math.round(30 * Math.pow(3, t.grade - lo) * (1 + g.world.sects[p.sect!.id].world)), ok: p.sect!.rank >= rank }; });
}
export function learnSectTech(g: GameState, id: string): Res { const p = g.player, it = sectTechs(g).find(x => x.id === id); if (!p.sect || !it) return NO('藏经阁没有此功法'); if (!it.ok) return NO(`需${RANK_NAMES[it.rank]}以上身份`); if (p.sect.contrib < it.cost) return NO(`贡献不足（需 ${it.cost}）`); const err = learnTech(g, id); if (err) return NO(err); p.sect.contrib -= it.cost; return OK(`在藏经阁习得《${TECH[id].name}》`); }
export function sectShop(g: GameState): { item: string; cost: number; rank: number }[] {
  const p = g.player, s = mySect(g); if (!p.sect || !s) return [];
  const gr = realmGrade(Math.max(p.realm, SECT[s.id]?.join.realmMin ?? 0));
  const cats = s.kind === 'alchemy' ? ['pill', 'herb', 'seed'] : s.kind === 'forge' ? ['ore', 'pill'] : s.kind === 'formation' ? ['array', 'pill'] : s.kind === 'beast' ? ['egg', 'core', 'pill'] : s.kind === 'merchant' ? ['talisman', 'pill', 'array'] : ['pill', 'talisman'];
  return ITEMS.filter(i => cats.includes(i.cat) && i.grade <= gr + 1 && i.grade >= gr - 1 && i.cat !== 'treasure').slice(0, 14).map(i => ({ item: i.id, cost: Math.max(5, Math.round(i.price / Math.max(1, wealthAt(gradeRealm(i.grade))) * 220 * (s.kind === 'alchemy' && i.cat === 'pill' ? 0.7 : 1))), rank: i.grade > gr ? 3 : i.breakRealm ? 2 : 0 }));
}
export function sectExchange(g: GameState, item: string): Res { const p = g.player, it = sectShop(g).find(x => x.item === item); if (!p.sect || !it) return NO('无法兑换'); if (p.sect.rank < it.rank) return NO(`需${RANK_NAMES[it.rank]}以上身份`); if (p.sect.contrib < it.cost) return NO('贡献不足'); p.sect.contrib -= it.cost; addItem(g, item, 1); return OK(`兑换了${ITEM[item].name}`); }
export const stipend = (g: GameState) => { const p = g.player, s = mySect(g); return p.sect && s ? Math.round(wealthAt(Math.max(1, p.realm)) * 0.02 * (1 + p.sect.rank * 0.5)) : 0; };
// ───────── 晋升 / 大比 / 夺位 ─────────
export function promoteInfo(g: GameState): { next: number; req: { contrib: number; realm: number }; ok: boolean; why: string } | null {
  const p = g.player, s = mySect(g); if (!p.sect || !s || p.sect.rank >= 7) return null; const next = p.sect.rank + 1, req = rankReq(s, next);
  const why = p.realm < req.realm ? `需${REALMS[Math.min(27, req.realm)].name}` : p.sect.contrib < req.contrib ? `需累计贡献 ${req.contrib}` : ''; return { next, req, ok: !why, why };
}
export function promote(g: GameState): Res { const p = g.player, i = promoteInfo(g), s = mySect(g); if (!i || !s || !p.sect) return NO('已至太上长老，再进一步唯有宗主之位'); if (!i.ok) return NO(i.why); p.sect.rank = i.next; p.rep.fame += i.next * 4; log(g, `晋升为${s.name}${RANK_NAMES[i.next]}。`, 'good'); if (i.next >= 6) addHistory(g, { kind: 'sect', text: `${p.name}成为${s.name}${RANK_NAMES[i.next]}。`, sect: s.id }); return OK(`宗门大殿之上，你接过了${RANK_NAMES[i.next]}的令牌。`); }
export const tourneyReady = (g: GameState) => !!g.player.sect && g.day - g.player.sect.lastTourney >= 5 * DAYS_YEAR;
export function joinTourney(g: GameState): Res {
  const p = g.player, s = mySect(g); if (!p.sect || !s) return NO('你没有宗门'); if (!tourneyReady(g)) return NO(`宗门大比五年一届，下一届在 ${Math.ceil((5 * DAYS_YEAR - (g.day - p.sect.lastTourney)) / DAYS_YEAR)} 年后`);
  if (p.loc !== s.home) return NO(`需回到${REGION[s.home].name}`); p.sect.lastTourney = g.day;
  const rivals = sectMembers(g, s.id).filter(n => Math.abs(n.realm - p.realm) <= 1).sort((a, b) => npcPower(a) - npcPower(b)).slice(-3); const round = p.flags.tourneyRound = 0; void round;
  const prize = (i: number) => [{ t: 'contrib' as const, n: 80 * (i + 1) * (1 + s.world) }, { t: 'rep' as const, k: 'fame' as const, n: 10 * (i + 1) }, ...(i === 2 ? [{ t: 'loot' as const, table: 'rare' }, { t: 'history' as const, text: `{name}夺得{sect}大比魁首。` }] : [])];
  for (let i = 2; i >= 0; i--) { const n = rivals[i]; startBattle(g, n ? { kind: 'npc', npc: n.id } : { kind: 'human', lvOff: i - 1, rank: i === 2 ? 'elite' : 'normal' }, { kind: 'arena', lethal: false, canFlee: false, canTalk: false, npc: n?.id, title: `宗门大比 · ${['初赛', '半决赛', '决赛'][i]}`, win: prize(i), front: true, allies: false }); }
  return OK('');
}
export function challengeLeader(g: GameState): Res {
  const p = g.player, s = mySect(g); if (!p.sect || !s) return NO('你没有宗门'); if (p.sect.rank < 6) return NO('长老以上方有资格问鼎宗主之位'); const L = g.world.npcs[s.leader];
  if (!L?.alive) { becomeLeader(g, s); return OK(`宗主之位空悬，众长老推举你继任。`); }
  if (playerPower(g) < npcPower(L) * 0.6) return NO(`${L.name}的威压令你连开口的勇气都没有（战力差距过大）`);
  if ((p.flags.cd_challenge ?? -1e9) > g.day) return NO('十年之内不得再次挑战');
  p.flags.cd_challenge = g.day + 10 * DAYS_YEAR;
  startBattle(g, { kind: 'npc', npc: L.id }, { kind: 'arena', lethal: false, canFlee: false, canTalk: false, npc: L.id, allies: false, title: `问鼎 · ${s.name}宗主之位`, win: [{ t: 'flag', k: 'wonLeader', v: 1 }], lose: [{ t: 'contrib', n: -500 }, { t: 'mood', n: -10 }] });
  return OK('');
}
export function becomeLeader(g: GameState, s: SectState) {
  const p = g.player, old = g.world.npcs[s.leader]; if (old?.alive) { old.rank = 7; npcBio(old, g.day, `让位于${p.name}，退居太上长老。`); }
  s.leader = -1; s.isPlayer = true; s.policy ??= { recruit: 1, train: 1, tax: 1 }; p.sect!.rank = 8; p.ownSect = s.id; delete p.flags.wonLeader;
  addHistory(g, { kind: 'sect', text: `${p.name}继任${s.name}宗主。`, sect: s.id, major: true }); log(g, `你成为了${s.name}宗主。`, 'good');
}
// ───────── 开宗立派与经营 ─────────
export const foundCost = (g: GameState) => Math.round(wealthAt(6) * 8);
export function foundSect(g: GameState, name?: string): Res {
  const p = g.player, reg = REGION[p.loc]; if (p.sect || p.ownSect) return NO('需先脱离现有宗门'); if (p.realm < 6) return NO('金丹之后方可开宗立派');
  if (['town', 'city', 'sect'].includes(reg.type) && reg.sect) return NO('此地已有势力盘踞'); if (g.world.regions[reg.id]?.owner) return NO('此地已是他人领地');
  if (!spend(g, foundCost(g))) return NO(`需要 ${fmt(foundCost(g))} 灵石`);
  const id = 'player_' + g.day, nm = (name || genSectName(g)).slice(0, 8);
  const s: SectState = { id, name: nm, kind: 'alliance', align: p.karma < -30 ? 'demonic' : p.karma > 30 ? 'righteous' : 'neutral', world: reg.world, home: reg.id, leader: -1, mass: 8, wealth: 0, prestige: 5, power: 0, b: { dorm: 1 }, territory: [reg.id], rel: {}, allies: [], alive: true, founded: g.day, isPlayer: true, policy: { recruit: 1, train: 1, tax: 1 } };
  for (const o of Object.values(g.world.sects)) if (o.alive) { s.rel[o.id] = o.align === s.align ? 10 : o.align !== 'neutral' && s.align !== 'neutral' ? -30 : 0; o.rel[id] = s.rel[o.id]; }
  g.world.sects[id] = s; (g.world.regions[reg.id] ??= { chaos: 0, qiMod: 1 }).owner = id; p.ownSect = id; p.sect = { id, rank: 8, contrib: 0, joined: g.day, tasks: [], taskDay: g.day, lastTourney: g.day };
  for (const nid in p.rel) if (p.rel[nid].tags.includes('disciple')) { const n = g.world.npcs[+nid]; if (n?.alive) { n.sect = id; n.rank = 3; } }
  addHistory(g, { kind: 'sect', text: `${p.name}于${reg.name}开宗立派，号「${nm}」。`, sect: id, major: true }); return OK(`「${nm}」的匾额挂上了山门。`);
}
export const buildCost = (s: SectState, b: SectBuilding) => Math.round(wealthAt(5 + s.world * 3) * 0.6 * Math.pow(2.1, s.b[b] ?? 0));
export function buildSect(g: GameState, b: SectBuilding): Res {
  const p = g.player, s = p.ownSect ? g.world.sects[p.ownSect] : undefined; if (!s) return NO('你不是宗主'); const def = SECT_BUILDINGS.find(x => x.id === b)!; const lv = s.b[b] ?? 0; if (lv >= def.max) return NO('已至最高等级');
  const cost = buildCost(s, b); if (s.wealth + p.lingshi < cost) return NO(`宗门库房与你的灵石合计不足 ${fmt(cost)}`);
  const fromSect = Math.min(s.wealth, cost); s.wealth -= fromSect; spend(g, cost - fromSect); s.b[b] = lv + 1; s.prestige += 1;
  log(g, `${s.name}的${def.name}升至 ${lv + 1} 级。`, 'good'); return OK(`${def.name}落成（${lv + 1} 级）`);
}
/** 宗门月度收支预估（玩家宗门由此结算；NPC 宗门由世界模拟负责） */
export function sectEconomy(g: GameState, s: SectState) {
  const W = wealthAt(4 + s.world * 3), members = sectMembers(g, s.id).length, pol = s.policy ?? { recruit: 1, train: 1, tax: 1 };
  const income = W * (0.2 * (s.b.mine ?? 0) + 0.1 * (s.b.garden ?? 0) + 0.12 * (s.b.alchemy ?? 0) + 0.12 * (s.b.forge ?? 0)) + s.mass * W * 0.004 * pol.tax + s.territory.length * W * 0.05;
  const upkeep = W * 0.03 * Object.values(s.b).reduce((a, v) => a + (v ?? 0), 0) + (s.mass * 0.003 + members * 0.02) * W * pol.train;
  const cap = 20 + 30 * (s.b.dorm ?? 0);
  return { income: Math.round(income), upkeep: Math.round(upkeep), cap, members };
}
export function setPolicy(g: GameState, k: 'recruit' | 'train' | 'tax', v: number) { const s = g.player.ownSect ? g.world.sects[g.player.ownSect] : undefined; if (s) { s.policy ??= { recruit: 1, train: 1, tax: 1 }; s.policy[k] = clamp(v, 0, 2); } }
export function sectWithdraw(g: GameState, n: number): Res { const s = g.player.ownSect ? g.world.sects[g.player.ownSect] : undefined; if (!s) return NO('你不是宗主'); n = Math.min(n, s.wealth); if (n <= 0) return NO('库房空空'); s.wealth -= n; addLingshi(g, n); s.prestige = Math.max(0, s.prestige - 0.5); return OK(`从库房支取 ${fmt(n)} 灵石`); }
export function sectDonate(g: GameState, n: number): Res { const p = g.player, s = mySect(g); if (!s || !p.sect) return NO('你没有宗门'); if (!spend(g, n)) return NO('灵石不足'); s.wealth += n; const c = Math.round(n / Math.max(1, wealthAt(Math.max(1, p.realm))) * 120); p.sect.contrib += c; return OK(`捐献 ${fmt(n)} 灵石，贡献 +${c}`); }
export function diplomacy(g: GameState, other: string, act: 'gift' | 'ally' | 'war' | 'peace'): Res {
  const p = g.player, s = p.ownSect ? g.world.sects[p.ownSect] : undefined, o = g.world.sects[other]; if (!s || !o?.alive) return NO('无法交涉');
  const rel = s.rel[o.id] ?? 0, set = (v: number) => { s.rel[o.id] = clamp(v, -100, 100); o.rel[s.id] = s.rel[o.id]; };
  if (act === 'gift') { const cost = Math.round(wealthAt(5 + o.world * 3) * 0.5); if (s.wealth < cost && !spend(g, cost)) return NO(`需 ${fmt(cost)} 灵石`); if (s.wealth >= cost) s.wealth -= cost; o.wealth += cost; set(rel + 12); return OK(`${o.name}收下了礼物，关系改善。`); }
  if (act === 'ally') { if (rel < 50) return NO('关系需达到 50'); if (!s.allies.includes(o.id)) { s.allies.push(o.id); o.allies.push(s.id); addHistory(g, { kind: 'sect', text: `${s.name}与${o.name}结为盟友。`, sect: s.id }); } return OK(`与${o.name}缔结盟约。`); }
  if (act === 'war') { if (s.war) return NO('已在交战'); s.war = { foe: o.id, since: g.day, score: 0 }; o.war ??= { foe: s.id, since: g.day, score: 0 }; set(-100); s.allies = s.allies.filter(x => x !== o.id); o.allies = o.allies.filter(x => x !== s.id); addHistory(g, { kind: 'war', text: `${s.name}向${o.name}宣战！`, sect: s.id, major: true }); return OK(`战书已下。`); }
  if (!s.war || s.war.foe !== o.id) return NO('并未交战'); const cost = Math.round(wealthAt(5 + o.world * 3) * (s.war.score < 0 ? 2 : 0.5)); if (s.wealth < cost) return NO(`议和需赔付 ${fmt(cost)} 灵石（宗门库房）`); s.wealth -= cost; o.wealth += cost; s.war = undefined; if (o.war?.foe === s.id) o.war = undefined; set(-30); addHistory(g, { kind: 'war', text: `${s.name}与${o.name}罢兵议和。`, sect: s.id }); return OK('双方罢兵。');
}
/** 邀请 NPC 入宗 */
export function recruit(g: GameState, n: NPC): Res { const p = g.player, s = p.ownSect ? g.world.sects[p.ownSect] : undefined; if (!s) return NO('你不是宗主'); if (n.sect === s.id) return NO('已是本宗之人'); const r = relOf(g, n.id); const need = n.sect ? 70 : 35; if (r.favor < need) return NO(`${n.name}不为所动（需好感 ${need}）`); if (n.realm > p.realm) return NO('对方修为在你之上，不肯屈就'); if (sectEconomy(g, s).members >= 12 + 6 * (s.b.dorm ?? 0)) return NO('弟子宿舍已满，需扩建'); n.sect = s.id; n.rank = clamp(n.realm - 3, 1, 6); npcBio(n, g.day, `应${p.name}之邀加入${s.name}。`); s.prestige += 1; return OK(`${n.name}加入了${s.name}。`); }
/** 时间流逝：俸禄、值守任务、玩家宗门经营、战争回合 */
export function tickSect(g: GameState, dt: number) {
  const p = g.player; if (!p.sect) return; const s = mySect(g);
  if (!s || !s.alive) { log(g, `${s?.name ?? '宗门'}已不复存在，你成了无根之萍。`, 'bad'); p.sect = undefined; p.ownSect = undefined; return; }
  const months = Math.floor(g.day / 30) - Math.floor((g.day - dt) / 30);
  if (months > 0) {
    if (!s.isPlayer) addLingshi(g, stipend(g) * Math.min(months, 600));
    else { const e = sectEconomy(g, s), W = wealthAt(4 + s.world * 3), m = Math.min(months, 1200); s.wealth = Math.max(0, s.wealth + (e.income - e.upkeep) * m); s.mass = clamp(s.mass + m * (0.4 + s.prestige * 0.02) * (s.policy?.recruit ?? 1) * (s.wealth > 0 ? 1 : -1), 3, e.cap * 6); s.prestige = clamp(s.prestige + m * 0.01 * (s.b.library ?? 0), 0, 100); if (s.wealth <= 0 && e.upkeep > e.income && chance(g, 0.2)) log(g, `${s.name}入不敷出，弟子开始流失。`, 'bad'); void W; }
  }
  if (p.flags.patrolTask && p.flags.patrolUntil) { if (p.loc !== s.home || p.activity.kind === 'travel') { delete p.flags.patrolTask; delete p.flags.patrolUntil; log(g, '你擅离职守，值守任务作废。', 'bad'); } else if (g.day >= p.flags.patrolUntil) { completeTask(g, p.flags.patrolTask); delete p.flags.patrolTask; delete p.flags.patrolUntil; } }
  for (const t of [...p.sect.tasks]) if (p.flags['taskDone_' + t.id]) completeTask(g, t.id);
  if (p.flags.wonLeader) becomeLeader(g, s);
  void sectPower;
}
