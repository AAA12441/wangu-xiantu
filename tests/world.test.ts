// 动态世界模拟：长程运行的性能、人口、境界分布、因果链、确定性与数值健康。
import { describe, it, expect } from 'vitest';
import { createWorld, tickWorld, worldStats, rankings, npcPower, npcLifespan, npcAge, npcTitle, npcsAt, sectMembers, sectPower, spawnNpc, killNpc, addHistory, eraCultMul, regionQi, WORLD_EVENT_KINDS, ERAS } from '../src/engine/world';
import type { RankBoard } from '../src/engine/world';
import { REGION } from '../src/data/regions';
import { WORLDS } from '../src/data/realms';
import { SECTS } from '../src/data/sects';
import { CFG } from '../src/data/config';
import type { GameState } from '../src/core/types';

const YEAR = 360;
function mk(seed: number): GameState {
  const g = {
    v: 1, seed, rng: seed, day: 0, hour: 0,
    player: { loc: 'qingshi', rel: {}, later: [], realm: 0, stage: 0, name: '测试' } as any,
    world: {} as any, log: [], prompts: [], nextPid: 1, nextUid: 1, settings: {} as any, meta: {} as any,
  } as GameState;
  createWorld(g);
  return g;
}
function run(g: GameState, years: number, step: number) {
  const end = g.day + years * YEAR;
  while (g.day < end) { const dt = Math.min(step, end - g.day); g.day += dt; tickWorld(g, dt); }
}
const alive = (g: GameState) => Object.values(g.world.npcs).filter(n => n.alive);
function popOf(g: GameState): number[] {
  const pop = CFG.world.pop.map(() => 0);
  for (const n of alive(g)) pop[REGION[n.loc].world]++;
  return pop;
}
/** 深度扫描：不得出现 NaN / Infinity */
function scan(x: unknown, path = 'world'): string | null {
  if (typeof x === 'number') return Number.isFinite(x) ? null : path;
  if (x && typeof x === 'object') {
    for (const k in x as Record<string, unknown>) { const r = scan((x as Record<string, unknown>)[k], path + '.' + k); if (r) return r; }
  }
  return null;
}
function checkWorld(g: GameState) {
  expect(scan(g.world)).toBeNull();
  const pop = popOf(g);
  for (let w = 0; w < pop.length; w++) {
    const t = CFG.world.pop[w];
    expect(pop[w], `world ${w} population`).toBeGreaterThanOrEqual(Math.floor(t * 0.6));
    expect(pop[w], `world ${w} population`).toBeLessThanOrEqual(Math.ceil(t * 1.4));
  }
  for (const n of alive(g)) {
    const w = REGION[n.loc].world;
    expect(n.realm, `${n.name} realm in world ${w}`).toBeLessThanOrEqual(WORLDS[w].capRealm);
    expect(n.prog).toBeGreaterThanOrEqual(0); expect(n.prog).toBeLessThanOrEqual(1);
    expect(n.wealth).toBeGreaterThanOrEqual(0);
    expect(n.bio.length).toBeLessThanOrEqual(CFG.world.bioMax);
  }
  expect(g.world.history.length).toBeLessThanOrEqual(CFG.save.historyMax);
  expect(g.world.news.length).toBeLessThanOrEqual(CFG.save.newsMax);
  const dead = Object.values(g.world.npcs).filter(n => !n.alive);
  for (const n of dead) { expect(n.died).toBeTypeOf('number'); expect(n.cause).toBeTruthy(); }
  expect(g.world.dead).toBeGreaterThanOrEqual(dead.length);
}

describe('世界生成', () => {
  const g = mk(1);
  it('人口、宗门、坊市齐备，字段完整', () => {
    expect(popOf(g)).toEqual([...CFG.world.pop]);
    for (const d of SECTS) {
      const s = g.world.sects[d.id];
      expect(s.alive).toBe(true);
      const lead = g.world.npcs[s.leader];
      expect(lead.alive).toBe(true); expect(lead.rank).toBe(8);
      expect(lead.realm).toBe(Math.min(d.leaderRealm, WORLDS[d.world].capRealm));
      expect(sectMembers(g, d.id).length).toBeGreaterThanOrEqual(5);
      expect(sectPower(g, s)).toBeGreaterThan(0);
      expect(s.territory).toContain(d.home);
    }
    expect(Object.values(g.world.sects).some(s => Object.values(s.rel).some(r => r <= -40))).toBe(true);
    for (const n of alive(g)) {
      const w = REGION[n.loc].world;
      expect(n.realm).toBeLessThanOrEqual(WORLDS[w].capRealm);
      const age = npcAge(n, g.day);
      expect(age).toBeGreaterThanOrEqual(0); expect(age).toBeLessThan(npcLifespan(n));
      expect(n.name.length).toBeGreaterThan(1);
      expect(n.talent).toBeGreaterThanOrEqual(1); expect(n.talent).toBeLessThanOrEqual(100);
      expect(n.gear).toBeGreaterThanOrEqual(0.8); expect(n.gear).toBeLessThanOrEqual(2.5);
      expect(npcPower(n)).toBeGreaterThan(0);
      expect(npcTitle(n, g).length).toBeGreaterThan(0);
      expect(n.bio.length).toBeGreaterThan(0);
    }
    expect(scan(g.world)).toBeNull();
    expect(npcsAt(g, 'yunlan').length).toBeGreaterThan(0);
    expect(eraCultMul(g)).toBeGreaterThan(0);
    expect(regionQi(g, 'yunmeng')).toBeGreaterThan(regionQi(g, 'qingshi'));
    expect(Object.keys(WORLD_EVENT_KINDS).length).toBeGreaterThanOrEqual(15);
    expect(Object.keys(ERAS).length).toBeGreaterThanOrEqual(5);
  });
  it('初始境界呈金字塔', () => {
    for (const w of [0, 1, 2]) {
      const rs = alive(g).filter(n => REGION[n.loc].world === w).map(n => n.realm).sort((a, b) => a - b);
      const cap = WORLDS[w].capRealm;
      expect(rs.filter(r => r >= cap).length).toBeLessThan(rs.length * 0.25);
      expect(rs[Math.floor(rs.length / 2)]).toBeLessThan(cap);
    }
  });
  it('榜单可用且包含玩家', () => {
    const boards: RankBoard[] = ['genius', 'power', 'realm', 'sect', 'wealth', 'treasure', 'alchemy', 'sword', 'wanted', 'wonder'];
    for (const b of boards) {
      const list = rankings(g, b, undefined, 10);
      expect(list.length).toBeLessThanOrEqual(10);
      list.forEach((e, i) => { expect(e.rank).toBe(i + 1); expect(Number.isFinite(e.value)).toBe(true); if (i) expect(e.value).toBeLessThanOrEqual(list[i - 1].value); });
    }
    expect(rankings(g, 'power', 0, 500, 1e30)[0].isPlayer).toBe(true);
    expect(rankings(g, 'sect', 1, 50).length).toBe(SECTS.filter(s => s.world === 1).length);
  });
  it('击杀 NPC：玩家结下因果，亲友立誓复仇', () => {
    const h = mk(5);
    const master = Object.values(h.world.npcs).find(n => n.disciples.length > 0)!;
    const before = h.world.dead;
    killNpc(h, master, '死于测试之手', 'player');
    expect(master.alive).toBe(false); expect(h.world.dead).toBe(before + 1);
    const d = h.world.npcs[master.disciples[0]];
    expect(h.player.rel[d.id].grudge).toBeGreaterThan(0);
    const a = spawnNpc(h, { region: 'yunlan', realm: 2 }), b = spawnNpc(h, { region: 'yunlan', realm: 4 });
    const k = spawnNpc(h, { region: 'yunlan', realm: 5, personality: 'ruthless' });
    let vows = 0;
    for (let i = 0; i < 40; i++) {
      const m = spawnNpc(h, { region: 'yunlan', realm: 4 }), s = spawnNpc(h, { region: 'yunlan', realm: 1, personality: 'loyal' });
      s.master = m.id; m.disciples.push(s.id);
      killNpc(h, m, '被杀', k.id);
      if (s.foe === k.id) vows++;
    }
    expect(vows).toBeGreaterThan(10);
    expect(k.kills).toBe(40);
    expect(a.alive && b.alive).toBe(true);
    addHistory(h, { kind: 'test', text: '大事', major: true });
    expect(h.world.news[h.world.news.length - 1].text).toBe('大事');
  });
});

describe('长程模拟', () => {
  it('同一种子结果完全一致', () => {
    const a = mk(11), b = mk(11);
    run(a, 60, 30); run(b, 60, 30);
    expect(JSON.stringify(a.world)).toBe(JSON.stringify(b.world));
    const c = mk(12); run(c, 60, 30);
    expect(JSON.stringify(c.world)).not.toBe(JSON.stringify(a.world));
  }, 180000);
  it('逐日推进：平均每天远小于 1 毫秒', () => {
    const g = mk(3);
    const t = performance.now();
    run(g, 30, 1);
    const per = (performance.now() - t) / (30 * YEAR);
    expect(per).toBeLessThan(0.5);
    checkWorld(g);
  }, 180000);
  it('一千年（逐月）：世界自行演化，因果俱全', () => {
    const g = mk(7);
    const base = g.world.money;
    const t = performance.now();
    run(g, 500, 30);
    // 已故者此后不得再有任何变化
    const snap = new Map<number, string>();
    for (const n of Object.values(g.world.npcs)) if (!n.alive) snap.set(n.id, JSON.stringify(n));
    expect(snap.size).toBeGreaterThan(50);
    run(g, 500, 30);
    const ms = performance.now() - t;
    expect(ms).toBeLessThan(30000);
    for (const [id, s] of snap) { const n = g.world.npcs[id]; if (n) expect(JSON.stringify(n)).toBe(s); }
    checkWorld(g);
    const st = worldStats(g);
    expect(st.breakthrough).toBeGreaterThan(100);
    expect(st.minor).toBeGreaterThan(100);
    expect(st.war).toBeGreaterThan(0);
    expect((st.sect_found ?? 0) + (st.sect_fall ?? 0)).toBeGreaterThan(0);
    expect(st.marriage).toBeGreaterThan(0);
    expect(st.disciple).toBeGreaterThan(0);
    expect(st.revenge).toBeGreaterThan(0);
    expect(st.ascend).toBeGreaterThan(0);
    expect(st.treasure).toBeGreaterThan(0);
    expect(st.succession).toBeGreaterThan(0);
    expect(st.auction).toBeGreaterThan(0);
    expect(st.tourney).toBeGreaterThan(0);
    const evKinds = Object.keys(st).filter(k => k.startsWith('ev_'));
    expect(evKinds.length).toBeGreaterThanOrEqual(8);
    const kinds = new Set(g.world.history.map(h => h.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(8);
    expect(g.world.history.some(h => h.major)).toBe(true);
    expect(g.world.news.length).toBeGreaterThan(0);
    // 财富既不爆炸也不崩塌
    expect(g.world.money).toBeLessThan(base * 20);
    expect(g.world.money).toBeGreaterThan(base / 20);
    expect(g.world.priceIndex).toBeGreaterThan(0.4); expect(g.world.priceIndex).toBeLessThan(4);
    // 不是所有人都卡在原地：各界仍有分布
    for (const w of [0, 1, 2]) {
      const rs = new Set(alive(g).filter(n => REGION[n.loc].world === w).map(n => n.realm));
      expect(rs.size).toBeGreaterThanOrEqual(3);
    }
    // 活着的宗门都有在世的宗主
    for (const s of Object.values(g.world.sects)) {
      if (!s.alive) { expect(s.fallen).toBeTypeOf('number'); continue; }
      expect(g.world.npcs[s.leader]?.alive, s.name).toBe(true);
      expect(g.world.npcs[s.leader].sect).toBe(s.id);
    }
  }, 180000);
  it('三千年（逐年）：有人飞升，财富稳定', () => {
    const g = mk(21);
    const base = g.world.money;
    const t = performance.now();
    run(g, 2000, 360);
    expect(g.world.money).toBeLessThan(base * 20);
    expect(g.world.money).toBeGreaterThan(base / 20);
    run(g, 1000, 360);
    expect(performance.now() - t).toBeLessThan(60000);
    checkWorld(g);
    const st = worldStats(g);
    expect(st.ascend).toBeGreaterThan(3);
    expect(st.ascend1 ?? 0).toBeGreaterThan(0);
    expect(st.war).toBeGreaterThan(0);
    expect(st.revenge).toBeGreaterThan(0);
  }, 180000);
  it('一万年一步到位：两秒内完成', () => {
    const g = mk(9);
    const base = g.world.money;
    const t = performance.now();
    g.day += 10000 * YEAR; tickWorld(g, 10000 * YEAR);
    const ms = performance.now() - t;
    expect(ms).toBeLessThan(2000);
    checkWorld(g);
    const st = worldStats(g);
    expect(st.breakthrough).toBeGreaterThan(100);
    expect(st.ascend).toBeGreaterThan(0);
    expect(g.world.money).toBeLessThan(base * 30);
    // 快进时只记大事，史册仍有内容
    expect(g.world.history.length).toBeGreaterThan(50);
    // 之后仍可正常逐日推进
    run(g, 2, 1);
    checkWorld(g);
  }, 180000);
  it('一千年一步到位与中等跨度混用', () => {
    const g = mk(13);
    g.day += 1000 * YEAR; tickWorld(g, 1000 * YEAR);
    for (const dt of [36000, 7, 500, 1, 90, 3600]) { g.day += dt; tickWorld(g, dt); }
    checkWorld(g);
    // 先调用后加日期的用法同样成立
    const h = mk(13);
    tickWorld(h, 1000); h.day += 1000; tickWorld(h, 0);
    checkWorld(h);
  }, 180000);
  it('玩家宗门：成员照常模拟，宗主之位与库银决策留给玩家', () => {
    const g = mk(17);
    const s = g.world.sects.luoxia;
    const old = g.world.npcs[s.leader];
    old.sect = undefined; old.rank = 0;
    s.isPlayer = true; s.leader = -1; s.policy = { recruit: 1, train: 1, tax: 1 };
    const b0 = JSON.stringify(s.b);
    run(g, 200, 30);
    expect(s.alive).toBe(true);
    expect(s.leader).toBe(-1);
    expect(JSON.stringify(s.b)).toBe(b0);
    expect(Number.isFinite(s.wealth)).toBe(true);
    expect(rankings(g, 'sect', 0).find(e => e.sect === 'luoxia')?.isPlayer).toBe(true);
  }, 180000);
});
