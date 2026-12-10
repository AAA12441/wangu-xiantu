// 天命抽取（随机出生）：结果完全由随机算法在动画开始前决定，界面只负责揭晓。
// 概率表在 CFG.fate，内容表在 data/fate.ts。
import type { Attrs, AttrKey, Elem, GameState, Player, FateRecord } from '../core/types';
import { type R, rand, ri, pick, wpick, clamp, hashSeed } from '../core/rng';
import { CFG } from '../data/config';
import { ROOTS, ROOT, PHYSIQUES, PHYSIQUE, TALENTS, TALENT, BACKGROUNDS, BACKGROUND, ATTR_NAMES, rootTitle } from '../data/traits';
import { FATE_SLOTS, FATE_ATTR_SLOTS, SLOT_META, BG_TIER, BG_W, ROOT_TIERS, PHYS_TIER, PHYS_W, TALENT_TIER as TT, CHANCES, ROOT_MAIN, type FateSlot } from '../data/fate';
import { TECH } from '../data/techniques';
import { ITEM } from '../data/items';
import { addItem, makeEquip, giveEquip, calcStats, type Rolled } from './player';

export const TIER_N = 7;
const tt = (id: string) => TT[id] ?? 0;
export const tierName = (t: number) => CFG.fate.tiers[clamp(t, 0, 6)].name;
export const tierColor = (t: number) => CFG.fate.tiers[clamp(t, 0, 6)].color;
export type Tiers = Record<FateSlot, number>;
export interface FateDraw { seed: number; tiers: Tiers; background: string; rolled: Rolled; chance: string }

/** 每个槽位的稀有度概率（已含偏置、已归一，合计 1） */
export function tierProbs(slot: FateSlot, bias = 0): number[] {
  const w = (CFG.fate.weights as Record<FateSlot, readonly number[]>)[slot].map((x, t) => x * Math.pow(1 + bias, t));
  const sum = w.reduce((a, b) => a + b, 0); return w.map(x => x / sum);
}
function pickTier(r: R, slot: FateSlot, bias: number): number { const p = tierProbs(slot, bias); let x = rand(r); for (let t = 0; t < p.length; t++) { x -= p[t]; if (x < 0) return t; } return p.length - 1; }
/** 出身 + 轮回 + 气运 → 某槽位的偏置 */
export function slotBias(slot: FateSlot, bg: string | null, lives: number, luckTier = 0): number {
  let b = Math.min(CFG.fate.rebirth.max, Math.max(0, lives - 1) * CFG.fate.rebirth.perLife);
  if (bg) b += CFG.fate.bgBias[bg]?.[slot] ?? 0;
  if (slot === 'chance') b += luckTier * CFG.fate.luckToChance;
  return b;
}

function rollRoots(r: R, tier: number): Rolled['roots'] {
  const d = ROOT_TIERS[tier], n = wpick(r, d.counts, c => c[1])[0];
  if (!n) return [];
  let topRare = pick(r, d.topRare); if (tier === 4) topRare = rand(r) < 0.6 ? 1 : 0;
  const top = pick(r, ROOTS.filter(o => o.rare === topRare)).id;
  const purity = tier === 4 && topRare === 0 ? ri(r, 90, 98) : ri(r, d.purity[0], d.purity[1]);
  const roots: Rolled['roots'] = [{ elem: top, purity }];
  const others = ROOTS.filter(o => o.rare === (tier === 3 && n === 2 ? 1 : 0) && o.id !== top);
  while (roots.length < n) { const e = pick(r, others).id; if (!roots.some(o => o.elem === e)) roots.push({ elem: e, purity: ri(r, Math.max(15, d.purity[0] - 10), Math.max(16, purity - 1)) }); }
  return roots;
}

/** 抽取一次天命。seed 决定一切；lives 为当前是第几世（转世改善先天） */
export function rollFate(seed: number, lives = 1): FateDraw {
  const r: R = { rng: (seed >>> 0) || 1 }, tiers = {} as Tiers;
  tiers.background = pickTier(r, 'background', slotBias('background', null, lives));
  const bgs = BACKGROUNDS.filter(b => BG_TIER[b.id] === tiers.background), bg = wpick(r, bgs, b => BG_W[b.id] ?? 1).id;
  const B = (s: FateSlot) => slotBias(s, bg, lives);
  tiers.root = pickTier(r, 'root', B('root'));
  const roots = rollRoots(r, tiers.root);
  tiers.physique = pickTier(r, 'physique', B('physique'));
  const physique = wpick(r, PHYSIQUES.filter(p => PHYS_TIER[p.id] === tiers.physique), p => PHYS_W[p.id] ?? 1).id;
  tiers.cult = pickTier(r, 'cult', B('cult'));
  const attrs = {} as Attrs;
  for (const k of FATE_ATTR_SLOTS) { tiers[k] = pickTier(r, k, B(k)); const [lo, hi] = CFG.fate.attrRange[tiers[k]]; attrs[k] = ri(r, lo, hi); }
  tiers.talent = pickTier(r, 'talent', B('talent'));
  const talents = [pick(r, TALENTS.filter(t => TT[t.id] === tiers.talent)).id];
  if (rand(r) < CFG.fate.extraTalent) { const pool = TALENTS.filter(t => (TT[t.id] ?? 9) <= 2 && !talents.includes(t.id)); const t2 = wpick(r, pool, t => [6, 3, 1][TT[t.id]]).id; talents.push(t2); }
  tiers.chance = pickTier(r, 'chance', slotBias('chance', bg, lives, tiers.luck));
  const chance = pick(r, CHANCES.filter(c => c.tier === tiers.chance)).id;
  return { seed, tiers, background: bg, chance, rolled: { attrs, roots, physique, talents, portrait: ri(r, 1, 16), age: ri(r, 14, 18) } };
}
/** 第 k 次抽取的种子（同一局开局的种子 + 次数 → 固定结果，刷新页面不会改变） */
export const drawSeed = (base: number, k: number) => hashSeed(`${base >>> 0}:${k}`) >>> 0 || 1;
/** 重新抽取上限（-1 无限） */
export const rerollLimit = (mode: string) => (CFG.fate.rerolls as Record<string, number>)[mode] ?? 0;

// ───────── 揭晓：每个槽位显示什么 ─────────
export function slotText(d: FateDraw, s: FateSlot): string {
  const x = d.rolled;
  switch (s) {
    case 'background': return BACKGROUND[d.background].name;
    case 'root': return x.roots.length ? rootTitle(x.roots) + (x.roots.length === 2 ? '·' + x.roots.map(o => ROOT[o.elem].name).join('') : '') : '无灵根';
    case 'physique': return PHYSIQUE[x.physique].name;
    case 'cult': return ['迟钝', '寻常', '敏锐', '出众', '超凡', '通玄', '天授'][d.tiers.cult];
    case 'talent': return x.talents.map(t => TALENT[t].name).join('·');
    case 'chance': return CHANCES.find(c => c.id === d.chance)!.name;
    default: return String(x.attrs[s as AttrKey]);
  }
}
/** 滚动时闪过的候选文字 */
export function slotPool(s: FateSlot): string[] {
  switch (s) {
    case 'background': return BACKGROUNDS.map(b => b.name);
    case 'root': return ['五灵根', '四灵根', '三灵根', '双灵根', '单灵根', '天灵根', '雷灵根', '风灵根', '冰灵根', '光灵根', '暗灵根', '空间灵根', '时间灵根', '无灵根'];
    case 'physique': return PHYSIQUES.map(p => p.name);
    case 'cult': return ['迟钝', '寻常', '敏锐', '出众', '超凡', '通玄', '天授'];
    case 'talent': return TALENTS.map(t => t.name);
    case 'chance': return CHANCES.map(c => c.name);
    default: return Array.from({ length: 16 }, (_, i) => String(20 + i * 5));
  }
}

// ───────── 评价 ─────────
const GRADES: [number, string][] = [[0, '凡骨'], [9.5, '中人之资'], [15, '可造之材'], [22, '天资卓绝'], [30, '人中龙凤'], [40, '绝世天骄'], [52, '万古无双']];
export function fateScore(t: Tiers): number {
  const W = CFG.fate.scoreW as Record<FateSlot, number>; let s = 0, m = 0;
  for (const k of FATE_SLOTS) { s += W[k] * t[k]; m += W[k] * 6; }
  return Math.round(s / m * 1000) / 10;
}
export const gradeOf = (score: number) => GRADES.filter(g => score >= g[0]).pop()![1];
export const isUnderdog = (d: FateDraw, score = fateScore(d.tiers)) => score < CFG.fate.underdog.below || !d.rolled.roots.length || d.rolled.physique === 'feiti';

/** 最终资质（基础 + 出身 + 天赋），与 createPlayer 的计算一致 */
export function finalAttrs(d: FateDraw): Attrs {
  const a = { ...d.rolled.attrs }, bg = BACKGROUND[d.background];
  const addA = (m?: Partial<Attrs>) => { if (m) for (const k in m) a[k as AttrKey] = clamp(a[k as AttrKey] + (m[k as AttrKey] ?? 0), 5, 100); };
  addA(bg?.attrs); for (const t of d.rolled.talents) addA(TALENT[t]?.attrs);
  if (isUnderdog(d)) a.luck = clamp(a.luck + CFG.fate.underdog.luck, 5, 100);
  return a;
}

const PATH_ADVICE: Record<string, string> = {
  sword: '剑修', body: '体修', spell: '法修', soul: '魂修', alchemy: '丹修', forge: '器修', demon: '魔修（险）', buddha: '佛修', beast: '御兽师', explore: '游历寻宝',
};
/** 推荐修炼方向（按实际结果打分，取前两名） */
export function advise(d: FateDraw): { id: string; name: string; why: string }[] {
  const x = d.rolled, t = d.tiers, top = x.roots[0]?.elem as Elem | undefined, has = (e: Elem) => x.roots.some(o => o.elem === e);
  const c: [string, number, string][] = [
    ['sword', (top === 'metal' ? 3 : has('metal') ? 1.5 : 0) + (x.physique === 'jianxin' ? 5 : 0) + t.bone * 0.4 + (x.talents.includes('shaqi') ? 1.5 : 0), top === 'metal' ? '金灵根锋锐，最宜御剑' : x.physique === 'jianxin' ? '天生剑心，人剑相通' : '根骨与杀伐之气适合剑道'],
    ['body', t.bone * 1.1 + (x.roots.length ? 0 : 4) + (x.physique === 'bumie' ? 5 : x.physique === 'jianti' ? 1.5 : 0) + (d.background === 'martial' ? 2 : 0) + (x.talents.includes('tianshengshenli') ? 2 : 0), x.roots.length ? '根骨出众，肉身是最可靠的法宝' : '没有灵根，便以肉身证道'],
    ['spell', t.wu * 0.8 + t.soul * 0.5 + (x.roots.length && x.roots.length <= 2 && top !== 'metal' ? 2 : 0) + (x.physique === 'wanfa' ? 5 : 0) + (x.physique === 'taiyin' || x.physique === 'taiyang' ? 2.5 : 0), '悟性与灵根适合驾驭五行术法'],
    ['soul', t.soul * 1.1 + (x.physique === 'jiuyou' ? 2 : 0) + (x.talents.includes('shenhun') ? 2.5 : 0), '神魂强大，可修识海之术'],
    ['alchemy', (has('wood') || has('fire') ? 2 : 0) + (x.physique === 'yaoling' ? 5 : 0) + (x.talents.includes('danxin') ? 3 : 0) + t.wu * 0.4, x.physique === 'yaoling' ? '药灵之体，丹毒不侵' : '木火灵根亲近丹道'],
    ['forge', (has('fire') || has('metal') ? 1.5 : 0) + (x.physique === 'taiyang' ? 2 : 0) + t.wu * 0.3, '火金之性利于炼器'],
    ['demon', (x.physique === 'tunling' ? 5 : x.physique === 'jiuyou' ? 3 : 0) + (has('dark') ? 3 : 0), '魔体天成，速成而险'],
    ['buddha', t.heart * 0.9 + (has('light') ? 3 : 0) + (x.talents.includes('jinghai') ? 2 : 0), '心性澄澈，宜修佛门金身'],
    ['beast', (x.talents.includes('shouyu') ? 4 : 0) + t.luck * 0.2, '兽语天成，可与灵兽并肩'],
    ['explore', t.luck * 0.9 + t.chance * 0.3 + (x.talents.includes('fuyuan') || x.talents.includes('tianming') ? 2 : 0), '气运过人，宜多游历秘境'],
  ];
  return c.sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id, , why]) => ({ id, name: PATH_ADVICE[id], why }));
}
const ATTR_GOOD: Record<string, string> = { wu: '悟性远超常人，参悟功法、推演瓶颈事半功倍', bone: '根骨奇佳，气血雄浑，肉身强横', luck: '气运极盛，奇遇与宝物常伴左右', soul: '神魂凝实，神识远胜同辈', heart: '心性坚毅，心魔难侵', cult: '修炼天赋超凡，吐纳之间进境神速' };
const ATTR_BAD: Record<string, string> = { wu: '悟性迟钝，参悟功法较慢', bone: '根骨孱弱，生命与攻击偏低', luck: '气运平平，奇遇稀少', soul: '神魂薄弱，神识与灵力不足', heart: '心性浮躁，心魔易生', cult: '修炼天赋迟钝，修炼速度 -8%' };
/** 初期优势与劣势 */
export function prosCons(d: FateDraw): { pros: string[]; cons: string[] } {
  const t = d.tiers, x = d.rolled, pros: string[] = [], cons: string[] = [], ph = PHYSIQUE[x.physique];
  if (t.root >= 3) pros.push(`${rootTitle(x.roots)}：修炼速度远胜常人`); else if (!x.roots.length) cons.push('无灵根：入道前只能练武打熬筋骨，需后天机缘（洗灵、造化之物）方能改变'); else if (t.root === 0) cons.push(`${rootTitle(x.roots)}：灵气驳杂，修炼缓慢`);
  if (t.physique >= 2) pros.push(`${ph.name}：${ph.mech}`); if (x.physique === 'feiti') cons.push('绝脉废体：修炼 -40%，但每突破一个大境界都会拓宽经脉，走到金丹便蜕变为逆命之体');
  if (t.physique >= 2 && ph.limit && ph.limit !== '无。') cons.push(`${ph.name}的代价：${ph.limit}`);
  for (const k of ['cult', ...FATE_ATTR_SLOTS] as const) { if (t[k] >= 3) pros.push(ATTR_GOOD[k]); else if (t[k] === 0 && (k === 'cult' || d.rolled.attrs[k as AttrKey] < 32)) cons.push(ATTR_BAD[k]); }
  for (const id of x.talents) if (tt(id) >= 2) pros.push(`天赋「${TALENT[id].name}」：${TALENT[id].desc}`);
  if (t.chance >= 2) pros.push(`机缘「${CHANCES.find(c => c.id === d.chance)!.name}」：开局即有功法、法宝或灵丹`);
  const bg = BACKGROUND[d.background]; if (bg.lingshi >= 100) pros.push(`家底殷实：灵石 ${bg.lingshi}`); else if (bg.lingshi <= 5) cons.push('身无分文，前期资源匮乏');
  if (isUnderdog(d)) pros.push(`逆命之路：每突破一个大境界，修炼 +${CFG.fate.underdog.cultPerRealm * 100}%（至多 +${CFG.fate.underdog.cultMax * 100}%），突破 +${CFG.fate.underdog.breakPerRealm * 100}%；瓶颈感悟 +${CFG.fate.underdog.insightPct * 100}%，气运 +${CFG.fate.underdog.luck}`);
  return { pros: pros.slice(0, 6), cons: cons.slice(0, 5) };
}

const BG_LINE: Record<string, string> = {
  farmer: '你出生于偏远山村的普通农家', orphan: '你自幼无父无母，吃百家饭长大', refugee: '你生于战乱流离之中，襁褓里便见惯了生死', merchant: '你生在富庶的商贾之家',
  scholar: '你出身书香门第，自幼与经史为伴', martial: '你生于武道世家，三岁站桩五岁练拳', sect: '你是宗门弟子之后，在山门脚下长大', xiuxian: '你是没落修仙家族的子弟',
  hidden: '你是隐世修仙世家的嫡系血脉', xianmen: '你是覆灭仙门最后的遗孤', zhexian: '你本是天上谪仙，历劫下凡',
};
const ROOT_LINE = ['修炼资质平庸', '资质中平', '资质尚佳', '是不可多得的修仙苗子', '是千年难遇的修仙奇才', '天地灵气见你都要俯首', '万古未见的至尊灵根在你身上苏醒'];
/** 修仙小说风格的出生评价（完全由抽取结果拼成） */
export function fateText(d: FateDraw): string {
  const t = d.tiers, x = d.rolled, ph = PHYSIQUE[x.physique], max = Math.max(...FATE_SLOTS.map(k => t[k])), score = fateScore(t), out: string[] = [];
  if (max >= 5) {
    const top = FATE_SLOTS.filter(k => t[k] === max).map(k => `${SLOT_META[k].name}「${slotText(d, k)}」`).join('与');
    out.push(max >= 6 ? `你降生那一刻，万里晴空骤起雷鸣，七彩霞光笼罩方圆百里，连远方闭关的老祖都被惊醒——异象皆应在你的${top}之上。` : `你出生之日，天地异象骤现，紫气东来三千里，应的是你的${top}。`);
  }
  let s = BG_LINE[d.background] ?? '你降生于凡尘';
  if (!x.roots.length) s += '，天生没有灵根，与仙途本无缘分';
  else s += `，身具${rootTitle(x.roots)}，${ROOT_LINE[t.root]}`;
  if (x.physique === 'feiti') s += '，偏偏又是经脉闭塞的绝脉废体';
  else if (t.physique >= 5) s += `。你身负罕见的${ph.name}，注定将在这一世掀起惊涛骇浪`;
  else if (t.physique >= 2) s += `，更兼${ph.name}在身`;
  out.push(s + '。');
  const keys = ['cult', ...FATE_ATTR_SLOTS] as const;
  const best = keys.slice().sort((a, b) => t[b] - t[a])[0], worst = keys.slice().sort((a, b) => t[a] - t[b])[0];
  const weakStart = t.root <= 1 || x.physique === 'feiti';
  if (t[best] >= 3) out.push(weakStart ? `然而，你${ATTR_GOOD[best]}，或许能够凭借自身努力，走出一条与众不同的修仙道路。` : `你${ATTR_GOOD[best]}，前路一片坦途。`);
  if (t[worst] === 0 && (worst === 'cult' || x.attrs[worst as AttrKey] < 32) && t[best] >= 2) out.push(`只是${ATTR_BAD[worst].split('，')[0]}，日后需多加弥补。`);
  const bestTalent = x.talents.slice().sort((a, b) => tt(b) - tt(a))[0];
  if (tt(bestTalent) >= 3) out.push(`更难得的是，你天生「${TALENT[bestTalent].name}」。`);
  if (t.chance >= 1) { const c = CHANCES.find(o => o.id === d.chance)!; out.push(`机缘亦随你而来：${c.desc}`); }
  if (isUnderdog(d, score)) out.push('世人皆言你此生与大道无缘——可逆天改命，从来只属于不认命的人。');
  else if (score >= 40) out.push('天命所钟，万众瞩目；只是树大招风，前路的劫数也会比旁人更重。');
  else if (score >= 22) out.push('仙途已在脚下，能走多远，看你自己。');
  else out.push('出身由天定，命运由己争。');
  return out.join('');
}
export function evaluate(d: FateDraw) { const score = fateScore(d.tiers); return { score, grade: gradeOf(score), text: fateText(d), advice: advise(d), ...prosCons(d), underdog: isUnderdog(d, score), attrs: finalAttrs(d) }; }

// ───────── 写入角色 ─────────
export function fateRecord(d: FateDraw, draws: number): FateRecord { const e = evaluate(d); return { tiers: { ...d.tiers }, chance: d.chance, score: e.score, grade: e.grade, text: e.text, underdog: e.underdog || undefined, draws }; }
/** 降生后：发放初始机缘、逆命气运。只在创建角色时调用一次 */
export function applyFate(g: GameState, d: FateDraw, draws: number): string[] {
  const p = g.player, got: string[] = [], c = CHANCES.find(o => o.id === d.chance);
  if (p.fate) return got; // 防止重复发放
  p.fate = fateRecord(d, draws);
  if (p.fate.underdog) p.attrs.luck = clamp(p.attrs.luck + CFG.fate.underdog.luck, 5, 100);
  if (!c) return got;
  if (c.lingshi) { p.lingshi += c.lingshi; got.push(`灵石 ${c.lingshi}`); }
  for (const id in c.items ?? {}) if (ITEM[id] && addItem(g, id, c.items![id])) got.push(`${ITEM[id].name}×${c.items![id]}`);
  for (const def of c.equips ?? []) { const e = giveEquip(g, makeEquip(g, def, 1)); if (e) got.push(e.def); }
  for (let id of c.techs ?? []) {
    if (id === '@root') id = (p.roots[0] && ROOT_MAIN[p.roots[0].elem]) || 'zaqi_guiyuan';
    const T = TECH[id]; if (!T || p.techs[id]) continue;
    p.techs[id] = { lv: 0, exp: 0 }; got.push(`《${T.name}》`);
    if (T.kind === 'main') { if (!p.mainTech || (TECH[p.mainTech]?.grade ?? 0) < T.grade) p.mainTech = id; }
    else if (T.skill && !p.skillBar.includes(id) && p.skillBar.length < 4) p.skillBar.push(id);
  }
  const s = calcStats(g); p.hp = s.hp; p.mp = s.mp;
  return got;
}
/** 天命对数值的持续影响（由 collectMods 调用） */
export function fateMods(p: Player): { cultPct: number; breakPct: number; insightPct: number } {
  const f = p.fate; if (!f) return { cultPct: 0, breakPct: 0, insightPct: 0 };
  const U = CFG.fate.underdog, ct = clamp(f.tiers.cult ?? 1, 0, 6);
  let cultPct = CFG.fate.cultPct[ct], breakPct = CFG.fate.breakPct[ct], insightPct = 0;
  if (f.underdog) { cultPct += Math.min(U.cultMax, U.cultPerRealm * p.realm); breakPct += Math.min(U.breakMax, U.breakPerRealm * p.realm); insightPct += U.insightPct; }
  return { cultPct, breakPct, insightPct };
}
export { SLOT_META, FATE_SLOTS, ATTR_NAMES };
