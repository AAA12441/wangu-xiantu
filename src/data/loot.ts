// 掉落表。rollLoot 按总等级换算出品阶，再按表掷出材料 / 丹药 / 灵石 / 装备。
// 约定：
//   品阶 g = realmGrade(fromLv(lv).realm)；材料品阶 60% 取 g、约 30% 取 g−1、约 6–14% 取 g+1（气运越高越容易）。
//   灵石 = wealthAt(realm) × 表系数 × [0.6, 1.4]。
//   气运 luck 0–100，50 为中性：稀有项概率 ×(1 + 0.3×(luck−50)/50)，装备品质权重向高品质小幅倾斜。
//   功法不是物品：`manual` 表只给附带的悟道丹与少量灵石，功法本身由引擎用 { t: 'tech' } 发放。
import { chance, rand, ri, wpick, type R } from '../core/rng';
import { EQUIPS, ITEM, ITEMS } from './items';
import { fromLv, realmGrade, wealthAt } from './realms';

export interface Loot { items: Record<string, number>; lingshi: number; equips: { def: string; q: number }[] }
export interface LootTableInfo { id: string; name: string; desc: string }
/** 掉落表说明（百科用） */
export const LOOT_TABLES: LootTableInfo[] = [
  { id: 'herb', name: '灵草', desc: '2–4 份同阶灵草，偶得灵种。' },
  { id: 'ore', name: '灵矿', desc: '2–4 份同阶灵矿，常伴灵石原矿（仙界以上为仙晶原矿）。' },
  { id: 'core', name: '妖丹', desc: '1–2 枚同阶妖丹。' },
  { id: 'pill', name: '丹药', desc: '1–3 种同阶常用丹药（修炼 / 疗伤 / 回灵），偶有增益丹与功能丹。' },
  { id: 'treasure', name: '天材地宝', desc: '必得一份珍材：品阶相符的天材地宝，或高一阶的灵草 / 妖丹，并附少量灵石。' },
  { id: 'manual', name: '功法', desc: '功法由奇遇直接传授；随功法附带悟道丹与少量灵石。' },
  { id: 'equip', name: '装备', desc: '必得一件同阶装备，品质多为凡品、良品。' },
  { id: 'rare', name: '稀有', desc: '法则碎片、突破丹、天材地宝与高品质装备的混合，数量少而精。' },
  { id: 'legacy', name: '传承', desc: '前辈遗泽：大量灵石、良品以上装备、丹药、阵盘，大概率有天材地宝。' },
  { id: 'beast', name: '妖兽', desc: '妖丹为主，偶有灵草 / 灵矿，极小概率掉落妖兽蛋。不掉灵石。' },
  { id: 'human', name: '修士', desc: '灵石、丹药、符箓，小概率掉落其随身装备。' },
  { id: 'boss', name: '首领', desc: '多枚妖丹（可能高一阶）、灵石、大概率装备，偶有突破丹与天材地宝。' },
  { id: 'chest', name: '宝箱', desc: '灵石、丹药、符箓与材料，小概率装备、阵盘或藏宝图残片。' },
];
const KNOWN = new Set(LOOT_TABLES.map(t => t.id));

const clampG = (g: number, max: number) => Math.max(1, Math.min(max, g));
const TREASURES = ITEMS.filter(i => i.cat === 'treasure');
const EGGS = ITEMS.filter(i => i.cat === 'egg');
const TALIS = ITEMS.filter(i => i.cat === 'talisman');
const ARRAYS = ITEMS.filter(i => i.cat === 'array');
const BUFFS = ['pill_atk', 'pill_def', 'pill_spd', 'pill_cult1', 'pill_cult2', 'pill_detox', 'pill_injury', 'pill_heart'];
/** 品阶 → 疗伤 / 回灵丹编号（1–6） */
const tierOf = (g: number) => (g <= 4 ? g : g <= 7 ? 5 : 6);

export function rollLoot(r: R, table: string, lv: number, luck: number): Loot {
  const out: Loot = { items: {}, lingshi: 0, equips: [] };
  const level = Number.isFinite(lv) ? lv : 0;
  const { realm } = fromLv(level);
  const g = realmGrade(realm);
  const lf = Math.max(-1, Math.min(1, ((Number.isFinite(luck) ? luck : 50) - 50) / 50));
  const p = (x: number) => Math.max(0, Math.min(0.95, x * (1 + 0.3 * lf)));
  const give = (id: string, n = 1) => { if (ITEM[id] && n >= 1) out.items[id] = (out.items[id] ?? 0) + Math.floor(n); };
  const money = (k: number) => { out.lingshi += Math.max(1, Math.round(wealthAt(realm) * k * (0.6 + 0.8 * rand(r)))); };
  /** 材料品阶：多为同阶，少量低一阶，气运好时高一阶 */
  const matG = (max: number) => { const x = rand(r), up = 0.1 * (1 + 0.4 * lf); return clampG(x < up ? g + 1 : x < up + 0.3 ? g - 1 : g, max); };
  const herb = (n = 1) => give(`herb${matG(9)}`, n);
  const ore = (n = 1) => give(`ore${matG(8)}`, n);
  const core = (n = 1, bonus = 0) => give(`core${clampG(matG(9) + bonus, 9)}`, n);
  const pill = () => {
    const x = rand(r);
    if (x < 0.4) give(`pill_qi${clampG(g, 9)}`, ri(r, 1, 2));
    else if (x < 0.65) give(`pill_heal${tierOf(g)}`, ri(r, 1, 3));
    else if (x < 0.85) give(`pill_mp${tierOf(g)}`, ri(r, 1, 3));
    else { const c = BUFFS.filter(id => ITEM[id].grade <= g + 1); give(c.length ? c[Math.floor(rand(r) * c.length)] : 'pill_heal1'); }
  };
  const talisman = (n = 1) => { const c = TALIS.filter(t => t.grade <= g + 1 && t.grade >= g - 2); const t = c.length ? wpick(r, c, i => 1 + i.grade) : TALIS[0]; give(t.id, n); };
  const arrayDisc = () => { const c = ARRAYS.filter(t => t.grade <= g + 1 && t.grade >= g - 2); if (c.length) give(c[Math.floor(rand(r) * c.length)].id); else money(0.05); };
  /** 天材地宝：品阶不超过 g+1；没有合适的则退化为高一阶材料 */
  const treasure = () => {
    const c = TREASURES.filter(t => t.grade <= g + 1 && t.grade >= g - 3);
    if (c.length) give(wpick(r, c, t => 1 / (1 + Math.abs(t.grade - g))).id);
    else if (chance(r, 0.5)) give(`herb${clampG(g + 1, 9)}`, 2); else give(`core${clampG(g + 1, 9)}`, 1);
  };
  const breakPill = () => { const n = realm + 1; if (ITEM[`pill_break${n}`]) give(`pill_break${n}`); else pill(); };
  const highMat = () => { if (g >= 9) give('chaos', ri(r, 1, 2)); else if (g >= 5) give('shard', ri(r, 1, 2)); };
  /** 装备：tags 为允许的来源标签，qBonus 提高品质 */
  const equip = (tags: string[], qBonus = 0, minQ = 0) => {
    const eg = clampG(rand(r) < p(0.08) ? g + 1 : rand(r) < 0.35 ? g - 1 : g, 10);
    let c = EQUIPS.filter(e => e.grade === eg && e.src.some(s => tags.includes(s)));
    if (!c.length) c = EQUIPS.filter(e => e.grade === eg);
    if (!c.length) c = EQUIPS.filter(e => Math.abs(e.grade - eg) <= 1);
    const def = c[Math.floor(rand(r) * c.length)];
    const w = [55, 28, 12, 4, 1].map((x, q) => x * Math.max(0.2, 1 + (0.35 * lf + qBonus) * (q - 1)));
    const q = wpick(r, [0, 1, 2, 3, 4], i => w[i]);
    out.equips.push({ def: def.id, q: Math.max(minQ, q) });
  };

  switch (KNOWN.has(table) ? table : 'chest') {
    case 'herb':
      for (let i = ri(r, 2, 4); i > 0; i--) herb();
      if (g <= 6 && chance(r, p(0.15))) give(`seed${clampG(g, 6)}`, 1);
      break;
    case 'ore':
      for (let i = ri(r, 2, 4); i > 0; i--) ore();
      if (chance(r, 0.4)) give(g >= 8 ? 'xianjing_ore' : 'lingshi_ore', g >= 8 ? 1 : ri(r, 1, 2 + g));
      break;
    case 'core':
      core(ri(r, 1, 2));
      break;
    case 'pill':
      for (let i = ri(r, 1, 3); i > 0; i--) pill();
      if (chance(r, p(0.06))) breakPill();
      break;
    case 'treasure':
      treasure(); money(0.05);
      break;
    case 'manual':
      money(0.05);
      if (g >= 3 && chance(r, p(0.35))) give('pill_insight');
      break;
    case 'equip':
      equip(['drop', 'shop']);
      break;
    case 'rare':
      if (chance(r, p(0.35))) treasure();
      if (chance(r, p(0.3))) breakPill();
      if (chance(r, p(0.25))) equip(['drop', 'secret', 'auction'], 0.4);
      if (chance(r, 0.5)) highMat();
      if (!Object.keys(out.items).length && !out.equips.length) { herb(2); core(1, 1); }
      money(0.1);
      break;
    case 'legacy':
      money(1);
      equip(['secret', 'drop', 'boss'], 0.6, 1);
      if (chance(r, p(0.6))) treasure();
      if (chance(r, p(0.35))) equip(['secret', 'boss'], 0.6, 1);
      for (let i = ri(r, 2, 3); i > 0; i--) pill();
      if (chance(r, p(0.5))) breakPill();
      if (chance(r, 0.4)) arrayDisc();
      highMat();
      break;
    case 'beast':
      if (chance(r, 0.75)) core(1);
      if (chance(r, 0.25)) herb(ri(r, 1, 2));
      if (chance(r, 0.12)) ore(1);
      if (chance(r, p(0.015))) { const c = EGGS.filter(e => e.grade <= g + 1); if (c.length) give(c[Math.floor(rand(r) * c.length)].id); }
      if (!Object.keys(out.items).length) herb(1);
      break;
    case 'human':
      money(0.12);
      if (chance(r, 0.6)) pill();
      if (g >= 2 && chance(r, 0.4)) talisman(ri(r, 1, 2));
      if (chance(r, p(0.12))) equip(['drop', 'shop']);
      break;
    case 'boss':
      core(ri(r, 2, 3), chance(r, p(0.3)) ? 1 : 0);
      money(0.3);
      if (chance(r, p(0.45))) equip(['boss', 'drop'], 0.4);
      if (chance(r, p(0.2))) breakPill();
      if (chance(r, p(0.12))) treasure();
      if (chance(r, 0.35)) highMat();
      if (g >= 8 && realm >= 17 && chance(r, p(0.05))) give('token_shenyu');
      break;
    default: // chest
      money(0.25);
      for (let i = ri(r, 1, 2); i > 0; i--) pill();
      if (chance(r, 0.5)) (chance(r, 0.5) ? herb : ore)(ri(r, 1, 3));
      if (g >= 2 && chance(r, 0.35)) talisman(ri(r, 1, 3));
      if (chance(r, p(0.25))) equip(['drop', 'secret']);
      if (g >= 2 && chance(r, p(0.1))) arrayDisc();
      if (chance(r, p(0.08))) give('map_fragment');
      break;
  }
  return out;
}
