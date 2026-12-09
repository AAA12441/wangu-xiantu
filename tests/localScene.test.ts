// 本地场景生成：所有地点可生成、可交互物件可达、功能点齐全、结果确定。
import { describe, it, expect } from 'vitest';
import { REGIONS } from '../src/data/regions';
import { SECT_BUILDINGS } from '../src/data/sects';
import { findPath } from '../src/render/canvas';
import { buildScene, sceneKey, weatherOf, GROUND_TILES, DECOR_TILES } from '../src/render/local/scene';
import type { GameState, SectBuilding } from '../src/core/types';
import registry from '../src/assets/registry.gen.json';

const REG = registry as unknown as Record<string, { tiles?: Record<string, number>; sprites?: Record<string, unknown> }>;
function mkState(lv = 0, caveAt?: string): GameState {
  const sects: Record<string, unknown> = {};
  for (const r of REGIONS) if (r.sect) sects[r.sect] = { id: r.sect, name: r.sect, def: r.sect, alive: true, home: r.id, mass: 300, b: lv ? Object.fromEntries(SECT_BUILDINGS.map(b => [b.id, lv])) : {} };
  return { day: 10, hour: 6, player: { loc: 'qingshi', caves: caveAt ? [{ id: 1, name: '洞府', region: caveAt, b: {}, plots: [], store: {} }] : [], activity: { kind: 'idle' } }, world: { sects, npcs: {} } } as unknown as GameState;
}
function check(g: GameState, id: string) {
  const s = buildScene(g, id), blocked = (x: number, y: number) => s.blocked[y * s.w + x] === 1;
  expect(s.w).toBeGreaterThanOrEqual(20); expect(s.w).toBeLessThanOrEqual(28);
  expect(s.h).toBeGreaterThanOrEqual(20); expect(s.h).toBeLessThanOrEqual(34);
  expect(s.ground.length).toBe(s.w * s.h);
  expect(blocked(s.spawn.x, s.spawn.y)).toBe(false);
  for (const o of s.objects) {
    if (!o.target) continue;
    expect(blocked(o.ax, o.ay), `${id}/${o.id} 落脚点被挡`).toBe(false);
    const same = o.ax === s.spawn.x && o.ay === s.spawn.y;
    expect(same || !!findPath(s.w, s.h, blocked, s.spawn.x, s.spawn.y, o.ax, o.ay, 4000), `${id}/${o.id} 不可达`).toBe(true);
    // 落脚点紧邻（或位于）物件占地
    const adj = o.ax >= o.x - 1 && o.ax <= o.x + o.w && o.ay >= o.y - 1 && o.ay <= o.y + o.h;
    expect(adj, `${id}/${o.id} 落脚点不相邻`).toBe(true);
  }
  for (const p of s.npcSpots) expect(!blocked(p.x, p.y) && (!!findPath(s.w, s.h, blocked, s.spawn.x, s.spawn.y, p.x, p.y) || (p.x === s.spawn.x && p.y === s.spawn.y))).toBe(true);
  return s;
}

describe('本地场景', () => {
  it('60 个地点全部可生成，交互物件均可达，功能点齐全', () => {
    const g = mkState(0);
    expect(REGIONS.length).toBeGreaterThanOrEqual(60);
    for (const r of REGIONS) {
      const s = check(g, r.id), kinds = s.objects.filter(o => o.target).map(o => o.target!);
      for (const f of r.feats) expect(kinds.some(t => t.kind === 'feat' && t.feat === f), `${r.id} 缺少 ${f}`).toBe(true);
      for (const k of ['explore', 'exit', 'cultivate'] as const) expect(kinds.filter(t => t.kind === k).length, `${r.id} ${k}`).toBe(1);
      expect(kinds.some(t => t.kind === 'sect')).toBe(!!r.sect);
      expect(kinds.some(t => t.kind === 'gather')).toBe(!!r.gather?.length);
      expect(kinds.some(t => t.kind === 'cave')).toBe(false);
    }
  });
  it('宗门设施按等级出现并换档，洞府按拥有情况出现', () => {
    for (const lv of [1, 4, 9]) {
      const g = mkState(lv, 'cangwu');
      for (const r of REGIONS) {
        const s = check(g, r.id);
        if (r.sect) for (const b of SECT_BUILDINGS) {
          const o = s.objects.find(x => x.target?.kind === 'building' && x.target.b === (b.id as SectBuilding));
          expect(o, `${r.id} 缺少 ${b.id}`).toBeTruthy();
          expect(o!.sprite.endsWith('_' + (lv >= 7 ? 3 : lv >= 4 ? 2 : 1))).toBe(true);
        }
        expect(s.objects.some(o => o.target?.kind === 'cave')).toBe(r.id === 'cangwu');
      }
    }
    expect(sceneKey(mkState(1), 'luoxia')).not.toBe(sceneKey(mkState(4), 'luoxia'));
    expect(sceneKey(mkState(1), 'luoxia')).toBe(sceneKey(mkState(3), 'luoxia'));
  });
  it('生成结果确定', () => {
    for (const id of ['qingshi', 'tianshu', 'cangwu', 'daoyuan']) {
      const a = buildScene(mkState(5), id), b = buildScene(mkState(5), id);
      expect(Array.from(a.ground)).toEqual(Array.from(b.ground));
      expect(Array.from(a.blocked)).toEqual(Array.from(b.blocked));
      expect(JSON.stringify(a.objects)).toBe(JSON.stringify(b.objects));
      expect(a.npcSpots).toEqual(b.npcSpots);
    }
    expect(weatherOf(123, 'yunlan')).toBe(weatherOf(123, 'yunlan'));
    expect(weatherOf(123, 'tiekuang')).toBe('clear');
  });
  it('场景引用的图块与精灵都存在于素材注册表', () => {
    const gt = REG.tiles_ground?.tiles ?? {}, dt = REG.tiles_decor?.tiles ?? {}, sp = REG.tiles_props?.sprites ?? {};
    for (const n of GROUND_TILES) expect(gt[n], n).toBeDefined();
    for (const n of DECOR_TILES) expect(dt[n], n).toBeDefined();
    for (const b of ['grass', 'sand', 'snow', 'rock', 'demon', 'cloud', 'void', 'star']) for (const d of ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']) expect(gt[`${b}_e${d}`]).toBeDefined();
    const g = mkState(9, 'cangwu'), used = new Set<string>();
    for (const lv of [1, 4, 9]) for (const r of REGIONS) for (const o of buildScene(mkState(lv, 'cangwu'), r.id).objects) used.add(o.sprite);
    void g;
    for (const s of used) expect(s.startsWith('bld_') ? !!REG[s] : !!sp[s], `缺少素材 ${s}`).toBe(true);
  });
});
