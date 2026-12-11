// KnowledgeBase：直接从游戏数据建立名称索引与说明，新增数据会自动纳入。
// 信息权限：地区、地点、人物、隐藏宗门只在玩家已知时才能被识别；通用的规则与图鉴数据视为公开知识。
import type { GameState } from '../../core/types';
import { ITEMS, EQUIPS, BEASTS, RECIPES, ITEM, EQUIP } from '../../data/items';
import { TECHS, TECH } from '../../data/techniques';
import { REALMS, GRADE_NAMES, EQUIP_GRADE_NAMES } from '../../data/realms';
import { REGIONS, REGION } from '../../data/regions';
import { SECTS, SECT } from '../../data/sects';
import { ROOTS, PHYSIQUES, TALENTS, PATHS, LAWS, TRIBS, ATTR_NAMES, ATTR_DESC } from '../../data/traits';
import { SITE_KIND } from '../../data/sites';
import { regionMap, siteKnown, siteName, psites, type Site } from '../sites';
import { knows } from './analyze';

export type EntType = 'item' | 'equip' | 'tech' | 'realm' | 'region' | 'site' | 'sect' | 'npc' | 'beast' | 'root' | 'physique' | 'talent' | 'path' | 'law' | 'trib' | 'term' | 'attr' | 'sitekind';
export interface Ent { type: EntType; id: string; name: string; pos: number; len: number }

/** 规则术语：解释取自游戏机制（与引擎实现一致） */
export const TERMS: Record<string, string> = {
  修为: '修炼积累的修为值。每个小境界需要一定修为，圆满后才能突破。修炼效率受灵根、功法、灵气、悟性、天时地利与丹药影响。',
  突破: '修为圆满后可尝试突破。小境界较容易；大境界成功率受基础成功率、瓶颈感悟、道基、心境、悟性、气运、心魔、伤势、突破丹与灵气环境影响，部分大境界还有天劫。',
  瓶颈感悟: '冲击大境界前积累的感悟（0–100%）。感悟越高，大境界成功率越高。历练、战斗、探索、论道都能增加感悟。',
  感悟: '冲击大境界前积累的瓶颈感悟（0–100%）。历练、战斗、探索、论道与悟道丹都能增加。',
  道基: '根基稳固程度（0–120）。道基每高于 60 一点，突破成功率略增；突破失败会损伤道基，可服固基丹弥补。',
  心境: '心境（0–100），高于 50 时突破更稳。',
  心魔: '心魔（0–100）。会降低突破成功率，过高时可能引发心魔劫。清心丹、静养、佛寺祈福可压制；魔道功法会滋生心魔。',
  丹毒: '服丹积累的丹毒（0–100）。丹毒越高，丹药效果越差。停服一段时间或服用化毒丹可化解。',
  伤势: '伤势（0–100）。伤势会降低战力与突破成功率。静养、续骨丹可治疗。',
  寿元: '每个大境界都有寿元上限，突破大境界会大幅增寿。寿元耗尽即坐化。延寿丹每种一生至多服用 3 枚。',
  神识: '感知范围。神识越强越容易发现隐藏地点与隐藏道路；随境界、神魂属性与功法提升。',
  天劫: '部分大境界突破时降下的劫难，分若干重。可用防御法宝、渡劫阵盘、渡劫丹、疗伤丹与心性抵挡。',
  灵根: '修炼资质。灵根种类越少越专精，纯度越高修炼越快；与灵根属性相合的功法效率最高，不合只有六成。',
  体质: '先天体质，带来独特的机制与限制，可在百科「体质天赋」中查看。',
  天赋: '先天天赋，提供各种加成。',
  灵石: '通用货币。可通过劳作、采集出售、悬赏、宗门任务、炼丹炼器、探索与秘境获得。',
  贡献: '宗门贡献，完成宗门任务、大比与捐献可得，用于晋升、兑换功法与物品。',
  法则: '化神以后的大境界需要累计法则感悟层数才能突破。可在「法则」中选择一条参悟。',
  道途: '修行方向（剑修、丹修、体修……），通过对应的行为积累经验，等级越高加成越多。',
  秘境: '限时开启的瓦片地牢，有宝箱、灵药、首领与传承，关闭后消失。强度越高收获越好，也越危险。',
  洞府: '在灵气充足的地方开辟，可建聚灵阵、灵田、丹房等，长期提升修炼与产出。',
  传闻: '在客栈、酒楼、情报所等处打听的消息，带可信度与时效，可能过时，也可能是有人故意散布的假消息。',
  坊市: '买卖物品、功法与装备的地方，价格随供需、战乱、季节与秘境开启波动。',
  拍卖会: '定期在修仙城池举行，常有突破丹、延寿丹与高阶法宝。',
  悬赏: '在任务堂接取，需要战斗，完成可得灵石。',
  本命法宝: '与修士性命相连的法宝，可随修士成长。',
  熟练度: '功法熟练度（入门→化境），越熟练加成与技能威力越高，可在「参悟」中提升。',
  天时: '季节、天气、昼夜、血月与灵潮会影响修炼：例如雷暴利于雷灵根，雪天利于冰与水，血月增强魔道功法。',
  地利: '所在地点的修炼加成：洞府、聚灵之地、灵气异常区、瀑布、道观等。',
  出行方式: '地区内移动可徒步、骑乘灵兽、御剑（筑基以上）或乘飞舟；越快越省时。',
  声望: '名声，影响宗门、NPC 对宿主的态度。',
  业力: '善恶因果。正道与佛门看重业力，魔门反之。',
};
const TERM_ALIAS: Record<string, string> = { 修炼速度: '修为', 修炼效率: '修为', 成功率: '突破', 渡劫: '天劫', 雷劫: '天劫', 寿命: '寿元', 资质: '灵根', 钱: '灵石', 宗门贡献: '贡献', 天气: '天时', 季节: '天时', 血月: '天时', 灵潮: '天时', 御剑: '出行方式', 飞舟: '出行方式', 情报: '传闻', 消息: '传闻' };

interface IdxRow { name: string; type: EntType; id: string }
let STATIC: IdxRow[] | null = null;
function staticIndex(): IdxRow[] {
  if (STATIC) return STATIC;
  const rows: IdxRow[] = [];
  const push = (name: string, type: EntType, id: string) => { if (name && name.length >= 2) rows.push({ name, type, id }); };
  for (const i of ITEMS) push(i.name, 'item', i.id);
  for (const e of EQUIPS) push(e.name, 'equip', e.id);
  for (const t of TECHS) { push(t.name, 'tech', t.id); push(`《${t.name}》`, 'tech', t.id); }
  REALMS.forEach((r, i) => { push(r.name, 'realm', String(i)); push(r.name + '期', 'realm', String(i)); push(r.name + '境', 'realm', String(i)); });
  for (const b of BEASTS) push(b.name, 'beast', b.id);
  for (const r of ROOTS) { push(r.name + '灵根', 'root', r.id); push(r.name + '系', 'root', r.id); }
  for (const x of PHYSIQUES) push(x.name, 'physique', x.id);
  for (const x of TALENTS) push(x.name, 'talent', x.id);
  for (const x of PATHS) { push(x.name, 'path', x.id); }
  for (const x of LAWS) { push(x.name, 'law', x.id); push(x.name.replace('法则', '之道'), 'law', x.id); }
  for (const x of TRIBS) push(x.name, 'trib', x.id);
  for (const k of Object.keys(TERMS)) push(k, 'term', k);
  for (const [k, v] of Object.entries(TERM_ALIAS)) push(k, 'term', v);
  for (const [k, v] of Object.entries(ATTR_NAMES)) push(v, 'attr', k);
  for (const k of Object.values(SITE_KIND)) push(k.name, 'sitekind', k.id);
  // 长名优先
  rows.sort((a, b) => b.name.length - a.name.length);
  return (STATIC = rows);
}
/** 动态索引：只含玩家已知的地区、地点、人物、宗门 */
function dynIndex(g: GameState): IdxRow[] {
  const rows: IdxRow[] = [], p = g.player;
  for (const r of REGIONS) if (knows(g, r.id)) rows.push({ name: r.name, type: 'region', id: r.id });
  const m = regionMap(g, p.loc); if (m) for (const s of m.sites) if (siteKnown(g, s)) rows.push({ name: siteName(g, s), type: 'site', id: s.id });
  for (const id of psites(g).visited) if (!id.startsWith(p.loc + '#')) { const reg = id.split('#')[0], mm = regionMap(g, reg), s = mm?.sites.find(x => x.id === id); if (s) rows.push({ name: siteName(g, s), type: 'site', id }); }
  for (const s of Object.values(g.world.sects)) { const d = SECT[s.id]; if (d && REGION[d.home]?.hidden && !p.discovered.includes(d.home) && p.sect?.id !== s.id) continue; rows.push({ name: s.name, type: 'sect', id: s.id }); }
  for (const n of Object.values(g.world.npcs)) if (n.known) rows.push({ name: n.name, type: 'npc', id: String(n.id) });
  return rows.filter(r => r.name && r.name.length >= 2).sort((a, b) => b.name.length - a.name.length);
}
/** 从文本中找出实体（最长匹配，互不重叠） */
export function findEntities(g: GameState, text: string): Ent[] {
  const rows = [...dynIndex(g), ...staticIndex()].sort((a, b) => b.name.length - a.name.length);
  const used = new Array(text.length).fill(false), out: Ent[] = [];
  for (const r of rows) {
    let from = 0;
    for (;;) {
      const i = text.indexOf(r.name, from); if (i < 0) break; from = i + 1;
      let free = true; for (let k = i; k < i + r.name.length; k++) if (used[k]) { free = false; break; }
      if (!free) continue;
      for (let k = i; k < i + r.name.length; k++) used[k] = true;
      out.push({ type: r.type, id: r.id, name: r.name.replace(/[《》]/g, ''), pos: i, len: r.name.length });
    }
  }
  return out.sort((a, b) => a.pos - b.pos);
}

// ───────── 资料查询 ─────────
/** 物品来源：说明文字 + 可验证的来源（配方、已知地区的采集表、本地坊市） */
export function itemSources(g: GameState, id: string): string[] {
  const d = ITEM[id] ?? EQUIP[id], out: string[] = []; if (!d) return out;
  const from = (d as { from?: string }).from; if (from) out.push(`常见来源：${from}`);
  const rec = RECIPES.filter(r => r.out === id); if (rec.length) out.push(`可炼制：${rec.map(r => r.name).slice(0, 3).join('、')}`);
  const gather = REGIONS.filter(r => knows(g, r.id) && g.player.discovered.includes(r.id) && r.gather?.some(x => x.item === id)).map(r => r.name); if (gather.length) out.push(`宿主到过的地方中可采集：${gather.slice(0, 4).join('、')}`);
  if ('src' in d && Array.isArray(d.src)) { const s = (d.src as string[]); if (s.includes('shop')) out.push('坊市有售'); if (s.includes('forge')) out.push('可炼器制成'); if (s.includes('drop')) out.push('战斗、秘境掉落'); }
  return out;
}
export function techSources(g: GameState, id: string): string {
  const t = TECH[id]; if (!t) return '';
  const parts = t.src.map(s => s === 'shop' ? '坊市' : s === 'drop' ? '战斗或秘境掉落' : s === 'event' ? '奇遇' : s === 'legacy' ? '上古传承（需机缘）' : s === 'start' ? '出身自带' : s.startsWith('sect:') ? (() => { const sid = s.slice(5), sd = SECT[sid]; return sd && (!REGION[sd.home]?.hidden || g.player.discovered.includes(sd.home)) ? `${sd.name}藏经阁` : '某宗门藏经阁'; })() : '');
  return [...new Set(parts.filter(Boolean))].join('、') || '机缘所得';
}
export const gradeLabel = (grade: number, equip = false) => (equip ? EQUIP_GRADE_NAMES : GRADE_NAMES)[grade] ?? `${grade}阶`;
export function siteOf(g: GameState, id: string): Site | undefined { const reg = id.split('#')[0]; return regionMap(g, reg)?.sites.find(s => s.id === id); }
export { ITEM, EQUIP, TECH, REALMS, REGION, SECT, SECTS, ATTR_DESC };
