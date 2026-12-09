// 战斗引擎：半即时制（ATB 行动条），由种子完全决定，纯 TS，不依赖 DOM。
// 界面只消费 BattleEvent[]；事件里带有结算后的绝对数值（hp/mp/护盾），回放不会与引擎状态脱节。
import type { BattleResult, BattleSetup, DmgElem, FighterSpec, SkillDef, Stats, StatusId } from '../core/types';
import { rand, chance, clamp, wpick } from '../core/rng';
import { CFG } from '../data/config';
import { elemAdv, ELEM_NAMES } from '../data/traits';
import { powerAtLv, fromLv } from '../data/realms';

// ───────────────────────── 对外类型 ─────────────────────────
export interface BattleCmd {
  type: 'skill' | 'attack' | 'defend' | 'item' | 'flee' | 'talk' | 'yield';
  /** fighter.skills 的下标 */ skill?: number;
  /** 目标 fighter 下标 */ target?: number;
  item?: { id: string; name: string; skill: SkillDef };
}
export type BattleEvent =
  | { t: 'turn'; who: number; turn: number; gauges: number[] }
  | { t: 'act'; who: number; name: string; skill?: SkillDef; targets: number[]; basic?: boolean; item?: string; heavy?: boolean; mp: number }
  | { t: 'hit'; who: number; target: number; dmg: number; crit: boolean; adv: number; elem: DmgElem; shield?: number; killed?: boolean; hp: number; sh: number; reflect?: boolean; blocked?: boolean }
  | { t: 'miss'; who: number; target: number }
  | { t: 'heal'; target: number; n: number; hp: number }
  | { t: 'mp'; target: number; n: number; mp: number }
  | { t: 'shield'; target: number; n: number; sh: number }
  | { t: 'status'; target: number; id: StatusId; on: boolean; turns?: number }
  | { t: 'dot'; target: number; id: StatusId; dmg: number; hp: number; killed?: boolean }
  | { t: 'skip'; who: number; id: StatusId }
  | { t: 'defend'; who: number }
  | { t: 'cost'; who: number; hpCost: number; life: number; hp: number }
  | { t: 'telegraph'; who: number; name: string; turns: number }
  | { t: 'cancel'; who: number; name: string }
  | { t: 'phase'; who: number; phase: number; text: string }
  | { t: 'trait'; who: number; id: string; text: string }
  | { t: 'flee'; ok: boolean }
  | { t: 'talk'; ok: boolean; text: string; kind: 'talk' | 'yield' }
  | { t: 'end'; outcome: BattleResult['outcome'] };

export interface StatusInst { id: StatusId; turns: number; /** 强度（含义随状态而定） */ power: number; /** 施加者下标 */ src: number; /** 已生效回合数 */ age: number }
export interface Fighter {
  i: number; spec: FighterSpec; name: string; side: 0 | 1;
  hp: number; maxHp: number; mp: number; maxMp: number;
  /** 行动条 0..100 */ gauge: number;
  /** 各技能剩余冷却 */ cds: number[];
  statuses: StatusInst[]; shield: number; alive: boolean; defending: boolean;
  /** 已行动次数 */ acts: number;
  /** Boss 阶段 1..3 */ phase: number;
  /** Boss 蓄力中的重击 */ charge?: { name: string; skill: SkillDef; /** 对手至少行动过一次后才会释放 */ ready: boolean };
  /** Boss 出招循环位置 */ pattern: number;
  /** 控制免疫剩余回合（防止连续控制） */ ccImmune: number;
  /** 一次性特性是否已用 */ used: Record<string, boolean>;
}
export interface BattleOutcome extends BattleResult {
  /** 禁术消耗的寿元（年，仅统计玩家） */ lifeCost: number;
  /** 使用的道具 id → 数量 */ used: Record<string, number>;
  /** 事件总数 */ events: number;
  fled: boolean;
  /** 我方各成员结束时的状态（与 setup.allies 顺序一致） */ allies: { hp: number; mp: number; alive: boolean }[];
}
export interface BattleState {
  fighters: Fighter[]; turn: number; over?: BattleOutcome;
  /** 等待指令的玩家 fighter 下标 */ waiting?: number;
  rng: number; setup: BattleSetup; log: string[];
  lifeCost: number; used: Record<string, number>; events: number;
  /** 谈判 / 求饶是否已尝试 */ tried: { talk?: boolean; yield?: boolean };
  started: boolean;
}

// ───────────────────────── 常量 ─────────────────────────
const BASIC: SkillDef = { power: 1, mp: 0, cd: 0, target: 'one', kind: 'dmg', elem: 'phys', fx: 'slash' };
const BASIC_BEAST: SkillDef = { ...BASIC, fx: 'hit' };
/** 防御减伤系数 */ const DEF_K = 0.6;
const STATUS_NAMES: Record<StatusId, string> = {
  burn: '灼烧', poison: '中毒', bleed: '流血', freeze: '冰封', stun: '眩晕', slow: '迟缓', haste: '疾行', shield: '护盾', weak: '虚弱',
  vuln: '破绽', seal: '封印', regen: '回春', fury: '狂怒', evade: '身法', reflect: '反震', fear: '恐惧', mark: '标记',
};
export const statusName = (id: StatusId) => STATUS_NAMES[id];
/** 负面状态 */ const DEBUFFS: StatusId[] = ['burn', 'poison', 'bleed', 'freeze', 'stun', 'slow', 'weak', 'vuln', 'seal', 'fear', 'mark'];
export const isDebuff = (id: StatusId) => DEBUFFS.includes(id);
/** 状态默认强度 */
const STATUS_POWER: Record<StatusId, number> = {
  burn: 0.3, poison: 0.22, bleed: 0.28, freeze: 0, stun: 0, slow: 0.35, haste: 0.4, shield: 1, weak: 0.25,
  vuln: 0.25, seal: 0, regen: 0.05, fury: 0.3, evade: 0.3, reflect: 0.3, fear: 0.4, mark: 0.25,
};
const num = (x: unknown, d = 0): number => (typeof x === 'number' && isFinite(x) ? x : d);

// ───────────────────────── 创建 ─────────────────────────
function mkFighter(spec: FighterSpec, i: number, side: 0 | 1): Fighter {
  const maxHp = Math.max(1, Math.round(num(spec.stats.hp, 1))), maxMp = Math.max(0, Math.round(num(spec.stats.mp, 0)));
  return {
    i, spec, name: spec.name, side,
    maxHp, hp: clamp(Math.round(num(spec.hpNow, maxHp)), 1, maxHp),
    maxMp, mp: clamp(Math.round(num(spec.mpNow, maxMp)), 0, maxMp),
    gauge: 0, cds: spec.skills.map(() => 0), statuses: [], shield: 0, alive: true, defending: false,
    acts: 0, phase: 1, pattern: 0, ccImmune: 0, used: {},
  };
}
const has = (f: Fighter, trait: string) => !!f.spec.traits && f.spec.traits.includes(trait);
const st = (f: Fighter, id: StatusId) => f.statuses.find(s => s.id === id);
const foes = (b: BattleState, f: Fighter) => b.fighters.filter(x => x.alive && x.side !== f.side);
const mates = (b: BattleState, f: Fighter) => b.fighters.filter(x => x.alive && x.side === f.side);

export function createBattle(setup: BattleSetup, seed: number): BattleState {
  const fighters: Fighter[] = [];
  setup.allies.forEach(s => fighters.push(mkFighter(s, fighters.length, 0)));
  setup.enemies.forEach(s => fighters.push(mkFighter(s, fighters.length, 1)));
  const b: BattleState = {
    fighters, turn: 0, rng: (seed | 0) || 1, setup, log: [], lifeCost: 0, used: {}, events: 0, tried: {}, started: false,
  };
  // 起手行动条：速度快者略领先，带少量随机；先手特性直接满条
  const maxSpd = Math.max(1, ...fighters.map(f => num(f.spec.stats.spd, 1)));
  for (const f of fighters) {
    f.gauge = Math.round(clamp(num(f.spec.stats.spd, 1) / maxSpd, 0, 1) * 45 + rand(b) * 25);
    if (has(f, 'first_strike')) f.gauge = 100 + num(f.spec.stats.spd, 1) / maxSpd;
  }
  return b;
}

/** 开场触发的特性（只执行一次，事件并入第一次 battleStep） */
function opening(b: BattleState, ev: BattleEvent[]) {
  b.started = true;
  for (const f of b.fighters) {
    if (!has(f, 'stun_open')) continue;
    ev.push({ t: 'trait', who: f.i, id: 'stun_open', text: `${f.name}开场困敌` });
    for (const e of foes(b, f)) addStatus(b, ev, e, 'stun', 1, 0, f, true);
  }
}

// ───────────────────────── 数值 ─────────────────────────
function atkOf(f: Fighter): number {
  let a = Math.max(1, num(f.spec.stats.atk, 1));
  const fury = st(f, 'fury'), weak = st(f, 'weak');
  if (fury) a *= 1 + fury.power;
  if (weak) a *= 1 - weak.power;
  if (st(f, 'fear')) a *= 0.9;
  if (has(f, 'fury_low') && f.hp < f.maxHp * 0.3) a *= 1.5;
  if (f.spec.boss) a *= 1 + 0.15 * (f.phase - 1);
  return a;
}
/** 行动条填充速率（相对值） */
function rateOf(f: Fighter, avgSpd: number): number {
  let r = Math.pow(clamp(num(f.spec.stats.spd, 1) / avgSpd, 0.05, 20), 0.6);
  r = clamp(r, 0.5, 2.2);
  const slow = st(f, 'slow'), haste = st(f, 'haste');
  if (slow) r *= 1 - slow.power;
  if (haste) r *= 1 + haste.power;
  if (f.spec.boss) r *= 1 + 0.1 * (f.phase - 1);
  return Math.max(0.2, r);
}
/** 命中与暴伤：面板值可能是「绝对值」也可能是「加成」，两种写法都兼容 */
const hitOf = (s: Stats) => { const h = num(s.hit, 0); return h >= 0.5 ? h : 0.95 + h; };
const critDmgOf = (s: Stats) => { const c = num(s.critDmg, 0); return c >= 1 ? c : CFG.combat.critDmg + c; };
/** 大境界压制倍率 */
export function realmMult(a: FighterSpec, d: FighterSpec): number {
  const diff = Math.round(num(a.realm) - num(d.realm));
  if (diff === 0) return 1;
  const aImm = !!a.traits?.includes('realm_immune'), dImm = !!d.traits?.includes('realm_immune');
  if (diff > 0) return dImm ? 1 : clamp(Math.pow(1 + CFG.combat.realmGap, diff), 0.25, 3);
  return aImm ? 1 : clamp(Math.pow(1 - CFG.combat.realmGap, -diff), 0.25, 3);
}
/** 综合战力估计（用于谈判 / 求饶 / 界面比较） */
export function sidePower(b: BattleState, side: 0 | 1): number {
  let p = 0;
  for (const f of b.fighters) {
    if (f.side !== side || !f.alive) continue;
    const s = f.spec.stats;
    p += Math.sqrt(Math.max(1, num(s.atk, 1)) * (f.hp + num(s.def, 0) * 4)) * Math.pow(1 + CFG.combat.realmGap, num(f.spec.realm));
  }
  return Math.max(1, p);
}

// ───────────────────────── 状态 ─────────────────────────
function addStatus(b: BattleState, ev: BattleEvent[], f: Fighter, id: StatusId, turns: number, power: number | undefined, src: Fighter, quiet = false): boolean {
  if (!f.alive) return false;
  if (id === 'poison' && has(f, 'poison_immune')) {
    if (!quiet) ev.push({ t: 'trait', who: f.i, id: 'poison_immune', text: `${f.name}百毒不侵` });
    return false;
  }
  const cc = id === 'freeze' || id === 'stun' || id === 'fear';
  if (cc && f.ccImmune > 0) return false;
  let t = Math.max(1, Math.round(num(turns, 2)));
  // Boss 对硬控有抗性：最多 1 回合
  if (f.spec.boss && (id === 'freeze' || id === 'stun')) t = 1;
  let p = num(power, 0) > 0 ? num(power) : STATUS_POWER[id];
  if (id === 'slow' || id === 'weak') p = clamp(p, 0.05, 0.7);
  if (id === 'haste' || id === 'fury' || id === 'vuln' || id === 'mark' || id === 'evade' || id === 'reflect' || id === 'fear') p = clamp(p, 0.05, 1);
  if (id === 'regen') p = clamp(p, 0.01, 0.25);
  const cur = st(f, id);
  if (cur) { cur.turns = Math.max(cur.turns, t); cur.power = Math.max(cur.power, p); cur.src = src.i; }
  else f.statuses.push({ id, turns: t, power: p, src: src.i, age: 0 });
  ev.push({ t: 'status', target: f.i, id, on: true, turns: t });
  return true;
}
function removeStatus(ev: BattleEvent[], f: Fighter, id: StatusId) {
  const k = f.statuses.findIndex(s => s.id === id);
  if (k < 0) return;
  f.statuses.splice(k, 1);
  if (id === 'shield') f.shield = 0;
  ev.push({ t: 'status', target: f.i, id, on: false });
}
function addShield(b: BattleState, ev: BattleEvent[], f: Fighter, n: number, turns: number, src: Fighter) {
  n = Math.max(1, Math.round(n));
  f.shield = Math.max(f.shield, n);
  const cur = st(f, 'shield');
  if (cur) cur.turns = Math.max(cur.turns, turns); else f.statuses.push({ id: 'shield', turns, power: 1, src: src.i, age: 0 });
  ev.push({ t: 'shield', target: f.i, n, sh: f.shield });
  ev.push({ t: 'status', target: f.i, id: 'shield', on: true, turns });
}
function heal(ev: BattleEvent[], f: Fighter, n: number): number {
  if (!f.alive) return 0;
  if (st(f, 'bleed')) n *= 0.6;
  const v = Math.min(f.maxHp - f.hp, Math.max(0, Math.round(n)));
  if (v <= 0) return 0;
  f.hp += v; ev.push({ t: 'heal', target: f.i, n: v, hp: f.hp });
  return v;
}
function gainMp(ev: BattleEvent[], f: Fighter, n: number, show = false) {
  const v = Math.min(f.maxMp - f.mp, Math.max(0, Math.round(n)));
  if (v <= 0) return;
  f.mp += v;
  if (show) ev.push({ t: 'mp', target: f.i, n: v, mp: f.mp });
}
/** 直接扣血（持续伤害、反震等，不走攻防结算）。返回是否致死 */
function rawDamage(b: BattleState, f: Fighter, dmg: number, canKill: boolean): boolean {
  f.hp -= dmg;
  if (f.hp <= 0) {
    if (!canKill) { f.hp = 1; return false; }
    if (has(f, 'undying') && !f.used.undying) { f.used.undying = true; f.hp = 1; return false; }
    kill(b, f); return true;
  }
  return false;
}
function kill(b: BattleState, f: Fighter) {
  f.hp = 0; f.alive = false; f.statuses = []; f.shield = 0; f.gauge = 0; f.charge = undefined; f.defending = false;
  b.log.push(`${f.name}倒下了。`);
}

// ───────────────────────── 伤害结算 ─────────────────────────
interface HitOpt { basic?: boolean; heavy?: boolean; forceCrit?: boolean; powerMul?: number }
function strike(b: BattleState, ev: BattleEvent[], a: Fighter, d: Fighter, sk: SkillDef, power: number, opt: HitOpt): void {
  if (!d.alive || !a.alive) return;
  const as = a.spec.stats, ds = d.spec.stats;
  // 命中 / 闪避
  const helpless = !!st(d, 'freeze') || !!st(d, 'stun');
  const ev8 = st(d, 'evade');
  const dodge = helpless ? 0 : clamp(num(ds.dodge, 0) + (ev8 ? ev8.power : 0), 0, 0.75);
  const hitP = clamp(hitOf(as) - dodge, 0.2, 1);
  if (!opt.heavy && !chance(b, hitP)) { ev.push({ t: 'miss', who: a.i, target: d.i }); return; }
  // 暴击
  const mark = st(d, 'mark');
  const critP = clamp(num(as.crit, CFG.combat.critBase) + (mark ? mark.power : 0), 0, 0.95);
  const crit = opt.forceCrit || chance(b, critP);
  // 攻防
  const atk = atkOf(a);
  let pierce = num(sk.pierce, 0);
  if (has(a, 'pierce15')) pierce += 0.15;
  if (has(a, 'pierce40')) pierce += 0.4;
  if (crit && has(a, 'crit_pierce')) pierce += 0.25;
  pierce = clamp(pierce, 0, 1);
  let def = Math.max(0, num(ds.def, 0)) * (1 - pierce);
  if (sk.elem === 'soul') def *= 0.6; else if (sk.elem === 'chaos') def *= 0.8;
  const mit = atk / (atk + def * DEF_K);
  let dmg = atk * power * (0.9 + rand(b) * 0.2) * mit;
  // 属性克制
  let adv = elemAdv(sk.elem, d.spec.elem);
  if (has(a, 'adv_all')) adv = 1;
  if (adv < 0 && has(a, 'no_disadv')) adv = 0;
  if (adv > 0 && has(d, 'no_disadv')) adv = 0;
  if (adv > 0) dmg *= CFG.combat.elemAdv; else if (adv < 0) dmg *= CFG.combat.elemDis;
  dmg *= 1 + clamp(num(as.elemDmg?.[sk.elem], 0), -0.9, 5);
  dmg *= 1 - clamp(num(ds.res?.[sk.elem], 0), -0.75, 0.75);
  // 境界压制、法则压制、地形
  dmg *= realmMult(a.spec, d.spec);
  dmg *= 1 + clamp((num(as.lawPower, 0) - num(ds.lawPower, 0)) * 0.5, -0.3, 0.5);
  const ter = b.setup.terrain;
  if (ter && ter.elem && ter.elem === sk.elem) dmg *= 1 + clamp(num(ter.pct, 0), -0.5, 1);
  if (crit) dmg *= critDmgOf(as);
  const vuln = st(d, 'vuln');
  if (vuln) dmg *= 1 + vuln.power;
  if (mark) dmg *= 1.1;
  let blocked = false;
  if (d.defending) { dmg *= opt.heavy ? 0.35 : 0.5; blocked = true; }
  if (opt.powerMul) dmg *= opt.powerMul;
  dmg = Math.max(1, Math.round(num(dmg, 1)));
  // 护盾吸收
  let absorbed = 0;
  if (d.shield > 0) {
    absorbed = Math.min(d.shield, dmg); d.shield -= absorbed;
    if (d.shield <= 0) removeStatus(ev, d, 'shield');
  }
  const real = dmg - absorbed;
  d.hp -= real;
  let executed = false;
  if (d.hp > 0 && has(a, 'execute20') && !d.spec.boss && d.hp < d.maxHp * 0.2) { d.hp = 0; executed = true; }
  let saved = false;
  if (d.hp <= 0) {
    if (has(d, 'undying') && !d.used.undying) { d.used.undying = true; d.hp = 1; saved = true; }
    else kill(b, d);
  }
  ev.push({
    t: 'hit', who: a.i, target: d.i, dmg, crit, adv, elem: sk.elem, shield: absorbed || undefined,
    killed: !d.alive || undefined, hp: d.hp, sh: d.shield, blocked: blocked || undefined,
  });
  if (executed) ev.push({ t: 'trait', who: a.i, id: 'execute20', text: `${a.name}斩杀残敌` });
  if (saved) ev.push({ t: 'trait', who: d.i, id: 'undying', text: `${d.name}不灭战意，死里逃生` });
  // 吸血
  const leech = clamp(num(as.leech, 0), 0, 1);
  if (leech > 0 && real > 0) heal(ev, a, real * leech);
  // 反震
  const rf = st(d, 'reflect');
  const rp = (rf ? rf.power : 0) + (has(d, 'reflect15') ? 0.15 : 0);
  if (rp > 0 && real > 0 && a.alive) {
    const back = Math.max(1, Math.round(real * rp));
    rawDamage(b, a, back, false);
    ev.push({ t: 'hit', who: d.i, target: a.i, dmg: back, crit: false, adv: 0, elem: sk.elem, hp: a.hp, sh: a.shield, reflect: true });
  }
  if (!d.alive) {
    if (has(a, 'leech_soul')) {
      ev.push({ t: 'trait', who: a.i, id: 'leech_soul', text: `${a.name}吞噬残魂` });
      gainMp(ev, a, a.maxMp * 0.15, true);
    }
    return;
  }
  // 附带状态
  if (sk.status && chance(b, clamp(num(sk.status.chance, 1), 0, 1))) addStatus(b, ev, d, sk.status.id, sk.status.turns, sk.status.power, a);
  if (has(a, 'poison_hit') && !st(d, 'poison')) addStatus(b, ev, d, 'poison', 2, undefined, a, true);
}

// ───────────────────────── 技能执行 ─────────────────────────
const offensive = (sk: SkillDef) => sk.kind === 'dmg' || sk.kind === 'debuff';
function pickTargets(b: BattleState, a: Fighter, sk: SkillDef, want?: number): Fighter[] {
  if (offensive(sk)) {
    const es = foes(b, a);
    if (sk.target === 'all') return es;
    const w = es.find(e => e.i === want);
    return w ? [w] : es.length ? [es.reduce((m, e) => (e.hp / e.maxHp < m.hp / m.maxHp ? e : m))] : [];
  }
  if (sk.target === 'self') return [a];
  const ms = mates(b, a);
  if (sk.target === 'all') return ms;
  const w = ms.find(e => e.i === want);
  return w ? [w] : [ms.reduce((m, e) => (e.hp / e.maxHp < m.hp / m.maxHp ? e : m), a)];
}
function applySkill(b: BattleState, ev: BattleEvent[], a: Fighter, sk: SkillDef, targets: Fighter[], opt: HitOpt) {
  const atk = atkOf(a);
  if (sk.kind === 'dmg') {
    const hits = clamp(Math.round(num(sk.hits, 1)), 1, 12);
    for (let h = 0; h < hits; h++) for (const d of targets) strike(b, ev, a, d, sk, num(sk.power, 1) / hits, opt);
    return;
  }
  for (const d of targets) {
    if (!d.alive) continue;
    if (sk.kind === 'heal') {
      heal(ev, d, num(sk.power, 1) * atk * 1.5 * (0.95 + rand(b) * 0.1));
      // 治疗附带的增益（如回春）
      if (sk.status && !isDebuff(sk.status.id)) addStatus(b, ev, d, sk.status.id, sk.status.turns, sk.status.power, a);
    } else if (sk.kind === 'shield') {
      addShield(b, ev, d, num(sk.power, 1) * atk * 1.5, Math.max(2, num(sk.status?.turns, 3)), a);
      if (sk.status && sk.status.id !== 'shield') addStatus(b, ev, d, sk.status.id, sk.status.turns, sk.status.power, a);
    } else if (sk.kind === 'buff') {
      const s = sk.status ?? { id: 'fury' as StatusId, chance: 1, turns: 3, power: clamp(num(sk.power, 0.3), 0.1, 0.8) };
      if (s.id === 'shield') addShield(b, ev, d, num(s.power, 1) * atk * 1.5, s.turns, a);
      else addStatus(b, ev, d, s.id, s.turns, s.power, a);
    } else {
      // debuff：命中判定后施加状态
      const s = sk.status ?? { id: 'weak' as StatusId, chance: 1, turns: 3, power: clamp(num(sk.power, 0.25), 0.1, 0.6) };
      const dodge = clamp(num(d.spec.stats.dodge, 0), 0, 0.6);
      if (!chance(b, clamp(num(s.chance, 1), 0, 1) * clamp(hitOf(a.spec.stats) - dodge * 0.5, 0.3, 1))) {
        ev.push({ t: 'miss', who: a.i, target: d.i }); continue;
      }
      addStatus(b, ev, d, s.id, s.turns, s.power, a);
    }
  }
}
function mpCost(f: Fighter, sk: SkillDef) { return Math.ceil(clamp(num(sk.mp, 0), 0, 1) * f.maxMp); }
/** 技能当前是否可用（冷却、灵力、封印、生命代价） */
export function canUse(f: Fighter, k: number): boolean {
  const s = f.spec.skills[k];
  if (!s || f.cds[k] > 0 || st(f, 'seal')) return false;
  if (f.mp < mpCost(f, s.skill)) return false;
  if (num(s.skill.hpCost, 0) > 0 && f.hp <= Math.ceil(f.maxHp * num(s.skill.hpCost)) + 1) return false;
  return true;
}
export const skillMpCost = (f: Fighter, k: number) => (f.spec.skills[k] ? mpCost(f, f.spec.skills[k].skill) : 0);

function useSkill(b: BattleState, ev: BattleEvent[], a: Fighter, k: number, want?: number) {
  const s = a.spec.skills[k], sk = s.skill;
  a.mp = Math.max(0, a.mp - mpCost(a, sk));
  a.cds[k] = Math.max(0, Math.round(num(sk.cd, 0)) - (has(a, 'cd_minus') ? 1 : 0));
  const targets = pickTargets(b, a, sk, want);
  ev.push({ t: 'act', who: a.i, name: s.name, skill: sk, targets: targets.map(x => x.i), mp: a.mp });
  b.log.push(`${a.name}施展「${s.name}」。`);
  payCost(b, ev, a, sk);
  const opt: HitOpt = { forceCrit: has(a, 'first_strike') && a.acts === 0 };
  applySkill(b, ev, a, sk, targets, opt);
  if (has(a, 'double_cast') && !a.used.double_cast && a.alive) {
    a.used.double_cast = true;
    const t2 = pickTargets(b, a, sk, want);
    if (t2.length) {
      ev.push({ t: 'trait', who: a.i, id: 'double_cast', text: `${a.name}一念双法` });
      ev.push({ t: 'act', who: a.i, name: s.name, skill: sk, targets: t2.map(x => x.i), mp: a.mp });
      applySkill(b, ev, a, sk, t2, opt);
    }
  }
}
function payCost(b: BattleState, ev: BattleEvent[], a: Fighter, sk: SkillDef) {
  const hpC = num(sk.hpCost, 0), life = num(sk.lifeCost, 0);
  if (hpC <= 0 && life <= 0) return;
  let lost = 0;
  if (hpC > 0) { lost = Math.min(a.hp - 1, Math.ceil(a.maxHp * clamp(hpC, 0, 0.95))); a.hp -= lost; }
  if (life > 0 && a.spec.isPlayer) b.lifeCost += life;
  ev.push({ t: 'cost', who: a.i, hpCost: lost, life: a.spec.isPlayer ? life : 0, hp: a.hp });
}
function basicAttack(b: BattleState, ev: BattleEvent[], a: Fighter, want?: number) {
  const base = a.spec.isBeast ? BASIC_BEAST : BASIC;
  const sk: SkillDef = has(a, 'aoe_basic') ? { ...base, target: 'all' } : base;
  const targets = pickTargets(b, a, sk, want);
  ev.push({ t: 'act', who: a.i, name: '普攻', skill: sk, targets: targets.map(x => x.i), basic: true, mp: a.mp });
  applySkill(b, ev, a, sk, targets, { basic: true, forceCrit: has(a, 'first_strike') && a.acts === 0 });
  gainMp(ev, a, a.maxMp * 0.04);
}

// ───────────────────────── AI ─────────────────────────
/** 粗略估算一次技能对目标的伤害（不消耗随机数） */
function estimate(b: BattleState, a: Fighter, d: Fighter, sk: SkillDef): number {
  const atk = atkOf(a), def = num(d.spec.stats.def, 0) * (1 - clamp(num(sk.pierce, 0), 0, 1));
  let v = atk * num(sk.power, 1) * atk / (atk + def * DEF_K) * realmMult(a.spec, d.spec);
  let adv = elemAdv(sk.elem, d.spec.elem);
  if (has(a, 'adv_all')) adv = 1;
  if (adv > 0 && !has(d, 'no_disadv')) v *= CFG.combat.elemAdv; else if (adv < 0 && !has(a, 'no_disadv')) v *= CFG.combat.elemDis;
  v *= 1 - clamp(num(d.spec.stats.res?.[sk.elem], 0), -0.75, 0.75);
  if (d.defending) v *= 0.5;
  return v;
}
interface Choice { k: number; target?: number; score: number }
function aiChoose(b: BattleState, a: Fighter): Choice {
  const es = foes(b, a), ms = mates(b, a);
  const out: Choice[] = [];
  const scoreDmg = (sk: SkillDef): { score: number; target?: number } => {
    if (sk.target === 'all') {
      let s = 0;
      for (const e of es) { const v = estimate(b, a, e, sk); s += Math.min(v, e.hp + e.shield) + (v >= e.hp + e.shield ? a.spec.stats.atk * 0.5 : 0); }
      return { score: s };
    }
    let best = -1, bt: number | undefined;
    for (const e of es) {
      const v = estimate(b, a, e, sk);
      // 能收掉的目标优先，其次是残血
      let s = Math.min(v, e.hp + e.shield) * (1.15 - 0.3 * (e.hp / e.maxHp));
      if (v >= e.hp + e.shield) s += num(a.spec.stats.atk, 1) * 0.8;
      if (s > best) { best = s; bt = e.i; }
    }
    return { score: best, target: bt };
  };
  const atk = atkOf(a);
  // 普攻
  const bs = scoreDmg(has(a, 'aoe_basic') ? { ...BASIC, target: 'all' } : BASIC);
  out.push({ k: -1, target: bs.target, score: Math.max(1, bs.score) });
  a.spec.skills.forEach((s, k) => {
    if (!canUse(a, k)) return;
    const sk = s.skill;
    // 自动战斗不替玩家燃烧寿元；生命代价技能只在血量健康时使用
    if (num(sk.lifeCost, 0) > 0 && a.spec.isPlayer) return;
    if (num(sk.hpCost, 0) > 0 && a.hp < a.maxHp * 0.5) return;
    let score = 0, target: number | undefined;
    if (sk.kind === 'dmg') {
      const r = scoreDmg(sk); score = r.score; target = r.target;
      if (sk.status) score += atk * 0.2 * clamp(num(sk.status.chance, 1), 0, 1);
    } else if (sk.kind === 'heal') {
      const pool = sk.target === 'self' ? [a] : ms;
      const low = pool.reduce((m, e) => (e.hp / e.maxHp < m.hp / m.maxHp ? e : m), pool[0]);
      const miss = sk.target === 'all' ? pool.reduce((x, e) => x + (e.maxHp - e.hp), 0) : low.maxHp - low.hp;
      const amount = num(sk.power, 1) * atk * 1.5 * (sk.target === 'all' ? pool.length : 1);
      const ratio = low.hp / low.maxHp;
      score = ratio < 0.45 ? Math.min(miss, amount) * (ratio < 0.25 ? 2.2 : 1.4) : 0;
      target = low.i;
    } else if (sk.kind === 'shield') {
      const pool = sk.target === 'self' ? [a] : ms;
      const need = pool.filter(e => e.shield <= 0);
      score = need.length ? num(sk.power, 1) * atk * 0.9 * (sk.target === 'all' ? need.length : 1) : 0;
      target = need.length ? need.reduce((m, e) => (e.hp / e.maxHp < m.hp / m.maxHp ? e : m)).i : undefined;
    } else if (sk.kind === 'buff') {
      const id = sk.status?.id ?? 'fury';
      const pool = sk.target === 'self' ? [a] : ms;
      const need = pool.filter(e => !st(e, id));
      score = need.length ? atk * 0.9 * (sk.target === 'all' ? Math.sqrt(need.length) : 1) : 0;
      target = need[0]?.i;
    } else {
      const id = sk.status?.id ?? 'weak';
      const need = es.filter(e => !st(e, id) && !((id === 'stun' || id === 'freeze' || id === 'fear') && e.ccImmune > 0));
      score = need.length ? atk * 1.0 * clamp(num(sk.status?.chance, 1), 0, 1) * (sk.target === 'all' ? Math.sqrt(need.length) : 1) : 0;
      // 优先控制正在蓄力的 Boss
      const charging = need.find(e => e.charge);
      if (charging && (id === 'stun' || id === 'freeze')) { score *= 3; target = charging.i; }
      else target = need.length ? need.reduce((m, e) => (atkOf(e) > atkOf(m) ? e : m)).i : undefined;
    }
    if (score > 0) out.push({ k, target, score });
  });
  // Boss 出招循环：让不同回合偏好不同类型的招式
  if (a.spec.boss) {
    const step = a.pattern % 4;
    for (const c of out) {
      const sk = c.k >= 0 ? a.spec.skills[c.k].skill : BASIC;
      if (step === 0 && c.k >= 0 && sk.kind === 'dmg' && sk.target === 'one') c.score *= 2.5;
      if (step === 1 && c.k < 0) c.score *= 2.2;
      if (step === 2 && c.k >= 0 && (sk.target === 'all' || sk.kind !== 'dmg')) c.score *= 2.5;
    }
  }
  // 略带随机：按得分的三次方加权
  const top = Math.max(...out.map(c => c.score));
  return wpick(b, out, c => Math.pow(c.score / top, 3));
}

// ───────────────────────── Boss ─────────────────────────
const PHASE_TEXT = ['', '', '怒意翻涌，气势暴涨！', '陷入狂暴，不死不休！'];
function checkPhase(b: BattleState, ev: BattleEvent[]) {
  for (const f of b.fighters) {
    if (!f.alive || !f.spec.boss) continue;
    const r = f.hp / f.maxHp, want = r <= 0.3 ? 3 : r <= 0.6 ? 2 : 1;
    while (f.phase < want) {
      f.phase++;
      // 阶段转换：清除负面状态，并获得短暂控制免疫
      for (const s of f.statuses.filter(x => isDebuff(x.id))) removeStatus(ev, f, s.id);
      f.ccImmune = Math.max(f.ccImmune, 2);
      ev.push({ t: 'phase', who: f.i, phase: f.phase, text: `${f.name}${PHASE_TEXT[f.phase]}` });
      b.log.push(`${f.name}进入第 ${f.phase} 阶段。`);
    }
  }
}
/** Boss 的蓄力重击：取威力最高的伤害技能为名，没有则用通用名 */
function heavyOf(f: Fighter): { name: string; skill: SkillDef; ready: boolean } {
  let best: { name: string; skill: SkillDef } | undefined;
  for (const s of f.spec.skills) if (s.skill.kind === 'dmg' && (!best || s.skill.power > best.skill.power)) best = s;
  const elem = best?.skill.elem ?? f.spec.elem ?? 'phys';
  const fx = best?.skill.fx ?? 'quake';
  const power = Math.max(1.8, num(best?.skill.power, 1) * 1.6);
  return {
    name: best ? `${best.name}·极` : '蓄力重击',
    skill: { power, mp: 0, cd: 0, target: 'all', kind: 'dmg', elem, fx, status: best?.skill.status },
    ready: false,
  };
}

// ───────────────────────── 回合流程 ─────────────────────────
function checkEnd(b: BattleState, ev: BattleEvent[]): boolean {
  if (b.over) return true;
  const a = b.fighters.some(f => f.side === 0 && f.alive), e = b.fighters.some(f => f.side === 1 && f.alive);
  // 玩家本人倒下即告负（宠物无法独自取胜）
  const me = b.fighters.find(f => f.spec.isPlayer);
  if (!e) return finish(b, ev, 'win');
  if (!a || (me && !me.alive)) return finish(b, ev, 'lose');
  return false;
}
function finish(b: BattleState, ev: BattleEvent[], outcome: BattleResult['outcome']): boolean {
  const me = b.fighters.find(f => f.spec.isPlayer) ?? b.fighters.find(f => f.side === 0);
  const killed: number[] = [];
  if (b.setup.lethal) for (const f of b.fighters) if (f.side === 1 && !f.alive && f.spec.npc !== undefined) killed.push(f.spec.npc);
  ev.push({ t: 'end', outcome });
  b.waiting = undefined;
  b.over = {
    outcome, hpLeft: me ? Math.max(0, me.hp) : 0, mpLeft: me ? Math.max(0, me.mp) : 0, turns: b.turn, killed,
    lifeCost: b.lifeCost, used: { ...b.used }, events: b.events + ev.length, fled: outcome === 'flee',
    allies: b.fighters.filter(f => f.side === 0).map(f => ({ hp: Math.max(0, f.hp), mp: Math.max(0, f.mp), alive: f.alive })),
  };
  return true;
}
function timeUp(b: BattleState, ev: BattleEvent[]) {
  const ratio = (side: number) => {
    const fs = b.fighters.filter(f => f.side === side);
    return fs.reduce((s, f) => s + Math.max(0, f.hp), 0) / Math.max(1, fs.reduce((s, f) => s + f.maxHp, 0));
  };
  finish(b, ev, ratio(0) > ratio(1) ? 'win' : 'lose');
}
const turnCap = (b: BattleState) => Math.round(CFG.combat.maxTurns * Math.max(1, b.fighters.length / 2));

/** 推进行动条，返回下一个行动者 */
function nextActor(b: BattleState): Fighter | undefined {
  const alive = b.fighters.filter(f => f.alive);
  if (!alive.length) return undefined;
  const avg = Math.max(1e-6, alive.reduce((s, f) => s + Math.max(1e-6, num(f.spec.stats.spd, 1)), 0) / alive.length);
  let best: Fighter | undefined, bt = Infinity;
  const rates = alive.map(f => rateOf(f, avg));
  alive.forEach((f, k) => { const t = Math.max(0, 100 - f.gauge) / rates[k]; if (t < bt - 1e-9) { bt = t; best = f; } });
  alive.forEach((f, k) => { f.gauge = Math.min(100, f.gauge + rates[k] * bt); });
  return best;
}
const gaugesOf = (b: BattleState) => b.fighters.map(f => (f.alive ? Math.round(f.gauge) : -1));

/** 回合开始：冷却、持续效果、状态计时。返回是否可以行动 */
function turnStart(b: BattleState, ev: BattleEvent[], f: Fighter): boolean {
  b.turn++;
  ev.push({ t: 'turn', who: f.i, turn: b.turn, gauges: gaugesOf(b) });
  f.defending = false;
  // 对手得到过一次应对机会后，Boss 的蓄力才算就绪
  for (const e of foes(b, f)) if (e.charge) e.charge.ready = true;
  for (let k = 0; k < f.cds.length; k++) if (f.cds[k] > 0) f.cds[k]--;
  gainMp(ev, f, f.maxMp * 0.03);
  // 特性：回春、灼烧光环
  if (has(f, 'regen3')) heal(ev, f, f.maxHp * 0.03);
  if (has(f, 'regen4')) heal(ev, f, f.maxHp * 0.04);
  if (has(f, 'burn_aura')) {
    const es = foes(b, f);
    if (es.length) ev.push({ t: 'trait', who: f.i, id: 'burn_aura', text: `${f.name}烈阳灼身` });
    for (const e of es) {
      const dmg = Math.max(1, Math.round(atkOf(f) * 0.12 * (1 - clamp(num(e.spec.stats.res?.fire, 0), -0.75, 0.75))));
      const dead = rawDamage(b, e, dmg, true);
      ev.push({ t: 'dot', target: e.i, id: 'burn', dmg, hp: e.hp, killed: dead || undefined });
    }
  }
  // 持续效果
  const reg = st(f, 'regen');
  if (reg) heal(ev, f, f.maxHp * reg.power);
  for (const id of ['burn', 'poison', 'bleed'] as StatusId[]) {
    const s = st(f, id);
    if (!s || !f.alive) continue;
    const src = b.fighters[s.src];
    let dmg = Math.max(1, num(src?.spec.stats.atk, 1)) * s.power;
    if (id === 'poison') dmg *= 1 + 0.25 * s.age;
    const elem: DmgElem | undefined = id === 'burn' ? 'fire' : id === 'poison' ? 'wood' : undefined;
    if (elem) dmg *= 1 - clamp(num(f.spec.stats.res?.[elem], 0), -0.75, 0.75);
    if (src) dmg *= realmMult(src.spec, f.spec);
    dmg = Math.max(1, Math.round(num(dmg, 1)));
    const dead = rawDamage(b, f, dmg, true);
    ev.push({ t: 'dot', target: f.i, id, dmg, hp: f.hp, killed: dead || undefined });
  }
  if (!f.alive) return false;
  // 控制：冰封 / 眩晕必定跳过，恐惧按概率
  let skip: StatusId | undefined;
  if (st(f, 'freeze')) skip = 'freeze'; else if (st(f, 'stun')) skip = 'stun';
  else { const fear = st(f, 'fear'); if (fear && chance(b, fear.power)) skip = 'fear'; }
  if (f.ccImmune > 0) f.ccImmune--;
  // 状态计时
  for (const s of f.statuses.slice()) {
    s.age++; s.turns--;
    if (s.turns <= 0) removeStatus(ev, f, s.id);
  }
  if (skip) {
    ev.push({ t: 'skip', who: f.i, id: skip });
    if (skip !== 'fear') f.ccImmune = 2;
    // 被硬控会打断蓄力
    if (f.charge && skip !== 'fear') { ev.push({ t: 'cancel', who: f.i, name: f.charge.name }); b.log.push(`${f.name}的「${f.charge.name}」被打断！`); f.charge = undefined; f.pattern++; }
    return false;
  }
  return true;
}
function turnEnd(b: BattleState, ev: BattleEvent[], f: Fighter) {
  if (f.alive) {
    f.acts++;
    f.gauge = 0;
    if (has(f, 'extra_turn') && !f.used.extra_turn) {
      f.used.extra_turn = true; f.gauge = 100;
      ev.push({ t: 'trait', who: f.i, id: 'extra_turn', text: `${f.name}身法如电，再动一次` });
    }
  }
  checkPhase(b, ev);
}

/** 执行一次行动（AI 或玩家指令） */
function act(b: BattleState, ev: BattleEvent[], f: Fighter, cmd?: BattleCmd) {
  // Boss 蓄力重击
  if (f.spec.boss && !cmd) {
    if (f.charge && f.charge.ready) {
      const c = f.charge; f.charge = undefined; f.pattern++;
      const targets = foes(b, f);
      ev.push({ t: 'act', who: f.i, name: c.name, skill: c.skill, targets: targets.map(x => x.i), heavy: true, mp: f.mp });
      b.log.push(`${f.name}释放「${c.name}」！`);
      applySkill(b, ev, f, c.skill, targets, { heavy: true });
      return;
    }
    const cycle = f.phase >= 3 ? 3 : 4;
    if (!f.charge && f.pattern % cycle === cycle - 1 && !st(f, 'seal')) {
      f.charge = heavyOf(f);
      ev.push({ t: 'telegraph', who: f.i, name: f.charge.name, turns: 1 });
      b.log.push(`${f.name}开始蓄力「${f.charge.name}」，快防御！`);
      f.used.tele = true;
      return;
    }
    if (!f.charge) f.pattern++;
  }
  if (!cmd) {
    // 敌方 Boss 正在蓄力：没有可用的打断手段时大概率选择防御
    const threat = foes(b, f).find(e => e.charge);
    if (threat && !f.spec.boss) {
      const canStop = threat.ccImmune <= 0 && f.spec.skills.some((s, k) => canUse(f, k) && offensive(s.skill) && (s.skill.status?.id === 'stun' || s.skill.status?.id === 'freeze'));
      if (!canStop && chance(b, 0.8)) {
        f.defending = true; gainMp(ev, f, f.maxMp * 0.12);
        ev.push({ t: 'defend', who: f.i }); ev.push({ t: 'mp', target: f.i, n: 0, mp: f.mp });
        return;
      }
    }
    const c = aiChoose(b, f);
    if (c.k < 0) basicAttack(b, ev, f, c.target); else useSkill(b, ev, f, c.k, c.target);
    return;
  }
  switch (cmd.type) {
    case 'skill': {
      const k = num(cmd.skill, -1);
      if (k >= 0 && canUse(f, k)) useSkill(b, ev, f, k, cmd.target); else basicAttack(b, ev, f, cmd.target);
      break;
    }
    case 'attack': basicAttack(b, ev, f, cmd.target); break;
    case 'defend':
      f.defending = true; gainMp(ev, f, f.maxMp * 0.12);
      ev.push({ t: 'defend', who: f.i }); ev.push({ t: 'mp', target: f.i, n: 0, mp: f.mp });
      break;
    case 'item': {
      if (!cmd.item) { basicAttack(b, ev, f, cmd.target); break; }
      const sk = cmd.item.skill, targets = pickTargets(b, f, sk, cmd.target);
      b.used[cmd.item.id] = (b.used[cmd.item.id] ?? 0) + 1;
      ev.push({ t: 'act', who: f.i, name: cmd.item.name, skill: sk, targets: targets.map(x => x.i), item: cmd.item.id, mp: f.mp });
      b.log.push(`${f.name}使用了${cmd.item.name}。`);
      applySkill(b, ev, f, sk, targets, {});
      // 约定：道具技能的 mp 为负值表示回复灵力（如回灵丹 mp: -0.4 即回复 40% 灵力）
      if (num(sk.mp, 0) < 0) gainMp(ev, f, -num(sk.mp) * f.maxMp, true);
      break;
    }
    case 'flee': {
      const ok = tryFlee(b, f);
      ev.push({ t: 'flee', ok });
      b.log.push(ok ? `${f.name}成功脱身。` : `${f.name}逃跑失败！`);
      if (ok) finish(b, ev, 'flee');
      break;
    }
    case 'talk': case 'yield': {
      const r = tryTalk(b, f, cmd.type);
      ev.push({ t: 'talk', ok: r.ok, text: r.text, kind: cmd.type });
      b.log.push(r.text);
      if (r.ok) finish(b, ev, cmd.type);
      break;
    }
  }
}
/** 逃跑成功率（界面可用于提示） */
export function fleeChance(b: BattleState, f?: Fighter): number {
  const me = f ?? b.fighters.find(x => x.spec.isPlayer) ?? b.fighters[0];
  if (!b.setup.canFlee) return 0;
  if (has(me, 'flee_sure')) return 1;
  const es = foes(b, me);
  const fast = Math.max(1, ...es.filter(e => !st(e, 'stun') && !st(e, 'freeze')).map(e => num(e.spec.stats.spd, 1)));
  const ratio = clamp(num(me.spec.stats.spd, 1) / fast, 0.4, 1.8);
  return clamp(CFG.combat.fleeBase * ratio + (st(me, 'haste') ? 0.15 : 0) - (st(me, 'slow') ? 0.15 : 0), 0.08, 0.95);
}
function tryFlee(b: BattleState, f: Fighter): boolean {
  const p = fleeChance(b, f);
  if (p <= 0) return false;
  if (p >= 1) return true;
  return chance(b, p);
}
/** 谈判 / 求饶成功率；每场各只能尝试一次 */
export function talkChance(b: BattleState, kind: 'talk' | 'yield'): number {
  if (!b.setup.canTalk || b.tried[kind]) return 0;
  const es = b.fighters.filter(f => f.side === 1 && f.alive);
  if (!es.length || es.every(e => e.spec.isBeast)) return 0;
  const ratio = sidePower(b, 0) / sidePower(b, 1);
  let p: number;
  if (kind === 'talk') {
    // 谈判：实力越强对方越愿意罢手
    p = 0.12 + 0.38 * clamp(ratio, 0, 1.8);
    if (b.setup.kind === 'ambush') p -= 0.2;
    if (b.setup.kind === 'spar' || b.setup.kind === 'arena') p -= 0.1;
  } else {
    // 求饶：对方越强越不屑下杀手；生死之战更难
    p = 0.4 + 0.25 * clamp(1 / ratio - 1, -0.8, 1.2);
    if (b.setup.lethal) p -= 0.2;
    if (b.setup.kind === 'ambush') p -= 0.1;
    if (b.setup.kind === 'spar') p += 0.4;
  }
  if (es.some(e => e.spec.boss)) p -= 0.15;
  return clamp(p, 0.03, 0.92);
}
function tryTalk(b: BattleState, f: Fighter, kind: 'talk' | 'yield'): { ok: boolean; text: string } {
  const es = b.fighters.filter(x => x.side === 1 && x.alive);
  if (!b.setup.canTalk) return { ok: false, text: '对方根本不给开口的机会。' };
  if (es.every(e => e.spec.isBeast)) return { ok: false, text: '妖兽不通人言，回应你的只有低吼。' };
  if (b.tried[kind]) return { ok: false, text: '对方已不再理会你的言语。' };
  const p = talkChance(b, kind);
  b.tried[kind] = true;
  const ok = chance(b, p), who = es[0].name;
  if (kind === 'talk') return ok ? { ok, text: `${who}权衡片刻，收起了兵刃：「今日便到此为止。」` } : { ok, text: `${who}冷笑一声：「多说无益，手底下见真章！」` };
  return ok ? { ok, text: `${who}瞥了你一眼，挥袖道：「滚吧。」` } : { ok, text: `${who}不为所动：「现在求饶，晚了。」` };
}

/**
 * 推进战斗直到需要玩家指令（b.waiting 被设置）或战斗结束，返回期间产生的事件。
 * cmd：替等待中的玩家行动；auto：玩家也交给 AI；maxActs：最多开始多少个新回合（界面逐个行动回放时传 1）。
 */
export function battleStep(b: BattleState, cmd?: BattleCmd, auto = false, maxActs = Infinity): BattleEvent[] {
  const ev: BattleEvent[] = [];
  if (b.over) return ev;
  if (!b.started) opening(b, ev);
  let guard = 0, started = 0;
  for (;;) {
    if (checkEnd(b, ev)) break;
    if (++guard > 5000) { timeUp(b, ev); break; }
    let f: Fighter | undefined;
    if (b.waiting !== undefined) {
      // 上一次停在等待玩家指令处
      f = b.fighters[b.waiting];
      if (!cmd && !auto) break;
      b.waiting = undefined;
    } else {
      if (b.turn >= turnCap(b)) { timeUp(b, ev); break; }
      if (started >= maxActs) break;
      started++;
      f = nextActor(b);
      if (!f) { timeUp(b, ev); break; }
      const ok = turnStart(b, ev, f);
      if (checkEnd(b, ev)) break;
      if (!ok) { if (f.alive) { f.gauge = 0; f.acts++; } checkPhase(b, ev); continue; }
      if (f.spec.isPlayer && f.side === 0 && !auto && !cmd) { b.waiting = f.i; break; }
    }
    const useCmd = f.spec.isPlayer && f.side === 0 ? cmd : undefined;
    if (useCmd) cmd = undefined;
    act(b, ev, f, useCmd);
    if (b.over) break;
    if (f.used.tele) {
      // 蓄力回合：行动条只清到一半，重击来得更快
      f.used.tele = false; f.gauge = 40; f.acts++;
      checkPhase(b, ev); continue;
    }
    turnEnd(b, ev, f);
  }
  b.events += ev.length;
  const done = b.over as BattleOutcome | undefined;
  if (done) done.events = b.events;
  if (b.log.length > 200) b.log.splice(0, b.log.length - 200);
  return ev;
}

export function simulateBattle(setup: BattleSetup, seed: number): BattleOutcome {
  const b = createBattle(setup, seed);
  let n = 0;
  while (!b.over && n++ < 10000) battleStep(b, undefined, true);
  if (!b.over) timeUp(b, []);
  return b.over!;
}
export function estimateWinRate(setup: BattleSetup, seed: number, n = 30): number {
  let win = 0;
  n = Math.max(1, Math.round(n));
  for (let k = 0; k < n; k++) if (simulateBattle(setup, ((seed | 0) + k * 7919 + 13) | 0).outcome === 'win') win++;
  return win / n;
}
export function dangerLabel(winRate: number): { text: string; tone: 'good' | 'info' | 'bad' } {
  if (winRate >= 0.9) return { text: '稳操胜券', tone: 'good' };
  if (winRate >= 0.65) return { text: '略占上风', tone: 'good' };
  if (winRate >= 0.4) return { text: '势均力敌', tone: 'info' };
  if (winRate >= 0.15) return { text: '凶多吉少', tone: 'bad' };
  return { text: '九死一生', tone: 'bad' };
}

// ───────────────────────── 手动测试用 ─────────────────────────
/** 按总等级生成一份标准面板（生命≈10×战力，攻击≈战力，防御≈0.6×战力） */
export function dummyStats(lv: number, mul = 1): Stats {
  const p = powerAtLv(lv) * mul;
  return {
    hp: Math.round(p * 10), mp: Math.round(p * 5), sense: Math.round(p), atk: Math.round(p), def: Math.round(p * 0.6), spd: Math.round(p * 0.5) + 5,
    crit: CFG.combat.critBase, dodge: 0.05, hit: 0.95, critDmg: CFG.combat.critDmg, res: {}, elemDmg: {}, lawPower: 0, leech: 0,
  };
}
export function dummyFighter(name: string, side: 0 | 1, lv: number, elem: DmgElem, over: Partial<FighterSpec> = {}): FighterSpec {
  const fx: Partial<Record<DmgElem, string>> = { fire: 'flame', ice: 'frost', water: 'wave', thunder: 'thunder', metal: 'sword', wood: 'poison', earth: 'quake', wind: 'wind', light: 'light', dark: 'dark', space: 'void', time: 'time', soul: 'soul', chaos: 'chaos', phys: 'slash' };
  const en = ELEM_NAMES[elem];
  return {
    name, side, art: '', lv, realm: fromLv(lv).realm, stats: dummyStats(lv), elem,
    skills: [
      { id: 'd1', name: `${en}灵击`, skill: { power: 1.5, mp: 0.08, cd: 1, target: 'one', kind: 'dmg', elem, fx: fx[elem] ?? 'bolt' } },
      { id: 'd2', name: `${en}潮`, skill: { power: 1.1, mp: 0.12, cd: 2, target: 'all', kind: 'dmg', elem, fx: 'swordqi' } },
      { id: 'd3', name: '回春术', skill: { power: 1, mp: 0.15, cd: 4, target: 'self', kind: 'heal', elem: 'wood', fx: 'heal' } },
    ],
    ...over,
  };
}
/** 一场用于手动测试的 Boss 战：玩家 + 灵宠 对 蛟龙 Boss + 妖狼 */
export function makeDummySetup(): BattleSetup {
  const me = dummyFighter('云青岚', 0, 22, 'metal', { isPlayer: true, traits: ['crit_pierce'] });
  me.skills = [
    { id: 's1', name: '御剑术', skill: { power: 1.6, mp: 0.08, cd: 1, target: 'one', kind: 'dmg', elem: 'metal', fx: 'sword' } },
    { id: 's2', name: '万剑归宗', skill: { power: 1.3, mp: 0.16, cd: 3, target: 'all', kind: 'dmg', elem: 'metal', fx: 'swordqi', hits: 2 } },
    { id: 's3', name: '定身雷', skill: { power: 0.9, mp: 0.12, cd: 4, target: 'one', kind: 'dmg', elem: 'thunder', fx: 'thunder', status: { id: 'stun', chance: 0.9, turns: 1 } } },
    { id: 's4', name: '玄龟盾', skill: { power: 1.4, mp: 0.12, cd: 4, target: 'self', kind: 'shield', elem: 'earth', fx: 'shield' } },
    { id: 's5', name: '回春术', skill: { power: 1.3, mp: 0.15, cd: 3, target: 'ally', kind: 'heal', elem: 'wood', fx: 'heal' } },
    { id: 's6', name: '燃血诀', skill: { power: 3.2, mp: 0.1, cd: 5, target: 'one', kind: 'dmg', elem: 'fire', fx: 'flame', hpCost: 0.15, lifeCost: 1, status: { id: 'burn', chance: 1, turns: 3 } } },
  ];
  const pet = dummyFighter('小白', 0, 20, 'ice', { isBeast: true, pet: true, art: 'beast_wolf' });
  const boss = dummyFighter('覆海蛟龙', 1, 23, 'water', { isBeast: true, boss: true, art: 'boss_dragon', traits: ['regen3'] });
  boss.stats = { ...boss.stats, hp: boss.stats.hp * 2.2 };
  boss.skills = [
    { id: 'b1', name: '怒涛', skill: { power: 1.5, mp: 0.05, cd: 1, target: 'one', kind: 'dmg', elem: 'water', fx: 'wave' } },
    { id: 'b2', name: '寒潮吐息', skill: { power: 1.0, mp: 0.08, cd: 2, target: 'all', kind: 'dmg', elem: 'ice', fx: 'frost', status: { id: 'slow', chance: 0.5, turns: 2 } } },
    { id: 'b3', name: '龙威', skill: { power: 0, mp: 0.06, cd: 4, target: 'all', kind: 'debuff', elem: 'soul', fx: 'soul', status: { id: 'fear', chance: 0.7, turns: 2 } } },
  ];
  const wolf = dummyFighter('啸月妖狼', 1, 19, 'wind', { isBeast: true, art: 'beast_wolf', traits: ['poison_hit'] });
  return {
    id: 1, title: '寒潭蛟龙', kind: 'boss', allies: [me, pet], enemies: [boss, wolf], bg: 'scene_cave',
    canFlee: true, canTalk: false, lethal: true, terrain: { name: '寒潭', elem: 'water', pct: 0.15 }, win: [], lose: [], region: '',
  };
}
