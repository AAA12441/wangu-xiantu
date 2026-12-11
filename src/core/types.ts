// 全局类型定义：所有模块（数据、引擎、界面）共享的契约。
// 约定：GameState 是可序列化的纯 JSON 对象，由引擎函数原地修改；界面通过 store 订阅刷新。

// ───────────────────────── 基础枚举 ─────────────────────────
export type Elem = 'metal' | 'wood' | 'water' | 'fire' | 'earth' | 'wind' | 'thunder' | 'ice' | 'light' | 'dark' | 'space' | 'time';
/** 伤害属性：十二灵根属性 + 物理 / 神魂 / 混沌 */
export type DmgElem = Elem | 'phys' | 'soul' | 'chaos';
export type PathId = 'sword' | 'spell' | 'body' | 'soul' | 'demon' | 'alchemy' | 'forge' | 'formation' | 'talisman' | 'beast' | 'buddha' | 'poison' | 'dual' | 'space' | 'time';
export type LawId = 'five' | 'sword' | 'thunder' | 'space' | 'time' | 'life' | 'karma' | 'samsara' | 'ruin' | 'creation' | 'chaos';
export type AttrKey = 'wu' | 'luck' | 'heart' | 'bone' | 'soul';
export type Attrs = Record<AttrKey, number>;
export type Slot = 'weapon' | 'armor' | 'robe' | 'accessory' | 'flyer' | 'storage' | 'treasure';
export type Mode = 'casual' | 'standard' | 'hardcore' | 'samsara' | 'sandbox';
export type Align = 'righteous' | 'demonic' | 'neutral';

// ───────────────────────── 属性修正 ─────────────────────────
/** 通用属性修正。Pct 结尾为百分比加成（0.1 = +10%），其余为绝对值。 */
export interface Mods {
  hpPct?: number; mpPct?: number; atkPct?: number; defPct?: number; spdPct?: number; sensePct?: number;
  crit?: number; dodge?: number; hit?: number; critDmg?: number;
  /** 修炼速度 */ cultPct?: number;
  /** 突破成功率（绝对值，0.05 = +5%） */ breakPct?: number;
  /** 感悟获取 */ insightPct?: number;
  /** 寿元（年） */ lifespan?: number;
  /** 全属性抗性 */ allRes?: number;
  /** 法则压制 */ lawPower?: number;
  /** 掉落与奇遇收益 */ lootPct?: number;
  /** 天劫减伤 */ tribPct?: number;
  /** 炼丹 / 炼器 / 制符 / 布阵成功率 */ craftPct?: number;
  /** 灵力回复 */ mpRegenPct?: number;
  /** 吸血 */ leech?: number;
  /** 各属性抗性 */ res?: Partial<Record<DmgElem, number>>;
  /** 各属性伤害加成 */ elemDmg?: Partial<Record<DmgElem, number>>;
}

/** 战斗面板 */
export interface Stats {
  hp: number; mp: number; sense: number; atk: number; def: number; spd: number;
  crit: number; dodge: number; hit: number; critDmg: number;
  res: Partial<Record<DmgElem, number>>; elemDmg: Partial<Record<DmgElem, number>>;
  lawPower: number; leech: number;
}

// ───────────────────────── 静态数据定义 ─────────────────────────
export interface RealmDef {
  id: number; name: string;
  /** 0 凡人 1 修真 2 仙道 3 至高 */ tier: number;
  /** 小境界数量（1 或 4：初期/中期/后期/圆满） */ stages: number;
  /** 寿元上限（年） */ life: number;
  /** 该境界初期的战力基数 */ power: number;
  /** 每个小境界在修炼倍率 1 时所需天数 */ needDays: number;
  /** 突破进入该境界的基础成功率 */ breakBase: number;
  /** 突破进入该境界所需感悟 */ insightReq: number;
  /** 突破进入该境界时的天劫 id */ trib?: string;
  /** 突破进入该境界所需的法则总层数 */ lawReq?: number;
  /** 神识范围（里） */ sense: number;
  desc: string;
}
export interface WorldDef {
  id: number; name: string; desc: string;
  /** 灵气浓度倍率 */ qi: number;
  /** 本界可达到的最高大境界 */ capRealm: number;
  /** 进入所需最低大境界 */ enterRealm: number;
  /** 进入的额外条件说明 */ enterDesc: string;
  /** 地图底图素材 */ map: string;
  /** 色调（hsl 色相） */ hue: number;
}
export type RegionType = 'town' | 'city' | 'sect' | 'mountain' | 'forest' | 'mine' | 'battlefield' | 'cave' | 'ruin' | 'demon' | 'island' | 'forbidden' | 'rift' | 'star' | 'tomb' | 'road';
export type RegionFeat = 'market' | 'auction' | 'black' | 'inn' | 'portal' | 'arena' | 'guild' | 'mine' | 'herb' | 'work' | 'ascend';
export interface RegionDef {
  id: string; world: number; name: string; type: RegionType;
  /** 地图坐标 0–100 */ x: number; y: number;
  desc: string;
  /** 灵气倍率（再乘世界灵气） */ qi: number;
  /** 危险等级：建议的总等级（大境界×4+小境界） */ danger: number;
  links: { to: string; days: number }[];
  feats: RegionFeat[];
  /** 驻扎的宗门 */ sect?: string;
  /** 采集产出 */ gather?: { item: string; w: number }[];
  /** 出没妖兽 */ beasts?: string[];
  /** 场景素材 key */ scene: string;
  /** 需要被发现后才显示 */ hidden?: boolean;
  /** 跨界传送目标 */ portalTo?: string;
  /** 事件标签 */ tags?: string[];
}

export interface RootDef { id: Elem; name: string; color: string; desc: string; /** 被谁克制 */ weakTo: Elem[]; /** 克制谁 */ strongTo: Elem[]; rare: number }
export interface PhysiqueDef {
  id: string; name: string; /** 1 凡 2 良 3 珍 4 绝 5 神 */ rarity: number; desc: string;
  /** 独特机制说明 */ mech: string; /** 限制 */ limit: string;
  mods: Mods; elem?: Elem;
}
export interface TalentDef { id: string; name: string; rarity: number; desc: string; mods?: Mods; attrs?: Partial<Attrs> }
export interface BackgroundDef {
  id: string; name: string; desc: string; lingshi: number; items: Record<string, number>;
  attrs: Partial<Attrs>; /** 出生地候选 */ regions: string[]; flags?: Record<string, number>; techs?: string[];
}
export interface LawDef { id: LawId; name: string; desc: string; /** 第 1/3/5/7/9 层解锁的能力说明 */ perks: string[]; elem?: DmgElem; mods: Mods /* 每层 */ }
export interface TribDef {
  id: string; name: string; desc: string; waves: number;
  /** 总威力相对同阶生命的倍数 */ power: number; elem: DmgElem; bg: string;
  /** 心魔劫：以道心判定 */ heart?: boolean;
}
export interface PathDef { id: PathId; name: string; desc: string; /** 每级加成 */ mods: Mods; /** 1/3/5/7/9 级特性 */ perks: string[]; craft?: boolean }

// 功法
export type TechKind = 'main' | 'attack' | 'defense' | 'move' | 'soul' | 'forbidden' | 'divine' | 'aux' | 'legacy';
export type StatusId = 'burn' | 'poison' | 'bleed' | 'freeze' | 'stun' | 'slow' | 'haste' | 'shield' | 'weak' | 'vuln' | 'seal' | 'regen' | 'fury' | 'evade' | 'reflect' | 'fear' | 'mark';
export interface SkillDef {
  /** 伤害/治疗倍率（相对攻击） */ power: number;
  /** 灵力消耗占最大灵力比例 */ mp: number;
  /** 冷却回合 */ cd: number;
  target: 'one' | 'all' | 'self' | 'ally';
  kind: 'dmg' | 'heal' | 'shield' | 'buff' | 'debuff';
  elem: DmgElem;
  hits?: number;
  status?: { id: StatusId; chance: number; turns: number; power?: number };
  /** 无视防御比例 */ pierce?: number;
  /** 消耗自身生命比例（禁术） */ hpCost?: number;
  /** 消耗寿元（年，禁术） */ lifeCost?: number;
  /** 特效 key：slash / bolt / flame / frost / thunder / wave / orb / beam / quake / void / heal / shield / dark / light */
  fx: string;
}
export interface TechDef {
  id: string; name: string; kind: TechKind;
  /** 1 凡 2 黄 3 玄 4 地 5 天 6 灵 7 圣 8 仙 9 帝 10 道 */ grade: number;
  elem?: DmgElem; path?: PathId;
  /** 可修习的最低大境界 */ reqRealm: number;
  /** 需要其中任一灵根（空则不限） */ reqRoots?: Elem[];
  desc: string;
  /** 主修功法：修炼倍率与被动 */ cult?: number;
  /** 被动加成（按熟练度放大） */ mods?: Mods;
  /** 主动技能 */ skill?: SkillDef;
  /** 特殊机制标识（引擎按 id 处理），并在 desc 中说明 */ special?: string;
  /** 来源标签：shop / sect:<id> / drop / event / legacy / start */ src: string[];
}

// 物品
export type ItemCat = 'herb' | 'ore' | 'core' | 'treasure' | 'shard' | 'pill' | 'talisman' | 'array' | 'recipe' | 'manual' | 'seed' | 'egg' | 'token' | 'misc';
export type UseEffect =
  | { t: 'xp'; days: number; maxRealm: number }
  | { t: 'heal'; pct: number }
  | { t: 'mp'; pct: number }
  | { t: 'injury'; n: number }
  | { t: 'life'; years: number; limit: number }
  | { t: 'detox'; n: number }
  | { t: 'buff'; id: string; days: number; mods: Mods }
  | { t: 'attr'; k: AttrKey; n: number; limit: number }
  | { t: 'insight'; n: number }
  | { t: 'demon'; n: number }
  | { t: 'foundation'; n: number }
  | { t: 'learn'; tech: string }
  | { t: 'recipe'; id: string }
  | { t: 'law'; law: LawId | 'random'; n: number }
  | { t: 'physique' }
  | { t: 'root' };
export interface ItemDef {
  id: string; name: string; cat: ItemCat;
  /** 品阶 1–10 */ grade: number;
  /** 基础价格（灵石） */ price: number;
  desc: string; icon: string;
  use?: UseEffect;
  /** 丹毒 */ toxin?: number;
  /** 突破丹：对应要进入的大境界与成功率加成 */ breakRealm?: number; breakPct?: number;
  /** 渡劫减伤 */ tribPct?: number;
  /** 战斗中使用（符箓/丹药） */ battle?: SkillDef;
  /** 阵盘效果 */ array?: { kind: 'battle' | 'cave' | 'trib'; mods: Mods };
  /** 灵植：成熟天数与产物 */ grow?: { days: number; out: string; n: [number, number] };
  /** 获取途径说明（百科用） */ from?: string;
}
export interface EquipDef {
  id: string; name: string; slot: Slot; grade: number; reqRealm: number;
  mods: Mods; /** 绝对值基础属性占同阶战力基数的比例 */ atk?: number; def?: number; hp?: number; spd?: number;
  elem?: DmgElem; skill?: SkillDef; skillName?: string; desc: string; icon: string;
  /** 可作为本命法宝成长 */ natal?: boolean; src: string[];
}
export interface Equip {
  uid: number; def: string;
  /** 品质 0 凡品 1 良品 2 上品 3 极品 4 绝品 */ q: number;
  /** 强化等级 */ lv: number;
  /** 祭炼层数 */ refine: number;
  dur: number; maxDur: number;
  affixes: { k: keyof Mods; v: number }[];
  identified: boolean; bound: boolean; natal?: boolean;
  spirit?: { name: string; lv: number; exp: number; trait: string };
}
export interface RecipeDef {
  id: string; name: string; kind: 'pill' | 'forge' | 'array' | 'talisman';
  /** 产物：物品 id 或装备定义 id */ out: string; n: number; isEquip?: boolean;
  mats: Record<string, number>;
  /** 所需技艺等级 */ lv: number; days: number; grade: number;
  /** 默认已知 */ basic?: boolean;
}
export interface BeastDef {
  id: string; name: string; elem: DmgElem; art: string; bossArt?: string;
  /** 属性倾向 */ hp: number; atk: number; def: number; spd: number;
  skills: { name: string; skill: SkillDef }[];
  /** 掉落表 id */ loot: string; desc: string;
  /** 出没的最低/最高总等级 */ lvMin: number; lvMax: number; tamable?: boolean;
}
export interface SectDef {
  id: string; name: string; kind: 'sword' | 'alchemy' | 'beast' | 'formation' | 'demon' | 'clan' | 'alliance' | 'holy' | 'buddha' | 'body' | 'talisman' | 'forge' | 'soul' | 'merchant';
  align: Align; world: number; home: string; desc: string; elem?: Elem; path: PathId;
  emblem: string;
  /** 入门要求 */ join: { realmMin: number; realmMax: number; attr?: AttrKey; attrMin?: number; ageMax?: number; note?: string };
  /** 初始实力 0–100 */ power: number;
  /** 宗主初始大境界 */ leaderRealm: number;
}

// ───────────────────────── 效果与事件 DSL ─────────────────────────
export interface EnemySpec {
  /** 妖兽 id，或 'npc'（取上下文 NPC），或 'human'（随机修士） */ kind: string;
  /** 相对玩家总等级的偏移 */ lvOff?: number;
  /** 绝对总等级（优先） */ lv?: number;
  rank?: 'normal' | 'elite' | 'boss';
  n?: number; name?: string; npc?: number;
}
export type Effect =
  | { t: 'item'; id: string; n: number }
  | { t: 'loot'; table: string; n?: number; lvOff?: number }
  | { t: 'lingshi'; n: number; scale?: boolean }
  | { t: 'xp'; days: number }
  | { t: 'insight'; n: number }
  | { t: 'hp'; pct: number }
  | { t: 'injury'; n: number }
  | { t: 'life'; years: number }
  | { t: 'attr'; k: AttrKey; n: number }
  | { t: 'mood'; n: number }
  | { t: 'demon'; n: number }
  | { t: 'foundation'; n: number }
  | { t: 'karma'; n: number }
  | { t: 'rep'; k: 'righteous' | 'demonic' | 'fame'; n: number }
  | { t: 'rel'; favor?: number; trust?: number; grudge?: number; debt?: number; npc?: number }
  | { t: 'tech'; id?: string; grade?: number; kind?: TechKind }
  | { t: 'equip'; def?: string; grade?: number; slot?: Slot }
  | { t: 'battle'; enemy: EnemySpec; win?: Effect[]; lose?: Effect[]; lethal?: boolean; title?: string }
  | { t: 'flag'; k: string; v: number }
  | { t: 'later'; days: [number, number]; event: string; keepNpc?: boolean }
  | { t: 'log'; text: string }
  | { t: 'history'; text: string }
  | { t: 'law'; law: LawId | 'random'; n: number }
  | { t: 'path'; id: PathId; n: number }
  | { t: 'time'; days: number }
  | { t: 'death'; cause: string }
  | { t: 'discover'; region: string }
  | { t: 'contrib'; n: number }
  | { t: 'event'; id: string }
  | { t: 'npc'; op: 'kill' | 'heal' | 'boost' | 'meet' | 'spawn'; realm?: number }
  | { t: 'physique'; id?: string }
  | { t: 'sectRel'; sect?: string; n: number };

/** 事件触发场合 */
export type EventWhen = 'explore' | 'travel' | 'cultivate' | 'city' | 'sect' | 'world' | 'karma' | 'secret' | 'cave';
export interface EventCtx { npc?: number; region: string; vars?: Record<string, string | number>; /** 触发地点（地区内的具体地点） */ site?: string }
export interface EventOutcome {
  /** 基础权重 */ w: number;
  /** 权重修正：气运、战力等（由引擎解释），如 { luck: 0.02 } 表示每点气运 +2% 权重 */
  bias?: { luck?: number; heart?: number; wu?: number; soul?: number; bone?: number; power?: number; karma?: number; favor?: number };
  text: string; effects: Effect[];
}
export interface EventChoice {
  text: string;
  /** 风险提示 */ hint?: string;
  /** 显示条件 */ req?: EventCond;
  outcomes: EventOutcome[];
}
export interface EventCond {
  realmMin?: number; realmMax?: number; regionTypes?: RegionType[]; worlds?: number[];
  flag?: string; noFlag?: string; inSect?: boolean; noSect?: boolean; align?: Align;
  karmaMin?: number; karmaMax?: number; luckMin?: number; lingshiMin?: number; hasItem?: string;
  path?: PathId; ageMin?: number; lawMin?: number; needNpc?: boolean; mode?: Mode[]; demonMin?: number;
  /** 该 NPC（上下文）与玩家的好感下/上限 */ favorMin?: number; favorMax?: number;
  /** 地点标签（任一匹配；匹配时权重加倍）：见 data/sites.ts 的 tags */ siteTags?: string[];
  /** 季节 0 春 1 夏 2 秋 3 冬；天气；昼夜；血月；灵潮 */ seasons?: number[]; sky?: string[]; night?: boolean; bloodMoon?: boolean; qiTide?: boolean;
  /** 名望、恶名门槛 */ fameMin?: number; demonicMin?: number;
  /** 需要拥有灵根属性之一 */ roots?: Elem[];
}
export interface EventDef {
  id: string; title: string;
  /** 文本支持 {npc} {region} {sect} {name} 占位符 */ text: string;
  when: EventWhen[]; cond?: EventCond;
  /** 权重（同场合内相对概率） */ w: number;
  /** 冷却天数（默认 720）；once 为一生一次 */ cd?: number; once?: boolean;
  /** 呈现方式：log 只记入见闻不打断（自动取第一个选项）；major 重要事件（默认为普通弹窗） */ tier?: 'log' | 'major';
  /** 是否需要从当地抽取一名 NPC 作为 {npc}；'new' 表示生成一名新 NPC */ npc?: 'local' | 'new' | 'enemy' | 'friend';
  /** 新生成 NPC 相对玩家的大境界偏移 */ npcRealmOff?: number;
  art?: string;
  choices: EventChoice[];
}

// ───────────────────────── 运行时状态 ─────────────────────────
export type Activity =
  | { kind: 'idle' }
  | { kind: 'cultivate' }
  | { kind: 'heal' }
  | { kind: 'work' }
  | { kind: 'comprehend'; tech: string }
  | { kind: 'law'; law: LawId }
  | { kind: 'train'; path: PathId }
  | { kind: 'travel'; to: string; left: number; total: number; from: string };
export interface Relation {
  favor: number; trust: number; grudge: number; /** 恩情（正：对方欠我；负：我欠对方） */ debt: number;
  tags: RelTag[]; met: number; last: number;
}
export type RelTag = 'master' | 'disciple' | 'friend' | 'daolv' | 'sworn' | 'fellow' | 'partner' | 'rival' | 'nemesis';
export interface Buff { id: string; name: string; until: number; mods: Mods }
export interface Pet { uid: number; beast: string; name: string; lv: number; exp: number; loyalty: number; }
export type BuildingId = 'qi' | 'field' | 'alchemy' | 'forge' | 'beast' | 'store' | 'ward' | 'study' | 'disciple';
export interface Plot { seed?: string; planted?: number; ready?: number }
export interface Cave {
  id: number; name: string; region: string;
  b: Partial<Record<BuildingId, number>>;
  plots: Plot[];
  /** 仓库 */ store: Record<string, number>;
}
export interface SmallWorld {
  name: string; created: number;
  /** 灵脉 / 生灵 / 法则 等级 */ vein: number; life: number; law: number;
  /** 累计未收取的产出天数 */ acc: number; size: number;
}
export interface PlayerSect { id: string; /** 0 杂役 … 8 宗主 */ rank: number; contrib: number; joined: number; master?: number; tasks: SectTask[]; taskDay: number; lastTourney: number }
export interface SectTask {
  id: number; kind: 'hunt' | 'gather' | 'deliver' | 'patrol' | 'craft' | 'escort' | 'explore';
  title: string; desc: string; item?: string; n?: number; region?: string; beast?: string; lv?: number;
  reward: { contrib: number; lingshi: number; item?: string }; days: number; accepted?: boolean; progress?: number; expire: number;
}
export interface Legacy {
  /** 第几世 */ life: number;
  /** 前世名号 */ past: { name: string; realm: number; stage: number; died: number; cause: string }[];
  /** 继承的感悟、天赋、功法记忆 */ insight: number; talents: string[]; techMemory: string[]; laws: Partial<Record<LawId, number>>;
}
/** 天命抽取的存档记录：各槽位稀有度 0–6、机缘、评分与出生评价 */
export interface FateRecord { tiers: Record<string, number>; chance: string; score: number; grade: string; text: string; underdog?: boolean; draws: number }
export interface Player {
  name: string; sex: 0 | 1; portrait: number; born: number; lifeBonus: number;
  background: string; birthplace: string;
  attrs: Attrs; roots: { elem: Elem; purity: number }[]; physique: string; talents: string[];
  realm: number; stage: number; xp: number; insight: number;
  /** 道基 0–120 */ foundation: number; /** 心魔 0–100 */ demon: number; /** 心境 0–100 */ mood: number; /** 丹毒 0–100 */ toxin: number;
  hp: number; mp: number; /** 伤势 0–100 */ injury: number;
  lingshi: number; xianjing: number;
  inv: Record<string, number>; gear: Equip[]; equipped: Partial<Record<Slot, number>>;
  techs: Record<string, { lv: number; exp: number }>; mainTech?: string; skillBar: string[];
  paths: Partial<Record<PathId, number>>; laws: Partial<Record<LawId, number>>;
  recipes: string[];
  loc: string; activity: Activity;
  sect?: PlayerSect;
  /** 玩家创立的宗门 id */ ownSect?: string;
  caves: Cave[]; smallWorld?: SmallWorld;
  rel: Record<number, Relation>;
  rep: { righteous: number; demonic: number; fame: number }; karma: number;
  flags: Record<string, number>; eventCd: Record<string, number>;
  /** 因果：将来触发的事件 */ later: { day: number; event: string; npc?: number }[];
  pets: Pet[]; activePet?: number;
  buffs: Buff[];
  /** 已使用的限次丹药计数 */ used: Record<string, number>;
  stat: Record<string, number>;
  mode: Mode; legacy?: Legacy;
  /** 天命抽取结果（旧存档无此字段） */ fate?: FateRecord;
  /** 沙盒：修炼倍率 */ sandMul: number;
  discovered: string[];
  /** 图鉴 */ codex: string[];
  /** 已解锁功能 */ unlocked: string[];
  titles: string[];
}

export type Personality = 'righteous' | 'ruthless' | 'cautious' | 'greedy' | 'proud' | 'kind' | 'scheming' | 'wild' | 'loyal' | 'aloof';
export type Goal = 'power' | 'wealth' | 'sect' | 'revenge' | 'dao' | 'love' | 'freedom' | 'protect' | 'craft';
export interface NPC {
  id: number; name: string; sex: 0 | 1; portrait: number; born: number;
  realm: number; stage: number; /** 当前小境界进度 0–1 */ prog: number; lifeBonus: number;
  /** 综合天赋 1–100 */ talent: number; attrs: Attrs; elem: Elem; physique?: string;
  personality: Personality; goal: Goal; path: PathId;
  sect?: string; /** 0–8 */ rank: number;
  loc: string; wealth: number;
  /** 装备水平：战力倍率 0.8–2.5 */ gear: number; treasure?: string;
  /** 技艺等级（丹/器/阵/符） */ craft: number;
  /** 与其他 NPC 的关系（稀疏，-100..100） */ rel: Record<number, number>;
  master?: number; disciples: number[]; spouse?: number; sworn?: number[];
  alive: boolean; died?: number; cause?: string;
  bio: { day: number; text: string }[];
  kills: number; fame: number; /** 恶名（通缉值） */ evil: number;
  /** 伤势结束日 */ hurtUntil: number;
  /** 下次模拟日 */ next: number;
  /** 复仇目标 */ foe?: number;
  /** 玩家是否认识 */ known?: boolean;
  /** 是否为前世的玩家角色等特殊标记 */ tag?: string;
}
export interface SectState {
  id: string; name: string; def?: string; kind: SectDef['kind']; align: Align; world: number; home: string;
  /** 宗主 NPC id；-1 表示玩家 */ leader: number;
  /** 未具名的普通弟子数量 */ mass: number;
  wealth: number; prestige: number; /** 综合实力（缓存） */ power: number;
  b: Partial<Record<SectBuilding, number>>;
  territory: string[]; rel: Record<string, number>; allies: string[]; war?: { foe: string; since: number; score: number };
  alive: boolean; founded: number; fallen?: number; isPlayer?: boolean;
  /** 玩家宗门：培养方针等 */ policy?: { recruit: number; train: number; tax: number };
}
export type SectBuilding = 'library' | 'alchemy' | 'forge' | 'dorm' | 'garden' | 'mine' | 'qi' | 'ward' | 'arena' | 'beast' | 'vault';
export interface MarketState {
  /** 库存 */ stock: Record<string, number>;
  /** 供需压力 -1（过剩）..+1（紧缺） */ press: Record<string, number>;
  restock: number;
}
export interface HistoryEntry { day: number; kind: string; text: string; npc?: number; sect?: string; major?: boolean }
export interface ActiveWorldEvent { id: number; kind: string; name: string; region?: string; world?: number; start: number; until: number; data?: Record<string, number | string> }
export interface AuctionLot { id: number; item?: string; equip?: Equip; n: number; base: number; bid: number; bidder: number | 'player' | null; sold?: boolean }
export interface WorldState {
  npcs: Record<number, NPC>; nextId: number;
  sects: Record<string, SectState>;
  markets: Record<string, MarketState>;
  history: HistoryEntry[]; news: HistoryEntry[];
  /** 时代：灵气潮汐 */ era: { id: string; until: number };
  events: ActiveWorldEvent[]; nextEventId: number;
  /** 各地区动态状态 */ regions: Record<string, { owner?: string; chaos: number; qiMod: number }>;
  auction?: { region: string; day: number; lots: AuctionLot[] };
  /** 各层世界上次抽象模拟日 */ lastSim: number[];
  /** 物价指数（防通胀） */ priceIndex: number;
  /** 世界中流通的灵石总量估计 */ money: number;
  dead: number;
}

// 战斗
export interface FighterSpec {
  name: string; side: 0 | 1; art: string; /** 头像（人形）或妖兽素材 */ isBeast?: boolean;
  lv: number; realm: number; stats: Stats; hpNow?: number; mpNow?: number;
  skills: { id: string; name: string; skill: SkillDef }[];
  elem?: DmgElem; isPlayer?: boolean; npc?: number; boss?: boolean; pet?: boolean;
  /** 人形角色外观（render/characters 的 Appearance） */ look?: object;
  /** 战斗特性标识（体质/道路/法则带来的机制），由战斗引擎解释 */ traits?: string[];
}
export interface BattleSetup {
  id: number; title: string;
  kind: 'duel' | 'beast' | 'ambush' | 'arena' | 'boss' | 'war' | 'spar' | 'melee';
  allies: FighterSpec[]; enemies: FighterSpec[];
  bg: string; canFlee: boolean; canTalk: boolean; lethal: boolean;
  /** 地形：对某属性的增幅 */ terrain?: { name: string; elem?: DmgElem; pct?: number };
  win: Effect[]; lose: Effect[]; flee?: Effect[];
  npc?: number; region: string;
}
export interface BattleResult { outcome: 'win' | 'lose' | 'flee' | 'talk' | 'yield'; hpLeft: number; mpLeft: number; turns: number; killed: number[]; }

// 秘境：程序生成的瓦片地牢（迷雾探索）
export type SecretObjKind = 'enemy' | 'elite' | 'boss' | 'chest' | 'herb' | 'ore' | 'trap' | 'altar' | 'spring' | 'legacy' | 'stairs' | 'exit' | 'rival';
export interface SecretObj { id: number; x: number; y: number; kind: SecretObjKind; beast?: string; done?: boolean; hidden?: boolean }
export interface SecretRun {
  name: string; region: string; lv: number;
  /** 主题：ruin 古迹 / cave 洞窟 / forest 秘林 / demon 魔窟 / star 星墟 */ theme: 'ruin' | 'cave' | 'forest' | 'demon' | 'star';
  seed: number; floor: number; floors: number;
  w: number; h: number; /** 0 墙 1 地面 2 水/障碍 */ tiles: number[]; /** 迷雾：0 未知 1 已见 */ seen: number[];
  px: number; py: number; objs: SecretObj[]; nextObj: number;
  loot: { items: Record<string, number>; lingshi: number; equips: { def: string; q: number }[] };
  /** 秘境内临时增益 id */ boons: string[]; steps: number; entered: number; eventId?: number;
  /** 正在进行的战斗对应的对象 id */ fighting?: number;
}

// 弹窗队列：需要玩家处理的事项，存在时时间暂停
export type Prompt =
  | { t: 'event'; id: string; ctx: EventCtx; pid: number }
  | { t: 'result'; title: string; text: string; lines: string[]; pid: number; art?: string; tone?: 'good' | 'bad' | 'info' }
  | { t: 'battle'; setup: BattleSetup; pid: number }
  | { t: 'trib'; trib: string; toRealm: number; pid: number }
  | { t: 'breakthrough'; ok: boolean; title: string; text: string; lines: string[]; pid: number; major: boolean }
  | { t: 'death'; cause: string; pid: number }
  | { t: 'ascend'; toWorld: number; pid: number }
  | { t: 'offline'; lines: string[]; days: number; pid: number };

export interface LogEntry { day: number; text: string; kind?: 'good' | 'bad' | 'info' | 'world' | 'battle' | 'gain' }
export interface Settings {
  speed: number; music: boolean; sfx: boolean; musicVol: number; sfxVol: number; advisor: boolean; autoBattle: boolean; battleSpeed: number;
  /** 自动暂停于重要世界事件 */ pauseOnNews: boolean; tutorial: boolean;
  /** 随机事件频率 0 低 1 标准 2 高 */ eventFreq?: 0 | 1 | 2;
  /** 「系统」：开关、主动提醒、提示音、提醒频率 0 少 1 标准 2 多（缺省视为开启/标准） */ sysOn?: boolean; sysNotify?: boolean; sysSound?: boolean; sysFreq?: 0 | 1 | 2;
}
export interface GameState {
  /** 存档版本 */ v: number;
  seed: number; /** 随机数状态 */ rng: number;
  /** 自开局以来的天数；纪年见 core/time */ day: number; /** 时辰 0–11 */ hour: number;
  player: Player; world: WorldState;
  log: LogEntry[]; prompts: Prompt[]; nextPid: number; nextUid: number;
  secret?: SecretRun;
  settings: Settings;
  meta: { created: number; saved: number; playSec: number; slot: number; name: string };
  over?: { cause: string; day: number };
}
