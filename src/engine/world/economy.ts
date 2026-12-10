// 动态经济：各地坊市的库存、供需压力与物价。
// 价格 = 基础价 × 物价指数 × 地区系数 × (1 + 供需压力)。买入抬价、卖出压价，
// 同一坊市买入后立刻卖出必然亏损；跨地区价差存在但被行商抹平在有限幅度内。
import type { GameState, ItemCat, ItemDef, MarketState } from '../../core/types';
import { regionMap, siteWorld } from '../sites';
import { seasonOf } from '../env';
import { ITEM, ITEMS } from '../../data/items';
import { CFG } from '../../data/config';
import { REGION, REGIONS, WORLD_HUB } from '../../data/regions';
import { SECT } from '../../data/sects';
import { WORLDS, fromLv, realmGrade, wealthAt } from '../../data/realms';
import { clamp, rand } from '../../core/rng';
import { aliveNpcs, simOf } from './history';
import { ERAS } from './events';

/** 卖出价不会超过同界最便宜进货价的这个倍数（行商套利的上限） */
const ARB_CAP = 1.12;
/** 紧缺时坊市愿意多出的收购溢价 */
const SCARCE_BONUS = 0.45;
const NORMAL_CATS: ItemCat[] = ['herb', 'ore', 'core', 'pill', 'talisman', 'array', 'seed', 'recipe'];
const BLACK_CATS: ItemCat[] = ['treasure', 'shard', 'manual', 'egg'];
const BASE_STOCK = [40, 30, 20, 12, 8, 6, 4, 3, 2, 2];
const CAT_STOCK: Partial<Record<ItemCat, number>> = { herb: 1.5, ore: 1.5, pill: 1, core: 0.8, seed: 0.8 };

interface Cand { id: string; black: boolean; target: number; cat: ItemCat }
const ASSORT = new Map<string, Map<string, Cand>>();
const MARKET_IDS: string[] = [];
const WORLD_MARKETS: string[][] = [];

export const isMarket = (region: string) => {
  const r = REGION[region];
  return !!r && (r.feats.includes('market') || r.feats.includes('black'));
};
/** 所有坊市所在地区 */
export function marketRegions(): string[] {
  if (!MARKET_IDS.length) for (const r of REGIONS) if (isMarket(r.id)) MARKET_IDS.push(r.id);
  return MARKET_IDS;
}
function marketsOfWorld(world: number): string[] {
  if (!WORLD_MARKETS.length) {
    for (let w = 0; w < WORLDS.length; w++) WORLD_MARKETS.push([]);
    for (const id of marketRegions()) WORLD_MARKETS[REGION[id].world].push(id);
  }
  return WORLD_MARKETS[world] ?? [];
}

/** 该坊市经营的货品（按世界层级、地区危险度与黑市与否决定；静态，可缓存） */
function assortment(region: string): Map<string, Cand> {
  let m = ASSORT.get(region);
  if (m) return m;
  m = new Map();
  const r = REGION[region];
  if (r && isMarket(region)) {
    const w = WORLDS[r.world];
    const gMax = realmGrade(w.capRealm);
    const gMin = Math.max(1, realmGrade(w.enterRealm) - 1);
    const gReg = realmGrade(fromLv(r.danger).realm);
    const normalMax = clamp(gReg + 2, gMin, Math.max(gMin, gMax - 1));
    const blackMax = clamp(gReg + 3, gMin, gMax);
    const hasMarket = r.feats.includes('market'), hasBlack = r.feats.includes('black');
    for (const d of ITEMS) {
      if (!d || !(d.price > 0) || !(d.grade >= 1)) continue;
      const normal = NORMAL_CATS.includes(d.cat) && d.grade >= gMin && d.grade <= normalMax;
      const rare = hasBlack && d.grade >= gMin && d.grade <= blackMax
        && (BLACK_CATS.includes(d.cat) || (NORMAL_CATS.includes(d.cat) && d.grade > normalMax));
      if (!(normal && (hasMarket || hasBlack)) && !rare) continue;
      const black = !normal;
      let t = BASE_STOCK[clamp(d.grade, 1, 10) - 1] * (CAT_STOCK[d.cat] ?? 0.5);
      if (d.cat === 'herb' && r.feats.includes('herb')) t *= 1.5;
      if (d.cat === 'ore' && r.feats.includes('mine')) t *= 1.5;
      if (black) t *= 0.4;
      if (!hasMarket) t *= 0.6;
      m.set(d.id, { id: d.id, black, target: Math.max(1, Math.round(t)), cat: d.cat });
    }
  }
  ASSORT.set(region, m);
  return m;
}

const ASSORT_LIST = new Map<string, Cand[]>();
function assortList(region: string): Cand[] {
  let l = ASSORT_LIST.get(region);
  if (!l) { l = [...assortment(region).values()]; ASSORT_LIST.set(region, l); }
  return l;
}
const CAT_LIST = new Map<string, Cand[]>();
/** 某坊市经营的某类货品 */
function catList(region: string, cat: ItemCat): Cand[] {
  const key = region + '|' + cat;
  let l = CAT_LIST.get(key);
  if (!l) {
    l = [];
    for (const c of assortment(region).values()) if (ITEM[c.id]?.cat === cat) l.push(c);
    CAT_LIST.set(key, l);
  }
  return l;
}
/** 地区系数：产地便宜、偏远之地昂贵 */
function regionMod(region: string, d: ItemDef): number {
  const r = REGION[region];
  if (!r) return 1;
  let m = 1;
  const hub = WORLD_HUB[r.world];
  if (region !== hub) {
    const l = r.links.find(x => x.to === hub);
    m += l ? Math.min(0.1, l.days * 0.012) : 0.15;
  }
  if (d.cat === 'herb') {
    if (r.feats.includes('herb') || r.gather?.some(x => x.item === d.id)) m *= 0.78;
    else if (r.type === 'city') m *= 1.05;
  } else if (d.cat === 'ore') {
    if (r.feats.includes('mine')) m *= 0.78; else m *= 1.04;
  } else if (d.cat === 'pill') {
    const k = r.sect ? SECT[r.sect]?.kind : undefined;
    if (k === 'alchemy') m *= 0.85;
  } else if (d.cat === 'core') {
    if (r.type === 'demon' || r.feats.includes('black')) m *= 0.92;
  }
  return m;
}
function markupOf(region: string, item: string): number {
  const r = REGION[region];
  if (!r) return 1;
  const c = assortment(region).get(item);
  if (c?.black) return CFG.econ.blackMarkup;
  return r.feats.includes('market') ? 1 : 1.1;
}
const pressOf = (m: MarketState | undefined, item: string) => clamp(m?.press[item] ?? 0, -1, 1);
function coreAt(g: GameState, region: string, d: ItemDef, p: number): number {
  const idx = g.world.priceIndex > 0 ? g.world.priceIndex : 1;
  return d.price * idx * regionMod(region, d) * dynMod(g, region, d) * (1 + CFG.econ.pressAmp * p);
}
/** 动态地区因素：战乱、季节、资源枯竭、秘境开启、商路。按（地区, 日）缓存 */
const DYN = new Map<string, { war: number; season: number; ore: number; secret: number; trade: number }>();
export function dynFactors(g: GameState, region: string) {
  const key = `${g.seed}:${region}:${Math.floor(g.day)}`, hit = DYN.get(key); if (hit) return hit;
  const rs = g.world.regions?.[region], owner = rs?.owner ? g.world.sects[rs.owner] : undefined;
  const war = (owner?.war ? 1 : 0) + ((rs?.chaos ?? 0) > 40 ? 1 : 0) + (g.world.events ?? []).filter(e => e.region === region && (e.kind === 'beast_tide' || e.kind === 'demon_invasion') && e.until > g.day).length;
  const m = regionMap(g, region), sw = siteWorld(g);
  let veins = 0, res = 0, secret = 0;
  if (m) for (const s of m.sites) { if (s.kind === 'vein') { veins++; res += sw.dyn[s.id]?.res ?? 1; } if ((sw.dyn[s.id]?.open ?? 0) > g.day) secret++; }
  const trade = Math.min(1, ((g.world as unknown as { polity?: { list: { type: string; power: number; world: number; alive: boolean }[] } }).polity?.list ?? []).filter(x => x.type === 'merchant' && x.alive && x.world === REGION[region]?.world).reduce((a, x) => a + x.power, 0) / 100);
  const v = { war, season: seasonOf(g.day), ore: veins ? res / veins : 1, secret, trade };
  if (DYN.size > 400) DYN.clear(); DYN.set(key, v); return v;
}
function dynMod(g: GameState, region: string, d: ItemDef): number {
  const f = dynFactors(g, region); let k = 1;
  if (d.cat === 'pill' && /heal|detox/.test(d.id)) k *= 1 + 0.18 * Math.min(3, f.war);
  if (d.cat === 'herb') k *= [0.93, 1, 0.97, 1.12][f.season];
  if (d.cat === 'ore' && f.ore < 0.35) k *= 1.25;
  if (f.secret && (d.cat === 'talisman' || (d.cat === 'pill' && /heal/.test(d.id)))) k *= 1.1;
  return k * (1 - 0.06 * f.trade);
}
/** 未取整的买入价 */
const rawBuy = (g: GameState, region: string, d: ItemDef, p: number) =>
  coreAt(g, region, d, p) * markupOf(region, d.id) * (1 + CFG.econ.taxRate);
const buyAt = (g: GameState, region: string, d: ItemDef, p: number) => Math.max(1, Math.ceil(rawBuy(g, region, d, p)));
function targetOf(region: string, d: ItemDef): number {
  return assortment(region).get(d.id)?.target ?? Math.max(2, Math.round(BASE_STOCK[clamp(d.grade, 1, 10) - 1] * 0.3));
}
/** 每成交一件对供需压力的推动 */
const stepOf = (region: string, d: ItemDef) => 0.5 / Math.max(4, targetOf(region, d));
/** 同界经营此货的坊市里最便宜的进货价（没有则 Infinity） */
function cheapestBuy(g: GameState, world: number, d: ItemDef): number {
  let best = Infinity;
  for (const id of marketsOfWorld(world)) {
    const m = g.world.markets[id];
    if (!m || !assortment(id).has(d.id)) continue;
    const b = rawBuy(g, id, d, pressOf(m, d.id));
    if (b < best) best = b;
  }
  return best;
}
function sellAt(g: GameState, region: string, d: ItemDef, p: number, stock: number, cap: number): number {
  let x = coreAt(g, region, d, p) * CFG.econ.sellRate * (1 + SCARCE_BONUS * Math.max(0, p));
  const glut = stock / targetOf(region, d);
  if (glut > 2) x *= Math.max(0.3, 2 / glut);
  return Math.max(0, Math.floor(Math.min(x, cap)));
}

/** 当前买入单价（未知物品返回 0） */
export function priceOf(g: GameState, region: string, item: string): number {
  const d = ITEM[item];
  if (!d || !(d.price > 0)) return 0;
  return buyAt(g, region, d, pressOf(g.world.markets?.[region], item));
}
/** 当前卖出单价（未知物品返回 0） */
export function sellPriceOf(g: GameState, region: string, item: string): number {
  const d = ITEM[item];
  if (!d || !(d.price > 0)) return 0;
  const m = g.world.markets?.[region];
  const world = REGION[region]?.world ?? 0;
  return sellAt(g, region, d, pressOf(m, item), m?.stock[item] ?? 0, ARB_CAP * cheapestBuy(g, world, d));
}
/** 该坊市当前在售的货品 */
export function marketStock(g: GameState, region: string): { item: string; n: number; price: number }[] {
  const m = g.world.markets?.[region];
  if (!m) return [];
  const out: { item: string; n: number; price: number }[] = [];
  for (const item in m.stock) {
    const n = m.stock[item];
    if (!(n > 0) || !ITEM[item]) continue;
    out.push({ item, n, price: priceOf(g, region, item) });
  }
  return out;
}
/** 某件货品在此是否属于黑市货 */
export function isBlackGood(region: string, item: string): boolean { return !!assortment(region).get(item)?.black; }

/** 报价：买入/卖出 n 件的总价，不改变市场 */
export function marketQuote(g: GameState, region: string, item: string, n: number, side: 'buy' | 'sell'): number {
  return side === 'buy' ? trade(g, region, item, n, true, false) : trade(g, region, item, n, false, false);
}
/** 买入 n 件（至多买空库存）：调整库存与供需，返回总花费。不动玩家的灵石与背包。 */
export function marketBuy(g: GameState, region: string, item: string, n: number): number {
  return trade(g, region, item, n, true, true);
}
/** 卖出 n 件：调整库存与供需，返回总收入。卖得越多单价越低。 */
export function marketSell(g: GameState, region: string, item: string, n: number): number {
  return trade(g, region, item, n, false, true);
}
function trade(g: GameState, region: string, item: string, n: number, buy: boolean, commit: boolean): number {
  const d = ITEM[item], m = g.world.markets?.[region];
  n = Math.floor(n);
  if (!d || !(d.price > 0) || !m || !(n > 0)) return 0;
  const step = stepOf(region, d);
  let p = pressOf(m, item), stock = Math.max(0, m.stock[item] ?? 0), total = 0;
  if (buy) {
    const k = Math.min(n, stock);
    if (k <= 0) return 0;
    for (let i = 0; i < k; i++) { total += buyAt(g, region, d, p); p = Math.min(1, p + step); }
    stock -= k;
    if (commit) {
      // 坊市税归当地势力
      const owner = g.world.regions?.[region]?.owner;
      const s = owner ? g.world.sects[owner] : undefined;
      if (s && s.alive && !s.isPlayer) s.wealth += Math.floor(total * CFG.econ.taxRate);
    }
  } else {
    const cap = ARB_CAP * cheapestBuy(g, REGION[region]?.world ?? 0, d);
    const loop = Math.min(n, 4000);
    let last = 0;
    for (let i = 0; i < loop; i++) {
      last = sellAt(g, region, d, p, stock, cap);
      total += last; p = Math.max(-1, p - step); stock++;
    }
    if (n > loop) {
      // 巨量抛售：其余部分按砸到底的价格结算
      const floor = Math.min(last, sellAt(g, region, d, -1, stock + (n - loop), cap));
      total += floor * (n - loop); stock += n - loop;
    }
  }
  if (commit) { m.press[item] = p; m.stock[item] = stock; }
  return total;
}

// ── 供需推动（NPC 买卖、战争、兽潮等） ──
/** 推动某界所有坊市中某类货品的供需压力（delta>0 紧缺涨价） */
export function pressCat(g: GameState, world: number, cat: ItemCat, delta: number, pred?: (d: ItemDef) => boolean): void {
  for (const id of marketsOfWorld(world)) {
    const m = g.world.markets?.[id];
    if (!m) continue;
    for (const c of catList(id, cat)) {
      if (pred && !pred(ITEM[c.id])) continue;
      m.press[c.id] = clamp((m.press[c.id] ?? 0) + delta, -1, 1);
    }
  }
}
/** NPC 在某地附近买卖某类货品：只影响所在世界中枢坊市与本地坊市的一件随机货品 */
export function npcTrade(g: GameState, region: string, cat: ItemCat, delta: number): void {
  const r = REGION[region];
  if (!r) return;
  const at = g.world.markets?.[region] ? region : WORLD_HUB[r.world];
  const m = g.world.markets?.[at];
  if (!m) return;
  const list = catList(at, cat);
  if (!list.length) return;
  const c = list[Math.floor(rand(g) * list.length)];
  m.press[c.id] = clamp((m.press[c.id] ?? 0) + delta, -1, 1);
  // 买走库存 / 卖入库存
  const s = m.stock[c.id] ?? 0;
  m.stock[c.id] = Math.max(0, s + (delta > 0 ? -1 : 1));
}

/** 产出宗门对某界货源的倍率（炼丹房→丹药，灵药园→灵草，矿场/炼器阁→矿材） */
function producerMul(g: GameState, world: number, cat: ItemCat): number {
  let lv = 0, any = false;
  for (const id in g.world.sects) {
    const s = g.world.sects[id];
    if (!s.alive || s.world !== world) continue;
    any = true;
    if (cat === 'pill') lv += (s.b.alchemy ?? 0) + (s.kind === 'alchemy' ? 4 : 0);
    else if (cat === 'herb' || cat === 'seed') lv += (s.b.garden ?? 0) + (s.kind === 'alchemy' ? 2 : 0);
    else if (cat === 'ore') lv += (s.b.mine ?? 0) + (s.kind === 'forge' ? 3 : 0);
    else if (cat === 'talisman' || cat === 'array') lv += (s.b.library ?? 0) * 0.5 + (s.kind === 'formation' || s.kind === 'talisman' ? 4 : 0);
    else lv += 3;
  }
  if (!any) return 0.8;
  return clamp(0.55 + lv * 0.035, 0.55, 1.5);
}
function restock(g: GameState, region: string, m: MarketState, full: boolean, mulCache: Map<string, number>): void {
  const world = REGION[region].world;
  const asm = assortment(region);
  const mul: Partial<Record<ItemCat, number>> = {};
  for (const c of assortList(region)) {
    let pm = mul[c.cat];
    if (pm === undefined) {
      const key = world + c.cat;
      pm = mulCache.get(key);
      if (pm === undefined) { pm = producerMul(g, world, c.cat); mulCache.set(key, pm); }
      mul[c.cat] = pm;
    }
    const target = Math.max(1, Math.round(c.target * pm));
    const cur = m.stock[c.id] ?? 0;
    if (cur === target) continue;
    if (cur > target) { m.stock[c.id] = cur - Math.ceil((cur - target) * 0.3); continue; }
    // 稀有货不一定到货；缺货推高价格
    if (rand(g) < (c.black ? 0.6 : 0.9)) m.stock[c.id] = full ? target : cur + Math.ceil((target - cur) * 0.5);
    else if (!full && cur === 0) m.press[c.id] = clamp((m.press[c.id] ?? 0) + 0.08, -1, 1);
  }
  // 不经营的货（玩家卖入的）慢慢被消化
  for (const id in m.stock) {
    if (asm.has(id)) continue;
    const left = Math.floor(m.stock[id] * 0.6);
    if (left > 0) m.stock[id] = left; else delete m.stock[id];
    if (m.press[id]) m.press[id] = Math.abs(m.press[id]) < 0.05 ? 0 : m.press[id] * 0.6;
  }
}

/** 开局建立全部坊市 */
export function initMarkets(g: GameState): void {
  g.world.markets = {};
  for (const id of marketRegions()) {
    const m: MarketX = { stock: {}, press: {}, restock: g.day + 30, last: g.day };
    g.world.markets[id] = m;
    restock(g, id, m, true, new Map());
    for (const c of assortment(id).values()) m.press[c.id] = Math.round((rand(g) * 0.3 - 0.15) * 100) / 100;
  }
}

/** 统计流通灵石与人均富裕度（富裕度 = 身家 / 同阶典型身家，用来做物价指数） */
export function census(g: GameState): void {
  const sim = simOf(g);
  let money = 0, ratio = 0, cnt = 0;
  for (const n of aliveNpcs(g)) {
    money += n.wealth;
    ratio += Math.min(20, n.wealth / wealthAt(n.realm)); cnt++;
  }
  for (const id in g.world.sects) { const s = g.world.sects[id]; if (s.alive) money += s.wealth; }
  g.world.money = Math.round(money);
  sim.ratio = cnt ? ratio / cnt : 1;
  if (!(sim.baseMoney > 0)) { sim.baseMoney = Math.max(1, g.world.money); sim.baseRatio = Math.max(0.05, sim.ratio); }
}

interface Push { cat: ItemCat; d: number; pred?: (d: ItemDef) => boolean }
const isHeal = (d: ItemDef) => d.use?.t === 'heal';
const isHealMp = (d: ItemDef) => d.use?.t === 'heal' || d.use?.t === 'mp';
const isXp = (d: ItemDef) => d.use?.t === 'xp';
const isLingshiOre = (d: ItemDef) => d.id === 'lingshi_ore';
/** 持续性事件与宗门战争对各界供需的每月推动 */
function worldPushes(g: GameState, day: number): Push[][] {
  const w = g.world;
  const out: Push[][] = WORLDS.map(() => []);
  for (const ev of w.events) {
    if (ev.until <= day) continue;
    const ws = ev.world !== undefined ? [ev.world] : ev.region && REGION[ev.region] ? [REGION[ev.region].world] : [];
    if (ev.kind === 'world_war' && typeof ev.data?.w2 === 'number') ws.push(ev.data.w2);
    for (const wd of ws) {
      const o = out[wd];
      if (!o) continue;
      switch (ev.kind) {
        case 'world_war': o.push({ cat: 'pill', d: 0.07 }, { cat: 'talisman', d: 0.06 }, { cat: 'ore', d: 0.04 }); break;
        case 'demon_invasion': o.push({ cat: 'pill', d: 0.05 }, { cat: 'talisman', d: 0.05 }); break;
        case 'beast_tide': o.push({ cat: 'core', d: -0.07 }, { cat: 'pill', d: 0.03, pred: isHeal }); break;
        case 'secret': case 'ruin': o.push({ cat: 'pill', d: 0.06, pred: isHealMp }); break;
        case 'qi_drought': o.push({ cat: 'pill', d: 0.05, pred: isXp }, { cat: 'herb', d: 0.04 }); break;
        case 'qi_revive': o.push({ cat: 'herb', d: -0.05 }); break;
        case 'price_surge': o.push({ cat: 'ore', d: 0.05, pred: isLingshiOre }); break;
        default: break;
      }
    }
  }
  // 宗门战争：丹药与矿材（法器）需求上升
  const wars: number[] = WORLDS.map(() => 0);
  for (const id in w.sects) { const s = w.sects[id]; if (s.alive && s.war) wars[s.world]++; }
  for (let wd = 0; wd < wars.length; wd++) {
    const n = Math.min(4, wars[wd]);
    if (n > 0) out[wd].push({ cat: 'pill', d: 0.02 * n }, { cat: 'ore', d: 0.015 * n });
  }
  return out;
}
type MarketX = MarketState & { last?: number };

/**
 * 坊市结算：供需回归、事件影响、补货、物价指数。
 * 分层：玩家所在世界的坊市每月结算，其余世界每季结算（各自按累计天数一次算清）。
 */
export function tickMarkets(g: GameState, day: number, elapsed: number): void {
  const w = g.world, sim = simOf(g);
  const mulCache = new Map<string, number>();
  const pushes = worldPushes(g, day);
  const pw = REGION[g.player?.loc ?? '']?.world ?? -1;
  for (const id of marketRegions()) {
    const m = w.markets[id] as MarketX | undefined;
    if (!m || day < m.restock) continue;
    const world = REGION[id].world;
    const el = Math.max(1, day - (m.last ?? day - elapsed));
    m.last = day;
    const months = el / 30;
    const keep = Math.pow(1 - CFG.econ.revert, months);
    const press = m.press;
    for (const c of assortList(id)) {
      const v = press[c.id];
      if (v) press[c.id] = Math.abs(v * keep) < 0.002 ? 0 : v * keep;
    }
    // 按月累加，封顶三个月的量
    const k = Math.min(3, months);
    for (const p of pushes[world]) {
      for (const c of catList(id, p.cat)) {
        if (p.pred && !p.pred(ITEM[c.id])) continue;
        m.press[c.id] = clamp((m.press[c.id] ?? 0) + p.d * k, -1, 1);
      }
    }
    restock(g, id, m, el >= 360, mulCache);
    m.restock = day + (world === pw ? 30 : 90);
  }
  // 物价指数：随人均富裕度缓慢漂移，时代与灵石风波叠加其上
  let target = clamp(Math.pow(Math.max(0.05, sim.ratio / Math.max(0.05, sim.baseRatio)), 0.5), 0.6, 2.2);
  target *= ERAS[w.era?.id]?.price ?? 1;
  for (const ev of w.events) {
    if (ev.kind === 'price_surge' && ev.until > day) target *= Number(ev.data?.mul) || 1.4;
  }
  const a = 1 - Math.exp(-elapsed / 180);
  w.priceIndex = clamp(w.priceIndex + (target - w.priceIndex) * a, 0.4, 4);
}
