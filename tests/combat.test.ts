import { describe, it, expect } from 'vitest';
import type { BattleSetup, DmgElem, FighterSpec, SkillDef, StatusId } from '../src/core/types';
import { rand, ri, pick, chance } from '../src/core/rng';
import {
  createBattle, battleStep, simulateBattle, estimateWinRate, dangerLabel, dummyFighter, makeDummySetup,
  type BattleCmd, type BattleEvent, type BattleState,
} from '../src/engine/combat';

const ELEMS: DmgElem[] = ['metal', 'wood', 'water', 'fire', 'earth', 'wind', 'thunder', 'ice', 'light', 'dark', 'space', 'time', 'phys', 'soul', 'chaos'];
const STATUSES: StatusId[] = ['burn', 'poison', 'bleed', 'freeze', 'stun', 'slow', 'haste', 'shield', 'weak', 'vuln', 'seal', 'regen', 'fury', 'evade', 'reflect', 'fear', 'mark'];
const TRAITS = ['undying', 'fury_low', 'burn_aura', 'first_strike', 'regen3', 'regen4', 'poison_hit', 'poison_immune', 'pierce15', 'pierce40', 'execute20',
  'reflect15', 'crit_pierce', 'double_cast', 'extra_turn', 'cd_minus', 'leech_soul', 'flee_sure', 'adv_all', 'no_disadv', 'realm_immune', 'aoe_basic', 'stun_open'];

function setupOf(allies: FighterSpec[], enemies: FighterSpec[], over: Partial<BattleSetup> = {}): BattleSetup {
  return { id: 1, title: '测试', kind: 'duel', allies, enemies, bg: 'scene_forest', canFlee: true, canTalk: true, lethal: true, win: [], lose: [], region: 'x', ...over };
}
/** 无属性克制的标准对手 */
const plain = (name: string, side: 0 | 1, lv: number, over: Partial<FighterSpec> = {}) => dummyFighter(name, side, lv, 'phys', over);
const winRate = (s: BattleSetup, n = 200) => estimateWinRate(s, 4242, n);

function randomSkill(r: { rng: number }): SkillDef {
  const kind = pick(r, ['dmg', 'dmg', 'dmg', 'heal', 'shield', 'buff', 'debuff'] as const);
  const sk: SkillDef = {
    power: Math.round(rand(r) * 30) / 10, mp: Math.round(rand(r) * 30) / 100, cd: ri(r, 0, 5),
    target: pick(r, ['one', 'all', 'self', 'ally'] as const), kind, elem: pick(r, ELEMS), fx: 'bolt',
  };
  if (chance(r, 0.6)) sk.status = { id: pick(r, STATUSES), chance: rand(r), turns: ri(r, 1, 4), power: chance(r, 0.5) ? rand(r) : undefined };
  if (chance(r, 0.3)) sk.hits = ri(r, 1, 5);
  if (chance(r, 0.2)) sk.pierce = rand(r);
  if (chance(r, 0.15)) sk.hpCost = rand(r) * 0.4;
  if (chance(r, 0.1)) sk.lifeCost = ri(r, 1, 10);
  return sk;
}
function randomFighter(r: { rng: number }, side: 0 | 1, k: number): FighterSpec {
  const lv = ri(r, 0, 105);
  const f = dummyFighter(`F${side}${k}`, side, lv, pick(r, ELEMS));
  const s = f.stats;
  s.hp = Math.max(1, Math.round(s.hp * (0.3 + rand(r) * 3))); s.atk = Math.round(s.atk * (0.3 + rand(r) * 3));
  s.def = Math.round(s.def * rand(r) * 4); s.spd = Math.round(s.spd * (0.1 + rand(r) * 4)); s.mp = Math.round(s.mp * rand(r) * 2);
  s.crit = rand(r) * 0.6; s.dodge = rand(r) * 0.5; s.leech = chance(r, 0.2) ? rand(r) * 0.3 : 0; s.lawPower = chance(r, 0.3) ? rand(r) : 0;
  s.res = { [pick(r, ELEMS)]: rand(r) * 1.2 - 0.3 }; s.elemDmg = { [pick(r, ELEMS)]: rand(r) };
  f.skills = Array.from({ length: ri(r, 0, 6) }, (_, i) => ({ id: 's' + i, name: '技' + i, skill: randomSkill(r) }));
  f.traits = TRAITS.filter(() => chance(r, 0.15));
  f.boss = side === 1 && chance(r, 0.25); f.isBeast = chance(r, 0.4);
  if (chance(r, 0.3)) f.hpNow = Math.round(s.hp * rand(r));
  if (side === 1) f.npc = 100 + k;
  return f;
}
function randomSetup(seed: number): BattleSetup {
  const r = { rng: seed };
  const allies = Array.from({ length: ri(r, 1, 4) }, (_, k) => randomFighter(r, 0, k));
  allies[0].isPlayer = true;
  const enemies = Array.from({ length: ri(r, 1, 4) }, (_, k) => randomFighter(r, 1, k));
  return setupOf(allies, enemies, { terrain: chance(r, 0.5) ? { name: '地', elem: pick(r, ELEMS), pct: rand(r) * 0.3 } : undefined, lethal: chance(r, 0.5) });
}
function checkState(b: BattleState) {
  for (const f of b.fighters) {
    for (const v of [f.hp, f.mp, f.gauge, f.shield, f.maxHp, f.maxMp]) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
    expect(f.hp).toBeLessThanOrEqual(f.maxHp); expect(f.mp).toBeLessThanOrEqual(f.maxMp);
    if (f.alive) expect(f.hp).toBeGreaterThan(0);
  }
}
function checkEvents(ev: BattleEvent[]) {
  for (const e of ev) for (const v of Object.values(e)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
}

describe('战斗引擎', () => {
  it('同一种子结果完全一致', () => {
    for (let s = 1; s <= 20; s++) {
      const a = createBattle(randomSetup(s), 99), b = createBattle(randomSetup(s), 99);
      const ea: BattleEvent[] = [], eb: BattleEvent[] = [];
      while (!a.over) ea.push(...battleStep(a, undefined, true));
      while (!b.over) eb.push(...battleStep(b, undefined, true));
      expect(JSON.stringify(ea)).toBe(JSON.stringify(eb));
      expect(a.over).toEqual(b.over);
    }
    expect(simulateBattle(makeDummySetup(), 7)).toEqual(simulateBattle(makeDummySetup(), 7));
    expect(JSON.stringify(simulateBattle(makeDummySetup(), 7))).not.toBe(JSON.stringify(simulateBattle(makeDummySetup(), 8)));
  });

  it('300 组随机对阵都能结束，数值始终合法', () => {
    for (let s = 1; s <= 300; s++) {
      const setup = randomSetup(s * 31 + 5);
      const b = createBattle(setup, s);
      let steps = 0;
      while (!b.over) {
        checkEvents(battleStep(b, undefined, true)); checkState(b);
        expect(++steps).toBeLessThan(3000);
      }
      checkState(b);
      const o = b.over!;
      expect(['win', 'lose']).toContain(o.outcome);
      expect(o.turns).toBeLessThanOrEqual(120 * 4 + 1);
      expect(Number.isFinite(o.hpLeft) && o.hpLeft >= 0 && Number.isFinite(o.mpLeft) && o.mpLeft >= 0).toBe(true);
      if (!setup.lethal) expect(o.killed).toEqual([]);
      for (const id of o.killed) expect(id).toBeGreaterThanOrEqual(100);
    }
  });

  it('手动指令随机乱按也不会出错', () => {
    for (let s = 1; s <= 80; s++) {
      const setup = randomSetup(s * 17 + 3), r = { rng: s };
      const b = createBattle(setup, s);
      let steps = 0;
      battleStep(b);
      while (!b.over) {
        expect(b.waiting).toBeDefined();
        const type = pick(r, ['skill', 'skill', 'attack', 'defend', 'item', 'flee', 'talk', 'yield'] as const);
        const cmd: BattleCmd = { type, skill: ri(r, -1, 7), target: ri(r, -1, 9) };
        if (type === 'item' && chance(r, 0.8)) cmd.item = { id: 'pill', name: '丹', skill: randomSkill(r) };
        checkEvents(battleStep(b, cmd)); checkState(b);
        expect(++steps).toBeLessThan(3000);
      }
    }
  });

  it('同阶同面板胜率在 35%–65%', () => {
    const wr = winRate(setupOf([plain('甲', 0, 20, { isPlayer: true })], [plain('乙', 1, 20)]), 400);
    expect(wr).toBeGreaterThan(0.35); expect(wr).toBeLessThan(0.65);
  });

  it('同阶战斗每方行动 6–20 次', () => {
    let acts = 0;
    for (let s = 0; s < 50; s++) acts += simulateBattle(setupOf([plain('甲', 0, 20, { isPlayer: true })], [plain('乙', 1, 20)]), s).turns / 2;
    expect(acts / 50).toBeGreaterThan(6); expect(acts / 50).toBeLessThan(20);
  });

  it('高一个大境界胜率 > 85%，高两个接近必胜', () => {
    expect(winRate(setupOf([plain('甲', 0, 24, { isPlayer: true })], [plain('乙', 1, 20)]))).toBeGreaterThan(0.85);
    expect(winRate(setupOf([plain('甲', 0, 28, { isPlayer: true })], [plain('乙', 1, 20)]))).toBeGreaterThan(0.98);
    expect(winRate(setupOf([plain('甲', 0, 20, { isPlayer: true })], [plain('乙', 1, 24)]))).toBeLessThan(0.15);
    expect(winRate(setupOf([plain('甲', 0, 20, { isPlayer: true })], [plain('乙', 1, 28)]))).toBeLessThan(0.02);
  });

  it('面板相同时，仅境界压制也能明显拉开胜率；realm_immune 可抵消', () => {
    const hi = plain('甲', 0, 20, { isPlayer: true }); hi.realm += 1;
    const base = winRate(setupOf([hi], [plain('乙', 1, 20)]));
    expect(base).toBeGreaterThan(0.8);
    const imm = winRate(setupOf([hi], [plain('乙', 1, 20, { traits: ['realm_immune'] })]));
    expect(imm).toBeLessThan(base - 0.15);
  });

  it('属性克制明显影响胜率', () => {
    const adv = winRate(setupOf([dummyFighter('水', 0, 20, 'water', { isPlayer: true })], [dummyFighter('火', 1, 20, 'fire')]));
    const dis = winRate(setupOf([dummyFighter('火', 0, 20, 'fire', { isPlayer: true })], [dummyFighter('水', 1, 20, 'water')]));
    expect(adv).toBeGreaterThan(0.7); expect(dis).toBeLessThan(0.3);
    const noDis = winRate(setupOf([dummyFighter('火', 0, 20, 'fire', { isPlayer: true, traits: ['no_disadv'] })], [dummyFighter('水', 1, 20, 'water')]));
    expect(noDis).toBeGreaterThan(dis + 0.15);
  });

  it('每个特性都生效且不出错', () => {
    const base = winRate(setupOf([plain('甲', 0, 20, { isPlayer: true })], [plain('乙', 1, 20)]));
    const rates: Record<string, number> = {};
    for (const t of TRAITS) {
      const s = setupOf([plain('甲', 0, 20, { isPlayer: true, traits: [t] })], [plain('乙', 1, 20), plain('丙', 1, 12)]);
      const b = createBattle(s, 5);
      while (!b.over) { checkEvents(battleStep(b, undefined, true)); checkState(b); }
      rates[t] = winRate(setupOf([plain('甲', 0, 20, { isPlayer: true, traits: [t] })], [plain('乙', 1, 20)]));
    }
    // 明显的强力特性应当提高胜率
    console.log(base, JSON.stringify(rates));
    for (const t of ['undying', 'first_strike', 'regen4', 'pierce40', 'extra_turn', 'adv_all', 'stun_open', 'reflect15']) expect(rates[t]).toBeGreaterThan(base);
    // 逃跑必成
    const fb = createBattle(setupOf([plain('甲', 0, 1, { isPlayer: true, traits: ['flee_sure'] })], [plain('乙', 1, 40)]), 3);
    battleStep(fb, { type: 'flee' });
    if (fb.over!.outcome !== 'lose') expect(fb.over!.outcome).toBe('flee');
    // 不灭：事件里应出现 undying
    const ub = createBattle(setupOf([plain('甲', 0, 20, { isPlayer: true, traits: ['undying'] })], [plain('乙', 1, 26)]), 3);
    const ev: BattleEvent[] = []; while (!ub.over) ev.push(...battleStep(ub, undefined, true));
    expect(ev.some(e => e.t === 'trait' && e.id === 'undying')).toBe(true);
  });

  it('17 种状态都能施加并结算', () => {
    for (const id of STATUSES) {
      const kind = ['haste', 'shield', 'regen', 'fury', 'evade', 'reflect'].includes(id) ? 'buff' : 'dmg';
      const sk: SkillDef = { power: 1, mp: 0.02, cd: 1, target: kind === 'buff' ? 'self' : 'one', kind, elem: 'phys', fx: 'bolt', status: { id, chance: 1, turns: 3 } };
      const me = plain('甲', 0, 20, { isPlayer: true }); me.skills = [{ id: 'x', name: '试', skill: sk }]; me.stats.hit = 2;
      const b = createBattle(setupOf([me], [plain('乙', 1, 20)]), 11);
      const ev: BattleEvent[] = [...battleStep(b)];
      let n = 0;
      while (!b.over && n++ < 400) { ev.push(...battleStep(b, { type: 'skill', skill: 0 })); checkState(b); }
      expect(b.over).toBeDefined();
      expect(ev.some(e => e.t === 'status' && e.id === id && e.on), id).toBe(true);
      if (['burn', 'poison', 'bleed'].includes(id)) expect(ev.some(e => e.t === 'dot' && e.id === id), id).toBe(true);
      if (['freeze', 'stun'].includes(id)) expect(ev.some(e => e.t === 'skip' && e.id === id), id).toBe(true);
    }
  });

  it('Boss：阶段变化、预警重击、防御减伤与打断', () => {
    const mk = () => {
      const me = plain('甲', 0, 22, { isPlayer: true }); me.stats.hp *= 3; me.stats.hit = 2;
      me.skills = [{ id: 'stun', name: '定身', skill: { power: 0.5, mp: 0, cd: 0, target: 'one', kind: 'dmg', elem: 'phys', fx: 'bolt', status: { id: 'stun', chance: 1, turns: 1 } } }];
      const boss = plain('魔', 1, 22, { boss: true }); boss.stats.hp *= 3;
      return setupOf([me], [boss], { kind: 'boss' });
    };
    const run = (onTele: BattleCmd) => {
      const b = createBattle(mk(), 21); const all: BattleEvent[] = []; let tele = false, heavyDmg = 0, n = 0;
      let ev = battleStep(b);
      for (;;) {
        all.push(...ev);
        for (const e of ev) { if (e.t === 'telegraph') tele = true; if (e.t === 'act' && e.heavy) { tele = false; const h = ev.slice(ev.indexOf(e)).find(x => x.t === 'hit' && x.who === e.who); if (h && h.t === 'hit' && !heavyDmg) heavyDmg = h.dmg; } if (e.t === 'cancel') tele = false; }
        if (b.over || n++ > 500) break;
        ev = battleStep(b, tele ? onTele : { type: 'attack' });
      }
      return { all, heavyDmg };
    };
    const plainRun = run({ type: 'attack' }), defRun = run({ type: 'defend' }), stunRun = run({ type: 'skill', skill: 0 });
    expect(plainRun.all.some(e => e.t === 'telegraph')).toBe(true);
    expect(plainRun.all.filter(e => e.t === 'phase').length).toBeGreaterThanOrEqual(1);
    expect(plainRun.heavyDmg).toBeGreaterThan(0);
    expect(defRun.heavyDmg).toBeLessThan(plainRun.heavyDmg * 0.6);
    expect(stunRun.all.some(e => e.t === 'cancel')).toBe(true);
    // 预警一定先于重击
    const i1 = plainRun.all.findIndex(e => e.t === 'telegraph'), i2 = plainRun.all.findIndex(e => e.t === 'act' && e.heavy);
    expect(i1).toBeGreaterThanOrEqual(0); expect(i2).toBeGreaterThan(i1);
  });

  it('逃跑 / 谈判 / 求饶 / 道具 / 禁术代价', () => {
    // 不可逃跑
    const nf = createBattle(setupOf([plain('甲', 0, 20, { isPlayer: true })], [plain('乙', 1, 20)], { canFlee: false }), 1);
    for (let k = 0; k < 30 && !nf.over; k++) battleStep(nf, { type: 'flee' });
    expect(nf.over?.outcome).not.toBe('flee');
    // 可逃跑：多个种子里至少成功一次
    let fled = 0, talked = 0, yielded = 0, beastTalk = 0;
    for (let s = 1; s <= 60; s++) {
      const mk = (over: Partial<FighterSpec> = {}) => setupOf([plain('甲', 0, 20, { isPlayer: true })], [plain('乙', 1, 20, over)]);
      const a = createBattle(mk(), s); battleStep(a, { type: 'flee' }); if (a.over?.outcome === 'flee') { fled++; expect(a.over.fled).toBe(true); }
      const t = createBattle(mk(), s); battleStep(t, { type: 'talk' }); if (t.over?.outcome === 'talk') talked++;
      const y = createBattle(mk(), s); battleStep(y, { type: 'yield' }); if (y.over?.outcome === 'yield') yielded++;
      const bt = createBattle(mk({ isBeast: true }), s); battleStep(bt, { type: 'talk' }); battleStep(bt, { type: 'yield' }); if (bt.over && bt.over.outcome !== 'lose' && bt.over.outcome !== 'win') beastTalk++;
    }
    expect(fled).toBeGreaterThan(10); expect(fled).toBeLessThan(55);
    expect(talked).toBeGreaterThan(5); expect(yielded).toBeGreaterThan(5); expect(beastTalk).toBe(0);
    // 道具与禁术
    const me = plain('甲', 0, 20, { isPlayer: true });
    me.skills = [{ id: 'f', name: '禁', skill: { power: 2, mp: 0, cd: 0, target: 'one', kind: 'dmg', elem: 'dark', fx: 'dark', hpCost: 0.1, lifeCost: 3 } }];
    const foe = plain('乙', 1, 20); foe.stats.hp *= 5; foe.stats.atk = 1;
    const b = createBattle(setupOf([me], [foe]), 2);
    battleStep(b);
    const hp0 = b.fighters[0].hp;
    const ev = battleStep(b, { type: 'skill', skill: 0 });
    expect(ev.some(e => e.t === 'cost' && e.life === 3 && e.hpCost > 0)).toBe(true);
    expect(b.fighters[0].hp).toBeLessThan(hp0);
    battleStep(b, { type: 'item', item: { id: 'pill_heal1', name: '疗伤丹', skill: { power: 1, mp: 0, cd: 0, target: 'self', kind: 'heal', elem: 'wood', fx: 'heal' } } });
    battleStep(b, { type: 'item', item: { id: 'pill_heal1', name: '疗伤丹', skill: { power: 1, mp: 0, cd: 0, target: 'self', kind: 'heal', elem: 'wood', fx: 'heal' } } });
    while (!b.over) battleStep(b, { type: 'skill', skill: 0 });
    expect(b.over.used.pill_heal1).toBe(2);
    expect(b.over.lifeCost).toBeGreaterThanOrEqual(3);
    expect(b.over.lifeCost % 3).toBe(0);
  });

  it('危险度标签', () => {
    expect(dangerLabel(1).text).toBe('稳操胜券'); expect(dangerLabel(0.7).text).toBe('略占上风'); expect(dangerLabel(0.5).text).toBe('势均力敌');
    expect(dangerLabel(0.2).text).toBe('凶多吉少'); expect(dangerLabel(0).text).toBe('九死一生');
  });
});
