// 地点玩法：移动、地点服务、传闻、存档往返与旧档兼容
import { describe, it, expect } from 'vitest';
import { rollFate, drawSeed } from '../src/engine/fate';
import { newGame } from '../src/engine/state';
import { serialize, parseSave, checksum } from '../src/engine/save';
import { regionMap, siteSvcs, psites, curSite, siteKnown, siteWorld } from '../src/engine/sites';
import { moveToSite, siteAction, exploreSite } from '../src/engine/siteplay';
import { gainRumor, rumorsOf, followRumor } from '../src/engine/rumors';
import { tickSites } from '../src/engine/world/sitesim';
import { tickPolity } from '../src/engine/world/polity';
import { envOf, envCultMul } from '../src/engine/env';
import { cultRate } from '../src/engine/cultivate';
import type { GameState } from '../src/core/types';

const make = (seed = 7): GameState => {
  const d = rollFate(drawSeed(seed, 0), 1);
  return newGame(seed, { name: '测试', sex: 0, background: d.background, mode: 'standard', rolled: d.rolled, fate: { draw: d, draws: 1 } });
};
const clearUi = (g: GameState) => { (g as any).prompts = []; (g as any).battle = null; (g as any).event = null; if (g.player.activity.kind !== 'idle') g.player.activity = { kind: 'idle' } as any; };

describe('地点玩法', () => {
  it('能前往所有已知地点并执行全部服务而不报错', () => {
    for (const seed of [7, 31]) {
      const g = make(seed); const m = regionMap(g, g.player.loc)!; expect(m).toBeTruthy();
      expect(curSite(g)).toBeTruthy();
      let moved = 0, acts = 0;
      for (const s of m.sites) {
        clearUi(g); if ((g as any).over) break;
        if (!siteKnown(g, s)) continue;
        const r = moveToSite(g, s.id); if (r.ok) moved++;
        clearUi(g);
        for (const svc of siteSvcs(g, s)) {
          if (curSite(g)?.id !== s.id) break;
          expect(() => siteAction(g, s.id, svc)).not.toThrow(); acts++; clearUi(g);
          if ((g as any).over) break;
        }
        if (!(g as any).over && curSite(g)?.id === s.id && s.core !== 'hub') { expect(() => exploreSite(g, s)).not.toThrow(); clearUi(g); }
      }
      expect(moved).toBeGreaterThan(3); expect(acts).toBeGreaterThan(5);
      expect(psites(g).visited.length).toBeGreaterThan(3);
    }
  });

  it('传闻：获取、追踪、过期', () => {
    const g = make(11); const s = curSite(g)!;
    for (let i = 0; i < 20; i++) gainRumor(g, s, 0.7);
    const list = rumorsOf(g); expect(list.length).toBeGreaterThan(5); expect(list.length).toBeLessThanOrEqual(60);
    for (const r of list) { expect(r.cred).toBeGreaterThanOrEqual(1); expect(r.cred).toBeLessThanOrEqual(5); expect(typeof r.text).toBe('string'); }
    expect(typeof followRumor(g, list[0].id)).toBe('string');
    g.day += 4000; gainRumor(g, s, 0.7);
    expect(rumorsOf(g).filter(r => r.done === 'stale').length).toBeGreaterThan(0);
  });

  it('天时地利修正在合理范围', () => {
    const g = make(5);
    for (let d = 0; d < 720; d += 7) { g.day = d; const e = envOf(g, g.player.loc); expect(e).toBeTruthy(); const m = envCultMul(g).v; expect(m).toBeGreaterThan(0.5); expect(m).toBeLessThan(2.5); }
    expect(Number.isFinite(cultRate(g).total)).toBe(true);
  });

  it('存档往返保留地点/传闻/势力状态', () => {
    const g = make(9); const s = curSite(g)!;
    gainRumor(g, s, 0.8); psites(g).marks.push(s.id);
    for (let i = 0; i < 24; i++) { g.day += 30; tickSites(g, g.day, 30); tickPolity(g, g.day, 30); }
    const data = serialize(g), r = parseSave(data, checksum(data)); expect(r.ok).toBe(true);
    const g2 = (r as any).g as GameState;
    expect(JSON.stringify(psites(g2))).toBe(JSON.stringify(psites(g)));
    expect(rumorsOf(g2).length).toBe(rumorsOf(g).length);
    expect(JSON.stringify(siteWorld(g2))).toBe(JSON.stringify(siteWorld(g)));
  });

  it('旧存档（无地点字段）可正常载入并补全', () => {
    const g = make(13) as any;
    delete g.player.sites; delete g.player.rumors; delete g.player.evSeen; delete g.world.sites; delete g.world.polity;
    delete g.settings?.eventFreq;
    const data = JSON.stringify(g), r = parseSave(data, checksum(data)); expect(r.ok).toBe(true);
    const g2 = (r as any).g as GameState;
    expect(curSite(g2)).toBeTruthy(); expect(psites(g2).visited.length).toBeGreaterThanOrEqual(0);
    expect(() => { tickSites(g2, g2.day + 30, 30); tickPolity(g2, g2.day + 30, 30); }).not.toThrow();
    const m = regionMap(g2, g2.player.loc)!; const tgt = m.sites.find(x => !x.hidden && x.id !== curSite(g2)!.id)!;
    expect(moveToSite(g2, tgt.id).ok).toBe(true);
  });
});
