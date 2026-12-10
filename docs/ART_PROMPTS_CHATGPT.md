# 给 ChatGPT 的像素素材生成提示词

> 本文件由 `npm run art:prompts` 根据 `scripts/art-sheets/layout.mjs` 自动生成，修改布局后请重新生成。裁切导入用同一份布局，所以**顺序、格子、尺寸以本文件为准**。

共 **27 张图**，覆盖 **547 个素材位**：全部现有角色立绘、妖兽、首领、图块、道具、建筑、特效、图标和插画。

## 1. 使用方法（先读）

1. 按批次顺序生成。先做「第 0 步 试做」，确认画风和裁切效果满意，再做其余批次。
2. 每个批次新开一个 ChatGPT 对话。把该批次每张图的提示词**整段复制**发送，一次只发一张。
3. 第一张满意的图出来后，后续每张都把它作为附件一起发，并补一句：`Match the pixel scale, outline, palette and lighting of the attached image exactly.`，用来保持画风统一。
4. 如果 ChatGPT 擅自改了尺寸、少画、多画或画上了文字，回复对应的「返工话术」（第 8 节）让它重画。只有个别格子不对时，可以用图片编辑功能只框选那一格重画。
5. 可选：把 `docs/art-prompts/templates/` 中同名的布局参考图作为附件一起发，并说明 `The attached image only shows the cell layout and numbering. Do not draw the grid, lines or numbers.`
6. 下载 PNG，**按编号命名**（如 `S01_beasts.png`，至少以 `S01` 开头），统一放进项目根目录的 `art-in/` 文件夹。
7. 运行第 6 节的命令自动裁切、目视检查、导入游戏。

### ChatGPT 生图的限制与对策

| 限制 | 对策 |
|---|---|
| 只能输出 1024×1024、1536×1024、1024×1536 三种尺寸 | 所有图集都按这三种尺寸设计 |
| 生成的"像素画"像素网格并不严格 | 裁切脚本会去背景、取包围盒、缩放到游戏尺寸，再做无抖动调色板量化，把每张图规整成干净的像素图 |
| 格子位置常有偏移 | 脚本按每块内容的重心分配格子，允许约半格以内的错位 |
| 透明背景不总能实现，有时会画出假的棋盘格 | 提示词要求透明，退而求其次用纯色键（洋红 #FF00FF，建筑图集用纯绿 #00FF00）；脚本能识别透明、纯色、色键和棋盘格背景 |
| 宗门建筑要随宗门换色 | 标了 {SECT COLORS} 的建筑和旗帜，屋顶画成洋红色阶、装饰画成青色色阶；脚本按色相和亮度归入游戏的 5 级标记色，游戏运行时再替换为各宗门的主色和辅色 |
| 一张图里物件太多会漏画、串位 | 每张最多 24 个独立物件（特效为 12 行 × 8 帧） |
| 多帧动画前后不一致 | 只对允许"自由演化"的技能特效要求多帧；角色行走动画继续用程序生成（见第 7 节） |

## 2. 网格规格

| 代号 | 画布 | 网格 | 单格 | 用途 |
|---|---|---|---|---|
| L24 | 1536×1024 | 6×4 | 256×256 | 每格 256×256 |
| S16 | 1024×1024 | 4×4 | 256×256 | 每格 256×256 |
| P16 | 1024×1536 | 4×4 | 256×384 | 每格 256×384 |
| W16 | 1536×1024 | 4×4 | 384×256 | 每格 384×256（3:2 横幅插画） |
| T16 | 1024×1536 | 4×4 | 256×384 | 每格 256×384（2:3 竖幅插画） |
| F96 | 1024×1536 | 8×12 | 128×128 | 每格 128×128（每行一个特效的连续帧） |

通用规则：
- **排列顺序**：从左到右、从上到下，第 1 格在左上角。
- **间距**：物件距格子边缘至少 20–24 px，物件之间互不接触。插画之间用 8 px 黑色分隔线。地表图块铺满整格，不留间距。
- **背景**：精灵类为透明，或纯洋红 #FF00FF（场景道具与建筑 S06–S10 改用纯绿 #00FF00，因为洋红被用作宗门配色标记）；特效为纯黑 #000000（脚本会把亮度转换为透明度）；图块和插画不需要透明。
- **放大倍数**：每张图集内统一（图标约 6 倍、妖兽约 2 倍、头像 3 倍、地表 4 倍、装饰 6 倍、特效约 1.75 倍）。最终尺寸由脚本缩放决定，不要求 ChatGPT 画得分毫不差。

## 3. 统一画风

写在每段提示词里，无需单独发送：
- 16 位机时代风格的复古像素画：硬边、无抗锯齿、无模糊、无渐变柔光。
- 每件物品约 12–16 色，优先使用游戏色板（与 `ART_STYLE_GUIDE.md` 一致）。
- 1 像素深色描边，光源在左上，阴影偏冷、高光偏暖。
- 视角：场景物件和建筑为俯视 3/4 视角；妖兽为侧面朝左（战斗中敌人在右侧面向玩家）；头像为 3/4 侧脸；图标为略带角度的正面；地表图块为正俯视。
- 原创的东方玄幻元素，不模仿任何现有作品，图中不出现任何文字。

## 4. 文件命名与分类

- **ChatGPT 输出的图集**：`S<两位编号>_<英文名>.png`，例如 `S15_icons1.png`，放在 `art-in/`（已加入 .gitignore，不提交原图）。
- **裁切结果**：文件名即游戏素材 ID（`eq_sword1.png`、`beast_wolf.png`、`tiles_ground.png`……），先写入 `assets-import/`，确认后覆盖 `public/assets/<分类>/`。
- **分类目录**：monsters、bosses、portraits、tilesets、buildings、effects、items、equipment、skills、ui、maps。它们与 `public/assets/asset-manifest.json` 和 `docs/ASSET_SPEC.md` 一致。

## 5. 批次计划与优先级

**第 0 步：试做。** 先生成 S01（妖兽与首领）和 S15（图标 1），各跑一次第 6 节的裁切，看检查图是否满意。不满意就调整措辞或换参考图，满意后再批量生成。

| 批次 | 优先级 | 内容 | 图数 | 说明 |
|---|---|---|---|---|
| 批次 1 | P0 | 妖兽、首领与人物头像 | 3（S01、S02、S03） | 战斗和对话中最显眼；也用来确认整体画风 |
| 批次 2 | P0 | 地表、装饰、道具与建筑 | 7（S04、S05、S06、S07、S08、S09、S10） | 修行主界面与秘境的场景全部由它们拼成 |
| 批次 3 | P1 | 战斗背景与技能特效 | 4（S11、S12、S13、S14） | 战斗画面的背景与招式表现 |
| 批次 4 | P1 | 物品、装备与界面图标 | 12（S15、S16、S17、S18、S19、S20、S21、S22、S23、S24、S25、S26） | 背包、商店、炼制、地图标记 |
| 批次 5 | P2 | 天劫与剧情插画 | 1（S27） | 天劫、突破、死亡弹窗与封面 |

各图集的内容：

| 编号 | 名称 | 网格 | 素材数 | 背景 | 导入为 |
|---|---|---|---|---|---|
| S01 | 妖兽与首领 | S16 | 16 | 透明/洋红 | 同名 PNG |
| S02 | 人物半身像（男） | P16 | 16 | 透明/洋红 | 同名 PNG |
| S03 | 人物半身像（女） | P16 | 16 | 透明/洋红 | 同名 PNG |
| S04 | 地表图块（无缝） | L24 | 20 | 无 | tiles_ground（另由脚本生成 5 个动画帧与 64 个边缘过渡） |
| S05 | 地面装饰叠加层 | L24 | 24 | 透明/洋红 | tiles_decor |
| S06 | 场景道具与建筑 1 | L24 | 24 | 透明/纯绿 | tiles_props 与 bld_* |
| S07 | 场景道具与建筑 2 | L24 | 24 | 透明/纯绿 | tiles_props 与 bld_* |
| S08 | 场景道具与建筑 3 | L24 | 24 | 透明/纯绿 | tiles_props 与 bld_* |
| S09 | 场景道具与建筑 4 | L24 | 24 | 透明/纯绿 | 同名 PNG |
| S10 | 场景道具与建筑 5 | L24 | 22 | 透明/纯绿 | 同名 PNG |
| S11 | 战斗与场景背景 | W16 | 13 | 无 | 同名 PNG |
| S12 | 技能特效 1 | F96 | 12 个特效 | 纯黑 | fx_*（帧横向拼接） |
| S13 | 技能特效 2 | F96 | 12 个特效 | 纯黑 | fx_*（帧横向拼接） |
| S14 | 技能特效 3 | F96 | 2 个特效 | 纯黑 | fx_*（帧横向拼接） |
| S15 | 图标 1 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S16 | 图标 2 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S17 | 图标 3 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S18 | 图标 4 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S19 | 图标 5 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S20 | 图标 6 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S21 | 图标 7 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S22 | 图标 8 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S23 | 图标 9 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S24 | 图标 10 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S25 | 图标 11 | L24 | 24 | 透明/洋红 | 同名 PNG |
| S26 | 图标 12 | L24 | 22 | 透明/洋红 | 同名 PNG |
| S27 | 天劫与剧情插画 | T16 | 12 | 无 | 同名 PNG |

## 6. 裁切、检查、导入

```bash
npm run art:slice -- art-in                 # 裁切 art-in/ 里的全部图集，结果写入 assets-import/
npm run art:slice -- art-in --only S01,S15  # 只处理指定编号
npm run art:slice -- art-in --flip S01      # 妖兽画成朝右时，水平翻转
# 打开 assets-import/_preview/Sxx.png 目视检查（每个结果放大 3 倍、棋盘格底）
npm run art:apply                           # 覆盖到 public/assets/
npm run assets:validate && npm test         # 校验尺寸、透明度、清单
npm run dev                                 # 进游戏看效果
```

脚本对每张图集的处理：
1. 校验画布尺寸，若比例不对会提示。
2. 识别背景：透明、边缘主色、洋红、棋盘格，从画布边缘泛洪去除。
3. 对前景做连通域分析，按重心把内容分配到格子。
4. 取包围盒，等比缩放到目标尺寸（场景物件与妖兽底部对齐，图标居中）。
5. 用 24–64 色做无抖动调色板量化，透明度二值化（特效保留半透明光晕）。
6. 地表图块：取一个平铺周期缩到 32×32，平移首帧生成水、星砂、岩浆、血池的动画帧，按游戏规则自动生成 8 个方向的边缘过渡。
7. 道具与装饰：写回原图集中对应的位置；特效帧横向拼接；传送门三帧拼成一张。
8. 在 `assets-import/imported.json` 登记来源。之后 `npm run assets:generate` 重新生成程序素材时，会自动再次覆盖这些导入图，不会丢失。

裁切报告会列出：空格子、内容超出格子（可能与相邻物件粘连）、特效空帧。对应格子返工即可，不必整张重画：重新生成后只用 `--only` 处理那一张。

**自检**：`npm run art:selftest` 用现有素材伪造 27 张"ChatGPT 图集"，加入随机错位，以及洋红、透明、棋盘格三种背景，再裁切回来与原图比较。当前全部通过。

## 7. 不建议用 ChatGPT 生成的素材

| 素材 | 原因 | 做法 |
|---|---|---|
| 角色分层行走图 `char_*`（25 张，每张 40 帧） | 身体、服饰、发型、武器分层叠加，要求每帧逐像素对齐；AI 无法保证帧间与层间对齐 | 继续由 `scripts/generate-assets/characters.mjs` 程序生成；若想换风格，参考 S02/S03 头像调整其色板与造型 |
| 品阶边框 `frame_g1..10` | 是精确的 1–2 像素线框，AI 画反而不准 | 保持程序生成 |
| 世界地图 `worldmap_0..7` | 60 个地点的坐标写在游戏数据里，AI 画的地图对不上位置 | 保持程序生成；地图上的地点标记图标已包含在图标批次里 |
| 界面面板与按钮 | 由 CSS 绘制，没有图片 | 不需要 |
| 音乐与音效 | 不属于图片 | 已由 Web Audio 实时合成 |

## 8. 返工话术（直接复制）

- 尺寸不对：`The image must be exactly WIDTH×HEIGHT px. Regenerate with the same content at that size.`（把 WIDTH×HEIGHT 换成该图集的画布尺寸）
- 数量或顺序不对：`There must be exactly N separate items in reading order as listed; item 7 is missing / items 3 and 4 are swapped. Regenerate.`
- 出现文字或编号：`Remove all text, numbers and labels. Regenerate without any text.`
- 不够像素：`Make it true pixel art: visible square pixels on one grid, no anti-aliasing, no smooth gradients, no blur.`
- 背景不透明或出现棋盘格：`Use a real transparent background, or a flat solid #FF00FF magenta background. No checkerboard.`
- 物件粘连：`Keep every item inside its own cell with at least 24 px of empty space around it; items must not touch.`
- 妖兽朝向错误：`All creatures must face LEFT.`（也可以不返工，用 `--flip` 翻转）
- 画风不统一：附上已通过的图，`Match the pixel scale, outline, palette and lighting of the attached image exactly.`

## 9. 许可与记录

- 按 OpenAI 的服务条款，生成内容归使用者所有。提示词均为原创描述，不指向任何现有作品。
- 导入时脚本自动在 `assets-import/imported.json` 记录来源。正式发布前，在 `THIRD_PARTY_ASSETS.md` 加一行「ChatGPT 生成素材」说明。
- 原始 ChatGPT 图集放在 `art-in/`，不提交。仓库只提交裁切后的游戏素材。

---

# 分批提示词

每个代码块就是一次完整的发送内容。

## 批次 1（P0）：妖兽、首领与人物头像

### S01 妖兽与首领

- 保存为：`art-in/S01_beasts.png`
- 画布：方形 1024×1024，4 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S01_beasts.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1024×1024 px. Imagine an invisible grid of 4 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each creature is a 96×96-pixel battle sprite enlarged ~2× (about 192 px), full body, standing on the bottom of its area, side view FACING LEFT (head toward the left edge). Bosses (cells 9–16) are bigger, more ornate and more menacing than the normal beasts (cells 1–8) but use the same 2× pixel scale. At least 24 px empty margin to every cell edge.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 妖狼 — demon wolf: lean grey wolf with glowing green eyes and wind-swept fur
2. (r1c2) 灵蛇 — spirit snake: coiled green python with jade scales and a small horn
3. (r1c3) 山魈 — mountain ape: hulking brown ape with a stone-grey face and long arms
4. (r1c4) 灵禽 — spirit bird: fiery red-gold crane-like bird with flame tail feathers
5. (r2c1) 玄龟 — black tortoise: dark-blue turtle with a rune-etched shell and snake-like tail
6. (r2c2) 石灵 — stone spirit: hunched rock golem with glowing amber cracks
7. (r2c3) 幽魂 — wraith: tattered pale-blue ghost with long sleeves and hollow eyes
8. (r2c4) 蛟龙 — flood dragon (jiao): serpentine blue dragon without wings, thunder sparks along its body
9. (r3c1) 妖狼·首领 — wolf king: giant silver-white wolf with a mane of wind and a scar over one eye
10. (r3c2) 灵蛇·首领 — serpent queen: massive emerald python with a crown-like crest and venom mist
11. (r3c3) 山魈·首领 — titan ape: towering ape covered in rock armor, fists glowing with earth energy
12. (r3c4) 灵禽·首领 — phoenix-like fire bird: huge bird wreathed in flames, spread wings
13. (r4c1) 玄龟·首领 — ancient black tortoise: mountain-sized turtle with a shrine on its shell, water swirling
14. (r4c2) 石灵·首领 — stone colossus: giant rune-covered golem with a glowing core in its chest
15. (r4c3) 幽魂·首领 — ghost lord: wraith in black-red robes holding a soul lantern, many faces in the mist
16. (r4c4) 蛟龙·首领 — thunder dragon king: coiled azure dragon with antlers, lightning crackling, glowing eyes
```

### S02 人物半身像（男）

- 保存为：`art-in/S02_portraits_m.png`
- 画布：竖版 1024×1536，4 列 × 4 行，每格 256×384
- 布局参考图：`docs/art-prompts/templates/S02_portraits_m.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1024×1536 px. Imagine an invisible grid of 4 columns × 4 rows (each cell 256×384 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each cell is one character bust portrait (head and shoulders, slight 3/4 view facing right), 80×96 pixels enlarged 3× (about 240×288 px), centered, shoulders cut off flat at the bottom of the bust. Same head size and framing for all 16. Asian xianxia characters, expressive faces, varied hair colors (mostly black/brown, some white/silver).

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 男1 — young village boy, simple brown clothes, hopeful eyes
2. (r1c2) 男2 — scholar in blue robe with topknot and hairpin
3. (r1c3) 男3 — muscular martial artist with headband
4. (r1c4) 男4 — cold young swordsman in white robe, sword hilt at shoulder
5. (r2c1) 男5 — kind old daoist with long white beard and whisk
6. (r2c2) 男6 — bald young monk with prayer beads
7. (r2c3) 男7 — scarred mercenary with stubble and leather armor
8. (r2c4) 男8 — smiling merchant with round hat and coin purse
9. (r3c1) 男9 — demonic cultivator with pale skin, red eyes, black-red robe
10. (r3c2) 男10 — noble young master in embroidered purple robe and jade crown
11. (r3c3) 男11 — middle-aged sect elder with stern face and grey goatee
12. (r3c4) 男12 — hunter with fur cloak and bow
13. (r4c1) 男13 — alchemist with soot marks and herb pouch
14. (r4c2) 男14 — blacksmith-forger with rolled sleeves and hammer
15. (r4c3) 男15 — mysterious masked man in dark hood
16. (r4c4) 男16 — ancient immortal with glowing eyes and flowing silver hair
```

### S03 人物半身像（女）

- 保存为：`art-in/S03_portraits_f.png`
- 画布：竖版 1024×1536，4 列 × 4 行，每格 256×384
- 布局参考图：`docs/art-prompts/templates/S03_portraits_f.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1024×1536 px. Imagine an invisible grid of 4 columns × 4 rows (each cell 256×384 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each cell is one character bust portrait (head and shoulders, slight 3/4 view facing right), 80×96 pixels enlarged 3× (about 240×288 px), centered, shoulders cut off flat at the bottom of the bust. Same head size and framing for all 16. Asian xianxia characters, expressive faces, varied hair colors (mostly black/brown, some white/silver).

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 女1 — young village girl with braids and plain clothes
2. (r1c2) 女2 — gentle lady in pale-green robe with hair bun
3. (r1c3) 女3 — fierce swordswoman with ponytail and red ribbon
4. (r1c4) 女4 — cold beauty in white with veil hairpiece
5. (r2c1) 女5 — cheerful herb-gatherer with basket strap
6. (r2c2) 女6 — buddhist nun with shaved head and calm smile
7. (r2c3) 女7 — female mercenary with short hair and leather bracers
8. (r2c4) 女8 — wealthy merchant lady with gold hairpins
9. (r3c1) 女9 — demonic seductress in black-red robe with crimson lips
10. (r3c2) 女10 — noble princess in embroidered robe and phoenix hairpin
11. (r3c3) 女11 — stern middle-aged female sect elder
12. (r3c4) 女12 — beast tamer with fur collar and fox companion on shoulder
13. (r4c1) 女13 — alchemist girl with bright eyes and a small cauldron charm
14. (r4c2) 女14 — formation master with talisman-covered sleeves
15. (r4c3) 女15 — masked assassin with dark scarf
16. (r4c4) 女16 — ancient immortal goddess with glowing eyes and floating ribbons
```

## 批次 2（P0）：地表、装饰、道具与建筑

### S04 地表图块（无缝）

- 保存为：`art-in/S04_ground.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S04_ground.png`

```text
Create a pixel-art TILESET sheet for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each cell contains ONE seamless ground texture: a 32×32-pixel tile enlarged exactly 4× (128×128 px), repeated 2×2 so it fills the whole 256×256 cell. The tile must wrap seamlessly on all four sides (no visible seams when repeated). Pure top-down view, flat, no perspective, no objects, no shadows from objects, evenly lit, subtle low-contrast detail so large areas do not look noisy. Cells 21–24: solid black.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

TILES:
1. (r1c1) 草地 — short green grass
2. (r1c2) 茂草 — lush green grass with small clover
3. (r1c3) 深草 — darker green grass with tiny flowers
4. (r1c4) 土路 — brown packed dirt path
5. (r1c5) 石板 — grey stone paving slabs
6. (r1c6) 洞窟岩地 — dark cave rock floor
7. (r2c1) 木地板 — wooden floor planks
8. (r2c2) 沙地 — pale yellow sand
9. (r2c3) 雪地 — white snow with blue shadows
10. (r2c4) 岩石 — rough grey rocky ground
11. (r2c5) 魔土 — cracked dark-purple demonic ground with red veins
12. (r2c6) 残破石砖 — broken ancient stone tiles with moss
13. (r3c1) 水面 — clear blue water with light ripples
14. (r3c2) 云地 — soft white cloud surface
15. (r3c3) 虚空 — dark void with faint purple specks
16. (r3c4) 星砂 — night-blue starry sand with tiny stars
17. (r3c5) 岩浆 — glowing orange lava with dark crust
18. (r3c6) 血池 — dark red blood pool
19. (r4c1) 农田 — tilled farm soil rows
20. (r4c2) 药田 — herb garden soil with small green sprouts
```

### S05 地面装饰叠加层

- 保存为：`art-in/S05_decor.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S05_decor.png`

```text
Create a pixel-art sheet of GROUND DECORATION OVERLAYS for an original 2D Chinese xianxia RPG (3/4 top-down view).

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
In the center of each cell imagine a 192×192 px square = one 32×32-pixel ground tile enlarged 6×. Draw the small decoration inside that square only (it will be laid over grass/stone tiles), scattered naturally, never filling the square completely, nothing outside it. Same 6× pixel scale for every cell.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 草丛 — small grass tufts
2. (r1c2) 白黄野花 — tiny white and yellow flowers
3. (r1c3) 粉紫野花 — tiny pink and purple flowers
4. (r1c4) 碎石 — few small pebbles
5. (r1c5) 蘑菇 — small cluster of red mushrooms
6. (r1c6) 落叶 — scattered autumn leaves
7. (r2c1) 花瓣 — scattered pink petals
8. (r2c2) 骸骨 — scattered bones
9. (r2c3) 头骨 — single skull
10. (r2c4) 地裂 — ground crack
11. (r2c5) 地面符文 — faint glowing rune carved in the ground
12. (r2c6) 苔藓 — moss patches
13. (r3c1) 贝壳 — small seashells
14. (r3c2) 血迹 — blood splatter
15. (r3c3) 余烬 — glowing embers
16. (r3c4) 星尘 — sparkling stardust
17. (r3c5) 睡莲 — lily pads on water
18. (r3c6) 芦苇 — reeds
19. (r4c1) 踏石 — round stepping stones
20. (r4c2) 断剑 — broken sword stuck in the ground
21. (r4c3) 雪堆 — small snowdrift
22. (r4c4) 荧光苔 — glowing cyan moss
23. (r4c5) 矿轨 — short mine-cart rail section
24. (r4c6) 云絮 — small cloud wisp
```

### S06 场景道具与建筑 1

- 保存为：`art-in/S06_world1.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S06_world1.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a game-world object in 3/4 top-down view (we see the top and the front), standing on the ground with a tiny dark contact shadow, enlarged ~3–4× so it fills about 200 px of its cell (keep the proportion given in brackets, e.g. [1:2] = one unit wide, two units tall). At least 20 px empty margin to every cell edge.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure green #00FF00 background instead (NOT magenta on this sheet). Never draw a checkerboard pattern, never use #00FF00 inside the items, no cast shadows outside the item except a small contact shadow directly under it.
SECT COLOR MARKERS: items marked {SECT COLORS} must paint their ROOF TILES (or main cloth) only in MAGENTA shades #3a003a #6a006a #a000a0 #d800d8 #ff5cff, and their trim / banners / ridge ornaments only in CYAN shades #003a3a #006a6a #00a0a0 #00d8d8 #5cffff. These placeholder colors are replaced by each sect's own colors in the game. Do not use magenta or cyan on any other item.

ITEMS:
1. (r1c1) 松树 — pine tree [1:2]
2. (r1c2) 雪松 — snow-covered pine tree [1:2]
3. (r1c3) 枯松 — dark gnarled pine tree [1:2]
4. (r1c4) 阔叶树 — broadleaf tree, summer green [3:4]
5. (r1c5) 秋树 — broadleaf tree, autumn orange [3:4]
6. (r1c6) 冬树 — bare broadleaf tree with snow [3:4]
7. (r2c1) 魔化树 — withered dark tree with purple leaves [3:4]
8. (r2c2) 桃花树 — peach-blossom tree in pink bloom [3:4]
9. (r2c3) 灵树 — spirit tree with glowing cyan leaves [3:4]
10. (r2c4) 竹丛 — cluster of bamboo [1:2]
11. (r2c5) 枯树 — dead tree [1:2]
12. (r2c6) 石化枯树 — grey petrified dead tree [1:2]
13. (r3c1) 岩石 — small rock [1:1]
14. (r3c2) 巨石 — large mossy boulder [4:3]
15. (r3c3) 崖壁 — rocky cliff face segment [2:3]
16. (r3c4) 崖顶 — cliff top edge with grass [1:1]
17. (r3c5) 石笋 — stalagmite [2:3]
18. (r3c6) 陨石 — small glowing meteorite [1:1]
19. (r4c1) 石刺 — sharp rock spike [2:3]
20. (r4c2) 矿脉 — grey ore deposit [1:1]
21. (r4c3) 紫晶矿 — purple crystal ore deposit [1:1]
22. (r4c4) 金矿 — gold ore deposit [1:1]
23. (r4c5) 灵草 — green spirit herb plant [1:1]
24. (r4c6) 赤灵草 — red spirit herb plant [1:1]
```

### S07 场景道具与建筑 2

- 保存为：`art-in/S07_world2.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S07_world2.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a game-world object in 3/4 top-down view (we see the top and the front), standing on the ground with a tiny dark contact shadow, enlarged ~3–4× so it fills about 200 px of its cell (keep the proportion given in brackets, e.g. [1:2] = one unit wide, two units tall). At least 20 px empty margin to every cell edge.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure green #00FF00 background instead (NOT magenta on this sheet). Never draw a checkerboard pattern, never use #00FF00 inside the items, no cast shadows outside the item except a small contact shadow directly under it.
SECT COLOR MARKERS: items marked {SECT COLORS} must paint their ROOF TILES (or main cloth) only in MAGENTA shades #3a003a #6a006a #a000a0 #d800d8 #ff5cff, and their trim / banners / ridge ornaments only in CYAN shades #003a3a #006a6a #00a0a0 #00d8d8 #5cffff. These placeholder colors are replaced by each sect's own colors in the game. Do not use magenta or cyan on any other item.

ITEMS:
1. (r1c1) 紫灵草 — purple spirit herb plant [1:1]
2. (r1c2) 灌木 — round green bush [1:1]
3. (r1c3) 花丛 — flowering bush [1:1]
4. (r1c4) 灯笼 — red paper lantern on a wooden post [2:3]
5. (r1c5) 石灯 — stone garden lantern [2:3]
6. (r1c6) 石狮 — stone guardian lion statue [2:3]
7. (r2c1) 石碑 — stone stele tablet (no readable text) [2:3]
8. (r2c2) 悬剑 — flying sword hovering point-down with glow [2:3]
9. (r2c3) 香炉 — bronze incense burner with smoke [2:3]
10. (r2c4) 丹炉 — alchemy furnace with fire beneath [2:3]
11. (r2c5) 宗门旗 — tall sect banner on a pole [1:2] {SECT COLORS}
12. (r2c6) 小旗 — small flag on a pole [2:3] {SECT COLORS}
13. (r3c1) 水井 — stone water well with roof [2:3]
14. (r3c2) 摊位 — market stall with awning and goods [1:1]
15. (r3c3) 黑市摊 — shady black-market stall with dark cloth [1:1]
16. (r3c4) 木箱 — stacked wooden crates [1:1]
17. (r3c5) 篱笆 — wooden fence segment [1:1]
18. (r3c6) 遗骸 — skeletal remains [1:1]
19. (r4c1) 骷髅堆 — pile of skulls [1:1]
20. (r4c2) 朱柱 — red lacquered pillar [1:2]
21. (r4c3) 断柱 — broken stone pillar [2:3]
22. (r4c4) 传送阵纹 — glowing teleport rune circle on the ground [1:1]
23. (r4c5) 召唤阵纹 — glowing summoning array circle on the ground [1:1]
24. (r4c6) 青晶 — tall cyan crystal [1:2]
```

### S08 场景道具与建筑 3

- 保存为：`art-in/S08_world3.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S08_world3.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a game-world object in 3/4 top-down view (we see the top and the front), standing on the ground with a tiny dark contact shadow, enlarged ~3–4× so it fills about 200 px of its cell (keep the proportion given in brackets, e.g. [1:2] = one unit wide, two units tall). At least 20 px empty margin to every cell edge.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure green #00FF00 background instead (NOT magenta on this sheet). Never draw a checkerboard pattern, never use #00FF00 inside the items, no cast shadows outside the item except a small contact shadow directly under it.
SECT COLOR MARKERS: items marked {SECT COLORS} must paint their ROOF TILES (or main cloth) only in MAGENTA shades #3a003a #6a006a #a000a0 #d800d8 #ff5cff, and their trim / banners / ridge ornaments only in CYAN shades #003a3a #006a6a #00a0a0 #00d8d8 #5cffff. These placeholder colors are replaced by each sect's own colors in the game. Do not use magenta or cyan on any other item.

ITEMS:
1. (r1c1) 紫晶 — tall purple crystal [1:2]
2. (r1c2) 金晶 — tall gold crystal [1:2]
3. (r1c3) 坟包 — small grave mound [1:1]
4. (r1c4) 墓碑 — stone tombstone [2:3]
5. (r1c5) 蒲团 — meditation cushion [1:1]
6. (r1c6) 出口路牌 — wooden exit signpost with arrow [2:3]
7. (r2c1) 路标 — wooden trail marker [2:3]
8. (r2c2) 告示板 — wooden bounty notice board with papers [4:3]
9. (r2c3) 石墙 — stone wall segment [1:2]
10. (r2c4) 推车 — small wooden cart [1:1]
11. (r2c5) 石佛 — stone buddha statue [1:2]
12. (r2c6) 兵器架 — weapon rack with spears [2:3]
13. (r3c1) 阵盘 — small round array plate on the ground [1:1]
14. (r3c2) 草垛 — haystack [1:1]
15. (r3c3) 战鼓 — large war drum on a stand [2:3]
16. (r3c4) 丹房·1级 — alchemy hall, tier 1: small and modest, plain wooden walls, single roof [2:3] {SECT COLORS}
17. (r3c5) 丹房·2级 — alchemy hall, tier 2: larger, stone foundation, carved beams, small banners [2:3] {SECT COLORS}
18. (r3c6) 丹房·3级 — alchemy hall, tier 3: grand, gold trim, glowing ornaments, extra roof level [2:3] {SECT COLORS}
19. (r4c1) 演武场·1级 — martial arena platform, tier 1: small and modest, plain wooden walls, single roof [3:2] {SECT COLORS}
20. (r4c2) 演武场·2级 — martial arena platform, tier 2: larger, stone foundation, carved beams, small banners [3:2] {SECT COLORS}
21. (r4c3) 演武场·3级 — martial arena platform, tier 3: grand, gold trim, glowing ornaments, extra roof level [3:2] {SECT COLORS}
22. (r4c4) 灵兽苑·1级 — spirit-beast pen and stable, tier 1: small and modest, plain wooden walls, single roof [3:2] {SECT COLORS}
23. (r4c5) 灵兽苑·2级 — spirit-beast pen and stable, tier 2: larger, stone foundation, carved beams, small banners [3:2] {SECT COLORS}
24. (r4c6) 灵兽苑·3级 — spirit-beast pen and stable, tier 3: grand, gold trim, glowing ornaments, extra roof level [3:2] {SECT COLORS}
```

### S09 场景道具与建筑 4

- 保存为：`art-in/S09_world4.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S09_world4.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a game-world object in 3/4 top-down view (we see the top and the front), standing on the ground with a tiny dark contact shadow, enlarged ~3–4× so it fills about 200 px of its cell (keep the proportion given in brackets, e.g. [1:2] = one unit wide, two units tall). At least 20 px empty margin to every cell edge.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure green #00FF00 background instead (NOT magenta on this sheet). Never draw a checkerboard pattern, never use #00FF00 inside the items, no cast shadows outside the item except a small contact shadow directly under it.
SECT COLOR MARKERS: items marked {SECT COLORS} must paint their ROOF TILES (or main cloth) only in MAGENTA shades #3a003a #6a006a #a000a0 #d800d8 #ff5cff, and their trim / banners / ridge ornaments only in CYAN shades #003a3a #006a6a #00a0a0 #00d8d8 #5cffff. These placeholder colors are replaced by each sect's own colors in the game. Do not use magenta or cyan on any other item.

ITEMS:
1. (r1c1) 弟子居·1级 — disciple dormitory, tier 1: small and modest, plain wooden walls, single roof [1:1] {SECT COLORS}
2. (r1c2) 弟子居·2级 — disciple dormitory, tier 2: larger, stone foundation, carved beams, small banners [1:1] {SECT COLORS}
3. (r1c3) 弟子居·3级 — disciple dormitory, tier 3: grand, gold trim, glowing ornaments, extra roof level [1:1] {SECT COLORS}
4. (r1c4) 炼器坊·1级 — forge workshop with chimney, tier 1: small and modest, plain wooden walls, single roof [2:3] {SECT COLORS}
5. (r1c5) 炼器坊·2级 — forge workshop with chimney, tier 2: larger, stone foundation, carved beams, small banners [2:3] {SECT COLORS}
6. (r1c6) 炼器坊·3级 — forge workshop with chimney, tier 3: grand, gold trim, glowing ornaments, extra roof level [2:3] {SECT COLORS}
7. (r2c1) 药园·1级 — medicinal herb garden with fence, tier 1: small and modest, plain wooden walls, single roof [3:2]
8. (r2c2) 药园·2级 — medicinal herb garden with fence, tier 2: larger, stone foundation, carved beams, small banners [3:2]
9. (r2c3) 药园·3级 — medicinal herb garden with fence, tier 3: grand, gold trim, glowing ornaments, extra roof level [3:2]
10. (r2c4) 主殿·1级 — main sect hall, tier 1: small and modest, plain wooden walls, single roof [4:3] {SECT COLORS}
11. (r2c5) 主殿·2级 — main sect hall, tier 2: larger, stone foundation, carved beams, small banners [4:3] {SECT COLORS}
12. (r2c6) 主殿·3级 — main sect hall, tier 3: grand, gold trim, glowing ornaments, extra roof level [1:1] {SECT COLORS}
13. (r3c1) 藏经阁·1级 — scripture library pavilion, tier 1: small and modest, plain wooden walls, single roof [2:3] {SECT COLORS}
14. (r3c2) 藏经阁·2级 — scripture library pavilion, tier 2: larger, stone foundation, carved beams, small banners [2:3] {SECT COLORS}
15. (r3c3) 藏经阁·3级 — scripture library pavilion, tier 3: grand, gold trim, glowing ornaments, extra roof level [2:3] {SECT COLORS}
16. (r3c4) 灵矿·1级 — spirit-stone mine entrance, tier 1: small and modest, plain wooden walls, single roof [1:1]
17. (r3c5) 灵矿·2级 — spirit-stone mine entrance, tier 2: larger, stone foundation, carved beams, small banners [1:1]
18. (r3c6) 灵矿·3级 — spirit-stone mine entrance, tier 3: grand, gold trim, glowing ornaments, extra roof level [1:1]
19. (r4c1) 聚灵阵·1级 — qi-gathering array platform, tier 1: small and modest, plain wooden walls, single roof [1:1]
20. (r4c2) 聚灵阵·2级 — qi-gathering array platform, tier 2: larger, stone foundation, carved beams, small banners [1:1]
21. (r4c3) 聚灵阵·3级 — qi-gathering array platform, tier 3: grand, gold trim, glowing ornaments, extra roof level [1:1]
22. (r4c4) 宝库·1级 — treasury vault building, tier 1: small and modest, plain wooden walls, single roof [2:3] {SECT COLORS}
23. (r4c5) 宝库·2级 — treasury vault building, tier 2: larger, stone foundation, carved beams, small banners [2:3] {SECT COLORS}
24. (r4c6) 宝库·3级 — treasury vault building, tier 3: grand, gold trim, glowing ornaments, extra roof level [2:3] {SECT COLORS}
```

### S10 场景道具与建筑 5

- 保存为：`art-in/S10_world5.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S10_world5.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a game-world object in 3/4 top-down view (we see the top and the front), standing on the ground with a tiny dark contact shadow, enlarged ~3–4× so it fills about 200 px of its cell (keep the proportion given in brackets, e.g. [1:2] = one unit wide, two units tall). At least 20 px empty margin to every cell edge.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure green #00FF00 background instead (NOT magenta on this sheet). Never draw a checkerboard pattern, never use #00FF00 inside the items, no cast shadows outside the item except a small contact shadow directly under it.
SECT COLOR MARKERS: items marked {SECT COLORS} must paint their ROOF TILES (or main cloth) only in MAGENTA shades #3a003a #6a006a #a000a0 #d800d8 #ff5cff, and their trim / banners / ridge ornaments only in CYAN shades #003a3a #006a6a #00a0a0 #00d8d8 #5cffff. These placeholder colors are replaced by each sect's own colors in the game. Do not use magenta or cyan on any other item.

ITEMS:
1. (r1c1) 护山阵·1级 — protective array pylon tower, tier 1: small and modest, plain wooden walls, single roof [2:3]
2. (r1c2) 护山阵·2级 — protective array pylon tower, tier 2: larger, stone foundation, carved beams, small banners [2:3]
3. (r1c3) 护山阵·3级 — protective array pylon tower, tier 3: grand, gold trim, glowing ornaments, extra roof level [2:3]
4. (r1c4) 飞升台 — ascension altar with pillars and glowing beam [4:3]
5. (r1c5) 拍卖行 — auction house [1:1] {SECT COLORS}
6. (r1c6) 洞府 — cave dwelling entrance in a rock face with a door [1:1] {SECT COLORS}
7. (r2c1) 魔殿 — demonic hall with skull ornaments and red lanterns [4:3] {SECT COLORS}
8. (r2c2) 山门 — sect mountain gate (paifang archway) [1:1] {SECT COLORS}
9. (r2c3) 悬赏堂 — adventurers guild hall with notice board [1:1] {SECT COLORS}
10. (r2c4) 民居 — commoner house with tiled roof [1:1]
11. (r2c5) 楼房 — two-story town house [1:1]
12. (r2c6) 茅屋 — thatched hut [1:1]
13. (r3c1) 木屋 — small wooden shack [1:1]
14. (r3c2) 客栈 — inn with hanging lanterns and sign flag (no text) [1:1] {SECT COLORS}
15. (r3c3) 坊市 — market pavilion with stalls [1:1] {SECT COLORS}
16. (r3c4) 宝塔 — tall multi-tier pagoda [1:2] {SECT COLORS}
17. (r3c5) 传送门·第1帧 — stone teleportation gate with swirling portal, animation frame 1 of 3 (portal swirl rotates a little each frame, building identical) [2:3]
18. (r3c6) 传送门·第2帧 — stone teleportation gate with swirling portal, animation frame 2 of 3 (portal swirl rotates a little each frame, building identical) [2:3]
19. (r4c1) 传送门·第3帧 — stone teleportation gate with swirling portal, animation frame 3 of 3 (portal swirl rotates a little each frame, building identical) [2:3]
20. (r4c2) 破庙 — ruined small shrine [1:1]
21. (r4c3) 寺庙 — buddhist temple [4:3] {SECT COLORS}
22. (r4c4) 古墓 — ancient tomb entrance with stone doors [1:1]
```

## 批次 3（P1）：战斗背景与技能特效

### S11 战斗与场景背景

- 保存为：`art-in/S11_scenes1.png`
- 画布：横版 1536×1024，4 列 × 4 行，每格 384×256（3:2 横幅插画）
- 布局参考图：`docs/art-prompts/templates/S11_scenes1.png`

```text
Create a sheet of 13 separate PIXEL-ART BACKGROUND panels for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 4 columns × 4 rows (each cell 384×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each cell is one complete, separate landscape 3:2 battle/scene background filling the cell edge to edge. Separate neighbouring panels with straight 8-px black gutters. Cells 14–16: solid black.
Side-view scenery with depth (sky, distant layer, midground); keep the lower third a fairly open, flat ground area where battle characters will stand. No characters, no creatures in the foreground.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.
- Backgrounds may use more colors (up to ~40 per panel) and ordered dithering for skies, but stay crisp pixel art.

PANELS:
1. (r1c1) 村庄 — mortal village at the foot of hills: thatched houses, rice fields, path, distant mountains
2. (r1c2) 城池 — bustling walled city street: tiled roofs, lanterns, shop banners, city wall behind
3. (r1c3) 坊市夜景 — night market street with stalls, lanterns and crowds of silhouettes
4. (r1c4) 宗门 — cultivation sect on a mountain: grand halls, long stone stairs, floating clouds
5. (r2c1) 山林 — deep ancient forest with mossy trees, ferns and shafts of light
6. (r2c2) 山岭 — rugged mountain ridge with pine trees on cliffs and sea of clouds
7. (r2c3) 矿洞 — underground mine tunnel with wooden supports and glowing ore veins
8. (r2c4) 洞窟 — dark cave with stalactites, underground pool and faint blue glow
9. (r3c1) 魔域禁地 — forbidden demonic valley: red mist, dead trees, bones, blood-red sky
10. (r3c2) 古战场遗迹 — ancient battlefield ruins: broken pillars, rusted swords in the ground, dusk
11. (r3c3) 仙岛 — immortal island in a vast sea: floating pavilions, waterfalls into the ocean
12. (r3c4) 天台 — celestial platform above the clouds: white jade terrace, rainbow light, heavenly gate
13. (r4c1) 星空 — starry void: floating rock islands, nebula, distant planets
```

### S12 技能特效 1

- 保存为：`art-in/S12_fx1.png`
- 画布：竖版 1024×1536，8 列 × 12 行，每格 128×128（每行一个特效的连续帧）
- 布局参考图：`docs/art-prompts/templates/S12_fx1.png`

```text
Create a pixel-art SKILL EFFECT ANIMATION sheet for an original 2D Chinese xianxia RPG battle.

LAYOUT: one single image, exactly 1024×1536 px, an invisible grid of 8 columns × 12 rows, each cell 128×128 px. EACH ROW IS ONE EFFECT: its animation frames go left→right, frame 1 in column 1. Draw only the number of frames given; leave the remaining cells of the row black. Rows after the last listed effect stay completely black. Inside every cell the effect is centered and at most 112×112 px (it is a 64×64-pixel frame enlarged ~1.75×). Frames of one row must be the same effect evolving smoothly (start → peak → fade out). For PROJECTILE effects the first frames show the projectile flying toward the RIGHT (keep it centered in the cell), the remaining frames show the impact burst.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.
- Effects may use bright saturated glow colors with stepped (dithered) falloff, still on the pixel grid.

BACKGROUND: solid pure black #000000 everywhere (the black will be converted to transparency, so do not use black inside the effects except as the background; effects are made of bright glowing pixels).

EFFECTS (one per row):
Row 1: 斩击 — white-silver crescent slash arc. 6 frames.
Row 2: 命中 — white-yellow impact burst with sparks. 6 frames.
Row 3: 暴击 — big gold-white critical-hit burst with star shards. 7 frames.
Row 4: 飞剑 — flying sword projectile with light trail, then sword-light burst on impact. 7 frames (frames 1–3: projectile flying right; frames 4–7: impact).
Row 5: 剑气 — crescent of cyan sword qi flying right, then splitting burst. 7 frames (frames 1–3: projectile flying right; frames 4–7: impact).
Row 6: 火球 — fireball flying right, then fiery explosion. 8 frames (frames 1–3: projectile flying right; frames 4–8: impact).
Row 7: 冰锥 — ice shard flying right, then ice crystal shatter. 8 frames (frames 1–3: projectile flying right; frames 4–8: impact).
Row 8: 雷弹 — small lightning bolt flying right, then electric burst. 7 frames (frames 1–3: projectile flying right; frames 4–7: impact).
Row 9: 灵珠 — glowing spirit orb flying right, then ring burst. 7 frames (frames 1–3: projectile flying right; frames 4–7: impact).
Row 10: 光束 — cyan energy beam pulse flying right, then flash. 7 frames (frames 1–3: projectile flying right; frames 4–7: impact).
Row 11: 风刃 — green wind blade flying right, then swirling gust. 8 frames (frames 1–3: projectile flying right; frames 4–8: impact).
Row 12: 落雷 — purple lightning strike from above. 7 frames.
```

### S13 技能特效 2

- 保存为：`art-in/S13_fx2.png`
- 画布：竖版 1024×1536，8 列 × 12 行，每格 128×128（每行一个特效的连续帧）
- 布局参考图：`docs/art-prompts/templates/S13_fx2.png`

```text
Create a pixel-art SKILL EFFECT ANIMATION sheet for an original 2D Chinese xianxia RPG battle.

LAYOUT: one single image, exactly 1024×1536 px, an invisible grid of 8 columns × 12 rows, each cell 128×128 px. EACH ROW IS ONE EFFECT: its animation frames go left→right, frame 1 in column 1. Draw only the number of frames given; leave the remaining cells of the row black. Rows after the last listed effect stay completely black. Inside every cell the effect is centered and at most 112×112 px (it is a 64×64-pixel frame enlarged ~1.75×). Frames of one row must be the same effect evolving smoothly (start → peak → fade out). For PROJECTILE effects the first frames show the projectile flying toward the RIGHT (keep it centered in the cell), the remaining frames show the impact burst.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.
- Effects may use bright saturated glow colors with stepped (dithered) falloff, still on the pixel grid.

BACKGROUND: solid pure black #000000 everywhere (the black will be converted to transparency, so do not use black inside the effects except as the background; effects are made of bright glowing pixels).

EFFECTS (one per row):
Row 1: 地刺 — earth spikes and rock shards bursting from the ground. 8 frames.
Row 2: 水浪 — blue water wave crashing. 8 frames.
Row 3: 毒雾 — green poison cloud bubbling. 8 frames.
Row 4: 魔气 — black-red miasma tendrils. 7 frames.
Row 5: 魂火 — ghostly blue soul flames swirling. 8 frames.
Row 6: 圣光 — golden holy light pillar. 8 frames.
Row 7: 虚空裂隙 — purple void rift opening and closing. 8 frames.
Row 8: 时光 — clock-face rune ring rotating with sand particles. 8 frames.
Row 9: 混沌 — multicolor chaos vortex. 8 frames.
Row 10: 阵法 — glowing array circle expanding on the ground. 8 frames.
Row 11: 护盾 — golden hexagonal barrier forming. 8 frames.
Row 12: 治疗 — green healing sparkles rising. 8 frames.
```

### S14 技能特效 3

- 保存为：`art-in/S14_fx3.png`
- 画布：竖版 1024×1536，8 列 × 12 行，每格 128×128（每行一个特效的连续帧）
- 布局参考图：`docs/art-prompts/templates/S14_fx3.png`

```text
Create a pixel-art SKILL EFFECT ANIMATION sheet for an original 2D Chinese xianxia RPG battle.

LAYOUT: one single image, exactly 1024×1536 px, an invisible grid of 8 columns × 12 rows, each cell 128×128 px. EACH ROW IS ONE EFFECT: its animation frames go left→right, frame 1 in column 1. Draw only the number of frames given; leave the remaining cells of the row black. Rows after the last listed effect stay completely black. Inside every cell the effect is centered and at most 112×112 px (it is a 64×64-pixel frame enlarged ~1.75×). Frames of one row must be the same effect evolving smoothly (start → peak → fade out). For PROJECTILE effects the first frames show the projectile flying toward the RIGHT (keep it centered in the cell), the remaining frames show the impact burst.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.
- Effects may use bright saturated glow colors with stepped (dithered) falloff, still on the pixel grid.

BACKGROUND: solid pure black #000000 everywhere (the black will be converted to transparency, so do not use black inside the effects except as the background; effects are made of bright glowing pixels).

EFFECTS (one per row):
Row 1: 法宝 — golden treasure flash with spinning artifact glow. 8 frames.
Row 2: 突破升级 — golden pillar of light with rising sparkles. 8 frames.
```

## 批次 4（P1）：物品、装备与界面图标

### S15 图标 1

- 保存为：`art-in/S15_icons1.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S15_icons1.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 主修功法 — cultivation manual: rolled scroll with a meditating-figure seal
2. (r1c2) 攻击功法 — attack art: sword slash arc
3. (r1c3) 防御功法 — defense art: round golden shield
4. (r1c4) 身法 — movement art: foot stepping on a cloud with speed lines
5. (r1c5) 辅助功法 — support art: glowing talisman with a plus-shaped sparkle
6. (r1c6) 神魂功法 — soul art: glowing third eye with blue flame
7. (r2c1) 禁术 — forbidden art: red blood seal with a skull
8. (r2c2) 炼体功法 — body art: clenched fist with golden aura
9. (r2c3) 阵法 — formation art: glowing array circle
10. (r2c4) 徽记·联盟/圣地 — alliance or holy-land emblem: white cloud ring around a golden sun, round badge
11. (r2c5) 徽记·剑宗 — sword-sect emblem: upright silver sword inside a teal ring
12. (r2c6) 徽记·丹宗 — alchemy-sect emblem: bronze cauldron with a green leaf
13. (r3c1) 徽记·魔道 — demonic-sect emblem: red blood moon behind black horns
14. (r3c2) 徽记·商会/古族 — merchant or clan emblem: gold square-holed coin with a jade knot
15. (r3c3) 徽记·御兽 — beast-taming emblem: brown beast claw inside a green ring
16. (r3c4) 徽记·阵宗/器宗 — formation or forge emblem: eight-trigram ring with a hammer
17. (r3c5) 徽记·佛门 — buddhist emblem: golden lotus with a dharma wheel
18. (r3c6) 城池 — map marker: walled city gate, bold simple silhouette readable at 24 px
19. (r4c1) 村镇 — map marker: small village house, bold simple silhouette readable at 24 px
20. (r4c2) 宗门 — map marker: curved pagoda roof with a flag, bold simple silhouette readable at 24 px
21. (r4c3) 山林 — map marker: round pine tree, bold simple silhouette readable at 24 px
22. (r4c4) 山岳 — map marker: twin mountain peaks, bold simple silhouette readable at 24 px
23. (r4c5) 矿脉 — map marker: crossed pickaxe and ore, bold simple silhouette readable at 24 px
24. (r4c6) 洞窟 — map marker: dark cave mouth in rock, bold simple silhouette readable at 24 px
```

### S16 图标 2

- 保存为：`art-in/S16_icons2.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S16_icons2.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 魔域 — map marker: red horned skull, bold simple silhouette readable at 24 px
2. (r1c2) 战场 — map marker: crossed swords, bold simple silhouette readable at 24 px
3. (r1c3) 遗迹 — map marker: broken stone pillar, bold simple silhouette readable at 24 px
4. (r1c4) 禁地 — map marker: red seal stamp with chains, bold simple silhouette readable at 24 px
5. (r1c5) 古墓 — map marker: tombstone, bold simple silhouette readable at 24 px
6. (r1c6) 海岛 — map marker: island with a palm-like tree, bold simple silhouette readable at 24 px
7. (r2c1) 星域 — map marker: four-pointed star, bold simple silhouette readable at 24 px
8. (r2c2) 裂隙 — map marker: purple jagged crack in space, bold simple silhouette readable at 24 px
9. (r2c3) 道路 — map marker: wooden signpost, bold simple silhouette readable at 24 px
10. (r2c4) 秘境 — map marker: swirling cyan portal, bold simple silhouette readable at 24 px
11. (r2c5) 事件 — map marker: golden starburst exclamation glow (no text), bold simple silhouette readable at 24 px
12. (r2c6) 未解锁 — map marker: iron padlock, bold simple silhouette readable at 24 px
13. (r3c1) 玩家位置 — map marker: cyan diamond map pin with a tiny figure, bold simple silhouette readable at 24 px
14. (r3c2) 应用图标 — game app icon: a silver flying sword over a misty mountain peak and a pale moon, dark teal background, square, fills the whole cell — this one fills its whole cell edge to edge with its own background
15. (r3c3) 凝露草 — small pale-green grass tuft with glistening dew drops
16. (r3c4) 赤阳花 — blazing red-orange flower shaped like a small sun
17. (r3c5) 紫纹参 — ginseng root with purple vein patterns and three leaves
18. (r3c6) 玄冰莲 — ice-blue lotus blossom with frost crystals on the petals
19. (r4c1) 星辉芝 — lingzhi mushroom with deep-blue cap speckled with star dots
20. (r4c2) 龙血藤 — twisting dark-red vine dripping blood-red sap
21. (r4c3) 九窍玲珑果 — round golden-jade fruit with nine tiny holes, soft glow
22. (r4c4) 月华仙兰 — silver-white orchid glowing with moonlight
23. (r4c5) 混元九叶草 — nine-leaf herb whose leaves shift through five element colors, iridescent aura
24. (r4c6) 凝露草种 — small pale-green seed
```

### S17 图标 3

- 保存为：`art-in/S17_icons3.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S17_icons3.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 赤阳花种 — red-orange seed
2. (r1c2) 紫纹参种 — purple-striped seed
3. (r1c3) 玄冰莲种 — ice-blue seed
4. (r1c4) 星辉芝种 — dark-blue seed with star specks
5. (r1c5) 龙血藤种 — dark-red twisted seed
6. (r1c6) 朱果 — round vermilion fruit with two green leaves
7. (r2c1) 净心菩提子 — single pale-gold bodhi seed with a faint halo
8. (r2c2) 地脉灵乳 — shallow jade dish holding glowing milky-white spirit milk
9. (r2c3) 慧明石髓 — glowing white drop of stone marrow on a rock
10. (r2c4) 养魂木心 — piece of heartwood glowing soft blue
11. (r2c5) 悟道古茶 — three ancient tea leaves glowing golden
12. (r2c6) 气运金莲子 — golden lotus seed with a shining aura
13. (r3c1) 千年寿桃 — large pink-white longevity peach with leaves
14. (r3c2) 洗灵仙露 — small crystal vial of glowing dew
15. (r3c3) 真龙精血 — crystal orb holding a drop of golden-red dragon blood
16. (r3c4) 造化青莲 — small blue-green lotus radiating creation light
17. (r3c5) 鸿蒙紫气 — wisp of primordial purple qi sealed in a crystal sphere
18. (r3c6) 粗铁矿 — rough grey iron ore chunk
19. (r4c1) 赤铜精 — polished reddish copper nugget
20. (r4c2) 寒玉髓 — icy pale-cyan jade chunk with frost
21. (r4c3) 紫纹钢 — steel ingot with glowing purple veins
22. (r4c4) 星陨铁 — dark meteorite iron with tiny glowing star specks
23. (r4c5) 白曜庚金 — brilliant white-gold metal ingot with a sharp gleam
24. (r4c6) 虚空晶砂 — small heap of dark-violet crystal sand sparkling like the void
```

### S18 图标 4

- 保存为：`art-in/S18_icons4.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S18_icons4.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 太初玄晶 — black crystal cluster with primordial golden light inside
2. (r1c2) 灵石原矿 — grey rock with embedded translucent cyan spirit-stone crystals
3. (r1c3) 仙晶原矿 — white rock with embedded pink-gold immortal crystals
4. (r1c4) 兽血晶 — small dark-red blood crystal shard
5. (r1c5) 青纹妖丹 — teal beast-core orb with green vein patterns
6. (r1c6) 赤焰妖丹 — red beast-core orb with a flame inside
7. (r2c1) 金纹妖丹 — beast-core orb with gold vein patterns
8. (r2c2) 紫府妖丹 — purple beast-core orb with swirling mist
9. (r2c3) 玄冥妖丹 — black-blue beast-core orb with icy dark aura
10. (r2c4) 劫雷妖丹 — violet beast-core orb crackling with lightning
11. (r2c5) 仙兽内丹 — radiant white-gold inner core wrapped in cloud aura
12. (r2c6) 太古神丹 — ancient amber core ringed by glowing rune circles
13. (r3c1) 法则碎片 — floating translucent crystal fragment covered in glowing runes
14. (r3c2) 混沌精华 — swirling orb of grey-white chaos energy flickering with every color
15. (r3c3) 养气散 — paper packet of white qi-nurturing powder
16. (r3c4) 聚气丹 — pale-blue round pill
17. (r3c5) 凝元丹 — cyan round pill with a faint glow
18. (r3c6) 金液丹 — shiny pill of liquid gold
19. (r4c1) 蕴神丹 — violet pill with a soft spirit glow
20. (r4c2) 归元丹 — jade-green pill with a spiral pattern
21. (r4c3) 九转灵丹 — gold pill wrapped by nine thin spiral rings
22. (r4c4) 仙元丹 — white immortal pill haloed by cloud glow
23. (r4c5) 大罗道丹 — radiant gold pill engraved with a glowing rune circle
24. (r4c6) 止血散 — paper packet of red blood-stopping powder
```

### S19 图标 5

- 保存为：`art-in/S19_icons5.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S19_icons5.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 回春丹 — green rejuvenation pill
2. (r1c2) 生肌丹 — pink flesh-mending pill
3. (r1c3) 续命丹 — deep-red pill with gold flecks
4. (r1c4) 涅槃丹 — orange pill wreathed in phoenix flame
5. (r1c5) 不死仙丹 — radiant white-gold pill of immortality
6. (r1c6) 回气散 — paper packet of blue qi powder
7. (r2c1) 回灵丹 — light-blue pill
8. (r2c2) 凝露丹 — clear dewdrop-shaped crystal pill
9. (r2c3) 灵泉丹 — blue pill with a water-swirl pattern
10. (r2c4) 天元丹 — deep-blue pill with a tiny star inside
11. (r2c5) 仙露丹 — silver-blue pill trailing mist
12. (r2c6) 引气丹 — small white pill with a wisp of qi
13. (r3c1) 筑基丹 — earthy brown-gold foundation pill
14. (r3c2) 结金丹 — gleaming solid-gold pill
15. (r3c3) 凝婴丹 — pale-gold pill with a tiny glowing figure inside
16. (r3c4) 化神丹 — purple pill with a spirit flame
17. (r3c5) 炼虚丹 — translucent pill with a dark void core
18. (r3c6) 合体丹 — two-tone black and white pill
19. (r4c1) 大乘丹 — ornate gold pill with a lotus pattern
20. (r4c2) 问劫丹 — violet pill crackling with tiny lightning
21. (r4c3) 登仙丹 — white pill with a crane-and-cloud glow
22. (r4c4) 延寿丹 — green longevity pill
23. (r4c5) 长春丹 — jade pill with a small leaf
24. (r4c6) 千岁丹 — peach-colored pill
```

### S20 图标 6

- 保存为：`art-in/S20_icons6.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S20_icons6.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 万寿仙丹 — gold pill with carved ring pattern and green glow
2. (r1c2) 化毒丹 — green-black antidote pill
3. (r1c3) 续骨丹 — bone-white pill
4. (r1c4) 清心丹 — pale-blue calming pill with a gentle glow
5. (r1c5) 固基丹 — sturdy brown pill with a stone texture
6. (r1c6) 悟道丹 — gold pill with an eye-like swirl
7. (r2c1) 渡劫丹 — purple pill crackling with lightning
8. (r2c2) 暴血丹 — blood-red spiky pill
9. (r2c3) 金刚丹 — metallic gold pill with an armored shell pattern
10. (r2c4) 神行丹 — light-green pill with wind streaks
11. (r2c5) 聚灵丹 — cyan pill with a spiral
12. (r2c6) 大聚灵丹 — larger cyan pill with a double spiral and glow
13. (r3c1) 洗髓丹 — translucent white marrow-cleansing pill
14. (r3c2) 启智丹 — indigo pill with a single star dot
15. (r3c3) 养魂丹 — ghostly pale-blue pill
16. (r3c4) 定心丹 — calm white-green pill
17. (r3c5) 火球符 — yellow paper talisman with a red flame rune
18. (r3c6) 火球符·玄 — dark-blue paper talisman with a gold flame rune
19. (r4c1) 火球符·天 — gold paper talisman with a blazing flame rune
20. (r4c2) 火球符·圣 — glowing white-gold talisman with a flame rune and fire aura
21. (r4c3) 雷击符 — yellow paper talisman with a purple lightning rune
22. (r4c4) 雷击符·玄 — dark-blue talisman with a gold lightning rune
23. (r4c5) 雷击符·天 — gold talisman with a crackling lightning rune
24. (r4c6) 雷击符·圣 — glowing white-gold talisman wrapped in lightning
```

### S21 图标 7

- 保存为：`art-in/S21_icons7.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S21_icons7.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 冰锥符 — yellow paper talisman with a blue snowflake rune
2. (r1c2) 冰锥符·玄 — dark-blue talisman with a silver snowflake rune
3. (r1c3) 冰锥符·天 — gold talisman frosted with ice crystals
4. (r1c4) 剑气符 — yellow paper talisman with a silver sword rune
5. (r1c5) 剑气符·玄 — dark-blue talisman with a gold sword rune
6. (r1c6) 剑气符·天 — gold talisman with a glowing sword rune
7. (r2c1) 剑气符·圣 — glowing white-gold talisman with sword light
8. (r2c2) 金光符 — yellow paper talisman with a gold shield aura
9. (r2c3) 回春符 — yellow paper talisman with a green leaf rune
10. (r2c4) 金光符·玄 — dark-blue talisman with a golden barrier rune
11. (r2c5) 回春符·玄 — dark-blue talisman with a green leaf rune
12. (r2c6) 金光符·天 — gold talisman radiating a golden barrier
13. (r3c1) 回春符·天 — gold talisman with a glowing green leaf rune
14. (r3c2) 神行符 — yellow paper talisman with a green wind rune
15. (r3c3) 封灵符 — yellow paper talisman bound by black chains
16. (r3c4) 缚妖符 — yellow paper talisman tied with red rope
17. (r3c5) 遁地符 — yellow paper talisman with a brown earth rune sinking into the ground
18. (r3c6) 小聚灵阵盘 — small bronze array disc with a cyan spiral pattern
19. (r4c1) 聚灵阵盘 — jade array disc with a cyan spiral
20. (r4c2) 大聚灵阵盘 — gold array disc with a glowing cyan spiral
21. (r4c3) 周天聚灵阵盘 — starry array disc with a radiant cyan vortex
22. (r4c4) 护山阵盘 — bronze array disc with a hexagram shield pattern
23. (r4c5) 玄甲护山阵盘 — jade array disc with a turtle-shell shield pattern
24. (r4c6) 万象护山阵盘 — gold array disc with a glowing layered barrier
```

### S22 图标 8

- 保存为：`art-in/S22_icons8.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S22_icons8.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 避雷阵盘 — jade array disc with a lightning-rod pattern
2. (r1c2) 引雷归元阵盘 — gold array disc channeling lightning into its center
3. (r1c3) 九霄化劫阵盘 — starry array disc with nine lightning rings
4. (r1c4) 困敌阵盘 — bronze array disc with a green maze pattern
5. (r1c5) 迷踪困敌阵盘 — jade array disc with a misty maze pattern
6. (r1c6) 天罗困敌阵盘 — gold array disc with a glowing net pattern
7. (r2c1) 锐金杀阵盘 — bronze array disc with crossed silver swords
8. (r2c2) 七杀阵盘 — jade array disc with seven red sword marks
9. (r2c3) 诛邪剑阵盘 — gold array disc ringed by glowing swords
10. (r2c4) 妖狼蛋 — grey egg with claw-mark pattern
11. (r2c5) 灵蛇蛋 — green scaly egg
12. (r2c6) 山魈蛋 — brown mottled egg
13. (r3c1) 灵禽蛋 — red-gold egg with flame pattern
14. (r3c2) 玄龟蛋 — dark-blue egg with a hexagon shell pattern
15. (r3c3) 石灵之心 — stone heart with a glowing amber core
16. (r3c4) 幽魂灯 — small lantern holding a blue ghost flame
17. (r3c5) 蛟龙蛋 — large egg with thunder-blue scales and sparks
18. (r3c6) 升仙令 — jade token plaque carved with a flying crane
19. (r4c1) 神域令 — gold divine token with a sun-disk carving
20. (r4c2) 藏宝图残片 — torn scrap of an old treasure map
21. (r4c3) 饲灵丸 — small dish of round brown pet-food pills
22. (r4c4) 铁木剑 — straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip; plain iron, wood or cloth, dull colors
23. (r4c5) 青锋剑 — straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip; bronze and brass, simple decoration
24. (r4c6) 流霜剑 — straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip; polished steel with jade trim, cool tones; frost-blue ice accents
```

### S23 图标 9

- 保存为：`art-in/S23_icons9.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S23_icons9.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 紫电飞剑 — straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip; dark violet steel, subtle glow; purple lightning accents
2. (r1c2) 星河剑 — straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip; starry metal with a green-jade spirit glow; bright silver sheen
3. (r1c3) 斩厄仙剑 — straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip; immortal white and lilac with cloud patterns; bright silver sheen
4. (r1c4) 太初道剑 — straight double-edged jian sword, diagonal from lower-left hilt to upper-right tip; white-gold with a violet chaos aura and glowing dao runes; grey iridescent chaos glow
5. (r1c5) 厚背柴刀 — single-edged dao saber with a curved blade, diagonal; plain iron, wood or cloth, dull colors
6. (r1c6) 血纹刀 — single-edged dao saber with a curved blade, diagonal; bronze and brass, simple decoration; black-red miasma
7. (r2c1) 断岳刀 — single-edged dao saber with a curved blade, diagonal; polished steel with jade trim, cool tones
8. (r2c2) 焚天刀 — single-edged dao saber with a curved blade, diagonal; starry metal with a green-jade spirit glow; flame accents
9. (r2c3) 万劫帝刀 — single-edged dao saber with a curved blade, diagonal; imperial crimson and red-gold, heavy ornament; black-red miasma
10. (r2c4) 赤铜法杖 — magic staff with an ornate head, diagonal; bronze and brass, simple decoration; flame accents
11. (r2c5) 碧潮杖 — magic staff with an ornate head, diagonal; dark violet steel, subtle glow; blue wave accents
12. (r2c6) 玄冥法杖 — magic staff with an ornate head, diagonal; gold trim and teal gems, soft aura; frost-blue ice accents
13. (r3c1) 九霄雷杖 — magic staff with an ornate head, diagonal; holy gold with radiant highlights; purple lightning accents
14. (r3c2) 清风扇 — open folding fan; polished steel with jade trim, cool tones; green wind swirls
15. (r3c3) 焚风羽扇 — open folding fan; starry metal with a green-jade spirit glow; flame accents
16. (r3c4) 太虚拂尘 — daoist horsetail whisk (fuchen) with a long handle; gold trim and teal gems, soft aura; golden light rays
17. (r3c5) 无尘仙拂 — daoist horsetail whisk (fuchen) with a long handle; immortal white and lilac with cloud patterns; golden light rays
18. (r3c6) 兽皮甲 — chest armor cuirass, front view; plain iron, wood or cloth, dull colors
19. (r4c1) 铁鳞甲 — chest armor cuirass, front view; bronze and brass, simple decoration
20. (r4c2) 玄龟甲 — chest armor cuirass, front view; polished steel with jade trim, cool tones
21. (r4c3) 赤炎铠 — chest armor cuirass, front view; dark violet steel, subtle glow
22. (r4c4) 金纹宝甲 — chest armor cuirass, front view; gold trim and teal gems, soft aura
23. (r4c5) 镇岳古铠 — chest armor cuirass, front view; starry metal with a green-jade spirit glow
24. (r4c6) 圣辉战甲 — chest armor cuirass, front view; holy gold with radiant highlights
```

### S24 图标 10

- 保存为：`art-in/S24_icons10.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S24_icons10.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 不灭仙铠 — chest armor cuirass, front view; immortal white and lilac with cloud patterns
2. (r1c2) 帝陨甲 — chest armor cuirass, front view; imperial crimson and red-gold, heavy ornament
3. (r1c3) 混元道铠 — chest armor cuirass, front view; white-gold with a violet chaos aura and glowing dao runes
4. (r1c4) 粗布衣 — daoist robe laid flat, front view; plain iron, wood or cloth, dull colors
5. (r1c5) 青云法衣 — daoist robe laid flat, front view; bronze and brass, simple decoration
6. (r1c6) 流云袍 — daoist robe laid flat, front view; polished steel with jade trim, cool tones
7. (r2c1) 星纹法袍 — daoist robe laid flat, front view; dark violet steel, subtle glow
8. (r2c2) 紫霞仙衣 — daoist robe laid flat, front view; gold trim and teal gems, soft aura
9. (r2c3) 太虚道袍 — daoist robe laid flat, front view; starry metal with a green-jade spirit glow
10. (r2c4) 圣莲法衣 — daoist robe laid flat, front view; holy gold with radiant highlights
11. (r2c5) 九天羽衣 — daoist robe laid flat, front view; immortal white and lilac with cloud patterns
12. (r2c6) 帝霄袍 — daoist robe laid flat, front view; imperial crimson and red-gold, heavy ornament
13. (r3c1) 无垢道衣 — daoist robe laid flat, front view; white-gold with a violet chaos aura and glowing dao runes
14. (r3c2) 平安玉佩 — jade pendant with a tassel; plain iron, wood or cloth, dull colors
15. (r3c3) 清心玉佩 — jade pendant with a tassel; polished steel with jade trim, cool tones
16. (r3c4) 养魂玉 — jade pendant with a tassel; gold trim and teal gems, soft aura
17. (r3c5) 圣心佩 — jade pendant with a tassel; holy gold with radiant highlights
18. (r3c6) 帝心玉玺佩 — jade pendant with a tassel; imperial crimson and red-gold, heavy ornament
19. (r4c1) 聚气戒 — finger ring with a gem; bronze and brass, simple decoration
20. (r4c2) 锐金戒 — finger ring with a gem; dark violet steel, subtle glow
21. (r4c3) 破妄戒 — finger ring with a gem; starry metal with a green-jade spirit glow
22. (r4c4) 仙缘戒 — finger ring with a gem; immortal white and lilac with cloud patterns
23. (r4c5) 道源戒 — finger ring with a gem; white-gold with a violet chaos aura and glowing dao runes
24. (r4c6) 铜纹手镯 — bangle bracelet; bronze and brass, simple decoration
```

### S25 图标 11

- 保存为：`art-in/S25_icons11.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S25_icons11.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 缠丝镯 — bangle bracelet; dark violet steel, subtle glow
2. (r1c2) 伏龙镯 — bangle bracelet; starry metal with a green-jade spirit glow
3. (r1c3) 锁劫镯 — bangle bracelet; immortal white and lilac with cloud patterns
4. (r1c4) 竹叶舟 — small flying boat seen from the side; plain iron, wood or cloth, dull colors
5. (r1c5) 青木飞舟 — small flying boat seen from the side; bronze and brass, simple decoration
6. (r1c6) 流云舟 — small flying boat seen from the side; dark violet steel, subtle glow
7. (r2c1) 破空梭 — small flying boat seen from the side; holy gold with radiant highlights; starry void ripples
8. (r2c2) 星槎帝辇 — small flying boat seen from the side; imperial crimson and red-gold, heavy ornament
9. (r2c3) 御风葫芦 — large riding gourd trailing cloud; polished steel with jade trim, cool tones
10. (r2c4) 紫金葫芦 — large riding gourd trailing cloud; starry metal with a green-jade spirit glow
11. (r2c5) 青莲台 — lotus-flower throne platform; gold trim and teal gems, soft aura
12. (r2c6) 九品莲台 — lotus-flower throne platform; immortal white and lilac with cloud patterns
13. (r3c1) 渡世道莲 — lotus-flower throne platform; white-gold with a violet chaos aura and glowing dao runes; starry void ripples
14. (r3c2) 布褡裢 — drawstring storage pouch; plain iron, wood or cloth, dull colors
15. (r3c3) 储物袋 — drawstring storage pouch; bronze and brass, simple decoration
16. (r3c4) 乾坤袋 — drawstring storage pouch; polished steel with jade trim, cool tones
17. (r3c5) 须弥袋 — drawstring storage pouch; gold trim and teal gems, soft aura
18. (r3c6) 袖里乾坤袋 — drawstring storage pouch; immortal white and lilac with cloud patterns
19. (r4c1) 纳物戒 — storage ring with a large square gem; dark violet steel, subtle glow
20. (r4c2) 芥子戒 — storage ring with a large square gem; starry metal with a green-jade spirit glow
21. (r4c3) 洞天戒 — storage ring with a large square gem; holy gold with radiant highlights
22. (r4c4) 寰宇戒 — storage ring with a large square gem; imperial crimson and red-gold, heavy ornament
23. (r4c5) 道藏戒 — storage ring with a large square gem; white-gold with a violet chaos aura and glowing dao runes
24. (r4c6) 护身铜镜 — round hand mirror with a carved back; plain iron, wood or cloth, dull colors
```

### S26 图标 12

- 保存为：`art-in/S26_icons12.png`
- 画布：横版 1536×1024，6 列 × 4 行，每格 256×256
- 布局参考图：`docs/art-prompts/templates/S26_icons12.png`

```text
Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1536×1024 px. Imagine an invisible grid of 6 columns × 4 rows (each cell 256×256 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.

BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.

ITEMS:
1. (r1c1) 破妄古镜 — round hand mirror with a carved back; gold trim and teal gems, soft aura
2. (r1c2) 轮回镜 — round hand mirror with a carved back; imperial crimson and red-gold, heavy ornament; clock-like rings
3. (r1c3) 粗陶丹炉 — alchemy furnace with three legs and a lid; plain iron, wood or cloth, dull colors
4. (r1c4) 青铜丹炉 — alchemy furnace with three legs and a lid; bronze and brass, simple decoration
5. (r1c5) 地火丹炉 — alchemy furnace with three legs and a lid; gold trim and teal gems, soft aura; flame accents
6. (r1c6) 惊魂铃 — hanging bronze bell; bronze and brass, simple decoration; ghostly blue soul glow
7. (r2c1) 镇魂钟 — hanging bronze bell; starry metal with a green-jade spirit glow; ghostly blue soul glow
8. (r2c2) 万古钟 — hanging bronze bell; imperial crimson and red-gold, heavy ornament; ghostly blue soul glow
9. (r2c3) 镇山印 — square seal stamp with a beast-shaped handle; polished steel with jade trim, cool tones; brown-yellow earth tones
10. (r2c4) 覆海印 — square seal stamp with a beast-shaped handle; holy gold with radiant highlights; blue wave accents
11. (r2c5) 五行阵盘 — round array compass plate; polished steel with jade trim, cool tones
12. (r2c6) 周天阵盘 — round array compass plate; starry metal with a green-jade spirit glow
13. (r3c1) 玲珑塔 — miniature multi-tier pagoda; dark violet steel, subtle glow
14. (r3c2) 九层镇狱塔 — miniature multi-tier pagoda; holy gold with radiant highlights; golden light rays
15. (r3c3) 太初道塔 — miniature multi-tier pagoda; white-gold with a violet chaos aura and glowing dao runes; grey iridescent chaos glow
16. (r3c4) 紫铜鼎 — three-legged ding cauldron; dark violet steel, subtle glow
17. (r3c5) 造化鼎 — three-legged ding cauldron; immortal white and lilac with cloud patterns
18. (r3c6) 养剑葫芦 — small treasure gourd releasing a swirl of energy; dark violet steel, subtle glow; bright silver sheen
19. (r4c1) 吞天葫芦 — small treasure gourd releasing a swirl of energy; immortal white and lilac with cloud patterns; starry void ripples
20. (r4c2) 无瑕护心佩 — heart-protecting mirror amulet on a cord; starry metal with a green-jade spirit glow
21. (r4c3) 法则结晶 — floating faceted law crystal; immortal white and lilac with cloud patterns
22. (r4c4) 大道结晶 — floating faceted law crystal; white-gold with a violet chaos aura and glowing dao runes
```

## 批次 5（P2）：天劫与剧情插画

### S27 天劫与剧情插画

- 保存为：`art-in/S27_illust1.png`
- 画布：竖版 1024×1536，4 列 × 4 行，每格 256×384（2:3 竖幅插画）
- 布局参考图：`docs/art-prompts/templates/S27_illust1.png`

```text
Create a sheet of 12 separate PIXEL-ART ILLUSTRATION panels for an original 2D Chinese xianxia RPG.

LAYOUT: one single image, exactly 1024×1536 px. Imagine an invisible grid of 4 columns × 4 rows (each cell 256×384 px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.
Each cell is one complete, separate portrait 2:3 full-screen illustration filling the cell edge to edge. Separate neighbouring panels with straight 8-px black gutters. Cells 13–16: solid black.
Dramatic, atmospheric composition; keep the center calm enough that a text box can sit over the lower half. No readable text.

STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.
- Backgrounds may use more colors (up to ~40 per panel) and ordered dithering for skies, but stay crisp pixel art.

PANELS:
1. (r1c1) 雷劫 — heavenly tribulation: black storm clouds with a vortex, purple lightning striking down
2. (r1c2) 九九雷劫 — ninefold tribulation: massive thunder vortex with nine rings of golden-purple lightning
3. (r1c3) 心魔劫 — inner-demon tribulation: dark red mist with ghostly shadows and a cracked mirror
4. (r1c4) 五行劫 — five-element tribulation: sky split into fire, water, wood, metal and earth zones
5. (r2c1) 仙劫 — immortal tribulation: golden clouds parting, celestial thunder made of light
6. (r2c2) 大道劫 — great dao tribulation: giant glowing rune circles in the sky, rays of law
7. (r2c3) 混沌劫 — chaos tribulation: grey-black swirling chaos with multicolored lightning
8. (r2c4) 帝劫 — emperor tribulation: crimson-gold sky, a colossal shadowy hand descending
9. (r3c1) 纪元劫 — era tribulation: cosmic scene with a shattered moon and falling stars
10. (r3c2) 突破 — breakthrough moment: a meditating cultivator silhouette bursting with golden light, clouds swirling outward
11. (r3c3) 身死 — death: lone tombstone on a hill at dusk, withered tree, scattered petals
12. (r3c4) 封面 — game cover art: a young cultivator standing on a cliff edge facing a vast sea of clouds, floating mountains and a flying sword, moonrise (no text)
```
