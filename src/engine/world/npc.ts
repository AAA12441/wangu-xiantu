// 自主 NPC：生成、寿元、修炼突破、奇遇、恩怨情仇、飞升与陨落。
// 每个 NPC 以「累计经过的天数」做一次统计式结算，绝不逐日迭代。
import type { GameState, Goal, NPC, PathId, Personality, Elem, Relation } from '../../core/types';
import { CFG } from '../../data/config';
import { REALMS, WORLDS, MAX_REALM, RANK_NAMES, lvOf, powerAt, wealthAt, realmGrade, realmName } from '../../data/realms';
import { REGION, REGIONS, WORLD_HUB } from '../../data/regions';
import { SECT } from '../../data/sects';
import { PHYSIQUE, PHYSIQUES, ROOTS } from '../../data/traits';
import { genName, genTreasureName } from '../../data/names';
import { rand, ri, rf, chance, pick, wpick, gauss, clamp } from '../../core/rng';
import { DAYS_YEAR, yearOf } from '../../core/time';
import {
  type SimNPC, simOf, stat, curDay, aliveNpcs, localNpcs, moveNpc, onSpawn, onDeath, worldPop, note, npcBio,
} from './history';
import { npcTrade } from './economy';
import { eraCultMul, eventAt, favoredElem, regionDanger, startEvent } from './events';
import { foundSect, joinSect, leaderGone, leaveSect, rankFor, canFoundSect } from './sects';

const PERSONALITIES: Personality[] = ['righteous', 'ruthless', 'cautious', 'greedy', 'proud', 'kind', 'scheming', 'wild', 'loyal', 'aloof'];
const GOALS: Goal[] = ['power', 'wealth', 'sect', 'dao', 'love', 'freedom', 'protect', 'craft'];
const COMMON_PATHS: PathId[] = ['sword', 'spell', 'spell', 'body', 'sword', 'soul', 'alchemy', 'forge', 'formation', 'talisman', 'beast', 'buddha', 'poison', 'demon'];
const CRAFT_PATHS: PathId[] = ['alchemy', 'forge', 'formation', 'talisman'];
const COMPOUND = ['欧阳', '司马', '上官', '诸葛', '慕容', '东方', '独孤', '南宫', '皇甫', '轩辕', '令狐', '公孙', '端木', '夏侯', '澹台', '百里', '宇文', '长孙', '尉迟', '司徒', '西门', '北冥'];
/** 到达各大境界所需的累计年数（修炼倍率 1） */
const CUM_YEARS: number[] = (() => {
  const a = [0];
  for (let r = 0; r < MAX_REALM; r++) a.push(a[r] + (REALMS[r].needDays * REALMS[r].stages) / DAYS_YEAR);
  return a;
})();
const minAge = (realm: number) => 10 + CUM_YEARS[clamp(realm, 0, MAX_REALM)] * 0.4;

export const worldOfNpc = (n: NPC) => REGION[n.loc]?.world ?? 0;
export const getNpc = (g: GameState, id: number | undefined): NPC | undefined => (id === undefined ? undefined : g.world.npcs[id]);
const liveNpc = (g: GameState, id: number | undefined) => { const n = getNpc(g, id); return n && n.alive ? n : undefined; };
const surnameOf = (name: string) => (COMPOUND.includes(name.slice(0, 2)) ? name.slice(0, 2) : name.slice(0, 1));

// ───────────────────────── 查询 ─────────────────────────
/** 战力：与玩家战力同一量纲（境界基数 × 装备 × 天赋 × 体质/至宝） */
export function npcPower(npc: NPC): number {
  const ph = npc.physique ? PHYSIQUE[npc.physique] : undefined;
  let p = powerAt(npc.realm, npc.stage) * clamp(npc.gear || 1, 0.5, 3) * (0.8 + clamp(npc.talent, 1, 100) / 250);
  if (ph) p *= 1 + 0.06 * (ph.rarity - 1);
  if (npc.treasure) p *= 1.12;
  return Math.max(1, Math.round(p));
}
/** 寿元上限（年） */
export function npcLifespan(npc: NPC): number {
  const ph = npc.physique ? PHYSIQUE[npc.physique] : undefined;
  return Math.max(20, REALMS[clamp(npc.realm, 0, MAX_REALM)].life + (npc.lifeBonus || 0) + (ph?.mods.lifespan ?? 0));
}
/** 年龄（岁）；已故者停在去世之日 */
export function npcAge(npc: NPC, day: number): number {
  const d = !npc.alive && npc.died !== undefined ? Math.min(day, npc.died) : day;
  return Math.max(0, Math.floor((d - npc.born) / DAYS_YEAR));
}
/** 某地的存活 NPC */
export function npcsAt(g: GameState, region: string): NPC[] { return localNpcs(g, region).slice(); }
/** 头衔，如「天衍剑宗 · 长老」/「散修」 */
export function npcTitle(npc: NPC, g: GameState): string {
  const s = npc.sect ? g.world.sects[npc.sect] : undefined;
  if (s) return `${s.name} · ${npc.rank >= 8 && s.leader !== npc.id ? RANK_NAMES[7] : RANK_NAMES[clamp(npc.rank, 0, 8)]}`;
  if (npc.evil >= 60) return '魔头';
  return npc.realm >= 4 ? '散修' : '江湖客';
}
const full = (g: GameState, n: NPC) => { const s = n.sect ? g.world.sects[n.sect] : undefined; return (s ? s.name : '散修') + n.name; };
const roomIn = (g: GameState, world: number) => worldPop(g, world) < Math.ceil(CFG.world.pop[world] * 1.25);
/** 模拟日对齐到 6 天的整数倍，让同一天到期的人扎堆处理 */
const SLOT = 6;
const slot = (day: number) => Math.ceil(day / SLOT) * SLOT;

// ───────────────────────── 生成 ─────────────────────────
export interface SpawnOpt {
  world?: number; region?: string; realm?: number; stage?: number; sect?: string; talent?: number;
  sex?: 0 | 1; age?: number; name?: string; personality?: Personality; tag?: string;
}
/** 各界初始境界的金字塔分布 */
export function drawRealm(g: GameState, world: number): number {
  const W = WORLDS[world];
  if (world === 0) return wpick(g, [0, 1, 2, 3, 4, 5], r => [0.6, 1, 0.9, 0.75, 0.5, 0.1][r]);
  const base = Math.max(0, W.enterRealm - 1);
  const list: number[] = [];
  for (let r = base; r <= W.capRealm; r++) list.push(r);
  return wpick(g, list, r => Math.pow(0.55, r - base) * (r === W.capRealm ? 0.5 : 1));
}
function drawRegion(g: GameState, world: number, realm: number): string {
  const lv = lvOf(realm, 0);
  const list = REGIONS.filter(r => r.world === world && !r.hidden && r.danger <= lv + 6);
  if (!list.length) return WORLD_HUB[world];
  return wpick(g, list, r => (r.type === 'city' ? 5 : r.type === 'town' ? 3 : r.sect ? 1.5 : 1)).id;
}
function drawPersonality(g: GameState, align?: string): Personality {
  return wpick(g, PERSONALITIES, p => {
    if (align === 'demonic') return p === 'ruthless' || p === 'scheming' ? 3 : p === 'wild' || p === 'greedy' ? 2 : p === 'righteous' || p === 'kind' ? 0.2 : 1;
    if (align === 'righteous') return p === 'righteous' || p === 'loyal' ? 2.5 : p === 'kind' ? 2 : p === 'ruthless' ? 0.3 : 1;
    return 1;
  });
}
function drawGoal(g: GameState, p: Personality, craft: number): Goal {
  return wpick(g, GOALS, k => {
    let w = 1;
    if (k === 'power') w = p === 'proud' || p === 'ruthless' ? 3 : 1.5;
    if (k === 'wealth') w = p === 'greedy' ? 4 : 0.8;
    if (k === 'sect') w = p === 'loyal' || p === 'scheming' ? 2.2 : 0.8;
    if (k === 'dao') w = p === 'aloof' || p === 'cautious' ? 3 : 1.2;
    if (k === 'love') w = p === 'kind' ? 2 : 0.7;
    if (k === 'freedom') w = p === 'wild' ? 3 : 0.8;
    if (k === 'protect') w = p === 'righteous' || p === 'loyal' ? 2.5 : 0.5;
    if (k === 'craft') w = craft > 0 ? 3 : 0.2;
    return w;
  });
}
function drawElem(g: GameState, prefer?: Elem): Elem {
  if (prefer && chance(g, 0.65)) return prefer;
  return wpick(g, ROOTS, r => (r.rare === 0 ? 10 : r.rare === 1 ? 2.2 : r.rare === 2 ? 0.9 : 0.25)).id;
}
function rollPhysique(g: GameState, minRarity = 0): string | undefined {
  if (minRarity > 0) {
    const list = PHYSIQUES.filter(p => p.rarity >= minRarity);
    return list.length ? wpick(g, list, p => 1 / (p.rarity * p.rarity)).id : undefined;
  }
  const u = rand(g);
  const want = u < 0.0008 ? 5 : u < 0.005 ? 4 : u < 0.017 ? 3 : u < 0.07 ? 2 : u < 0.08 ? -1 : 0;
  if (want === 0) return undefined;
  if (want === -1) return PHYSIQUE.feiti ? 'feiti' : undefined;
  const list = PHYSIQUES.filter(p => p.rarity === want);
  return list.length ? pick(g, list).id : undefined;
}

/** 生成一名 NPC 并加入世界。未给出的属性按所在世界的常态随机。 */
export function spawnNpc(g: GameState, opt: SpawnOpt = {}): NPC {
  const w = g.world, day = curDay(g), sim = simOf(g);
  const sect = opt.sect && w.sects?.[opt.sect]?.alive ? w.sects[opt.sect] : undefined;
  let world = opt.world;
  let region = opt.region && REGION[opt.region] ? opt.region : undefined;
  if (sect) { world = sect.world; region = region ?? sect.home; }
  if (region) world = REGION[region].world;
  if (world === undefined || !WORLDS[world]) world = wpick(g, WORLDS, x => CFG.world.pop[x.id] ?? 1).id;
  const realm = clamp(Math.round(opt.realm ?? drawRealm(g, world)), 0, MAX_REALM);
  const stages = REALMS[realm].stages;
  const stage = stages > 1 ? clamp(Math.round(opt.stage ?? ri(g, 0, 3)), 0, stages - 1) : 0;
  if (!region) region = drawRegion(g, world, realm);
  const sex = opt.sex ?? (ri(g, 0, 1) as 0 | 1);
  const base = world === 0 ? 0 : Math.max(0, WORLDS[world].enterRealm - 1);
  const def = sect?.def ? SECT[sect.def] : undefined;
  const talent = clamp(Math.round(opt.talent ?? gauss(g, 42 + Math.max(0, realm - base) * 5, 17)), 1, 100);
  const attr = () => clamp(Math.round(gauss(g, 30 + talent * 0.4, 14)), 1, 100);
  const attrs = { wu: attr(), luck: attr(), heart: attr(), bone: attr(), soul: attr() };
  const path: PathId = def && chance(g, 0.65) ? def.path : pick(g, COMMON_PATHS);
  const personality = opt.personality ?? drawPersonality(g, sect?.align);
  const isCrafter = CRAFT_PATHS.includes(path);
  const craft = isCrafter ? clamp(1 + Math.floor(realm / 3) + ri(g, 0, 2), 1, 9) : chance(g, 0.1) ? ri(g, 1, 2) : 0;
  const n: SimNPC = {
    id: w.nextId++, name: opt.name ?? genName(g, sex), sex, portrait: ri(g, 1, 16), born: 0,
    realm, stage, prog: Math.round(rand(g) * 90) / 100, lifeBonus: 0,
    talent, attrs, elem: drawElem(g, def?.elem), personality, goal: drawGoal(g, personality, craft), path,
    rank: 0, loc: region, wealth: Math.round(wealthAt(realm) * rf(g, 0.4, 1.8) * (personality === 'greedy' ? 1.3 : 1)),
    gear: Math.round(clamp(0.8 + Math.pow(rand(g), 2) * 0.8 + (sect ? 0.1 : 0), 0.8, 2.5) * 100) / 100,
    craft, rel: {}, disciples: [], alive: true, bio: [], kills: 0,
    fame: Math.max(0, Math.round(Math.max(0, realm - base) * 4 + gauss(g, 0, 3))), evil: 0,
    hurtUntil: 0, next: slot(day + ri(g, 1, CFG.world.tier[1])), last: day,
  };
  const ph = rollPhysique(g);
  if (ph) n.physique = ph;
  if (opt.tag) n.tag = opt.tag;
  // 年龄：与境界、寿元自洽
  const life = npcLifespan(n);
  const lo = minAge(realm);
  let age = opt.age ?? lo + (life - lo) * rf(g, 0.04, 0.6);
  age = clamp(age, 0, life * 0.92);
  n.born = Math.round(day - age * DAYS_YEAR - ri(g, 0, DAYS_YEAR - 1));
  if (opt.age !== undefined) n.born = Math.min(n.born, day);
  if (sect?.align === 'demonic' && personality === 'ruthless') n.evil = ri(g, 5, 40);
  w.npcs[n.id] = n;
  npcBio(n, n.born, `天元${yearOf(n.born)}年，生于${REGION[region].name}。`);
  if (sect) {
    n.sect = sect.id;
    const lead = getNpc(g, sect.leader);
    n.rank = rankFor(realm, lead?.realm ?? def?.leaderRealm ?? realm + 2, npcAge(n, day), life);
    n.fame += n.rank * 2;
  }
  onSpawn(g, n);
  if (n.next < sim.due) sim.due = n.next;
  return n;
}

/** 新生代：年轻、低境界的本界修士 */
function spawnYoung(g: GameState, world: number, opt: SpawnOpt = {}): NPC {
  // 下界是少年人；灵界、仙界补上来的是本界各阶的新晋修士；更高处只有初入此界者
  const W = WORLDS[world];
  const realm = world === 0 ? ri(g, 0, 1) : world === 1 ? W.enterRealm - ri(g, 1, 2)
    : world <= 3 ? Math.min(W.capRealm - 1, drawRealm(g, world)) : W.enterRealm - ri(g, 0, 1);
  const age = Math.max(8, minAge(realm) * rf(g, 1, 1.35) + ri(g, 0, 6));
  // 宗门优先从新人里补充有名有姓的弟子
  let sect: string | undefined;
  if (chance(g, 0.55)) {
    let best = 99;
    const counts: Record<string, number> = {};
    for (const x of aliveNpcs(g)) if (x.sect) counts[x.sect] = (counts[x.sect] ?? 0) + 1;
    for (const id in g.world.sects) {
      const s = g.world.sects[id];
      if (!s.alive || s.world !== world) continue;
      const c = counts[id] ?? 0;
      if (c < best) { best = c; sect = id; }
    }
    if (best > 12) sect = undefined;
  }
  return spawnNpc(g, { world, realm: Math.max(0, realm), stage: ri(g, 0, 1), age, sect, ...opt });
}

// ───────────────────────── 关系 ─────────────────────────
function setRel(n: NPC, id: number, v: number): void {
  n.rel[id] = clamp(Math.round(v), -100, 100);
  TOUCHED.add(n);
}
/** 本次结算中关系表有变动的人 */
const TOUCHED = new Set<NPC>();
/** 关系表保持稀疏（每次结算后整理一次） */
function trimRel(n: NPC): void {
  let keys = Object.keys(n.rel);
  for (let guard = 0; guard < 40 && keys.length > 14; guard++, keys = Object.keys(n.rel)) {
    // 忘掉最淡的一段交情
    let worst = '', wv = 1e9;
    for (const k of keys) {
      const o = Number(k);
      if (o === n.spouse || o === n.master || o === n.foe) continue;
      const a = Math.abs(n.rel[o]);
      if (a < wv) { wv = a; worst = k; }
    }
    if (worst) delete n.rel[Number(worst)]; else break;
  }
}
const addRel = (a: NPC, b: NPC, d: number) => { setRel(a, b.id, (a.rel[b.id] ?? 0) + d); setRel(b, a.id, (b.rel[a.id] ?? 0) + d); };
function playerRel(g: GameState, id: number, day: number): Relation | undefined {
  const p = g.player;
  if (!p || !p.rel) return undefined;
  return p.rel[id] ?? (p.rel[id] = { favor: 0, trust: 0, grudge: 0, debt: 0, tags: [], met: day, last: day });
}
const REVENGE_P: Record<Personality, number> = {
  righteous: 1, ruthless: 1.25, cautious: 0.5, greedy: 0.7, proud: 1.15, kind: 0.8, scheming: 0.9, wild: 1.2, loyal: 1.4, aloof: 0.55,
};

/** NPC 身死：宗门传承、亲友生平、复仇的种子。killer 为 NPC id 或 'player'。 */
export function killNpc(g: GameState, npc: NPC, cause: string, killer?: number | 'player'): void {
  if (!npc || !npc.alive) return;
  const w = g.world, day = curDay(g);
  const world = worldOfNpc(npc), cap = WORLDS[world].capRealm;
  const age = npcAge(npc, day);
  npc.alive = false; npc.died = day; npc.cause = cause;
  w.dead = (w.dead || 0) + 1;
  onDeath(g, npc);
  stat(g, 'death');
  npcBio(npc, day, `${cause}，享年${age}岁。`);
  const k = typeof killer === 'number' ? liveNpc(g, killer) : undefined;
  if (k) { k.kills++; npcBio(k, day, `击杀${full(g, npc)}。`); }
  const sect = npc.sect ? w.sects[npc.sect] : undefined;
  const isLeader = !!sect && sect.leader === npc.id;
  const notable = isLeader || npc.fame >= 25 || npc.rank >= 6 || npc.realm >= cap || !!npc.tag || !!(npc as SimNPC).nb;
  if (notable) {
    note(g, {
      kind: 'death', npc: npc.id, sect: npc.sect, major: isLeader || npc.fame >= 60 || (npc.realm >= cap && world >= 1),
      text: `${npcTitle(npc, g)}${npc.name}（${realmName(npc.realm, npc.stage)}）${cause}，享年${age}岁。`,
    }, 0.5);
  }
  // 亲友
  const kin: { n: NPC; p: number; who: string }[] = [];
  const sp = liveNpc(g, npc.spouse);
  if (sp) { sp.spouse = undefined; npcBio(sp, day, `道侣${npc.name}${cause}。`); kin.push({ n: sp, p: 0.85, who: '道侣' }); }
  const ms = liveNpc(g, npc.master);
  if (ms) {
    ms.disciples = ms.disciples.filter(x => x !== npc.id);
    npcBio(ms, day, `弟子${npc.name}${cause}。`); kin.push({ n: ms, p: 0.6, who: '弟子' });
  }
  for (const id of npc.disciples) {
    const d = liveNpc(g, id);
    if (d) { npcBio(d, day, `恩师${npc.name}${cause}。`); kin.push({ n: d, p: 0.65, who: '恩师' }); }
  }
  for (const id of npc.sworn ?? []) {
    const s = liveNpc(g, id);
    if (s) { s.sworn = (s.sworn ?? []).filter(x => x !== npc.id); npcBio(s, day, `结义兄弟${npc.name}${cause}。`); kin.push({ n: s, p: 0.6, who: '结义手足' }); }
  }
  if (killer !== undefined && killer !== npc.id) {
    for (const { n, p, who } of kin) {
      const pr = clamp(p * REVENGE_P[n.personality], 0, 0.98);
      if (killer === 'player') {
        const r = playerRel(g, n.id, day);
        if (!r) continue;
        r.grudge = clamp(r.grudge + Math.round(40 + 50 * p), 0, 100);
        r.favor = clamp(r.favor - 40, -100, 100);
        if (chance(g, pr)) {
          g.player.later = g.player.later ?? [];
          g.player.later.push({ day: day + ri(g, 60, 1500), event: 'karma_revenge', npc: n.id });
          npcBio(n, day, `立誓为${who}${npc.name}向${g.player.name ?? '仇人'}讨还血债。`);
        }
      } else if (k && k.id !== n.id && chance(g, pr)) {
        n.foe = k.id; n.goal = 'revenge'; setRel(n, k.id, -100);
        npcBio(n, day, `立誓为${who}${npc.name}报仇，仇人是${k.name}。`);
        stat(g, 'vow');
      }
    }
  }
  if (sect && isLeader) leaderGone(g, sect, npc, 'death');
}

// ───────────────────────── 修炼与突破 ─────────────────────────
function cultRate(g: GameState, n: NPC, day: number): number {
  const world = worldOfNpc(n);
  let r = 0.02 + 0.7 * Math.pow(n.talent / 100, 2.5);
  if (world === 0) r *= 0.35;
  // 凡人阶段靠打熬筋骨，不吃灵根
  if (n.realm < 4) r = Math.max(r, 0.25);
  const reg = REGION[n.loc], st = g.world.regions[n.loc];
  r *= Math.sqrt(clamp((reg?.qi ?? 1) * (st?.qiMod ?? 1), 0.2, 5));
  r *= eraCultMul(g);
  const s = n.sect ? g.world.sects[n.sect] : undefined;
  if (s && s.alive) r *= 1 + 0.03 * (s.b.qi ?? 0) + 0.015 * (s.b.library ?? 0) + (s.policy ? 0.02 * (s.policy.train ?? 0) : 0);
  if (n.personality === 'cautious' || n.personality === 'aloof') r *= 1.1;
  if (n.personality === 'wild') r *= 0.9;
  if (n.goal === 'dao' || n.goal === 'power' || n.goal === 'revenge') r *= 1.1;
  if (n.path === 'demon') r *= 1.15;
  const m = getNpc(g, n.master);
  if (m && m.alive) r *= 1.08;
  const ph = n.physique ? PHYSIQUE[n.physique] : undefined;
  if (ph) r *= ph.id === 'feiti' ? 0.4 : 1 + 0.08 * (ph.rarity - 1);
  if (favoredElem(g, world) === n.elem) r *= 1.25;
  if (n.hurtUntil > day) r *= 0.5;
  return r;
}

/** 飞升 / 跨界：迁往上一层世界的中枢 */
function ascend(g: GameState, n: NPC, toWorld: number, day: number): void {
  const from = worldOfNpc(n);
  const s = n.sect ? g.world.sects[n.sect] : undefined;
  if (s && s.world !== toWorld) leaveSect(g, n, day, 'ascend');
  moveNpc(g, n, WORLD_HUB[toWorld]);
  n.fame += 3 + toWorld * 2;
  stat(g, 'ascend'); stat(g, 'ascend' + from);
  npcBio(n, day, `离开${WORLDS[from].name}，飞升${WORLDS[toWorld].name}。`);
  note(g, {
    kind: 'ascend', npc: n.id, major: toWorld >= 3 || n.fame >= 60,
    text: `${n.name}（${realmName(n.realm, n.stage)}）自${WORLDS[from].name}飞升${WORLDS[toWorld].name}。`,
  }, 0.6);
}

/** 当前小境界已圆满：尝试迈出下一步。返回 1 继续修炼，0 停滞，-1 身死。 */
function advance(g: GameState, n: NPC, day: number): number {
  const R = REALMS[n.realm], B = CFG.breakthrough;
  if (n.stage < R.stages - 1) {
    const c = Math.max(B.minorMin, B.minorBase - B.minorPerRealm * n.realm);
    if (chance(g, c)) { n.stage++; n.prog = 0; stat(g, 'minor'); } else n.prog = 0.75;
    return 1;
  }
  n.prog = 1;
  if (n.realm >= MAX_REALM) return 0;
  const world = worldOfNpc(n), cap = WORLDS[world].capRealm;
  const s = n.sect ? g.world.sects[n.sect] : undefined;
  const isLeader = !!s && s.leader === n.id;
  let ascendAfter = false;
  if (n.realm >= cap) {
    const nw = world + 1;
    if (nw >= WORLDS.length || !roomIn(g, nw)) return 0;
    if (isLeader && !chance(g, 0.25)) return 0;
    if (WORLDS[nw].enterRealm <= n.realm) {
      if (chance(g, 0.6)) ascend(g, n, nw, day);
      return 0;
    }
    ascendAfter = true; // 渡劫飞升：破境即飞升
  }
  const to = n.realm + 1, T = REALMS[to];
  if (to === 4 && n.talent < 30) return 0; // 没有灵根，终生无缘仙途
  let c = T.breakBase * clamp((n.talent - 20) / 40, 0.08, 1.6);
  const cost = wealthAt(n.realm) * 0.4;
  if (n.wealth >= cost) {
    n.wealth -= cost; c += 0.08;
    npcTrade(g, n.loc, 'pill', 0.04);
  }
  if (s && s.alive) c += 0.012 * (s.b.alchemy ?? 0);
  c = clamp(c, 0.02, 0.9);
  stat(g, 'attempt');
  if (chance(g, c)) {
    n.realm = to; n.stage = 0; n.prog = 0;
    n.gear = Math.max(0.8, Math.round(n.gear * 0.88 * 100) / 100);
    n.fame += 2 + Math.floor(to / 3);
    stat(g, 'breakthrough');
    npcBio(n, day, `突破至${T.name}。`);
    if (to >= cap && to >= 5) {
      note(g, {
        kind: 'breakthrough', npc: n.id, sect: n.sect, major: world >= 1,
        text: `${full(g, n)}突破至${T.name}，天地异象横贯${REGION[n.loc].name}。`,
      }, 0.6);
      if (!ascendAfter && world >= 1) startEvent(g, 'breakthrough', { region: n.loc, npc: n.id, quiet: true });
    } else if (to >= cap - 1 && to >= 6) {
      note(g, { kind: 'breakthrough', npc: n.id, sect: n.sect, text: `${full(g, n)}突破至${T.name}。` }, 0.25);
    }
    if (ascendAfter) ascend(g, n, world + 1, day);
    return 1;
  }
  // 失败：修为回落，或伤或折寿，天劫之下可能身死道消
  n.prog = rf(g, 0.3, 0.7);
  const u = rand(g);
  const deathP = T.trib ? clamp(0.07 * (1.25 - n.talent / 100), 0.005, 0.08) : 0.006;
  if (u < deathP) {
    killNpc(g, n, T.trib ? `冲击${T.name}时陨落于天劫之下` : `冲击${T.name}失败，走火入魔而亡`);
    return -1;
  }
  if (u < 0.55) n.hurtUntil = day + ri(g, 60, 400);
  else if (u < 0.7) n.lifeBonus -= Math.round(R.life * 0.02);
  return 1;
}

// ───────────────────────── 行动 ─────────────────────────
type Act = 'seclude' | 'adventure' | 'duel' | 'social' | 'sect' | 'craft' | 'travel' | 'evil' | 'justice' | 'revenge';
const ACTS: Act[] = ['seclude', 'adventure', 'duel', 'social', 'sect', 'craft', 'travel', 'evil', 'justice', 'revenge'];
function actWeight(n: NPC, a: Act): number {
  const p = n.personality, gl = n.goal;
  switch (a) {
    case 'seclude': return 28 * (p === 'cautious' ? 1.4 : p === 'aloof' ? 1.5 : p === 'wild' ? 0.6 : 1) * (gl === 'dao' ? 1.4 : 1);
    case 'adventure': return 20 * (p === 'wild' ? 1.6 : p === 'greedy' ? 1.4 : p === 'cautious' ? 0.5 : 1) * (gl === 'power' || gl === 'wealth' || gl === 'freedom' ? 1.3 : 1);
    case 'duel': return 7 * (p === 'proud' ? 2 : p === 'ruthless' ? 1.6 : p === 'wild' ? 1.4 : p === 'kind' || p === 'cautious' ? 0.4 : 1);
    case 'social': return 17 * (p === 'kind' ? 1.5 : p === 'loyal' ? 1.4 : p === 'aloof' ? 0.4 : 1) * (gl === 'love' ? 1.8 : 1);
    case 'sect': return 9 * (p === 'loyal' ? 1.4 : 1) * (gl === 'sect' ? 2 : 1);
    case 'craft': return (n.craft > 0 ? 14 : 5) * (gl === 'craft' || gl === 'wealth' ? 1.6 : 1) * (p === 'greedy' ? 1.3 : 1);
    case 'travel': return 7 * (p === 'wild' ? 1.5 : 1) * (gl === 'freedom' ? 2 : 1) * (n.sect ? 0.6 : 1);
    case 'evil': return (p === 'ruthless' ? 3.5 : p === 'scheming' ? 2 : p === 'righteous' || p === 'kind' ? 0 : 0.3) + (n.path === 'demon' || n.path === 'poison' ? 2 : 0);
    case 'justice': return (p === 'righteous' ? 5 : 0) + (gl === 'protect' ? 4 : 0);
    case 'revenge': return n.foe !== undefined ? 55 : 0;
  }
}
const ACT_W: number[] = ACTS.map(() => 0);
function pickAct(g: GameState, n: NPC): Act {
  let sum = 0;
  for (let i = 0; i < ACTS.length; i++) { const v = actWeight(n, ACTS[i]); ACT_W[i] = v; sum += v; }
  let x = rand(g) * sum;
  for (let i = 0; i < ACTS.length; i++) { x -= ACT_W[i]; if (x < 0) return ACTS[i]; }
  return 'seclude';
}
/** 境界越高保命手段越多：致命结局的概率随之降低 */
const surv = (n: NPC) => 1 / (1 + n.realm / 4);
/** 行事节奏：寿元越长的修士越不急于一时 */
const tempo = (n: NPC) => clamp(Math.sqrt(150 / REALMS[n.realm].life), 0.06, 1);
/** 胜率：战力比的三次方 */
const winP = (pa: number, pb: number) => { const x = Math.pow(clamp(pa / Math.max(1, pb), 0.01, 100), 3); return x / (1 + x); };
const hurt = (g: GameState, n: NPC, day: number, lo: number, hi: number) => { n.hurtUntil = Math.max(n.hurtUntil, day + ri(g, lo, hi)); };
const lvOfNpc = (n: NPC) => lvOf(n.realm, n.stage);
function others(g: GameState, n: NPC, f: (o: NPC) => boolean): NPC[] {
  const out: NPC[] = [];
  for (const o of localNpcs(g, n.loc)) if (o !== n && o.alive && f(o)) out.push(o);
  return out;
}

function actAdventure(g: GameState, n: NPC, day: number): void {
  const lv = lvOfNpc(n), here = REGION[n.loc], world = here.world;
  // 秘境、遗迹、传承现世之地最吸引人
  let target = here, bonus = 1;
  const hot = eventAt(g, ['secret', 'ruin', 'legacy'], world);
  if (hot?.region && REGION[hot.region] && REGION[hot.region].danger <= lv + 8 && chance(g, 0.5)) {
    target = REGION[hot.region]; bonus = hot.kind === 'ruin' ? 2.2 : 1.7;
  } else if (!(here.beasts?.length || here.gather?.length) || here.danger < lv - 10) {
    const opts = here.links.map(l => REGION[l.to]).filter(r => r && r.world === world && r.danger <= lv + 6 && r.type !== 'town' && r.type !== 'city');
    if (opts.length) target = pick(g, opts);
  }
  const home = n.loc;
  if (target.id !== n.loc) moveNpc(g, n, target.id);
  const gap = regionDanger(g, target.id) - lv;
  const pf = n.personality === 'cautious' ? 0.5 : n.personality === 'wild' ? 1.4 : 1;
  const risk = clamp(0.07 + 0.02 * gap, 0.02, 0.4) * pf * (bonus > 1 ? 1.3 : 1);
  const u = rand(g);
  stat(g, 'adventure');
  if (u < risk * 0.12 * surv(n)) { killNpc(g, n, `在${target.name}探险时陨落`); return; }
  if (u < risk) {
    hurt(g, n, day, 30, 240); n.wealth *= 0.92;
  } else {
    n.wealth += wealthAt(n.realm) * rf(g, 0.03, 0.2) * bonus;
    n.gear = Math.min(2.5, Math.round((n.gear + rf(g, 0, 0.05)) * 100) / 100);
    npcTrade(g, target.id, target.beasts?.length ? 'core' : target.type === 'mine' ? 'ore' : 'herb', -0.03);
    if (chance(g, 0.1)) n.fame += 1;
    if (chance(g, 0.012 * (0.5 + n.attrs.luck / 100) * bonus)) {
      const grade = clamp(realmGrade(n.realm) + (chance(g, 0.25) ? 1 : 0), 1, 10);
      n.treasure = genTreasureName(g, grade);
      n.gear = Math.min(2.5, Math.round((n.gear + 0.3) * 100) / 100);
      n.fame += 4;
      stat(g, 'treasure');
      npcBio(n, day, `于${target.name}得至宝「${n.treasure}」。`);
      note(g, { kind: 'treasure', npc: n.id, text: `${full(g, n)}于${target.name}得至宝「${n.treasure}」。`, major: grade >= 6 && n.fame >= 40 }, 0.3);
    }
    if (chance(g, 0.004 * bonus * (target.tags?.includes('legacy') ? 3 : 1))) {
      n.talent = Math.min(100, n.talent + ri(g, 4, 12)); n.fame += 5;
      stat(g, 'inherit');
      npcBio(n, day, `在${target.name}获得一份上古传承，资质大进。`);
      note(g, { kind: 'legacy', npc: n.id, text: `${full(g, n)}在${target.name}获得上古传承。` }, 0.4);
    }
  }
  if (n.alive && n.sect && target.id !== home && chance(g, 0.6)) moveNpc(g, n, home);
}

function actDuel(g: GameState, n: NPC, day: number): void {
  const pa = npcPower(n);
  const c = others(g, n, o => { const k = npcPower(o) / pa; return k > 0.4 && k < 2.5 && o.id !== n.spouse && o.id !== n.master; });
  if (!c.length) { n.prog = Math.min(1, n.prog + 0.02); return; }
  const o = wpick(g, c, x => 1 + Math.max(0, -(n.rel[x.id] ?? 0)) / 20 + (x.sect && x.sect === n.sect ? -0.5 : 0));
  const aw = chance(g, winP(pa, npcPower(o)));
  const win = aw ? n : o, lose = aw ? o : n;
  win.fame += 1 + Math.floor(lose.fame * 0.08);
  hurt(g, lose, day, 20, 120);
  addRel(n, o, -15);
  stat(g, 'duel');
  const where = REGION[n.loc].name;
  const lethal = win.sect !== lose.sect && ((win.personality === 'ruthless' && chance(g, 0.25 * surv(lose))) || ((win.rel[lose.id] ?? 0) <= -60 && chance(g, 0.25 * surv(lose))));
  if (lethal) {
    if (lose.evil < 40) win.evil += 6;
    killNpc(g, lose, `在${where}与${win.name}斗法，不敌身亡`, win.id);
    return;
  }
  npcBio(win, day, `在${where}击败${lose.name}。`);
  npcBio(lose, day, `在${where}败于${win.name}之手。`);
  if (win.fame >= 20 && lose.fame >= 20) note(g, { kind: 'duel', npc: win.id, text: `${full(g, win)}于${where}击败${full(g, lose)}。` }, 0.2);
}

function marry(g: GameState, a: NPC, b: NPC, day: number): void {
  a.spouse = b.id; b.spouse = a.id;
  setRel(a, b.id, 90); setRel(b, a.id, 90);
  npcBio(a, day, `与${b.name}结为道侣。`); npcBio(b, day, `与${a.name}结为道侣。`);
  stat(g, 'marriage');
  note(g, { kind: 'marriage', npc: a.id, text: `${full(g, a)}与${full(g, b)}结为道侣。`, major: a.fame >= 50 && b.fame >= 50 }, 0.35);
}
function takeDisciple(g: GameState, m: NPC, d: NPC, day: number): void {
  d.master = m.id; m.disciples.push(d.id);
  addRel(m, d, 45);
  npcBio(m, day, `收${d.name}为徒。`); npcBio(d, day, `拜${m.name}为师。`);
  if (m.sect && !d.sect) { const s = g.world.sects[m.sect]; if (s?.alive) joinSect(g, d, s, day, true); }
  stat(g, 'disciple');
  note(g, { kind: 'disciple', npc: m.id, text: `${full(g, m)}收${d.name}为徒。`, major: m.fame >= 70 && d.talent >= 85 }, 0.3);
}
function haveChild(g: GameState, a: NPC, b: NPC, day: number): void {
  const world = worldOfNpc(a);
  const father = a.sex === 0 ? a : b, mother = father === a ? b : a;
  const sex = ri(g, 0, 1) as 0 | 1;
  const given = genName(g, sex);
  const name = surnameOf(father.name) + given.slice(surnameOf(given).length);
  const talent = clamp(Math.round((a.talent + b.talent) / 2 + gauss(g, 4, 12)), 1, 100);
  const kid = spawnNpc(g, { world, region: mother.loc, realm: 0, stage: 0, age: 0, sex, name, talent });
  kid.born = day; kid.prog = 0; kid.wealth = 0;
  kid.bio = [];
  npcBio(kid, day, `天元${yearOf(day)}年，生于${REGION[mother.loc].name}，父${father.name}，母${mother.name}。`);
  npcBio(father, day, `与${mother.name}育有一${sex ? '女' : '子'}，取名${name}。`);
  npcBio(mother, day, `与${father.name}育有一${sex ? '女' : '子'}，取名${name}。`);
  setRel(kid, father.id, 80); setRel(kid, mother.id, 80);
  setRel(father, kid.id, 80); setRel(mother, kid.id, 80);
  if (mother.sect) { const s = g.world.sects[mother.sect]; if (s?.alive && s.world === world) { kid.sect = s.id; kid.rank = 0; } }
  stat(g, 'child');
}
function actSocial(g: GameState, n: NPC, day: number): void {
  const age = npcAge(n, day), life = npcLifespan(n);
  const sp = liveNpc(g, n.spouse);
  if (sp && age < life * 0.5 && npcAge(sp, day) < npcLifespan(sp) * 0.5 && chance(g, 0.12)) {
    const world = worldOfNpc(n);
    if (worldPop(g, world) < CFG.world.pop[world]) { haveChild(g, n, sp, day); return; }
  }
  let c = others(g, n, () => true);
  if (!c.length && n.sect) c = aliveNpcs(g).filter(o => o !== n && o.sect === n.sect);
  if (!c.length) return;
  const o = pick(g, c);
  const oAge = npcAge(o, day);
  if (age < 14 || oAge < 6) return;
  // 师徒
  const liveDisc = (m: NPC) => m.disciples.filter(id => liveNpc(g, id)).length;
  const pairUp = (m: NPC, d: NPC, dAge: number) =>
    m.realm >= d.realm + 2 && !liveNpc(g, d.master) && d.id !== m.master && liveDisc(m) < 4
    && dAge < npcLifespan(d) * 0.5 && m.id !== d.spouse;
  if (pairUp(n, o, oAge) && chance(g, clamp(0.3 * (o.talent / 50), 0.05, 0.7))) { takeDisciple(g, n, o, day); return; }
  if (pairUp(o, n, age) && chance(g, clamp(0.25 * (n.talent / 50), 0.05, 0.6))) { takeDisciple(g, o, n, day); return; }
  // 交情
  const clash = (n.personality === 'righteous' && o.personality === 'ruthless') || (n.personality === 'ruthless' && o.personality === 'righteous');
  addRel(n, o, clash ? -ri(g, 4, 12) : ri(g, 6, 20));
  const r = n.rel[o.id] ?? 0;
  if (r >= 50 && n.sex !== o.sex && n.spouse === undefined && o.spouse === undefined && oAge >= 16 && age >= 16
    && n.master !== o.id && o.master !== n.id && chance(g, n.goal === 'love' || o.goal === 'love' ? 0.5 : 0.28)) {
    marry(g, n, o, day); return;
  }
  const sw = n.sworn ?? [];
  if (r >= 60 && !sw.includes(o.id) && sw.length < 3 && (o.sworn?.length ?? 0) < 3 && n.spouse !== o.id && chance(g, 0.2)) {
    n.sworn = [...sw, o.id]; o.sworn = [...(o.sworn ?? []), n.id];
    npcBio(n, day, `与${o.name}义结金兰。`); npcBio(o, day, `与${n.name}义结金兰。`);
    stat(g, 'sworn');
    if (n.fame + o.fame >= 40) note(g, { kind: 'sworn', npc: n.id, text: `${full(g, n)}与${full(g, o)}义结金兰。` }, 0.2);
    return;
  }
  // 心机之辈：背弃旧友
  if (n.personality === 'scheming' && r >= 40 && chance(g, 0.06)) {
    const take = Math.min(o.wealth * 0.4, wealthAt(n.realm) * 2);
    o.wealth -= take; n.wealth += take; n.evil += 8;
    setRel(n, o.id, -60); setRel(o, n.id, -100);
    if (REVENGE_P[o.personality] >= 1 && chance(g, 0.5)) { o.foe = n.id; o.goal = 'revenge'; stat(g, 'vow'); }
    npcBio(n, day, `设计坑害${o.name}，夺其所藏。`); npcBio(o, day, `遭${n.name}背叛，积蓄尽失。`);
    stat(g, 'betray');
    note(g, { kind: 'betray', npc: n.id, text: `${full(g, n)}背弃故交${o.name}，二人反目成仇。` }, 0.3);
  }
}

function actSect(g: GameState, n: NPC, day: number): void {
  const w = g.world, world = worldOfNpc(n);
  const s = n.sect ? w.sects[n.sect] : undefined;
  if (!s || !s.alive) {
    n.sect = undefined; n.rank = 0;
    if (canFoundSect(g, n) && chance(g, n.goal === 'sect' || n.goal === 'power' ? 0.5 : 0.15)) { foundSect(g, n, day); return; }
    if (npcAge(n, day) < 10) return;
    const list = Object.values(w.sects).filter(x => x.alive && x.world === world && compatible(n, x.align));
    if (!list.length || !chance(g, 0.6)) return;
    const pickS = wpick(g, list, x => {
      const d = x.def ? SECT[x.def] : undefined;
      const fit = d && (n.realm < d.join.realmMin - 1 || n.realm > d.join.realmMax + 1) ? 0.15 : 1;
      return (10 + x.prestige) * fit;
    });
    joinSect(g, n, pickS, day);
    return;
  }
  if (s.leader === n.id) { n.fame += chance(g, 0.3) ? 1 : 0; return; }
  if (n.personality === 'scheming' && n.rank >= 2 && !s.isPlayer && chance(g, 0.07)) {
    const take = Math.min(s.wealth * 0.05, wealthAt(n.realm) * 3);
    s.wealth -= take; n.wealth += take; n.evil += 20;
    const lead = liveNpc(g, s.leader);
    if (lead) setRel(lead, n.id, -80);
    npcBio(n, day, `盗取${s.name}宝库，叛出宗门。`);
    stat(g, 'betray');
    note(g, { kind: 'betray', npc: n.id, sect: s.id, text: `${s.name}${RANK_NAMES[clamp(n.rank, 0, 8)]}${n.name}盗取宗门宝库后叛逃。` }, 0.4);
    leaveSect(g, n, day, 'betray');
    return;
  }
  if (canFoundSect(g, n) && (n.goal === 'sect' || n.goal === 'power') && chance(g, 0.2)) {
    leaveSect(g, n, day, 'found'); foundSect(g, n, day); return;
  }
  if ((n.goal === 'freedom' || n.personality === 'aloof' || n.personality === 'wild') && chance(g, 0.06)) {
    npcBio(n, day, `离开${s.name}，云游四方。`);
    leaveSect(g, n, day, 'leave'); return;
  }
  // 为宗门效力
  const give = n.wealth * 0.03;
  n.wealth -= give; if (!s.isPlayer) s.wealth += give;
  if (chance(g, 0.35)) n.fame += 1;
  if (n.loc !== s.home && s.world === worldOfNpc(n) && chance(g, 0.5)) moveNpc(g, n, s.home);
}
const compatible = (n: NPC, align: string) =>
  align === 'demonic' ? n.personality !== 'righteous' && n.personality !== 'kind'
    : align === 'righteous' ? n.personality !== 'ruthless' || n.evil < 20 : true;

function actCraft(g: GameState, n: NPC, day: number): void {
  if (n.craft > 0) {
    n.wealth += wealthAt(n.realm) * 0.05 * (1 + n.craft * 0.2);
    if (n.craft < Math.min(9, 1 + Math.floor(n.realm / 2.5)) && chance(g, 0.1)) {
      n.craft++;
      if (n.craft >= 5) { n.fame += 2; npcBio(n, day, `技艺精进，已是${n.craft}品宗师。`); }
    }
    if (n.path === 'alchemy') { npcTrade(g, n.loc, 'herb', 0.02); npcTrade(g, n.loc, 'pill', -0.03); }
    else if (n.path === 'forge') npcTrade(g, n.loc, 'ore', 0.03);
    else if (n.path === 'formation') npcTrade(g, n.loc, 'array', -0.03);
    else npcTrade(g, n.loc, 'talisman', -0.03);
    stat(g, 'craft');
    return;
  }
  const cost = wealthAt(n.realm) * 0.1;
  if (n.wealth > cost * 2) {
    n.wealth -= cost; n.prog = Math.min(1, n.prog + 0.03);
    npcTrade(g, n.loc, 'pill', 0.03);
    stat(g, 'buy');
  } else {
    // 手头紧：变卖所得
    n.wealth += cost * 0.5;
    npcTrade(g, n.loc, chance(g, 0.5) ? 'herb' : 'core', -0.02);
  }
}

function actTravel(g: GameState, n: NPC, day: number): void {
  const here = REGION[n.loc], world = here.world, lv = lvOfNpc(n);
  const s = n.sect ? g.world.sects[n.sect] : undefined;
  if (s && s.alive && s.world === world && n.loc !== s.home && chance(g, 0.6)) { moveNpc(g, n, s.home); return; }
  // 跨界：境界足够者前往上界寻求机缘
  const nw = world + 1;
  if (nw < WORLDS.length && n.realm >= WORLDS[nw].enterRealm && (!s || s.leader !== n.id)
    && (n.goal === 'power' || n.goal === 'dao' || n.goal === 'freedom' || n.goal === 'revenge')
    && chance(g, 0.07) && roomIn(g, nw)) {
    ascend(g, n, nw, day); return;
  }
  const opts = here.links.map(l => REGION[l.to]).filter(r => r && r.world === world && r.danger <= lv + 8);
  if (opts.length) moveNpc(g, n, pick(g, opts).id);
}

function actEvil(g: GameState, n: NPC, day: number): void {
  const pa = npcPower(n), where = REGION[n.loc].name;
  const before = n.evil;
  const c = others(g, n, o => npcPower(o) < pa * 0.6 && (!o.sect || o.sect !== n.sect) && o.id !== n.spouse && o.id !== n.master && !n.disciples.includes(o.id));
  if (!c.length) {
    n.evil += ri(g, 2, 6); n.wealth += wealthAt(n.realm) * 0.04;
  } else {
    const v = pick(g, c);
    if (chance(g, 0.25)) {
      n.wealth += v.wealth * 0.6; n.evil += ri(g, 10, 25);
      stat(g, 'murder');
      killNpc(g, v, `在${where}遭${n.name}劫杀`, n.id);
    } else {
      const take = v.wealth * 0.3;
      v.wealth -= take; n.wealth += take; n.evil += 5;
      setRel(v, n.id, -70);
      if (REVENGE_P[v.personality] > 1 && chance(g, 0.3)) { v.foe = n.id; v.goal = 'revenge'; stat(g, 'vow'); }
      npcBio(v, day, `在${where}被${n.name}劫掠。`);
    }
  }
  if (before < 60 && n.evil >= 60) {
    npcBio(n, day, '恶名昭彰，被正道列入通缉榜。');
    note(g, { kind: 'wanted', npc: n.id, text: `${full(g, n)}作恶多端，被正道各宗联名通缉。` }, 0.4);
  }
}

function actJustice(g: GameState, n: NPC, day: number): void {
  const pa = npcPower(n), where = REGION[n.loc].name;
  const c = others(g, n, o => o.evil >= 40 && npcPower(o) < pa * 1.5 && o.sect !== n.sect);
  if (!c.length) { n.fame += chance(g, 0.2) ? 1 : 0; return; }
  const t = pick(g, c);
  stat(g, 'justice');
  if (chance(g, winP(pa, npcPower(t)))) {
    n.fame += 4 + Math.floor(t.evil / 12);
    if (chance(g, 0.6)) {
      note(g, { kind: 'justice', npc: n.id, text: `${full(g, n)}于${where}诛杀恶徒${t.name}。`, major: t.evil >= 100 }, 0.4);
      killNpc(g, t, `在${where}被${n.name}替天行道所诛`, n.id);
    } else { hurt(g, t, day, 60, 300); addRel(n, t, -40); }
  } else if (chance(g, 0.2)) killNpc(g, n, `在${where}追剿恶徒${t.name}时不敌身亡`, t.id);
  else hurt(g, n, day, 30, 200);
}

function actRevenge(g: GameState, n: NPC, day: number): void {
  const foe = getNpc(g, n.foe);
  if (!foe || !foe.alive) {
    n.foe = undefined; if (n.goal === 'revenge') n.goal = 'dao';
    npcBio(n, day, foe ? `仇人${foe.name}已死，执念渐消。` : '仇人已不在人世，执念渐消。');
    return;
  }
  const pa = npcPower(n) * 1.25, pb = npcPower(foe);
  const bold = n.personality === 'wild' || n.personality === 'ruthless' || n.personality === 'proud';
  if (pa < pb * (bold ? 0.45 : 0.7) && !chance(g, 0.08)) { n.prog = Math.min(1, n.prog + 0.03); return; } // 隐忍苦修
  const fw = worldOfNpc(foe), mw = worldOfNpc(n);
  if (fw !== mw) {
    // 上界之人不得擅自下界；下界之人境界不够也上不去
    if (fw < mw || n.realm < WORLDS[fw].enterRealm || !roomIn(g, fw)) { n.prog = Math.min(1, n.prog + 0.03); return; }
    const s = n.sect ? g.world.sects[n.sect] : undefined;
    if (s && s.world !== fw) leaveSect(g, n, day, 'leave');
  }
  moveNpc(g, n, foe.loc);
  const where = REGION[foe.loc].name;
  stat(g, 'revenge');
  if (chance(g, winP(pa, pb))) {
    if (chance(g, 0.75)) {
      n.fame += 3; n.foe = undefined; if (n.goal === 'revenge') n.goal = 'dao';
      npcBio(n, day, `于${where}手刃仇人${foe.name}，大仇得报。`);
      note(g, { kind: 'revenge', npc: n.id, text: `${full(g, n)}追至${where}，手刃仇人${full(g, foe)}，大仇得报。`, major: n.fame + foe.fame >= 100 }, 1);
      killNpc(g, foe, `在${where}被${n.name}寻仇所杀`, n.id);
    } else {
      hurt(g, foe, day, 60, 300);
      npcBio(n, day, `于${where}重创仇人${foe.name}，被其遁走。`);
    }
  } else if (chance(g, 0.45)) {
    note(g, { kind: 'revenge', npc: n.id, text: `${full(g, n)}向${full(g, foe)}寻仇，反殒命于${where}。` }, 1);
    killNpc(g, n, `向${foe.name}寻仇不成，殒命${where}`, foe.id);
  } else {
    hurt(g, n, day, 60, 300);
    npcBio(n, day, `向${foe.name}寻仇失手，负伤而走。`);
  }
}

// ───────────────────────── 单个 NPC 的统计式结算 ─────────────────────────
/** 模拟间隔：玩家所在地区 / 同一世界 / 其他世界 */
export function tierOf(g: GameState, n: NPC): number {
  const loc = g.player?.loc;
  const T = CFG.world.tier;
  if (!loc || !REGION[loc]) return T[1];
  if (n.loc === loc) return T[0];
  return REGION[loc].world === worldOfNpc(n) ? T[1] : T[2];
}

/** 以累计经过的天数做一次结算 */
export function stepNpc(g: GameState, n0: NPC, day: number): void {
  stepNpc0(g, n0, day);
  if (TOUCHED.size) { for (const x of TOUCHED) trimRel(x); TOUCHED.clear(); }
}
function stepNpc0(g: GameState, n0: NPC, day: number): void {
  const n = n0 as SimNPC;
  const e = Math.max(1, day - (n.last ?? n.next - CFG.world.tier[1]));
  n.last = day;
  const years = e / DAYS_YEAR;
  if (!REGION[n.loc]) n.loc = WORLD_HUB[0];
  const ageY = (day - n.born) / DAYS_YEAR;
  let life = npcLifespan(n);
  // 大限将至：有钱的会求购延寿丹
  if (ageY > life * 0.9 && n.lifeBonus < REALMS[n.realm].life * 0.09 && n.wealth > wealthAt(n.realm) * 1.5) {
    n.wealth -= wealthAt(n.realm);
    n.lifeBonus += Math.max(1, Math.round(REALMS[n.realm].life * 0.03));
    npcTrade(g, n.loc, 'pill', 0.05);
    life = npcLifespan(n);
  }
  // 财富：收入（境界、技艺、宗门供奉）与开销（修炼资源）趋于平衡，不会无限膨胀
  const s = n.sect ? g.world.sects[n.sect] : undefined;
  let wm = 1 + 0.15 * n.craft + (s && s.alive ? 0.08 * n.rank + (s.kind === 'merchant' ? 0.4 : 0) : 0);
  if (n.personality === 'greedy' || n.goal === 'wealth') wm += 0.4;
  const target = wealthAt(n.realm) * wm * (ageY < 12 ? 0.1 : 1);
  n.wealth += (target - n.wealth) * (1 - Math.exp(-e / 1800));
  // 恶名：魔道中人日积月累，其余缓慢淡去
  const demonic = n.path === 'demon' || (s?.align === 'demonic' && n.personality === 'ruthless');
  n.evil = clamp(n.evil + (demonic ? 0.8 : -0.6) * Math.min(years, 40), 0, demonic ? 80 + n.kills * 5 : 300);
  // 修炼
  if (ageY >= 6) {
    const cap = WORLDS[worldOfNpc(n)].capRealm;
    let budget = e * cultRate(g, n, day);
    if (n.realm > cap) budget = 0;
    for (let i = 0; i < 40 && budget > 0; i++) {
      const need = REALMS[n.realm].needDays;
      const remain = (1 - n.prog) * need;
      if (budget < remain) { n.prog += budget / need; break; }
      budget -= Math.max(0, remain);
      const r = advance(g, n, day);
      if (r < 0) return;
      if (r === 0) break;
    }
  }
  // 寿元
  if ((day - n.born) / DAYS_YEAR >= npcLifespan(n)) { killNpc(g, n, '寿元耗尽，坐化'); return; }
  // 行动
  if (ageY >= 12) {
    const lam = years * 1.2 * tempo(n);
    let k = lam >= 1 ? Math.min(4, Math.floor(lam) + (chance(g, lam % 1) ? 1 : 0)) : chance(g, 1 - Math.exp(-lam)) ? 1 : 0;
    while (k-- > 0 && n.alive) {
      const a = pickAct(g, n);
      switch (a) {
        case 'seclude': n.prog = Math.min(1, n.prog + rf(g, 0.01, 0.05)); break;
        case 'adventure': actAdventure(g, n, day); break;
        case 'duel': actDuel(g, n, day); break;
        case 'social': actSocial(g, n, day); break;
        case 'sect': actSect(g, n, day); break;
        case 'craft': actCraft(g, n, day); break;
        case 'travel': actTravel(g, n, day); break;
        case 'evil': actEvil(g, n, day); break;
        case 'justice': actJustice(g, n, day); break;
        case 'revenge': actRevenge(g, n, day); break;
      }
    }
    if (!n.alive) return;
  }
  // 跨界大战：身在战场的修士难免卷入
  const war = eventAt(g, ['world_war'], worldOfNpc(n));
  if (war && n.realm >= WORLDS[worldOfNpc(n)].enterRealm && n.personality !== 'cautious') {
    const span = Math.min(years, Math.max(0.1, (war.until - war.start) / DAYS_YEAR));
    if (chance(g, 1 - Math.exp(-span * 0.012 * surv(n)))) {
      war.data = war.data ?? {};
      war.data.dead = (Number(war.data.dead) || 0) + 1;
      killNpc(g, n, `战死于${war.name}`);
      return;
    }
    if (chance(g, 0.15)) n.fame += 2;
  }
  // 与玩家的交情随性情缓慢变化
  const pr = g.player?.rel?.[n.id];
  if (pr) driftPlayerRel(n, pr, years);
  n.wealth = Math.max(0, Math.round(n.wealth));
  n.prog = clamp(n.prog, 0, 1);
  n.fame = clamp(Math.round(n.fame), 0, 9999);
  n.next = slot(day + tierOf(g, n));
}
function driftPlayerRel(n: NPC, r: Relation, years: number): void {
  const y = Math.min(years, 50);
  const close = r.tags?.some(t => t === 'daolv' || t === 'master' || t === 'disciple' || t === 'sworn' || t === 'friend');
  if (close) { if (n.personality === 'loyal' || n.personality === 'kind') r.favor = clamp(r.favor + y, -100, 100); }
  else if (r.favor > 0) r.favor = Math.max(0, r.favor - 2 * y);
  else if (r.favor < 0) r.favor = Math.min(0, r.favor + (n.personality === 'kind' ? 3 : 1) * y);
  const forgive = n.personality === 'kind' ? 4 : n.personality === 'cautious' || n.personality === 'aloof' ? 2
    : n.personality === 'ruthless' || n.personality === 'proud' || n.personality === 'scheming' ? 0 : 1;
  r.grudge = clamp(r.grudge - forgive * y, 0, 100);
  if (n.personality === 'loyal' && r.favor > 30) r.trust = clamp(r.trust + y, -100, 100);
  r.favor = Math.round(r.favor * 10) / 10; r.grudge = Math.round(r.grudge * 10) / 10; r.trust = Math.round(r.trust * 10) / 10;
}

// ───────────────────────── 人口：新生与清理 ─────────────────────────
/** 让各界人口维持在目标附近：空缺越大补得越快 */
export function maintainPopulation(g: GameState, day: number, elapsed: number): void {
  const pop = CFG.world.pop;
  const counts = pop.map((_, w) => worldPop(g, w));
  const p = 1 - Math.exp(-elapsed / 540);
  for (let w = 0; w < pop.length; w++) {
    const floor = Math.ceil(pop[w] * 0.85);
    let need = 0;
    for (let c = counts[w]; c < pop[w]; c++) if (c < floor || chance(g, p)) need++;
    for (let i = 0; i < need; i++) { spawnYoung(g, w); stat(g, 'birth'); }
  }
}
const KEEP_PLAIN = 300, KEEP_NOTABLE = 500;
/** 已故者只保留有限数量：有名望者留作传记，其余按去世先后清理 */
export function purgeDead(g: GameState): void {
  const w = g.world;
  const plain: NPC[] = [], notable: NPC[] = [];
  for (const k in w.npcs) {
    const n = w.npcs[k] as SimNPC;
    if (n.alive) continue;
    if (n.known || n.tag || g.player?.rel?.[n.id]) continue;
    if (n.nb || n.fame >= 30 || n.rank >= 6) notable.push(n); else plain.push(n);
  }
  const cut = (list: NPC[], keep: number) => {
    if (list.length <= keep + 40) return;
    list.sort((a, b) => (a.died ?? 0) - (b.died ?? 0) || a.id - b.id);
    for (let i = 0; i < list.length - keep; i++) delete w.npcs[list[i].id];
  };
  cut(plain, KEEP_PLAIN); cut(notable, KEEP_NOTABLE);
}
/** 清掉指向已消失之人的关系（偶尔做一次即可） */
export function pruneRefs(g: GameState): void {
  const npcs = g.world.npcs, sim = simOf(g);
  // 死的人不多时不必劳师动众
  if ((g.world.dead || 0) - (sim.purged ?? 0) < 60) return;
  sim.purged = g.world.dead || 0;
  purgeDead(g);
  for (const n of aliveNpcs(g)) {
    for (const k in n.rel) if (!npcs[k] || !npcs[k].alive) delete n.rel[k];
    if (n.disciples.length) n.disciples = n.disciples.filter(id => npcs[id]);
    if (n.spouse !== undefined && !npcs[n.spouse]?.alive) n.spouse = undefined;
    if (n.sworn?.length) n.sworn = n.sworn.filter(id => npcs[id]?.alive);
  }
}

// ───────────────────────── 稀有事件用的生成器 ─────────────────────────
/** 天才诞生：年少、天资卓绝、身怀特殊体质 */
export function spawnGenius(g: GameState, world: number): NPC {
  const n = spawnYoung(g, world, { talent: ri(g, 90, 100) });
  n.physique = rollPhysique(g, 3) ?? n.physique;
  n.fame += 10;
  npcBio(n, curDay(g), `年少成名，身具${n.physique ? PHYSIQUE[n.physique].name : '绝世之资'}，被誉为一代天骄。`);
  return n;
}
/** 隐世高人出山 */
export function spawnHiddenMaster(g: GameState, world: number): NPC {
  // 不高于本界现有的最强者，免得凭空多出一位镇压一界的人物
  let top = 0;
  for (const x of aliveNpcs(g)) if (worldOfNpc(x) === world && x.realm > top) top = x.realm;
  const cap = Math.min(WORLDS[world].capRealm - 1, top);
  const n = spawnNpc(g, { world, realm: Math.max(0, cap - ri(g, 0, 1)), talent: ri(g, 70, 95), tag: 'hidden' });
  n.fame += 15; n.gear = Math.max(n.gear, 1.4);
  npcBio(n, curDay(g), '隐居多年，一朝出山，震动四方。');
  return n;
}
