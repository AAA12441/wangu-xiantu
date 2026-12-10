// 天命抽取的内容表：每个槽位在各稀有度下可能得到什么。概率见 config.ts 的 CFG.fate。
import type { Elem } from '../core/types';

export type FateSlot = 'background' | 'root' | 'physique' | 'cult' | 'wu' | 'bone' | 'luck' | 'soul' | 'heart' | 'talent' | 'chance';
/** 抽取顺序（后面的槽位会受前面结果影响：出身影响一切，气运影响机缘） */
export const FATE_SLOTS: FateSlot[] = ['background', 'root', 'physique', 'cult', 'wu', 'bone', 'luck', 'soul', 'heart', 'talent', 'chance'];
export const FATE_ATTR_SLOTS = ['wu', 'bone', 'luck', 'soul', 'heart'] as const;
export const SLOT_META: Record<FateSlot, { name: string; icon: string; desc: string }> = {
  background: { name: '出身', icon: 'mapicon_town', desc: '决定初始灵石、物品、家传功法与出生地，也影响其余天命的概率。' },
  root: { name: '灵根', icon: 'ui_ic_stone', desc: '决定入道后的修炼速度与适合的功法属性。' },
  physique: { name: '体质', icon: 'icon_body', desc: '独特机制与限制。' },
  cult: { name: '修炼天赋', icon: 'icon_main', desc: '修炼速度与突破成功率。' },
  wu: { name: '悟性', icon: 'ui_ic_codex', desc: '修炼速度、功法参悟、推演与瓶颈感悟。' },
  bone: { name: '根骨', icon: 'icon_def', desc: '生命、攻击与凡人阶段的修炼速度。' },
  luck: { name: '气运', icon: 'ui_ic_rank', desc: '奇遇、掉落、秘境收益与暴击，也提高初始机缘。' },
  soul: { name: '神魂', icon: 'icon_soul', desc: '神识、灵力、秘境视野与神魂功法。' },
  heart: { name: '心性', icon: 'icon_aux', desc: '心魔抗性、心魔劫与闭关稳定。' },
  talent: { name: '先天天赋', icon: 'ui_ic_tech', desc: '特殊被动能力。' },
  chance: { name: '初始机缘', icon: 'mapicon_secret', desc: '降生时随身的功法、法宝、丹药或传承。' },
};

/** 出身的稀有度 */
export const BG_TIER: Record<string, number> = { farmer: 0, orphan: 0, refugee: 0, merchant: 1, scholar: 1, martial: 2, sect: 2, xiuxian: 3, hidden: 4, xianmen: 5, zhexian: 6 };
/** 出身在同一稀有度内的相对权重 */
export const BG_W: Record<string, number> = { farmer: 50, orphan: 25, refugee: 25, merchant: 50, scholar: 50, martial: 50, sect: 50, xiuxian: 1, hidden: 1, xianmen: 1, zhexian: 1 };

/** 灵根：各稀有度的生成方式 */
export interface RootTierDef { label: string; /** [灵根数, 权重] */ counts: [number, number][]; /** 主灵根候选的 rare 等级 */ topRare: number[]; purity: [number, number] }
export const ROOT_TIERS: RootTierDef[] = [
  { label: '杂灵根', counts: [[0, 12], [4, 50], [5, 38]], topRare: [0], purity: [20, 50] },
  { label: '三灵根', counts: [[3, 1]], topRare: [0], purity: [35, 68] },
  { label: '双灵根', counts: [[2, 1]], topRare: [0], purity: [45, 78] },
  { label: '单灵根', counts: [[1, 70], [2, 30]], topRare: [0, 1], purity: [55, 86] },
  { label: '变异/天灵根', counts: [[1, 1]], topRare: [0, 1], purity: [70, 95] },
  { label: '稀有灵根', counts: [[1, 1]], topRare: [2], purity: [80, 98] },
  { label: '至尊灵根', counts: [[1, 1]], topRare: [3], purity: [90, 100] },
];

/** 体质的稀有度（与 PhysiqueDef.rarity 不同：这里按开局价值划分） */
export const PHYS_TIER: Record<string, number> = {
  fan: 0, feiti: 0, jianti: 1, lingmin: 1, jianxin: 2, yaoling: 2, leiling: 2,
  bumie: 3, tunling: 3, jiuyou: 3, taiyin: 3, taiyang: 3, wanfa: 3, xukong: 4, lunhui: 4, daoti: 5, hundun: 6,
};
export const PHYS_W: Record<string, number> = { fan: 88, feiti: 12 };

/** 天赋的稀有度 */
export const TALENT_TIER: Record<string, number> = {
  qinhe: 0, yexing: 0, lingzhi: 0, pingfan: 0,
  guomu: 1, jianren: 1, tianshengshenli: 1, changshou: 1, danxin: 1, shangdao: 1, shaqi: 1, shouyu: 1, zhenyan: 1,
  fuyuan: 2, shenhun: 2, jinghai: 2, niming: 3, wuxing: 3, tianming: 4, daoxin: 5, wangu: 6,
};

/** 初始机缘。techs 里的 '@root' 表示按主灵根属性给一门入门主修功法 */
export interface ChanceDef { id: string; tier: number; name: string; desc: string; lingshi?: number; items?: Record<string, number>; techs?: string[]; equips?: string[] }
export const CHANCES: ChanceDef[] = [
  { id: 'none', tier: 0, name: '机缘未至', desc: '降生时一无所有。机缘不在襁褓里，在往后的路上。' },
  { id: 'purse', tier: 1, name: '祖传钱袋', desc: '灶台下挖出一个陶罐。', lingshi: 60, items: { pill_qi1: 2 } },
  { id: 'herbs', tier: 1, name: '山中采药', desc: '幼时在山里采到几株灵草。', items: { herb1: 4, pill_heal1: 2 } },
  { id: 'jade', tier: 1, name: '平安玉佩', desc: '一位游方道人留下的玉佩。', equips: ['pendant1'], items: { pill_qi1: 1 } },
  { id: 'manual', tier: 2, name: '残破道书', desc: '旧书摊上的一本道书，竟是真本。', techs: ['@root'], items: { pill_qi1: 2 } },
  { id: 'pills', tier: 2, name: '丹师赠药', desc: '救下一位落难丹师，获赠灵丹。', items: { pill_cult1: 2, pill_break4: 1 } },
  { id: 'mirror', tier: 2, name: '护身铜镜', desc: '家中供奉的古镜，有灵光流转。', equips: ['mirror1', 'boat1'], lingshi: 30 },
  { id: 'cave', tier: 3, name: '前人洞府', desc: '误入一处废弃洞府，得了功法与丹药。', techs: ['@root', 'qingshen_shu'], items: { pill_cult1: 2, pill_break4: 1 } },
  { id: 'zhuguo', tier: 3, name: '朱果一枚', desc: '追一只灵猴入谷，拾得朱果。', items: { tr_zhuguo: 1, pill_qi2: 2 } },
  { id: 'thunder', tier: 3, name: '雷击木中的秘法', desc: '雷劈开的古树中藏着一卷秘法。', techs: ['zhangxin_lei'], items: { pill_break4: 1 }, lingshi: 50 },
  { id: 'master', tier: 4, name: '隐世高人点化', desc: '一位看不出深浅的老者传你一部功法，留下筑基丹后飘然而去。', techs: ['juling_gong'], items: { pill_break5: 1, pill_cult1: 2 } },
  { id: 'axe', tier: 4, name: '樵夫的斧歌', desc: '山中樵夫的歌声里藏着上古斧法。', techs: ['jiufu_qiaoge'], items: { pill_break5: 1, tr_zhuguo: 1 } },
  { id: 'redsoul', tier: 5, name: '红尘炼心传承', desc: '梦中有人传你一卷红尘炼心之法，醒来时掌心多了一块石髓。', techs: ['hongchen_lianxin'], items: { tr_shisui: 1, pill_break5: 1 } },
  { id: 'xiling', tier: 5, name: '洗灵仙露', desc: '出生那夜，一滴仙露落入襁褓。', items: { tr_xiling: 1, tr_zhuguo: 1, pill_break5: 1 }, techs: ['@root'] },
  { id: 'chaos', tier: 6, name: '混元一击·上古传承', desc: '天外坠石落在你家后院，石中封着上古大能的传承与一朵造化青莲。', techs: ['hunyuan_yiji', 'juling_gong'], items: { tr_qinglian: 1, pill_break5: 2 } },
];
/** 按灵根属性的入门主修功法 */
export const ROOT_MAIN: Partial<Record<Elem, string>> = { metal: 'gengjin_jue', wood: 'qingmu_jue', water: 'xuanshui_jue', fire: 'chihuo_jue', earth: 'houtu_jue', ice: 'hanpo_jue', wind: 'fenglei_jue', thunder: 'fenglei_jue' };
