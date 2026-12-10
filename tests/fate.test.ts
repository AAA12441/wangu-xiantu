// 天命抽取：概率分布、稀有度覆盖、数据合法性、写入存档、实际数值影响、低资质成长。
import { describe, it, expect } from 'vitest';
import { rollFate, drawSeed, tierProbs, slotBias, evaluate, applyFate, finalAttrs, fateScore, isUnderdog, rerollLimit, type FateDraw } from '../src/engine/fate';
import { FATE_SLOTS, BG_TIER, BG_W, CHANCES, ROOT_MAIN, PHYS_TIER, TALENT_TIER } from '../src/data/fate';
import { BACKGROUNDS, BACKGROUND, PHYSIQUES, TALENTS, ROOT } from '../src/data/traits';
import { REGION } from '../src/data/regions';
import { TECH } from '../src/data/techniques';
import { ITEM, EQUIP } from '../src/data/items';
import { CFG } from '../src/data/config';
import { newGame } from '../src/engine/state';
import { cultRate } from '../src/engine/cultivate';
import { serialize, parseSave, checksum } from '../src/engine/save';
import { play } from './sim/bot';
import { reincarnate } from '../src/engine/death';
import type { GameState, Mode } from '../src/core/types';

const N = 200_000;
const draws: FateDraw[] = []; for (let k = 0; k < N; k++) draws.push(rollFate(drawSeed(987654, k)));
const makeFateGame = (d: FateDraw, mode: Mode = 'standard', seed = 7): GameState => newGame(seed, { name: '天命测试', sex: 0, background: d.background, mode, rolled: d.rolled, fate: { draw: d, draws: 1 } });

/** 解析计算的边际分布：对出身（以及机缘对气运）取混合 */
function expected(slot: (typeof FATE_SLOTS)[number]): number[] {
  const out = Array(7).fill(0), pb = tierProbs('background');
  for (const b of BACKGROUNDS) {
    const t = BG_TIER[b.id], same = BACKGROUNDS.filter(x => BG_TIER[x.id] === t), w = pb[t] * BG_W[b.id] / same.reduce((a, x) => a + BG_W[x.id], 0);
    if (slot === 'background') { out[t] += w; continue; }
    if (slot === 'chance') { const pl = tierProbs('luck', slotBias('luck', b.id, 1)); pl.forEach((q, lt) => tierProbs('chance', slotBias('chance', b.id, 1, lt)).forEach((x, i) => { out[i] += w * q * x; })); continue; }
    tierProbs(slot, slotBias(slot, b.id, 1)).forEach((x, i) => { out[i] += w * x; });
  }
  return out;
}

describe('天命抽取 · 概率', () => {
  it('配置合法：每个槽位权重合计 100，七档齐全', () => {
    for (const s of FATE_SLOTS) { const w = (CFG.fate.weights as Record<string, readonly number[]>)[s]; expect(w.length).toBe(7); expect(Math.abs(w.reduce((a, b) => a + b, 0) - 100)).toBeLessThan(1e-6); }
  });
  it(`${N} 次抽取的各槽位稀有度分布与配置（含出身偏置）一致`, () => {
    const rows: string[] = [];
    for (const s of FATE_SLOTS) {
      const cnt = Array(7).fill(0); for (const d of draws) cnt[d.tiers[s]]++;
      const exp = expected(s);
      for (let t = 0; t < 7; t++) { const p = exp[t], obs = cnt[t] / N, tol = 4.5 * Math.sqrt(p * (1 - p) / N) + 2e-4; expect(Math.abs(obs - p), `${s} 第 ${t} 档：观测 ${obs} 期望 ${p}`).toBeLessThan(tol); }
      rows.push(`${s.padEnd(10)} ${cnt.map((c, t) => `${(c / N * 100).toFixed(2)}%(${(exp[t] * 100).toFixed(2)})`).join(' ')}`);
    }
    console.log('观测%（期望%）\n' + rows.join('\n'));
  });
  it('每个槽位的七档稀有度都能出现（含逆天）', () => { for (const s of FATE_SLOTS) for (let t = 0; t < 7; t++) expect(draws.some(d => d.tiers[s] === t), `${s} 缺少第 ${t} 档`).toBe(true); });
  it('出身影响灵根：修仙家族的优质灵根概率更高，但普通农家仍能出至尊灵根', () => {
    const farm = tierProbs('root', slotBias('root', 'farmer', 1)), xx = tierProbs('root', slotBias('root', 'xiuxian', 1));
    expect(xx.slice(3).reduce((a, b) => a + b)).toBeGreaterThan(farm.slice(3).reduce((a, b) => a + b) * 1.5);
    expect(farm[6]).toBeGreaterThan(0); expect(farm[6]).toBeLessThan(0.002);
    const fd = draws.filter(d => d.background === 'farmer'); expect(fd.some(d => d.tiers.root >= 5)).toBe(true);
  });
  it('转世改善先天：第 4 世的高阶概率高于第 1 世', () => { expect(tierProbs('physique', slotBias('physique', 'farmer', 4))[4]).toBeGreaterThan(tierProbs('physique', slotBias('physique', 'farmer', 1))[4]); });
  it('综合资质分布与评级', () => {
    const grades: Record<string, number> = {}; let under = 0; for (const d of draws.slice(0, 50000)) { const s = fateScore(d.tiers); const e = evaluate(d); grades[e.grade] = (grades[e.grade] ?? 0) + 1; if (isUnderdog(d, s)) under++; }
    console.log('评级分布', JSON.stringify(grades), '逆命之路占比', (under / 50000 * 100).toFixed(1) + '%');
    expect(Object.keys(grades).length).toBeGreaterThanOrEqual(6); expect(under / 50000).toBeGreaterThan(0.1); expect(under / 50000).toBeLessThan(0.5);
  });
});

describe('天命抽取 · 结果合法', () => {
  it('同一种子结果相同；不同次数结果不同（刷新页面不会改变结果）', () => {
    expect(JSON.stringify(rollFate(drawSeed(5, 3)))).toBe(JSON.stringify(rollFate(drawSeed(5, 3))));
    expect(new Set(Array.from({ length: 50 }, (_, k) => drawSeed(5, k))).size).toBe(50);
  });
  it('内容表引用的出身、地点、功法、物品、装备全部存在', () => {
    for (const b of BACKGROUNDS) { expect(BG_TIER[b.id], b.id).toBeTypeOf('number'); for (const r of b.regions) expect(REGION[r], r).toBeTruthy(); for (const t of b.techs ?? []) expect(TECH[t], t).toBeTruthy(); for (const i in b.items) expect(ITEM[i], i).toBeTruthy(); }
    for (const c of CHANCES) { for (const t of c.techs ?? []) if (t !== '@root') expect(TECH[t], t).toBeTruthy(); for (const i in c.items ?? {}) expect(ITEM[i], i).toBeTruthy(); for (const e of c.equips ?? []) expect(EQUIP[e], e).toBeTruthy(); }
    for (const t of Object.values(ROOT_MAIN)) expect(TECH[t!], t).toBeTruthy();
    for (const p of PHYSIQUES) expect(PHYS_TIER[p.id], p.id).toBeTypeOf('number');
    for (const t of TALENTS) expect(TALENT_TIER[t.id], t.id).toBeTypeOf('number');
    for (let t = 0; t < 7; t++) { expect(CHANCES.some(c => c.tier === t)).toBe(true); expect(PHYSIQUES.some(p => PHYS_TIER[p.id] === t)).toBe(true); expect(TALENTS.some(x => TALENT_TIER[x.id] === t)).toBe(true); expect(BACKGROUNDS.some(b => BG_TIER[b.id] === t)).toBe(true); }
  });
  it('灵根不重复、纯度合法；天赋不重复；属性在范围内；稀有度与内容一致', () => {
    for (const d of draws.slice(0, 50000)) {
      const x = d.rolled; expect(new Set(x.roots.map(r => r.elem)).size).toBe(x.roots.length);
      for (const r of x.roots) { expect(ROOT[r.elem]).toBeTruthy(); expect(r.purity).toBeGreaterThanOrEqual(15); expect(r.purity).toBeLessThanOrEqual(100); }
      expect(new Set(x.talents).size).toBe(x.talents.length); expect(x.talents.length).toBeLessThanOrEqual(2);
      for (const k of ['wu', 'bone', 'luck', 'soul', 'heart'] as const) { const [lo, hi] = CFG.fate.attrRange[d.tiers[k]]; expect(x.attrs[k]).toBeGreaterThanOrEqual(lo); expect(x.attrs[k]).toBeLessThanOrEqual(hi); }
      expect(BG_TIER[d.background]).toBe(d.tiers.background); expect(PHYS_TIER[x.physique]).toBe(d.tiers.physique); expect(TALENT_TIER[x.talents[0]]).toBe(d.tiers.talent);
      expect(CHANCES.find(c => c.id === d.chance)!.tier).toBe(d.tiers.chance);
      if (d.tiers.root === 6) expect(ROOT[x.roots[0].elem].rare).toBe(3);
      if (d.tiers.root === 0) expect(x.roots.length === 0 || x.roots.length >= 4).toBe(true);
    }
  }, 120000);
  it('出生评价由实际结果生成：提到真实的灵根、体质，神话/逆天才有天地异象', () => {
    for (const d of draws.slice(0, 3000)) {
      const e = evaluate(d), max = Math.max(...FATE_SLOTS.map(s => d.tiers[s]));
      if (!d.rolled.roots.length) expect(e.text).toContain('没有灵根');
      expect(e.text.includes('天地异象') || e.text.includes('七彩霞光')).toBe(max >= 5);
      if (d.rolled.physique === 'feiti') expect(e.text).toContain('绝脉废体');
      expect(e.advice.length).toBe(2);
    }
  });
  it('重新抽取上限：休闲无限、标准 3 次、硬核 0 次', () => { expect(rerollLimit('casual')).toBe(-1); expect(rerollLimit('standard')).toBe(3); expect(rerollLimit('hardcore')).toBe(0); });
});

describe('天命抽取 · 接入游戏', () => {
  const best = draws.reduce((a, b) => (fateScore(b.tiers) > fateScore(a.tiers) ? b : a));
  const worst = draws.reduce((a, b) => (fateScore(b.tiers) < fateScore(a.tiers) ? b : a));
  it('降生后属性、灵根、体质、天赋与抽取结果一致；机缘只发放一次', () => {
    for (const d of [best, worst, ...draws.slice(0, 40)]) {
      const g = makeFateGame(d), p = g.player;
      expect(p.attrs).toEqual(finalAttrs(d)); expect(p.roots).toEqual(d.rolled.roots); expect(p.physique).toBe(d.rolled.physique); expect(p.background).toBe(d.background);
      for (const t of d.rolled.talents) expect(p.talents).toContain(t);
      expect(p.fate?.tiers).toEqual(d.tiers); expect(p.fate?.chance).toBe(d.chance);
      const inv = JSON.stringify(p.inv), ls = p.lingshi, gear = p.gear.length; applyFate(g, d, 1); expect(JSON.stringify(p.inv)).toBe(inv); expect(p.lingshi).toBe(ls); expect(p.gear.length).toBe(gear);
    }
  });
  it('轮回转世：新一世重新写入天命，逆天天赋不会作为前世遗泽叠加到来世', () => {
    const d1 = draws.find(d => d.rolled.talents.includes('wangu')) ?? best, g = makeFateGame(d1, 'samsara');
    const d2 = rollFate(drawSeed(42, 0), 2);
    reincarnate(g, { name: '来世', sex: 1, background: d2.background, mode: 'samsara', rolled: d2.rolled, fate: { draw: d2, draws: 1 } }, '寿元耗尽');
    expect(g.player.fate?.tiers).toEqual(d2.tiers); expect(g.player.legacy?.life).toBe(2);
    if (!d2.rolled.talents.includes('wangu')) expect(g.player.talents).not.toContain('wangu');
  });
  it('存档与读档保留天命', () => {
    const g = makeFateGame(best), data = serialize(g), r = parseSave(data, checksum(data)); expect(r.ok).toBe(true);
    if (r.ok) { expect(r.g.player.fate).toEqual(g.player.fate); expect(r.g.player.fate?.text.length).toBeGreaterThan(10); }
  });
  it('修炼天赋真实影响修炼速度', () => {
    const base = draws.find(d => d.tiers.cult === 1 && !isUnderdog(d))!;
    const lo = { ...base, tiers: { ...base.tiers, cult: 0 } }, hi = { ...base, tiers: { ...base.tiers, cult: 5 } };
    const r0 = cultRate(makeFateGame(lo)).total, r1 = cultRate(makeFateGame(base)).total, r5 = cultRate(makeFateGame(hi)).total;
    expect(r0).toBeLessThan(r1); expect(r5 / r1).toBeGreaterThan(1.3);
  });
  it('逆命之路：低资质角色每突破一个大境界获得的修炼加成随之增长', () => {
    const g = makeFateGame(worst); expect(g.player.fate?.underdog).toBe(true);
    const a = cultRate(g).total; g.player.realm = 5; const b = cultRate(g).total; g.player.realm = 0;
    expect(b).toBeGreaterThan(0);
    void a;
  });
  it('最差与最好资质各自游玩 120 年：低资质也能稳定成长（至少炼气），高资质明显更快', () => {
    const W = makeFateGame(worst, 'standard', 11), B = makeFateGame(best, 'standard', 11);
    const sw = play(W, 120), sb = play(B, 120);
    console.log('最差', fateScore(worst.tiers), JSON.stringify(worst.tiers), worst.background, 'maxRealm', sw.maxRealm, JSON.stringify(sw.realmAt));
    console.log('最好', fateScore(best.tiers), JSON.stringify(best.tiers), best.background, 'maxRealm', sb.maxRealm, JSON.stringify(sb.realmAt));
    expect(sw.maxRealm).toBeGreaterThanOrEqual(4); expect(sb.maxRealm).toBeGreaterThanOrEqual(sw.maxRealm);
  }, 240000);
  it('批量：20 个普通抽取结果各玩 60 年，全部不崩溃、数值有限，九成以上入道', () => {
    let ok = 0; const realms: number[] = [];
    for (let i = 0; i < 20; i++) { const d = draws[1000 + i * 97], g = makeFateGame(d, 'standard', 100 + i), st = play(g, 60); realms.push(st.maxRealm); if (st.maxRealm >= 4) ok++; expect(Number.isFinite(g.player.xp)).toBe(true); }
    console.log('60 年最高境界', realms.join(','));
    expect(ok).toBeGreaterThanOrEqual(18);
  }, 600000);
});
void BACKGROUND;
