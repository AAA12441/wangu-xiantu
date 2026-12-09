// 宗门与势力定义。藏经阁功法由功法数据中 src 含 `sect:<id>` 的条目决定；宗门视觉主题供像素场景使用。
import type { SectDef } from '../core/types';
import { R } from './realms';
export interface SectTheme { /** 主色 / 辅色（制服、旗帜、屋顶） */ c1: string; c2: string; /** 建筑风格 */ style: 'sword' | 'alchemy' | 'demon' | 'buddha' | 'beast' | 'formation' | 'forge' | 'clan' | 'city' | 'holy'; }
const J = (realmMin: number, realmMax: number, extra: Partial<SectDef['join']> = {}) => ({ realmMin, realmMax, ...extra });
export const SECTS: SectDef[] = [
  { id: 'sanxiu', name: '散修盟', kind: 'alliance', align: 'neutral', world: 0, home: 'yunlan', path: 'spell', emblem: 'sect_0', power: 18, leaderRealm: R.zhuji, desc: '无门无派者抱团取暖的松散联盟。规矩少，庇护也少，胜在来去自由。', join: J(0, 99, { note: '来者不拒，缴纳会费即可。' }) },
  { id: 'luoxia', name: '落霞剑派', kind: 'sword', align: 'righteous', world: 0, home: 'luoxia', elem: 'metal', path: 'sword', emblem: 'sect_1', power: 26, leaderRealm: R.zhuji, desc: '凡人界第一剑派，门规森严，以「剑心通明」为训。', join: J(0, R.lianqi, { attr: 'bone', attrMin: 30, ageMax: 30, note: '根骨尚可、年不过三十。' }) },
  { id: 'baicao', name: '百草谷', kind: 'alchemy', align: 'righteous', world: 0, home: 'baicao', elem: 'wood', path: 'alchemy', emblem: 'sect_2', power: 22, leaderRealm: R.zhuji, desc: '悬壶济世的丹道小宗，谷主一手回春丹名动青岚。', join: J(0, R.lianqi, { attr: 'wu', attrMin: 30, note: '悟性尚可，需通过辨药考核。' }) },
  { id: 'xuesha', name: '血煞门', kind: 'demon', align: 'demonic', world: 0, home: 'xuesha', elem: 'dark', path: 'demon', emblem: 'sect_3', power: 28, leaderRealm: R.zhuji, desc: '以血炼功的魔道门派。入门只看狠不狠，不问出身。', join: J(1, R.zhuji, { note: '需手上沾过血（业力为负），或献上投名状。' }) },
  { id: 'wanbao', name: '万宝商会', kind: 'merchant', align: 'neutral', world: 1, home: 'tianshu', path: 'talisman', emblem: 'sect_4', power: 50, leaderRealm: R.yuanying, desc: '分号遍布诸界的商会，奉行「灵石面前，正魔平等」。', join: J(R.lianqi, 99, { attr: 'luck', attrMin: 35, note: '需缴纳保证金，气运不可太差。' }) },
  { id: 'tianjian', name: '天衍剑宗', kind: 'sword', align: 'righteous', world: 1, home: 'tianjian', elem: 'metal', path: 'sword', emblem: 'sect_1', power: 78, leaderRealm: R.huashen, desc: '玄黄正道魁首，一剑衍万法。历代祖师皆以剑证道。', join: J(R.lianqi, R.jindan, { attr: 'bone', attrMin: 45, ageMax: 60, note: '根骨上佳，通过试剑石考验。' }) },
  { id: 'danding', name: '丹鼎阁', kind: 'alchemy', align: 'righteous', world: 1, home: 'danding', elem: 'fire', path: 'alchemy', emblem: 'sect_2', power: 66, leaderRealm: R.huashen, desc: '垄断高阶丹药的丹道圣地，各大宗门都要让其三分。', join: J(R.lianqi, R.jindan, { attr: 'wu', attrMin: 45, note: '悟性上佳，火或木灵根优先。' }) },
  { id: 'wanshou', name: '万兽山庄', kind: 'beast', align: 'neutral', world: 1, home: 'wanshou', elem: 'wood', path: 'beast', emblem: 'sect_5', power: 58, leaderRealm: R.yuanying, desc: '与妖兽结契的御兽世家，庄主座下有一头化形大妖。', join: J(R.lianqi, R.jindan, { attr: 'heart', attrMin: 40, note: '心性沉稳，能得灵兽亲近。' }) },
  { id: 'xuanji', name: '玄机阵宗', kind: 'formation', align: 'righteous', world: 1, home: 'xuanji', elem: 'earth', path: 'formation', emblem: 'sect_6', power: 60, leaderRealm: R.yuanying, desc: '以阵入道，一座护宗大阵挡下过三次魔道入侵。', join: J(R.lianqi, R.jindan, { attr: 'soul', attrMin: 45, note: '神魂强韧，精于推演。' }) },
  { id: 'jinchan', name: '金蝉寺', kind: 'buddha', align: 'righteous', world: 1, home: 'jinchan', elem: 'light', path: 'buddha', emblem: 'sect_7', power: 62, leaderRealm: R.huashen, desc: '千年古刹，修的是心，度的是劫。心魔深重者可来此求一线清明。', join: J(0, R.yuanying, { attr: 'heart', attrMin: 50, note: '心性坚定，业力不为负。' }) },
  { id: 'tiangong', name: '天工坊', kind: 'forge', align: 'neutral', world: 1, home: 'tiangong', elem: 'fire', path: 'forge', emblem: 'sect_6', power: 55, leaderRealm: R.yuanying, desc: '匠人立城，器成天工。不擅争斗，却无人敢惹——谁都有求于他们。', join: J(R.lianqi, R.jindan, { attr: 'bone', attrMin: 40, note: '臂力过人，耐得住炉火。' }) },
  { id: 'youming', name: '幽冥殿', kind: 'demon', align: 'demonic', world: 1, home: 'youming', elem: 'dark', path: 'soul', emblem: 'sect_3', power: 74, leaderRealm: R.huashen, desc: '魔道第一大派，擅炼魂驱鬼。殿主闭关三百年，无人知其深浅。', join: J(R.lianqi, R.yuanying, { note: '业力为负，或心魔已深。' }) },
  { id: 'luoshi', name: '洛氏古族', kind: 'clan', align: 'neutral', world: 1, home: 'luoshi', elem: 'water', path: 'spell', emblem: 'sect_4', power: 64, leaderRealm: R.huashen, desc: '避世不出的上古世家，血脉中流淌着先祖的传承。只收有缘人为客卿。', join: J(R.zhuji, R.yuanying, { attr: 'luck', attrMin: 55, note: '需寻得祖地，并得族人引荐（气运深厚）。' }) },
  { id: 'taichu', name: '太初圣地', kind: 'holy', align: 'righteous', world: 2, home: 'taichu', elem: 'light', path: 'spell', emblem: 'sect_0', power: 90, leaderRealm: R.dacheng, desc: '灵界人族的脊梁，圣主一言可定一域兴衰。', join: J(R.huashen, R.heti, { attr: 'wu', attrMin: 55, note: '至少领悟一种法则。' }) },
  { id: 'wanmo', name: '万魔渊', kind: 'demon', align: 'demonic', world: 2, home: 'wanmo', elem: 'dark', path: 'demon', emblem: 'sect_3', power: 88, leaderRealm: R.dacheng, desc: '万魔朝宗之地，强者为尊，弱者为食。', join: J(R.huashen, R.heti, { note: '业力为负，从魔渊外围杀到魔殿。' }) },
  { id: 'zixiao', name: '紫霄仙宫', kind: 'holy', align: 'righteous', world: 3, home: 'zixiao', elem: 'thunder', path: 'spell', emblem: 'sect_0', power: 96, leaderRealm: R.jinxian, desc: '执掌仙界雷罚的正统仙宫，宫主为金仙巅峰。', join: J(R.renxian, R.xuanxian, { attr: 'heart', attrMin: 55, note: '飞升仙人，心性过关。' }) },
  { id: 'jiuyou', name: '九幽魔庭', kind: 'demon', align: 'demonic', world: 3, home: 'jiuyou', elem: 'dark', path: 'demon', emblem: 'sect_3', power: 95, leaderRealm: R.jinxian, desc: '魔道在仙界的王庭，魔帝的名讳不可直呼。', join: J(R.renxian, R.xuanxian, { note: '业力为负的魔仙。' }) },
];
export const SECT: Record<string, SectDef> = Object.fromEntries(SECTS.map(s => [s.id, s]));
export const SECT_THEME: Record<string, SectTheme> = {
  sanxiu: { c1: '#6b4a30', c2: '#c9a26b', style: 'city' }, luoxia: { c1: '#4a7ab8', c2: '#e9e4d4', style: 'sword' }, baicao: { c1: '#2f6a46', c2: '#c9a961', style: 'alchemy' }, xuesha: { c1: '#7a2a22', c2: '#1a1428', style: 'demon' },
  wanbao: { c1: '#8a7340', c2: '#7a2a22', style: 'city' }, tianjian: { c1: '#7fb4ec', c2: '#fbf8ef', style: 'sword' }, danding: { c1: '#b3402f', c2: '#c9a961', style: 'alchemy' }, wanshou: { c1: '#4f9a5a', c2: '#6b4a30', style: 'beast' },
  xuanji: { c1: '#4a3a6a', c2: '#7fe0d0', style: 'formation' }, jinchan: { c1: '#c9a961', c2: '#b3402f', style: 'buddha' }, tiangong: { c1: '#70787e', c2: '#e0624f', style: 'forge' }, youming: { c1: '#2a2140', c2: '#7d6bb3', style: 'demon' },
  luoshi: { c1: '#2c4a7a', c2: '#b8b4a6', style: 'clan' }, taichu: { c1: '#e9e4d4', c2: '#c9a961', style: 'holy' }, wanmo: { c1: '#4a1018', c2: '#2a2140', style: 'demon' }, zixiao: { c1: '#7d6bb3', c2: '#f3dc9a', style: 'holy' }, jiuyou: { c1: '#24080c', c2: '#b3402f', style: 'demon' },
};
export const SECT_KIND_NAMES: Record<SectDef['kind'], string> = { sword: '剑道宗门', alchemy: '丹道宗门', beast: '御兽宗门', formation: '阵法宗门', demon: '魔道宗门', clan: '隐世家族', alliance: '散修联盟', holy: '上古圣地', buddha: '佛门', body: '体修宗门', talisman: '符道宗门', forge: '炼器宗门', soul: '魂修宗门', merchant: '商会' };
export const SECT_BUILDINGS: { id: import('../core/types').SectBuilding; name: string; desc: string; max: number }[] = [
  { id: 'library', name: '藏经阁', desc: '提升弟子功法水平与培养效率，解锁更高阶功法推演。', max: 9 },
  { id: 'alchemy', name: '炼丹房', desc: '每月产出丹药，降低弟子突破失败率。', max: 9 },
  { id: 'forge', name: '炼器阁', desc: '每月产出法器，提升宗门战力。', max: 9 },
  { id: 'dorm', name: '弟子宿舍', desc: '提高弟子人数上限。', max: 9 },
  { id: 'garden', name: '灵药园', desc: '每月产出灵草，供炼丹房与出售。', max: 9 },
  { id: 'mine', name: '灵石矿场', desc: '每月产出灵石，是宗门的主要收入。', max: 9 },
  { id: 'qi', name: '聚灵阵', desc: '提升全宗修炼速度。', max: 9 },
  { id: 'ward', name: '护宗大阵', desc: '战争中提供防御，降低被攻破的风险。', max: 9 },
  { id: 'arena', name: '演武场', desc: '提升弟子实战能力与大比成绩。', max: 9 },
  { id: 'beast', name: '灵兽园', desc: '豢养护宗灵兽，提升战力。', max: 9 },
  { id: 'vault', name: '宗门宝库', desc: '提高财富储备上限，减少战败损失。', max: 9 },
];
