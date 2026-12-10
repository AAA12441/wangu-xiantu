// 动态世界模拟的对外接口。无论玩家是否参与，世界都会自行运转。
import type { GameState } from '../../core/types';
import { CFG } from '../../data/config';
import { REGION } from '../../data/regions';
import { simOf, setNow, aliveNpcs, localNpcs } from './history';
import { stepNpc, maintainPopulation, pruneRefs } from './npc';
import { tickSects } from './sects';
import { tickEvents, nextEventDue } from './events';
import { tickMarkets, census } from './economy';
import { tickSites } from './sitesim';
import { tickPolity } from './polity';
import { siteWorld } from '../sites';

export { createWorld } from './create';
export { addHistory, npcBio, worldStats } from './history';
export { spawnNpc, killNpc, npcPower, npcLifespan, npcAge, npcsAt, npcTitle } from './npc';
export type { SpawnOpt } from './npc';
export { sectMembers, sectPower } from './sects';
export { priceOf, sellPriceOf, marketStock, marketBuy, marketSell, marketQuote, isBlackGood } from './economy';
export { rankings, RANK_BOARD_NAMES } from './rankings';
export type { RankBoard, RankEntry } from './rankings';
export { WORLD_EVENT_KINDS, ERAS, eraCultMul, regionQi, regionDanger, favoredElem, startEvent } from './events';

/** 大跨度快进时，把整段时间切成至多这么多步；每步里每个 NPC 只做一次统计式结算 */
const MAX_CHUNKS = 200;
/** 不足一月的推进一步到位；更长的按月切分，直到触及步数上限 */
const MIN_CHUNK = 30;
const MONTH = 30;

/**
 * 推进世界 dt 天（1 … 数百万天皆可）。
 * 世界有自己的时钟：调用方先加 g.day 再调用，或调用后再加，结果一致。
 */
export function tickWorld(g: GameState, dt: number): void {
  if (!g.world || !g.world.npcs) return;
  const sim = simOf(g);
  const add = Number.isFinite(dt) && dt > 0 ? dt : 0;
  const target = Math.max(sim.day + add, Number.isFinite(g.day) ? g.day : sim.day);
  const span = target - sim.day;
  if (span <= 0) return;
  // 玩家换了地方：当地的人改用最密的模拟间隔
  const loc = g.player?.loc ?? '';
  if (loc !== sim.ploc) {
    sim.ploc = loc;
    if (REGION[loc]) {
      const t = sim.day + CFG.world.tier[0];
      for (const n of localNpcs(g, loc)) { if (n.next > t) n.next = t; }
      if (t < sim.due) sim.due = t;
    }
  }
  // 跨度越大步子越大：一年以上按两月一步，十年以上按一季一步
  const floor = span >= 3600 ? 90 : span >= 360 ? 60 : Math.min(span, MIN_CHUNK);
  const chunk = Math.max(floor, Math.ceil(span / MAX_CHUNKS));
  const quiet = chunk >= 1800 ? 2 : chunk >= 180 ? 1 : 0;
  try {
    while (sim.day < target) {
      const d = Math.min(target, Math.max(sim.day + chunk, sim.due));
      sim.day = d;
      if (d >= sim.due) stepWorld(g, d, quiet);
    }
  } finally {
    setNow(null);
  }
}

function stepWorld(g: GameState, day: number, quiet: number): void {
  const sim = simOf(g);
  setNow(day, quiet);
  if (day >= sim.evt + MONTH || nextEventDue(g) <= day) { tickEvents(g, day, Math.max(1, day - sim.evt)); sim.evt = day; }
  // NPC：到期者以累计天数做一次结算
  const list = aliveNpcs(g).slice();
  for (const n of list) if (n.alive && n.next <= day) stepNpc(g, n, day);
  if (day >= sim.sect + MONTH) { tickSects(g, day, day - sim.sect); sim.sect = day; }
  if (day >= sim.pop + MONTH) {
    maintainPopulation(g, day, day - sim.pop);
    if (Math.floor(day / 1800) !== Math.floor(sim.pop / 1800)) pruneRefs(g);
    sim.pop = day;
  }
  if (day >= sim.mkt + MONTH) { census(g); tickMarkets(g, day, day - sim.mkt); sim.mkt = day; }
  { const sw = siteWorld(g); if (day >= sw.tick + MONTH) { const dt = day - sw.tick; tickSites(g, day, dt); tickPolity(g, day, dt); } }
  let due = Math.min(sim.evt, sim.sect, sim.pop, sim.mkt) + MONTH;
  due = Math.min(due, sim.evt + MONTH, nextEventDue(g));
  for (const n of aliveNpcs(g)) if (n.next < due) due = n.next;
  sim.due = Math.max(due, day + 1);
}
