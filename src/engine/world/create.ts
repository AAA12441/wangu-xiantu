// 开天辟地：从零生成世界——地区状态、宗门、各界修士及其恩怨、坊市与时代。
import type { GameState, NPC, WorldState } from '../../core/types';
import { CFG } from '../../data/config';
import { REGIONS } from '../../data/regions';
import { SECTS } from '../../data/sects';
import { WORLDS, RANK_NAMES } from '../../data/realms';
import { ri, chance, pick, clamp } from '../../core/rng';
import { type WorldX, simOf, addHistory, npcBio, aliveNpcs } from './history';
import { spawnNpc, npcAge, npcLifespan } from './npc';
import { initSects, rankFor, sectMembers } from './sects';
import { initEra, ERAS } from './events';
import { initMarkets, census } from './economy';

/** 各界每个宗门的具名成员数（含宗主） */
const SECT_NAMED = [8, 6, 10, 8];

/** 从零生成世界，写入 g.world。只用 g 的随机数，不读取玩家。 */
export function createWorld(g: GameState): void {
  const day = g.day;
  const w: WorldState = {
    npcs: {}, nextId: 1, sects: {}, markets: {}, history: [], news: [],
    era: { id: 'calm', until: day + 100 * 360 }, events: [], nextEventId: 1, regions: {},
    lastSim: WORLDS.map(() => day), priceIndex: 1, money: 0, dead: 0,
  };
  g.world = w;
  delete (w as Partial<WorldX>).sim;
  const sim = simOf(g);
  for (const r of REGIONS) w.regions[r.id] = { chaos: 0, qiMod: 1 };
  initEra(g);
  initSects(g);

  // ── 宗门：宗主、长老、弟子 ──
  for (const d of SECTS) {
    const s = w.sects[d.id];
    const cap = WORLDS[d.world].capRealm;
    const base = d.world === 0 ? 0 : Math.max(0, WORLDS[d.world].enterRealm - 1);
    const lead = spawnNpc(g, { sect: d.id, realm: Math.min(cap, d.leaderRealm), stage: ri(g, 1, 3), talent: ri(g, 68, 92) });
    s.leader = lead.id; lead.rank = 8; lead.fame += Math.round(d.power / 2); lead.gear = Math.max(lead.gear, 1.3);
    npcBio(lead, day - ri(g, 5, 60) * 360, `接掌${d.name}，为一宗之主。`);
    const total = SECT_NAMED[d.world] ?? 6;
    const elders = d.power >= 70 ? 3 : d.power >= 40 ? 2 : 1;
    for (let i = 1; i < total; i++) {
      const realm = i <= elders ? Math.max(base, d.leaderRealm - 1) : clamp(d.leaderRealm - ri(g, 2, 5), base, cap);
      const n = spawnNpc(g, { sect: d.id, realm });
      n.rank = rankFor(n.realm, lead.realm, npcAge(n, day), npcLifespan(n));
      if (n.rank >= 6) npcBio(n, day - ri(g, 1, 30) * 360, `晋升为${d.name}${RANK_NAMES[n.rank]}。`);
    }
  }
  // ── 散修与上界修士：把各界补到目标人口 ──
  for (let wd = 0; wd < WORLDS.length; wd++) {
    let have = 0;
    for (const n of aliveNpcs(g)) if (REGIONS.find(r => r.id === n.loc)?.world === wd) have++;
    for (let i = have; i < CFG.world.pop[wd]; i++) spawnNpc(g, { world: wd });
  }
  // ── 既有的人情世故：师徒、道侣、故交与宿怨 ──
  const all = aliveNpcs(g).slice();
  for (const d of SECTS) {
    const ms = sectMembers(g, d.id);
    const seniors = ms.filter(m => m.rank >= 6);
    for (const m of ms) {
      if (m.rank > 4 || !seniors.length || !chance(g, 0.4)) continue;
      const master = pick(g, seniors);
      if (master.realm < m.realm + 2 || master.disciples.length >= 4) continue;
      m.master = master.id; master.disciples.push(m.id);
      m.rel[master.id] = 60; master.rel[m.id] = 50;
      const at = Math.max(m.born + 10 * 360, day - ri(g, 1, 20) * 360);
      npcBio(m, at, `拜${master.name}为师。`); npcBio(master, at, `收${m.name}为徒。`);
    }
  }
  const byRegion: Record<string, NPC[]> = {};
  for (const n of all) (byRegion[n.loc] = byRegion[n.loc] ?? []).push(n);
  for (const n of all) {
    const near = byRegion[n.loc];
    if (near.length < 2) continue;
    const o = pick(g, near);
    if (o === n || n.rel[o.id] !== undefined) continue;
    const age = npcAge(n, day), oAge = npcAge(o, day);
    if (age >= 18 && oAge >= 18 && n.sex !== o.sex && n.spouse === undefined && o.spouse === undefined
      && n.master !== o.id && o.master !== n.id && Math.abs(n.realm - o.realm) <= 2 && chance(g, 0.3)) {
      n.spouse = o.id; o.spouse = n.id; n.rel[o.id] = 90; o.rel[n.id] = 90;
      const at = day - ri(g, 1, Math.max(1, Math.min(age, oAge) - 16)) * 360;
      npcBio(n, at, `与${o.name}结为道侣。`); npcBio(o, at, `与${n.name}结为道侣。`);
    } else {
      const v = chance(g, 0.7) ? ri(g, 15, 60) : -ri(g, 20, 70);
      n.rel[o.id] = v; o.rel[n.id] = v;
    }
  }
  for (const n of all) n.bio.sort((a, b) => a.day - b.day);

  initMarkets(g);
  census(g);
  // 各子系统错开结算日，避免同一天扎堆
  sim.day = day; sim.evt = day; sim.sect = day + 7 - 30; sim.mkt = day + 14 - 30; sim.pop = day + 21 - 30; sim.due = day;
  addHistory(g, { day, kind: 'era', major: true, text: `天元纪年伊始，诸界处于「${ERAS[w.era.id].name}」：${ERAS[w.era.id].desc}` });
}
