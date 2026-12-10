// 数值配置：修炼、突破、寿元、经济、掉落、模拟频率等可调参数统一放在这里。
export const CFG = {
  save: { version: 1, slots: 3, autosaveSec: 45, logMax: 300, historyMax: 800, newsMax: 60 },
  time: {
    /** 1 倍速时每秒流逝的天数 */ daysPerSec: 1,
    speeds: [0, 1, 2, 5, 10],
    /** 快进（闭关/赶路）每帧最多模拟的步数 */ ffStepsPerFrame: 40,
  },
  cult: {
    /** 灵根数量对应的修炼倍率（1~5 条及以上） */ rootCount: [1.6, 1.15, 0.8, 0.55, 0.38],
    /** 无灵根 */ noRoot: 0.12,
    /** 变异/稀有灵根（风雷冰光暗）额外倍率 */ rareRoot: 1.15, /** 空间/时间 */ supremeRoot: 1.3,
    /** 悟性每点（以 50 为基准） */ wuPer: 0.012,
    /** 功法品阶倍率 */ techGrade: [0.6, 0.8, 1, 1.25, 1.55, 1.9, 2.3, 2.8, 3.4, 4.1, 5],
    /** 熟练度倍率 */ prof: [0.85, 1, 1.12, 1.25, 1.4],
    /** 功法属性与灵根不合 */ mismatch: 0.6,
    /** 丹毒每点降低 */ toxinPer: 0.006,
    /** 伤势每点降低 */ injuryPer: 0.008,
    /** 心境（以 50 为基准）每点 */ moodPer: 0.004,
    /** 超出本界上限后的修炼倍率 */ overCap: 0,
    /** 凡人阶段（炼体~先天）不依赖灵根 */ mortalBase: 1,
  },
  breakthrough: {
    minorBase: 0.92, minorPerRealm: 0.012, minorMin: 0.55,
    /** 感悟不足时的成功率系数下限 */ insightFloor: 0.25,
    foundationPer: 0.002, /* 以 60 为基准 */ moodPer: 0.0015, demonPer: 0.003, injuryPer: 0.004, wuPer: 0.002, luckPer: 0.0015,
    maxChance: 0.95, minChance: 0.01,
    /** 失败后果权重：轻伤 / 修为损失 / 道基受损 / 寿元折损 / 跌落小境界 / 陨落 */
    failW: { hurt: 40, xp: 28, foundation: 14, life: 9, drop: 7, death: 2 },
    /** 各模式下陨落权重系数 */ deathMode: { casual: 0, standard: 0.5, hardcore: 1.5, samsara: 1, sandbox: 0 },
    /** 连续失败后下一次的保底加成 */ pity: 0.04,
  },
  life: { warnYears: 10 },
  econ: {
    /** 卖出价占买入价比例 */ sellRate: 0.55, /** 供需对价格的影响幅度 */ pressAmp: 0.6, /** 每月供需回归 */ revert: 0.12,
    blackMarkup: 1.6, taxRate: 0.03,
    /** 灵石与仙晶的兑换（仅仙界以上钱庄） */ xianjing: 1e7,
  },
  world: {
    /** NPC 目标人数（每层世界） */ pop: [60, 90, 40, 26, 12, 8, 6, 3],
    /** 模拟间隔（天）：同地区 / 同世界 / 其他世界 */ tier: [30, 120, 360],
    bioMax: 24,
  },
  combat: { maxTurns: 120, realmGap: 0.22, elemAdv: 1.3, elemDis: 0.8, critBase: 0.05, critDmg: 1.6, fleeBase: 0.5 },
  offline: { /** 离线收益上限（现实小时） */ maxHours: 12, /** 每现实小时折算的修炼天数 */ daysPerHour: 30, efficiency: 0.5 },
  mode: {
    casual: { cult: 1.6, loot: 1.3, name: '休闲', desc: '修炼更快；死亡时保住性命，仅受伤并损失少量修为。' },
    standard: { cult: 1, loot: 1, name: '标准', desc: '死亡后在安全处醒来，损失部分灵石、物品与修为，道基受损。' },
    hardcore: { cult: 1, loot: 1.1, name: '硬核', desc: '死亡即终结此生，存档封存为传记。' },
    samsara: { cult: 1, loot: 1, name: '轮回', desc: '死亡后转世重修，世界照常运转，继承部分感悟、天赋与因果。' },
    sandbox: { cult: 1, loot: 1, name: '无尽沙盒', desc: '可自由调整修炼倍率与规则，不计死亡。' },
  },
  /** 天命抽取（随机出生）。稀有度 0–6：普通、优秀、稀有、卓越、传说、神话、逆天 */
  fate: {
    tiers: [
      { name: '普通', color: '#9aa3a8' }, { name: '优秀', color: '#6fcf6a' }, { name: '稀有', color: '#5aa0f0' }, { name: '卓越', color: '#b07cf0' },
      { name: '传说', color: '#f3c85a' }, { name: '神话', color: '#ff5a4a' }, { name: '逆天', color: '#ffffff' },
    ],
    /** 各槽位的稀有度权重（百分比，合计 100）。按属性的实际价值分别设置 */
    weights: {
      background: [45, 30, 15, 7, 2.5, 0.45, 0.05],
      root: [42, 30, 15, 8.5, 3.4, 1, 0.1],
      physique: [55, 24, 12, 6, 2.5, 0.45, 0.05],
      cult: [45, 30, 15, 7, 2.5, 0.45, 0.05],
      wu: [45, 30, 15, 7, 2.5, 0.45, 0.05],
      bone: [45, 30, 15, 7, 2.5, 0.45, 0.05],
      luck: [45, 30, 15, 7, 2.5, 0.45, 0.05],
      soul: [45, 30, 15, 7, 2.5, 0.45, 0.05],
      heart: [45, 30, 15, 7, 2.5, 0.45, 0.05],
      talent: [40, 32, 17, 8, 2.5, 0.45, 0.05],
      chance: [48, 28, 14, 7, 2.5, 0.45, 0.05],
    },
    /** 出身对后续槽位的偏置：稀有度 t 的权重乘以 (1+b)^t 后再归一。普通家庭为 0，但高阶概率仍大于 0 */
    bgBias: {
      farmer: { bone: 0.15 }, orphan: { heart: 0.2, chance: 0.1 }, refugee: { heart: 0.2 }, merchant: { luck: 0.2, chance: 0.25 }, scholar: { wu: 0.3 },
      martial: { bone: 0.35, physique: 0.15 }, sect: { root: 0.25, cult: 0.2, chance: 0.15 }, xiuxian: { root: 0.4, cult: 0.25, soul: 0.15, chance: 0.2 },
      hidden: { root: 0.5, cult: 0.35, physique: 0.2, chance: 0.3 }, xianmen: { root: 0.7, physique: 0.35, cult: 0.4, wu: 0.2, chance: 0.4 },
      zhexian: { root: 0.8, physique: 0.5, cult: 0.5, wu: 0.4, soul: 0.4, talent: 0.4, chance: 0.5 },
    } as Record<string, Partial<Record<string, number>>>,
    /** 气运对初始机缘的偏置：每高一阶 +luckToChance */ luckToChance: 0.1,
    /** 转世改善先天：每多活一世所有槽位偏置 +perLife，至多 max */ rebirth: { perLife: 0.08, max: 0.4 },
    /** 属性数值区间（按稀有度） */ attrRange: [[22, 44], [45, 56], [57, 67], [68, 77], [78, 86], [87, 94], [95, 100]],
    /** 修炼天赋：修炼速度与突破成功率加成（按稀有度） */ cultPct: [-0.08, 0, 0.08, 0.16, 0.26, 0.4, 0.6], breakPct: [0, 0, 0.01, 0.02, 0.04, 0.06, 0.1],
    /** 额外再得一个天赋的概率 */ extraTalent: 0.35,
    /** 重新抽取次数（-1 为无限）；首次抽取不计 */ rerolls: { casual: -1, standard: 3, hardcore: 0, samsara: 0, sandbox: -1 },
    /** 综合资质评分权重 */ scoreW: { background: 1, root: 3, physique: 2.5, cult: 2, wu: 1.5, bone: 1, luck: 1, soul: 1, heart: 0.7, talent: 1.5, chance: 1 },
    /** 逆命之路：综合资质评分低于此值的角色获得的后天成长（随大境界累积） */
    underdog: { below: 9.5, cultPerRealm: 0.05, cultMax: 0.45, breakPerRealm: 0.01, breakMax: 0.08, insightPct: 0.2, luck: 6 },
  },
} as const;
