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
} as const;
