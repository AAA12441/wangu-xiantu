// 回合制策略战斗引擎（纯函数式，可被自动化模拟调用）
import { BEATS } from './data';

export const rnd = () => Math.random();
export const ri = (a: number, b: number) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
export const chance = (p: number) => Math.random() < p;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function wpick<T>(items: T[], w: (t: T) => number): T {
  let s = 0; for (const it of items) s += Math.max(0, w(it));
  let r = Math.random() * s;
  for (const it of items) { r -= Math.max(0, w(it)); if (r <= 0) return it; }
  return items[items.length - 1];
}
export function seeded(seed: number) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function fmt(n: number): string {
  if (!isFinite(n)) return '∞';
  const a = Math.abs(n);
  if (a >= 1e16) return (n / 1e16).toFixed(2) + '京';
  if (a >= 1e12) return (n / 1e12).toFixed(2) + '兆';
  if (a >= 1e8) return (n / 1e8).toFixed(2) + '亿';
  if (a >= 1e4) return (n / 1e4).toFixed(a >= 1e6 ? 0 : 1) + '万';
  return String(Math.round(n));
}

export type SkillKind = 'atk' | 'soul' | 'def' | 'move' | 'forbid' | 'array' | 'domain' | 'weak' | 'dot' | 'drain';
export interface Skill { id: string; n: string; kind: SkillKind; elem: string; pow: number; cost: number; cd: number; tag?: string }
export interface Buff { k: string; v: number; t: number }
export interface Fighter {
  n: string; hp: number; hpMax: number; mp: number; mpMax: number; atk: number; def: number; soul: number; spd: number; crit: number; dodge: number;
  elem: string; gi: number; realm: number; skills: Skill[]; cds: Record<string, number>; buffs: Buff[]; sp: string; revived?: boolean; guard?: boolean;
  look: { human: boolean; seed: number; beast?: string; phys?: string; sex?: number; boss?: boolean };
}
export interface Ev { who: 'a' | 'b'; t: 'hit' | 'miss' | 'heal' | 'buff' | 'info'; dmg?: number; crit?: boolean; n: string; elem?: string; kind?: string; txt?: string }
export interface Battle { a: Fighter; b: Fighter; turn: number; over: boolean; win: boolean; fled: boolean; log: string[] }
export type Act = { t: 'atk' } | { t: 'skill'; id: string } | { t: 'guard' } | { t: 'flee' } | { t: 'item' };

const sum = (f: Fighter, k: string) => f.buffs.reduce((s, b) => s + (b.k === k ? b.v : 0), 0);
const addBuff = (f: Fighter, k: string, v: number, t: number) => { f.buffs.push({ k, v, t }); };

function strike(B: Battle, who: 'a' | 'b', sk: Skill, evs: Ev[]) {
  const att = who === 'a' ? B.a : B.b, def = who === 'a' ? B.b : B.a;
  const soulAtk = sk.kind === 'soul';
  if (!soulAtk && chance(clamp(def.dodge + sum(def, 'dodge'), 0, 0.75))) { evs.push({ who, t: 'miss', n: sk.n, elem: sk.elem, kind: sk.kind }); return 0; }
  const atkv = att.atk * Math.max(0.2, 1 + sum(att, 'atk')), defv = def.def * Math.max(0.2, 1 + sum(def, 'def'));
  let raw = soulAtk ? att.soul * sk.pow * 1.1 - def.soul * 0.35 : atkv * sk.pow - defv * 0.5;
  raw = Math.max(raw, (soulAtk ? att.soul : atkv) * sk.pow * 0.08);
  if (BEATS[sk.elem] === def.elem) raw *= 1.25;
  else if (BEATS[def.elem] === sk.elem && att.sp !== 'chaos') raw *= 0.85;
  raw *= clamp(1 + 0.18 * (att.gi - def.gi), 0.35, 2.2); // 境界压制
  const crit = chance(att.crit); if (crit) raw *= 1.8;
  if (def.guard) raw *= 0.45;
  raw *= 0.9 + rnd() * 0.2;
  let dmg = Math.max(1, Math.round(raw));
  for (const b of def.buffs) if (b.k === 'shield' && b.v > 0 && dmg > 0) { const ab = Math.min(b.v, dmg); b.v -= ab; dmg -= ab; }
  def.hp -= dmg;
  evs.push({ who, t: 'hit', dmg, crit, n: sk.n, elem: sk.elem, kind: sk.kind });
  if (att.sp === 'devour' || sk.kind === 'drain') { const h = Math.round(dmg * (sk.kind === 'drain' ? 0.5 : 0.15)); att.hp = Math.min(att.hpMax, att.hp + h); if (h > 0) evs.push({ who, t: 'heal', dmg: h, n: '吞噬' }); }
  if (def.hp <= 0) {
    if (def.sp === 'undying' && !def.revived) { def.revived = true; def.hp = Math.round(def.hpMax * 0.3); evs.push({ who: who === 'a' ? 'b' : 'a', t: 'info', n: '劫灰重生', txt: `${def.n}于劫灰中重生！` }); }
    else { def.hp = 0; B.over = true; B.win = who === 'a'; }
  }
  return dmg;
}

const BASIC: Skill = { id: '_atk', n: '普通攻击', kind: 'atk', elem: '无', pow: 1, cost: 0, cd: 0 };
export function usable(f: Fighter, s: Skill) { return (f.cds[s.id] || 0) <= 0 && f.mp >= s.cost; }

function useSkill(B: Battle, who: 'a' | 'b', sk: Skill, evs: Ev[]) {
  const me = who === 'a' ? B.a : B.b, op = who === 'a' ? B.b : B.a;
  me.mp -= sk.cost; if (sk.cd) me.cds[sk.id] = sk.cd + 1;
  switch (sk.kind) {
    case 'atk': case 'soul': case 'drain': strike(B, who, sk, evs); break;
    case 'forbid': { const c = Math.round(me.hp * 0.15); me.hp -= c; evs.push({ who, t: 'info', n: sk.n, txt: `${me.n}燃烧精血（-${fmt(c)}）` }); strike(B, who, sk, evs); break; }
    case 'def': { const v = Math.round(sk.pow * 0.25 * me.hpMax); addBuff(me, 'shield', v, 3); if (sk.tag === 'heal') me.hp = Math.min(me.hpMax, me.hp + v * 0.5); evs.push({ who, t: 'buff', n: sk.n, txt: `护盾 ${fmt(v)}`, kind: 'def', elem: sk.elem }); break; }
    case 'move': addBuff(me, 'dodge', sk.pow, 3); evs.push({ who, t: 'buff', n: sk.n, txt: `闪避大增`, kind: 'move', elem: sk.elem }); break;
    case 'domain': addBuff(me, 'atk', sk.pow, 4); addBuff(me, 'def', sk.pow * 0.6, 4); evs.push({ who, t: 'buff', n: sk.n, txt: '异象展开，攻防提升', kind: 'domain', elem: sk.elem }); break;
    case 'array': addBuff(op, 'def', -sk.pow, 4); addBuff(op, 'dot', 0.04, 4); evs.push({ who, t: 'buff', n: sk.n, txt: '大阵落下，敌防御下降并持续受创', kind: 'array', elem: sk.elem }); break;
    case 'weak': addBuff(op, 'atk', -sk.pow, 3); evs.push({ who, t: 'buff', n: sk.n, txt: '敌攻击被镇封', kind: 'array', elem: sk.elem }); break;
    case 'dot': addBuff(op, 'dot', sk.pow, 4); strike(B, who, { ...sk, kind: 'atk', pow: 1.2 }, evs); break;
  }
}

export function aiPick(me: Fighter, op: Fighter): Act {
  const us = me.skills.filter(s => usable(me, s));
  if (!us.length) return { t: 'atk' };
  const hasBuff = (k: string) => me.buffs.some(b => b.k === k && b.t > 0);
  const dom = us.find(s => s.kind === 'domain'); if (dom && !hasBuff('atk')) return { t: 'skill', id: dom.id };
  if (me.hp < me.hpMax * 0.4) { const d = us.find(s => s.kind === 'def'); if (d && !hasBuff('shield') && chance(0.7)) return { t: 'skill', id: d.id }; }
  const off = us.filter(s => ['atk', 'soul', 'forbid', 'drain', 'dot', 'array', 'weak'].includes(s.kind) && !(s.kind === 'forbid' && me.hp < me.hpMax * 0.3) && !((s.kind === 'array' || s.kind === 'weak') && op.buffs.some(b => b.v < 0)));
  if (off.length && chance(0.8)) { off.sort((x, y) => y.pow * (y.kind === 'array' ? 6 : 1) - x.pow * (x.kind === 'array' ? 6 : 1)); return { t: 'skill', id: off[0].id }; }
  return { t: 'atk' };
}

function act(B: Battle, who: 'a' | 'b', a: Act, evs: Ev[]) {
  const me = who === 'a' ? B.a : B.b, op = who === 'a' ? B.b : B.a;
  if (a.t === 'atk') strike(B, who, { ...BASIC, elem: me.elem }, evs);
  else if (a.t === 'skill') { const sk = me.skills.find(s => s.id === a.id); if (sk && usable(me, sk)) useSkill(B, who, sk, evs); else strike(B, who, { ...BASIC, elem: me.elem }, evs); }
  else if (a.t === 'guard') { me.guard = true; me.mp = Math.min(me.mpMax, me.mp + me.mpMax * 0.12); evs.push({ who, t: 'buff', n: '防御', txt: '凝神防御，回复神力', kind: 'def' }); }
  else if (a.t === 'flee') {
    const p = me.sp === 'void' ? 1 : clamp(0.5 + (me.spd - op.spd) / 200 - (op.gi - me.gi) * 0.1, 0.1, 0.95);
    if (chance(p)) { B.over = true; B.fled = true; evs.push({ who, t: 'info', n: '逃跑', txt: `${me.n}遁走了。` }); }
    else evs.push({ who, t: 'info', n: '逃跑', txt: '逃跑失败！' });
  } else evs.push({ who, t: 'info', n: '用药', txt: `${me.n}服下丹药。` });
}

function endTurn(B: Battle, f: Fighter, who: 'a' | 'b', evs: Ev[]) {
  const dot = sum(f, 'dot');
  if (dot > 0 && !B.over) { const d = Math.round(f.hpMax * dot); f.hp -= d; evs.push({ who: who === 'a' ? 'b' : 'a', t: 'hit', dmg: d, n: '灼烧', kind: 'dot', elem: '火' }); if (f.hp <= 0) { f.hp = 0; B.over = true; B.win = who === 'b'; } }
  f.buffs = f.buffs.filter(b => --b.t > 0 && !(b.k === 'shield' && b.v <= 0));
  for (const k in f.cds) if (f.cds[k] > 0) f.cds[k]--;
  f.mp = Math.min(f.mpMax, f.mp + f.mpMax * 0.03);
  if (f.sp === 'regen' && f.hp > 0) f.hp = Math.min(f.hpMax, f.hp + f.hpMax * 0.02);
}

/** 推进一个回合：玩家行动 → 敌方行动 → 回合结算。返回用于演出的事件列表。 */
export function step(B: Battle, a: Act): Ev[] {
  const evs: Ev[] = [];
  if (B.over) return evs;
  B.turn++; B.a.guard = false;
  act(B, 'a', a, evs);
  if (!B.over) {
    B.b.guard = false;
    if (B.a.sp === 'time' && chance(0.2)) evs.push({ who: 'a', t: 'info', n: '岁月长河', txt: '时光凝滞，敌人错失了出手时机！' });
    else {
      act(B, 'b', aiPick(B.b, B.a), evs);
      if (!B.over && B.b.spd > B.a.spd * 1.4 && chance(0.25)) act(B, 'b', aiPick(B.b, B.a), evs);
    }
  }
  endTurn(B, B.a, 'a', evs); endTurn(B, B.b, 'b', evs);
  if (!B.over && B.turn >= 60) { B.over = true; B.win = B.a.hp / B.a.hpMax > B.b.hp / B.b.hpMax; }
  for (const e of evs) B.log.push(e.t === 'hit' ? `${e.who === 'a' ? B.a.n : B.b.n}【${e.n}】${e.crit ? '暴击！' : ''}造成 ${fmt(e.dmg!)} 伤害` : e.t === 'miss' ? `${e.who === 'a' ? B.a.n : B.b.n}【${e.n}】被闪避` : e.t === 'heal' ? `${e.who === 'a' ? B.a.n : B.b.n}回复 ${fmt(e.dmg!)}` : `【${e.n}】${e.txt || ''}`);
  return evs;
}
export function newBattle(a: Fighter, b: Fighter): Battle { return { a, b, turn: 0, over: false, win: false, fled: false, log: [] }; }
/** 自动打完一场（用于NPC对战与数值模拟） */
export function autoBattle(a: Fighter, b: Fighter): Battle { const B = newBattle(a, b); while (!B.over) step(B, aiPick(B.a, B.b)); return B; }
