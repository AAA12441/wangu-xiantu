// 炼丹、炼器、制符、刻阵，以及装备的强化、修复、鉴定、祭炼、本命认主与器灵培养。
import type { GameState, RecipeDef, Equip, PathId } from '../core/types';
import { chance, clamp, ri, wpick, pick } from '../core/rng';
import { RECIPES, RECIPE, ITEM, EQUIP, equipPrice } from '../data/items';
import { pathLv } from '../data/traits';
import { QUALITY_NAMES, wealthAt, gradeRealm } from '../data/realms';
import { fmt } from '../core/fmt';
import { addItem, takeItem, countItem, spend, collectMods, addPath, hasPerk, hasLawPerk, makeEquip, giveEquip, bump } from './player';
import { caveHere } from './cave';
import { spendDays } from './time';
import { log } from './state';
import { genTreasureName } from '../data/names';
import type { Res } from './actions';
const OK = (msg: string): Res => ({ ok: true, msg }), NO = (msg: string): Res => ({ ok: false, msg });

export const KIND_PATH: Record<RecipeDef['kind'], PathId> = { pill: 'alchemy', forge: 'forge', array: 'formation', talisman: 'talisman' };
export const KIND_NAMES: Record<RecipeDef['kind'], string> = { pill: '炼丹', forge: '炼器', array: '刻阵', talisman: '制符' };
export const craftLv = (g: GameState, kind: RecipeDef['kind']) => pathLv(g.player.paths[KIND_PATH[kind]]);
/** 已掌握的配方：基础方 + 技艺等级达到要求自行领悟 + 额外习得 */
export function knownRecipes(g: GameState, kind: RecipeDef['kind']): RecipeDef[] { const lv = craftLv(g, kind); return RECIPES.filter(r => r.kind === kind && (r.basic || r.lv <= lv || g.player.recipes.includes(r.id))).sort((a, b) => a.grade - b.grade || a.lv - b.lv); }
export function craftChance(g: GameState, r: RecipeDef): number {
  const p = g.player, lv = craftLv(g, r.kind), m = collectMods(g), c = caveHere(g);
  let v = 0.62 + (lv - r.lv) * 0.12 + (m.craftPct ?? 0) + (p.attrs.wu - 50) * 0.003;
  if (c) v += 0.04 * ((r.kind === 'pill' ? c.b.alchemy : c.b.forge) ?? 0);
  if (hasLawPerk(p, 'five', 3)) v += 0.15;
  if (r.lv > lv + 1) v -= 0.25;
  return clamp(v, 0.05, 0.98);
}
export const hasMats = (g: GameState, r: RecipeDef, times = 1) => Object.entries(r.mats).every(([id, n]) => countItem(g, id) >= n * times);
export function craft(g: GameState, id: string, times = 1): Res {
  const p = g.player, r = RECIPE[id]; if (!r) return NO('未知配方'); if (!knownRecipes(g, r.kind).includes(r)) return NO('尚未掌握此方'); if (p.activity.kind === 'travel') return NO('赶路途中无法开炉');
  if (p.realm < 4 && r.grade > 1) return NO('未入炼气，无法操控灵火'); times = clamp(times, 1, 20); if (!hasMats(g, r, times)) return NO('材料不足');
  const c = caveHere(g), ch = craftChance(g, r); let ok = 0, fail = 0, best = 0, n = 0; const lines: string[] = [];
  const days = Math.max(1, Math.round(r.days * times * (c ? 1 - 0.08 * ((r.kind === 'pill' ? c.b.alchemy : c.b.forge) ?? 0) : 1.1)));
  for (let i = 0; i < times; i++) {
    const free = hasLawPerk(p, 'creation', 0) && chance(g, 0.15); if (!free) for (const m in r.mats) takeItem(g, m, r.mats[m]);
    if (!chance(g, ch)) { fail++; addPath(g, KIND_PATH[r.kind], 3 * r.grade); continue; }
    ok++; const msg = addPath(g, KIND_PATH[r.kind], 10 * r.grade * (1 + r.lv * 0.3)); if (msg) lines.push(msg);
    if (r.isEquip) { const q = wpick(g, [0, 1, 2, 3, 4], k => [45, 30, 16, 7, 2][k] * (k >= 2 ? 1 + (craftLv(g, r.kind) - r.lv) * 0.5 + p.attrs.luck / 100 : 1)); const e = giveEquip(g, makeEquip(g, r.out, q)); if (e) { best = Math.max(best, q); lines.push(`${QUALITY_NAMES[q]}【${EQUIP[r.out].name}】`); } }
    else { let cnt = r.n + (r.kind === 'pill' && hasPerk(p, 'alchemy', 2) ? 1 : 0) + (p.talents.includes('danxin') && chance(g, 0.3) ? 1 : 0); if (hasPerk(p, 'alchemy', 3) && chance(g, 0.12)) { cnt *= 2; lines.push('丹成极品，药力倍增！'); } addItem(g, r.out, cnt); n += cnt; }
  }
  spendDays(g, days); bump(g, 'crafts', ok); if (r.kind === 'pill') bump(g, 'pills', n);
  if (!r.isEquip && n) lines.unshift(`${ITEM[r.out].name} ×${n}`);
  const head = `${KIND_NAMES[r.kind]}${times} 次：成 ${ok}，败 ${fail}（耗时 ${days} 天）`; log(g, head + (lines.length ? '；' + lines.join('，') : ''), ok ? 'good' : 'bad');
  return { ok: ok > 0, msg: head + (lines.length ? '\n' + lines.join('\n') : fail ? '\n炉中只剩一团焦黑的残渣。' : '') };
}
// ───────── 装备养成 ─────────
const find = (g: GameState, uid: number) => g.player.gear.find(e => e.uid === uid);
export const enhanceCost = (e: Equip) => Math.round(equipPrice(EQUIP[e.def], e.q) * 0.12 * (1 + e.lv * 0.5));
export const enhanceChance = (g: GameState, e: Equip) => clamp(0.95 - e.lv * 0.07 + (hasPerk(g.player, 'forge', 1) ? 0.15 : 0), 0.1, 1);
export function enhance(g: GameState, uid: number): Res {
  const e = find(g, uid); if (!e) return NO('没有这件装备'); if (e.lv >= 15) return NO('已强化至极限'); const cost = enhanceCost(e); if (!spend(g, cost)) return NO(`需 ${fmt(cost)} 灵石`);
  if (chance(g, enhanceChance(g, e))) { e.lv++; addPath(g, 'forge', 2 * EQUIP[e.def].grade); return OK(`强化成功：+${e.lv}`); }
  if (e.lv >= 6 && chance(g, 0.4)) { e.lv--; return { ok: false, msg: `强化失败，灵纹崩散，退回 +${e.lv}` }; } e.dur = Math.max(1, e.dur - 5); return { ok: false, msg: '强化失败，损耗了一些耐久' };
}
export const repairCost = (g: GameState, e: Equip) => Math.round(equipPrice(EQUIP[e.def], e.q) * 0.2 * (1 - e.dur / e.maxDur) * (hasPerk(g.player, 'forge', 2) ? 0.5 : 1));
export function repair(g: GameState, uid: number): Res { const e = find(g, uid); if (!e) return NO('没有这件装备'); if (e.dur >= e.maxDur) return NO('完好无损'); const c = repairCost(g, e); if (!spend(g, c)) return NO(`需 ${fmt(c)} 灵石`); e.dur = e.maxDur; return OK('修复如新'); }
export const identifyCost = (e: Equip) => Math.round(equipPrice(EQUIP[e.def], 0) * 0.05) + 5;
export function identify(g: GameState, uid: number): Res { const e = find(g, uid); if (!e || e.identified) return NO('无需鉴定'); const self = g.player.attrs.soul >= 40 + EQUIP[e.def].grade * 6 || hasPerk(g.player, 'forge', 0); if (!self && !spend(g, identifyCost(e))) return NO(`神识不足以看透此物，请人鉴定需 ${fmt(identifyCost(e))} 灵石`); e.identified = true; return OK(`鉴定结果：${QUALITY_NAMES[e.q]}【${EQUIP[e.def].name}】${e.affixes.length ? '，带有 ' + e.affixes.length + ' 条词缀' : ''}`); }
/** 祭炼：以妖丹温养，提升法宝威能 */
export function refineEquip(g: GameState, uid: number): Res { const e = find(g, uid); if (!e) return NO('没有这件装备'); if (e.refine >= 9) return NO('祭炼已至九重'); const d = EQUIP[e.def], core = 'core' + clamp(d.grade - 1 + Math.floor(e.refine / 3), 1, 9), n = 2 + e.refine; if (!takeItem(g, core, n)) return NO(`需 ${ITEM[core]?.name ?? core} ×${n}`); spendDays(g, 3 + e.refine * 2); e.refine++; e.bound = true; return OK(`祭炼至第 ${e.refine} 重`); }
/** 认主为本命法宝：与神魂相连，随主人境界成长，并孕育器灵 */
export function bindNatal(g: GameState, uid: number): Res {
  const p = g.player, e = find(g, uid); if (!e) return NO('没有这件装备'); const d = EQUIP[e.def]; if (p.realm < 5) return NO('筑基之后方能祭炼本命法宝'); if (!d.natal) return NO('此物灵性不足，无法作为本命法宝'); if (p.gear.some(x => x.natal)) return NO('本命法宝只能有一件'); if (e.refine < 3) return NO('需先祭炼至三重');
  e.natal = true; e.bound = true; p.equipped[d.slot] = e.uid; p.lifeBonus -= 1; log(g, `以精血祭炼【${d.name}】为本命法宝。`, 'good'); return OK(`【${d.name}】与你神魂相连。从此器在人在。`);
}
const SPIRIT_TRAITS = ['嗜战', '护主', '贪睡', '好奇', '桀骜', '沉静'];
/** 器灵培养：本命法宝以灵石与法则碎片喂养，器灵成长带来额外加成 */
export function feedSpirit(g: GameState, uid: number): Res {
  const p = g.player, e = find(g, uid); if (!e?.natal) return NO('只有本命法宝能孕育器灵'); const d = EQUIP[e.def];
  if (!e.spirit) { if (d.grade < 4 && !hasPerk(p, 'forge', 3)) return NO('法宝品阶太低，难以诞生器灵（四阶以上，或器修七重可强行注灵）'); const c = Math.round(wealthAt(gradeRealm(d.grade)) * 2); if (!spend(g, c)) return NO(`唤醒器灵需 ${fmt(c)} 灵石`); e.spirit = { name: genTreasureName(g, d.grade).slice(0, 2) + '灵', lv: 1, exp: 0, trait: pick(g, SPIRIT_TRAITS) }; return OK(`器灵「${e.spirit.name}」苏醒了，性情${e.spirit.trait}。`); }
  if (e.spirit.lv >= 9) return NO('器灵已成长至圆满'); const c = Math.round(wealthAt(gradeRealm(d.grade)) * 0.5 * e.spirit.lv); if (!spend(g, c)) return NO(`需 ${fmt(c)} 灵石`);
  e.spirit.exp += ri(g, 30, 60) * (hasLawPerk(p, 'creation', 2) ? 1.5 : 1); const need = 100 * e.spirit.lv; if (e.spirit.exp >= need) { e.spirit.exp -= need; e.spirit.lv++; e.maxDur += 20; e.dur = e.maxDur; const k = (['atkPct', 'defPct', 'hpPct', 'crit'] as const)[e.spirit.lv % 4]; const a = e.affixes.find(x => x.k === k); if (a) a.v += k === 'crit' ? 0.01 : 0.03; else e.affixes.push({ k, v: k === 'crit' ? 0.01 : 0.03 }); return OK(`器灵「${e.spirit.name}」成长至 ${e.spirit.lv} 级，法宝威能提升。`); }
  return OK(`器灵「${e.spirit.name}」满足地吸收了灵力。`);
}
/** 功法推演：消耗感悟与时间，提升一门功法的熟练度；创造法则三层可融合两门功法的被动 */
export function deduceTech(g: GameState, tech: string): Res { const p = g.player, t = p.techs[tech]; if (!t) return NO('尚未学会'); if (p.realm < 6) return NO('金丹之后神识方可支撑推演'); if (t.lv >= 4) return NO('已臻化境'); if (p.insight < 20) return NO('需要 20% 瓶颈感悟作为推演之资'); p.insight -= 20; const c = caveHere(g); if (!hasPerk(p, 'time', 4)) spendDays(g, 60); t.exp += 200 * (1 + (c?.b.study ?? 0) * 0.3) * (1 + (p.attrs.wu - 50) / 60); return OK('一番推演，你对这门功法的理解更深了。'); }
