// 天时：昼夜、四季、天气、血月、灵气潮汐。全部由（地区, 日期）确定性推出，不占存档。
// 对玩法的影响集中在 envEffects：修炼倍率、移动耗时、遭遇倾向、事件条件。
import type { Elem, GameState } from '../core/types';
import { REGION } from '../data/regions';
import { hashSeed, rand } from '../core/rng';
import { monthOf } from '../core/time';
import { TECH } from '../data/techniques';

export type Season = 0 | 1 | 2 | 3;
export const SEASON_NAMES = ['春', '夏', '秋', '冬'];
export type Sky = 'clear' | 'rain' | 'storm' | 'snow' | 'blizzard' | 'sandstorm' | 'fog' | 'bloodmist' | 'cloud';
export const SKY_NAMES: Record<Sky, string> = { clear: '晴', rain: '雨', storm: '雷暴', snow: '雪', blizzard: '大雪', sandstorm: '沙尘暴', fog: '浓雾', bloodmist: '血雾', cloud: '云海' };
export interface Env {
  season: Season; month: number; night: boolean; sky: Sky;
  /** 血月：每隔数月的满月夜，魔功大盛 */ bloodMoon: boolean;
  /** 灵气潮汐：灵气复苏时代或世界事件期间 */ qiTide: boolean;
  /** 天地异象：极罕见，奇物出世的征兆 */ omen: boolean;
}
export const seasonOf = (day: number): Season => { const m = monthOf(day); return (m <= 3 ? 0 : m <= 6 ? 1 : m <= 9 ? 2 : 3) as Season; };
/** 夜晚：戌亥子丑寅 */
export const isNight = (hour: number) => { const h = ((hour % 12) + 12) % 12; return h <= 2 || h >= 10; };
const DESERTISH = new Set(['battlefield', 'forbidden']);
export function skyOf(day: number, region: string): Sky {
  const reg = REGION[region]; if (!reg) return 'clear';
  if (['mine', 'cave', 'tomb'].includes(reg.type)) return 'clear';
  const v = rand({ rng: hashSeed(region + ':' + Math.floor(day)) }), s = seasonOf(day);
  if (reg.type === 'demon') return v < 0.5 ? 'bloodmist' : v < 0.6 ? 'fog' : 'clear';
  if (reg.type === 'rift' || reg.type === 'star') return 'clear';
  if (reg.world >= 3) return v < 0.45 ? 'cloud' : v < 0.55 ? 'fog' : v < 0.6 ? 'storm' : 'clear';
  if (DESERTISH.has(reg.type) && v < 0.14) return 'sandstorm';
  if (s === 3) return v < 0.22 ? 'snow' : v < 0.3 ? 'blizzard' : v < 0.4 ? 'fog' : 'clear';
  if (s === 1) return v < 0.18 ? 'rain' : v < 0.28 ? 'storm' : v < 0.34 ? 'fog' : 'clear';
  if (s === 0) return v < 0.26 ? 'rain' : v < 0.3 ? 'storm' : v < 0.42 ? 'fog' : 'clear';
  return v < 0.16 ? 'rain' : v < 0.3 ? 'fog' : 'clear';
}
export function bloodMoonOn(day: number, world: number): boolean {
  const d = Math.floor(day), m = Math.floor(d / 30), dom = d % 30;
  return dom >= 14 && dom <= 15 && rand({ rng: hashSeed(`bm:${world}:${m}`) }) < 0.17;
}
export function envOf(g: GameState, region = g.player.loc): Env {
  const reg = REGION[region], w = reg?.world ?? 0, day = g.day;
  const tide = g.world?.era?.id === 'revive' || (g.world?.events ?? []).some(e => e.kind === 'qi_revive' && e.until > day && (e.world ?? REGION[e.region ?? '']?.world ?? w) === w);
  return {
    season: seasonOf(day), month: monthOf(day), night: isNight(g.hour), sky: skyOf(day, region),
    bloodMoon: bloodMoonOn(day, w) && isNight(g.hour), qiTide: tide,
    omen: rand({ rng: hashSeed(`omen:${region}:${Math.floor(day / 10)}`) }) < 0.02,
  };
}
export function envLabel(e: Env): string {
  return `${SEASON_NAMES[e.season]} · ${e.night ? '夜' : '昼'} · ${SKY_NAMES[e.sky]}${e.bloodMoon ? ' · 血月' : ''}${e.qiTide ? ' · 灵潮' : ''}${e.omen ? ' · 异象' : ''}`;
}
/** 天时对修炼的倍率 */
export function envCultMul(g: GameState): { v: number; why: string[] } {
  const e = envOf(g), p = g.player, roots = new Set<Elem>(p.roots.map(r => r.elem)), why: string[] = [];
  let v = 1;
  if (e.sky === 'storm' && roots.has('thunder')) { v *= 1.3; why.push('雷暴引雷入体'); }
  if ((e.sky === 'snow' || e.sky === 'blizzard') && (roots.has('ice') || roots.has('water'))) { v *= 1.15; why.push('风雪助长寒气'); }
  if (e.season === 1 && roots.has('fire')) { v *= 1.08; why.push('盛夏火旺'); }
  if (e.season === 0 && roots.has('wood')) { v *= 1.1; why.push('春木生发'); }
  if (e.season === 2 && roots.has('metal')) { v *= 1.08; why.push('秋金肃杀'); }
  if (!e.night && p.physique === 'taiyang') { v *= 1.1; why.push('烈日'); }
  if (e.night && (roots.has('dark') || p.physique === 'tunling' || p.physique === 'jiuyou' || p.physique === 'taiyin')) { v *= 1.1; why.push('夜色'); }
  if (e.bloodMoon && ((p.mainTech && TECH[p.mainTech]?.path === 'demon') || p.karma < -30)) { v *= 1.35; why.push('血月当空'); }
  if (e.qiTide) { v *= 1.1; why.push('灵气潮汐'); }
  return { v, why };
}
/** 天时对徒步移动的耗时倍率（境界越低影响越大） */
export function envMoveMul(g: GameState, region = g.player.loc): number {
  const e = envOf(g, region), low = g.player.realm < 5;
  const k: Partial<Record<Sky, number>> = { rain: 1.15, storm: 1.3, snow: 1.3, blizzard: 1.8, sandstorm: 1.6, fog: 1.2 };
  return 1 + ((k[e.sky] ?? 1) - 1) * (low ? 1 : 0.4) + (e.night ? 0.15 : 0);
}
