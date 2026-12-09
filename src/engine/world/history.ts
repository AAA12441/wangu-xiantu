// 世界模拟的底座：模拟时钟、运行时缓存、世界史与人物生平。
// 其余世界模块都依赖这里，这里不依赖它们。
import type { GameState, HistoryEntry, NPC, WorldState } from '../../core/types';
import { CFG } from '../../data/config';

/** 世界模拟的簿记（随存档保存在 world.sim 上；types.ts 只读，所以类型放在这里） */
export interface SimState {
  /** 世界已经模拟到的日子 */ day: number;
  /** 下一次有事可做的日子（之前的日子直接跳过） */ due: number;
  /** 各子系统上次结算日 */ sect: number; evt: number; mkt: number; pop: number;
  /** 下一届宗门大比 */ tourney: number;
  /** 开局时的灵石总量与人均富裕度（防通胀基准） */ baseMoney: number; baseRatio: number; ratio: number;
  /** 上次看到的玩家所在地 */ ploc: string;
  /** 新宗门编号 */ nextSect: number;
  /** 统计计数（突破、飞升、结缘、战争……），供测试与界面使用 */ stat: Record<string, number>;
}
export type WorldX = WorldState & { sim: SimState };
/** NPC 的运行时附加字段：上次模拟日、是否载入史册 */
export type SimNPC = NPC & { last?: number; nb?: number };

export function simOf(g: GameState): SimState {
  const w = g.world as WorldX;
  if (!w.sim) {
    w.sim = {
      day: g.day, due: g.day, sect: g.day, evt: g.day, mkt: g.day, pop: g.day, tourney: g.day + 1800,
      baseMoney: 0, baseRatio: 1, ratio: 1, ploc: '', nextSect: 1, stat: {},
    };
  }
  return w.sim;
}
export function stat(g: GameState, k: string, n = 1): void {
  const s = simOf(g).stat; s[k] = (s[k] ?? 0) + n;
}
/** 统计计数的只读副本 */
export function worldStats(g: GameState): Record<string, number> { return { ...simOf(g).stat }; }

// ── 模拟进行中的「当前日」与静默程度（大跨度快进时只记大事） ──
let NOW: number | null = null;
let QUIET = 0;
export function setNow(day: number | null, quiet = 0): void { NOW = day; QUIET = quiet; }
/** 当前日：模拟中取模拟时钟，否则取 g.day */
export function curDay(g: GameState): number { return NOW ?? g.day; }
export const quietLevel = () => QUIET;

// ── 运行时缓存（不进存档）：存活名单与地区索引 ──
interface Cache { alive: NPC[]; byRegion: Map<string, NPC[]> | null; nextId: number; dirty: boolean }
const CACHE = new WeakMap<WorldState, Cache>();
function cacheOf(g: GameState): Cache {
  let c = CACHE.get(g.world);
  if (!c) { c = { alive: [], byRegion: null, nextId: -1, dirty: true }; CACHE.set(g.world, c); }
  if (c.dirty || c.nextId !== g.world.nextId) {
    c.alive = [];
    const npcs = g.world.npcs;
    for (const k in npcs) { const n = npcs[k]; if (n.alive) c.alive.push(n); }
    c.byRegion = null; c.nextId = g.world.nextId; c.dirty = false;
  }
  return c;
}
/** 存活 NPC（按 id 升序）。不要修改返回的数组。 */
export function aliveNpcs(g: GameState): NPC[] { return cacheOf(g).alive; }
export function markDirty(g: GameState): void { const c = CACHE.get(g.world); if (c) c.dirty = true; }
function regionIndex(g: GameState): Map<string, NPC[]> {
  const c = cacheOf(g);
  if (!c.byRegion) {
    const m = new Map<string, NPC[]>();
    for (const n of c.alive) { const a = m.get(n.loc); if (a) a.push(n); else m.set(n.loc, [n]); }
    c.byRegion = m;
  }
  return c.byRegion;
}
const EMPTY: NPC[] = [];
/** 某地的存活 NPC（内部用，返回索引中的数组，勿修改） */
export function localNpcs(g: GameState, region: string): NPC[] {
  return regionIndex(g).get(region) ?? EMPTY;
}
/** 移动 NPC 并同步地区索引 */
export function moveNpc(g: GameState, n: NPC, to: string): void {
  if (n.loc === to) return;
  const c = cacheOf(g);
  if (c.byRegion && n.alive) {
    const a = c.byRegion.get(n.loc);
    if (a) { const i = a.indexOf(n); if (i >= 0) a.splice(i, 1); }
    const b = c.byRegion.get(to); if (b) b.push(n); else c.byRegion.set(to, [n]);
  }
  n.loc = to;
}

// ── 世界史 ──
/** 记入世界史。major 同时进入近期要闻；条数上限取自 CFG.save，裁剪时优先保留大事。 */
export function addHistory(g: GameState, e: Omit<HistoryEntry, 'day'> & { day?: number }): void {
  const w = g.world;
  const entry: HistoryEntry = { day: e.day ?? curDay(g), kind: e.kind, text: e.text };
  if (e.npc !== undefined) entry.npc = e.npc;
  if (e.sect !== undefined) entry.sect = e.sect;
  if (e.major) entry.major = true;
  if (!w.history) w.history = [];
  if (!w.news) w.news = [];
  w.history.push(entry);
  if (e.npc !== undefined) { const n = w.npcs?.[e.npc] as SimNPC | undefined; if (n) n.nb = 1; }
  const max = CFG.save.historyMax;
  if (w.history.length > max) trimHistory(w.history, max);
  if (entry.major) {
    w.news.push(entry);
    if (w.news.length > CFG.save.newsMax) w.news.splice(0, w.news.length - CFG.save.newsMax);
  }
}
function trimHistory(h: HistoryEntry[], max: number): void {
  let majors = 0;
  for (const x of h) if (x.major) majors++;
  // 大事最多占七成，其余位置留给近年的琐事
  const dropMajor = majors > max * 0.7;
  for (let i = 0; i < h.length; i++) {
    if (!!h[i].major === dropMajor) { h.splice(i, 1); return; }
  }
  h.shift();
}
/** 模拟内部使用：大跨度快进时按静默程度略去琐事 */
export function note(g: GameState, e: Omit<HistoryEntry, 'day'> & { day?: number }, keep = 0.3): void {
  if (!e.major && QUIET > 0) {
    // 用条目文本做一个确定性的取舍，不消耗随机数
    let h = 0;
    for (let i = 0; i < e.text.length; i++) h = (h * 31 + e.text.charCodeAt(i)) | 0;
    const u = ((h >>> 0) % 1000) / 1000;
    if (u > (QUIET > 1 ? keep * 0.4 : keep)) return;
  }
  addHistory(g, e);
}

/** 记入人物生平（上限 CFG.world.bioMax：保留出身，挤掉最早的经历） */
export function npcBio(npc: NPC, day: number, text: string): void {
  if (!npc.bio) npc.bio = [];
  npc.bio.push({ day, text });
  const max = CFG.world.bioMax;
  if (npc.bio.length > max) npc.bio.splice(1, npc.bio.length - max);
}
