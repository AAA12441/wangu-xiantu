// 灵根、特殊体质、天赋、出身、修炼道路、天地法则、天劫。
import type { RootDef, PhysiqueDef, TalentDef, BackgroundDef, LawDef, TribDef, PathDef, Elem, DmgElem, AttrKey, PathId, LawId } from '../core/types';

export const ROOTS: RootDef[] = [
  { id: 'metal', name: '金', color: '#f3dc9a', desc: '锋锐肃杀，攻伐第一。', strongTo: ['wood'], weakTo: ['fire'], rare: 0 },
  { id: 'wood', name: '木', color: '#8fd68a', desc: '生生不息，擅疗伤与炼丹。', strongTo: ['earth'], weakTo: ['metal'], rare: 0 },
  { id: 'water', name: '水', color: '#7fb4ec', desc: '至柔善变，灵力绵长。', strongTo: ['fire'], weakTo: ['earth'], rare: 0 },
  { id: 'fire', name: '火', color: '#e0624f', desc: '暴烈炽盛，擅爆发与炼器炼丹。', strongTo: ['metal'], weakTo: ['water'], rare: 0 },
  { id: 'earth', name: '土', color: '#c9a26b', desc: '厚重沉稳，防御无双。', strongTo: ['water'], weakTo: ['wood'], rare: 0 },
  { id: 'wind', name: '风', color: '#c4f4ea', desc: '变异灵根。迅捷无形，身法卓绝。', strongTo: ['earth'], weakTo: ['fire'], rare: 1 },
  { id: 'thunder', name: '雷', color: '#b58cff', desc: '变异灵根。天威煌煌，克制阴邪。', strongTo: ['dark', 'water'], weakTo: ['earth'], rare: 1 },
  { id: 'ice', name: '冰', color: '#cfe6ff', desc: '变异灵根。冰封万物，擅控制。', strongTo: ['wind', 'wood'], weakTo: ['fire'], rare: 1 },
  { id: 'light', name: '光', color: '#fff6d8', desc: '稀有灵根。净化心魔，克制黑暗。', strongTo: ['dark'], weakTo: ['dark'], rare: 2 },
  { id: 'dark', name: '暗', color: '#7d6bb3', desc: '稀有灵根。侵蚀吞噬，诡秘莫测。', strongTo: ['light'], weakTo: ['light', 'thunder'], rare: 2 },
  { id: 'space', name: '空间', color: '#7fe0d0', desc: '至尊灵根。咫尺天涯，万法难及其身。', strongTo: [], weakTo: ['time'], rare: 3 },
  { id: 'time', name: '时间', color: '#ead2a2', desc: '至尊灵根。光阴为刃，寿元为薪。', strongTo: ['space'], weakTo: [], rare: 3 },
];
export const ROOT: Record<Elem, RootDef> = Object.fromEntries(ROOTS.map(r => [r.id, r])) as Record<Elem, RootDef>;
export const ELEM_NAMES: Record<DmgElem, string> = { metal: '金', wood: '木', water: '水', fire: '火', earth: '土', wind: '风', thunder: '雷', ice: '冰', light: '光', dark: '暗', space: '空间', time: '时间', phys: '物理', soul: '神魂', chaos: '混沌' };
export const ELEM_COLORS: Record<DmgElem, string> = { ...Object.fromEntries(ROOTS.map(r => [r.id, r.color])), phys: '#d4dade', soul: '#e2d2ff', chaos: '#ff9a6a' } as Record<DmgElem, string>;
/** 属性克制：返回 1（克制）/ -1（被克）/ 0 */
export function elemAdv(a: DmgElem, d: DmgElem | undefined): number {
  if (!d || a === d) return 0;
  if (a === 'chaos') return d === 'chaos' ? 0 : 1;
  const ra = ROOT[a as Elem], rd = ROOT[d as Elem];
  if (ra && ra.strongTo.includes(d as Elem)) return 1;
  if (ra && ra.weakTo.includes(d as Elem)) return -1;
  if (rd && rd.weakTo.includes(a as Elem)) return 1;
  return 0;
}
/** 灵根品级名称 */
export function rootTitle(roots: { elem: Elem; purity: number }[]): string {
  if (!roots.length) return '无灵根';
  const n = roots.length, top = roots[0];
  if (n === 1) return (top.purity >= 90 ? '天' : '单') + ROOT[top.elem].name + '灵根';
  return ['', '', '双灵根', '三灵根', '四灵根', '五灵根'][Math.min(5, n)] + (n >= 4 ? '（杂）' : '');
}

export const PHYSIQUES: PhysiqueDef[] = [
  { id: 'fan', name: '凡体', rarity: 1, desc: '芸芸众生的寻常体魄。', mech: '无特殊之处，也无任何桎梏。', limit: '无。', mods: {} },
  { id: 'jianti', name: '强健之躯', rarity: 2, desc: '天生气血旺盛，少病少灾。', mech: '伤势恢复速度 +50%。', limit: '无。', mods: { hpPct: 0.1, lifespan: 5 } },
  { id: 'lingmin', name: '灵慧之体', rarity: 2, desc: '耳聪目明，灵觉敏锐。', mech: '参悟功法速度 +30%。', limit: '气血偏弱。', mods: { sensePct: 0.15, hpPct: -0.05 } },
  { id: 'daoti', name: '先天道体', rarity: 5, desc: '生而近道，天地灵气自行入体。', mech: '修炼不受地点灵气下限约束（按至少 1.5 倍灵气计），突破瓶颈所需感悟减少 30%。', limit: '天妒之：每次大境界突破的天劫威力 +25%。', mods: { cultPct: 0.3, insightPct: 0.3 } },
  { id: 'jiuyou', name: '九幽冥体', rarity: 4, desc: '体内自生九幽阴气，生人勿近。', mech: '夜晚与阴煞之地（魔道领地、古战场、陵墓）修炼速度翻倍；击杀敌人可吞噬其残魂恢复神识与生命。', limit: '阴气蚀体：寿元 -15%，在阳气旺盛的佛门与正道山门修炼速度减半。', mods: { lifespan: 0, sensePct: 0.2, res: { dark: 0.3, light: -0.2 } }, elem: 'dark' },
  { id: 'taiyin', name: '太阴灵体', rarity: 4, desc: '月华凝成的清冷灵体。', mech: '水、冰属性功法威力 +35%；每月望日（十五）修炼收益 ×3；极适合作为双修道侣。', limit: '火属性功法无法修至大成。', mods: { mpPct: 0.25, elemDmg: { water: 0.35, ice: 0.35 }, res: { fire: -0.15 } }, elem: 'ice' },
  { id: 'taiyang', name: '太阳灵体', rarity: 4, desc: '体内似有一轮大日。', mech: '火、雷、光属性功法威力 +35%；战斗中每回合灼烧近身之敌；炼丹炼器时相当于自带上品灵火。', limit: '修炼消耗巨大：丹药效果 -20%；水、冰属性功法无法修至大成。', mods: { atkPct: 0.15, elemDmg: { fire: 0.35, thunder: 0.2, light: 0.35 }, craftPct: 0.1, res: { water: -0.15 } }, elem: 'fire' },
  { id: 'wanfa', name: '万法灵体', rarity: 4, desc: '诸般法术一学就会。', mech: '可修习任意属性功法而不受灵根限制，功法熟练度获取 +60%，技能栏位 +1。', limit: '博而不精：单一属性伤害加成减半，主修功法的修炼倍率 -10%。', mods: { mpPct: 0.2 } },
  { id: 'bumie', name: '不灭战体', rarity: 4, desc: '为战而生，越战越强。', mech: '战斗中生命低于 30% 时攻击 +50%；每场战斗一次濒死时保留 1 点生命；从战斗中获得的感悟 ×2。', limit: '静修无益：打坐修炼速度 -25%，需要以战养战。', mods: { hpPct: 0.35, defPct: 0.15, cultPct: -0.25 } },
  { id: 'hundun', name: '混沌灵体', rarity: 5, desc: '万中无一的混沌之体，包容万道。', mech: '前期与废体无异（筑基前修炼速度 -50%）；每突破一个大境界，全属性永久 +6%；可领悟混沌法则而无须前置。', limit: '所需修为 +60%，突破丹药对其无效。', mods: { allRes: 0.1 }, },
  { id: 'xukong', name: '虚空神体', rarity: 5, desc: '身融虚空，行踪无迹。', mech: '赶路时间减半，战斗逃跑必定成功，闪避 +15%；化神后可直接领悟空间法则第一层。', limit: '肉身孱弱：生命 -20%，体修道路无法入门。', mods: { dodge: 0.15, spdPct: 0.2, hpPct: -0.2 }, elem: 'space' },
  { id: 'tunling', name: '吞灵魔体', rarity: 4, desc: '可吞噬他人灵力化为己用的魔体。', mech: '击杀修士可吞噬其部分修为（越阶更多），妖丹可直接吞服炼化。', limit: '每次吞噬增加心魔；心魔超过 60 后可能失控；正道宗门一旦察觉便会除名并通缉。', mods: { leech: 0.12, atkPct: 0.1 }, elem: 'dark' },
  { id: 'lunhui', name: '轮回道体', rarity: 5, desc: '带着前世的烙印而来。', mech: '死亡时无论何种模式都可转世一次并保留一半境界感悟；初始便拥有一门前世功法的残缺记忆；领悟轮回法则速度 ×2。', limit: '宿命纠缠：前世因果会找上门来（更多因果事件，好坏参半）。', mods: { insightPct: 0.2, sensePct: 0.2 } },
  { id: 'jianxin', name: '天生剑心', rarity: 3, desc: '与剑有缘，人剑相通。', mech: '剑系功法熟练度获取 +50%，剑修道路每级加成翻倍。', limit: '弃剑不用时战力大减（非剑类武器攻击 -15%）。', mods: { crit: 0.08, elemDmg: { metal: 0.15 } }, elem: 'metal' },
  { id: 'yaoling', name: '药灵之体', rarity: 3, desc: '百草见之亲近，丹毒不侵。', mech: '丹毒累积减半，炼丹成功率 +15%，采集灵草数量 +50%。', limit: '体内药性招妖兽觊觎：野外遭遇妖兽概率上升。', mods: { craftPct: 0.15, res: { wood: 0.2 } }, elem: 'wood' },
  { id: 'leiling', name: '雷劫之体', rarity: 3, desc: '出生时天降雷霆而不死。', mech: '雷劫伤害 -30%，渡过雷劫后额外获得淬体收益；雷属性抗性极高。', limit: '心魔劫威力 +20%。', mods: { tribPct: 0.3, res: { thunder: 0.5 } }, elem: 'thunder' },
  { id: 'feiti', name: '绝脉废体', rarity: 1, desc: '经脉闭塞，被断言终生无缘仙途。', mech: '修炼速度 -40%。但每次大境界突破成功，经脉拓宽，修炼惩罚减少 10%，并永久 +3 心性；若能走到金丹，将蜕变为「逆命之体」（修炼 +20%，突破 +5%）。', limit: '前期举步维艰。', mods: { cultPct: -0.4 } },
];
export const PHYSIQUE: Record<string, PhysiqueDef> = Object.fromEntries(PHYSIQUES.map(p => [p.id, p]));

export const TALENTS: TalentDef[] = [
  { id: 'guomu', name: '过目不忘', rarity: 2, desc: '功法参悟速度 +25%。', attrs: { wu: 6 } },
  { id: 'fuyuan', name: '福缘深厚', rarity: 3, desc: '奇遇更多，结果更好。', attrs: { luck: 12 } },
  { id: 'jianren', name: '坚韧不拔', rarity: 2, desc: '突破失败的损失减半。', attrs: { heart: 8 } },
  { id: 'tianshengshenli', name: '天生神力', rarity: 2, desc: '攻击 +10%，体修入门更快。', mods: { atkPct: 0.1 }, attrs: { bone: 6 } },
  { id: 'shenhun', name: '神魂天成', rarity: 3, desc: '神识 +25%，抗心魔。', mods: { sensePct: 0.25 }, attrs: { soul: 10 } },
  { id: 'changshou', name: '长寿之相', rarity: 2, desc: '寿元 +20 年。', mods: { lifespan: 20 } },
  { id: 'danxin', name: '丹心妙手', rarity: 2, desc: '炼丹成功率 +10%，丹药品质更高。', mods: { craftPct: 0.1 } },
  { id: 'shangdao', name: '商道奇才', rarity: 2, desc: '买入价 -10%，卖出价 +10%。' },
  { id: 'shaqi', name: '杀伐果断', rarity: 2, desc: '暴击 +6%，但业力更易为负。', mods: { crit: 0.06 } },
  { id: 'qinhe', name: '平易近人', rarity: 1, desc: '好感度增长 +30%。' },
  { id: 'yexing', name: '夜行之瞳', rarity: 1, desc: '探索时更容易发现隐藏地点与宝物。', mods: { lootPct: 0.1 } },
  { id: 'jinghai', name: '静海之心', rarity: 3, desc: '心魔增长 -40%，闭关效率 +10%。', mods: { cultPct: 0.1 }, attrs: { heart: 5 } },
  { id: 'lingzhi', name: '灵植亲和', rarity: 1, desc: '灵田产量 +30%。' },
  { id: 'shouyu', name: '兽语者', rarity: 2, desc: '驯服妖兽成功率 +25%。' },
  { id: 'zhenyan', name: '阵眼天成', rarity: 2, desc: '布阵与破阵成功率 +15%。', mods: { craftPct: 0.05 } },
  { id: 'niming', name: '逆命', rarity: 4, desc: '每次濒死逃生或突破失败后，下一次突破成功率 +8%（可叠加 3 次）。' },
  { id: 'pingfan', name: '平平无奇', rarity: 1, desc: '没有任何特别之处——这本身也许就是一种特别。', attrs: { heart: 3 } },
  // 以下仅能由天命抽取获得（rarity 5）
  { id: 'wuxing', name: '五行亲和', rarity: 5, desc: '天地五行之气乐于亲近。修炼 +8%，全抗性 +5%。', mods: { cultPct: 0.08, allRes: 0.05 } },
  { id: 'tianming', name: '天命之子', rarity: 5, desc: '冥冥中自有天佑。掉落与奇遇收益 +20%，突破 +3%。', mods: { lootPct: 0.2, breakPct: 0.03 }, attrs: { luck: 10 } },
  { id: 'daoxin', name: '先天道心', rarity: 5, desc: '道心天成，不染尘埃。瓶颈感悟 +35%，突破 +5%。', mods: { insightPct: 0.35, breakPct: 0.05 }, attrs: { heart: 10, wu: 4 } },
  { id: 'wangu', name: '万古无双', rarity: 5, desc: '万古以来独此一人。修炼 +30%，突破 +8%，感悟 +20%，寿元 +60 年，五项资质各 +6。', mods: { cultPct: 0.3, breakPct: 0.08, insightPct: 0.2, lifespan: 60 }, attrs: { wu: 6, bone: 6, luck: 6, soul: 6, heart: 6 } },
];
export const TALENT: Record<string, TalentDef> = Object.fromEntries(TALENTS.map(t => [t.id, t]));

export const BACKGROUNDS: BackgroundDef[] = [
  { id: 'farmer', name: '普通农家', desc: '面朝黄土背朝天。身无长物，但吃得了苦。', lingshi: 5, items: { herb1: 3 }, attrs: { bone: 4, heart: 4 }, regions: ['qingshi'] },
  { id: 'merchant', name: '商贾之家', desc: '家境殷实，自幼耳濡目染生意经。', lingshi: 120, items: { pill_qi1: 2 }, attrs: { luck: 3 }, regions: ['yunlan'], flags: { haggle: 1 } },
  { id: 'martial', name: '武道世家', desc: '家传武学，三岁站桩五岁练拳。', lingshi: 30, items: { pill_heal1: 3 }, attrs: { bone: 8 }, regions: ['yunlan', 'qingshi'], flags: { startRealm: 1 }, techs: ['changquan'] },
  { id: 'xiuxian', name: '修仙家族', desc: '没落修仙家族的旁支子弟，家中尚存一部功法。', lingshi: 60, items: { pill_qi1: 3, lingshi_ore: 2 }, attrs: { wu: 4, soul: 3 }, regions: ['yunlan'], techs: ['tunaju'], flags: { knowsCultivation: 1 } },
  { id: 'sect', name: '宗门后裔', desc: '父母是宗门弟子，自幼长在山门脚下。', lingshi: 40, items: { pill_qi1: 2 }, attrs: { wu: 3, bone: 3 }, regions: ['luoxia', 'baicao'], flags: { sectKin: 1, knowsCultivation: 1 }, techs: ['tunaju'] },
  { id: 'orphan', name: '孤儿', desc: '吃百家饭长大，无牵无挂，命硬。', lingshi: 0, items: {}, attrs: { heart: 8, luck: 4 }, regions: ['qingshi', 'yunlan'] },
  { id: 'refugee', name: '流民', desc: '战乱中流离失所，见惯了生死。', lingshi: 2, items: { herb1: 1 }, attrs: { heart: 6, bone: 2, luck: -3 }, regions: ['heifeng', 'qingshi'], flags: { hardened: 1 } },
  { id: 'scholar', name: '书香门第', desc: '饱读诗书，未及弱冠已通晓百家典籍。', lingshi: 40, items: {}, attrs: { wu: 8, bone: -3 }, regions: ['yunlan'] },
  { id: 'hidden', name: '隐世世家', desc: '世代隐居深山的修仙世家嫡系，族中长辈皆是修士，自幼以灵药沐浴。', lingshi: 150, items: { pill_qi2: 3, pill_break4: 1 }, attrs: { wu: 4, soul: 4, bone: 2 }, regions: ['yunlan'], techs: ['tunaju', 'qingshen_shu'], flags: { knowsCultivation: 1 } },
  { id: 'xianmen', name: '仙门遗孤', desc: '覆灭仙门最后的血脉，被老仆护着逃入凡尘，身上带着宗门遗物。', lingshi: 260, items: { pill_qi2: 4, pill_break4: 2, pill_cult1: 2 }, attrs: { wu: 6, soul: 6, bone: 4 }, regions: ['yunlan', 'qingshi'], techs: ['fenglei_jue'], flags: { knowsCultivation: 1 } },
  { id: 'zhexian', name: '谪仙转世', desc: '天上谪仙历劫下凡，生而知之，梦中常见云海仙宫。', lingshi: 120, items: { pill_cult1: 3, pill_break4: 2 }, attrs: { wu: 10, soul: 10, heart: 6 }, regions: ['qingshi', 'yunlan'], techs: ['juling_gong'], flags: { knowsCultivation: 1 } },
];
export const BACKGROUND: Record<string, BackgroundDef> = Object.fromEntries(BACKGROUNDS.map(b => [b.id, b]));
export const ATTR_NAMES: Record<AttrKey, string> = { wu: '悟性', luck: '气运', heart: '心性', bone: '根骨', soul: '神魂' };
export const ATTR_DESC: Record<AttrKey, string> = { wu: '影响修炼速度、功法参悟与突破。', luck: '影响奇遇、掉落与各种随机结果。', heart: '影响心魔抗性、心魔劫与闭关稳定。', bone: '影响生命、攻防与体修潜力。', soul: '影响神识、灵力与神魂秘术。' };

export const PATHS: PathDef[] = [
  { id: 'sword', name: '剑修', desc: '一剑破万法。攻击与暴击冠绝诸道，防御薄弱。', mods: { atkPct: 0.03, crit: 0.006 }, perks: ['剑气：普通攻击附带 15% 金属性伤害', '御剑：赶路时间 -20%', '剑意：暴击无视 25% 防御', '人剑合一：首回合必定先手且暴击', '剑域：全体攻击不衰减'] },
  { id: 'spell', name: '法修', desc: '驾驭五行术法，手段多变，依赖灵力。', mods: { mpPct: 0.04, elemDmg: {} }, perks: ['法术消耗 -10%', '属性克制效果 +10%', '法术有 20% 概率不进入冷却', '双重施法：每场战斗首个法术释放两次', '言出法随：法术无视 30% 抗性'] },
  { id: 'body', name: '体修', desc: '肉身成圣，以力证道。生命与防御极高，修炼需大量资源淬体。', mods: { hpPct: 0.05, defPct: 0.03 }, perks: ['伤势恢复 +50%', '铜皮铁骨：受到的暴击伤害 -30%', '气血如龙：每回合恢复 3% 生命', '金身：每场战斗免疫一次致命伤', '肉身成圣：天劫伤害 -25%'] },
  { id: 'soul', name: '魂修', desc: '修神魂，攻识海。无视护甲，惧怕雷法。', mods: { sensePct: 0.05 }, perks: ['神识探查：战前可见敌人完整信息', '神魂攻击无视防御', '夺魄：击杀后恢复 15% 灵力', '分魂：死亡时可弃一缕分魂逃生（冷却十年）', '神游：可远程查看任意已发现地点的情报'] },
  { id: 'demon', name: '魔修', desc: '损人利己，速成而险。修炼飞快，心魔缠身。', mods: { atkPct: 0.03, leech: 0.01 }, perks: ['杀戮可获得少量修为', '血祭：消耗生命强化下一击', '魔功修炼速度 +20%，心魔增长 +50%', '夺舍：濒死时可尝试夺舍敌人', '万魔朝宗：魔道声望带来额外追随者'] },
  { id: 'alchemy', name: '丹修', desc: '以丹入道。财源广进，人脉通达，不擅争斗。', mods: { craftPct: 0.03 }, perks: ['可炼制二阶丹药', '丹毒累积 -25%', '可炼制四阶丹药，成丹数量 +1', '可炼制六阶丹药，有概率出极品', '丹成九转：可炼制八阶以上仙丹'], craft: true },
  { id: 'forge', name: '器修', desc: '以器入道。法宝在手，越阶而战。', mods: { craftPct: 0.03 }, perks: ['可炼制二阶法器', '强化成功率 +15%', '可炼制四阶法宝，修复费用减半', '可炼制六阶古宝，可为法宝注灵', '器成天工：可炼制八阶以上仙器'], craft: true },
  { id: 'formation', name: '阵修', desc: '以阵入道。准备越充分越强，洞府与宗门因你固若金汤。', mods: { defPct: 0.02, craftPct: 0.02 }, perks: ['可刻制二阶阵盘', '破阵：秘境陷阱伤害减半', '可刻制四阶阵盘，战斗阵法持续 +2 回合', '可刻制六阶阵盘，渡劫阵法效果 +30%', '画地为牢：开战即困敌一回合'], craft: true },
  { id: 'talisman', name: '符修', desc: '以符入道。符箓即战力，灵石即弹药。', mods: { craftPct: 0.03 }, perks: ['可绘制二阶符箓', '战斗中使用符箓不消耗回合（每场一次）', '可绘制四阶符箓，符箓威力 +20%', '可绘制六阶符箓', '万符朝宗：一次祭出三张符箓'], craft: true },
  { id: 'beast', name: '御兽师', desc: '与灵兽并肩。兽强则人强。', mods: { hpPct: 0.02 }, perks: ['可驯服低阶妖兽', '灵兽经验获取 +50%', '可同时携带两只灵兽出战', '灵兽可进阶化形', '万兽之主：妖兽森林中不会被主动攻击'] },
  { id: 'buddha', name: '佛修', desc: '修心修性，金刚护体。克制魔道与阴魂。', mods: { defPct: 0.03, allRes: 0.01 }, perks: ['心魔自然消退 +50%', '对魔道与鬼物伤害 +25%', '金刚不坏：护盾效果 +40%', '渡化：可使部分敌人不战而退', '舍利：死后留下舍利，转世时保留更多'] },
  { id: 'poison', name: '毒修', desc: '杀人于无形。持久战之王，声名不佳。', mods: { atkPct: 0.02 }, perks: ['攻击附带中毒', '百毒不侵：免疫中毒', '毒可叠加三层', '蚀骨：中毒目标防御 -30%', '万毒之体：毒伤无视抗性'] },
  { id: 'dual', name: '双修', desc: '阴阳相济，与道侣共参大道。', mods: { cultPct: 0.02 }, perks: ['与道侣同处一地时修炼 +20%', '双修可缓解心魔', '道侣可协同作战', '同心：一方突破另一方获得感悟', '阴阳合道：突破成功率 +8%'] },
  { id: 'space', name: '空间修士', desc: '咫尺天涯。需空间灵根或领悟空间法则。', mods: { dodge: 0.01, spdPct: 0.02 }, perks: ['缩地成寸：赶路时间 -30%', '储物空间扩大', '空间裂斩无视护盾', '瞬移：已发现地点之间瞬间往返', '开辟小世界所需资源减半'] },
  { id: 'time', name: '时间修士', desc: '光阴为刃。需时间灵根或领悟时间法则。', mods: { spdPct: 0.03 }, perks: ['闭关时寿元流逝 -15%', '战斗首回合额外行动一次', '回溯：每场战斗一次，恢复上回合损失的生命', '时光洞府：洞府内修炼 ×1.5', '一念万年：推演功法无需时间'] },
];
export const PATH: Record<PathId, PathDef> = Object.fromEntries(PATHS.map(p => [p.id, p])) as Record<PathId, PathDef>;
/** 道路经验 → 等级（0–9） */
export const pathLv = (exp: number | undefined) => { let lv = 0, need = 100; let e = exp ?? 0; while (lv < 9 && e >= need) { e -= need; lv++; need = Math.round(need * 2.2); } return lv; };
export const pathNeed = (lv: number) => Math.round(100 * Math.pow(2.2, lv));

export const LAWS: LawDef[] = [
  { id: 'five', name: '五行法则', desc: '金木水火土相生相克之理。', elem: 'earth', mods: { allRes: 0.03, atkPct: 0.02 }, perks: ['五行属性不再被克制', '五行功法修炼倍率 +20%', '五行轮转：攻击自动选取克制属性', '炼丹炼器成功率 +15%', '五行领域：敌方五行伤害减半'] },
  { id: 'sword', name: '剑道法则', desc: '锋锐、斩断、一往无前。', elem: 'metal', mods: { atkPct: 0.04, crit: 0.01 }, perks: ['剑气纵横：普通攻击变为全体', '暴击伤害 +30%', '斩断：攻击可打断敌方蓄力与预警技能', '剑心通明：免疫恐惧与封印', '一剑开天：每场战斗一次必杀（对 Boss 为巨额伤害）'] },
  { id: 'thunder', name: '雷霆法则', desc: '天罚之力，毁灭与新生并存。', elem: 'thunder', mods: { atkPct: 0.03, tribPct: 0.03 }, perks: ['雷法有概率麻痹', '天劫伤害 -15%', '雷霆淬体：渡劫成功后属性额外成长', '可主动引动小天劫淬炼法宝', '掌御雷罚：天劫第一重无效'] },
  { id: 'space', name: '空间法则', desc: '上下四方曰宇。', elem: 'space', mods: { dodge: 0.012, spdPct: 0.02 }, perks: ['赶路时间 -30%', '储物空间无限，可随身携带洞府', '同界已发现地点之间瞬移', '可开辟小世界', '跨界穿行不再需要传送阵'] },
  { id: 'time', name: '时间法则', desc: '古往今来曰宙。', elem: 'time', mods: { spdPct: 0.04 }, perks: ['闭关寿元消耗 -15%', '战斗中技能冷却 -1', '闭关寿元消耗 -30%，洞府内时间流速 ×1.5', '回溯：每十年可逆转一次失败的突破', '时停：每场战斗额外行动两次'] },
  { id: 'life', name: '生死法则', desc: '生之极为死，死之极为生。', elem: 'wood', mods: { hpPct: 0.05, lifespan: 0 }, perks: ['伤势恢复 ×2，寿元 +5%', '每回合恢复 4% 生命', '向死而生：每百年可免死一次', '可为他人续命（提升好感与恩情）', '生死轮转：寿元 +30%'] },
  { id: 'karma', name: '因果法则', desc: '种因得果，丝毫不爽。', elem: 'soul', mods: { lootPct: 0.03, insightPct: 0.02 }, perks: ['事件选项显示大致成功率', '可查看 NPC 对你的真实态度与图谋', '斩断因果：可消除一段仇怨', '因果反噬：攻击者承受 15% 反伤', '言定因果：每十年可指定一次事件结果'] },
  { id: 'samsara', name: '轮回法则', desc: '六道往复，真灵不昧。', elem: 'soul', mods: { sensePct: 0.04 }, perks: ['转世时保留的感悟 +25%', '可看见他人的前世因果', '转世时保留一门功法的熟练度', '可送亡故的亲友入轮回（多年后重逢）', '超脱轮回：死亡时原地涅槃（每千年一次）'] },
  { id: 'ruin', name: '毁灭法则', desc: '万物终将归于寂灭。', elem: 'dark', mods: { atkPct: 0.05 }, perks: ['攻击无视 15% 防御', '击杀时有概率直接摧毁敌人法宝护盾', '寂灭：对生命低于 20% 的敌人直接斩杀', '攻击无视 40% 防御', '灭世：全体技能伤害 +50%'] },
  { id: 'creation', name: '创造法则', desc: '无中生有，化育万物。', elem: 'light', mods: { craftPct: 0.04, mpPct: 0.03 }, perks: ['炼丹炼器有概率不消耗材料', '可推演并融合功法', '点化：可提升灵兽与器灵的潜力', '小世界产出 ×2', '造化：可自创道阶功法'] },
  { id: 'chaos', name: '混沌法则', desc: '万道之始，万法之终。', elem: 'chaos', mods: { atkPct: 0.03, defPct: 0.03, allRes: 0.03 }, perks: ['混沌之气：攻击视为克制一切属性', '可炼化混沌精华直接提升修为', '混沌领域：压制境界低于自己的一切法则', '小世界可演化为完整世界', '混元无极：免疫境界压制'] },
];
export const LAW: Record<LawId, LawDef> = Object.fromEntries(LAWS.map(l => [l.id, l])) as Record<LawId, LawDef>;
/** 法则感悟点数 → 层数（0–9） */
export const lawLv = (pts: number | undefined) => { let lv = 0, need = 100, p = pts ?? 0; while (lv < 9 && p >= need) { p -= need; lv++; need = Math.round(need * 1.9); } return lv; };
export const lawNeed = (lv: number) => Math.round(100 * Math.pow(1.9, lv));
export const lawTotal = (laws: Partial<Record<LawId, number>>) => Object.values(laws).reduce((a, p) => a + lawLv(p), 0);

export const TRIBS: TribDef[] = [
  { id: 'thunder3', name: '三九雷劫', desc: '二十七道天雷，分三重落下。结丹者的第一道生死关。', waves: 3, power: 1.1, elem: 'thunder', bg: 'trib_thunder' },
  { id: 'heart', name: '心魔劫', desc: '无声无息，起于识海。过往的执念与亏欠化为心魔，问你的道心。', waves: 3, power: 1.2, elem: 'soul', bg: 'trib_heart', heart: true },
  { id: 'thunder6', name: '六九雷劫', desc: '五十四道天雷，一重强过一重，末尾夹杂紫霄神雷。', waves: 6, power: 1.5, elem: 'thunder', bg: 'trib_thunder' },
  { id: 'five', name: '五行劫', desc: '金戈、青藤、弱水、离火、戊土轮番降下，考验对五行的理解。', waves: 5, power: 1.7, elem: 'earth', bg: 'trib_five' },
  { id: 'thunder9', name: '九九雷劫', desc: '八十一道灭世神雷。挺过去，一界之内再无天威可惧。', waves: 9, power: 2.1, elem: 'thunder', bg: 'trib_nine' },
  { id: 'yinfire', name: '阴火风劫', desc: '阴火自涌泉烧起，赑风自囟门吹入，由内而外煅烧神魂与肉身。', waves: 6, power: 2.3, elem: 'fire', bg: 'trib_heart', heart: true },
  { id: 'immortal', name: '九重仙劫', desc: '飞升之劫。九重仙雷洗去凡胎，接引仙光自天门垂落。', waves: 9, power: 2.6, elem: 'light', bg: 'trib_immortal' },
  { id: 'dao', name: '大道劫', desc: '大道显化为劫，所悟的每一条法则都会反过来拷问你。', waves: 7, power: 2.9, elem: 'chaos', bg: 'trib_dao' },
  { id: 'chaos', name: '混沌神雷劫', desc: '混沌中孕育的神雷，无属性可克，无法则可御。', waves: 9, power: 3.2, elem: 'chaos', bg: 'trib_chaos' },
  { id: 'emperor', name: '帝劫', desc: '万道哀鸣，天心印记显化历代帝者的烙印与你一战。', waves: 9, power: 3.6, elem: 'chaos', bg: 'trib_emperor' },
  { id: 'ancient', name: '纪元劫', desc: '一个纪元的重量压在你一人身上。', waves: 12, power: 4.2, elem: 'chaos', bg: 'trib_ancient' },
];
export const TRIB: Record<string, TribDef> = Object.fromEntries(TRIBS.map(t => [t.id, t]));
