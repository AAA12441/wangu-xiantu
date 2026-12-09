// 物品 / 装备 / 配方 / 妖兽数据库。
//
// ── 经济约定（所有价格由公式推出，改一处即可整体调整） ──
//   价值锚点   gradeValue(g) = wealthAt(gradeRealm(g))（g=1 取 64，即后天境身家）
//              即「该品阶对应境界修士的典型身家」。相邻品阶约 ×3.2～×10（仙阶→帝阶跨六个大境界，约 ×1000）。
//   物品价格   price = nice(gradeValue(grade) × PRICE_FRAC[族])，nice() 保留两位有效数字、最低 1。
//   突破丹     price = nice(wealthAt(要进入的境界 − 1) × 0.4)，品阶 = realmGrade(该境界 − 1)。
//   装备价格   equipPrice(def, q) = nice(gradeValue(grade) × EQUIP_SLOT_FRAC[slot] × QUALITY_PRICE[q])。
//   配方成本   材料总价恒低于产物总价（tests/items.test.ts 有断言），炼制有利可图。
//
// ── 装备数值约定（引擎照此实现） ──
//   EquipDef.atk/def/hp/spd 是「同阶战力基数」的比例：
//     最终属性 = round(比例 × powerAt(gradeRealm(grade), 0) × (1 + 0.12×品质) × (1 + 0.06×强化等级) × (1 + 0.04×祭炼层数))
//   EquipDef.mods 中的百分比加成只随品质与祭炼小幅放大：mods × (1 + 0.05×品质 + 0.02×祭炼层数)，强化不影响 mods。
//   见 equipStats()。
//
// ── 使用效果约定 ──
//   UseEffect 的 detox / injury / demon：n 为「消除量」（正数 = 减少丹毒 / 伤势 / 心魔）。
//   insight 的单位与 RealmDef.insightReq 相同。
//   符箓的 battle.power 以攻击倍率书写；引擎可改用 powerAt(gradeRealm(grade)) 作为基数，使低阶符在高境界自然贬值。
//   回灵丹的 battle 仅用于标记「战斗可用」与特效，实际回复量取 use.pct。
//   妖兽蛋 / 升仙令 / 神域令 / 藏宝图 / 饲灵丸没有 UseEffect，由引擎按物品 id 处理（desc 中写明用途）。
import type { BeastDef, DmgElem, EquipDef, ItemCat, ItemDef, Mods, RecipeDef, SkillDef, Slot, StatusId } from '../core/types';
import { rand, type R } from '../core/rng';
import { fromLv, gradeRealm, powerAt, realmGrade, wealthAt } from './realms';

// ───────────────────────── 价格曲线 ─────────────────────────
/** 品阶价值锚点（灵石）：该品阶对应境界的典型身家 */
export const gradeValue = (grade: number): number => {
  const g = Math.max(1, Math.min(10, Math.round(grade)));
  return g === 1 ? 64 : wealthAt(gradeRealm(g));
};
/** 保留两位有效数字的整数价格，最低 1 */
export function nice(x: number): number {
  if (!(x > 1)) return 1;
  const k = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1));
  return Math.round(x / k) * k;
}
/** 各族物品价格占价值锚点的比例 */
export const PRICE_FRAC = {
  herb: 0.02, ore: 0.025, core: 0.05, seed: 0.03,
  qi: 0.08, heal: 0.04, mp: 0.04, buff: 0.1, util: 0.15, life: 1, attr: 1.5,
  tali: 0.05, array: 0.5, egg: 1.2, treasure: 3,
} as const;
const pf = (grade: number, frac: number) => nice(gradeValue(grade) * frac);

// ───────────────────────── 物品 ─────────────────────────
const items: ItemDef[] = [];
const add = (id: string, name: string, cat: ItemCat, grade: number, price: number, desc: string, from: string, extra: Partial<ItemDef> = {}) => {
  items.push({ id, name, cat, grade, price, desc, icon: 'it_' + id, from, ...extra });
};
const sk = (kind: SkillDef['kind'], elem: DmgElem, power: number, fx: string, target: SkillDef['target'], extra: Partial<SkillDef> = {}): SkillDef => (
  { power, mp: 0, cd: 0, target, kind, elem, fx, ...extra }
);
const st = (id: StatusId, chance: number, turns: number, power?: number) => ({ status: power == null ? { id, chance, turns } : { id, chance, turns, power } });

// 灵草：炼丹主材，可在洞府灵田种植（见灵种）
const HERBS: [string, string][] = [
  ['凝露草', '叶尖常凝晨露的寻常药草，凡俗医馆也认得。'],
  ['赤阳花', '向阳而开的赤色小花，蕴一丝火属灵气。'],
  ['紫纹参', '根须带紫纹的灵参，三十年方成形。'],
  ['玄冰莲', '生于寒潭的冰莲，触之彻骨。'],
  ['星辉芝', '夜里吞吐星辉的灵芝，孢子如萤火。'],
  ['龙血藤', '传说沾染过龙血的古藤，断口流赤浆。'],
  ['九窍玲珑果', '果生九窍，风过有声，百年一熟。'],
  ['月华仙兰', '只在仙界月圆之夜绽放的仙兰。'],
  ['混元九叶草', '九叶各蕴一道，生于混沌边缘的不死仙草。'],
];
const HERB_FROM = ['凡人界山野、村镇药铺', '凡人界灵山、炼气期妖兽林', '修真界山林、宗门灵药园', '修真界寒潭险地', '修真界禁地、灵界外围', '灵界妖域', '灵界绝地、渡劫修士洞府', '仙界仙山', '神域、混沌界'];
HERBS.forEach(([name, desc], i) => add(`herb${i + 1}`, name, 'herb', i + 1, pf(i + 1, PRICE_FRAC.herb),
  `${desc}${i + 1} 品灵草，炼丹主材。`, `采集：${HERB_FROM[i]}；妖兽与灵草掉落${i < 6 ? '；洞府灵田种植' : ''}`));

// 灵矿：炼器、阵盘主材
const ORES: [string, string][] = [
  ['粗铁矿', '凡铁之母，千锤百炼可成兵刃。'],
  ['赤铜精', '含灵的赤铜，是法器的入门材料。'],
  ['寒玉髓', '玉脉深处的冷髓，导灵极佳。'],
  ['紫纹钢', '天然生有紫色灵纹的钢母。'],
  ['星陨铁', '天外陨星的铁核，沉重而坚不可摧。'],
  ['白曜庚金', '庚金之精，锋锐之气割面生疼。'],
  ['虚空晶砂', '空间裂缝边缘凝结的晶砂，可炼洞天之器。'],
  ['太初玄晶', '开天之初遗留的玄晶，仙器之骨。'],
];
const ORE_FROM = ['凡人界矿洞', '凡人界灵矿、炼气期矿脉', '修真界矿脉', '修真界深层矿脉', '修真界战场遗迹、灵界矿山', '灵界矿山', '灵界虚空裂缝、仙界', '仙界以上'];
ORES.forEach(([name, desc], i) => add(`ore${i + 1}`, name, 'ore', i + 1, pf(i + 1, PRICE_FRAC.ore),
  `${desc}${i + 1} 品灵矿，炼器与阵盘主材。`, `采矿：${ORE_FROM[i]}；矿类掉落`));

// 妖丹：炼丹辅材、炼器器灵之引、制符灵墨、灵兽口粮
const CORES: [string, string][] = [
  ['兽血晶', '凡兽心头血凝成的结晶，尚算不得妖丹。'],
  ['青纹妖丹', '炼气期妖兽的内丹，青纹隐现。'],
  ['赤焰妖丹', '筑基期妖兽的内丹，握之温热。'],
  ['金纹妖丹', '金丹期大妖的内丹，丹成金纹。'],
  ['紫府妖丹', '化神期妖王的内丹，内蕴紫府雏形。'],
  ['玄冥妖丹', '合体期妖尊的内丹，幽寒彻骨。'],
  ['劫雷妖丹', '渡劫期妖圣的内丹，残留劫雷之力。'],
  ['仙兽内丹', '仙兽体内的仙元结晶。'],
  ['太古神丹', '太古兽神遗种的本源，一枚足以镇压一域气运。'],
];
CORES.forEach(([name, desc], i) => add(`core${i + 1}`, name, 'core', i + 1, pf(i + 1, PRICE_FRAC.core),
  `${desc}${i + 1} 品妖丹，炼丹、炼器、制符皆需。`, '击杀同阶妖兽；妖兽巢穴'));

add('lingshi_ore', '灵石原矿', 'ore', 2, 12, '未经切割的灵石矿，可直接卖给钱庄换灵石，也是阵盘与回灵丹的灵气来源。', '灵石矿脉、矿洞采集；矿类掉落');
add('xianjing_ore', '仙晶原矿', 'ore', 8, pf(8, 0.05), '蕴含仙灵之气的原矿，仙界的硬通货原料，炼制仙器与高阶阵盘必备。', '仙界矿脉采集；仙界以上掉落');
add('shard', '法则碎片', 'shard', 5, pf(5, 0.1), '天地法则崩落的碎片。参悟后随机增长一门法则的感悟，也是帝器、道器与高阶丹药的材料。',
  '修真界禁地、灵界以上采集；稀有掉落、首领、传承', { use: { t: 'law', law: 'random', n: 12 } });
add('chaos', '混沌精华', 'shard', 9, pf(9, 0.03), '混沌海中凝结的本源精华，既是至宝也是剧毒。炼制帝阶以上丹药、法宝的核心材料。', '混沌界、神域采集；至高境首领掉落');

// 天材地宝：稀有的一次性机缘
const tr = (id: string, name: string, grade: number, desc: string, from: string, use: NonNullable<ItemDef['use']>) =>
  add(id, name, 'treasure', grade, pf(grade, PRICE_FRAC.treasure), desc, from, { use });
tr('tr_zhuguo', '朱果', 3, '千年朱果树所结，服之伐毛洗髓。根骨 +2（一生至多 3 枚）。', '秘境、传承、稀有掉落；拍卖行', { t: 'attr', k: 'bone', n: 2, limit: 3 });
tr('tr_puti', '净心菩提子', 4, '古菩提树下拾得，握之杂念尽消。心性 +2（至多 3 枚）。', '金蝉寺机缘、秘境、稀有掉落', { t: 'attr', k: 'heart', n: 2, limit: 3 });
tr('tr_lingru', '地脉灵乳', 4, '地脉深处万年一滴的灵乳，温养道基。道基 +10。', '矿脉深处奇遇、秘境、传承', { t: 'foundation', n: 10 });
tr('tr_shisui', '慧明石髓', 5, '顽石开窍流出的石髓，饮之灵台清明。悟性 +2（至多 3 份）。', '遗迹、传承、稀有掉落', { t: 'attr', k: 'wu', n: 2, limit: 3 });
tr('tr_hunmu', '养魂木心', 5, '养魂木三千年才生一寸的木心，可壮神魂。神魂 +2（至多 3 块）。', '幽冥殿机缘、古墓、稀有掉落', { t: 'attr', k: 'soul', n: 2, limit: 3 });
tr('tr_wudaocha', '悟道古茶', 5, '悟道古树的嫩叶，一盏茶的工夫抵得上数年枯坐。感悟 +2。', '圣地机缘、传承、拍卖行', { t: 'insight', n: 2 });
tr('tr_jinlian', '气运金莲子', 6, '功德金莲所结的莲子，吞服可改易命数。气运 +2（至多 3 枚）。', '传承、大机缘事件', { t: 'attr', k: 'luck', n: 2, limit: 3 });
tr('tr_shoutao', '千年寿桃', 6, '三千年一开花、三千年一结果的灵桃。寿元 +300 年（至多 2 枚）。', '灵界秘境、传承、拍卖行', { t: 'life', years: 300, limit: 2 });
tr('tr_xiling', '洗灵仙露', 6, '洗去灵根杂质的仙露。使用后提纯一条灵根的纯度。', '灵界绝地、传承、拍卖行', { t: 'root' });
tr('tr_longxue', '真龙精血', 7, '一滴真龙心头精血，炼化后脱胎换骨。根骨 +5（仅能炼化 1 滴）。', '蛟龙首领、龙族遗迹', { t: 'attr', k: 'bone', n: 5, limit: 1 });
tr('tr_qinglian', '造化青莲', 8, '孕于仙池的造化青莲，可重塑肉身本源，觉醒一种特殊体质。', '仙界传承、至高机缘', { t: 'physique' });
tr('tr_ziqi', '鸿蒙紫气', 9, '开天之前的一缕紫气，证道之基。直接增长一门法则的大量感悟。', '混沌界、帝陵传承', { t: 'law', law: 'random', n: 400 });

// ── 丹药 ──
const pill = (id: string, name: string, grade: number, price: number, desc: string, from: string, extra: Partial<ItemDef>) =>
  add(id, name, 'pill', grade, price, desc, from, extra);
const PILL_FROM = '炼丹；坊市丹药铺、宗门兑换；丹药类掉落';

/** 修炼丹：[名称, 折合修炼天数]；maxRealm = 下一品阶对应境界 − 1 */
const QI: [string, number][] = [
  ['养气散', 5], ['聚气丹', 20], ['凝元丹', 50], ['金液丹', 120], ['蕴神丹', 400],
  ['归元丹', 1000], ['九转灵丹', 2400], ['仙元丹', 6000], ['大罗道丹', 40000],
];
export const qiMaxRealm = (k: number) => (k >= 9 ? 27 : gradeRealm(k + 1) - 1);
QI.forEach(([name, days], i) => {
  const k = i + 1;
  pill(`pill_qi${k}`, name, k, pf(k, PRICE_FRAC.qi),
    `服用后相当于 ${days} 天苦修。仅对${k >= 9 ? '大罗金仙及以上' : '不高于对应境界'}的修士有效（境界上限见详情），丹毒 +4。`,
    PILL_FROM, { use: { t: 'xp', days, maxRealm: qiMaxRealm(k) }, toxin: 4 });
});
/** 疗伤丹 / 回灵丹：[名称, 品阶, 回复比例, 战斗倍率] */
const HEAL: [string, number, number, number][] = [
  ['止血散', 1, 0.2, 1.2], ['回春丹', 2, 0.3, 1.8], ['生肌丹', 3, 0.4, 2.5], ['续命丹', 4, 0.55, 3.5], ['涅槃丹', 6, 0.75, 5], ['不死仙丹', 8, 1, 8],
];
HEAL.forEach(([name, g, pct, power], i) => pill(`pill_heal${i + 1}`, name, g, pf(g, PRICE_FRAC.heal),
  `回复 ${Math.round(pct * 100)}% 生命，战斗中可用。丹毒 +1。`, PILL_FROM,
  { use: { t: 'heal', pct }, toxin: 1, battle: sk('heal', 'wood', power, 'heal', 'self', { cd: 2 }) }));
const MP: [string, number, number][] = [
  ['回气散', 1, 0.2], ['回灵丹', 2, 0.3], ['凝露丹', 3, 0.4], ['灵泉丹', 4, 0.55], ['天元丹', 6, 0.75], ['仙露丹', 8, 1],
];
MP.forEach(([name, g, pct], i) => pill(`pill_mp${i + 1}`, name, g, pf(g, PRICE_FRAC.mp),
  `回复 ${Math.round(pct * 100)}% 灵力，战斗中可用。丹毒 +1。`, PILL_FROM,
  { use: { t: 'mp', pct }, toxin: 1, battle: sk('buff', 'water', 0, 'orb', 'self', { cd: 2 }) }));
/** 突破丹：编号 = 要进入的大境界 */
const BREAK: Record<number, string> = { 4: '引气丹', 5: '筑基丹', 6: '结金丹', 7: '凝婴丹', 8: '化神丹', 9: '炼虚丹', 10: '合体丹', 11: '大乘丹', 12: '问劫丹', 13: '登仙丹' };
const REALM_NAME = ['凡人', '炼体', '后天', '先天', '炼气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘', '渡劫', '人仙'];
export const breakPctOf = (realm: number) => Math.round((0.3 - 0.02 * (realm - 4)) * 100) / 100;
for (let n = 4; n <= 13; n++) {
  pill(`pill_break${n}`, BREAK[n], realmGrade(n - 1), nice(wealthAt(n - 1) * 0.4),
    `${REALM_NAME[n - 1]}圆满冲击${REALM_NAME[n]}时服用，突破成功率 +${Math.round(breakPctOf(n) * 100)}%。丹毒 +10。`,
    '炼丹；宗门贡献兑换、拍卖行；首领与稀有掉落', { breakRealm: n, breakPct: breakPctOf(n), toxin: 10 });
}
const LIFE: [string, number, number][] = [['延寿丹', 2, 10], ['长春丹', 4, 60], ['千岁丹', 6, 500], ['万寿仙丹', 8, 3000]];
LIFE.forEach(([name, g, years], i) => pill(`pill_life${i + 1}`, name, g, pf(g, PRICE_FRAC.life),
  `延寿 ${years} 年，每种一生至多服用 3 枚。丹毒 +8。`, '炼丹；拍卖行、传承、稀有掉落',
  { use: { t: 'life', years, limit: 3 }, toxin: 8 }));
pill('pill_detox', '化毒丹', 2, pf(2, PRICE_FRAC.util), '化去体内积累的丹毒 30 点。', PILL_FROM, { use: { t: 'detox', n: 30 } });
pill('pill_injury', '续骨丹', 2, pf(2, PRICE_FRAC.util), '治疗伤势 30 点，重伤时比疗伤丹更对症。丹毒 +2。', PILL_FROM, { use: { t: 'injury', n: 30 }, toxin: 2 });
pill('pill_heart', '清心丹', 3, pf(3, PRICE_FRAC.util), '镇压心魔 20 点，闭关与渡心魔劫前常备。丹毒 +2。', PILL_FROM, { use: { t: 'demon', n: 20 }, toxin: 2 });
pill('pill_found', '固基丹', 3, pf(3, 0.5), '稳固道基 +5，可弥补突破失败留下的暗伤。丹毒 +5。', '炼丹；宗门兑换、拍卖行', { use: { t: 'foundation', n: 5 }, toxin: 5 });
pill('pill_insight', '悟道丹', 4, pf(4, 0.5), '短暂进入顿悟之境，感悟 +0.5。丹毒 +6。', '炼丹；拍卖行、传承', { use: { t: 'insight', n: 0.5 }, toxin: 6 });
pill('pill_trib', '渡劫丹', 5, pf(5, 0.5), '渡劫前服用，护住心脉与元神，本次天劫伤害 -20%。', '炼丹；拍卖行、宗门兑换', { tribPct: 0.2, toxin: 6 });
// 增益丹
const buff = (id: string, name: string, g: number, days: number, mods: Mods, text: string) => pill(id, name, g, pf(g, PRICE_FRAC.buff),
  `${text}，持续 ${days} 天。丹毒 +6。`, PILL_FROM, { use: { t: 'buff', id, days, mods }, toxin: 6 });
buff('pill_atk', '暴血丹', 3, 30, { atkPct: 0.2 }, '气血沸腾，攻击 +20%');
buff('pill_def', '金刚丹', 3, 30, { defPct: 0.2, hpPct: 0.1 }, '皮膜如铁，防御 +20%、生命 +10%');
buff('pill_spd', '神行丹', 3, 30, { spdPct: 0.2, dodge: 0.05 }, '身轻如燕，速度 +20%、闪避 +5%');
buff('pill_cult1', '聚灵丹', 2, 60, { cultPct: 0.2 }, '周身毛孔吞吐灵气，修炼速度 +20%');
buff('pill_cult2', '大聚灵丹', 5, 180, { cultPct: 0.35 }, '引动一方灵气潮汐，修炼速度 +35%');
// 属性丹（各至多 5 枚）
const attrPill = (id: string, name: string, g: number, k: 'wu' | 'bone' | 'soul' | 'heart', text: string) => pill(id, name, g, pf(g, PRICE_FRAC.attr),
  `${text} +1，一生至多服用 5 枚。丹毒 +8。`, '炼丹；拍卖行、宗门贡献兑换', { use: { t: 'attr', k, n: 1, limit: 5 }, toxin: 8 });
attrPill('pill_bone', '洗髓丹', 3, 'bone', '洗练筋骨，根骨');
attrPill('pill_wu', '启智丹', 4, 'wu', '开启灵慧，悟性');
attrPill('pill_soul', '养魂丹', 4, 'soul', '滋养神魂，神魂');
attrPill('pill_xin', '定心丹', 3, 'heart', '磨砺道心，心性');

// ── 符箓（战斗中使用，一次性） ──
const TIER_GRADE = [2, 3, 5, 7];
const TIER_NAME = ['', '·玄', '·天', '·圣'];
const tali = (id: string, name: string, g: number, desc: string, battle: SkillDef) =>
  add(id, name, 'talisman', g, pf(g, PRICE_FRAC.tali), desc + '战斗中使用，用后即毁。', '制符；坊市符箓铺；修士与宝箱掉落', { battle });
const ATK_TALI: { id: string; name: string; elem: DmgElem; fx: string; tiers: number; target: SkillDef['target']; text: string; status?: [StatusId, number, number, number?]; mul: number; pierce?: number }[] = [
  { id: 'fire', name: '火球符', elem: 'fire', fx: 'flame', tiers: 4, target: 'all', text: '烈焰席卷敌方全体并可能灼烧。', status: ['burn', 0.4, 2, 0.3], mul: 0.7 },
  { id: 'thunder', name: '雷击符', elem: 'thunder', fx: 'thunder', tiers: 4, target: 'one', text: '引天雷轰击单体，可能麻痹。', status: ['stun', 0.25, 1], mul: 1.25 },
  { id: 'ice', name: '冰锥符', elem: 'ice', fx: 'frost', tiers: 3, target: 'one', text: '寒冰贯体，大概率迟缓。', status: ['slow', 0.7, 2], mul: 1 },
  { id: 'sword', name: '剑气符', elem: 'metal', fx: 'slash', tiers: 4, target: 'one', text: '封存的一道剑气，无视部分防御。', mul: 1.1, pierce: 0.3 },
];
for (const a of ATK_TALI) for (let t = 1; t <= a.tiers; t++) {
  const g = TIER_GRADE[t - 1], power = Math.round((1.6 + 0.8 * t) * a.mul * 10) / 10;
  tali(`tali_${a.id}${t}`, a.name + TIER_NAME[t - 1], g, a.text, sk('dmg', a.elem, power, a.fx, a.target, {
    ...(a.status ? st(a.status[0], a.status[1], a.status[2], a.status[3]) : {}), ...(a.pierce ? { pierce: a.pierce } : {}),
  }));
}
for (let t = 1; t <= 3; t++) {
  const g = TIER_GRADE[t - 1];
  tali(`tali_shield${t}`, '金光符' + TIER_NAME[t - 1], g, '撑起金光护罩吸收伤害。', sk('shield', 'light', 1.5 + t, 'shield', 'self', st('shield', 1, 3)));
  tali(`tali_heal${t}`, '回春符' + TIER_NAME[t - 1], g, '回复生命并持续恢复。', sk('heal', 'wood', 1.5 + t, 'heal', 'self', st('regen', 1, 3, 0.05 * t)));
}
tali('tali_haste', '神行符', 3, '身法大涨，数回合内加速。', sk('buff', 'wind', 0, 'wind', 'self', st('haste', 1, 4, 0.3)));
tali('tali_seal', '封灵符', 4, '封住敌人经脉，使其无法施展技能。', sk('debuff', 'soul', 0, 'soul', 'one', st('seal', 0.75, 2)));
tali('tali_weak', '缚妖符', 3, '符索缠身，削弱敌人攻击。', sk('debuff', 'earth', 0, 'dark', 'one', st('weak', 0.9, 3, 0.25)));
tali('tali_escape', '遁地符', 3, '化作遁光脱离战斗，逃跑必定成功（首领战除外）。', sk('buff', 'earth', 0, 'wind', 'self', st('evade', 1, 1)));

// ── 阵盘 ──
const arr = (id: string, name: string, g: number, kind: 'battle' | 'cave' | 'trib', mods: Mods, desc: string) =>
  add(id, name, 'array', g, pf(g, PRICE_FRAC.array), desc, '布阵（阵道）炼制；玄机阵宗、坊市阵法铺；宝箱与传承', { array: { kind, mods } });
const ARR_NAME = ['', '小', '', '大', '周天'];
[2, 4, 6, 8].forEach((g, i) => arr(`array_qi${i + 1}`, `${ARR_NAME[i + 1]}聚灵阵盘`, g, 'cave', { cultPct: [0.1, 0.2, 0.32, 0.45][i] },
  `布置在洞府，汇聚四方灵气，修炼速度 +${[10, 20, 32, 45][i]}%。同类只生效最高阶。`));
[3, 5, 7].forEach((g, i) => arr(`array_ward${i + 1}`, ['护山阵盘', '玄甲护山阵盘', '万象护山阵盘'][i], g, 'cave', { defPct: [0.2, 0.4, 0.7][i], hpPct: [0.1, 0.2, 0.35][i] },
  '守护洞府与宗门的大阵，遭袭时守方防御、生命大增，并降低被窃概率。'));
[4, 6, 8].forEach((g, i) => arr(`array_trib${i + 1}`, ['避雷阵盘', '引雷归元阵盘', '九霄化劫阵盘'][i], g, 'trib', { tribPct: [0.1, 0.18, 0.28][i] },
  `渡劫时布下，分担天劫威能，天劫伤害 -${[10, 18, 28][i]}%。一次性消耗。`));
[3, 5, 7].forEach((g, i) => arr(`array_trap${i + 1}`, ['困敌阵盘', '迷踪困敌阵盘', '天罗困敌阵盘'][i], g, 'battle', { dodge: [0.05, 0.08, 0.12][i], hit: [0.05, 0.08, 0.12][i] },
  '战斗开场抛出，困住敌方全体一回合，并提升己方闪避与命中。一次性消耗。'));
[3, 5, 7].forEach((g, i) => arr(`array_kill${i + 1}`, ['锐金杀阵盘', '七杀阵盘', '诛邪剑阵盘'][i], g, 'battle', { atkPct: [0.12, 0.2, 0.3][i], crit: [0.03, 0.05, 0.08][i] },
  '战斗开场布下杀阵，本场战斗攻击与暴击提升。一次性消耗。'));

// ── 灵种 ──
const GROW_DAYS = [30, 60, 120, 240, 480, 900];
GROW_DAYS.forEach((days, i) => add(`seed${i + 1}`, HERBS[i][0] + '种', 'seed', i + 1, pf(i + 1, PRICE_FRAC.seed),
  `种在洞府灵田，${days} 天成熟，收获 2–4 株${HERBS[i][0]}。`, '坊市种子铺、百草谷；采集灵草时偶得',
  { grow: { days, out: `herb${i + 1}`, n: [2, 4] } }));

// ── 妖兽蛋 ──
const EGGS: [string, string, number][] = [
  ['wolf', '妖狼', 2], ['snake', '灵蛇', 2], ['ape', '山魈', 3], ['bird', '灵禽', 3],
  ['turtle', '玄龟', 4], ['golem', '石灵', 4], ['ghost', '幽魂', 5], ['dragon', '蛟龙', 7],
];
EGGS.forEach(([id, name, g]) => add(`egg_${id}`, id === 'golem' ? '石灵之心' : id === 'ghost' ? '幽魂灯' : name + '蛋', 'egg', g, pf(g, PRICE_FRAC.egg),
  `在洞府灵兽园孵化（或以御兽术缔结契约），可得一只${name}幼崽作为灵宠。`, `击杀${name}类妖兽极小概率掉落；万兽山庄兑换；拍卖行`));

// ── 令牌与杂项 ──
add('token_shengxian', '升仙令', 'token', 3, pf(3, 1), '修真界大宗颁下的信物。持令者可无视年龄与灵根门槛，直接参加任一宗门的入门考核。', '奇遇、传承、拍卖行；救助宗门弟子的回报');
add('token_shenyu', '神域令', 'token', 8, pf(8, 2), '叩开神域之门的令牌。金仙以上持令方可进入神域。', '仙界首领、仙宫任务、古仙陵寝');
add('map_fragment', '藏宝图残片', 'misc', 3, pf(3, 0.3), '不知哪位前辈留下的残图。集齐 3 片可拼出一处隐藏秘藏的位置。', '宝箱、修士遗物、游历奇遇');
add('beast_food', '饲灵丸', 'misc', 2, pf(2, 0.06), '以妖丹和灵草搓成的丸子。喂给灵宠可提升忠诚与成长经验。', '炼丹；万兽山庄、坊市');

export const ITEMS: ItemDef[] = items;
export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map(i => [i.id, i]));

// ───────────────────────── 装备 ─────────────────────────
/** 装备造型（决定图标与默认属性）：id = 造型 + 品阶，如 sword4 */
export type EquipShape = 'sword' | 'blade' | 'staff' | 'whisk' | 'fan' | 'armor' | 'robe' | 'pendant' | 'ring' | 'bracelet'
  | 'boat' | 'gourd' | 'lotus' | 'bag' | 'sring' | 'furnace' | 'disc' | 'pagoda' | 'cauldron' | 'mirror' | 'seal' | 'bell' | 'hulu' | 'crystal' | 'amulet';
const SHAPE_SLOT: Record<EquipShape, Slot> = {
  sword: 'weapon', blade: 'weapon', staff: 'weapon', whisk: 'weapon', fan: 'weapon', armor: 'armor', robe: 'robe',
  pendant: 'accessory', ring: 'accessory', bracelet: 'accessory', boat: 'flyer', gourd: 'flyer', lotus: 'flyer', bag: 'storage', sring: 'storage',
  furnace: 'treasure', disc: 'treasure', pagoda: 'treasure', cauldron: 'treasure', mirror: 'treasure', seal: 'treasure', bell: 'treasure', hulu: 'treasure', crystal: 'treasure', amulet: 'treasure',
};
type Base = { atk?: number; def?: number; hp?: number; spd?: number };
/** 各造型的基础属性比例与固有加成（固有加成随品阶放大：×(1 + 0.1×(品阶−1))） */
const SHAPE_BASE: Record<EquipShape, { base: Base; mods: Mods }> = {
  sword: { base: { atk: 0.24 }, mods: { crit: 0.03 } },
  blade: { base: { atk: 0.3 }, mods: { critDmg: 0.1 } },
  staff: { base: { atk: 0.18 }, mods: { mpPct: 0.1 } },
  whisk: { base: { atk: 0.16, spd: 0.03 }, mods: { mpRegenPct: 0.15, dodge: 0.03 } },
  fan: { base: { atk: 0.17, spd: 0.05 }, mods: { spdPct: 0.05 } },
  armor: { base: { def: 0.2, hp: 0.7 }, mods: {} },
  robe: { base: { def: 0.11, hp: 0.3 }, mods: { mpPct: 0.1 } },
  pendant: { base: { hp: 0.25 }, mods: {} }, ring: { base: { atk: 0.05 }, mods: {} }, bracelet: { base: { def: 0.05 }, mods: {} },
  boat: { base: { spd: 0.14 }, mods: { spdPct: 0.1 } },
  gourd: { base: { spd: 0.1, hp: 0.25 }, mods: { spdPct: 0.07 } },
  lotus: { base: { spd: 0.1, def: 0.06 }, mods: { spdPct: 0.07 } },
  bag: { base: {}, mods: { lootPct: 0.05 } }, sring: { base: {}, mods: { lootPct: 0.04 } },
  furnace: { base: {}, mods: { craftPct: 0.06 } }, disc: { base: { def: 0.05 }, mods: {} }, pagoda: { base: { def: 0.08, hp: 0.3 }, mods: {} },
  cauldron: { base: { hp: 0.5 }, mods: {} }, mirror: { base: { def: 0.05 }, mods: {} }, seal: { base: { atk: 0.1 }, mods: {} },
  bell: { base: { def: 0.06 }, mods: {} }, hulu: { base: { atk: 0.08 }, mods: {} }, crystal: { base: {}, mods: {} }, amulet: { base: { hp: 0.4 }, mods: {} },
};
const r3 = (x: number) => Math.round(x * 1000) / 1000;
function scaleMods(m: Mods, k: number): Mods {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(m)) {
    if (typeof v === 'number') out[key] = r3(v * k);
    else if (v && typeof v === 'object') out[key] = Object.fromEntries(Object.entries(v as Record<string, number>).map(([e, x]) => [e, r3(x * k)]));
  }
  return out as Mods;
}
function mergeMods(a: Mods, b: Mods): Mods {
  const out: Record<string, unknown> = { ...a };
  for (const [key, v] of Object.entries(b)) {
    const cur = out[key];
    if (typeof v === 'number') out[key] = r3((typeof cur === 'number' ? cur : 0) + v);
    else if (v && typeof v === 'object') {
      const o: Record<string, number> = { ...((cur as Record<string, number>) ?? {}) };
      for (const [e, x] of Object.entries(v as Record<string, number>)) o[e] = r3((o[e] ?? 0) + x);
      out[key] = o;
    }
  }
  return out as Mods;
}
interface EqOpt { base?: Base; mods?: Mods; elem?: DmgElem; skill?: SkillDef; skillName?: string; natal?: boolean; req?: number }
const equips: EquipDef[] = [];
/** 登记一件装备：属性 = 造型默认值 + 个性化；mods 按品阶放大 */
function eq(shape: EquipShape, grade: number, name: string, desc: string, src: string[], o: EqOpt = {}) {
  const id = shape + grade, sb = SHAPE_BASE[shape];
  const mods = scaleMods(mergeMods(sb.mods, o.mods ?? {}), 1 + 0.1 * (grade - 1));
  const base = { ...sb.base, ...(o.base ?? {}) };
  const d: EquipDef = { id, name, slot: SHAPE_SLOT[shape], grade, reqRealm: o.req ?? gradeRealm(grade), mods, desc, icon: 'eq_' + id, src };
  if (base.atk) d.atk = base.atk; if (base.def) d.def = base.def; if (base.hp) d.hp = base.hp; if (base.spd) d.spd = base.spd;
  if (o.elem) d.elem = o.elem; if (o.skill) d.skill = o.skill; if (o.skillName) d.skillName = o.skillName; if (o.natal) d.natal = true;
  equips.push(d);
}
const act = (kind: SkillDef['kind'], elem: DmgElem, power: number, fx: string, target: SkillDef['target'], cd: number, extra: Partial<SkillDef> = {}): SkillDef => (
  { power, mp: 0.08, cd, target, kind, elem, fx, ...extra }
);

// 武器：剑（暴击）/ 刀（高攻）/ 法杖（灵力与属性伤害）/ 拂尘（回灵闪避）/ 扇（速度）
eq('sword', 1, '铁木剑', '铁木削成的练习剑，凡俗武馆人手一柄。', ['shop', 'forge', 'drop']);
eq('blade', 1, '厚背柴刀', '樵夫的柴刀磨快了也能防身。', ['shop', 'drop'], { base: { atk: 0.28 } });
eq('sword', 2, '青锋剑', '掺了赤铜精的入门飞剑，可勉强御使。', ['shop', 'forge', 'drop', 'sect:luoxia']);
eq('staff', 2, '赤铜法杖', '杖首嵌一枚妖丹，能放大火行法术。', ['shop', 'forge', 'drop'], { elem: 'fire', mods: { elemDmg: { fire: 0.08 } } });
eq('blade', 2, '血纹刀', '血煞门弟子的制式佩刀，饮血后刀纹转红。', ['drop', 'sect:xuesha'], { elem: 'dark', mods: { leech: 0.03 } });
eq('sword', 3, '流霜剑', '寒玉髓所铸，剑过留霜。', ['shop', 'forge', 'drop'], { elem: 'ice', mods: { elemDmg: { ice: 0.08 } } });
eq('blade', 3, '断岳刀', '刀背厚重如山，一刀下去金石俱裂。', ['forge', 'drop'], { base: { atk: 0.32 } });
eq('fan', 3, '清风扇', '一扇清风起，再扇乱云飞。', ['shop', 'drop', 'sect:luoshi'], { elem: 'wind', mods: { dodge: 0.03 } });
eq('sword', 4, '紫电飞剑', '剑身缠绕紫电的金丹期飞剑，可随心意出鞘。', ['forge', 'drop', 'sect:tianjian', 'auction'], {
  elem: 'thunder', natal: true, mods: { elemDmg: { thunder: 0.1 } },
  skillName: '紫电穿云', skill: act('dmg', 'thunder', 2.4, 'thunder', 'one', 3, st('stun', 0.2, 1)),
});
eq('staff', 4, '碧潮杖', '洛氏古族的传承法杖，潮声隐隐。', ['drop', 'sect:luoshi', 'auction'], { elem: 'water', mods: { elemDmg: { water: 0.1 }, mpRegenPct: 0.1 } });
eq('whisk', 5, '太虚拂尘', '三千尘丝皆是灵蚕所吐，扫尽心头尘埃。', ['forge', 'drop', 'sect:taichu'], {
  elem: 'light', natal: true, mods: { cultPct: 0.05 },
  skillName: '拂尘三千', skill: act('dmg', 'light', 1.3, 'light', 'all', 3, st('weak', 0.5, 2, 0.2)),
});
eq('staff', 5, '玄冥法杖', '杖首玄冰万年不化，可冻结一方水域。', ['forge', 'drop', 'boss'], { elem: 'ice', mods: { elemDmg: { ice: 0.12 } } });
eq('blade', 6, '焚天刀', '刀出则赤霞满天，草木尽焦。', ['forge', 'drop', 'boss'], {
  elem: 'fire', mods: { elemDmg: { fire: 0.1 } },
  skillName: '焚天一斩', skill: act('dmg', 'fire', 2.8, 'flame', 'one', 4, st('burn', 0.8, 3, 0.4)),
});
eq('sword', 6, '星河剑', '以星陨铁与庚金合铸，剑光如星河倒悬。', ['forge', 'secret', 'sect:tianjian', 'auction'], {
  elem: 'metal', natal: true, mods: { crit: 0.02, critDmg: 0.15 },
  skillName: '星河倒悬', skill: act('dmg', 'metal', 1.1, 'slash', 'one', 3, { hits: 3, pierce: 0.2 }),
});
eq('fan', 6, '焚风羽扇', '以火鸾尾羽编成，一扇焚风千里。', ['drop', 'secret'], { elem: 'fire', mods: { elemDmg: { fire: 0.1, wind: 0.1 } } });
eq('staff', 7, '九霄雷杖', '引九霄神雷为己用，持之如握天罚。', ['forge', 'boss', 'sect:zixiao'], {
  elem: 'thunder', natal: true, mods: { elemDmg: { thunder: 0.15 }, tribPct: 0.05 },
  skillName: '九霄神雷', skill: act('dmg', 'thunder', 1.8, 'thunder', 'all', 4, st('stun', 0.25, 1)),
});
eq('sword', 8, '斩厄仙剑', '斩过天劫的仙剑，剑下无不可断之物。', ['forge', 'boss', 'secret'], {
  elem: 'metal', natal: true, mods: { crit: 0.03, lawPower: 0.05 },
  skillName: '一剑斩厄', skill: act('dmg', 'metal', 3.4, 'slash', 'one', 4, { pierce: 0.4 }),
});
eq('whisk', 8, '无尘仙拂', '拂动间万法不沾，是仙宫道君的随身之物。', ['drop', 'sect:zixiao', 'auction'], { elem: 'light', mods: { allRes: 0.06, cultPct: 0.06 } });
eq('blade', 9, '万劫帝刀', '某位刀帝的佩刀，历万劫而锋芒不减。', ['forge', 'boss', 'secret'], {
  elem: 'dark', mods: { atkPct: 0.06, leech: 0.03 },
  skillName: '万劫归寂', skill: act('dmg', 'dark', 3.8, 'void', 'one', 4, { pierce: 0.5 }),
});
eq('sword', 10, '太初道剑', '大道显化之剑，无锋无形，唯心所向。', ['forge', 'secret'], {
  elem: 'chaos', natal: true, mods: { atkPct: 0.08, lawPower: 0.08 },
  skillName: '太初一剑', skill: act('dmg', 'chaos', 4.5, 'beam', 'one', 4, { pierce: 0.6 }),
});

// 护甲：高防高血；法衣：灵力、抗性、闪避
const ARMORS: [string, string, Mods, string[]][] = [
  ['兽皮甲', '鞣制的兽皮缝成，挡得住野兽爪牙。', {}, ['shop', 'forge', 'drop']],
  ['铁鳞甲', '赤铜鳞片层层相叠的护身甲。', {}, ['shop', 'forge', 'drop']],
  ['玄龟甲', '取玄龟背甲炼制，厚重而稳固。', { res: { water: 0.1 } }, ['shop', 'forge', 'drop', 'sect:tiangong']],
  ['赤炎铠', '地火淬炼的紫纹钢铠，寒毒不侵。', { res: { ice: 0.12, fire: 0.12 } }, ['forge', 'drop', 'sect:tiangong']],
  ['金纹宝甲', '甲面金纹自成阵势，可卸去三成巨力。', { defPct: 0.04 }, ['forge', 'drop', 'boss', 'auction']],
  ['镇岳古铠', '上古体修的战铠，披之如负山岳而不觉其重。', { hpPct: 0.06, defPct: 0.03 }, ['forge', 'boss', 'secret']],
  ['圣辉战甲', '圣地护道者的战甲，圣辉所照邪祟退散。', { allRes: 0.05, res: { dark: 0.15 } }, ['forge', 'boss', 'sect:taichu']],
  ['不灭仙铠', '仙金所铸，破损后可自行愈合。', { hpPct: 0.08, tribPct: 0.05 }, ['forge', 'boss', 'secret']],
  ['帝陨甲', '帝者陨落时所披之甲，残留一缕帝威。', { defPct: 0.08, allRes: 0.06 }, ['forge', 'boss', 'secret']],
  ['混元道铠', '混元一气所化，万法难伤。', { defPct: 0.1, hpPct: 0.1, allRes: 0.08 }, ['forge', 'secret']],
];
ARMORS.forEach(([name, desc, mods, src], i) => eq('armor', i + 1, name, desc, src, { mods }));
const ROBES: [string, string, Mods, string[]][] = [
  ['粗布衣', '浆洗得发白的粗布衣裳。', { mpPct: -0.1, hpPct: 0.03 }, ['shop', 'drop']],
  ['青云法衣', '绣有聚灵纹的入门法衣。', {}, ['shop', 'forge', 'drop', 'sect:luoxia']],
  ['流云袍', '行走间衣袂如流云，身法自轻三分。', { dodge: 0.03 }, ['shop', 'forge', 'drop']],
  ['星纹法袍', '袍上星纹暗合周天，可缓缓回复灵力。', { mpRegenPct: 0.12 }, ['forge', 'drop', 'sect:xuanji']],
  ['紫霞仙衣', '采朝霞紫气织就，水火不侵。', { allRes: 0.04, mpRegenPct: 0.1 }, ['forge', 'drop', 'auction']],
  ['太虚道袍', '身着此袍，气息与虚空相融。', { dodge: 0.04, cultPct: 0.05 }, ['forge', 'boss', 'sect:taichu']],
  ['圣莲法衣', '万瓣圣莲织成，心魔难侵。', { allRes: 0.06, breakPct: 0.02 }, ['forge', 'secret', 'sect:jinchan']],
  ['九天羽衣', '九天仙禽落羽所织，轻若无物。', { dodge: 0.05, spdPct: 0.06, mpRegenPct: 0.12 }, ['forge', 'boss', 'sect:zixiao']],
  ['帝霄袍', '帝者常服，万道不侵其身。', { allRes: 0.08, mpPct: 0.08, cultPct: 0.06 }, ['forge', 'boss', 'secret']],
  ['无垢道衣', '不染因果，不沾尘埃。', { allRes: 0.1, dodge: 0.06, insightPct: 0.1 }, ['forge', 'secret']],
];
ROBES.forEach(([name, desc, mods, src], i) => eq('robe', i + 1, name, desc, src, { mods }));

// 饰品：玉佩（生命/心境类）、戒指（攻击类）、手镯（防御类）
eq('pendant', 1, '平安玉佩', '庙里求来的平安扣，聊胜于无。', ['shop', 'drop'], { mods: { hpPct: 0.04 } });
eq('ring', 2, '聚气戒', '戒面刻有微型聚灵纹。', ['shop', 'forge', 'drop'], { mods: { cultPct: 0.04, mpPct: 0.05 } });
eq('bracelet', 2, '铜纹手镯', '赤铜打制的护腕手镯。', ['shop', 'forge', 'drop'], { mods: { defPct: 0.04 } });
eq('pendant', 3, '清心玉佩', '寒玉雕成，佩之心神宁定。', ['shop', 'forge', 'drop', 'sect:baicao'], { mods: { hpPct: 0.04, breakPct: 0.01, res: { soul: 0.1 } } });
eq('ring', 4, '锐金戒', '戒中封着一缕庚金之气。', ['forge', 'drop'], { mods: { atkPct: 0.05, crit: 0.02 } });
eq('bracelet', 4, '缠丝镯', '天蚕丝缠就，危急时自动护主。', ['forge', 'drop', 'auction'], { mods: { defPct: 0.05, dodge: 0.02 } });
eq('pendant', 5, '养魂玉', '温养神魂的古玉，神识可及更远。', ['drop', 'secret', 'sect:youming'], { mods: { sensePct: 0.12, mpPct: 0.06, res: { soul: 0.15 } } });
eq('ring', 6, '破妄戒', '戴上此戒，幻术与隐匿无所遁形。', ['forge', 'drop', 'boss'], { mods: { hit: 0.08, crit: 0.03, atkPct: 0.04 } });
eq('bracelet', 6, '伏龙镯', '镯中锁着一道龙魂，气血如龙。', ['boss', 'secret'], { mods: { hpPct: 0.08, defPct: 0.05, leech: 0.02 } });
eq('pendant', 7, '圣心佩', '圣人随身之佩，可定道心。', ['secret', 'sect:taichu', 'auction'], { mods: { breakPct: 0.03, insightPct: 0.08, hpPct: 0.05 } });
eq('ring', 8, '仙缘戒', '与仙有缘者方能戴上，机缘自来。', ['boss', 'secret', 'auction'], { mods: { lootPct: 0.08, atkPct: 0.05, cultPct: 0.05 } });
eq('bracelet', 8, '锁劫镯', '可锁住一道劫气，渡劫时替主分担。', ['forge', 'boss'], { mods: { tribPct: 0.08, defPct: 0.06, allRes: 0.04 } });
eq('pendant', 9, '帝心玉玺佩', '帝者心印所化，万邪辟易。', ['boss', 'secret'], { mods: { hpPct: 0.08, allRes: 0.06, lawPower: 0.05 } });
eq('ring', 10, '道源戒', '戒中自成一方道源，取之不竭。', ['secret'], { mods: { atkPct: 0.08, mpRegenPct: 0.2, lawPower: 0.08 } });

// 飞行法器：提升速度并缩短赶路时间（spdPct 同时作用于赶路）
eq('boat', 1, '竹叶舟', '以轻功催动的竹舟，渡江过河颇为便利。', ['shop', 'drop'], { base: { spd: 0.1 }, mods: { spdPct: -0.04 } });
eq('boat', 2, '青木飞舟', '炼气修士的代步法器，离地三丈而行。', ['shop', 'forge', 'drop']);
eq('gourd', 3, '御风葫芦', '跨坐其上御风而行，稳当得很。', ['shop', 'forge', 'drop']);
eq('boat', 4, '流云舟', '舟行云上，日行三千里。', ['forge', 'drop', 'sect:tiangong', 'auction'], { mods: { dodge: 0.02 } });
eq('lotus', 5, '青莲台', '盘坐莲台飞遁，途中亦可吐纳修行。', ['forge', 'drop', 'sect:jinchan'], { mods: { cultPct: 0.04 } });
eq('gourd', 6, '紫金葫芦', '葫芦口吞吐罡风，遁速惊人。', ['forge', 'drop', 'boss'], { mods: { spdPct: 0.03 } });
eq('boat', 7, '破空梭', '可短暂遁入虚空的梭形飞舟。', ['forge', 'boss', 'secret'], { elem: 'space', mods: { dodge: 0.04 } });
eq('lotus', 8, '九品莲台', '九品仙莲所化，万法不侵其上之人。', ['forge', 'boss', 'sect:zixiao'], { mods: { allRes: 0.05, cultPct: 0.05 } });
eq('boat', 9, '星槎帝辇', '横渡星海的帝辇，九龙虚影拉车。', ['boss', 'secret'], { mods: { spdPct: 0.05, dodge: 0.04 } });
eq('lotus', 10, '渡世道莲', '一念之间，诸天可至。', ['secret'], { elem: 'space', mods: { spdPct: 0.08, dodge: 0.06, cultPct: 0.06 } });

// 储物法器：提升掉落与奇遇收益（空间越大，带得走的越多）
eq('bag', 1, '布褡裢', '行脚商人的褡裢，装得不多。', ['shop', 'drop'], { mods: { lootPct: -0.02 } });
eq('bag', 2, '储物袋', '内有一丈见方的空间，修士标配。', ['shop', 'forge', 'drop']);
eq('bag', 3, '乾坤袋', '袋中另有乾坤，可容一屋之物。', ['shop', 'forge', 'drop', 'sect:wanbao']);
eq('sring', 4, '纳物戒', '将储物空间炼入戒中，隐蔽且不易被夺。', ['forge', 'drop', 'auction'], { mods: { dodge: 0.01 } });
eq('bag', 5, '须弥袋', '纳须弥于芥子，灵草入内百年不腐。', ['forge', 'drop', 'sect:wanbao'], { mods: { craftPct: 0.03 } });
eq('sring', 6, '芥子戒', '戒中空间广如山谷，可开辟小药圃。', ['forge', 'boss', 'auction'], { mods: { craftPct: 0.03, cultPct: 0.03 } });
eq('sring', 7, '洞天戒', '戒内自成洞天，四时如春。', ['boss', 'secret'], { mods: { cultPct: 0.05, mpRegenPct: 0.1 } });
eq('bag', 8, '袖里乾坤袋', '仙人袖中物，可收山岳。', ['forge', 'boss', 'secret'], { mods: { lootPct: 0.03 } });
eq('sring', 9, '寰宇戒', '一戒一世界。', ['boss', 'secret'], { mods: { lootPct: 0.03, cultPct: 0.06 } });
eq('sring', 10, '道藏戒', '藏尽诸天道藏的至宝。', ['secret'], { mods: { lootPct: 0.05, insightPct: 0.1, cultPct: 0.06 } });

// 法宝：各有独门神通
eq('mirror', 1, '护身铜镜', '打磨光亮的八卦铜镜，据说能辟邪。', ['shop', 'drop'], {
  skillName: '镜光护体', skill: act('shield', 'light', 1.2, 'shield', 'self', 4, st('shield', 1, 2)),
});
eq('furnace', 1, '粗陶丹炉', '乡野郎中熬药的陶炉，也能炼几味散剂。', ['shop', 'drop']);
eq('furnace', 2, '青铜丹炉', '炉壁刻有控火纹的正经丹炉。', ['shop', 'forge', 'drop', 'sect:baicao']);
eq('bell', 2, '惊魂铃', '摇动时铃声直入识海。', ['shop', 'forge', 'drop'], {
  elem: 'soul', skillName: '惊魂', skill: act('debuff', 'soul', 0.6, 'soul', 'one', 4, st('stun', 0.45, 1)),
});
eq('seal', 3, '镇山印', '祭出时化作小山砸落。', ['forge', 'drop'], {
  elem: 'earth', skillName: '镇山', skill: act('dmg', 'earth', 2.2, 'quake', 'one', 3, st('slow', 0.5, 2)),
});
eq('disc', 3, '五行阵盘', '可反复祭炼的本命阵盘，内蕴五行小阵。', ['forge', 'drop', 'sect:xuanji'], {
  natal: true, mods: { allRes: 0.04, craftPct: 0.04 },
  skillName: '五行困阵', skill: act('debuff', 'earth', 0.5, 'quake', 'all', 4, st('slow', 0.7, 2)),
});
eq('pagoda', 4, '玲珑塔', '七层玲珑小塔，可镇压妖邪于塔底。', ['forge', 'drop', 'auction'], {
  natal: true, skillName: '玲珑镇压', skill: act('debuff', 'light', 1, 'light', 'one', 4, st('seal', 0.6, 2)),
});
eq('cauldron', 4, '紫铜鼎', '三足两耳的紫铜鼎，气血旺盛者可举鼎炼体。', ['forge', 'drop', 'sect:tiangong'], {
  mods: { hpPct: 0.06, craftPct: 0.04 }, skillName: '鼎镇八方', skill: act('dmg', 'earth', 1.3, 'quake', 'all', 3),
});
eq('hulu', 4, '养剑葫芦', '葫中温养着三百六十道剑气。', ['forge', 'drop', 'sect:tianjian'], {
  elem: 'metal', natal: true, skillName: '葫中剑气', skill: act('dmg', 'metal', 0.8, 'slash', 'one', 3, { hits: 4 }),
});
eq('mirror', 5, '破妄古镜', '镜光所照，虚妄尽破，敌人破绽毕露。', ['drop', 'secret', 'auction'], {
  natal: true, mods: { hit: 0.06 }, skillName: '破妄神光', skill: act('debuff', 'light', 1.2, 'beam', 'one', 3, st('vuln', 0.9, 3, 0.25)),
});
eq('furnace', 5, '地火丹炉', '炉底封有一条地火火脉，成丹率极高。', ['forge', 'secret', 'sect:danding'], {
  elem: 'fire', natal: true, mods: { craftPct: 0.06 }, skillName: '炉火焚身', skill: act('dmg', 'fire', 1.4, 'flame', 'all', 3, st('burn', 0.6, 2, 0.3)),
});
eq('bell', 6, '镇魂钟', '钟声一响，神魂俱颤。', ['forge', 'boss', 'sect:jinchan'], {
  elem: 'soul', natal: true, mods: { res: { soul: 0.2 } }, skillName: '镇魂钟鸣', skill: act('dmg', 'soul', 1.5, 'wave', 'all', 4, st('stun', 0.3, 1)),
});
eq('disc', 6, '周天阵盘', '盘上三百六十五处星位，可布周天星斗小阵。', ['forge', 'secret', 'sect:xuanji'], {
  mods: { allRes: 0.06, craftPct: 0.05, defPct: 0.04 }, skillName: '周天星阵', skill: act('shield', 'light', 2.2, 'shield', 'self', 4, st('shield', 1, 3)),
});
eq('amulet', 6, '无瑕护心佩', '替主人挡下一次致命之伤后玉佩生裂，需温养后复原。', ['boss', 'secret', 'auction'], {
  natal: true, mods: { hpPct: 0.08, tribPct: 0.06 }, skillName: '玉碎护主', skill: act('shield', 'light', 3, 'shield', 'self', 6, st('shield', 1, 2)),
});
eq('pagoda', 7, '九层镇狱塔', '传说塔底镇着一位魔尊。', ['boss', 'secret'], {
  elem: 'light', natal: true, mods: { defPct: 0.05, res: { dark: 0.2 } },
  skillName: '镇狱', skill: act('dmg', 'light', 2.6, 'light', 'one', 4, st('seal', 0.7, 2)),
});
eq('seal', 7, '覆海印', '一印落下，江海倒卷。', ['forge', 'boss'], {
  elem: 'water', natal: true, mods: { atkPct: 0.05 }, skillName: '覆海', skill: act('dmg', 'water', 2, 'wave', 'all', 4, st('slow', 0.5, 2)),
});
eq('cauldron', 8, '造化鼎', '可炼天地万物的仙鼎，炼丹炼器皆得造化之助。', ['boss', 'secret'], {
  natal: true, mods: { craftPct: 0.12, hpPct: 0.08 }, skillName: '造化回天', skill: act('heal', 'wood', 3, 'heal', 'self', 5, st('regen', 1, 3, 0.06)),
});
eq('hulu', 8, '吞天葫芦', '葫口一开，日月无光。', ['forge', 'boss', 'secret'], {
  elem: 'space', natal: true, mods: { leech: 0.04 }, skillName: '吞天', skill: act('dmg', 'space', 2.4, 'void', 'all', 4, { pierce: 0.3 }),
});
eq('crystal', 8, '法则结晶', '高度凝练的法则显化之物，持之如握一道。', ['boss', 'secret'], {
  mods: { lawPower: 0.1, insightPct: 0.1, atkPct: 0.04 }, skillName: '法则共鸣', skill: act('buff', 'chaos', 0, 'orb', 'self', 5, st('fury', 1, 3, 0.3)),
});
eq('mirror', 9, '轮回镜', '照见前世今生，镜中一瞬，尘世千年。', ['boss', 'secret'], {
  elem: 'time', natal: true, mods: { dodge: 0.05, insightPct: 0.1 },
  skillName: '轮回一照', skill: act('debuff', 'time', 2, 'beam', 'all', 4, st('fear', 0.6, 2)),
});
eq('bell', 9, '万古钟', '一声钟鸣，万古同悲。', ['forge', 'boss', 'secret'], {
  elem: 'soul', natal: true, mods: { defPct: 0.08, allRes: 0.06 }, skillName: '万古长鸣', skill: act('dmg', 'soul', 2.4, 'wave', 'all', 4, st('stun', 0.4, 1)),
});
eq('pagoda', 10, '太初道塔', '三十三重天化为一塔，镇压诸天气运。', ['secret'], {
  elem: 'chaos', natal: true, mods: { defPct: 0.1, hpPct: 0.1, lawPower: 0.08 },
  skillName: '镇压诸天', skill: act('dmg', 'chaos', 3.2, 'void', 'all', 4, st('seal', 0.6, 2)),
});
eq('crystal', 10, '大道结晶', '一条完整大道的结晶，道祖亦要动容。', ['secret'], {
  mods: { lawPower: 0.15, insightPct: 0.15, atkPct: 0.06, cultPct: 0.08 }, skillName: '言出法随', skill: act('buff', 'chaos', 0, 'orb', 'self', 5, st('fury', 1, 4, 0.4)),
});

export const EQUIPS: EquipDef[] = equips;
export const EQUIP: Record<string, EquipDef> = Object.fromEntries(EQUIPS.map(e => [e.id, e]));

/** 各部位装备价格占价值锚点的比例 */
export const EQUIP_SLOT_FRAC: Record<Slot, number> = { weapon: 0.8, armor: 0.7, robe: 0.6, accessory: 0.6, flyer: 0.9, storage: 0.5, treasure: 1.2 };
/** 品质价格倍率：凡品 / 良品 / 上品 / 极品 / 绝品 */
export const QUALITY_PRICE = [1, 1.5, 2.4, 4, 7];

// ───────────────────────── 配方 ─────────────────────────
const recipes: RecipeDef[] = [];
const PILL_DAYS = [1, 2, 4, 7, 12, 20, 35, 60, 100, 160];
const hN = (g: number) => `herb${Math.max(1, Math.min(9, g))}`;
const oN = (g: number) => `ore${Math.max(1, Math.min(8, g))}`;
const cN = (g: number) => `core${Math.max(1, Math.min(9, g))}`;
const mats = (...list: [string, number][]) => {
  const m: Record<string, number> = {};
  for (const [id, n] of list) if (n > 0) m[id] = (m[id] ?? 0) + n;
  return m;
};
const rc = (kind: RecipeDef['kind'], out: string, n: number, m: Record<string, number>, grade: number, daysMul: number, extra: Partial<RecipeDef> = {}) => {
  const name = (ITEM[out] ?? EQUIP[out]).name;
  recipes.push({ id: 'r_' + out, name, kind, out, n, mats: m, lv: grade - 1, days: Math.max(1, Math.round(PILL_DAYS[grade - 1] * daysMul)), grade, ...extra });
};
/** 低一阶的辅材（1 品没有更低阶，改为加量主材） */
const sub = (g: number, n: number): [string, number] => (g > 1 ? [hN(g - 1), n] : [hN(1), 1]);

// 丹方
for (let k = 1; k <= 9; k++) rc('pill', `pill_qi${k}`, 2, mats([hN(k), 3], sub(k, 2)), k, 1, k === 1 ? { basic: true } : {});
HEAL.forEach(([, g], i) => rc('pill', `pill_heal${i + 1}`, 3, mats([hN(g), 2], sub(g, 2)), g, 1, i === 0 ? { basic: true } : {}));
MP.forEach(([, g], i) => rc('pill', `pill_mp${i + 1}`, 3, mats([hN(g), 2], g >= 8 ? ['xianjing_ore', 1] : g > 1 ? ['lingshi_ore', g] : sub(g, 1)), g, 1, i === 0 ? { basic: true } : {}));
for (let n = 4; n <= 13; n++) {
  const g = realmGrade(n - 1);
  rc('pill', `pill_break${n}`, 1, mats([hN(g), 4], [cN(g), 2], ['shard', n >= 9 ? n - 8 : 0]), g, 3);
}
LIFE.forEach(([, g], i) => rc('pill', `pill_life${i + 1}`, 1, mats([hN(g), 5], [cN(g), 3], sub(g, 4)), g, 4));
rc('pill', 'pill_detox', 2, mats([hN(2), 3], [hN(1), 4]), 2, 1);
rc('pill', 'pill_injury', 2, mats([hN(2), 3], [cN(1), 2]), 2, 1);
rc('pill', 'pill_heart', 2, mats([hN(3), 3], [hN(2), 2]), 3, 1);
rc('pill', 'pill_found', 1, mats([hN(3), 4], [cN(3), 2]), 3, 2);
rc('pill', 'pill_insight', 1, mats([hN(4), 4], [cN(4), 2]), 4, 2);
rc('pill', 'pill_trib', 1, mats([hN(5), 4], [cN(5), 2], ['shard', 1]), 5, 2);
rc('pill', 'pill_atk', 2, mats([hN(3), 2], [cN(3), 1]), 3, 1);
rc('pill', 'pill_def', 2, mats([hN(3), 2], [oN(3), 2]), 3, 1);
rc('pill', 'pill_spd', 2, mats([hN(3), 3], [hN(2), 3]), 3, 1);
rc('pill', 'pill_cult1', 2, mats([hN(2), 3], ['lingshi_ore', 3]), 2, 1);
rc('pill', 'pill_cult2', 2, mats([hN(5), 3], [cN(5), 1]), 5, 1);
rc('pill', 'pill_bone', 1, mats([hN(3), 6], [cN(3), 4]), 3, 3);
rc('pill', 'pill_xin', 1, mats([hN(3), 8], [hN(2), 6]), 3, 3);
rc('pill', 'pill_wu', 1, mats([hN(4), 6], [cN(4), 4]), 4, 3);
rc('pill', 'pill_soul', 1, mats([hN(4), 6], [cN(4), 4]), 4, 3);
rc('pill', 'beast_food', 5, mats([hN(2), 2], [cN(2), 1]), 2, 1);

// 炼器：src 含 forge 的装备均可锻造。矿为骨，妖丹点灵；帝器以上需混沌精华，道器另需法则碎片与鸿蒙紫气
const FORGE_ORE: Record<Slot, number> = { weapon: 6, armor: 7, robe: 3, accessory: 3, flyer: 6, storage: 3, treasure: 7 };
for (const e of EQUIPS) {
  if (!e.src.includes('forge')) continue;
  const g = e.grade, ore = FORGE_ORE[e.slot];
  rc('forge', e.id, 1, mats(
    [oN(g), ore], [cN(g), e.slot === 'treasure' ? 3 : 2],
    [hN(g), e.slot === 'robe' ? 5 : 0],
    g > 1 ? [oN(g - 1), 3] : [oN(1), 0],
    ['chaos', g >= 10 ? 30 : g >= 9 ? 2 : 0], ['tr_ziqi', g >= 10 ? 2 : 0], ['shard', g >= 10 ? 5 : e.natal && g >= 5 ? 1 : 0],
  ), g, 3, { isEquip: true, ...(e.id === 'sword1' ? { basic: true } : {}) });
}
// 阵盘
for (const it of ITEMS) {
  if (it.cat !== 'array') continue;
  const g = it.grade;
  rc('array', it.id, 1, mats([oN(g), 4], [cN(g), 2], g >= 8 ? ['xianjing_ore', 1] : ['lingshi_ore', g * 2]), g, 2);
}
// 符箓：灵草制纸，妖丹研墨
for (const it of ITEMS) {
  if (it.cat !== 'talisman') continue;
  const g = it.grade;
  rc('talisman', it.id, 3, mats([hN(g), 1], [cN(g), 1]), g, 0.5, it.id === 'tali_fire1' ? { basic: true } : {});
}
export const RECIPES: RecipeDef[] = recipes;
export const RECIPE: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map(r => [r.id, r]));

// ───────────────────────── 妖兽 ─────────────────────────
const bs = (name: string, kind: SkillDef['kind'], elem: DmgElem, power: number, fx: string, target: SkillDef['target'], cd: number, extra: Partial<SkillDef> = {}) => (
  { name, skill: { power, mp: 0.1, cd, target, kind, elem, fx, ...extra } as SkillDef }
);
export const BEASTS: BeastDef[] = [
  {
    id: 'wolf', name: '妖狼', elem: 'wind', art: 'beast_wolf', bossArt: 'boss_wolf', hp: 0.9, atk: 1.1, def: 0.85, spd: 1.25,
    skills: [
      bs('撕咬', 'dmg', 'phys', 1.5, 'slash', 'one', 2, st('bleed', 0.4, 2, 0.2)),
      bs('啸月', 'buff', 'wind', 0, 'wind', 'self', 5, st('fury', 1, 3, 0.25)),
      bs('风刃连爪', 'dmg', 'wind', 0.8, 'wind', 'one', 3, { hits: 3 }),
    ],
    loot: 'beast', desc: '成群出没的狼妖，速度快、攻势凶，落单时并不难缠。', lvMin: 0, lvMax: 110, tamable: true,
  },
  {
    id: 'snake', name: '灵蛇', elem: 'wood', art: 'beast_snake', bossArt: 'boss_snake', hp: 0.85, atk: 1.15, def: 0.8, spd: 1.1,
    skills: [
      bs('毒牙', 'dmg', 'wood', 1.3, 'poison', 'one', 2, st('poison', 0.7, 3, 0.25)),
      bs('缠绞', 'dmg', 'phys', 1.1, 'slash', 'one', 3, st('slow', 0.6, 2)),
      bs('毒雾', 'debuff', 'wood', 0.5, 'poison', 'all', 4, st('poison', 0.6, 3, 0.2)),
    ],
    loot: 'beast', desc: '潜伏草泽的毒蛇，毒性随修为水涨船高，务必备好解毒手段。', lvMin: 1, lvMax: 110, tamable: true,
  },
  {
    id: 'ape', name: '山魈', elem: 'earth', art: 'beast_ape', bossArt: 'boss_ape', hp: 1.15, atk: 1.2, def: 1, spd: 0.9,
    skills: [
      bs('重拳', 'dmg', 'phys', 1.7, 'quake', 'one', 2),
      bs('裂地', 'dmg', 'earth', 1.1, 'quake', 'all', 4, st('stun', 0.2, 1)),
      bs('狂怒', 'buff', 'phys', 0, 'wave', 'self', 5, st('fury', 1, 3, 0.35)),
    ],
    loot: 'beast', desc: '力大无穷的猿类妖兽，被激怒后拳势更重。', lvMin: 3, lvMax: 110, tamable: true,
  },
  {
    id: 'bird', name: '灵禽', elem: 'fire', art: 'beast_bird', bossArt: 'boss_bird', hp: 0.8, atk: 1.1, def: 0.75, spd: 1.4,
    skills: [
      bs('俯冲啄击', 'dmg', 'phys', 1.5, 'slash', 'one', 2, { pierce: 0.2 }),
      bs('烈羽', 'dmg', 'fire', 1, 'flame', 'all', 3, st('burn', 0.4, 2, 0.25)),
      bs('振翅', 'buff', 'wind', 0, 'wind', 'self', 5, st('evade', 1, 2, 0.3)),
    ],
    loot: 'beast', desc: '盘旋高空的猛禽，身法极快，皮薄而难以命中。', lvMin: 5, lvMax: 110, tamable: true,
  },
  {
    id: 'turtle', name: '玄龟', elem: 'water', art: 'beast_turtle', bossArt: 'boss_turtle', hp: 1.4, atk: 0.8, def: 1.5, spd: 0.6,
    skills: [
      bs('水箭', 'dmg', 'water', 1.3, 'bolt', 'one', 2),
      bs('缩壳', 'shield', 'water', 2, 'shield', 'self', 4, st('shield', 1, 3)),
      bs('怒涛', 'dmg', 'water', 1, 'wave', 'all', 4, st('slow', 0.4, 2)),
    ],
    loot: 'beast', desc: '背负玄甲的水族，行动迟缓却极难击破，适合久战之人磨练。', lvMin: 9, lvMax: 110, tamable: true,
  },
  {
    id: 'golem', name: '石灵', elem: 'metal', art: 'beast_golem', bossArt: 'boss_golem', hp: 1.3, atk: 1.05, def: 1.35, spd: 0.65,
    skills: [
      bs('岩拳', 'dmg', 'earth', 1.6, 'quake', 'one', 2, st('stun', 0.2, 1)),
      bs('金石之躯', 'buff', 'metal', 0, 'shield', 'self', 5, st('reflect', 1, 3, 0.2)),
      bs('崩山', 'dmg', 'earth', 1.2, 'quake', 'all', 4),
    ],
    loot: 'beast', desc: '矿脉灵气所化的傀儡精怪，不畏毒与神魂之术，体内常孕育灵矿。', lvMin: 13, lvMax: 110,
  },
  {
    id: 'ghost', name: '幽魂', elem: 'dark', art: 'beast_ghost', bossArt: 'boss_ghost', hp: 0.75, atk: 1.25, def: 0.7, spd: 1.15,
    skills: [
      bs('噬魂', 'dmg', 'soul', 1.4, 'soul', 'one', 2, { pierce: 0.3 }),
      bs('鬼啸', 'debuff', 'dark', 0.6, 'dark', 'all', 4, st('fear', 0.4, 2)),
      bs('阴火', 'dmg', 'dark', 1.1, 'dark', 'one', 3, st('weak', 0.6, 3, 0.2)),
    ],
    loot: 'beast', desc: '古战场与陵墓中游荡的怨灵，直伤神魂，寻常护甲形同虚设。', lvMin: 17, lvMax: 110, tamable: true,
  },
  {
    id: 'dragon', name: '蛟龙', elem: 'thunder', art: 'beast_dragon', bossArt: 'boss_dragon', hp: 1.3, atk: 1.3, def: 1.2, spd: 1.1,
    skills: [
      bs('龙息', 'dmg', 'fire', 1.3, 'flame', 'all', 3, st('burn', 0.5, 2, 0.3)),
      bs('雷霆龙爪', 'dmg', 'thunder', 2, 'thunder', 'one', 2, { pierce: 0.2 }),
      bs('龙威', 'debuff', 'soul', 0, 'wave', 'all', 5, st('fear', 0.5, 2)),
    ],
    loot: 'beast', desc: '身具龙血的霸主级妖兽，攻防俱强，周身皆是至宝。', lvMin: 25, lvMax: 110, tamable: true,
  },
];
export const BEAST: Record<string, BeastDef> = Object.fromEntries(BEASTS.map(b => [b.id, b]));

/** 妖兽名号的境界档位：凡 / 炼气筑基 / 金丹元婴 / 化神~合体 / 大乘渡劫 / 人仙~真仙 / 玄仙~大罗 / 至高 */
export const beastBand = (lv: number): number => {
  const { realm } = fromLv(lv);
  return realm <= 3 ? 0 : realm <= 5 ? 1 : realm <= 7 ? 2 : realm <= 10 ? 3 : realm <= 12 ? 4 : realm <= 16 ? 5 : realm <= 20 ? 6 : 7;
};
const BEAST_NAMES: Record<string, { n: string[]; b: string[] }> = {
  wolf: { n: ['灰狼', '风狼', '银月狼', '啸月妖狼', '裂风魔狼', '天狼', '噬星天狼', '太古荒狼'], b: ['狼王', '风狼王', '银月狼王', '啸月狼皇', '裂风狼尊', '天狼王', '噬星狼帝', '荒狼始祖'] },
  snake: { n: ['草蛇', '青鳞蛇', '碧磷蟒', '吞云巨蟒', '九幽冥蟒', '腾蛇', '相柳遗种', '太古巴蛇'], b: ['蛇王', '青鳞蛇王', '碧磷蟒王', '吞云蟒皇', '九幽蟒尊', '腾蛇王', '九首蛇帝', '巴蛇始祖'] },
  ape: { n: ['山猴', '铁臂猿', '裂石魔猿', '通臂灵猿', '撼山巨猿', '六耳仙猿', '搬山神猿', '太古战猿'], b: ['猴王', '铁臂猿王', '裂石猿王', '通臂猿皇', '撼山猿尊', '仙猿王', '搬山猿帝', '战猿始祖'] },
  bird: { n: ['山鹰', '火翎雀', '赤焰隼', '青鸾', '金翅大鹏', '九天仙鹤', '焚天火凤', '太古鲲鹏'], b: ['鹰王', '火翎雀王', '赤焰隼王', '青鸾皇', '大鹏尊', '仙鹤王', '火凤帝', '鲲鹏始祖'] },
  turtle: { n: ['河龟', '铁甲龟', '玄水龟', '负岳灵龟', '镇海玄龟', '玄武遗种', '驮天神龟', '太古玄武'], b: ['龟王', '铁甲龟王', '玄水龟王', '负岳龟皇', '镇海龟尊', '玄武王', '驮天龟帝', '玄武始祖'] },
  golem: { n: ['顽石怪', '青岩傀', '铁晶石灵', '紫金石魔', '镇岳石将', '仙金傀儡', '星核巨灵', '太古石神'], b: ['石怪头领', '青岩傀王', '铁晶灵王', '紫金魔皇', '镇岳石尊', '仙金傀王', '星核灵帝', '石神始祖'] },
  ghost: { n: ['游魂', '怨灵', '厉鬼', '摄魂鬼将', '幽冥鬼王', '黄泉仙魅', '九幽魔灵', '太古冥神'], b: ['孤魂首', '怨灵王', '厉鬼王', '摄魂鬼皇', '幽冥鬼尊', '黄泉魅王', '九幽灵帝', '冥神始祖'] },
  dragon: { n: ['水蟒', '独角蛟', '墨鳞蛟龙', '雷蛟', '覆海蛟龙', '青龙遗种', '九霄应龙', '太古祖龙'], b: ['蟒王', '独角蛟王', '墨鳞蛟王', '雷蛟皇', '覆海龙尊', '青龙王', '应龙帝', '祖龙'] },
};
/** 同一套立绘在不同境界的名号：普通 / 精英（异种）/ 首领 */
export function beastName(id: string, lv: number, rank: 'normal' | 'elite' | 'boss'): string {
  const t = BEAST_NAMES[id], band = beastBand(lv);
  if (!t) return BEAST[id]?.name ?? '妖兽';
  if (rank === 'boss') return t.b[band];
  return rank === 'elite' ? '异种' + t.n[band] : t.n[band];
}

// ───────────────────────── 辅助函数 ─────────────────────────
export const itemName = (id: string): string => ITEM[id]?.name ?? EQUIP[id]?.name ?? id;
export const itemsByCat = (cat: ItemCat): ItemDef[] => ITEMS.filter(i => i.cat === cat);
/** 进入某大境界所用的突破丹（没有则 undefined） */
export const pillForBreak = (realm: number): ItemDef | undefined => ITEMS.find(i => i.breakRealm === realm);

/** 装备最终属性：见文件头部约定 */
export function equipStats(def: EquipDef, q: number, lv: number, refine: number): { atk: number; def: number; hp: number; spd: number; mods: Mods } {
  const qq = Math.max(0, q || 0), l = Math.max(0, lv || 0), rf = Math.max(0, refine || 0);
  const base = powerAt(gradeRealm(def.grade), 0);
  const mult = (1 + 0.12 * qq) * (1 + 0.06 * l) * (1 + 0.04 * rf);
  const v = (frac: number | undefined) => (frac ? Math.max(1, Math.round(frac * base * mult)) : 0);
  return { atk: v(def.atk), def: v(def.def), hp: v(def.hp), spd: v(def.spd), mods: scaleMods(def.mods, 1 + 0.05 * qq + 0.02 * rf) };
}
/** 装备基础价格（未计强化与词条） */
export function equipPrice(def: EquipDef, q: number): number {
  const qi = Math.max(0, Math.min(4, Math.round(q || 0)));
  return nice(gradeValue(def.grade) * EQUIP_SLOT_FRAC[def.slot] * QUALITY_PRICE[qi]);
}
/** 词条池：[属性, 1 品基准值, 最低品阶] */
const AFFIX_POOL: [keyof Mods, number, number][] = [
  ['hpPct', 0.05, 1], ['mpPct', 0.05, 1], ['atkPct', 0.04, 1], ['defPct', 0.04, 1], ['spdPct', 0.03, 1], ['sensePct', 0.05, 2],
  ['crit', 0.02, 1], ['dodge', 0.02, 1], ['hit', 0.03, 1], ['critDmg', 0.08, 1], ['cultPct', 0.03, 2], ['breakPct', 0.01, 3],
  ['insightPct', 0.04, 3], ['allRes', 0.03, 2], ['lootPct', 0.03, 1], ['tribPct', 0.03, 4], ['craftPct', 0.03, 2],
  ['mpRegenPct', 0.06, 1], ['leech', 0.015, 3], ['lawPower', 0.02, 6],
];
/** 随机词条：数量 = 品质（凡品 0 条 … 绝品 4 条），数值 = 基准 ×(1 + 0.1×(品阶−1)) × [0.7, 1.3]，不重复 */
export function randomAffixes(r: R, grade: number, q: number): { k: keyof Mods; v: number }[] {
  const g = Math.max(1, Math.min(10, Math.round(grade || 1))), n = Math.max(0, Math.min(4, Math.round(q || 0)));
  const pool = AFFIX_POOL.filter(a => a[2] <= g);
  const out: { k: keyof Mods; v: number }[] = [];
  for (let i = 0; i < n && pool.length; i++) {
    const [k, base] = pool.splice(Math.floor(rand(r) * pool.length), 1)[0];
    out.push({ k, v: r3(base * (1 + 0.1 * (g - 1)) * (0.7 + 0.6 * rand(r))) });
  }
  return out;
}
