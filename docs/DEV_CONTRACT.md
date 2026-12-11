# 开发契约（所有模块共同遵守）

《万古仙途》：原创修仙像素 RPG。纯前端（React 19 + TypeScript + Vite + Zustand + Canvas 2D），部署到 GitHub Pages，优先适配 iPhone 竖屏（390×844）。

## 分层
- `src/core/`   类型（`types.ts` 是全局契约，**只读**；需要新类型就放在自己的文件里）、随机数 `rng.ts`、历法 `time.ts`、数字格式 `fmt.ts`
- `src/data/`   静态数据：`realms.ts`（境界/世界/等级换算）`regions.ts`（地图）`traits.ts`（灵根/体质/道路/法则/天劫）`sects.ts` `fate.ts`（天命抽取内容表）`config.ts`（数值配置，含 `CFG.fate` 天命概率）
- `src/engine/` 游戏逻辑（纯 TS，不依赖 DOM/React，可在 vitest/node 下运行）
- `src/render/` 像素渲染（Canvas 2D）：`assets.ts`（AssetManager）`canvas.ts`（fitCanvas/loop/findPath/画质）`Px.tsx`
- `src/ui/`     React 界面
- `scripts/generate-assets/` 程序化像素素材生成（Node + sharp，复用 `scripts/pixel/lib.mjs` 的 `Img`/调色板 `P`/色阶 `R`/`outline`/`shadeEdges`/`dith`/`noise2`）
- `public/assets/<分类>/` 素材 PNG（提交入库）；`tests/` vitest

## 硬性规则
1. **GameState 是可序列化 JSON**，由引擎函数原地修改。所有随机必须用 `core/rng.ts`（`rand(g)`, `ri`, `pick`, `chance`, `wpick`，参数是带 `rng` 字段的对象，GameState 本身即可，局部模拟可用 `{ rng: seed }`）。禁止 `Math.random()` 进入游戏逻辑（纯视觉粒子可用）。
2. 时间单位是「天」（`g.day`），一年 360 天。等级换算用 `lvOf(realm, stage)` / `fromLv` / `powerAt` / `wealthAt`（见 `data/realms.ts`）。
3. 数值不得出现 NaN/Infinity；显示大数用 `fmt()`。
4. 素材只通过 **素材 ID**（= 文件名去扩展名，全局唯一）引用：`Assets.get(id)` / `Assets.draw(ctx, id, …)` / `<Px id=… />`。不要在代码里写图片路径。精灵表/图块集的元数据写在 PNG 同名 `.json` 里（`frameW` `frameH` `anims` `tiles` 等，见 `src/render/assets.ts` 的 `AssetMeta`），生成后运行 `node scripts/generate-assets/registry.mjs` 更新注册表（`src/assets/registry.gen.json`）。
5. 像素画必须硬边缘：画布 `imageSmoothingEnabled=false`，CSS `image-rendering: pixelated`，整数倍缩放，坐标取整。全部素材使用 `scripts/pixel/lib.mjs` 的统一调色板 `P`（墨青金玉色系），光源在左上，1px 深色描边（`ink0`），不使用抗锯齿与半透明边缘（特效可用整块半透明）。
6. 禁止 Emoji 作为素材；禁止假按钮/占位页面；做不完的如实写进最后的汇报。
7. **只修改分配给你的文件**。不要动 `package.json`、`src/core/types.ts`、其他模块的文件；不要 `git commit` / `git add`。别的模块同时在写代码，`npx tsc --noEmit` 里出现的**不属于你文件**的报错请忽略。
8. 中文界面文字；代码注释用中文；不要把代码压成超长行，保持可读。
9. 生成的图片必须用 Read 工具实际查看（可先整数倍放大并拼成预览图，存到 `/tmp/claude-0/s/264156727782/scratchpad/<模块名>/`），丑/糊/难辨认就改，直到以 1–3 倍显示清晰可辨。
10. 每个生成器是独立脚本 `scripts/generate-assets/<name>.mjs`，`node` 直接运行即可重新生成（幂等、固定种子）。

## 素材规格
| 类型 | 尺寸 | 目录 |
|---|---|---|
| 地图图块 | 32×32 | `tilesets/` |
| 人物精灵帧 | 32×48 | `characters/` |
| 小/中型妖兽 | 32×32 / 64×64（现有 96×96 立绘保留） | `monsters/` |
| Boss | 96×96 起 | `bosses/` |
| 头像 | 80×96（现有 `portrait_m_01..16` `portrait_f_01..16`） | `portraits/` |
| 物品/装备/功法图标 | 32×32 | `items/` `equipment/` `skills/` |
| 技能特效帧 | 64×64 | `effects/` |
| 建筑 | 32 的整数倍 | `buildings/` |

现有素材 ID（可直接用）：`cover` `bg_break` `bg_death`（240×360）、`map_0..3`（200×260）、`scene_village|city|market|sect|mount|forest|mine|cave|ruin|forbidden|star|t2|t3`（300×200）、`trib_thunder|heart|five|nine|immortal|dao|chaos|emperor|ancient`（240×360）、`beast_wolf|snake|ape|bird|turtle|golem|ghost|dragon` 与 `boss_<同名>`（96×96，朝左）、`sect_0..7`（32×32 徽记）、`icon_main|atk|def|move|soul|forbid|aux|body|array`（32×32）。

## 关键跨模块接口
```ts
// src/render/characters.ts（人物模块提供，其余模块直接 import 使用）
export interface Appearance {
  sex: 0 | 1; skin: number; hair: number; hairColor: number;
  outfit: string; c1: string; c2: string;               // 服装款式与主/辅色（#rrggbb）
  weapon?: 'none' | 'sword' | 'staff' | 'blade' | 'fan'; acc?: string;
  aura?: number;      // 0 无 1 微弱灵气 2 灵光 3 光环 4 法则异象
  auraColor?: string;
}
export type CharAnim = 'idle_down' | 'idle_side' | 'idle_up' | 'walk_down' | 'walk_side' | 'walk_up' | 'attack' | 'cast' | 'hurt' | 'dead' | 'meditate' | 'fly' | 'breakthrough';
export const FRAME_W = 32, FRAME_H = 48;
/** 以脚底中心 (x,y) 为锚点绘制当前帧；side 朝向默认朝右，flip=true 朝左；素材未就绪时不画并返回 false */
export function drawChar(ctx: CanvasRenderingContext2D, a: Appearance, anim: CharAnim, t: number, x: number, y: number, opt?: { flip?: boolean; scale?: number; alpha?: number }): boolean;
export function appearanceOfPlayer(g: GameState): Appearance;
export function appearanceOfNpc(npc: NPC, g: GameState): Appearance;
export function preloadCharacters(): Promise<void>;
```

### 地区地图与地点（v1.0.0-alpha.3）
```ts
// src/engine/sites.ts —— 静态底图由 (世界种子, 地区 id) 确定性生成并缓存，不进存档；存档只存差异
regionMap(g, region): RegionMap | null      // 地形、道路、地点（id 形如 `${region}#i` / `${region}#x${n}`）
siteState(g, id): SiteState                 // 动态差异：繁荣度、资源、开合、危险修正、易主、毁灭
siteSvcs(g, site): SiteSvc[]                // 地点当前可用服务
curSite(g) / atHub(g) / psites(g)           // 玩家当前所在地点、地区中心、发现/到访/标记
planRoute(g, to, mode, weatherMul)          // A* 寻路 + 耗时（时辰）
// src/engine/siteplay.ts —— moveToSite / siteAction / exploreSite（UI 只调用这三个）
// src/engine/rumors.ts —— gainRumor / followRumor / resolveTreasure（玩家.rumors，上限 60 条）
// src/engine/env.ts —— envOf(g, region)：季节、天气、昼夜、血月、灵潮；envCultMul / envMoveMul
// src/engine/world/sitesim.ts、polity.ts —— 由 stepWorld 每月调用；当前世界逐月，其余世界逐年/三年
```
- 事件条件新增：`siteTags`、`seasons`、`sky`、`night`、`bloodMoon`、`qiTide`、`fameMin`、`demonicMin`、`roots`；`tier: 'log'` 自动结算写入日志，`'major'` 为重大事件。
- 新字段一律可缺省（`??=` 补全），旧存档无需迁移版本号。

### 「系统」（v1.0.0-alpha.4）
```ts
// src/engine/system/ —— 只读游戏状态、只给建议；唯一写入的是 g.sys（对话、消息、目标、冷却）
recommend(g, n = 5, goal?): SysAction[]   // rank.ts：候选行动生成 + 评分（新增玩法时在 candidates() 里加一类候选即可）
answer(g, text) / ask(g, text): Answer    // chat.ts：INTENTS 表 + 回答函数；实体索引来自 kb.ts（自动读取 data/*）
makePlan(g, goal?) / routeTo(g, realm)    // plan.ts
checkSystem(g)                            // notify.ts：由 time.ts 的 afterAdvance 钩子每日调用
```
- 信息权限：世界分析只取已发现地区、已知地点与人物、公开事件、本地坊市与自己的传闻（`analyze.ts` 的 `knows()`）。
- 建议的跳转用 `SysNav` 描述，界面（`src/ui/System.tsx`）负责执行；远行、悬赏、闭关等带 `confirm`，必须二次确认。

## 数据导出约定
- `src/data/items.ts`：`ITEMS: ItemDef[]` `ITEM: Record<string, ItemDef>` `EQUIPS: EquipDef[]` `EQUIP` `RECIPES: RecipeDef[]` `RECIPE` `BEASTS: BeastDef[]` `BEAST`
- `src/data/loot.ts`：`rollLoot(r: R, table: string, lv: number, luck: number): { items: Record<string, number>; lingshi: number; equips: { def: string; q: number }[] }`
- `src/data/techniques.ts`：`TECHS: TechDef[]` `TECH: Record<string, TechDef>`
- `src/data/events/index.ts`：`EVENTS: EventDef[]` `EVENT: Record<string, EventDef>`
- `src/data/names.ts`：`genName(r: R, sex: 0 | 1): string` `genTreasureName(r: R, grade: number): string` `genSectName(r: R): string` `genSecretName(r: R): string`

## 规范物品 ID（事件、任务、地图采集表都引用这些）
- 灵草 `herb1`…`herb9`，灵矿 `ore1`…`ore8`，妖丹 `core1`…`core9`（数字为品阶）
- `lingshi_ore`（灵石原矿）`xianjing_ore`（仙晶原矿）`shard`（法则碎片）`chaos`（混沌精华）
- 修炼丹 `pill_qi1`…`pill_qi9`；疗伤丹 `pill_heal1`…`pill_heal6`；回灵丹 `pill_mp1`…`pill_mp6`
- 突破丹 `pill_break4`…`pill_break13`（数字 = 要进入的大境界序号：4 炼气、5 筑基、6 金丹、7 元婴、8 化神、9 炼虚、10 合体、11 大乘、12 渡劫、13 人仙）
- 延寿丹 `pill_life1`…`pill_life4`；`pill_detox`（解毒/化丹毒）`pill_heart`（清心丹，降心魔）`pill_found`（固基丹）`pill_trib`（渡劫丹）`pill_insight`（悟道丹）
- 掉落表名：`herb` `ore` `core` `pill` `treasure` `manual` `equip` `rare` `legacy` `beast` `human` `boss` `chest`
- 初始功法 ID：`tunaju`（吐纳诀，凡阶主修）`changquan`（长拳，凡阶攻击）
- 妖兽基础 ID（与素材 `beast_<id>` 对应）：`wolf` `snake` `ape` `bird` `turtle` `golem` `ghost` `dragon`

## 战斗特性标识（FighterSpec.traits）
`undying`（每场一次致命伤保留 1 点生命）`fury_low`（生命低于 30% 时攻击 +50%）`burn_aura`（每回合灼烧敌方全体）`first_strike`（首回合先手且必暴击）`regen3` / `regen4`（每回合回复 3%/4% 生命）`poison_hit`（攻击附带中毒）`poison_immune` `pierce15` / `pierce40`（无视防御）`execute20`（斩杀生命低于 20% 的非 Boss）`reflect15`（反伤 15%）`crit_pierce`（暴击无视 25% 防御）`double_cast`（首个技能释放两次）`extra_turn`（首回合额外行动）`cd_minus`（冷却 -1）`leech_soul`（击杀回复 15% 灵力）`flee_sure`（逃跑必成）`adv_all`（攻击视为克制一切）`no_disadv`（不被克制）`realm_immune`（免疫境界压制）`aoe_basic`（普攻变全体）`stun_open`（开场困敌一回合）
