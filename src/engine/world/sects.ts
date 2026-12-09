// 宗门势力：收入与开销、招收与晋升、营建、外交、战争、覆灭与传承、宗门大比。
import type { GameState, NPC, SectBuilding, SectDef, SectState } from '../../core/types';
import { REGION, REGIONS } from '../../data/regions';
import { SECT, SECTS } from '../../data/sects';
import { WORLDS, RANK_NAMES, powerAt, wealthAt, lvOf } from '../../data/realms';
import { genSectName } from '../../data/names';
import { ri, rf, chance, pick, wpick, gauss, clamp } from '../../core/rng';
import { simOf, stat, curDay, aliveNpcs, moveNpc, note, addHistory, npcBio } from './history';
import { killNpc, npcAge, npcLifespan, npcPower, spawnNpc, worldOfNpc } from './npc';
import { startEvent } from './events';

const BUILDINGS: SectBuilding[] = ['library', 'alchemy', 'forge', 'dorm', 'garden', 'mine', 'qi', 'ward', 'arena', 'beast', 'vault'];
const KIND_BUILD: Partial<Record<SectDef['kind'], SectBuilding>> = {
  sword: 'arena', alchemy: 'alchemy', beast: 'beast', formation: 'ward', forge: 'forge', holy: 'library', clan: 'library',
  merchant: 'vault', buddha: 'qi', demon: 'arena', body: 'arena', talisman: 'library', soul: 'qi', alliance: 'dorm',
};
const TOURNEY_GAP = 1800;
/** 一个宗门最多实际掌控的地盘数，多出的守不住 */
const MAX_TERRITORY = 5;
const CONTEST: string[][] = WORLDS.map(w => REGIONS.filter(r => r.world === w.id && r.tags?.includes('contest')).map(r => r.id));
const isContest = (id: string) => !!REGION[id]?.tags?.includes('contest');

// ───────────────────────── 查询 ─────────────────────────
/** 按与宗主的境界差定职位：0 杂役 … 7 太上长老（8 宗主另行指定） */
export function rankFor(realm: number, leaderRealm: number, age: number, life: number): number {
  const d = leaderRealm - realm;
  if (d <= 0) return 7;
  if (d === 1) return 6;
  if (d === 2) return age < life * 0.25 ? 4 : 5;
  if (d === 3) return 3;
  if (d === 4) return 2;
  return d === 5 ? 1 : 0;
}
/** 宗门的在世具名成员 */
export function sectMembers(g: GameState, sectId: string): NPC[] {
  const out: NPC[] = [];
  for (const n of aliveNpcs(g)) if (n.sect === sectId && n.alive) out.push(n);
  return out;
}
const buildMul = (s: SectState) => 1 + 0.03 * (s.b.arena ?? 0) + 0.02 * (s.b.forge ?? 0) + 0.02 * (s.b.beast ?? 0) + 0.01 * (s.b.library ?? 0);
/** 普通弟子的典型境界：比本界门槛低几个大境界 */
const massRealm = (world: number) => (world === 0 ? 1 : Math.max(1, WORLDS[world].enterRealm - (world >= 2 ? 4 : 1)));
/** 越往上界，能收到的门人越少 */
const MASS_FACTOR = [1, 1, 0.6, 0.4, 0.2, 0.12, 0.08, 0.05];
const massUnit = (world: number) => powerAt(massRealm(world), 0) * 0.5;
function powerOf(s: SectState, members: NPC[]): number {
  let p = 0;
  for (const m of members) p += npcPower(m);
  return Math.max(1, Math.round(p * buildMul(s) + Math.max(0, s.mass) * massUnit(s.world)));
}
/** 宗门综合实力：具名成员战力（受演武场等加成）+ 普通弟子 */
export function sectPower(g: GameState, s: SectState): number { return powerOf(s, sectMembers(g, s.id)); }
const scaleOf = (world: number) => wealthAt(Math.max(1, WORLDS[world].capRealm - 1)) * 12;
/** 宗门的经济体量：与门人的身家相称（具名成员 + 普通弟子） */
function econScale(s: SectState, members: NPC[]): number {
  let v = Math.max(0, s.mass) * wealthAt(massRealm(s.world)) * 0.3;
  for (const m of members) v += wealthAt(m.realm);
  return Math.max(wealthAt(1) * 20, v * 0.4);
}
const aliveSects = (g: GameState, world?: number) =>
  Object.values(g.world.sects).filter(s => s.alive && (world === undefined || s.world === world));

const BASE_REL = new Map<string, Map<string, number>>();
function baseRel(a: SectState, b: SectState): number {
  let m = BASE_REL.get(a.id);
  if (!m) { m = new Map(); BASE_REL.set(a.id, m); }
  const key = b.id + b.align + a.align;
  let v = m.get(key);
  if (v === undefined) { v = baseRel0(a, b); m.set(key, v); }
  return v;
}
function baseRel0(a: SectState, b: SectState): number {
  let r = 0;
  if ((a.align === 'righteous' && b.align === 'demonic') || (a.align === 'demonic' && b.align === 'righteous')) r = -60;
  else if (a.align === 'righteous' && b.align === 'righteous') r = 25;
  else if (a.align === 'demonic' && b.align === 'demonic') r = -10;
  else r = 5;
  const ha = REGION[a.home], hb = REGION[b.home];
  if (ha && hb && (ha.links.some(l => l.to === b.home) || ha.links.some(l => hb.links.some(k => k.to === l.to)))) r -= 15;
  return r;
}

// ───────────────────────── 开局 ─────────────────────────
/** 建立全部既定宗门的状态（成员由 create.ts 填充） */
export function initSects(g: GameState): void {
  const w = g.world;
  w.sects = {};
  for (const d of SECTS) {
    const b: Partial<Record<SectBuilding, number>> = {};
    for (const k of BUILDINGS) b[k] = clamp(Math.round((d.power / 100) * 6 + rf(g, -1.2, 1.2)), 0, 9);
    const fav = KIND_BUILD[d.kind];
    if (fav) b[fav] = clamp((b[fav] ?? 0) + 2, 0, 9);
    w.sects[d.id] = {
      id: d.id, name: d.name, def: d.id, kind: d.kind, align: d.align, world: d.world, home: d.home,
      leader: 0, mass: Math.round(d.power * 6 * rf(g, 0.8, 1.2)),
      wealth: Math.round(scaleOf(d.world) * (0.5 + d.power / 60)), prestige: d.power, power: 1,
      b, territory: [d.home], rel: {}, allies: [], alive: true, founded: g.day - ri(g, 300, 3000) * 360,
    };
    if (w.regions[d.home]) w.regions[d.home].owner = d.id;
  }
  // 强者先挑：就近占据无主的资源地
  const order = SECTS.slice().sort((a, b) => b.power - a.power);
  for (const d of order) {
    const s = w.sects[d.id];
    let quota = d.power >= 70 ? 2 : d.power >= 40 ? 1 : chance(g, 0.5) ? 1 : 0;
    for (const l of REGION[d.home].links) {
      const r = REGION[l.to];
      if (quota <= 0) break;
      if (!r || r.world !== d.world || r.sect || w.regions[r.id]?.owner) continue;
      if (!['mine', 'mountain', 'forest', 'island', 'cave'].includes(r.type)) continue;
      s.territory.push(r.id); w.regions[r.id].owner = s.id; quota--;
    }
  }
  const list = Object.values(w.sects);
  for (const a of list) for (const b of list) {
    if (a === b || a.world !== b.world) continue;
    if (a.rel[b.id] === undefined) { const r = clamp(Math.round(baseRel(a, b) + rf(g, -10, 10)), -100, 100); a.rel[b.id] = r; b.rel[a.id] = r; }
  }
}

// ───────────────────────── 成员进出与传承 ─────────────────────────
export function joinSect(g: GameState, n: NPC, s: SectState, day: number, quiet = false): void {
  if (!s.alive) return;
  if (n.sect && n.sect !== s.id) leaveSect(g, n, day, 'leave');
  const lead = g.world.npcs[s.leader];
  n.sect = s.id;
  n.rank = Math.min(6, rankFor(n.realm, lead?.realm ?? n.realm + 2, npcAge(n, day), npcLifespan(n)));
  if (!quiet) npcBio(n, day, `拜入${s.name}，为${RANK_NAMES[n.rank]}。`);
  if (worldOfNpc(n) === s.world && chance(g, 0.7)) moveNpc(g, n, s.home);
  stat(g, 'join');
}
export function leaveSect(g: GameState, n: NPC, day: number, why: 'leave' | 'ascend' | 'betray' | 'found'): void {
  const s = n.sect ? g.world.sects[n.sect] : undefined;
  const wasLeader = !!s && s.leader === n.id;
  n.sect = undefined; n.rank = 0;
  if (s && wasLeader && s.alive) leaderGone(g, s, n, why === 'ascend' ? 'ascend' : 'leave');
}
/** 宗主之位出缺：最强者继任；无人可继则从弟子中另立，或就此解散 */
export function leaderGone(g: GameState, s: SectState, old: NPC | undefined, why: 'death' | 'ascend' | 'leave' | 'lost'): void {
  if (!s.alive || s.isPlayer) return;
  const day = curDay(g);
  const c = sectMembers(g, s.id).filter(m => m !== old);
  const how = why === 'death' ? '陨落' : why === 'ascend' ? '飞升上界' : why === 'leave' ? '挂印而去' : '不知所踪';
  const oldName = old ? `宗主${old.name}${how}` : '宗主之位空悬';
  let next: NPC | undefined;
  if (c.length) {
    next = c[0];
    let best = -1;
    for (const m of c) { const v = npcPower(m) * (1 + m.rank / 10); if (v > best) { best = v; next = m; } }
  } else if (s.def || s.mass >= 20) {
    const d = s.def ? SECT[s.def] : undefined;
    const realm = Math.max(WORLDS[s.world].enterRealm, (d?.leaderRealm ?? old?.realm ?? WORLDS[s.world].capRealm) - 2);
    next = spawnNpc(g, { sect: s.id, realm: Math.min(realm, WORLDS[s.world].capRealm), talent: ri(g, 55, 85) });
    s.mass = Math.max(0, s.mass - 1);
    npcBio(next, day, `本是${s.name}籍籍无名的弟子，危难之际挺身而出。`);
  }
  if (!next) {
    destroySect(g, s, undefined, day);
    return;
  }
  s.leader = next.id; next.rank = 8; next.fame += 6 + Math.round(s.prestige / 10);
  if (worldOfNpc(next) === s.world) moveNpc(g, next, s.home);
  npcBio(next, day, `继任${s.name}宗主。`);
  stat(g, 'succession');
  note(g, { kind: 'succession', sect: s.id, npc: next.id, major: s.prestige >= 50, text: `${s.name}${oldName}，${next.name}继任宗主。` }, 0.5);
}

const FOUND_KIND: Partial<Record<NPC['path'], SectDef['kind']>> = {
  sword: 'sword', alchemy: 'alchemy', beast: 'beast', formation: 'formation', demon: 'demon', poison: 'demon', body: 'body',
  talisman: 'talisman', forge: 'forge', soul: 'soul', buddha: 'buddha', spell: 'alliance',
};
const SECT_LIMIT = WORLDS.map(w => SECTS.filter(d => d.world === w.id).length + (w.id <= 1 ? 3 : 2));
const sectLimit = (world: number) => SECT_LIMIT[world] ?? 2;
function freeHome(g: GameState, n: NPC): string | undefined {
  const world = worldOfNpc(n), lv = lvOf(n.realm, n.stage);
  const list = REGIONS.filter(r => {
    if (r.world !== world || g.world.regions[r.id]?.owner) return false;
    if (r.sect && g.world.sects[r.sect]?.alive) return false;
    if (['city', 'town', 'road', 'rift'].includes(r.type) && !r.sect) return false;
    return r.danger <= lv + 8;
  });
  if (!list.length) return undefined;
  // 覆灭宗门留下的山门最抢手
  return wpick(g, list, r => (r.sect ? 4 : 1) * r.qi).id;
}
/** 金丹以上、家底丰厚、所在世界尚有立足之地者可开宗立派 */
export function canFoundSect(g: GameState, n: NPC): boolean {
  if (!n.alive || n.realm < 6 || n.wealth < wealthAt(n.realm) * 1.3) return false;
  const cur = n.sect ? g.world.sects[n.sect] : undefined;
  if (cur && cur.alive && cur.leader === n.id) return false;
  const world = worldOfNpc(n);
  let cnt = 0;
  for (const id in g.world.sects) { const s = g.world.sects[id]; if (s.alive && s.world === world) cnt++; }
  if (cnt >= sectLimit(world)) return false;
  return REGIONS.some(r => r.world === world && !g.world.regions[r.id]?.owner && !(r.sect && g.world.sects[r.sect]?.alive)
    && !(['city', 'town', 'road', 'rift'].includes(r.type) && !r.sect) && r.danger <= lvOf(n.realm, n.stage) + 8);
}
export function foundSect(g: GameState, n: NPC, day: number, viaEvent = false): SectState | undefined {
  const w = g.world, sim = simOf(g);
  const home = freeHome(g, n);
  if (!home) return undefined;
  if (n.sect) leaveSect(g, n, day, 'found');
  let name = genSectName(g);
  for (let i = 0; i < 6 && Object.values(w.sects).some(s => s.name === name); i++) name = genSectName(g);
  let id = `ns${sim.nextSect++}`;
  while (w.sects[id]) id = `ns${sim.nextSect++}`;
  const align = n.personality === 'ruthless' || n.personality === 'scheming' || n.path === 'demon' ? 'demonic'
    : n.personality === 'righteous' || n.personality === 'kind' || n.personality === 'loyal' ? 'righteous' : 'neutral';
  const invest = n.wealth * 0.6;
  n.wealth -= invest;
  const s: SectState = {
    id, name, kind: FOUND_KIND[n.path] ?? 'clan', align, world: REGION[home].world, home,
    leader: n.id, mass: Math.round(ri(g, 10, 30) * (MASS_FACTOR[REGION[home].world] ?? 1)), wealth: Math.round(invest), prestige: clamp(8 + Math.round(n.fame / 5), 5, 40), power: 1,
    b: { dorm: 1, qi: 1 }, territory: [home], rel: {}, allies: [], alive: true, founded: day,
  };
  w.sects[id] = s;
  w.regions[home].owner = id;
  for (const o of aliveSects(g, s.world)) {
    if (o === s) continue;
    const r = clamp(Math.round(baseRel(s, o) + rf(g, -10, 10)), -100, 100);
    s.rel[o.id] = r; o.rel[s.id] = r;
  }
  n.sect = id; n.rank = 8; n.fame += 12;
  moveNpc(g, n, home);
  npcBio(n, day, `于${REGION[home].name}开宗立派，创立${name}。`);
  // 弟子、道侣、结义手足随之入门
  const kin = [...n.disciples, ...(n.sworn ?? []), ...(n.spouse !== undefined ? [n.spouse] : [])];
  for (const k of kin) {
    const m = w.npcs[k];
    if (!m || !m.alive || worldOfNpc(m) !== s.world) continue;
    const ms = m.sect ? w.sects[m.sect] : undefined;
    if (ms && ms.alive && ms.leader === m.id) continue;
    joinSect(g, m, s, day);
  }
  stat(g, 'sect_found');
  addHistory(g, {
    day, kind: 'sect_found', sect: id, npc: n.id, major: true,
    text: `新势力崛起：${n.name}于${WORLDS[s.world].name}${REGION[home].name}开宗立派，创立「${name}」。`,
  });
  if (!viaEvent) startEvent(g, 'new_power', { sect: id, quiet: true });
  return s;
}

/** 宗门覆灭：成员星散或并入胜者，领地易主 */
export function destroySect(g: GameState, L: SectState, W: SectState | undefined, day: number): void {
  if (!L.alive) return;
  const w = g.world;
  const members = sectMembers(g, L.id);
  const lead = w.npcs[L.leader];
  L.alive = false; L.fallen = day; L.war = undefined;
  const victor = W ? w.npcs[W.leader] : undefined;
  for (const m of members) {
    m.sect = undefined; m.rank = 0;
    if (!W) { npcBio(m, day, `${L.name}解散，从此浪迹天涯。`); continue; }
    if (m === lead && chance(g, 0.6)) { killNpc(g, m, `${L.name}山门被破，力战而亡`, victor?.alive ? victor.id : undefined); continue; }
    const u = chance(g, 0.12) ? 0 : chance(g, 0.4) ? 1 : 2;
    if (u === 0) killNpc(g, m, `死于${L.name}覆灭之战`, victor?.alive ? victor.id : undefined);
    else if (u === 1 && !(W.align === 'demonic' && (m.personality === 'righteous' || m.personality === 'kind'))) {
      joinSect(g, m, W, day, true); m.rank = Math.min(m.rank, 3);
      npcBio(m, day, `${L.name}覆灭，归降${W.name}。`);
    } else npcBio(m, day, `${L.name}覆灭，沦为散修。`);
  }
  for (const r of L.territory) {
    if (!w.regions[r]) continue;
    if (W && W.territory.length < MAX_TERRITORY) { w.regions[r].owner = W.id; if (!W.territory.includes(r)) W.territory.push(r); } else delete w.regions[r].owner;
  }
  if (W) { W.mass += Math.round(L.mass * 0.3); W.wealth += Math.round(L.wealth * 0.5); W.prestige = clamp(W.prestige + 8, 0, 100); }
  L.mass = 0; L.wealth = Math.round(L.wealth * (W ? 0 : 0.2)); L.territory = [];
  for (const o of Object.values(w.sects)) {
    if (o === L) continue;
    delete o.rel[L.id];
    o.allies = o.allies.filter(x => x !== L.id);
    if (o.war?.foe === L.id) o.war = undefined;
  }
  stat(g, 'sect_fall');
  if (W) {
    addHistory(g, { day, kind: 'sect_fall', sect: L.id, major: true, text: `宗门覆灭：${L.name}被${W.name}攻破山门，传承断绝，门人星散。` });
    startEvent(g, 'sect_fall', { region: L.home, sect: L.id, quiet: true });
  } else {
    note(g, { day, kind: 'sect_fall', sect: L.id, major: L.prestige >= 40, text: `${L.name}后继无人，就此解散。` }, 1);
  }
}

/** 残部重建：夺回祖地，另立宗主 */
function reviveSect(g: GameState, s: SectState, day: number): void {
  const w = g.world, d = s.def ? SECT[s.def] : undefined;
  if (!d) return;
  const cur = w.regions[s.home]?.owner, holder = cur ? w.sects[cur] : undefined;
  if (holder && holder.alive) {
    if (holder.home === s.home || holder.isPlayer) return; // 祖地已成他人山门
    holder.territory = holder.territory.filter(x => x !== s.home);
  }
  s.alive = true; delete s.fallen; s.war = undefined;
  s.territory = [s.home]; w.regions[s.home].owner = s.id;
  s.mass = ri(g, 30, 80); s.prestige = Math.max(10, Math.round(d.power / 3));
  s.wealth = Math.round(scaleOf(s.world) * 0.4); s.allies = []; s.rel = {};
  for (const k of BUILDINGS) s.b[k] = Math.max(0, Math.floor((s.b[k] ?? 0) / 2));
  for (const o of aliveSects(g, s.world)) {
    if (o === s) continue;
    const r = clamp(Math.round(baseRel(s, o) + rf(g, -10, 10)), -100, 100);
    s.rel[o.id] = r; o.rel[s.id] = r;
  }
  const cap = WORLDS[s.world].capRealm;
  const lead = spawnNpc(g, { sect: s.id, realm: Math.min(cap, Math.max(WORLDS[s.world].enterRealm, d.leaderRealm - 1)), talent: ri(g, 65, 90) });
  s.leader = lead.id; lead.rank = 8; lead.fame += 15;
  npcBio(lead, day, `收拢${s.name}残部，重立山门，自任宗主。`);
  stat(g, 'sect_revive');
  addHistory(g, { day, kind: 'sect_found', sect: s.id, npc: lead.id, major: true, text: `${s.name}残部在${lead.name}带领下重返${REGION[s.home].name}，重立山门。` });
}

// ───────────────────────── 战争 ─────────────────────────
function declareWar(g: GameState, a: SectState, b: SectState, day: number, why: string): void {
  a.war = { foe: b.id, since: day, score: 0 };
  b.war = { foe: a.id, since: day, score: 0 };
  a.rel[b.id] = b.rel[a.id] = -100;
  a.allies = a.allies.filter(x => x !== b.id); b.allies = b.allies.filter(x => x !== a.id);
  stat(g, 'war');
  addHistory(g, { day, kind: 'war', sect: a.id, major: true, text: `${a.name}向${b.name}宣战：${why}。${WORLDS[a.world].name}战云密布。` });
}
function warPower(g: GameState, s: SectState, by: Map<string, NPC[]>): number {
  let p = powerOf(s, by.get(s.id) ?? []) * (1 + 0.05 * (s.b.ward ?? 0));
  for (const id of s.allies) { const o = g.world.sects[id]; if (o?.alive && !o.war) p += powerOf(o, by.get(id) ?? []) * 0.3; }
  return p;
}
function tickWar(g: GameState, a: SectState, b: SectState, day: number, months: number, by: Map<string, NPC[]>): void {
  const war = a.war!;
  const pa = warPower(g, a, by), pb = warPower(g, b, by);
  const drift = (pa - pb) / (pa + pb);
  const nb = months / 3;
  const battles = Math.min(12, Math.floor(nb) + (chance(g, nb % 1) ? 1 : 0));
  for (let i = 0; i < battles && Math.abs(war.score) < 100; i++) {
    const d = drift * 14 + gauss(g, 0, 8);
    war.score += d;
    const win = d >= 0 ? a : b, lose = d >= 0 ? b : a;
    lose.mass = Math.max(0, Math.round(lose.mass * 0.96)); win.mass = Math.max(0, Math.round(win.mass * 0.98));
    lose.wealth *= 0.97; win.wealth *= 0.985;
    if (chance(g, 0.14)) {
      const lm = (by.get(lose.id) ?? []).filter(m => m.alive && m.sect === lose.id && (m.id !== lose.leader || chance(g, 0.15)));
      const wm = (by.get(win.id) ?? []).filter(m => m.alive && m.sect === win.id);
      if (lm.length && wm.length) {
        const v = wpick(g, lm, m => 1 / (1 + m.realm / 4)), k = wpick(g, wm, m => npcPower(m));
        k.fame += 2;
        killNpc(g, v, `战死于${a.name}与${b.name}之战`, k.id);
        stat(g, 'war_dead');
      }
    }
  }
  if (a.war) a.war.score = clamp(war.score, -100, 100);
  if (b.war) b.war.score = -clamp(war.score, -100, 100);
  if (!a.alive || !b.alive) return;
  const years = (day - war.since) / 360;
  if (Math.abs(war.score) < 100 && years < 25) return;
  // 终局
  a.war = undefined; b.war = undefined;
  if (Math.abs(war.score) < 100) {
    a.rel[b.id] = b.rel[a.id] = -20;
    addHistory(g, { day, kind: 'war_end', sect: a.id, major: true, text: `${a.name}与${b.name}鏖战${Math.round(years)}年，两败俱伤，终于罢兵言和。` });
    return;
  }
  const W = war.score > 0 ? a : b, L = W === a ? b : a;
  const ratio = (W === a ? pa : pb) / Math.max(1, W === a ? pb : pa);
  W.prestige = clamp(W.prestige + 6, 0, 100); L.prestige = clamp(L.prestige - 8, 0, 100);
  const spare = L.territory.filter(r => r !== L.home);
  if (spare.length) {
    const r = spare.find(isContest) ?? pick(g, spare);
    L.territory = L.territory.filter(x => x !== r);
    if (W.territory.length < MAX_TERRITORY) { W.territory.push(r); g.world.regions[r].owner = W.id; } else delete g.world.regions[r].owner;
    a.rel[b.id] = b.rel[a.id] = -25;
    addHistory(g, { day, kind: 'war_end', sect: W.id, major: true, text: `${W.name}击败${L.name}，夺取${REGION[r].name}。` });
    return;
  }
  if (!L.isPlayer && ratio >= 1.4 && chance(g, L.def ? 0.1 : 0.3)) { destroySect(g, L, W, day); return; }
  const tribute = Math.round(L.wealth * 0.3);
  L.wealth -= tribute; W.wealth += tribute;
  a.rel[b.id] = b.rel[a.id] = -20;
  addHistory(g, { day, kind: 'war_end', sect: W.id, major: true, text: `${L.name}战败，向${W.name}纳贡${tribute > 0 ? '求和' : '称臣'}。` });
}

// ───────────────────────── 周期结算 ─────────────────────────
function tourney(g: GameState, day: number, by: Map<string, NPC[]>): void {
  for (let wd = 0; wd < WORLDS.length; wd++) {
    const champs: string[] = [];
    for (const s of aliveSects(g, wd).sort((x, y) => y.prestige - x.prestige)) {
      const young = (by.get(s.id) ?? []).filter(m => m.alive && m.rank <= 4 && npcAge(m, day) < npcLifespan(m) * 0.35);
      if (young.length < 2) continue;
      let best = young[0], bp = 0;
      for (const m of young) { const p = npcPower(m) * rf(g, 0.8, 1.2); if (p > bp) { bp = p; best = m; } }
      best.fame += 3 + (s.b.arena ?? 0);
      npcBio(best, day, `在${s.name}宗门大比中夺魁。`);
      if (champs.length < 3) champs.push(`${s.name}${best.name}`);
    }
    if (champs.length) {
      stat(g, 'tourney');
      note(g, { day, kind: 'tourney', text: `${WORLDS[wd].name}五年一度的宗门大比落幕，${champs.join('、')}等新秀夺魁。` }, 0.3);
    }
  }
}

/** 宗门结算。elapsed 为距上次结算的天数（通常一个月，快进时可达数十年）。 */
export function tickSects(g: GameState, day: number, elapsed: number): void {
  const w = g.world, sim = simOf(g);
  const months = elapsed / 30;
  if (!w.lastSim) w.lastSim = WORLDS.map(() => day - elapsed);
  const by = new Map<string, NPC[]>();
  for (const n of aliveNpcs(g)) {
    if (!n.sect) continue;
    const a = by.get(n.sect); if (a) a.push(n); else by.set(n.sect, [n]);
  }
  const strife = w.era?.id === 'strife' ? 2 : 1;
  // 分层：玩家所在世界每月结算，其余世界每季结算
  const pw = REGION[g.player?.loc ?? '']?.world ?? -1;
  const el: number[] = WORLDS.map((_, i) => {
    const last = w.lastSim[i] ?? day - elapsed;
    return day - last >= (i === pw ? 30 : 90) ? day - last : 0;
  });
  for (const id of Object.keys(w.sects)) {
    const s = w.sects[id];
    if (!s.alive) continue;
    const elapsed = el[s.world];
    if (!(elapsed > 0)) continue;
    const months = elapsed / 30;
    let members = by.get(id) ?? [];
    // 宗主
    if (!s.isPlayer) {
      const lead = w.npcs[s.leader];
      if (!lead || !lead.alive || lead.sect !== id) {
        leaderGone(g, s, undefined, 'lost');
        if (!s.alive) continue;
        members = sectMembers(g, id); by.set(id, members);
      }
    } else s.leader = -1;
    // 财政：领地、矿场、药园、作坊带来收入，弟子与建筑消耗开销，趋于与规模相称的水平
    const scale = econScale(s, members);
    const b = s.b;
    const income = 0.4 + 0.25 * s.territory.length + 0.12 * (b.mine ?? 0) + 0.08 * (b.garden ?? 0)
      + 0.06 * ((b.alchemy ?? 0) + (b.forge ?? 0)) + s.mass / 400;
    const target = scale * income * (0.6 + s.prestige / 100);
    if (s.isPlayer) {
      // 玩家宗门：只结算建筑与方针带来的被动收支，库银如何花由玩家决定
      const tax = clamp(s.policy?.tax ?? 1, 0, 3);
      const capW = target * (2 + (b.vault ?? 0));
      const net = (target / 3600) * elapsed * (0.5 + 0.25 * tax) - s.mass * massUnit(s.world) * 0.0002 * elapsed;
      s.wealth = Math.round(clamp(s.wealth + net, 0, Math.max(s.wealth, capW)));
    } else {
      s.wealth = Math.max(0, Math.round(s.wealth + (target - s.wealth) * (1 - Math.exp(-elapsed / 3600))));
    }
    // 招收弟子
    const capMass = (30 + 40 * (b.dorm ?? 0) + s.prestige * 3) * (MASS_FACTOR[s.world] ?? 1) * (s.policy ? 0.6 + 0.2 * clamp(s.policy.recruit ?? 1, 0, 3) : 1);
    s.mass = Math.max(0, Math.round(s.mass + (capMass - s.mass) * (1 - Math.exp(-elapsed / 1800))));
    // 晋升
    const lead = w.npcs[s.leader];
    let top = lead?.realm ?? 0;
    if (!lead) for (const m of members) top = Math.max(top, m.realm + 1);
    for (const m of members) {
      if (m.id === s.leader) { m.rank = 8; continue; }
      if (m.rank >= 8) m.rank = 7;
      const tr = rankFor(m.realm, top, npcAge(m, day), npcLifespan(m));
      if (tr > m.rank && (m.fame >= m.rank * 3 || chance(g, 0.5))) {
        const old = m.rank;
        m.rank = elapsed >= 720 ? tr : m.rank + 1;
        if (m.rank >= 6 && old < 6) {
          m.fame += 5;
          npcBio(m, day, `晋升为${s.name}${RANK_NAMES[m.rank]}。`);
          stat(g, 'elder');
          note(g, { day, kind: 'promotion', sect: id, npc: m.id, text: `${m.name}晋升为${s.name}${RANK_NAMES[m.rank]}。` }, 0.15);
        }
      }
    }
    s.power = powerOf(s, members);
    if (s.isPlayer) continue;
    // 营建
    for (let i = 0, n = elapsed >= 1800 ? 3 : 1; i < n; i++) {
      if (s.wealth < scale * 0.375) break;
      const k = wpick(g, BUILDINGS, x => (x === KIND_BUILD[s.kind] ? 3 : 1) * ((b[x] ?? 0) < 9 ? 1 : 0));
      const lv = b[k] ?? 0;
      const cost = scale * 0.25 * Math.pow(lv + 1, 1.4);
      if (lv < 9 && s.wealth > cost * 1.5 && chance(g, 1 - Math.exp(-months / 12))) {
        s.wealth -= cost; b[k] = lv + 1;
        stat(g, 'build');
      }
    }
  }
  // 声望随实力消长
  const perWorld: SectState[][] = WORLDS.map(() => []);
  for (const id in w.sects) { const s = w.sects[id]; if (s.alive) perWorld[s.world].push(s); }
  for (let wd = 0; wd < WORLDS.length; wd++) {
    const list = perWorld[wd];
    const elapsed = el[wd];
    if (!list.length || !(elapsed > 0)) continue;
    const months = elapsed / 30;
    let maxP = 1;
    for (const s of list) maxP = Math.max(maxP, s.power);
    for (const s of list) {
      const t = clamp(100 * Math.sqrt(s.power / maxP), 5, 100);
      s.prestige = Math.round(clamp(s.prestige + (t - s.prestige) * (1 - Math.exp(-elapsed / 5400)), 0, 100) * 10) / 10;
    }
    // 外交
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], c = list[j];
      if (!a.alive || !c.alive) continue;
      if (a.war && a.war.foe === c.id) { tickWar(g, a, c, day, months, by); continue; }
      const base = baseRel(a, c);
      let r = a.rel[c.id] ?? base;
      r += (base - r) * (1 - Math.exp(-elapsed / 7200)) + gauss(g, 0, 1.3 * Math.sqrt(Math.min(months, 48)));
      const contest = CONTEST[wd].length > 0 && (a.territory.some(isContest) || c.territory.some(isContest));
      if (contest) r -= 0.5 * Math.min(months, 24);
      r = clamp(Math.round(r), -100, 100);
      a.rel[c.id] = r; c.rel[a.id] = r;
      const allied = a.allies.includes(c.id);
      if (allied && r < 30) {
        a.allies = a.allies.filter(x => x !== c.id); c.allies = c.allies.filter(x => x !== a.id);
        note(g, { day, kind: 'alliance', sect: a.id, text: `${a.name}与${c.name}的盟约破裂。` }, 0.3);
      } else if (!allied && r >= 60 && a.allies.length < 2 && c.allies.length < 2 && chance(g, 1 - Math.exp(-months / 24))) {
        a.allies.push(c.id); c.allies.push(a.id);
        stat(g, 'alliance');
        note(g, { day, kind: 'alliance', sect: a.id, major: a.prestige + c.prestige >= 130, text: `${a.name}与${c.name}缔结盟约，守望相助。` }, 0.5);
      }
      if (a.war || c.war || a.allies.includes(c.id)) continue;
      // 开战：积怨已深，或争夺必争之地
      const pWar = r <= -75 ? 1 - Math.exp(-months * 0.0006 * strife) : contest && r <= -30 ? 1 - Math.exp(-months * 0.00025 * strife) : 0;
      if (pWar > 0 && chance(g, pWar)) {
        const [att, def] = c.isPlayer || (!a.isPlayer && a.power >= c.power) ? [a, c] : [c, a];
        if (att.isPlayer) continue;
        if (def.isPlayer && r > -80) continue;
        const spot = def.territory.find(isContest);
        declareWar(g, att, def, day, spot && contest ? `争夺${REGION[spot].name}` : '积怨已深');
      }
    }
    // 无主的必争之地：最强且未陷战事者占之
    for (const rid of CONTEST[wd]) {
      if (w.regions[rid]?.owner || !chance(g, 1 - Math.exp(-months / 36))) continue;
      let free: SectState | undefined;
      for (const s of list) {
        if (!s.alive || s.war || s.isPlayer || s.territory.length >= MAX_TERRITORY) continue;
        if (!free || s.power > free.power) free = s;
      }
      if (free) {
        free.territory.push(rid); w.regions[rid].owner = free.id;
        note(g, { day, kind: 'territory', sect: free.id, text: `${free.name}派兵进驻${REGION[rid].name}，将其纳入势力范围。` }, 0.5);
      }
    }
  }
  for (let i = 0; i < el.length; i++) if (el[i] > 0) w.lastSim[i] = day;
  // 既定大宗底蕴深厚：覆灭多年后，残部可能重立山门
  for (const d of SECTS) {
    const s = w.sects[d.id];
    if (!s || s.alive || s.isPlayer || day - (s.fallen ?? day) < 60 * 360) continue;
    if (chance(g, 1 - Math.exp(-months / 1200))) reviveSect(g, s, day);
  }
  if (day >= sim.tourney) {
    tourney(g, day, by);
    while (sim.tourney <= day) sim.tourney += TOURNEY_GAP;
  }
}
