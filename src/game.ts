// 玩家侧核心逻辑：创建、属性、修炼、突破、天劫、物品、探索、战斗结算、坊市、赌石、宗门、人物关系、轮回、存档。
import { REALMS, PHYS, PHYS_MAP, ART_MAP, ARTS, ITEM_MAP, ITEMS, LOCS, LOC_MAP, PATH_MAP, ZANG, BEASTS, BEAST_PRE, ELEMS, TIERS, ERAS, R_EMPEROR, RECIPES, ORIGINS, TEMPERS, GRADES, PATHS } from './data';
import { rnd, ri, pick, chance, clamp, wpick, fmt, Fighter, Skill, Battle } from './combat';
import { EVENTS, EVT_MAP, Eff } from './events';
import { newWorld, simYear, yearOf, chron, npcMul, npcPower, mkNPC } from './sim';
import type { Game, Player, NPC, Mode, EnemySpec, Report, Stone, Task, Settings, FightReq } from './types';

export const SAVE_V = 1;
export const RANKS = ['外门弟子', '内门弟子', '真传弟子', '长老', '宗主'];
const RANK_REQ: [number, number][] = [[0, 0], [200, 2], [1000, 3], [5000, 5], [20000, 6]]; // [贡献, 大境界]

export const log = (g: Game, s: string, k?: string) => { g.log.push({ t: g.w.t, s, k }); if (g.log.length > 200) g.log.splice(0, 50); };
export const physOf = (p: Player) => PHYS_MAP[p.phys];
export const realmOf = (p: Player) => REALMS[p.realm];
export const dateStr = (t: number) => `${Math.floor(t / 12) + 1}年${(t % 12) + 1}月`;
const modeCult = (p: Player) => p.mode === 'casual' ? 1.6 : p.mode === 'hard' ? 0.8 : p.mode === 'sandbox' ? p.sandMul : 1;
const unitLing = (p: Player) => Math.round(10 * Math.pow(1.25, p.realm));
const unitYuan = (p: Player) => Math.ceil(Math.pow(1.2, p.realm));
export const yuanPer = (p: Player) => Math.ceil(Math.pow(1.25, p.realm));
export const addItem = (p: Player, id: string, n: number) => { p.inv[id] = Math.max(0, (p.inv[id] || 0) + n); if (!p.inv[id]) delete p.inv[id]; if (n > 0 && !p.codex.includes(id)) p.codex.push(id); };

// ---------- 角色创建 ----------
export function rollAttrs() { const r = () => ri(8, 22); return { wu: r(), gen: r(), luck: r(), soul: r(), body: r(), fu: r(), heart: r() }; }
export function rollPhys(start: string): string {
  if (start === 'mortal') return 'fan';
  const w = start === 'genius' ? [0, 0, 10, 30, 30, 20] : [0, 55, 25, 12, 6, 2];
  return wpick(PHYS, p => w[p.r] / PHYS.filter(q => q.r === p.r).length).id;
}
export interface NewOpts { name: string; sex: 0 | 1; mode: Mode; origin: string; phys: string; a: Player['a']; temper: string; legacy?: Partial<Player> }
export function newPlayer(o: NewOpts): Player {
  const a = { ...o.a }; let ling = 30; const inv: Record<string, number> = { p_qi: 2, p_heal: 2 }; const arts: Record<string, number> = { m0: 1, a1: 1 };
  const eq: Player['eq'] = {};
  if (o.origin === 'farm') { a.gen += 5; ling = 10; } if (o.origin === 'noble') { ling = 330; arts.m1 = 1; a.heart -= 3; }
  if (o.origin === 'orphan') { a.heart += 8; a.luck += 3; ling = 0; } if (o.origin === 'scholar') { a.wu += 6; a.soul += 3; a.body -= 3; }
  if (o.origin === 'hunter') { a.body += 6; inv.w1 = 1; eq.weapon = 'w1'; } if (o.origin === 'reborn') { a.wu += 3; a.fu += 6; }
  const ph = PHYS_MAP[o.phys];
  const p: Player = {
    name: o.name || '无名', sex: o.sex, seed: ri(1, 1e9), phys: o.phys, origin: o.origin, temper: o.temper, elem: ph.elem === '无' ? pick(['金', '木', '水', '火', '土']) : ph.elem, a,
    age: 16, lifeAdd: 0, realm: 0, xp: 0, found: 100, dao: 0, hp: 1, mp: 1, injury: 0, karma: 0, ling, inv, eq, eqLv: {}, rune: {}, arts, artXp: {}, main: arts.m1 ? 'm1' : 'm0', pas: [], act: ['a1'],
    loc: 'qs', seen: [], tier: 0, sect: -1, contrib: 0, rank: 0, tasks: [], taskYear: -1, biYear: -1, zang: [], sea: 0, rel: {}, bond: {}, stoneSkill: 0, kills: 0, wins: 0, lives: 1,
    breakBuff: 0, tribBuff: 0, lifePills: 0, immortal: 0, ach: [], flags: {}, mode: o.mode, sandMul: 1, title: '', evtSeen: [], codex: [o.phys, ...Object.keys(arts), ...Object.keys(inv)],
  };
  const L = o.legacy;
  if (L) { // 轮回继承
    p.lives = (L.lives || 1) + 1; p.ach = L.ach || []; p.dao = L.dao || 0; p.karma = L.karma || 0; p.codex = [...new Set([...(L.codex || []), ...p.codex])];
    for (const k in L.arts || {}) p.arts[k] = Math.max(p.arts[k] || 0, (L.arts as any)[k]);
    const bonus = L.flags?.legacyAttr || 0; for (const k in p.a) (p.a as any)[k] += bonus;
    p.flags.legacyAttr = bonus;
  }
  reveal(p);
  return p;
}
export const DEF_SET: Settings = { shake: true, flash: true, music: 0.5, sfx: 0.7, mute: false, speed: 1, auto: false, guide: 0 };
export function newGame(slot: number, o: NewOpts, world?: Game['w'], set?: Settings): Game {
  const g: Game = { v: SAVE_V, slot, p: newPlayer(o), w: world || newWorld(), log: [], last: Date.now(), set: set || { ...DEF_SET }, stones: [], stoneT: -99, msgs: [] };
  const s = pStats(g); g.p.hp = s.hp; g.p.mp = s.mp;
  log(g, o.legacy ? `轮回转世，第${g.p.lives}世。你带着前世的道韵与功法记忆，再度踏上仙途。` : `${g.p.name}，${ORIGINS.find(x => x.id === o.origin)?.n}，身具【${physOf(g.p).n}】，自青石村踏上仙途。`, 'sys');
  return g;
}

// ---------- 属性 ----------
export const artMul = (lv: number) => 1 + 0.12 * (lv - 1);
export function lifeMax(p: Player) { const sp = physOf(p).sp; return Math.round(realmOf(p).life * (sp === 'long' || sp === 'time' ? 1.5 : sp === 'short' ? 0.6 : 1) * (p.path === 'time' ? 1.3 : 1) * (1 + p.immortal * 0.3) + p.lifeAdd); }
export function bonus(g: Game) {
  const p = g.p, b: Record<string, number> = { atk: 0, def: 0, hp: 0, mp: 0, soul: 0, spd: 0, crit: 0, dodge: 0, cult: 0, treasure: 0 };
  const add = (st: Record<string, number> | undefined, m = 1) => { for (const k in st) b[k] = (b[k] || 0) + st[k] * m; };
  if (p.main && ART_MAP[p.main]) { const a = ART_MAP[p.main], m = a.pow * artMul(p.arts[p.main] || 1); add({ cult: m, atk: m / 2, def: m / 2, hp: m / 2, soul: m / 2 }); }
  for (const id of p.pas) { const a = ART_MAP[id]; if (!a) continue; const m = a.pow * artMul(p.arts[id] || 1); if (a.type === 'body') add({ hp: m, def: m / 2 }); else if (a.st) add({ [a.st]: m }); }
  for (const slot of ['weapon', 'armor', 'trinket', 'treasure'] as const) { const id = p.eq[slot]; if (id) add(ITEM_MAP[id].st, (1 + 0.1 * (p.eqLv[id] || 0)) * (1 + 0.05 * (p.rune[id] || 0))); }
  if (p.path) add(PATH_MAP[p.path].st, 1 + Math.min(2, p.dao / 200));
  for (const z of p.zang) add(ZANG[z].st);
  if (Object.values(p.bond).some(v => v === '师父' || v === '道侣')) b.cult += 0.1;
  if (p.sect >= 0 && g.w.sects[p.sect]) b.cult += 0.03 * g.w.sects[p.sect].fac.cave;
  return b;
}
export function pStats(g: Game) {
  const p = g.p, r = realmOf(p), ph = physOf(p), b = bonus(g);
  const base = r.pow * 10, late = 1 + ph.late * r.gi * (p.found / 100), fnd = 0.5 + p.found / 200, inj = p.injury > 0 ? 0.8 : 1;
  const atk = base * (1 + p.a.body / 200 + p.a.gen / 300) * ph.atk * late * fnd * (1 + b.atk) * inj;
  const def = base * 0.6 * (1 + p.a.body / 150) * ph.def * late * fnd * (1 + b.def) * inj;
  const hp = Math.round(base * 12 * (1 + p.a.body / 100) * ph.hp * late * fnd * (1 + b.hp));
  const mp = Math.round(base * 6 * (1 + p.a.soul / 100) * (1 + p.sea * 0.04) * (1 + b.mp));
  const soul = base * (1 + p.a.soul / 80) * ph.soul * late * fnd * (1 + b.soul) * inj * (r.gi >= 5 ? 1.15 : 1);
  const spd = 100 * ph.spd * (1 + b.spd) * (r.gi >= 3 ? 1.15 : 1);
  const crit = clamp(0.05 + p.a.luck / 800 + b.crit, 0, 0.6);
  const dodge = clamp(0.04 + (spd - 100) / 600 + b.dodge + (ph.sp === 'void' ? 0.15 : 0) + (r.gi >= 3 ? 0.04 : 0), 0, 0.6);
  return { atk, def, hp, mp, soul, spd, crit, dodge, power: atk * 2 + def * 1.5 + hp / 6 + soul * 1.2, b };
}
export function need(p: Player) { return p.realm >= REALMS.length - 1 ? Infinity : Math.round(REALMS[p.realm + 1].need * physOf(p).cost); }
export function rate(g: Game) { // 每月修为
  const p = g.p, ph = physOf(p), b = bonus(g), loc = LOC_MAP[p.loc];
  return 12 * Math.pow(1.3, p.realm) * (1 + p.a.gen / 60) * (1 + p.a.wu / 150) * ph.cult * (1 + b.cult) * loc.aura * (0.5 + p.found / 200) * ERAS[g.w.era].aura * modeCult(p) * (ph.id === 'xingchen' && p.tier >= 2 ? 1.5 : 1) * (ph.sp === 'waste' ? 1 + realmOf(p).gi * 0.12 : 1);
}

// ---------- 时间 ----------
export function advance(g: Game, months: number) {
  const p = g.p, s = pStats(g);
  for (let i = 0; i < months && !g.dead; i++) {
    g.w.t++; if (g.w.vision > 0) g.w.vision--;
    if (p.mode !== 'observer') { p.age += 1 / 12; if (p.injury > 0) p.injury--; }
    if (g.w.t % 12 === 0) simYear(g);
    if (p.mode !== 'observer' && p.age >= lifeMax(p)) { g.dead = '寿元耗尽，坐化于' + LOC_MAP[p.loc].n; chron(g.w, `【${p.name}】寿元耗尽，坐化。`, 'death'); }
  }
  const rg = Math.min(1, months * (physOf(p).sp === 'long' ? 0.3 : 0.15));
  p.hp = Math.min(s.hp, p.hp + s.hp * rg); p.mp = Math.min(s.mp, p.mp + s.mp * Math.min(1, months * 0.3));
  checkAch(g);
}
const gainXp = (g: Game, v: number) => { g.p.xp = Math.min(need(g.p) === Infinity ? g.p.xp + v : need(g.p) * 1.0, g.p.xp + v); };

// ---------- 修炼 ----------
export function meditate(g: Game, months = 1) {
  const v = rate(g) * months; gainXp(g, v); advance(g, months);
  if (chance(0.06 + g.p.a.wu / 600)) { g.p.dao += physOf(g.p).sp === 'mortal' || physOf(g.p).sp === 'insight' ? 2 : 1; log(g, '吐纳之间心有所悟，道韵+1。', 'good'); }
  return v;
}
export function absorb(g: Game): string {
  const p = g.p, n = yuanPer(p);
  if ((p.inv.yuan || 0) < n && (p.inv.shenyuan || 0) > 0) { addItem(p, 'shenyuan', -1); addItem(p, 'yuan', 100); }
  if ((p.inv.yuan || 0) < n) return `源石不足（需要${n}块）`;
  addItem(p, 'yuan', -n); const v = rate(g) * 2.5; gainXp(g, v); return `炼化${n}块源石，修为+${fmt(v)}`;
}
export function comprehend(g: Game): string {
  const p = g.p; if (!p.main) return '尚无主修功法';
  advance(g, 1); const sp = physOf(p).sp; const v = (5 + p.a.wu / 5) * (sp === 'insight' ? 2 : 1);
  return gainArtXp(g, p.main, v) + (chance(0.3) ? (p.dao += 1, ' 道韵+1') : '');
}
export const artNeed = (id: string, lv: number) => Math.round(30 * Math.pow(lv, 1.7) * (ART_MAP[id].g + 1));
export function gainArtXp(g: Game, id: string, v: number): string {
  const p = g.p; if ((p.arts[id] || 0) >= 9) return `《${ART_MAP[id].n}》已臻圆满。`;
  p.artXp[id] = (p.artXp[id] || 0) + v;
  if (p.artXp[id] >= artNeed(id, p.arts[id])) { p.artXp[id] = 0; p.arts[id]++; log(g, `《${ART_MAP[id].n}》参悟至第${p.arts[id]}层！`, 'good'); return `《${ART_MAP[id].n}》突破至第${p.arts[id]}层！`; }
  return `参悟《${ART_MAP[id].n}》，领悟+${Math.round(v)}（${Math.round(p.artXp[id])}/${artNeed(id, p.arts[id])}）`;
}
export const attrCap = (p: Player) => 60 + realmOf(p).gi * 25;
export function temper(g: Game): string {
  const p = g.p, s = pStats(g); if (p.hp < s.hp * 0.35) return '气血不足，无法锤炼肉身';
  if (p.a.body >= attrCap(p)) return '肉身已达当前境界极限';
  const sp = physOf(p).sp, v = (realmOf(p).gi >= 4 ? 2 : 1) * (sp === 'body' ? 1.5 : 1);
  p.hp -= s.hp * 0.3; p.a.body = Math.min(attrCap(p), p.a.body + v); advance(g, 1); return `千锤百炼，肉身+${v}`;
}
export function soulTrain(g: Game): string {
  const p = g.p, s = pStats(g); if (p.mp < s.mp * 0.5) return '神力不足，无法凝练神魂';
  if (p.a.soul >= attrCap(p)) return '神魂已达当前境界极限';
  p.mp -= s.mp * 0.5; p.a.soul = Math.min(attrCap(p), p.a.soul + 1); advance(g, 1); return '观想存神，神魂+1';
}
export function visionStudy(g: Game): string {
  const p = g.p; if (g.w.vision <= 0) return '此刻天地间并无异象'; if (p.flags.vision === g.w.visionId) return '此次异象你已参悟过';
  p.flags.vision = g.w.visionId; const d = Math.round(3 + p.a.wu / 8); p.dao += d; gainXp(g, rate(g) * 4); advance(g, 1); return `参悟天地异象，道韵+${d}，修为大进`;
}
export function expandSea(g: Game): string {
  const p = g.p; if (realmOf(p).gi < 1) return '尚未开辟苦海'; const cap = 4 + realmOf(p).gi * 2; if (p.sea >= cap) return '苦海已拓至当前极限';
  const c = need(p) * 0.2; if (p.xp < c) return '修为不足（需当前境界20%修为）'; p.xp -= c; p.sea++; return `苦海拓宽，神力上限永久+4%（${p.sea}/${cap}）`;
}
export function seclusionPreview(g: Game, years: number) {
  const p = g.p, left = lifeMax(p) - p.age;
  return { xp: rate(g) * 12 * years * 0.7, need: need(p), left, after: left - years, demon: clamp((30 - p.a.heart) / 200, 0.01, 0.2), danger: left - years < 5 };
}
export function seclude(g: Game, years: number): Report {
  const p = g.p, y0 = g.w.chron.length, x0 = p.xp, r0 = p.realm, rep: Report = { title: `闭关${years}年`, months: 0, xp: 0, breaks: [], news: [], bonds: [], lifeLeft: 0, notes: [] };
  const m0 = g.msgs.length; let total = 0;
  for (let y = 0; y < years && !g.dead; y++) {
    if (lifeMax(p) - p.age < 1.5) { rep.notes.push('寿元将尽，你被迫出关。'); break; }
    const v = rate(g) * 12 * 0.7; total += v; gainXp(g, v); advance(g, 12); rep.months += 12;
    if (y % 10 === 9 && chance(clamp((30 - p.a.heart) / 200, 0.01, 0.2) * 3)) { p.xp *= 0.8; p.injury = 6; rep.notes.push('闭关中心魔滋生，损失部分修为。'); }
    while (p.xp >= need(p) && p.realm < REALMS.length - 1 && !REALMS[p.realm + 1].major) { const r = tryBreak(g); if (r === 'ok') rep.breaks.push(realmOf(p).name); else break; }
  }
  rep.xp = total; rep.news = g.w.chron.slice(y0).filter(c => c.k !== 'duel').slice(-14); rep.bonds = g.msgs.slice(m0).map(m => m.s); rep.lifeLeft = lifeMax(p) - p.age;
  if (p.xp >= need(p)) rep.notes.push('修为已至瓶颈，需亲自渡劫突破。');
  log(g, `闭关${rep.months / 12}年出关。${r0 !== p.realm ? '境界提升至' + realmOf(p).name : ''}`, 'sys'); void x0;
  return rep;
}

// ---------- 突破与天劫 ----------
export function breakRate(g: Game) { const p = g.p; return clamp(0.95 - p.realm * 0.012 + (p.found - 100) / 300 + p.a.heart / 500 + p.breakBuff, 0.2, 0.98); }
export function emperorBlocked(g: Game) { return g.p.realm + 1 === R_EMPEROR && g.w.emperor !== -1 && ERAS[g.w.era].n !== '黄金大世' && g.p.found < 160; }
export function tryBreak(g: Game): 'ok' | 'fail' | 'trib' | 'blocked' | 'no' {
  const p = g.p; if (p.realm >= REALMS.length - 1 || p.xp < need(p)) return 'no';
  const nx = REALMS[p.realm + 1];
  if (emperorBlocked(g)) return 'blocked';
  if (nx.major && nx.trib) return 'trib';
  if (chance(breakRate(g))) { applyBreak(g, 1); return 'ok'; }
  p.xp *= 0.7; p.found = Math.max(40, p.found - 1); p.breakBuff = 0; log(g, `冲击${nx.name}失败，修为受损。`, 'bad'); return 'fail';
}
export function applyBreak(g: Game, grade: number) { // grade 2完美 1正常 0带伤
  const p = g.p; p.realm++; p.xp = 0; p.breakBuff = 0; p.tribBuff = 0; const r = realmOf(p), ph = physOf(p);
  if (grade === 2) { p.found = Math.min(200, p.found + Math.round(5 * (ph.sp === 'mortal' ? 1.5 : 1))); p.a.heart += 1; }
  if (grade === 0) p.injury = 12;
  if (r.major && ph.sp === 'waste') { for (const k in p.a) (p.a as any)[k] += 3; log(g, '破而后立！绝脉再续，全属性+3。', 'good'); }
  if (r.group === '道宫') g.choice = 'zang'; if (r.group === '斩道') g.choice = 'path';
  const s = pStats(g); p.hp = grade === 0 ? s.hp * 0.3 : s.hp; p.mp = s.mp;
  log(g, `突破成功！晋升【${r.name}】${grade === 2 ? '（完美）' : grade === 0 ? '（带伤）' : ''}。寿元上限${fmt(lifeMax(p))}年。`, 'good');
  if (r.major) chron(g.w, `【${p.name}】${r.trib ? '渡过' + r.trib + '，' : ''}晋升${r.name}。`, 'break');
  if (r.i === R_EMPEROR) { g.w.emperor = -2; g.w.emperorName = p.name; p.title = '大帝'; chron(g.w, `【${p.name}】证道成帝！一人压万道，诸天皆颤。`, 'era'); }
  if (r.i === REALMS.length - 1) { p.title = '红尘仙'; chron(g.w, `【${p.name}】于红尘中成仙，万古唯一。`, 'era'); }
  for (let t = 0; t < TIERS.length; t++) if (r.gi === TIERS[t].gi && r.major && t > 0) log(g, `你已有资格前往【${TIERS[t].n}】（${TIERS[t].sub}）。在「世界」中跨域。`, 'sys');
  checkAch(g);
}
export const TRIBS: Record<string, { n: number; T: number; types: string[]; d: string }> = {
  普通雷劫: { n: 3, T: 1.0, types: ['雷'], d: '三道劫雷，洗练凡躯。' },
  五行天劫: { n: 5, T: 1.3, types: ['金', '木', '水', '火', '土'], d: '五行轮转，逐一降临。' },
  九重雷劫: { n: 9, T: 1.7, types: ['雷'], d: '九重雷海，一重强过一重。' },
  心魔劫: { n: 4, T: 1.4, types: ['魂'], d: '劫由心生，道心不坚者万劫不复。' },
  混沌雷劫: { n: 6, T: 1.9, types: ['混'], d: '混沌神雷，磨灭万法。' },
  古代强者虚影: { n: 3, T: 1.8, types: ['影'], d: '天地烙印显化，古之强者与你同阶一战。' },
  少年大帝虚影: { n: 4, T: 2.3, types: ['影'], d: '历代大帝年少时的烙印走出雷海。' },
  成道天劫: { n: 9, T: 2.8, types: ['雷', '混', '影'], d: '万道哀鸣，天心印记横压而下。' },
  仙道大劫: { n: 9, T: 3.3, types: ['混', '影', '魂'], d: '红尘成仙，为天地所不容。' },
};
export interface TribWave { type: string; dmg: number; n: string }
export function tribPlan(g: Game) {
  const p = g.p, nx = REALMS[p.realm + 1], cfg = TRIBS[nx.trib], ph = physOf(p);
  const refHp = realmOf(p).pow * 10 * 12 * 1.3;
  let mul = (p.mode === 'casual' ? 0.7 : p.mode === 'hard' ? 1.25 : 1) * (ph.sp === 'chaos' || ph.sp === 'short' ? 1.3 : 1) * (p.loc === 'dt' ? 0.85 : 1) * (p.tribBuff ? 0.8 : 1) * (p.path === 'thunder' ? 0.8 : 1);
  if (nx.i === R_EMPEROR && g.w.emperor !== -1) mul *= 1.5; // 逆天证道
  const tot = cfg.n * (cfg.n + 1) / 2, waves: TribWave[] = [];
  for (let i = 0; i < cfg.n; i++) { const type = cfg.types[i % cfg.types.length]; waves.push({ type, n: type === '影' ? `第${i + 1}道·虚影一击` : type === '魂' ? `第${i + 1}重·心魔幻境` : `第${i + 1}道·${type}劫`, dmg: refHp * cfg.T * (i + 1) / tot * mul * (type === '雷' && ph.sp === 'thunder' ? 0.7 : 1) }); }
  return { kind: nx.trib, cfg, waves, target: nx.name, array: (p.inv.a_array || 0) > 0 };
}
export function tribWave(g: Game, w: TribWave, choice: string, hp: number): { dmg: number; txt: string; hp: number } {
  const p = g.p, s = pStats(g), ref = realmOf(p).pow * 10;
  let dmg = w.dmg, txt = '';
  const mit = clamp(s.def / (ref * 0.6 * 2.4), 0, 0.6);
  if (w.type === '魂') dmg *= (1 - clamp(p.a.heart / 90, 0, 0.7)) * (physOf(p).sp === 'calm' ? 0.5 : 1) * (physOf(p).sp === 'thunder' ? 1.2 : 1);
  if (choice === 'body') { dmg *= 1 - mit; txt = '你以肉身硬撼天劫'; if (chance(0.4) && p.a.body < attrCap(p)) { p.a.body++; txt += '，劫力淬体，肉身+1'; } }
  else if (choice === 'mp') { p.mp -= s.mp * 0.25; dmg *= 0.5 * (1 - mit * 0.5); txt = w.type === '魂' ? '你紧守灵台一点清明' : '你撑起神力光幕'; }
  else if (choice === 'treasure') { dmg *= 0.3; txt = `你祭出${ITEM_MAP[p.eq.treasure!].n}挡劫`; if (chance(0.15) && (p.eqLv[p.eq.treasure!] || 0) > 0) { p.eqLv[p.eq.treasure!]--; txt += '，法宝受损降了一阶'; } }
  else if (choice === 'attack') { const ok = chance(clamp(0.35 + (s.atk / ref - 1) * 0.25 + s.crit, 0.15, 0.85)); if (ok) { dmg *= 0.15; p.found = Math.min(200, p.found + 1); txt = '你逆劫而上，一击轰碎劫云！根基+1'; } else { dmg *= 1.25; txt = '你逆劫而上，却被劫雷正面轰中'; } }
  else if (choice === 'pill') { addItem(p, 'p_heal', -1); hp = Math.min(s.hp, hp + s.hp * 0.5); dmg *= 0.8; txt = '你吞下回春丹，气血回涌'; }
  dmg = Math.round(dmg); hp = Math.max(0, hp - dmg);
  return { dmg, txt: `${txt}，承受 ${fmt(dmg)} 伤害。`, hp };
}
export function finishTrib(g: Game, hpFrac: number): { grade: string; txt: string } {
  const p = g.p, nx = REALMS[p.realm + 1], ph = physOf(p);
  if (hpFrac > 0.6) { applyBreak(g, 2); return { grade: '完美突破', txt: `劫云散尽，霞光万道。你以完美之姿晋升${nx.name}，根基更进一步。` }; }
  if (hpFrac > 0.25) { applyBreak(g, 1); return { grade: '正常突破', txt: `你渡过了${nx.trib}，晋升${nx.name}。` }; }
  if (hpFrac > 0) { applyBreak(g, 0); return { grade: '带伤突破', txt: `你浑身焦黑，勉强撑过最后一道劫，晋升${nx.name}，需静养一年。` }; }
  const r = rnd(); p.breakBuff = 0; p.tribBuff = 0; p.hp = pStats(g).hp * 0.1; p.injury = 12;
  const deathP = ph.sp === 'undying' || p.mode === 'casual' ? 0 : p.mode === 'hard' ? 0.3 : 0.05;
  if (r < deathP) {
    if (p.mode === 'hard') { g.dead = `渡${nx.trib}失败，身死道消`; chron(g.w, `【${p.name}】渡${nx.trib}失败，身死道消。`, 'death'); return { grade: '陨落', txt: '劫雷之下，形神俱灭。' }; }
    p.realm = Math.max(0, p.realm - 1); p.found = Math.max(40, p.found - 10); p.xp = 0; return { grade: '境界跌落·根基受损', txt: '你本该陨落，一缕残魂被护道之物救回。境界跌落一阶，根基-10。' };
  }
  if (r < deathP + 0.12) { p.realm = Math.max(0, p.realm - 1); p.xp = need(p) * 0.5; return { grade: '境界跌落', txt: '天劫将你的道基劈散，境界跌落一阶。' }; }
  if (r < deathP + 0.4) { p.found = Math.max(40, p.found - 10); p.xp *= 0.6; return { grade: '根基受损', txt: '你被天劫重创，根基-10，修为受损。' }; }
  p.xp *= 0.5; return { grade: '渡劫失败', txt: '你在劫云下昏死过去，醒来时修为倒退。' };
}
export function chooseZang(g: Game, z: string) { g.p.zang.push(z); g.choice = undefined; log(g, `开启${ZANG[z].n}。`, 'good'); }
export function choosePath(g: Game, id: string) { g.p.path = id; g.choice = undefined; log(g, `斩道明志，你择定了【${PATH_MAP[id].n}】。`, 'good'); chron(g.w, `【${g.p.name}】斩道，走上${PATH_MAP[id].n}。`, 'break'); }

// ---------- 物品 / 装备 / 功法 ----------
export function useItem(g: Game, id: string): string {
  const p = g.p, s = pStats(g); if (!(p.inv[id] > 0)) return '没有该物品';
  const use = () => addItem(p, id, -1);
  switch (id) {
    case 'p_qi': use(); gainXp(g, need(p) === Infinity ? 0 : need(p) * 0.15); return '修为+15%';
    case 'p_heal': use(); p.hp = Math.min(s.hp, p.hp + s.hp * 0.5); return '气血回复50%';
    case 'p_mp': use(); p.mp = Math.min(s.mp, p.mp + s.mp * 0.6); return '神力回复60%';
    case 'p_break': if (p.breakBuff > 0) return '药力尚未消散'; use(); p.breakBuff = 0.15; return '下次突破成功率+15%';
    case 'p_trib': if (p.tribBuff) return '药力尚未消散'; use(); p.tribBuff = 1; return '下次天劫伤害-20%';
    case 'p_life': { use(); const v = Math.max(1, Math.round(20 / Math.pow(2, p.lifePills))); p.lifePills++; p.lifeAdd += v; return `寿元+${v}年`; }
    case 'p_body': if (p.a.body >= attrCap(p)) return '肉身已达极限'; use(); p.a.body++; return '肉身+1';
    case 'p_soul': if (p.a.soul >= attrCap(p)) return '神魂已达极限'; use(); p.a.soul++; return '神魂+1';
    case 'p_found': if (p.found >= 150) return '固元丹对你已无效'; use(); p.found = Math.min(150, p.found + 3); return '根基+3';
    case 'p_heart': use(); p.a.heart++; p.injury = 0; return '道心+1，伤势痊愈';
    case 'h_immortal': if (p.immortal) return '不死神药只能活出一世'; use(); p.immortal = 1; chron(g.w, `【${p.name}】服下不死神药，活出第二世。`, 'era'); return '寿元上限永久+30%！';
    case 'yuan': case 'shenyuan': return absorb(g);
    case 'm_scroll': { if (p.inv.m_scroll < 5) return '需集齐5卷残卷'; addItem(p, id, -5); return learnRandom(g, Math.min(6, 1 + Math.floor(realmOf(p).gi / 2))); }
  }
  const it = ITEM_MAP[id];
  if (it.t === 'equip') { p.eq[it.slot!] = id; return `装备了${it.n}`; }
  return '无法直接使用';
}
export function unequip(g: Game, slot: keyof Player['eq']) { delete g.p.eq[slot]; }
export function enhance(g: Game, id: string): string {
  const p = g.p, it = ITEM_MAP[id], lv = p.eqLv[id] || 0; if (lv >= 10) return '已强化至极限';
  const hi = it.g >= 3, mat = hi ? 'm_ore2' : 'm_ore', n = hi ? 1 + Math.floor(lv / 3) : 3 + lv * 2, cost = Math.round(it.price * 0.2 * (lv + 1));
  if ((p.inv[mat] || 0) < n || p.ling < cost) return `需要${ITEM_MAP[mat].n}×${n}、灵石${fmt(cost)}`;
  addItem(p, mat, -n); p.ling -= cost;
  if (!chance(1 - lv * 0.06)) return '祭炼失败，材料化为飞灰';
  p.eqLv[id] = lv + 1;
  if (it.slot === 'treasure' && lv + 1 === 6) { log(g, `${it.n}诞生了器灵！技能威力大增。`, 'good'); }
  if (it.slot === 'treasure' && lv + 1 === 10 && p.realm >= R_EMPEROR) chron(g.w, `【${p.name}】的本命法宝${it.n}蜕变为极道帝兵！`, 'era');
  return `${it.n}祭炼至+${lv + 1}`;
}
export function engrave(g: Game, id: string): string {
  const p = g.p; if ((p.rune[id] || 0) >= 3) return '道纹已刻满'; if (!(p.inv.m_rune > 0)) return '没有道纹碎片';
  addItem(p, 'm_rune', -1); p.rune[id] = (p.rune[id] || 0) + 1; return `铭刻道纹（${p.rune[id]}/3）`;
}
export function craft(g: Game, i: number): string {
  const p = g.p, [id, h, c, h2, diff] = RECIPES[i];
  if ((p.inv.m_herb || 0) < h || (p.inv.m_core || 0) < c || (p.inv.m_herb2 || 0) < h2) return '材料不足';
  addItem(p, 'm_herb', -h); addItem(p, 'm_core', -c); addItem(p, 'm_herb2', -h2); advance(g, 1);
  const ok = chance(clamp(0.5 + (p.a.soul + p.a.wu / 2 + (p.flags.alch || 0) - diff) / 100, 0.1, 0.97)); p.flags.alch = (p.flags.alch || 0) + 1;
  if (!ok) return '炸炉了！材料尽毁（炼丹熟练+1）';
  const n = chance(0.25) ? 2 : 1; addItem(p, id, n); return `丹成！获得${ITEM_MAP[id].n}×${n}`;
}
export function learnArt(g: Game, id: string): string {
  const p = g.p, a = ART_MAP[id]; if (p.arts[id]) { return gainArtXp(g, id, 40) + '（已习得，转化为领悟）'; }
  p.arts[id] = 1; if (!p.codex.includes(id)) p.codex.push(id); log(g, `习得${GRADES[a.g]}功法《${a.n}》。`, 'good'); return `习得${GRADES[a.g]}《${a.n}》`;
}
export function learnRandom(g: Game, maxG: number): string {
  const pool = ARTS.filter(a => a.g <= maxG && a.g >= Math.max(0, maxG - 2) && !a.id.startsWith('j')); const un = pool.filter(a => !g.p.arts[a.id]);
  return learnArt(g, pick(un.length ? un : pool).id);
}
export function setArt(g: Game, id: string) {
  const p = g.p, a = ART_MAP[id];
  if (a.type === 'main') p.main = id;
  else if (a.type === 'aux' || a.type === 'body') { if (p.pas.includes(id)) p.pas = p.pas.filter(x => x !== id); else { if (p.pas.length >= 2) p.pas.shift(); p.pas.push(id); } }
  else { if (p.act.includes(id)) p.act = p.act.filter(x => x !== id); else { if (p.act.length >= 4) p.act.shift(); p.act.push(id); } }
}

// ---------- 地图 ----------
const dist = (a: string, b: string) => Math.hypot(LOC_MAP[a].x - LOC_MAP[b].x, LOC_MAP[a].y - LOC_MAP[b].y);
export function reveal(p: Player) { for (const l of LOCS) if (l.tier === LOC_MAP[p.loc].tier && !l.hidden && !p.seen.includes(l.id) && dist(p.loc, l.id) < 40) p.seen.push(l.id); if (!p.seen.includes(p.loc)) p.seen.push(p.loc); }
export function travelTime(g: Game, to: string) { const p = g.p; return Math.max(1, Math.ceil(dist(p.loc, to) / 22 * (p.inv.f_boat ? 0.5 : 1) * (realmOf(p).gi >= 5 ? 0.5 : 1))); }
export function travel(g: Game, to: string): string {
  const p = g.p, l = LOC_MAP[to]; if (l.tier !== p.tier || !p.seen.includes(to)) return '无法前往';
  const m = travelTime(g, to); advance(g, m); p.loc = to; reveal(p); log(g, `历时${m}月，抵达${l.n}。`);
  if (chance(0.18) && !g.dead) explore(g, true);
  return `抵达${l.n}`;
}
export function crossTier(g: Game, t: number): string {
  const p = g.p; if (realmOf(p).gi < TIERS[t].gi) return `需达到${REALMS.find(r => r.gi === TIERS[t].gi)!.group}境`;
  advance(g, 6); p.tier = t; p.loc = LOCS.find(l => l.tier === t)!.id; reveal(p); log(g, `你跨越无尽距离，来到【${TIERS[t].n}】。`, 'sys'); return `抵达${TIERS[t].n}`;
}

// ---------- 探索与奇遇 ----------
function nearNpc(g: Game): NPC | undefined { const c = g.w.npcs.filter(n => n.alive && Math.abs(n.realm - g.p.realm) <= 3); return c.length ? pick(c) : undefined; }
export function explore(g: Game, free = false): string {
  const p = g.p, loc = LOC_MAP[p.loc], gi = realmOf(p).gi; if (!free) advance(g, 1); if (g.dead) return '';
  const foe = Object.keys(p.rel).map(Number).filter(id => p.rel[id] <= -50).map(id => g.w.npcs.find(n => n.id === id)).filter(n => n && n.alive && Math.abs(n.realm - p.realm) <= 5)[0];
  if (foe && chance(0.08)) { log(g, `仇家【${foe.n}】寻上门来！`, 'bad'); g.fight = { e: { n: foe.n, kind: 'npc', elem: PHYS_MAP[foe.phys].elem, realm: foe.realm, npc: foe.id }, ctx: 'revenge', lethal: true }; return '仇家来袭'; }
  const pool = EVENTS.filter(e => (!e.tier || e.tier.includes(loc.tier)) && (!e.type || e.type.includes(loc.type)) && gi >= (e.min || 0) && gi <= (e.max ?? 99) && !(e.once && p.evtSeen.includes(e.id)) && (e.era === undefined || e.era === g.w.era) && (e.sect === undefined || g.w.sects[e.sect]?.alive));
  const ev = wpick(pool, e => (p.evtSeen.includes(e.id) ? 0.35 : 1) * (e.type ? 1.6 : 1) * (e.era !== undefined ? 2 : 1));
  const npc = ev.d.includes('{npc}') ? nearNpc(g) : undefined;
  g.evt = { id: ev.id, npc: npc?.id, sect: ev.sect ?? (g.w.sects.filter(s => s.alive && s.id !== p.sect)[0] ? pick(g.w.sects.filter(s => s.alive && s.id !== p.sect)).id : 0) };
  if (!p.evtSeen.includes(ev.id)) p.evtSeen.push(ev.id);
  return ev.n;
}
export function evtText(g: Game, s: string) { const e = g.evt!; return s.replace('{npc}', `【${g.w.npcs.find(n => n.id === e.npc)?.n || '一名陌生修士'}】`).replace('{sect}', g.w.sects[e.sect || 0]?.n || '某大势力'); }
export function effText(g: Game, e: Eff): string[] {
  const p = g.p, o: string[] = [], AN: Record<string, string> = { wu: '悟性', gen: '根骨', luck: '气运', soul: '神魂', body: '肉身', fu: '福缘', heart: '道心' };
  if (e.xp) o.push(`修为+${fmt(need(p) === Infinity ? 0 : need(p) * e.xp)}`); if (e.ling) o.push(`灵石${e.ling > 0 ? '+' : ''}${fmt(e.ling * unitLing(p))}`); if (e.yuan) o.push(`源石${e.yuan > 0 ? '+' : ''}${e.yuan * unitYuan(p)}`);
  if (e.hp) o.push(e.hp > 0 ? '气血恢复' : `气血-${Math.round(-e.hp * 100)}%`); if (e.life) o.push(`寿元${e.life > 0 ? '+' : ''}${e.life}年`); if (e.karma) o.push(`因果${e.karma > 0 ? '+' : ''}${e.karma}`);
  if (e.found) o.push(`根基${e.found > 0 ? '+' : ''}${e.found}`); if (e.attr) o.push(`${AN[e.attr[0]]}${e.attr[1] > 0 ? '+' : ''}${e.attr[1]}`); if (e.item && e.item[1]) o.push(`${ITEM_MAP[e.item[0]].n}×${e.item[1]}`);
  if (e.dao) o.push(`道韵+${e.dao}`); if (e.stone) o.push(`源术+${e.stone}`); if (e.injury) o.push('负伤'); if (e.rel) o.push(`好感${e.rel > 0 ? '+' : ''}${e.rel}`); if (e.reveal) o.push(`发现隐秘之地【${LOC_MAP[e.reveal].n}】`);
  return o;
}
export function applyEff(g: Game, e: Eff, npcId?: number): string[] {
  const p = g.p, s = pStats(g), txt = effText(g, e);
  if (e.xp) gainXp(g, need(p) === Infinity ? 0 : need(p) * e.xp); if (e.elemXp === p.elem) { gainXp(g, need(p) * 0.1); txt.push('属性相合，收获加倍'); }
  if (e.ling) p.ling = Math.max(0, p.ling + e.ling * unitLing(p)); if (e.yuan) addItem(p, 'yuan', e.yuan * unitYuan(p));
  if (e.hp) p.hp = clamp(p.hp + s.hp * e.hp, 1, s.hp); if (e.life) p.lifeAdd += e.life; if (e.karma) p.karma += e.karma; if (e.found) p.found = clamp(p.found + e.found, 40, 200);
  if (e.attr) (p.a as any)[e.attr[0]] = Math.max(1, (p.a as any)[e.attr[0]] + e.attr[1]); if (e.item && e.item[1]) addItem(p, e.item[0], e.item[1]);
  if (e.dao) p.dao += e.dao * (physOf(p).sp === 'mortal' ? 1.5 : physOf(p).id === 'daoyun' ? 2 : 1); if (e.pathDao && e.pathDao === p.path) { p.dao += 5; txt.push('与自身大道共鸣，道韵额外+5'); }
  if (e.stone) p.stoneSkill += e.stone; if (e.injury) p.injury = Math.max(p.injury, e.injury);
  if (e.rel && npcId !== undefined) { p.rel[npcId] = clamp((p.rel[npcId] || 0) + e.rel, -100, 100); if (p.rel[npcId] <= -50) p.bond[npcId] = '仇人'; else if (p.rel[npcId] >= 40 && !p.bond[npcId]) p.bond[npcId] = e.karma && e.karma > 0 ? '恩人' : '朋友'; }
  if (e.reveal && !p.seen.includes(e.reveal)) p.seen.push(e.reveal);
  if (e.art !== undefined) txt.push(learnRandom(g, e.art));
  return txt;
}
export function chooseEvt(g: Game, i: number): { txt: string; eff: string[] } {
  const p = g.p, ev = EVT_MAP[g.evt!.id], ch = ev.ch[i];
  const out = wpick(ch.o, o => o.w * (o.good ? 1 + (p.a.fu + p.a.luck) / 120 : 1));
  const eff = applyEff(g, out.e, g.evt!.npc);
  if (out.e.fight !== undefined) {
    const npc = g.w.npcs.find(n => n.id === g.evt!.npc);
    const e: EnemySpec = npc && ev.d.includes('{npc}') ? { n: npc.n, kind: 'npc', elem: PHYS_MAP[npc.phys].elem, realm: npc.realm, npc: npc.id } : mkEnemy(g, Math.max(0, p.realm + out.e.fight), !!out.e.boss);
    g.fight = { e, ctx: 'event', win: out.e.win, lethal: (out.e.karma || 0) < -10 };
  }
  log(g, `【${ev.n}】${evtText(g, out.t)}${eff.length ? '（' + eff.join('，') + '）' : ''}`, 'evt');
  g.evt!.result = evtText(g, out.t);
  return { txt: g.evt!.result, eff };
}

// ---------- 战斗接口 ----------
export function mkEnemy(g: Game, realm: number, boss = false): EnemySpec {
  const loc = LOC_MAP[g.p.loc], elem = pick(ELEMS.slice(0, 9) as unknown as string[]);
  realm = clamp(realm, 0, REALMS.length - 2);
  if (loc.type === 'ruin' || loc.type === 'forbidden') { const k = pick(['ghost', 'golem']); return { n: (boss ? '太古' : BEAST_PRE[elem]) + (k === 'ghost' ? (loc.type === 'forbidden' ? '禁区古尸' : '阴兵') : '守陵傀儡'), kind: k, elem, realm, boss, mul: boss ? 1.35 : 1 }; }
  const [k, n] = pick(BEASTS.slice(0, 7)); return { n: BEAST_PRE[elem] + n + (boss ? '王' : ''), kind: k, elem, realm, boss, mul: boss ? 1.35 : 1 };
}
export function huntList(g: Game): EnemySpec[] {
  const d = LOC_MAP[g.p.loc].d, seed = g.w.t; void seed;
  if (!g.p.flags['hunt_' + g.p.loc + '_' + g.w.t]) { g.p.flags = Object.fromEntries(Object.entries(g.p.flags).filter(([k]) => !k.startsWith('hunt_'))); g.p.flags['hunt_' + g.p.loc + '_' + g.w.t] = 1; (g as any)._hunt = [mkEnemy(g, d - 1), mkEnemy(g, d + 1), mkEnemy(g, d + 3, true)]; }
  return (g as any)._hunt || ((g as any)._hunt = [mkEnemy(g, d - 1), mkEnemy(g, d + 1), mkEnemy(g, d + 3, true)]);
}
const artSkill = (id: string, lv: number): Skill => { const a = ART_MAP[id]; return { id, n: a.n, kind: a.type as any, elem: a.elem, pow: a.pow * (a.type === 'move' ? 1 : artMul(lv)), cost: 0, cd: a.cd, tag: id === 'j3' ? 'heal' : undefined }; };
export function playerFighter(g: Game): Fighter {
  const p = g.p, s = pStats(g), ph = physOf(p), skills: Skill[] = [];
  for (const id of p.act) if (ART_MAP[id] && p.arts[id]) { const sk = artSkill(id, p.arts[id]); sk.cost = Math.round(s.mp * ART_MAP[id].cost / 400); skills.push(sk); }
  const tr = p.eq.treasure && ITEM_MAP[p.eq.treasure];
  if (tr && tr.skill) { const lv = p.eqLv[tr.id] || 0; skills.push({ id: '_tr', n: tr.skill.n + (lv >= 6 ? '·灵' : ''), kind: tr.skill.kind as any, elem: tr.elem || '无', pow: tr.skill.pow * (1 + lv * 0.06) * (lv >= 6 ? 1.3 : 1) * (1 + (s.b.treasure || 0)), cost: Math.round(s.mp * 0.06), cd: tr.skill.cd }); }
  if (realmOf(p).gi >= 2) skills.push({ id: '_vis', n: '异象·' + ph.vision, kind: 'domain', elem: ph.elem, pow: 0.2 + ph.r * 0.04 + (realmOf(p).gi >= 8 ? 0.1 : 0), cost: Math.round(s.mp * 0.1), cd: 99 });
  if (p.path) { const pt = PATH_MAP[p.path]; skills.push({ id: '_dao', n: pt.skill, kind: p.path === 'samsara' || p.path === 'karma' ? 'soul' : 'atk', elem: pt.elem, pow: 3.2 + Math.min(3, p.dao / 150), cost: Math.round(s.mp * 0.15), cd: 5 }); }
  return { n: p.name, hp: Math.max(1, Math.round(p.hp)), hpMax: s.hp, mp: Math.round(p.mp), mpMax: s.mp, atk: s.atk, def: s.def, soul: s.soul, spd: s.spd, crit: s.crit, dodge: s.dodge, elem: ITEM_MAP[p.eq.weapon || '']?.elem || p.elem, gi: realmOf(p).gi, realm: p.realm, skills, cds: {}, buffs: [], sp: ph.sp, look: { human: true, seed: p.seed, phys: p.phys, sex: p.sex } };
}
function genSkills(realm: number, elem: string, base: number): Skill[] {
  const g = Math.min(6, Math.floor(REALMS[realm].gi / 2) + (realm > 2 ? 1 : 0)), out: Skill[] = [];
  const atk = ARTS.filter(a => (a.type === 'atk' || a.type === 'soul') && a.g <= g && a.g >= g - 1 && !a.id.startsWith('j')); const same = atk.filter(a => a.elem === elem);
  for (const a of [pick(same.length ? same : atk), ...(realm > 6 ? [pick(ARTS.filter(a => a.type === 'def' && a.g <= g))] : [])]) if (a) out.push({ ...artSkill(a.id, 1), cost: Math.round(base * 6 * a.cost / 400) });
  return out;
}
export function enemyFighter(g: Game, e: EnemySpec): Fighter {
  if (e.npc !== undefined) { const n = g.w.npcs.find(x => x.id === e.npc)!; return npcFighter(n); }
  const r = REALMS[e.realm], base = r.pow * 10 * (e.mul || 1) * (g.p.mode === 'hard' ? 1.15 : g.p.mode === 'casual' ? 0.85 : 1);
  return { n: e.n, hp: Math.round(base * 13), hpMax: Math.round(base * 13), mp: base * 6, mpMax: base * 6, atk: base * 1.25, def: base * 0.65, soul: base * 0.9, spd: 100 + r.gi * 2, crit: 0.08, dodge: 0.05, elem: e.elem, gi: r.gi, realm: e.realm, skills: genSkills(e.realm, e.elem, base), cds: {}, buffs: [], sp: '', look: { human: false, seed: e.realm * 7 + e.n.length, beast: e.kind, boss: e.boss } };
}
export function npcFighter(n: NPC): Fighter {
  const r = REALMS[n.realm], ph = PHYS_MAP[n.phys], base = r.pow * 10 * npcMul(n);
  const sk = genSkills(n.realm, ph.elem, base); if (r.gi >= 2) sk.push({ id: '_vis', n: '异象·' + ph.vision, kind: 'domain', elem: ph.elem, pow: 0.2 + ph.r * 0.04, cost: base * 0.6, cd: 99 });
  return { n: n.n, hp: Math.round(base * 13), hpMax: Math.round(base * 13), mp: base * 7, mpMax: base * 7, atk: base * 1.15, def: base * 0.65, soul: base * 1.1, spd: 100 * ph.spd + r.gi * 3, crit: 0.1, dodge: 0.06 + (ph.sp === 'void' ? 0.15 : 0), elem: ph.elem, gi: r.gi, realm: n.realm, skills: sk, cds: {}, buffs: [], sp: ph.sp, look: { human: true, seed: n.seed, phys: n.phys, sex: n.sex } };
}
export function finishBattle(g: Game, B: Battle, req: FightReq): string[] {
  const p = g.p, e = req.e, out: string[] = [], s = pStats(g);
  p.hp = clamp(B.a.hp, 1, s.hp); p.mp = clamp(B.a.mp, 0, s.mp);
  const friendly = ['spar', 'bi'].includes(req.ctx);
  if (B.fled) { out.push('你脱离了战斗。'); log(g, `从与${e.n}的战斗中遁走。`); return out; }
  const npc = e.npc !== undefined ? g.w.npcs.find(n => n.id === e.npc) : undefined;
  if (B.win) {
    p.wins++; const diff = Math.max(0, e.realm - p.realm);
    const xp = need(p) === Infinity ? 0 : need(p) * (0.03 + diff * 0.02) * (e.boss ? 2 : 1); gainXp(g, xp); out.push(`实战悟道，修为+${fmt(xp)}`);
    if (diff > 0 || e.boss) { p.dao += 1 + diff; out.push(`越阶而战，道韵+${1 + diff}`); }
    if (!friendly) {
      const l = Math.round(10 * Math.pow(1.25, e.realm) * ri(2, 5) * (e.boss ? 3 : 1)); p.ling += l; out.push(`灵石+${fmt(l)}`);
      if (!npc) { if (chance(0.55)) { const n = ri(1, 2) + (e.boss ? 2 : 0); addItem(p, 'm_core', n); out.push(`妖丹×${n}`); } if (chance(0.3)) { addItem(p, 'm_herb', 2); out.push('灵药×2'); } if (chance(e.boss ? 0.5 : 0.08)) { const id = e.realm > 14 ? 'm_ore2' : 'm_scroll'; addItem(p, id, 1); out.push(`${ITEM_MAP[id].n}×1`); } if (e.realm > 9 && chance(0.15)) { addItem(p, 'yuan', yuanPer(p) * 3); out.push('源石若干'); } }
      if (!p.codex.includes('mob_' + e.kind)) p.codex.push('mob_' + e.kind);
    }
    if (npc) {
      if (req.lethal) { p.kills++; p.karma -= 10; npc.alive = false; npc.died = yearOf(g.w); npc.cause = `被【${p.name}】斩杀`; npc.hist.push(`${yearOf(g.w)}年 被${p.name}斩杀`); if (REALMS[npc.realm].gi >= 4) chron(g.w, `【${p.name}】斩杀了【${npc.n}】。`, 'duel'); for (const f of g.w.npcs) if (f.alive && ((f.rel[npc.id] || 0) > 50 || f.master === npc.id || npc.master === f.id || f.spouse === npc.id)) { p.rel[f.id] = -80; p.bond[f.id] = '仇人'; } out.push(`你斩杀了${npc.n}，因果-10。其亲友将视你为仇敌。`); }
      else { npc.rel[-2] = (npc.rel[-2] || 0); p.rel[npc.id] = clamp((p.rel[npc.id] || 0) + (friendly ? 8 : -15), -100, 100); out.push(friendly ? `${npc.n}对你心悦诚服，好感+8` : `${npc.n}败退而去。`); if (REALMS[npc.realm].gi >= 4 && !friendly) chron(g.w, `【${p.name}】击败了【${npc.n}】。`, 'duel'); }
    }
    if (req.ctx === 'ordeal') { p.found = Math.min(200, p.found + 2); out.push('生死之间有大恐怖，亦有大机缘。根基+2'); }
    if (req.ctx === 'bi' && p.flags.challenge) { p.flags.challenge = 0; const sc = g.w.sects[p.sect]; p.rank = 4; sc.leader = -2; sc.player = true; chron(g.w, `【${p.name}】击败宗主，执掌${sc.n}。`, 'sect'); out.push(`你击败了宗主，自此执掌${sc.n}！`); }
    else if (req.ctx === 'bi' && !req.chain?.length) { const c = 100 * (realmOf(p).gi + 1); p.contrib += c; out.push(`宗门大比夺魁！贡献+${c}`); }
    if (req.ctx === 'task') { const t = p.tasks.find(t => t.kind === 'hunt' && !t.done); if (t) { t.done = true; p.contrib += t.reward; out.push(`宗门任务完成，贡献+${t.reward}`); } }
    if (req.win) out.push(...applyEff(g, req.win, e.npc));
    log(g, `击败${e.n}。${out.join('，')}`, 'good');
  } else {
    if (friendly) { out.push('点到为止，你输了这一场。'); p.hp = s.hp * 0.3; p.flags.challenge = 0; }
    else {
      p.hp = s.hp * 0.1; p.injury = Math.max(p.injury, 6); out.push('你重伤败逃，需休养半年。');
      if (p.mode === 'hard' && req.lethal !== false && chance(0.25)) { g.dead = `败于${e.n}之手，身死道消`; chron(g.w, `【${p.name}】${g.dead}。`, 'death'); }
      else if (p.mode !== 'casual') { const l = Math.round(p.ling * 0.1); p.ling -= l; out.push(`遗失灵石${fmt(l)}`); }
    }
    log(g, `败于${e.n}。`, 'bad');
  }
  checkAch(g); return out;
}

// ---------- 坊市 ----------
const SHOP: Record<string, string[][]> = {
  market: [['yuan', 'p_qi', 'p_heal', 'p_mp', 'p_body', 'p_soul', 'p_break', 'm_herb', 'm_ore', 'm_core', 'm_scroll', 'w1', 'w2', 'a1', 'a2', 't1'],
  ['yuan', 'shenyuan', 'p_qi', 'p_heal', 'p_mp', 'p_body', 'p_soul', 'p_break', 'p_found', 'p_heart', 'p_trib', 'm_herb', 'm_ore', 'm_core', 'm_scroll', 'm_rune', 'a_array', 'f_boat', 'w3', 'w4', 'a3', 't2', 't3', 't4'],
  ['yuan', 'shenyuan', 'p_heal', 'p_mp', 'p_break', 'p_found', 'p_heart', 'p_trib', 'p_life', 'm_herb', 'm_herb2', 'm_ore', 'm_ore2', 'm_rune', 'a_array', 'w5', 'a4', 't4', 'z_ding', 'z_zhong', 'z_jian'],
  ['shenyuan', 'xianyuan', 'p_trib', 'p_life', 'p_found', 'm_herb2', 'm_ore2', 'm_rune', 'w5', 'a4', 'z_ta', 'z_lu', 'z_jing', 'z_yin', 'z_hulu']],
  black: [[], ['p_life', 'p_trib', 'm_rune', 'a_array', 'm_scroll', 'm_herb2', 'm_ore2', 'shenyuan', 'z_ta', 'z_lu', 'z_jing', 'z_yin', 'z_hulu', 'z_ding', 'z_zhong', 'z_jian']],
};
export function shopGoods(g: Game): string[] { const l = LOC_MAP[g.p.loc]; if (!l.shop || l.shop === 'stone') return []; return SHOP[l.shop][l.tier] || []; }
export function priceOf(g: Game, id: string) { const l = LOC_MAP[g.p.loc]; return Math.max(1, Math.round(ITEM_MAP[id].price * (g.w.market[id] || 1) * (l.shop === 'black' ? 1.5 : 1) * (g.p.karma < -50 && l.shop !== 'black' ? 1.2 : 1))); }
export function stockOf(g: Game, id: string) { const k = g.p.loc + ':' + id; if (g.w.stock[k] === undefined) { const gr = ITEM_MAP[id].g; g.w.stock[k] = gr <= 1 ? 99 : gr === 2 ? 20 : gr === 3 ? 4 : 1; } return g.w.stock[k]; }
export function buy(g: Game, id: string, n = 1): string {
  const p = g.p, c = priceOf(g, id) * n; if (stockOf(g, id) < n) return '库存不足，来年再来'; if (p.ling < c) return '灵石不足';
  p.ling -= c; addItem(p, id, n); g.w.stock[p.loc + ':' + id] -= n; g.w.market[id] = Math.min(3, (g.w.market[id] || 1) * Math.pow(1.015, n)); return `购得${ITEM_MAP[id].n}×${n}`;
}
export function sellPrice(g: Game, id: string) { return Math.max(1, Math.round(ITEM_MAP[id].price * (g.w.market[id] || 1) * 0.5)); }
export function sell(g: Game, id: string, n = 1): string {
  const p = g.p; if ((p.inv[id] || 0) < n) return '数量不足'; if (Object.values(p.eq).includes(id) && p.inv[id] <= n) return '请先卸下装备';
  p.ling += sellPrice(g, id) * n; addItem(p, id, -n); g.w.market[id] = Math.max(0.4, (g.w.market[id] || 1) * Math.pow(0.985, n)); return `售出${ITEM_MAP[id].n}×${n}`;
}

// ---------- 源术 / 赌石 ----------
export const STONE_G = ['凡石', '灵纹石', '玄胎石', '天成奇石'];
export function refreshStones(g: Game) {
  if (g.stoneT === Math.floor(g.w.t / 3) && g.stones.length) return; g.stoneT = Math.floor(g.w.t / 3); g.stones = [];
  const tier = LOC_MAP[g.p.loc].tier;
  for (let i = 0; i < 6; i++) {
    const gr = clamp(ri(0, 1) + (chance(0.35) ? 1 : 0) + (chance(0.15) ? 1 : 0) + (tier > 0 && chance(0.4) ? 1 : 0), 0, 3);
    const kind = wpick(['empty', 'yuan', 'shenyuan', 'weapon', 'scroll', 'herb', 'beast', 'rune'], k => ({ empty: 34 - gr * 6, yuan: 30, shenyuan: gr * 5 + tier * 3, weapon: 3 + gr * 2, scroll: 6 + gr * 2, herb: 4 + gr * 3, beast: 2 + gr * 2, rune: 3 + gr * 3 } as any)[k]);
    const price = Math.round([60, 500, 5000, 50000][gr] * (1 + tier * 1.5) * (0.8 + rnd() * 0.4));
    g.stones.push({ id: i, g: gr, price, kind, seed: ri(1, 1e6), n: kind === 'yuan' ? Math.round(price / 20 * (0.6 + rnd() * 2.4)) : kind === 'shenyuan' ? 1 + gr + ri(0, tier * 2) : 1 });
  }
}
export function stoneAcc(g: Game) { const p = g.p; return clamp(0.35 + p.stoneSkill / 150 + p.a.soul / 400 + (realmOf(p).gi >= 5 ? 0.1 : 0) + (p.phys === 'dayan' ? 0.15 : 0), 0, 0.95); }
export function inspectStone(g: Game, i: number): string {
  const st = g.stones[i], c = Math.round(st.price * 0.05); if (st.hint) return st.hint; if (g.p.ling < c) return '灵石不足以支付观石费';
  g.p.ling -= c; const truth = st.kind === 'empty' ? 0 : st.kind === 'yuan' ? (st.n! * 20 > st.price ? 1 : 0) : 2;
  const seen = chance(stoneAcc(g)) ? truth : ri(0, 2); g.p.stoneSkill += 0.5;
  st.hint = ['石皮枯败，内里死寂，恐是废石。', '隐有精气流转，或有源石。', '宝光内蕴，石中似有不凡之物！'][seen]; return st.hint;
}
export function cutStone(g: Game, i: number): { txt: string; kind: string; good: boolean } {
  const p = g.p, st = g.stones[i]; if (st.cut) return { txt: '已切开', kind: 'empty', good: false }; if (p.ling < st.price) return { txt: '灵石不足', kind: '', good: false };
  p.ling -= st.price; st.cut = true; p.stoneSkill += 1 + st.g; let txt = '', good = true;
  switch (st.kind) {
    case 'empty': txt = '石屑纷飞，空空如也。'; good = false; break;
    case 'yuan': addItem(p, 'yuan', st.n!); txt = `切出源石×${st.n}！`; good = st.n! * 20 > st.price; break;
    case 'shenyuan': addItem(p, 'shenyuan', st.n!); txt = `神光冲霄——神源×${st.n}！`; break;
    case 'weapon': { const id = pick(['w3', 'w4', 'z_jian', 'z_yin', 'z_jing', 'a3'].slice(0, 3 + st.g)); addItem(p, id, 1); txt = `石中封着一件上古兵器：${ITEM_MAP[id].n}！`; break; }
    case 'scroll': addItem(p, 'm_scroll', 2 + st.g); txt = `切出古经残卷×${2 + st.g}。`; break;
    case 'herb': addItem(p, st.g >= 2 ? 'm_herb2' : 'm_herb', st.g >= 2 ? 1 : 6); txt = st.g >= 2 ? '石中封着一株药王！' : '石中封着几株灵药。'; break;
    case 'rune': addItem(p, 'm_rune', 1 + Math.floor(st.g / 2)); p.dao += 2; txt = '石心刻着天然道纹，你将其拓下。道韵+2'; break;
    case 'beast': txt = '石中封印的太古生灵苏醒了！'; g.fight = { e: { ...mkEnemy(g, p.realm + 1, true), n: '石中太古生灵', kind: 'dragon' }, ctx: 'event', win: { item: ['shenyuan', 1 + st.g], dao: 3 } }; break;
  }
  log(g, `切石：${txt}`, good ? 'good' : undefined); return { txt, kind: st.kind, good };
}

// ---------- 宗门 ----------
export function joinSect(g: Game, id: number): string {
  const p = g.p, s = g.w.sects[id]; if (p.sect >= 0) return '你已有宗门'; if (LOC_MAP[s.loc].tier > 0 && realmOf(p).gi < 2) return '修为不足，对方看不上你';
  if (s.kind === '妖族' && !['yaoshen'].includes(p.phys)) return '妖族不收人族'; if (p.karma < -60 && s.kind !== '隐世') return '你恶名昭彰，被拒之门外';
  p.sect = id; p.rank = 0; p.contrib = 0; p.tasks = []; p.taskYear = -1; log(g, `你拜入【${s.n}】，成为外门弟子。`, 'good'); chron(g.w, `【${p.name}】拜入${s.n}。`, 'sect'); return `加入${s.n}`;
}
export function leaveSect(g: Game) { const p = g.p, s = g.w.sects[p.sect]; if (!s) return; p.karma -= 15; for (const n of g.w.npcs) if (n.alive && n.sect === s.id) p.rel[n.id] = (p.rel[n.id] || 0) - 30; log(g, `你叛出了${s.n}，因果-15，同门视你为叛徒。`, 'bad'); if (s.player) { s.player = false; } p.sect = -1; p.rank = 0; }
export function sectTasks(g: Game): Task[] {
  const p = g.p, y = yearOf(g.w); if (p.taskYear !== y) {
    p.taskYear = y; const u = Math.round(20 * (1 + realmOf(p).gi));
    p.tasks = [{ id: 0, kind: 'hunt', d: '剿灭宗门附近作乱的妖兽', reward: u * 3 }, { id: 1, kind: 'herb', d: '为丹堂采集灵药（耗时2月）', reward: u * 2 }, { id: 2, kind: 'donate', d: `上缴灵石 ${fmt(unitLing(p) * 8)}`, reward: u * 2 }];
  } return p.tasks;
}
export function doTask(g: Game, i: number): string {
  const p = g.p, t = sectTasks(g)[i]; if (t.done) return '已完成';
  if (t.kind === 'hunt') { g.fight = { e: mkEnemy(g, Math.max(0, p.realm + ri(-1, 1))), ctx: 'task' }; return '出发剿妖'; }
  if (t.kind === 'herb') { advance(g, 2); if (chance(0.6 + p.a.fu / 100)) { t.done = true; p.contrib += t.reward; addItem(p, 'm_herb', 2); return `采药归来，贡献+${t.reward}，自留灵药×2`; } return '空手而归，明年再试'; }
  const c = unitLing(p) * 8; if (p.ling < c) return '灵石不足'; p.ling -= c; g.w.sects[p.sect].wealth += c; t.done = true; p.contrib += t.reward; return `上缴完成，贡献+${t.reward}`;
}
export function library(g: Game) { const s = g.w.sects[g.p.sect]; const maxG = Math.min(6, s.fac.lib >= 6 ? 4 + Math.floor((s.fac.lib - 6) / 2) : Math.floor(s.fac.lib / 1.5)) ; return ARTS.filter(a => a.g <= Math.min(maxG, g.p.rank + 1 + (g.p.rank >= 3 ? 1 : 0)) && !a.id.startsWith('j') && (a.elem === s.elem || a.elem === '无' || a.g <= 1 || (a.id.charCodeAt(1) + s.id) % 3 === 0)).map(a => ({ a, cost: Math.round(60 * Math.pow(3.2, a.g)) })); }
export function buyArt(g: Game, id: string, cost: number): string { const p = g.p; if (p.arts[id]) return '已习得'; if (p.contrib < cost) return '贡献不足'; p.contrib -= cost; return learnArt(g, id); }
export function promote(g: Game): string {
  const p = g.p, s = g.w.sects[p.sect]; if (p.rank >= 4) return '你已是一宗之主';
  const [c, gi] = RANK_REQ[p.rank + 1]; if (p.contrib < c || realmOf(p).gi < gi) return `需贡献${c}、境界达${REALMS.find(r => r.gi === gi)!.group}`;
  if (p.rank + 1 === 4) { const ld = g.w.npcs.find(n => n.id === s.leader && n.alive); if (ld) { g.fight = { e: { n: ld.n, kind: 'npc', elem: PHYS_MAP[ld.phys].elem, realm: ld.realm, npc: ld.id }, ctx: 'bi', win: { karma: 0 } }; p.flags.challenge = 1; return `你向宗主${ld.n}发起挑战！`; } }
  p.rank++; log(g, `晋升为${s.n}${RANKS[p.rank]}。`, 'good'); if (p.rank === 4) { s.leader = -2; s.player = true; chron(g.w, `【${p.name}】执掌${s.n}。`, 'sect'); } return `晋升${RANKS[p.rank]}`;
}
export function tournament(g: Game): string {
  const p = g.p, y = yearOf(g.w); if (p.biYear === y) return '今年的大比已经结束';
  const peers = g.w.npcs.filter(n => n.alive && n.sect === p.sect && Math.abs(n.realm - p.realm) <= 4).sort((a, b) => a.realm - b.realm).slice(0, 3);
  if (!peers.length) return '同门中无人与你境界相当'; p.biYear = y;
  const es = peers.map(n => ({ n: n.n, kind: 'npc', elem: PHYS_MAP[n.phys].elem, realm: n.realm, npc: n.id }));
  g.fight = { e: es[0], ctx: 'bi', chain: es.slice(1), win: { ling: 10 } }; p.flags.bi = 1; return '宗门大比开始！';
}
export function foundSect(g: Game, name: string): string {
  const p = g.p; if (p.sect >= 0) return '你已有宗门'; if (realmOf(p).gi < 4) return '至少需化龙境方可开宗立派'; const c = 50000; if (p.ling < c) return `需灵石${fmt(c)}`;
  p.ling -= c; const s = { id: g.w.sects.length, n: name || p.name + '宗', kind: '宗门', loc: p.loc, elem: p.elem, wealth: c / 2, power: 0, rel: {}, leader: -2, founded: yearOf(g.w), alive: true, fac: { cave: 1, lib: 1, mine: 1 }, mem: 1, player: true };
  g.w.sects.push(s); p.sect = s.id; p.rank = 4; chron(g.w, `【${p.name}】开宗立派，创立【${s.n}】。`, 'sect'); log(g, `你创立了【${s.n}】！`, 'good'); return '开宗立派';
}
export function sectUpgrade(g: Game, k: 'cave' | 'lib' | 'mine'): string { const s = g.w.sects[g.p.sect], c = 3000 * (s.fac[k] + 1) ** 2; if (s.fac[k] >= 10) return '已达上限'; if (s.wealth < c) return `宗门府库不足（需${fmt(c)}）`; s.wealth -= c; s.fac[k]++; return '设施升级完成'; }
export function sectDonate(g: Game, n: number): string { const p = g.p; if (p.ling < n) return '灵石不足'; p.ling -= n; g.w.sects[p.sect].wealth += n; p.contrib += Math.round(n / unitLing(p) * 3); return '已捐入府库'; }
export function recruit(g: Game, id: number): string { const p = g.p, n = g.w.npcs.find(x => x.id === id)!; if ((p.rel[id] || 0) < 30) return '交情不够'; if (n.sect === p.sect) return '已是同门'; const old = g.w.sects[n.sect]; if (old && old.leader === n.id) return '对方是一方之主，不会改换门庭'; n.sect = p.sect; n.loc = g.w.sects[p.sect].loc; n.hist.push(`${yearOf(g.w)}年 受${p.name}之邀加入${g.w.sects[p.sect].n}`); return `${n.n}加入了你的宗门`; }
export function declareWar(g: Game, id: number): string {
  const p = g.p, a = g.w.sects[p.sect], b = g.w.sects[id]; if (yearOf(g.w) === p.flags.warYear) return '宗门一年只能发动一次战争';
  p.flags.warYear = yearOf(g.w); const mine = a.power + pStats(g).power; const win = mine * (0.7 + rnd() * 0.6) > b.power * (0.7 + rnd() * 0.6);
  const W = win ? a : b, L = win ? b : a, loot = L.wealth * 0.4; L.wealth -= loot; W.wealth += loot; a.rel[id] = -100; b.rel[a.id] = -100; p.karma -= 5;
  chron(g.w, `【${a.n}】向【${b.n}】宣战！${W.n}大胜。`, 'war'); if (win) { p.contrib += 500; g.w.npcs.filter(n => n.alive && n.sect === id).slice(0, 2).forEach(n => { n.sect = a.id; }); }
  return win ? `大胜！掠得府库${fmt(loot)}，并收编对方部分门人。` : `战败……宗门府库损失${fmt(loot)}。`;
}

// ---------- 人物关系 ----------
export const npcById = (g: Game, id: number) => g.w.npcs.find(n => n.id === id);
export function npcsHere(g: Game) { const p = g.p; return g.w.npcs.filter(n => n.alive && (n.loc === p.loc || (p.sect >= 0 && n.sect === p.sect) || p.bond[n.id])).sort((a, b) => (p.bond[b.id] ? 1 : 0) - (p.bond[a.id] ? 1 : 0) || b.realm - a.realm).slice(0, 40); }
export function relLabel(g: Game, n: NPC) { const p = g.p, v = p.rel[n.id] || 0; return p.bond[n.id] || (p.sect >= 0 && n.sect === p.sect ? '同门' : v >= 40 ? '朋友' : v <= -50 ? '仇人' : v <= -20 ? '不睦' : '路人'); }
const addRel = (g: Game, n: NPC, v: number) => { const p = g.p; p.rel[n.id] = clamp((p.rel[n.id] || 0) + v, -100, 100); if (p.rel[n.id] >= 40 && !p.bond[n.id]) p.bond[n.id] = '朋友'; if (p.rel[n.id] <= -50) p.bond[n.id] = '仇人'; else if (p.bond[n.id] === '仇人' && p.rel[n.id] > -20) delete p.bond[n.id]; };
export function interact(g: Game, id: number, act: string): string {
  const p = g.p, n = npcById(g, id)!; if (!n || !n.alive) return '斯人已逝';
  const key = 'i' + id; if (act !== 'spar' && act !== 'kill' && p.flags[key] === g.w.t && act !== 'bond') return '刚刚才见过，过段时间再来吧';
  p.flags[key] = g.w.t;
  switch (act) {
    case 'talk': { advance(g, 1); const v = need(p) === Infinity ? 0 : need(p) * 0.04 * (1 + Math.max(0, n.realm - p.realm) * 0.2); gainXp(g, v); n.xp += 0.05; addRel(g, n, ri(4, 9) + (n.temper === '仁厚' ? 3 : 0)); return `与${n.n}论道一月，修为+${fmt(v)}，交情渐深`; }
    case 'gift': { const c = Math.round(10 * Math.pow(1.25, n.realm) * 5); if (p.ling < c) return `需要灵石${fmt(c)}`; p.ling -= c; n.wealth += c; addRel(g, n, n.temper === '贪婪' ? 18 : n.temper === '孤傲' ? 5 : 11); return `赠礼${fmt(c)}灵石，${n.n}${n.temper === '孤傲' ? '淡淡收下' : '十分高兴'}`; }
    case 'spar': g.fight = { e: { n: n.n, kind: 'npc', elem: PHYS_MAP[n.phys].elem, realm: n.realm, npc: n.id }, ctx: 'spar' }; return '切磋开始';
    case 'kill': g.fight = { e: { n: n.n, kind: 'npc', elem: PHYS_MAP[n.phys].elem, realm: n.realm, npc: n.id }, ctx: 'kill', lethal: true }; p.karma -= 5; return '你动了杀心';
    case 'bond': {
      const v = p.rel[id] || 0;
      if (n.realm - p.realm >= 6 && v >= 40 && !Object.values(p.bond).includes('师父')) { p.bond[id] = '师父'; n.hist.push(`${yearOf(g.w)}年 收${p.name}为徒`); log(g, `你拜【${n.n}】为师。修炼速度+10%。`, 'good'); return `拜${n.n}为师`; }
      if (p.realm - n.realm >= 6 && v >= 40) { p.bond[id] = '徒弟'; n.master = -2; n.talent = Math.min(99, n.talent + 5); p.karma += 5; n.hist.push(`${yearOf(g.w)}年 拜${p.name}为师`); return `收${n.n}为徒，因果+5`; }
      if (v >= 85 && n.sex !== p.sex && n.spouse === undefined && !Object.values(p.bond).includes('道侣')) { p.bond[id] = '道侣'; n.spouse = -2; n.hist.push(`${yearOf(g.w)}年 与${p.name}结为道侣`); chron(g.w, `【${p.name}】与【${n.n}】结为道侣。`, 'talent'); return `与${n.n}结为道侣。修炼速度+10%`; }
      if (v >= 60) { p.bond[id] = '盟友'; return `与${n.n}歃血为盟`; }
      return '交情尚浅（拜师/收徒需好感40且相差6个小境界，道侣需好感85，结盟需60）';
    }
  }
  return '';
}

// ---------- 成就 ----------
export const ACHS: { id: string; n: string; d: string; t: (g: Game) => boolean }[] = [
  { id: 'a1', n: '踏入仙途', d: '开辟苦海', t: g => g.p.realm >= 1 }, { id: 'a2', n: '道宫初成', d: '晋升道宫', t: g => realmOf(g.p).gi >= 2 }, { id: 'a3', n: '脊柱化龙', d: '晋升化龙', t: g => realmOf(g.p).gi >= 4 },
  { id: 'a4', n: '斩道', d: '成为斩道王者', t: g => realmOf(g.p).gi >= 6 }, { id: 'a5', n: '超凡入圣', d: '成为圣人', t: g => realmOf(g.p).gi >= 7 }, { id: 'a6', n: '一世称帝', d: '证道成帝', t: g => g.p.realm >= R_EMPEROR },
  { id: 'a7', n: '红尘为仙', d: '红尘成仙', t: g => g.p.realm >= REALMS.length - 1 }, { id: 'a8', n: '百战', d: '战斗胜利100场', t: g => g.p.wins >= 100 }, { id: 'a9', n: '源术小成', d: '源术熟练达50', t: g => g.p.stoneSkill >= 50 },
  { id: 'a10', n: '一宗之主', d: '执掌一个宗门', t: g => g.p.rank >= 4 }, { id: 'a11', n: '功参造化', d: '习得20部功法', t: g => Object.keys(g.p.arts).length >= 20 }, { id: 'a12', n: '凡体逆天', d: '以凡体晋升圣人', t: g => g.p.phys === 'fan' && realmOf(g.p).gi >= 7 },
  { id: 'a13', n: '再世为人', d: '经历一次轮回', t: g => g.p.lives >= 2 }, { id: 'a14', n: '见多识广', d: '经历40种奇遇', t: g => g.p.evtSeen.length >= 40 }, { id: 'a15', n: '富甲一方', d: '拥有100万灵石', t: g => g.p.ling >= 1e6 },
  { id: 'a16', n: '天帝', d: '成帝后根基达180，镇压一世', t: g => g.p.realm >= R_EMPEROR && g.p.found >= 180 },
];
export function checkAch(g: Game) { for (const a of ACHS) if (!g.p.ach.includes(a.id) && a.t(g)) { g.p.ach.push(a.id); log(g, `达成成就【${a.n}】`, 'good'); g.msgs.push({ t: g.w.t, s: `达成成就【${a.n}】：${a.d}`, k: 'good' }); if (a.id === 'a16') g.p.title = '天帝'; } }

// ---------- 轮回 ----------
export function legacyOf(g: Game): Partial<Player> {
  const p = g.p, keep = (physOf(p).sp === 'rebirth' ? 1 : 0.5) + (p.path === 'samsara' ? 0.25 : 0), hard = p.mode === 'hard';
  const arts: Record<string, number> = {}; if (!hard) for (const k in p.arts) arts[k] = Math.max(1, Math.floor(p.arts[k] * keep));
  return { lives: p.lives, ach: p.ach, codex: p.codex, dao: hard ? 0 : Math.round(p.dao * keep), karma: Math.round(p.karma * 0.5), arts, flags: { legacyAttr: hard ? 0 : (p.flags.legacyAttr || 0) + Math.min(6, 1 + Math.floor(realmOf(p).gi / 2)) } };
}

// ---------- 存档 ----------
const KEY = (s: number) => 'wgxt_s' + s, BAK = (s: number) => 'wgxt_b' + s;
export function migrate(g: any): Game { if (!g || !g.p || !g.w) throw new Error('bad save'); g.msgs = g.msgs || []; g.set = { ...DEF_SET, ...(g.set || {}) }; g.p.codex = g.p.codex || []; g.p.evtSeen = g.p.evtSeen || []; g.v = SAVE_V; return g; }
export function save(g: Game) { try { g.last = Date.now(); const prev = localStorage.getItem(KEY(g.slot)); const { evt, fight, report, ...rest } = g as any; void evt; void fight; void report; const s = JSON.stringify(rest); if (prev && Math.random() < 0.2) localStorage.setItem(BAK(g.slot), prev); localStorage.setItem(KEY(g.slot), s); return true; } catch { return false; } }
export function load(slot: number): { g?: Game; recovered?: boolean } {
  for (const [k, rec] of [[KEY(slot), false], [BAK(slot), true]] as [string, boolean][]) { try { const s = localStorage.getItem(k); if (!s) continue; return { g: migrate(JSON.parse(s)), recovered: rec }; } catch { /* 尝试备份 */ } }
  return {};
}
export function slotInfo(slot: number) { try { const s = localStorage.getItem(KEY(slot)); if (!s) return null; const g = JSON.parse(s); return { name: g.p.name, realm: REALMS[g.p.realm].name, year: Math.floor(g.w.t / 12) + 1, mode: g.p.mode, last: g.last, phys: g.p.phys, seed: g.p.seed, sex: g.p.sex }; } catch { return { name: '损坏的存档', realm: '?', year: 0, mode: 'normal', last: 0, phys: 'fan', seed: 1, sex: 0, bad: true }; } }
export function delSlot(slot: number) { localStorage.removeItem(KEY(slot)); localStorage.removeItem(BAK(slot)); }
const sumStr = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
export function exportSave(g: Game) { const { evt, fight, report, ...rest } = g as any; void evt; void fight; void report; const s = btoa(unescape(encodeURIComponent(JSON.stringify(rest)))); return `WGXT1:${sumStr(s)}:${s}`; }
export function importSave(txt: string, slot: number): Game { const m = txt.trim().match(/^WGXT1:([a-z0-9]+):(.+)$/s); if (!m) throw new Error('存档格式不正确'); if (sumStr(m[2]) !== m[1]) throw new Error('存档校验失败，内容可能已损坏'); const g = migrate(JSON.parse(decodeURIComponent(escape(atob(m[2]))))); g.slot = slot; save(g); return g; }
/** 离线结算：1现实小时=1游戏月，上限12小时，收益为正常的50%。系统时间异常（倒退）时不结算。 */
export function offline(g: Game): Report | undefined {
  const dt = Date.now() - g.last; if (dt < 0 || g.p.mode === 'observer' || g.dead) return; const hours = Math.min(12, dt / 3.6e6); const months = Math.floor(hours); if (hours < 0.1) return;
  const y0 = g.w.chron.length, m0 = g.msgs.length, v = rate(g) * hours * 0.5; gainXp(g, v);
  if (months > 0 && lifeMax(g.p) - g.p.age > 2) advance(g, months);
  return { title: `离线修炼 ${hours.toFixed(1)} 小时`, months, xp: v, breaks: [], news: g.w.chron.slice(y0).slice(-10), bonds: g.msgs.slice(m0).map(m => m.s), lifeLeft: lifeMax(g.p) - g.p.age, notes: [dt / 3.6e6 > 12 ? '离线收益已达12小时上限。' : '', g.p.xp >= need(g.p) ? '修为已至瓶颈，可以尝试突破。' : ''].filter(Boolean) };
}
export { fmt, yearOf, npcPower, TEMPERS, PATHS, mkNPC };
