// 自动化数值模拟：世界长期运行、战斗、突破、存档、奇遇数据完整性
import { describe, it, expect } from 'vitest';
import * as G from '../src/game';
import { autoBattle } from '../src/combat';
import { EVENTS } from '../src/events';
import { REALMS, PHYS, ARTS, ITEM_MAP, LOC_MAP } from '../src/data';
import { ranking } from '../src/sim';

const mk = (phys = 'fan', mode: any = 'normal') => G.newGame(1, { name: '测', sex: 0, mode, origin: 'farm', phys, a: { wu: 15, gen: 15, luck: 15, soul: 15, body: 15, fu: 15, heart: 15 }, temper: '沉稳' });

describe('数据', () => {
  it('内容规模达标', () => { expect(PHYS.length).toBeGreaterThanOrEqual(30); expect(ARTS.length).toBeGreaterThanOrEqual(60); expect(EVENTS.length).toBeGreaterThanOrEqual(100); expect(REALMS.length).toBe(40); });
  it('奇遇引用的物品与地点都存在', () => { const chk = (e: any) => { if (e?.item) expect(ITEM_MAP[e.item[0]], e.item[0]).toBeTruthy(); if (e?.reveal) expect(LOC_MAP[e.reveal]).toBeTruthy(); if (e?.win) chk(e.win); }; for (const ev of EVENTS) for (const c of ev.ch) for (const o of c.o) chk(o.e); });
});
describe('世界模拟', () => {
  it('运行600年不崩溃，人口稳定，有人突破也有人陨落', () => {
    const g = mk('fan', 'observer'); const t0 = Date.now();
    for (let y = 0; y < 600; y++) G.advance(g, 12);
    const alive = g.w.npcs.filter(n => n.alive); const top = ranking(g, false)[0].n;
    console.log(`600年耗时${Date.now() - t0}ms 在世${alive.length} 最强:${top.n} ${REALMS[top.realm].name} 势力${g.w.sects.filter(s => s.alive).length} 大事${g.w.chron.length} 大帝:${g.w.emperorName || '无'}`);
    const dist: Record<string, number> = {}; for (const n of alive) dist[REALMS[n.realm].group] = (dist[REALMS[n.realm].group] || 0) + 1; console.log(JSON.stringify(dist));
    expect(alive.length).toBeGreaterThan(60); expect(alive.length).toBeLessThan(200); expect(g.w.chron.some(c => c.k === 'death')).toBe(true); expect(REALMS[top.realm].gi).toBeGreaterThanOrEqual(5);
  });
});
describe('玩家成长', () => {
  it('首次突破在十余次吐纳内', () => { const g = mk(); let n = 0; while (g.p.xp < G.need(g.p) && n < 40) { G.meditate(g, 1); n++; } console.log('首破吐纳次数', n); expect(n).toBeLessThanOrEqual(15); expect(['ok', 'fail']).toContain(G.tryBreak(g)); });
  it('各体质成长时间与寿元（自动闭关+渡劫）', () => {
    for (const ph of ['fan', 'zhanti', 'tiandu', 'feimai', 'hundun']) {
      const g = mk(ph); g.p.inv.p_heal = 99; let guard = 0;
      while (!g.dead && g.p.realm < 20 && guard++ < 4000) {
        if (g.p.xp >= G.need(g.p)) { const r = G.tryBreak(g); if (r === 'trib') { const plan = G.tribPlan(g); let hp = g.p.hp; for (const w of plan.waves) { hp = G.tribWave(g, w, g.p.mp > G.pStats(g).mp * 0.3 ? 'mp' : 'body', hp).hp; if (hp <= 0) break; } G.finishTrib(g, hp / G.pStats(g).hp); g.choice = undefined; if (REALMS[g.p.realm].group === '道宫' && g.p.zang.length < 1) g.p.zang.push('heart'); } }
        else G.meditate(g, 6);
      }
      console.log(ph, '→', REALMS[g.p.realm].name, '年龄', Math.floor(g.p.age), '/', G.lifeMax(g.p), g.dead || '');
      expect(g.p.realm).toBeGreaterThanOrEqual(1);
    }
  });
  it('战斗：同阶有胜负，克制有影响，越两大境界极难', () => {
    const g = mk(); g.p.realm = 10; const s = G.pStats(g); g.p.hp = s.hp; g.p.mp = s.mp; const rate = (elem: string, realm: number) => { g.p.elem = elem; let w = 0; for (let i = 0; i < 200; i++) if (autoBattle(G.playerFighter(g), G.enemyFighter(g, { n: 'a', kind: 'wolf', elem: '火', realm })).win) w++; return w / 2; };
    const neutral = rate('土', 10), good = rate('水', 10), bad = rate('金', 10), hi = rate('土', 20);
    console.log(`同阶胜率 中性${neutral}% 克制${good}% 被克${bad}% 越10小阶${hi}%`);
    expect(neutral).toBeGreaterThan(25); expect(neutral).toBeLessThan(97); expect(good).toBeGreaterThanOrEqual(neutral); expect(bad).toBeLessThanOrEqual(neutral); expect(hi).toBeLessThan(5);
  });
  it('奇遇全部可结算', () => { const g = mk(); g.p.realm = 30; for (const ev of EVENTS) for (let i = 0; i < ev.ch.length; i++) for (let k = 0; k < 4; k++) { g.evt = { id: ev.id, sect: 0, npc: g.w.npcs[0].id }; G.chooseEvt(g, i); g.fight = undefined; } expect(g.p.hp).toBeGreaterThan(0); });
  it('坊市价格受买卖影响且不会无限套利', () => { const g = mk(); g.p.loc = 'yl'; g.p.ling = 1e6; const p0 = G.priceOf(g, 'p_qi'); for (let i = 0; i < 20; i++) G.buy(g, 'p_qi'); expect(G.priceOf(g, 'p_qi')).toBeGreaterThan(p0); expect(G.sellPrice(g, 'p_qi')).toBeLessThan(p0); });
});
describe('存档', () => {
  it('导出导入往返一致', () => { const store: Record<string, string> = {}; (globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } }; const g = mk(); G.meditate(g, 3); const txt = G.exportSave(g); const g2 = G.importSave(txt, 2); expect(g2.p.xp).toBe(g.p.xp); expect(g2.slot).toBe(2); expect(() => G.importSave(txt.slice(0, -5) + 'xxxxx', 2)).toThrow(); expect(G.load(2).g!.p.name).toBe('测'); store['wgxt_s2'] = '{bad'; expect(G.load(2).g).toBeUndefined(); });
});
