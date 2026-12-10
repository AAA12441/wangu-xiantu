// 地点动态演变：长期模拟后的健康度
import { describe, it, expect } from 'vitest';
import { createWorld, tickWorld } from '../src/engine/world';
import { siteWorld, regionMap, kindOf } from '../src/engine/sites';
import { REGIONS } from '../src/data/regions';
import { SITE_KIND } from '../src/data/sites';
import type { GameState } from '../src/core/types';

const YEAR = 360;
function mk(seed: number): GameState {
  const g = { v: 1, seed, rng: seed, day: 0, hour: 0, player: { loc: 'qingshi', rel: {}, later: [], realm: 0, stage: 0, name: '测试', discovered: ['qingshi'] } as any, world: {} as any, log: [], prompts: [], nextPid: 1, nextUid: 1, settings: {} as any, meta: {} as any } as GameState;
  createWorld(g); return g;
}
describe('地点演变', () => {
  for (const seed of [3, 77]) it(`种子 ${seed}：模拟 400 年后地点状态合理`, () => {
    const g = mk(seed), t0 = Date.now();
    const end = 400 * YEAR; while (g.day < end) { g.day += 30; tickWorld(g, 30); }
    const sw = siteWorld(g), ms = Date.now() - t0;
    const dyn = Object.values(sw.dyn), extra = Object.values(sw.extra).flat();
    const grown = dyn.filter(s => s.k && SITE_KIND[s.k]).length, gone = dyn.filter(s => s.gone).length;
    console.log(`seed ${seed}: ${ms}ms dyn ${dyn.length} changedKind ${grown} gone ${gone} extra ${extra.length} json ${JSON.stringify(sw).length}B`);
    expect(extra.length).toBeGreaterThan(5);
    expect(JSON.stringify(sw).length).toBeLessThan(220_000);
    for (const st of dyn) {
      if (st.res !== undefined) expect(st.res >= 0 && st.res <= 1).toBe(true);
      if (st.pros !== undefined) expect(st.pros >= 0 && st.pros <= 100).toBe(true);
      if (st.k) expect(SITE_KIND[st.k]).toBeTruthy();
    }
    // 已覆灭宗门的山门必为遗迹，存续宗门的山门不是遗迹
    for (const r of REGIONS) for (const s of regionMap(g, r.id)!.sites) if (s.core === 'sect' && s.sect && g.world.sects[s.sect]) {
      expect(kindOf(g, s).id === 'ruinsect', `${s.name}`).toBe(!g.world.sects[s.sect].alive);
    }
    // 新地点不重叠
    for (const r of REGIONS) { const m = regionMap(g, r.id)!; const pos = new Set(m.sites.map(s => `${s.x},${s.y}`)); expect(pos.size).toBe(m.sites.length); }
  }, 120000);
});
