// 玩家角色：创建、属性汇总、战斗面板、寿元、背包与装备。
import type { GameState, Player, Attrs, Elem, Mods, Stats, Mode, Equip, Slot, DmgElem, LawId, PathId, Buff } from '../core/types';
import { type R, rand, ri, pick, wpick, gauss, clamp } from '../core/rng';
import { DAYS_YEAR } from '../core/time';
import { REALMS, powerAt, gradeRealm, lvOf } from '../data/realms';
import { ROOTS, PHYSIQUES, PHYSIQUE, TALENTS, TALENT, BACKGROUND, PATHS, PATH, LAWS, LAW, pathLv, lawLv } from '../data/traits';
import { TECH } from '../data/techniques';
import { ITEM, EQUIP, equipStats } from '../data/items';
import { CFG } from '../data/config';
import { safe } from '../core/fmt';
import { fateMods } from './fate';

// ───────── 角色随机生成 ─────────
export interface Rolled { attrs: Attrs; roots: { elem: Elem; purity: number }[]; physique: string; talents: string[]; portrait: number; age: number }
export function rollCharacter(r: R, sex: 0 | 1): Rolled {
  const a = () => Math.round(clamp(gauss(r, 45, 14), 10, 95));
  const attrs: Attrs = { wu: a(), luck: a(), heart: a(), bone: a(), soul: a() };
  // 灵根数量：0 废灵根 5%，单 6%，双 18%，三 34%，四 25%，五 12%
  const n = wpick(r, [0, 1, 2, 3, 4, 5], k => [5, 6, 18, 34, 25, 12][k]);
  const roots: Rolled['roots'] = [];
  while (roots.length < n) {
    const x = rand(r);
    const pool = ROOTS.filter(o => (x < 0.008 ? o.rare === 3 : x < 0.05 ? o.rare === 2 : x < 0.17 ? o.rare === 1 : o.rare === 0));
    const e = pick(r, pool).id;
    if (!roots.some(o => o.elem === e)) roots.push({ elem: e, purity: Math.round(clamp(gauss(r, 60, 18), 20, 100)) });
  }
  roots.sort((x, y) => y.purity - x.purity);
  const rarityW = [0, 62, 14, 10, 8, 3];
  const physique = wpick(r, PHYSIQUES, p => (p.id === 'feiti' ? 5 : rarityW[p.rarity] / PHYSIQUES.filter(q => q.rarity === p.rarity && q.id !== 'feiti').length)).id;
  const talents: string[] = []; const tn = wpick(r, [1, 2, 3], k => [50, 38, 12][k - 1]);
  while (talents.length < tn) { const t = wpick(r, TALENTS.filter(x => x.rarity <= 4), x => [0, 30, 22, 9, 3][x.rarity]).id; if (!talents.includes(t)) talents.push(t); }
  return { attrs, roots, physique, talents, portrait: ri(r, 1, 16), age: ri(r, 14, 18) };
}

export interface NewPlayerOpts { name: string; sex: 0 | 1; background: string; birthplace?: string; mode: Mode; rolled: Rolled; sandMul?: number; /** 天命抽取（及已用抽取次数），降生时发放机缘并写入存档 */ fate?: { draw: import('./fate').FateDraw; draws: number } }
export function createPlayer(g: GameState, o: NewPlayerOpts): Player {
  const bg = BACKGROUND[o.background] ?? BACKGROUND.farmer;
  const attrs = { ...o.rolled.attrs };
  for (const k in bg.attrs) attrs[k as keyof Attrs] = clamp(attrs[k as keyof Attrs] + (bg.attrs[k as keyof Attrs] ?? 0), 5, 100);
  for (const t of o.rolled.talents) { const d = TALENT[t]; if (d?.attrs) for (const k in d.attrs) attrs[k as keyof Attrs] = clamp(attrs[k as keyof Attrs] + (d.attrs[k as keyof Attrs] ?? 0), 5, 100); }
  const loc = o.birthplace && bg.regions.includes(o.birthplace) ? o.birthplace : bg.regions[0];
  const p: Player = {
    name: o.name || '无名', sex: o.sex, portrait: o.rolled.portrait, born: g.day - o.rolled.age * DAYS_YEAR - ri(g, 0, 359), lifeBonus: ri(g, -6, 8),
    background: bg.id, birthplace: loc, attrs, roots: o.rolled.roots.map(x => ({ ...x })), physique: o.rolled.physique, talents: [...o.rolled.talents],
    realm: 0, stage: 0, xp: 0, insight: 0, foundation: 60, demon: 0, mood: 60, toxin: 0, hp: 1, mp: 1, injury: 0,
    lingshi: bg.lingshi, xianjing: 0, inv: {}, gear: [], equipped: {}, techs: {}, skillBar: [], paths: {}, laws: {}, recipes: [],
    loc, activity: { kind: 'idle' }, caves: [], rel: {}, rep: { righteous: 0, demonic: 0, fame: 0 }, karma: 0, flags: { ...(bg.flags ?? {}) }, eventCd: {}, later: [],
    pets: [], buffs: [], used: {}, stat: {}, mode: o.mode, sandMul: o.sandMul ?? 1, discovered: [loc], codex: [], unlocked: [], titles: [],
  };
  for (const id in bg.items) if (ITEM[id]) p.inv[id] = bg.items[id];
  for (const t of bg.techs ?? []) if (TECH[t]) { p.techs[t] = { lv: 0, exp: 0 }; if (TECH[t].kind === 'main') p.mainTech = t; else if (TECH[t].skill) p.skillBar.push(t); }
  if (p.flags.startRealm) { p.realm = 1; delete p.flags.startRealm; }
  g.player = p;
  const s = calcStats(g); p.hp = s.hp; p.mp = s.mp;
  return p;
}

// ───────── 修正汇总 ─────────
const NUM_KEYS = ['hpPct', 'mpPct', 'atkPct', 'defPct', 'spdPct', 'sensePct', 'crit', 'dodge', 'hit', 'critDmg', 'cultPct', 'breakPct', 'insightPct', 'lifespan', 'allRes', 'lawPower', 'lootPct', 'tribPct', 'craftPct', 'mpRegenPct', 'leech'] as const;
export function addMods(t: Mods, m: Mods | undefined, k = 1): Mods {
  if (!m) return t;
  for (const key of NUM_KEYS) if (m[key]) t[key] = (t[key] ?? 0) + m[key]! * k;
  if (m.res) { t.res ??= {}; for (const e in m.res) t.res[e as DmgElem] = (t.res[e as DmgElem] ?? 0) + m.res[e as DmgElem]! * k; }
  if (m.elemDmg) { t.elemDmg ??= {}; for (const e in m.elemDmg) t.elemDmg[e as DmgElem] = (t.elemDmg[e as DmgElem] ?? 0) + m.elemDmg[e as DmgElem]! * k; }
  return t;
}
/** 熟练度对被动的放大 */
export const profMul = (lv: number) => [0.7, 1, 1.25, 1.5, 1.8][clamp(lv, 0, 4)];
export const hasPerk = (p: Player, path: PathId, n: number) => pathLv(p.paths[path]) >= [1, 3, 5, 7, 9][n];
export const hasLawPerk = (p: Player, law: LawId, n: number) => lawLv(p.laws[law]) >= [1, 3, 5, 7, 9][n];
export const equippedList = (p: Player): Equip[] => Object.values(p.equipped).map(uid => p.gear.find(e => e.uid === uid)).filter((e): e is Equip => !!e && e.dur > 0);

/** 汇总全部来源的修正：体质、天赋、功法、装备词条、道路、法则、增益、洞府等 */
export function collectMods(g: GameState): Mods {
  const p = g.player, m: Mods = {};
  const phys = PHYSIQUE[p.physique];
  if (phys) {
    addMods(m, phys.mods);
    if (p.physique === 'feiti') { const relief = Math.min(0.4, (p.flags.feitiRelief ?? 0) * 0.1); m.cultPct = (m.cultPct ?? 0) + relief; if (p.flags.niming) { m.cultPct = (m.cultPct ?? 0) + 0.2; m.breakPct = (m.breakPct ?? 0) + 0.05; } }
    if (p.physique === 'hundun') { const k = (p.flags.hundunGrow ?? 0) * 0.06; for (const key of ['hpPct', 'atkPct', 'defPct', 'mpPct', 'sensePct'] as const) m[key] = (m[key] ?? 0) + k; if (p.realm < 5) m.cultPct = (m.cultPct ?? 0) - 0.5; }
  }
  for (const t of p.talents) addMods(m, TALENT[t]?.mods);
  if (p.fate) { const f = fateMods(p); m.cultPct = (m.cultPct ?? 0) + f.cultPct; m.breakPct = (m.breakPct ?? 0) + f.breakPct; m.insightPct = (m.insightPct ?? 0) + f.insightPct; }
  for (const id in p.techs) {
    const d = TECH[id]; if (!d?.mods) continue;
    if (d.kind === 'main' && id !== p.mainTech) continue; // 只有当前主修功法的被动生效
    addMods(m, d.mods, profMul(p.techs[id].lv));
  }
  for (const e of equippedList(p)) {
    const d = EQUIP[e.def]; if (!d) continue;
    addMods(m, equipStats(d, e.q, e.lv, e.refine).mods);
    for (const a of e.affixes) if (typeof a.v === 'number' && (NUM_KEYS as readonly string[]).includes(a.k)) (m as Record<string, number>)[a.k] = ((m as Record<string, number>)[a.k] ?? 0) + a.v;
  }
  for (const d of PATHS) { const lv = pathLv(p.paths[d.id]); if (lv) addMods(m, d.mods, lv * (p.physique === 'jianxin' && d.id === 'sword' ? 2 : 1)); }
  for (const d of LAWS) { const lv = lawLv(p.laws[d.id]); if (lv) { addMods(m, d.mods, lv); m.lawPower = (m.lawPower ?? 0) + lv; } }
  for (const b of p.buffs) if (b.until > g.day) addMods(m, b.mods);
  if (hasLawPerk(p, 'thunder', 1)) m.tribPct = (m.tribPct ?? 0) + 0.15;
  if (hasPerk(p, 'body', 4)) m.tribPct = (m.tribPct ?? 0) + 0.25;
  if (hasPerk(p, 'dual', 4)) m.breakPct = (m.breakPct ?? 0) + 0.08;
  return m;
}

// ───────── 寿元 ─────────
export function lifespanOf(g: GameState): number {
  const p = g.player, m = collectMods(g);
  let life = REALMS[p.realm].life;
  if (p.physique === 'jiuyou') life *= 0.85;
  if (hasLawPerk(p, 'life', 4)) life *= 1.3; else if (hasLawPerk(p, 'life', 0)) life *= 1.05;
  return Math.round(life + p.lifeBonus + (m.lifespan ?? 0));
}
export const ageOfPlayer = (g: GameState) => Math.floor((g.day - g.player.born) / DAYS_YEAR);
/** portrait = 0：主角专属头像（6 个年龄段，随年龄与境界自动切换）。 */
export const MY_FACE = 0;
/** 年龄段：少年 <18 · 青年 <26 · 壮年 <41 · 中年 <61 · 老年；结丹后容颜定格于壮年，筑基后至多中年；人仙及以上为仙人相。 */
export function myFaceBand(age: number, realm: number) {
  if (realm >= 13) return 6;
  const a = realm >= 6 ? Math.min(age, 40) : realm >= 5 ? Math.min(age, 60) : age;
  return a < 18 ? 1 : a < 26 ? 2 : a < 41 ? 3 : a < 61 ? 4 : 5;
}
export const myFaceId = (age: number, realm: number) => `portrait_my_${myFaceBand(age, realm)}`;
/** 主角头像素材 id（立绘与战斗共用） */
export const playerArt = (g: GameState) => g.player.portrait === MY_FACE ? myFaceId(ageOfPlayer(g), g.player.realm)
  : `portrait_${g.player.sex ? 'f' : 'm'}_${String(Math.max(1, Math.min(16, g.player.portrait))).padStart(2, '0')}`;
export const yearsLeft = (g: GameState) => lifespanOf(g) - (g.day - g.player.born) / DAYS_YEAR;

// ───────── 战斗面板 ─────────
export function calcStats(g: GameState, mods?: Mods): Stats {
  const p = g.player, m = mods ?? collectMods(g), P = powerAt(p.realm, p.stage);
  const found = 1 + (p.foundation - 60) / 400, hurt = 1 - p.injury * 0.004;
  let gAtk = 0, gDef = 0, gHp = 0, gSpd = 0;
  for (const e of equippedList(p)) { const d = EQUIP[e.def]; if (!d) continue; const s = equipStats(d, e.q, e.lv, e.refine); gAtk += s.atk; gDef += s.def; gHp += s.hp; gSpd += s.spd; }
  const res: Stats['res'] = {}, elemDmg: Stats['elemDmg'] = {};
  for (const e in m.res) res[e as DmgElem] = m.res[e as DmgElem]!;
  for (const e in m.elemDmg) elemDmg[e as DmgElem] = m.elemDmg[e as DmgElem]! * (p.physique === 'wanfa' ? 0.5 : 1);
  if (m.allRes) for (const e of ['metal', 'wood', 'water', 'fire', 'earth', 'wind', 'thunder', 'ice', 'light', 'dark', 'space', 'time', 'phys', 'soul', 'chaos'] as DmgElem[]) res[e] = (res[e] ?? 0) + m.allRes;
  const s: Stats = {
    hp: (P * 10 * (1 + (p.attrs.bone - 50) / 200) * found + gHp) * (1 + (m.hpPct ?? 0)),
    mp: P * 6 * (1 + (p.attrs.soul - 50) / 200) * found * (1 + (m.mpPct ?? 0)),
    sense: P * (1 + (p.attrs.soul - 50) / 150) * (1 + (m.sensePct ?? 0)),
    atk: (P * (1 + (p.attrs.bone - 50) / 300) * found + gAtk) * (1 + (m.atkPct ?? 0)) * hurt,
    def: (P * 0.6 * found + gDef) * (1 + (m.defPct ?? 0)) * hurt,
    spd: (100 + lvOf(p.realm, p.stage) + gSpd) * (1 + (m.spdPct ?? 0)) * hurt,
    crit: clamp(CFG.combat.critBase + p.attrs.luck / 2000 + (m.crit ?? 0), 0, 0.8), dodge: clamp(0.04 + (m.dodge ?? 0), 0, 0.6), hit: 0.95 + (m.hit ?? 0),
    critDmg: CFG.combat.critDmg + (m.critDmg ?? 0), res, elemDmg, lawPower: m.lawPower ?? 0, leech: m.leech ?? 0,
  };
  for (const k of ['hp', 'mp', 'sense', 'atk', 'def', 'spd'] as const) s[k] = Math.max(1, safe(Math.round(s[k]), 1));
  return s;
}
/** 综合战力：与同阶战力基数同一量纲（裸装普通修士 ≈ powerAt） */
export function powerOfStats(s: Stats): number { return Math.round((s.atk + s.def / 0.6 + s.hp / 10) / 3 * (1 + s.crit * 0.6 + s.dodge * 0.5 + s.lawPower * 0.02)); }
export const playerPower = (g: GameState) => powerOfStats(calcStats(g));
/** 状态回满/夹取 */
export function clampVitals(g: GameState) { const p = g.player, s = calcStats(g); p.hp = clamp(safe(p.hp, 1), 0, s.hp); p.mp = clamp(safe(p.mp, 0), 0, s.mp); p.injury = clamp(safe(p.injury), 0, 100); p.demon = clamp(safe(p.demon), 0, 100); p.mood = clamp(safe(p.mood, 50), 0, 100); p.toxin = clamp(safe(p.toxin), 0, 100); p.foundation = clamp(safe(p.foundation, 60), 0, 120); p.insight = clamp(safe(p.insight), 0, 100); p.lingshi = Math.max(0, safe(Math.round(p.lingshi))); p.xp = Math.max(0, safe(p.xp)); }

// ───────── 背包 ─────────
export function addItem(g: GameState, id: string, n: number): boolean {
  const p = g.player; if (!ITEM[id] || !Number.isFinite(n)) return false;
  n = Math.round(n); const cur = p.inv[id] ?? 0, next = Math.max(0, cur + n);
  if (next > 0) p.inv[id] = next; else delete p.inv[id];
  if (n > 0 && !p.codex.includes(id)) p.codex.push(id);
  return true;
}
export const countItem = (g: GameState, id: string) => g.player.inv[id] ?? 0;
/** 扣除物品，不足则不扣并返回 false */
export function takeItem(g: GameState, id: string, n: number): boolean { if (n <= 0 || countItem(g, id) < n) return false; addItem(g, id, -n); return true; }
export function addLingshi(g: GameState, n: number) { g.player.lingshi = Math.max(0, Math.round(safe(g.player.lingshi + n))); }
export function spend(g: GameState, n: number): boolean { if (n < 0 || g.player.lingshi < n) return false; g.player.lingshi = Math.round(g.player.lingshi - n); return true; }

// ───────── 装备 ─────────
export function makeEquip(g: GameState, def: string, q = 0, identified = true): Equip | null {
  const d = EQUIP[def]; if (!d) return null;
  const dur = 60 + d.grade * 20;
  return { uid: g.nextUid++, def, q: clamp(q, 0, 4), lv: 0, refine: 0, dur, maxDur: dur, affixes: [], identified, bound: false };
}
export function giveEquip(g: GameState, e: Equip | null): Equip | null { if (!e) return null; g.player.gear.push(e); if (!g.player.codex.includes(e.def)) g.player.codex.push(e.def); return e; }
export function equip(g: GameState, uid: number): string | null {
  const p = g.player, e = p.gear.find(x => x.uid === uid); if (!e) return '没有这件装备';
  const d = EQUIP[e.def]; if (!d) return '未知装备';
  if (!e.identified) return '尚未鉴定';
  if (p.realm < d.reqRealm) return `需要${REALMS[d.reqRealm].name}境界才能驱使`;
  if (e.dur <= 0) return '已损坏，需要修复';
  p.equipped[d.slot] = uid; e.bound = true; clampVitals(g); return null;
}
export function unequip(g: GameState, slot: Slot) { const p = g.player; const e = p.gear.find(x => x.uid === p.equipped[slot]); if (e?.natal) return '本命法宝与神魂相连，无法卸下'; delete p.equipped[slot]; clampVitals(g); return null; }
export const gearOf = (p: Player, slot: Slot) => p.gear.find(e => e.uid === p.equipped[slot]);
export function removeEquip(g: GameState, uid: number) { const p = g.player; for (const s in p.equipped) if (p.equipped[s as Slot] === uid) delete p.equipped[s as Slot]; p.gear = p.gear.filter(e => e.uid !== uid); }

// ───────── 其他 ─────────
export function addBuff(g: GameState, b: Omit<Buff, 'until'> & { days: number }) { const p = g.player; p.buffs = p.buffs.filter(x => x.id !== b.id); p.buffs.push({ id: b.id, name: b.name, mods: b.mods, until: g.day + b.days }); }
export function bump(g: GameState, k: string, n = 1) { g.player.stat[k] = (g.player.stat[k] ?? 0) + n; }
export function addPath(g: GameState, id: PathId, n: number) {
  const p = g.player, before = pathLv(p.paths[id]); p.paths[id] = (p.paths[id] ?? 0) + Math.max(0, n);
  const after = pathLv(p.paths[id]); return after > before ? `${PATH[id].name}之道精进至第 ${after} 重` : null;
}
export function addLaw(g: GameState, id: LawId, n: number) {
  const p = g.player, before = lawLv(p.laws[id]); p.laws[id] = (p.laws[id] ?? 0) + Math.max(0, n * (p.physique === 'lunhui' && id === 'samsara' ? 2 : 1));
  const after = lawLv(p.laws[id]); return after > before ? `${LAW[id].name}领悟至第 ${after} 层` : null;
}
/** 境界是否足以使用某品阶 */
export const canUseGrade = (p: Player, grade: number) => p.realm >= gradeRealm(grade) - 1;
export const modeCfg = (g: GameState) => CFG.mode[g.player.mode];
