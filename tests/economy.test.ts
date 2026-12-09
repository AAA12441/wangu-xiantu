// 动态经济：买卖价差、压价、供需回归、跨地套利上限。
import { describe, it, expect } from 'vitest';
import { createWorld, tickWorld, priceOf, sellPriceOf, marketStock, marketBuy, marketSell, marketQuote } from '../src/engine/world';
import { REGION, REGIONS } from '../src/data/regions';
import { ITEM } from '../src/data/items';
import { CFG } from '../src/data/config';
import type { GameState } from '../src/core/types';

function mk(seed: number): GameState {
  const g = {
    v: 1, seed, rng: seed, day: 0, hour: 0,
    player: { loc: 'qingshi', rel: {}, later: [], realm: 0, stage: 0, name: '测试' } as any,
    world: {} as any, log: [], prompts: [], nextPid: 1, nextUid: 1, settings: {} as any, meta: {} as any,
  } as GameState;
  createWorld(g);
  return g;
}
const MARKETS = REGIONS.filter(r => r.feats.includes('market') || r.feats.includes('black')).map(r => r.id);
/** 在若干坊市上试做一笔交易，随后把该货品的库存与供需复原 */
function trial<T>(g: GameState, markets: string[], item: string, f: (h: GameState) => T): T {
  const saved = markets.map(m => [g.world.markets[m].stock[item], g.world.markets[m].press[item]] as const);
  const out = f(g);
  markets.forEach((m, i) => {
    const mk = g.world.markets[m];
    if (saved[i][0] === undefined) delete mk.stock[item]; else mk.stock[item] = saved[i][0];
    if (saved[i][1] === undefined) delete mk.press[item]; else mk.press[item] = saved[i][1];
  });
  return out;
}

function roundTrips(g: GameState) {
  let checked = 0;
  for (const m of MARKETS) {
    for (const { item, n, price } of marketStock(g, m)) {
      expect(Number.isFinite(price) && price > 0, `${m}/${item}`).toBe(true);
      expect(price).toBe(priceOf(g, m, item));
      const sp = sellPriceOf(g, m, item);
      expect(Number.isFinite(sp) && sp >= 0).toBe(true);
      expect(sp, `${m}/${item} sell<buy`).toBeLessThan(price);
      for (const k of [1, Math.min(n, 5), n]) {
        const [cost, back] = trial(g, [m], item, h => [marketBuy(h, m, item, k), marketSell(h, m, item, k)]);
        expect(cost).toBeGreaterThan(0);
        expect(back, `${m}/${item} x${k}: buy ${cost} sell ${back}`).toBeLessThan(cost);
        checked++;
      }
    }
  }
  return checked;
}
/** 同界两地倒卖的最大利润率 */
function maxArbitrage(g: GameState) {
  let best = -1, where = '';
  for (const a of MARKETS) for (const b of MARKETS) {
    if (a === b || REGION[a].world !== REGION[b].world) continue;
    for (const { item, n } of marketStock(g, a)) {
      for (const k of [1, Math.min(n, 10)]) {
        const [cost, gain] = trial(g, [a, b], item, h => [marketBuy(h, a, item, k), marketSell(h, b, item, k)]);
        const margin = (gain - cost) / cost;
        if (margin > best) { best = margin; where = `${item} ${a}->${b} x${k}`; }
      }
    }
  }
  return { best, where };
}

describe('经济', () => {
  it('每个坊市都有货，品阶与世界相称；未知物品安全处理', () => {
    const g = mk(1);
    expect(Object.keys(g.world.markets).sort()).toEqual([...MARKETS].sort());
    for (const m of MARKETS) {
      const stock = marketStock(g, m);
      expect(stock.length, m).toBeGreaterThan(3);
      for (const s of stock) expect(ITEM[s.item], s.item).toBeTruthy();
    }
    const g0 = Math.max(...marketStock(g, 'yunlan').map(s => ITEM[s.item].grade));
    const g3 = Math.min(...marketStock(g, 'nantian').map(s => ITEM[s.item].grade));
    expect(g0).toBeLessThan(g3);
    expect(priceOf(g, 'yunlan', 'no_such_item')).toBe(0);
    expect(sellPriceOf(g, 'yunlan', 'no_such_item')).toBe(0);
    expect(marketBuy(g, 'yunlan', 'no_such_item', 5)).toBe(0);
    expect(marketSell(g, 'yunlan', 'no_such_item', 5)).toBe(0);
    expect(marketBuy(g, 'qingshi', 'herb1', 1)).toBe(0);
    expect(marketStock(g, 'qingshi')).toEqual([]);
    expect(marketStock(g, 'yunlan').some(s => s.item === 'no_such_item')).toBe(false);
  });
  it('黑市出售更稀有的货并加价', () => {
    const g = mk(1);
    const normal = new Set(marketStock(g, 'danding').map(s => s.item));
    const rare = marketStock(g, 'youming').filter(s => !normal.has(s.item));
    expect(rare.length).toBeGreaterThan(0);
    const top = rare.sort((a, b) => ITEM[b.item].grade - ITEM[a.item].grade)[0];
    expect(top.price).toBeGreaterThan(ITEM[top.item].price * g.world.priceIndex * 1.2);
  });
  it('产地便宜：药谷的灵草比匠城便宜，匠城的矿比药谷便宜', () => {
    const g = mk(1);
    for (const m of Object.values(g.world.markets)) m.press = {};
    expect(priceOf(g, 'danding', 'herb2')).toBeLessThan(priceOf(g, 'tiangong', 'herb2'));
    expect(priceOf(g, 'tiangong', 'ore2')).toBeLessThan(priceOf(g, 'danding', 'ore2'));
  });
  it('买入后立刻卖出必亏（所有坊市所有货品）', () => {
    const g = mk(2);
    expect(roundTrips(g)).toBeGreaterThan(300);
  }, 120000);
  it('世界运转两百年后依然必亏，价格有限且为正', () => {
    const g = mk(3);
    for (let i = 0; i < 200; i++) { g.day += 360; tickWorld(g, 360); }
    expect(roundTrips(g)).toBeGreaterThan(300);
    const { best, where } = maxArbitrage(g);
    expect(best, where).toBeLessThan(0.6);
  }, 120000);
  it('买入抬价、买空即止；大量抛售逐步压价', () => {
    const g = mk(4);
    const item = marketStock(g, 'tianshu').filter(s => s.price >= 50).sort((a, b) => b.n - a.n)[0];
    const p0 = priceOf(g, 'tianshu', item.item);
    expect(marketQuote(g, 'tianshu', item.item, 1, 'buy')).toBe(p0);
    expect(priceOf(g, 'tianshu', item.item)).toBe(p0);
    const cost = marketBuy(g, 'tianshu', item.item, item.n + 50);
    expect(cost).toBeGreaterThan(p0 * item.n * 0.99);
    expect(marketStock(g, 'tianshu').some(s => s.item === item.item)).toBe(false);
    expect(priceOf(g, 'tianshu', item.item)).toBeGreaterThan(p0);
    expect(marketBuy(g, 'tianshu', item.item, 1)).toBe(0);

    const h = mk(4);
    const herb = marketStock(h, 'yunlan').filter(s => sellPriceOf(h, 'yunlan', s.item) >= 20)[0].item;
    const s0 = sellPriceOf(h, 'yunlan', herb);
    expect(s0).toBeGreaterThan(0);
    const first = marketSell(h, 'yunlan', herb, 10);
    const s1 = sellPriceOf(h, 'yunlan', herb);
    const big = marketSell(h, 'yunlan', herb, 500);
    const s2 = sellPriceOf(h, 'yunlan', herb);
    expect(first).toBeLessThanOrEqual(s0 * 10);
    expect(s1).toBeLessThanOrEqual(s0);
    expect(s2).toBeLessThan(s0 * 0.5);
    expect(big / 500).toBeLessThan(s0 * 0.6);
    // 巨量抛售不会卡死，也不会卖出天价
    const huge = marketSell(h, 'yunlan', herb, 1e6);
    expect(Number.isFinite(huge)).toBe(true);
    expect(huge / 1e6).toBeLessThanOrEqual(s2);
  });
  it('供需压力随时间回归，库存补货', () => {
    const g = mk(5);
    const item = marketStock(g, 'yunlan')[0].item;
    const n0 = g.world.markets.yunlan.stock[item];
    marketBuy(g, 'yunlan', item, n0);
    const hi = g.world.markets.yunlan.press[item];
    expect(hi).toBeGreaterThan(0.3);
    for (let i = 0; i < 24; i++) { g.day += 30; tickWorld(g, 30); }
    expect(Math.abs(g.world.markets.yunlan.press[item] ?? 0)).toBeLessThan(hi * 0.5);
    expect(g.world.markets.yunlan.stock[item]).toBeGreaterThan(0);
    for (const m of Object.values(g.world.markets)) {
      for (const k in m.press) { expect(m.press[k]).toBeGreaterThanOrEqual(-1); expect(m.press[k]).toBeLessThanOrEqual(1); }
      for (const k in m.stock) expect(m.stock[k]).toBeGreaterThanOrEqual(0);
    }
  });
  it('跨地套利存在上限（单程利润率 < 60%）', () => {
    for (const seed of [6, 7]) {
      const g = mk(seed);
      // 人为制造极端行情：一地过剩，一地奇缺
      for (const id of MARKETS) {
        const m = g.world.markets[id];
        for (const k in m.stock) m.press[k] = id === 'danding' || id === 'lingdu' || id === 'nantian' ? -1 : 1;
      }
      const { best, where } = maxArbitrage(g);
      expect(best, where).toBeLessThan(0.6);
      expect(best, '极端行情下应当有利可图').toBeGreaterThan(0);
    }
    expect(CFG.econ.sellRate).toBeLessThan(1);
  }, 120000);
});
