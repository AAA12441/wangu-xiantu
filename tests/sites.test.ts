import { describe, it, expect } from 'vitest';
import { REGIONS } from '../src/data/regions';
import { baseMap, astar, WALK_COST, ROAD_COST } from '../src/engine/sites';

describe('地区地图生成', () => {
  for (const seed of [1, 42, 9999]) it(`种子 ${seed}：所有地区地点数量合理且全部可徒步到达`, () => {
    let total = 0;
    for (const reg of REGIONS) {
      const m = baseMap(seed, reg.id)!;
      expect(m.sites.length).toBeGreaterThanOrEqual(14);
      total += m.sites.length;
      const hub = m.sites.find(s => s.id === m.hub)!;
      const cost = (i: number) => (m.road[i] === 1 || m.road[i] === 2 ? ROAD_COST : WALK_COST[m.terrain[i]]);
      for (const s of m.sites) {
        const p = astar(m.w, m.h, cost, hub.y * m.w + hub.x, s.y * m.w + s.x, true);
        if (!p) throw new Error(`${reg.id} ${s.name}(${s.kind}) 不可达`);
      }
      const ids = new Set(m.sites.map(s => `${s.x},${s.y}`)); expect(ids.size).toBe(m.sites.length);
    }
    expect(total).toBeGreaterThan(REGIONS.length * 18);
  });
  it('确定性：同种子同结果，不同种子不同', () => {
    const a = baseMap(7, 'yunlan')!, b = baseMap(8, 'yunlan')!;
    expect(JSON.stringify(baseMap(7, 'yunlan')!.sites)).toBe(JSON.stringify(a.sites));
    expect(JSON.stringify(a.sites.map(s => s.name))).not.toBe(JSON.stringify(b.sites.map(s => s.name)));
  });
});
