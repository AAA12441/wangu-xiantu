# 素材规格（ASSET_SPEC）

> 本文件由 `node scripts/generate-assets/manifest.mjs` 自动生成，请勿手改。完整逐项数据见 `public/assets/asset-manifest.json`。

## 通用规则

- 风格：2D 像素画，东方玄幻修仙，俯视 3/4 视角，硬边缘，有限色板，1px 深色描边，无抗锯齿。
- 素材 ID = 文件名（不含扩展名），全项目唯一；代码只按 ID 取图（`Assets.get(id)`）。
- 只用 PNG；需要透明的必须带 alpha；显示时整数倍放大、最近邻采样。
- 尺寸：图块 32×32、角色帧 32×48、精英 48×64、普通妖兽 32/64（现有 96）、首领 128+（现有 96）、头像 96×96（现有 80×96）、图标 32×32、特效帧 64×64。
- 帧图：横排或网格，帧尺寸写在同名 .json 的 `frameW/frameH`，动画写在 `anims`。

## 替换流程

1. 按下表 ID 准备同尺寸 PNG（可为整数倍尺寸，导入时会按最近邻缩回原尺寸）。
2. 放进任意文件夹，运行 `node scripts/generate-assets/import.mjs <文件夹> --source "作者/网址" --license "CC0"`。
3. 文件被复制进 `assets-import/`（会提交到仓库，重新生成素材时自动覆盖程序化版本），并在 THIRD_PARTY_ASSETS.md 中补登许可信息。
4. 运行 `npm run assets:validate` 验收。

## 规格总览

| 前缀 | 类别 | 中文 | 尺寸/帧 | 透明 | 朝向 | 布局 | 用途 |
|---|---|---|---|---|---|---|---|
| `char_` | characters | 角色分层图 | 256×240 帧 32×48 | 是 | 下/右/上（左向由右向镜像） | 8 列 × 5 行：行0 下(走4+站2) 行1 右 行2 上 行3 攻3/施法3/受击/倒地 行4 打坐2/御剑2/突破2 | 玩家与 NPC 的组合式外观；颜色用标记色在运行时替换 |
| `portrait_` | portraits | 人物半身像 | 80×96 | 是 | 正面略侧 | 单帧 | 人物卡、对话、榜单 |
| `beast_` | monsters | 妖兽 | 96×96 | 是 | 朝左 | 单帧（战斗中以呼吸、位移表现动作） | 战斗、秘境 |
| `boss_` | bosses | 首领妖兽 | 96×96 | 是 | 朝左 | 单帧 | 首领战（目标尺寸 128+，现为 96） |
| `worldmap_` | maps | 世界地图 | 480×624 | 否 | 俯视 | 单图 + 侧车 json（地点像素坐标） | 世界页可缩放地图 |
| `scene_|bg_|cover` | maps | 场景插画 |  | 否 | — | 单图 | 事件与结果弹窗插图、封面 |
| `trib_` | maps | 天劫背景 | 240×360 | 否 | — | 单图（竖屏） | 渡劫界面 |
| `tiles_` | tilesets | 图块集 |  | 是 | 俯视 3/4 | 32×32 网格，侧车 json 给出名称→索引或精灵矩形 | 局部场景、秘境 |
| `bld_` | buildings | 建筑 |  | 是 | 俯视 3/4 | 单图（部分含动画帧），侧车 json 给出占地、灯光 | 城镇、宗门（随等级变化） |
| `mapicon_` | ui | 地图图标 | 24×24 | 是 | — | 单帧 | 世界地图地点标记 |
| `ui_nav_home|world|char|sect|more|ic_` | ui | 界面图标 | 48×48 | 是 | — | 单帧（2 倍像素，CSS 显示 24×24） | 底部导航、顶栏、按钮 |
| `ui_` | ui | 界面框体 |  | 是 | — | 九宫格（侧车 json 的 slice 为切边像素；2 倍像素绘制） | 面板、按钮、页签、对话框等界面皮肤 |
| `frame_g` | ui | 品阶边框 | 36×36 | 是 | — | 单帧 | 物品格品阶边框（同时显示品阶文字） |
| `sect_` | ui | 宗门徽记 | 32×32 | 是 | — | 单帧 | 宗门列表 |
| `app_icon` | ui | 应用图标 |  | 是 | — | 单帧 | PWA 图标源 |
| `it_` | items | 物品图标 | 32×32 | 是 | — | 单帧 | 背包、商店、掉落 |
| `eq_` | equipment | 装备图标 | 32×32 | 是 | 斜 45° | 单帧 | 装备栏、背包 |
| `icon_` | skills | 功法类别图标 | 32×32 | 是 | — | 单帧 | 功法列表 |
| `fx_` | effects | 技能特效 |  帧 64×64 | 是 | 朝右（投射物） | 横排帧，侧车 json 给出 anims | 战斗 |

## 现有素材（538 项）

### bosses（8）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `boss_ape` | 96×96 | 1 | 程序生成 |
| `boss_bird` | 96×96 | 1 | 程序生成 |
| `boss_dragon` | 96×96 | 1 | 程序生成 |
| `boss_ghost` | 96×96 | 1 | 程序生成 |
| `boss_golem` | 96×96 | 1 | 程序生成 |
| `boss_snake` | 96×96 | 1 | 程序生成 |
| `boss_turtle` | 96×96 | 1 | 程序生成 |
| `boss_wolf` | 96×96 | 1 | 程序生成 |

### buildings（53）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `bld_alchemy_1` | 64×96 | 1 | 程序生成 |
| `bld_alchemy_2` | 64×96 | 1 | 程序生成 |
| `bld_alchemy_3` | 64×96 | 1 | 程序生成 |
| `bld_arena_1` | 96×64 | 1 | 程序生成 |
| `bld_arena_2` | 96×64 | 1 | 程序生成 |
| `bld_arena_3` | 96×64 | 1 | 程序生成 |
| `bld_ascend` | 128×96 | 1 | 程序生成 |
| `bld_auction` | 96×96 | 1 | 程序生成 |
| `bld_beast_1` | 96×64 | 1 | 程序生成 |
| `bld_beast_2` | 96×64 | 1 | 程序生成 |
| `bld_beast_3` | 96×64 | 1 | 程序生成 |
| `bld_cave` | 64×64 | 1 | 程序生成 |
| `bld_demon_hall` | 128×96 | 1 | 程序生成 |
| `bld_dorm_1` | 96×96 | 1 | 程序生成 |
| `bld_dorm_2` | 96×96 | 1 | 程序生成 |
| `bld_dorm_3` | 96×96 | 1 | 程序生成 |
| `bld_forge_1` | 64×96 | 1 | 程序生成 |
| `bld_forge_2` | 64×96 | 1 | 程序生成 |
| `bld_forge_3` | 64×96 | 1 | 程序生成 |
| `bld_garden_1` | 96×64 | 1 | 程序生成 |
| `bld_garden_2` | 96×64 | 1 | 程序生成 |
| `bld_garden_3` | 96×64 | 1 | 程序生成 |
| `bld_gate` | 96×96 | 1 | 程序生成 |
| `bld_guild` | 96×96 | 1 | 程序生成 |
| `bld_hall_1` | 128×96 | 1 | 程序生成 |
| `bld_hall_2` | 128×96 | 1 | 程序生成 |
| `bld_hall_3` | 128×128 | 1 | 程序生成 |
| `bld_house` | 64×64 | 1 | 程序生成 |
| `bld_house2` | 64×64 | 1 | 程序生成 |
| `bld_hut` | 64×64 | 1 | 程序生成 |
| `bld_hut2` | 64×64 | 1 | 程序生成 |
| `bld_inn` | 96×96 | 1 | 程序生成 |
| `bld_library_1` | 64×96 | 1 | 程序生成 |
| `bld_library_2` | 64×96 | 1 | 程序生成 |
| `bld_library_3` | 64×96 | 1 | 程序生成 |
| `bld_market` | 96×96 | 1 | 程序生成 |
| `bld_mine_1` | 64×64 | 1 | 程序生成 |
| `bld_mine_2` | 64×64 | 1 | 程序生成 |
| `bld_mine_3` | 64×64 | 1 | 程序生成 |
| `bld_pagoda` | 64×128 | 1 | 程序生成 |
| `bld_portal` | 192×96 | 3 | 程序生成 |
| `bld_qi_1` | 64×64 | 1 | 程序生成 |
| `bld_qi_2` | 64×64 | 1 | 程序生成 |
| `bld_qi_3` | 64×64 | 1 | 程序生成 |
| `bld_shrine_ruin` | 64×64 | 1 | 程序生成 |
| `bld_temple` | 128×96 | 1 | 程序生成 |
| `bld_tomb` | 96×96 | 1 | 程序生成 |
| `bld_vault_1` | 64×96 | 1 | 程序生成 |
| `bld_vault_2` | 64×96 | 1 | 程序生成 |
| `bld_vault_3` | 64×96 | 1 | 程序生成 |
| `bld_ward_1` | 64×96 | 1 | 程序生成 |
| `bld_ward_2` | 64×96 | 1 | 程序生成 |
| `bld_ward_3` | 64×96 | 1 | 程序生成 |

### characters（25）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `char_acc_halo` | 256×240 | 40 | 已导入 |
| `char_acc_hat` | 256×240 | 40 | 已导入 |
| `char_acc_mask` | 256×240 | 40 | 已导入 |
| `char_body_f` | 256×240 | 40 | 已导入 |
| `char_body_m` | 256×240 | 40 | 已导入 |
| `char_fx_fly` | 256×240 | 40 | 已导入 |
| `char_hair_0` | 256×240 | 40 | 已导入 |
| `char_hair_1` | 256×240 | 40 | 已导入 |
| `char_hair_2` | 256×240 | 40 | 已导入 |
| `char_hair_3` | 256×240 | 40 | 已导入 |
| `char_hair_4` | 256×240 | 40 | 已导入 |
| `char_hair_5` | 256×240 | 40 | 程序生成 |
| `char_hair_6` | 256×240 | 40 | 已导入 |
| `char_hair_7` | 256×240 | 40 | 已导入 |
| `char_outfit_cloth` | 256×240 | 40 | 已导入 |
| `char_outfit_demon` | 256×240 | 40 | 已导入 |
| `char_outfit_fayi` | 256×240 | 40 | 已导入 |
| `char_outfit_martial` | 256×240 | 40 | 已导入 |
| `char_outfit_monk` | 256×240 | 40 | 已导入 |
| `char_outfit_noble` | 256×240 | 40 | 已导入 |
| `char_outfit_robe` | 256×240 | 40 | 已导入 |
| `char_weapon_blade` | 256×240 | 40 | 程序生成 |
| `char_weapon_fan` | 256×240 | 40 | 程序生成 |
| `char_weapon_staff` | 256×240 | 40 | 程序生成 |
| `char_weapon_sword` | 256×240 | 40 | 程序生成 |

### effects（26）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `fx_array` | 512×64 | 8 | 程序生成 |
| `fx_beam` | 448×64 | 7 | 程序生成 |
| `fx_bolt` | 448×64 | 7 | 程序生成 |
| `fx_chaos` | 512×64 | 8 | 程序生成 |
| `fx_crit` | 448×64 | 7 | 程序生成 |
| `fx_dark` | 448×64 | 7 | 程序生成 |
| `fx_flame` | 512×64 | 8 | 程序生成 |
| `fx_frost` | 512×64 | 8 | 程序生成 |
| `fx_heal` | 512×64 | 8 | 程序生成 |
| `fx_hit` | 384×64 | 6 | 程序生成 |
| `fx_levelup` | 512×64 | 8 | 程序生成 |
| `fx_light` | 512×64 | 8 | 程序生成 |
| `fx_orb` | 448×64 | 7 | 程序生成 |
| `fx_poison` | 512×64 | 8 | 程序生成 |
| `fx_quake` | 512×64 | 8 | 程序生成 |
| `fx_shield` | 512×64 | 8 | 程序生成 |
| `fx_slash` | 384×64 | 6 | 程序生成 |
| `fx_soul` | 512×64 | 8 | 程序生成 |
| `fx_sword` | 448×64 | 7 | 程序生成 |
| `fx_swordqi` | 448×64 | 7 | 程序生成 |
| `fx_thunder` | 448×64 | 7 | 程序生成 |
| `fx_time` | 512×64 | 8 | 程序生成 |
| `fx_treasure` | 512×64 | 8 | 程序生成 |
| `fx_void` | 512×64 | 8 | 程序生成 |
| `fx_wave` | 512×64 | 8 | 程序生成 |
| `fx_wind` | 512×64 | 8 | 程序生成 |

### equipment（97）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `eq_amulet6` | 32×32 | 1 | 程序生成 |
| `eq_armor1` | 32×32 | 1 | 程序生成 |
| `eq_armor10` | 32×32 | 1 | 程序生成 |
| `eq_armor2` | 32×32 | 1 | 程序生成 |
| `eq_armor3` | 32×32 | 1 | 程序生成 |
| `eq_armor4` | 32×32 | 1 | 程序生成 |
| `eq_armor5` | 32×32 | 1 | 程序生成 |
| `eq_armor6` | 32×32 | 1 | 程序生成 |
| `eq_armor7` | 32×32 | 1 | 程序生成 |
| `eq_armor8` | 32×32 | 1 | 程序生成 |
| `eq_armor9` | 32×32 | 1 | 程序生成 |
| `eq_bag1` | 32×32 | 1 | 程序生成 |
| `eq_bag2` | 32×32 | 1 | 程序生成 |
| `eq_bag3` | 32×32 | 1 | 程序生成 |
| `eq_bag5` | 32×32 | 1 | 程序生成 |
| `eq_bag8` | 32×32 | 1 | 程序生成 |
| `eq_bell2` | 32×32 | 1 | 程序生成 |
| `eq_bell6` | 32×32 | 1 | 程序生成 |
| `eq_bell9` | 32×32 | 1 | 程序生成 |
| `eq_blade1` | 32×32 | 1 | 程序生成 |
| `eq_blade2` | 32×32 | 1 | 程序生成 |
| `eq_blade3` | 32×32 | 1 | 程序生成 |
| `eq_blade6` | 32×32 | 1 | 程序生成 |
| `eq_blade9` | 32×32 | 1 | 程序生成 |
| `eq_boat1` | 32×32 | 1 | 程序生成 |
| `eq_boat2` | 32×32 | 1 | 程序生成 |
| `eq_boat4` | 32×32 | 1 | 程序生成 |
| `eq_boat7` | 32×32 | 1 | 程序生成 |
| `eq_boat9` | 32×32 | 1 | 程序生成 |
| `eq_bracelet2` | 32×32 | 1 | 程序生成 |
| `eq_bracelet4` | 32×32 | 1 | 程序生成 |
| `eq_bracelet6` | 32×32 | 1 | 程序生成 |
| `eq_bracelet8` | 32×32 | 1 | 程序生成 |
| `eq_cauldron4` | 32×32 | 1 | 程序生成 |
| `eq_cauldron8` | 32×32 | 1 | 程序生成 |
| `eq_crystal10` | 32×32 | 1 | 程序生成 |
| `eq_crystal8` | 32×32 | 1 | 程序生成 |
| `eq_disc3` | 32×32 | 1 | 程序生成 |
| `eq_disc6` | 32×32 | 1 | 程序生成 |
| `eq_fan3` | 32×32 | 1 | 程序生成 |
| `eq_fan6` | 32×32 | 1 | 程序生成 |
| `eq_furnace1` | 32×32 | 1 | 程序生成 |
| `eq_furnace2` | 32×32 | 1 | 程序生成 |
| `eq_furnace5` | 32×32 | 1 | 程序生成 |
| `eq_gourd3` | 32×32 | 1 | 程序生成 |
| `eq_gourd6` | 32×32 | 1 | 程序生成 |
| `eq_hulu4` | 32×32 | 1 | 程序生成 |
| `eq_hulu8` | 32×32 | 1 | 程序生成 |
| `eq_lotus10` | 32×32 | 1 | 程序生成 |
| `eq_lotus5` | 32×32 | 1 | 程序生成 |
| `eq_lotus8` | 32×32 | 1 | 程序生成 |
| `eq_mirror1` | 32×32 | 1 | 程序生成 |
| `eq_mirror5` | 32×32 | 1 | 程序生成 |
| `eq_mirror9` | 32×32 | 1 | 程序生成 |
| `eq_pagoda10` | 32×32 | 1 | 程序生成 |
| `eq_pagoda4` | 32×32 | 1 | 程序生成 |
| `eq_pagoda7` | 32×32 | 1 | 程序生成 |
| `eq_pendant1` | 32×32 | 1 | 程序生成 |
| `eq_pendant3` | 32×32 | 1 | 程序生成 |
| `eq_pendant5` | 32×32 | 1 | 程序生成 |
| `eq_pendant7` | 32×32 | 1 | 程序生成 |
| `eq_pendant9` | 32×32 | 1 | 程序生成 |
| `eq_ring10` | 32×32 | 1 | 程序生成 |
| `eq_ring2` | 32×32 | 1 | 程序生成 |
| `eq_ring4` | 32×32 | 1 | 程序生成 |
| `eq_ring6` | 32×32 | 1 | 程序生成 |
| `eq_ring8` | 32×32 | 1 | 程序生成 |
| `eq_robe1` | 32×32 | 1 | 程序生成 |
| `eq_robe10` | 32×32 | 1 | 程序生成 |
| `eq_robe2` | 32×32 | 1 | 程序生成 |
| `eq_robe3` | 32×32 | 1 | 程序生成 |
| `eq_robe4` | 32×32 | 1 | 程序生成 |
| `eq_robe5` | 32×32 | 1 | 程序生成 |
| `eq_robe6` | 32×32 | 1 | 程序生成 |
| `eq_robe7` | 32×32 | 1 | 程序生成 |
| `eq_robe8` | 32×32 | 1 | 程序生成 |
| `eq_robe9` | 32×32 | 1 | 程序生成 |
| `eq_seal3` | 32×32 | 1 | 程序生成 |
| `eq_seal7` | 32×32 | 1 | 程序生成 |
| `eq_sring10` | 32×32 | 1 | 程序生成 |
| `eq_sring4` | 32×32 | 1 | 程序生成 |
| `eq_sring6` | 32×32 | 1 | 程序生成 |
| `eq_sring7` | 32×32 | 1 | 程序生成 |
| `eq_sring9` | 32×32 | 1 | 程序生成 |
| `eq_staff2` | 32×32 | 1 | 程序生成 |
| `eq_staff4` | 32×32 | 1 | 程序生成 |
| `eq_staff5` | 32×32 | 1 | 程序生成 |
| `eq_staff7` | 32×32 | 1 | 程序生成 |
| `eq_sword1` | 32×32 | 1 | 程序生成 |
| `eq_sword10` | 32×32 | 1 | 程序生成 |
| `eq_sword2` | 32×32 | 1 | 程序生成 |
| `eq_sword3` | 32×32 | 1 | 程序生成 |
| `eq_sword4` | 32×32 | 1 | 程序生成 |
| `eq_sword6` | 32×32 | 1 | 程序生成 |
| `eq_sword8` | 32×32 | 1 | 程序生成 |
| `eq_whisk5` | 32×32 | 1 | 程序生成 |
| `eq_whisk8` | 32×32 | 1 | 程序生成 |

### items（151）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `it_array_kill1` | 32×32 | 1 | 程序生成 |
| `it_array_kill2` | 32×32 | 1 | 程序生成 |
| `it_array_kill3` | 32×32 | 1 | 程序生成 |
| `it_array_qi1` | 32×32 | 1 | 程序生成 |
| `it_array_qi2` | 32×32 | 1 | 程序生成 |
| `it_array_qi3` | 32×32 | 1 | 程序生成 |
| `it_array_qi4` | 32×32 | 1 | 程序生成 |
| `it_array_trap1` | 32×32 | 1 | 程序生成 |
| `it_array_trap2` | 32×32 | 1 | 程序生成 |
| `it_array_trap3` | 32×32 | 1 | 程序生成 |
| `it_array_trib1` | 32×32 | 1 | 程序生成 |
| `it_array_trib2` | 32×32 | 1 | 程序生成 |
| `it_array_trib3` | 32×32 | 1 | 程序生成 |
| `it_array_ward1` | 32×32 | 1 | 程序生成 |
| `it_array_ward2` | 32×32 | 1 | 程序生成 |
| `it_array_ward3` | 32×32 | 1 | 程序生成 |
| `it_beast_food` | 32×32 | 1 | 程序生成 |
| `it_chaos` | 32×32 | 1 | 程序生成 |
| `it_core1` | 32×32 | 1 | 程序生成 |
| `it_core2` | 32×32 | 1 | 程序生成 |
| `it_core3` | 32×32 | 1 | 程序生成 |
| `it_core4` | 32×32 | 1 | 程序生成 |
| `it_core5` | 32×32 | 1 | 程序生成 |
| `it_core6` | 32×32 | 1 | 程序生成 |
| `it_core7` | 32×32 | 1 | 程序生成 |
| `it_core8` | 32×32 | 1 | 程序生成 |
| `it_core9` | 32×32 | 1 | 程序生成 |
| `it_egg_ape` | 32×32 | 1 | 程序生成 |
| `it_egg_bird` | 32×32 | 1 | 程序生成 |
| `it_egg_dragon` | 32×32 | 1 | 程序生成 |
| `it_egg_ghost` | 32×32 | 1 | 程序生成 |
| `it_egg_golem` | 32×32 | 1 | 程序生成 |
| `it_egg_snake` | 32×32 | 1 | 程序生成 |
| `it_egg_turtle` | 32×32 | 1 | 程序生成 |
| `it_egg_wolf` | 32×32 | 1 | 程序生成 |
| `it_herb1` | 32×32 | 1 | 程序生成 |
| `it_herb2` | 32×32 | 1 | 程序生成 |
| `it_herb3` | 32×32 | 1 | 程序生成 |
| `it_herb4` | 32×32 | 1 | 程序生成 |
| `it_herb5` | 32×32 | 1 | 程序生成 |
| `it_herb6` | 32×32 | 1 | 程序生成 |
| `it_herb7` | 32×32 | 1 | 程序生成 |
| `it_herb8` | 32×32 | 1 | 程序生成 |
| `it_herb9` | 32×32 | 1 | 程序生成 |
| `it_lingshi_ore` | 32×32 | 1 | 程序生成 |
| `it_map_fragment` | 32×32 | 1 | 程序生成 |
| `it_ore1` | 32×32 | 1 | 程序生成 |
| `it_ore2` | 32×32 | 1 | 程序生成 |
| `it_ore3` | 32×32 | 1 | 程序生成 |
| `it_ore4` | 32×32 | 1 | 程序生成 |
| `it_ore5` | 32×32 | 1 | 程序生成 |
| `it_ore6` | 32×32 | 1 | 程序生成 |
| `it_ore7` | 32×32 | 1 | 程序生成 |
| `it_ore8` | 32×32 | 1 | 程序生成 |
| `it_pill_atk` | 32×32 | 1 | 程序生成 |
| `it_pill_bone` | 32×32 | 1 | 程序生成 |
| `it_pill_break10` | 32×32 | 1 | 程序生成 |
| `it_pill_break11` | 32×32 | 1 | 程序生成 |
| `it_pill_break12` | 32×32 | 1 | 程序生成 |
| `it_pill_break13` | 32×32 | 1 | 程序生成 |
| `it_pill_break4` | 32×32 | 1 | 程序生成 |
| `it_pill_break5` | 32×32 | 1 | 程序生成 |
| `it_pill_break6` | 32×32 | 1 | 程序生成 |
| `it_pill_break7` | 32×32 | 1 | 程序生成 |
| `it_pill_break8` | 32×32 | 1 | 程序生成 |
| `it_pill_break9` | 32×32 | 1 | 程序生成 |
| `it_pill_cult1` | 32×32 | 1 | 程序生成 |
| `it_pill_cult2` | 32×32 | 1 | 程序生成 |
| `it_pill_def` | 32×32 | 1 | 程序生成 |
| `it_pill_detox` | 32×32 | 1 | 程序生成 |
| `it_pill_found` | 32×32 | 1 | 程序生成 |
| `it_pill_heal1` | 32×32 | 1 | 程序生成 |
| `it_pill_heal2` | 32×32 | 1 | 程序生成 |
| `it_pill_heal3` | 32×32 | 1 | 程序生成 |
| `it_pill_heal4` | 32×32 | 1 | 程序生成 |
| `it_pill_heal5` | 32×32 | 1 | 程序生成 |
| `it_pill_heal6` | 32×32 | 1 | 程序生成 |
| `it_pill_heart` | 32×32 | 1 | 程序生成 |
| `it_pill_injury` | 32×32 | 1 | 程序生成 |
| `it_pill_insight` | 32×32 | 1 | 程序生成 |
| `it_pill_life1` | 32×32 | 1 | 程序生成 |
| `it_pill_life2` | 32×32 | 1 | 程序生成 |
| `it_pill_life3` | 32×32 | 1 | 程序生成 |
| `it_pill_life4` | 32×32 | 1 | 程序生成 |
| `it_pill_mp1` | 32×32 | 1 | 程序生成 |
| `it_pill_mp2` | 32×32 | 1 | 程序生成 |
| `it_pill_mp3` | 32×32 | 1 | 程序生成 |
| `it_pill_mp4` | 32×32 | 1 | 程序生成 |
| `it_pill_mp5` | 32×32 | 1 | 程序生成 |
| `it_pill_mp6` | 32×32 | 1 | 程序生成 |
| `it_pill_qi1` | 32×32 | 1 | 程序生成 |
| `it_pill_qi2` | 32×32 | 1 | 程序生成 |
| `it_pill_qi3` | 32×32 | 1 | 程序生成 |
| `it_pill_qi4` | 32×32 | 1 | 程序生成 |
| `it_pill_qi5` | 32×32 | 1 | 程序生成 |
| `it_pill_qi6` | 32×32 | 1 | 程序生成 |
| `it_pill_qi7` | 32×32 | 1 | 程序生成 |
| `it_pill_qi8` | 32×32 | 1 | 程序生成 |
| `it_pill_qi9` | 32×32 | 1 | 程序生成 |
| `it_pill_soul` | 32×32 | 1 | 程序生成 |
| `it_pill_spd` | 32×32 | 1 | 程序生成 |
| `it_pill_trib` | 32×32 | 1 | 程序生成 |
| `it_pill_wu` | 32×32 | 1 | 程序生成 |
| `it_pill_xin` | 32×32 | 1 | 程序生成 |
| `it_seed1` | 32×32 | 1 | 程序生成 |
| `it_seed2` | 32×32 | 1 | 程序生成 |
| `it_seed3` | 32×32 | 1 | 程序生成 |
| `it_seed4` | 32×32 | 1 | 程序生成 |
| `it_seed5` | 32×32 | 1 | 程序生成 |
| `it_seed6` | 32×32 | 1 | 程序生成 |
| `it_shard` | 32×32 | 1 | 程序生成 |
| `it_tali_escape` | 32×32 | 1 | 程序生成 |
| `it_tali_fire1` | 32×32 | 1 | 程序生成 |
| `it_tali_fire2` | 32×32 | 1 | 程序生成 |
| `it_tali_fire3` | 32×32 | 1 | 程序生成 |
| `it_tali_fire4` | 32×32 | 1 | 程序生成 |
| `it_tali_haste` | 32×32 | 1 | 程序生成 |
| `it_tali_heal1` | 32×32 | 1 | 程序生成 |
| `it_tali_heal2` | 32×32 | 1 | 程序生成 |
| `it_tali_heal3` | 32×32 | 1 | 程序生成 |
| `it_tali_ice1` | 32×32 | 1 | 程序生成 |
| `it_tali_ice2` | 32×32 | 1 | 程序生成 |
| `it_tali_ice3` | 32×32 | 1 | 程序生成 |
| `it_tali_seal` | 32×32 | 1 | 程序生成 |
| `it_tali_shield1` | 32×32 | 1 | 程序生成 |
| `it_tali_shield2` | 32×32 | 1 | 程序生成 |
| `it_tali_shield3` | 32×32 | 1 | 程序生成 |
| `it_tali_sword1` | 32×32 | 1 | 程序生成 |
| `it_tali_sword2` | 32×32 | 1 | 程序生成 |
| `it_tali_sword3` | 32×32 | 1 | 程序生成 |
| `it_tali_sword4` | 32×32 | 1 | 程序生成 |
| `it_tali_thunder1` | 32×32 | 1 | 程序生成 |
| `it_tali_thunder2` | 32×32 | 1 | 程序生成 |
| `it_tali_thunder3` | 32×32 | 1 | 程序生成 |
| `it_tali_thunder4` | 32×32 | 1 | 程序生成 |
| `it_tali_weak` | 32×32 | 1 | 程序生成 |
| `it_token_shengxian` | 32×32 | 1 | 程序生成 |
| `it_token_shenyu` | 32×32 | 1 | 程序生成 |
| `it_tr_hunmu` | 32×32 | 1 | 程序生成 |
| `it_tr_jinlian` | 32×32 | 1 | 程序生成 |
| `it_tr_lingru` | 32×32 | 1 | 程序生成 |
| `it_tr_longxue` | 32×32 | 1 | 程序生成 |
| `it_tr_puti` | 32×32 | 1 | 程序生成 |
| `it_tr_qinglian` | 32×32 | 1 | 程序生成 |
| `it_tr_shisui` | 32×32 | 1 | 程序生成 |
| `it_tr_shoutao` | 32×32 | 1 | 程序生成 |
| `it_tr_wudaocha` | 32×32 | 1 | 程序生成 |
| `it_tr_xiling` | 32×32 | 1 | 程序生成 |
| `it_tr_zhuguo` | 32×32 | 1 | 程序生成 |
| `it_tr_ziqi` | 32×32 | 1 | 程序生成 |
| `it_xianjing_ore` | 32×32 | 1 | 程序生成 |

### maps（33）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `bg_break` | 240×360 | 1 | 程序生成 |
| `bg_death` | 240×360 | 1 | 程序生成 |
| `cover` | 240×360 | 1 | 程序生成 |
| `scene_cave` | 300×200 | 1 | 程序生成 |
| `scene_city` | 300×200 | 1 | 程序生成 |
| `scene_forbidden` | 300×200 | 1 | 程序生成 |
| `scene_forest` | 300×200 | 1 | 程序生成 |
| `scene_market` | 300×200 | 1 | 程序生成 |
| `scene_mine` | 300×200 | 1 | 程序生成 |
| `scene_mount` | 300×200 | 1 | 程序生成 |
| `scene_ruin` | 300×200 | 1 | 程序生成 |
| `scene_sect` | 300×200 | 1 | 程序生成 |
| `scene_star` | 300×200 | 1 | 程序生成 |
| `scene_t2` | 300×200 | 1 | 程序生成 |
| `scene_t3` | 300×200 | 1 | 程序生成 |
| `scene_village` | 300×200 | 1 | 程序生成 |
| `trib_ancient` | 240×360 | 1 | 程序生成 |
| `trib_chaos` | 240×360 | 1 | 程序生成 |
| `trib_dao` | 240×360 | 1 | 程序生成 |
| `trib_emperor` | 240×360 | 1 | 程序生成 |
| `trib_five` | 240×360 | 1 | 程序生成 |
| `trib_heart` | 240×360 | 1 | 程序生成 |
| `trib_immortal` | 240×360 | 1 | 程序生成 |
| `trib_nine` | 240×360 | 1 | 程序生成 |
| `trib_thunder` | 240×360 | 1 | 程序生成 |
| `worldmap_0` | 480×624 | 1 | 已导入 |
| `worldmap_1` | 480×624 | 1 | 已导入 |
| `worldmap_2` | 480×624 | 1 | 已导入 |
| `worldmap_3` | 480×624 | 1 | 已导入 |
| `worldmap_4` | 480×624 | 1 | 已导入 |
| `worldmap_5` | 480×624 | 1 | 已导入 |
| `worldmap_6` | 480×624 | 1 | 已导入 |
| `worldmap_7` | 480×624 | 1 | 已导入 |

### monsters（8）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `beast_ape` | 96×96 | 1 | 程序生成 |
| `beast_bird` | 96×96 | 1 | 程序生成 |
| `beast_dragon` | 96×96 | 1 | 程序生成 |
| `beast_ghost` | 96×96 | 1 | 程序生成 |
| `beast_golem` | 96×96 | 1 | 程序生成 |
| `beast_snake` | 96×96 | 1 | 程序生成 |
| `beast_turtle` | 96×96 | 1 | 程序生成 |
| `beast_wolf` | 96×96 | 1 | 程序生成 |

### portraits（38）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `portrait_f_01` | 80×96 | 1 | 程序生成 |
| `portrait_f_02` | 80×96 | 1 | 程序生成 |
| `portrait_f_03` | 80×96 | 1 | 程序生成 |
| `portrait_f_04` | 80×96 | 1 | 程序生成 |
| `portrait_f_05` | 80×96 | 1 | 程序生成 |
| `portrait_f_06` | 80×96 | 1 | 程序生成 |
| `portrait_f_07` | 80×96 | 1 | 程序生成 |
| `portrait_f_08` | 80×96 | 1 | 程序生成 |
| `portrait_f_09` | 80×96 | 1 | 程序生成 |
| `portrait_f_10` | 80×96 | 1 | 程序生成 |
| `portrait_f_11` | 80×96 | 1 | 程序生成 |
| `portrait_f_12` | 80×96 | 1 | 程序生成 |
| `portrait_f_13` | 80×96 | 1 | 程序生成 |
| `portrait_f_14` | 80×96 | 1 | 程序生成 |
| `portrait_f_15` | 80×96 | 1 | 程序生成 |
| `portrait_f_16` | 80×96 | 1 | 程序生成 |
| `portrait_m_01` | 80×96 | 1 | 程序生成 |
| `portrait_m_02` | 80×96 | 1 | 程序生成 |
| `portrait_m_03` | 80×96 | 1 | 程序生成 |
| `portrait_m_04` | 80×96 | 1 | 程序生成 |
| `portrait_m_05` | 80×96 | 1 | 程序生成 |
| `portrait_m_06` | 80×96 | 1 | 程序生成 |
| `portrait_m_07` | 80×96 | 1 | 程序生成 |
| `portrait_m_08` | 80×96 | 1 | 程序生成 |
| `portrait_m_09` | 80×96 | 1 | 程序生成 |
| `portrait_m_10` | 80×96 | 1 | 程序生成 |
| `portrait_m_11` | 80×96 | 1 | 程序生成 |
| `portrait_m_12` | 80×96 | 1 | 程序生成 |
| `portrait_m_13` | 80×96 | 1 | 程序生成 |
| `portrait_m_14` | 80×96 | 1 | 程序生成 |
| `portrait_m_15` | 80×96 | 1 | 程序生成 |
| `portrait_m_16` | 80×96 | 1 | 程序生成 |
| `portrait_my_1` | 80×96 | 1 | 程序生成 |
| `portrait_my_2` | 80×96 | 1 | 程序生成 |
| `portrait_my_3` | 80×96 | 1 | 程序生成 |
| `portrait_my_4` | 80×96 | 1 | 程序生成 |
| `portrait_my_5` | 80×96 | 1 | 程序生成 |
| `portrait_my_6` | 80×96 | 1 | 程序生成 |

### skills（9）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `icon_array` | 32×32 | 1 | 程序生成 |
| `icon_atk` | 32×32 | 1 | 程序生成 |
| `icon_aux` | 32×32 | 1 | 程序生成 |
| `icon_body` | 32×32 | 1 | 程序生成 |
| `icon_def` | 32×32 | 1 | 程序生成 |
| `icon_forbid` | 32×32 | 1 | 程序生成 |
| `icon_main` | 32×32 | 1 | 程序生成 |
| `icon_move` | 32×32 | 1 | 程序生成 |
| `icon_soul` | 32×32 | 1 | 程序生成 |

### tilesets（3）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `tiles_decor` | 256×96 | 24 | 程序生成 |
| `tiles_ground` | 512×192 | 96 | 程序生成 |
| `tiles_props` | 512×256 | 1 | 程序生成 |

### ui（87）

| ID | 尺寸 | 帧 | 状态 |
|---|---|---|---|
| `app_icon` | 64×64 | 1 | 程序生成 |
| `frame_g1` | 36×36 | 1 | 已导入 |
| `frame_g10` | 36×36 | 1 | 已导入 |
| `frame_g2` | 36×36 | 1 | 已导入 |
| `frame_g3` | 36×36 | 1 | 已导入 |
| `frame_g4` | 36×36 | 1 | 已导入 |
| `frame_g5` | 36×36 | 1 | 已导入 |
| `frame_g6` | 36×36 | 1 | 已导入 |
| `frame_g7` | 36×36 | 1 | 已导入 |
| `frame_g8` | 36×36 | 1 | 已导入 |
| `frame_g9` | 36×36 | 1 | 已导入 |
| `mapicon_battlefield` | 24×24 | 1 | 程序生成 |
| `mapicon_cave` | 24×24 | 1 | 程序生成 |
| `mapicon_city` | 24×24 | 1 | 程序生成 |
| `mapicon_demon` | 24×24 | 1 | 程序生成 |
| `mapicon_event` | 24×24 | 1 | 程序生成 |
| `mapicon_forbidden` | 24×24 | 1 | 程序生成 |
| `mapicon_forest` | 24×24 | 1 | 程序生成 |
| `mapicon_island` | 24×24 | 1 | 程序生成 |
| `mapicon_lock` | 24×24 | 1 | 程序生成 |
| `mapicon_mine` | 24×24 | 1 | 程序生成 |
| `mapicon_mountain` | 24×24 | 1 | 程序生成 |
| `mapicon_player` | 24×24 | 1 | 程序生成 |
| `mapicon_rift` | 24×24 | 1 | 程序生成 |
| `mapicon_road` | 24×24 | 1 | 程序生成 |
| `mapicon_ruin` | 24×24 | 1 | 程序生成 |
| `mapicon_secret` | 24×24 | 1 | 程序生成 |
| `mapicon_sect` | 24×24 | 1 | 程序生成 |
| `mapicon_star` | 24×24 | 1 | 程序生成 |
| `mapicon_tomb` | 24×24 | 1 | 程序生成 |
| `mapicon_town` | 24×24 | 1 | 程序生成 |
| `sect_0` | 32×32 | 1 | 程序生成 |
| `sect_1` | 32×32 | 1 | 程序生成 |
| `sect_2` | 32×32 | 1 | 程序生成 |
| `sect_3` | 32×32 | 1 | 程序生成 |
| `sect_4` | 32×32 | 1 | 程序生成 |
| `sect_5` | 32×32 | 1 | 程序生成 |
| `sect_6` | 32×32 | 1 | 程序生成 |
| `sect_7` | 32×32 | 1 | 程序生成 |
| `ui_advice` | 48×48 | 1 | 已导入 |
| `ui_bar` | 48×24 | 1 | 已导入 |
| `ui_bg` | 64×64 | 1 | 已导入 |
| `ui_btn` | 48×48 | 1 | 已导入 |
| `ui_btn_danger` | 48×48 | 1 | 已导入 |
| `ui_btn_down` | 48×48 | 1 | 已导入 |
| `ui_btn_ghost` | 48×48 | 1 | 已导入 |
| `ui_btn_jade` | 48×48 | 1 | 已导入 |
| `ui_btn_pri` | 48×48 | 1 | 已导入 |
| `ui_dialog` | 48×48 | 1 | 已导入 |
| `ui_divider` | 96×16 | 1 | 已导入 |
| `ui_dot` | 16×16 | 1 | 已导入 |
| `ui_face` | 48×48 | 1 | 已导入 |
| `ui_header` | 48×48 | 1 | 已导入 |
| `ui_ic_auto` | 48×48 | 1 | 已导入 |
| `ui_ic_back` | 48×48 | 1 | 已导入 |
| `ui_ic_bag` | 48×48 | 1 | 已导入 |
| `ui_ic_check` | 48×48 | 1 | 已导入 |
| `ui_ic_close` | 48×48 | 1 | 已导入 |
| `ui_ic_codex` | 48×48 | 1 | 已导入 |
| `ui_ic_craft` | 48×48 | 1 | 已导入 |
| `ui_ic_fast` | 48×48 | 1 | 已导入 |
| `ui_ic_lock` | 48×48 | 1 | 已导入 |
| `ui_ic_pause` | 48×48 | 1 | 已导入 |
| `ui_ic_people` | 48×48 | 1 | 已导入 |
| `ui_ic_play` | 48×48 | 1 | 已导入 |
| `ui_ic_rank` | 48×48 | 1 | 已导入 |
| `ui_ic_save` | 48×48 | 1 | 已导入 |
| `ui_ic_settings` | 48×48 | 1 | 已导入 |
| `ui_ic_stone` | 48×48 | 1 | 已导入 |
| `ui_ic_tech` | 48×48 | 1 | 已导入 |
| `ui_ic_trade` | 48×48 | 1 | 已导入 |
| `ui_ic_warn` | 48×48 | 1 | 已导入 |
| `ui_input` | 48×48 | 1 | 已导入 |
| `ui_list` | 48×48 | 1 | 已导入 |
| `ui_nav` | 48×48 | 1 | 已导入 |
| `ui_nav_char` | 48×48 | 1 | 已导入 |
| `ui_nav_home` | 48×48 | 1 | 已导入 |
| `ui_nav_more` | 48×48 | 1 | 已导入 |
| `ui_nav_on` | 48×16 | 1 | 已导入 |
| `ui_nav_sect` | 48×48 | 1 | 已导入 |
| `ui_nav_world` | 48×48 | 1 | 已导入 |
| `ui_panel` | 48×48 | 1 | 已导入 |
| `ui_slot` | 48×48 | 1 | 已导入 |
| `ui_tab` | 48×48 | 1 | 已导入 |
| `ui_tab_on` | 48×48 | 1 | 已导入 |
| `ui_tag` | 24×24 | 1 | 已导入 |
| `ui_toast` | 48×48 | 1 | 程序生成 |

## 待补充素材（愿望单）

| ID | 中文 | 用途 | 提示词 | 优先级 |
|---|---|---|---|---|
| `bgm_title` | 标题曲 | 标题画面（现为实时合成五声音阶） | 古琴与箫，空灵悠远，可循环 / guqin and xiao flute, ethereal, loopable | 2 |
| `bgm_battle` | 战斗曲 | 战斗（现为实时合成） | 琵琶与鼓，急促，可循环 / pipa and drums, urgent, loopable | 2 |
| `sfx_thunder` | 天雷 | 渡劫（现为合成噪声） | 近距离雷击 / close thunder strike | 3 |
| `boss_dragon_128` | 真龙首领（128px） | 高境界首领战 | 像素真龙，盘旋，128×128 / pixel art coiling dragon boss 128x128 | 2 |
| `npc_elite_48x64` | 精英人物 48×64 | 宗主、老祖等精英 NPC（现用 32×48 组合角色） | 像素精英修士 48×64，八方向 / pixel art elite cultivator 48x64 | 3 |

### 地区地图（v1.0.0-alpha.3 新增需求）

地区地图（`src/render/region/RegionMapView.tsx`）暂时用 `tiles_ground` 与 `tiles_props` 拼接地形，地点用现有道具精灵加分类色底。下面这些是专用素材的愿望单，**目前均未生成**。拿到图后放进 `public/assets/` 对应目录，再运行 `npm run assets:registry` 即可替换。

| ID | 中文 | 规格 | ChatGPT 提示词 | 优先级 |
|---|---|---|---|---|
| `tiles_region_16` | 地区地形图块集 | 16×16 每格，16 列，透明背景 PNG；平原/林地/丘陵/山地/水域/滩涂/沼泽/沙地/雪原/熔岩/虚空 各 4 种变体 + 道路/桥/小径的自动拼接边角 | Pixel art top-down terrain tileset, 16x16 tiles in a 16-column grid, Chinese xianxia fantasy, muted ink-wash palette; rows: plains, forest, hills, mountains, water, shore, marsh, sand, snow, lava, void (4 variants each), plus dirt road / wooden bridge / faint hidden path autotile pieces; crisp pixels, no anti-aliasing, transparent background | 1 |
| `siteicon_*_24` | 地点图标（约 70 种） | 24×24 每个，打包为 8 列精灵表，透明背景；ID 与 `src/data/sites.ts` 的 `SITE_KIND` 一致（village、town、inn、pharmacy、fangshi、auction、dongfu、vein、herbvalley、ruinsect、mijing、voidrift……） | Pixel art map icon sprite sheet, 24x24 each, 8 columns, top-down 3/4 view, Chinese xianxia: mortal village, walled town, inn, pharmacy, blacksmith, martial hall, Taoist temple, cultivator market, auction pavilion, immortal cave dwelling, spirit-stone mine, herb valley, waterfall, volcano, snowy peak, ruined sect gate, ancient tomb, demonic altar, sealed formation, spatial rift, secret realm gate, ancient teleport array; consistent outline, readable at small size, transparent background | 1 |
| `siteicon_overlay_16` | 地点状态角标 | 16×16 × 8：标记星、问号、危险骷髅、秘境开启光圈、资源枯竭、已毁、势力旗、事件感叹号 | Pixel art 16x16 status badge icons, 8 in a row: gold star, question mark, red skull, glowing portal ring, empty depleted ore, broken ruins, small faction banner, exclamation bubble; xianxia style, transparent background | 2 |
| `region_weather_fx` | 地区天气叠加 | 64×64 可平铺 × 6：雨、雪、沙暴、雾、血雾、灵潮 | Seamless tileable pixel art weather overlay textures 64x64: rain streaks, snowfall, sandstorm, drifting fog, crimson blood mist, glowing blue spirit-qi tide; semi-transparent, transparent background | 3 |
| `mapicon_mount` / `mapicon_sword` / `mapicon_boat` | 出行方式小人 | 16×16，4 帧 | Pixel art 16x16 4-frame sprite: cultivator riding a spirit beast / standing on a flying sword / small flying boat, xianxia, transparent background | 3 |
