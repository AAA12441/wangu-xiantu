// 长时间自动游玩：不崩溃、数值不出现 NaN/负数、存档可序列化、进度大致合理。
import { describe, it, expect } from 'vitest';
import { makeGame, play } from './sim/bot';
import { calcStats } from '../src/engine/player';
import { serialize, parseSave, checksum } from '../src/engine/save';

const finite = (o: unknown, path = ''): string | null => {
  if (typeof o === 'number') return Number.isFinite(o) ? null : path;
  if (o && typeof o === 'object') { for (const k in o as Record<string, unknown>) { const r = finite((o as Record<string, unknown>)[k], path + '.' + k); if (r) return r; } }
  return null;
};
describe('自动游玩', () => {
  for (const [seed, bg, mode] of [[11, 'farmer', 'standard'], [23, 'martial', 'casual'], [37, 'merchant', 'samsara']] as const) {
    it(`种子 ${seed}（${bg}/${mode}）连续游玩 150 年`, () => {
      const g = makeGame(seed, mode, bg); const st = play(g, 150);
      const bad = finite(g.player, 'player') ?? finite(calcStats(g), 'stats'); expect(bad).toBeNull();
      expect(g.player.lingshi).toBeGreaterThanOrEqual(0);
      const data = serialize(g), r = parseSave(data, checksum(data)); expect(r.ok).toBe(true);
      expect(st.maxRealm).toBeGreaterThanOrEqual(5); // 150 年至少筑基（凡界上限）
      console.log(seed, bg, mode, 'sect', JSON.stringify(g.player.sect), JSON.stringify(st), 'npcs', Object.keys(g.world.npcs).length, 'day', g.day);
    }, 120000);
  }
});
