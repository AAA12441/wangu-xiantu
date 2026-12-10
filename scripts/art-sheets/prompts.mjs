// 生成 docs/ART_PROMPTS_CHATGPT.md（可直接复制给 ChatGPT 的分批提示词）与布局参考图。
//   node scripts/art-sheets/prompts.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { buildLayout, GRIDS, cellRect } from './layout.mjs';

const DOC = 'docs/ART_PROMPTS_CHATGPT.md', TPL = 'docs/art-prompts/templates';
const sheets = await buildLayout();

// ───────── 提示词片段（英文给模型） ─────────
const PALETTE = 'ink #0b1114 #1a262b #33474e · teal #1f4a4f #4f9a96 #7fe0d0 · gold #4a3a1c #c9a961 #f3dc9a · jade-white #8d9a96 #e9e4d4 · purple #4a3a6a #7d6bb3 #b58cff · red #7a2a22 #b3402f #e0624f · green #2f6a46 #4f9a5a #8fd68a · blue #2c4a7a #4a7ab8 #7fb4ec · brown #6b4a30 #9c6e44 #c9a26b · grey #4a5258 #70787e #a0a8ae · skin #b8876a #e2b999 #f3d9c4';
const STYLE = `STYLE (applies to every item):
- Crisp retro pixel art in the spirit of 16-bit console RPGs: chunky square pixels on one consistent pixel grid, hard edges, NO anti-aliasing, NO blur, NO soft gradients, NO painterly, 3D-render or photo look.
- Limited palette, about 12–16 colors per item, preferring this palette: ${PALETTE}.
- 1-pixel dark outline (#0b1114 / #1a262b); light comes from the top-left; shadows slightly cooler, highlights slightly warmer.
- Original Eastern xianxia (Chinese cultivation fantasy) design language: upturned eaves, jade, bronze, talismans, cloud patterns, lanterns, flying swords. No Western medieval knights or castles.
- All designs are original. Do not imitate any existing game, anime, film or novel character, logo or item.
- Absolutely no text, letters, numbers, labels, captions, watermarks or signatures anywhere in the image.`;
const BG = {
  transparent: `BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure magenta #FF00FF background instead. Never draw a checkerboard pattern, never use #FF00FF or near-magenta inside the items, no drop shadows on the background, no cast shadows outside the item except a small contact shadow directly under standing objects.`,
  black: `BACKGROUND: solid pure black #000000 everywhere (the black will be converted to transparency, so do not use black inside the effects except as the background; effects are made of bright glowing pixels).`,
  none: '',
};
const BG_GREEN = `BACKGROUND: fully transparent (real alpha channel, PNG). If you cannot output transparency, use ONE flat solid pure green #00FF00 background instead (NOT magenta on this sheet). Never draw a checkerboard pattern, never use #00FF00 inside the items, no cast shadows outside the item except a small contact shadow directly under it.
SECT COLOR MARKERS: items marked {SECT COLORS} must paint their ROOF TILES (or main cloth) only in MAGENTA shades #3a003a #6a006a #a000a0 #d800d8 #ff5cff, and their trim / banners / ridge ornaments only in CYAN shades #003a3a #006a6a #00a0a0 #00d8d8 #5cffff. These placeholder colors are replaced by each sect's own colors in the game. Do not use magenta or cyan on any other item.`;
const gridLine = (g, sh) => `LAYOUT: one single image, exactly ${g.canvas[0]}×${g.canvas[1]} px. Imagine an invisible grid of ${g.cols} columns × ${g.rows} rows (each cell ${Math.round(g.canvas[0] / g.cols)}×${Math.round(g.canvas[1] / g.rows)} px). Fill cells in reading order (left→right, then next row) exactly as numbered below. Do NOT draw the grid lines.`;
const SIZE = {
  icon: 'Each item is a 32×32-pixel inventory icon enlarged ~6× (about 190×190 px), centered in its cell, at least 24 px of empty space to every cell edge, items never touch each other. Icons are seen from a slight 3/4 angle, bold readable silhouette, fills most of its 190 px box.',
  large: 'Each creature is a 96×96-pixel battle sprite enlarged ~2× (about 192 px), full body, standing on the bottom of its area, side view FACING LEFT (head toward the left edge). Bosses (cells 9–16) are bigger, more ornate and more menacing than the normal beasts (cells 1–8) but use the same 2× pixel scale. At least 24 px empty margin to every cell edge.',
  portrait: 'Each cell is one character bust portrait (head and shoulders, slight 3/4 view facing right), 80×96 pixels enlarged 3× (about 240×288 px), centered, shoulders cut off flat at the bottom of the bust. Same head size and framing for all 16. Asian xianxia characters, expressive faces, varied hair colors (mostly black/brown, some white/silver).',
  prop: 'Each item is a game-world object in 3/4 top-down view (we see the top and the front), standing on the ground with a tiny dark contact shadow, enlarged ~3–4× so it fills about 200 px of its cell (keep the proportion given in brackets, e.g. [1:2] = one unit wide, two units tall). At least 20 px empty margin to every cell edge.',
};

const cellList = sh => sh.cells.map((c, i) => {
  const r = cellRect(sh.grid, i), pos = `r${r.row + 1}c${r.col + 1}`;
  const ratio = sh.art === 'prop' ? ` [${ratioOf(c.target)}]` : '';
  return `${i + 1}. (${pos}) ${c.cn} — ${c.desc}${ratio}${c.rc ? ' {SECT COLORS}' : ''}${c.fill ? ' — this one fills its whole cell edge to edge with its own background' : ''}`;
}).join('\n');
const ratioOf = ([w, h]) => { const g = (a, b) => (b ? g(b, a % b) : a), k = g(w, h); return `${w / k}:${h / k}`; };

function promptOf(sh) {
  const g = GRIDS[sh.grid];
  if (sh.kind === 'tile') return `Create a pixel-art TILESET sheet for an original 2D Chinese xianxia RPG.

${gridLine(g, sh)}
Each cell contains ONE seamless ground texture: a 32×32-pixel tile enlarged exactly 4× (128×128 px), repeated 2×2 so it fills the whole 256×256 cell. The tile must wrap seamlessly on all four sides (no visible seams when repeated). Pure top-down view, flat, no perspective, no objects, no shadows from objects, evenly lit, subtle low-contrast detail so large areas do not look noisy. Cells ${sh.cells.length + 1}–24: solid black.

${STYLE}

TILES:
${cellList(sh)}`;
  if (sh.kind === 'decor') return `Create a pixel-art sheet of GROUND DECORATION OVERLAYS for an original 2D Chinese xianxia RPG (3/4 top-down view).

${gridLine(g, sh)}
In the center of each cell imagine a 192×192 px square = one 32×32-pixel ground tile enlarged 6×. Draw the small decoration inside that square only (it will be laid over grass/stone tiles), scattered naturally, never filling the square completely, nothing outside it. Same 6× pixel scale for every cell.

${STYLE}

${BG.transparent}

ITEMS:
${cellList(sh)}`;
  if (sh.kind === 'fx') return `Create a pixel-art SKILL EFFECT ANIMATION sheet for an original 2D Chinese xianxia RPG battle.

LAYOUT: one single image, exactly ${g.canvas[0]}×${g.canvas[1]} px, an invisible grid of 8 columns × 12 rows, each cell 128×128 px. EACH ROW IS ONE EFFECT: its animation frames go left→right, frame 1 in column 1. Draw only the number of frames given; leave the remaining cells of the row black. Rows after the last listed effect stay completely black. Inside every cell the effect is centered and at most 112×112 px (it is a 64×64-pixel frame enlarged ~1.75×). Frames of one row must be the same effect evolving smoothly (start → peak → fade out). For PROJECTILE effects the first frames show the projectile flying toward the RIGHT (keep it centered in the cell), the remaining frames show the impact burst.

${STYLE}
- Effects may use bright saturated glow colors with stepped (dithered) falloff, still on the pixel grid.

${BG.black}

EFFECTS (one per row):
${sh.cells.map((c, i) => `Row ${i + 1}: ${c.cn} — ${c.desc}. ${c.frames} frames${c.proj ? ` (frames 1–${c.fly}: projectile flying right; frames ${c.fly + 1}–${c.frames}: impact)` : ''}.`).join('\n')}`;
  if (sh.kind === 'panel') {
    const wide = sh.grid === 'W16';
    return `Create a sheet of ${sh.cells.length} separate PIXEL-ART ${wide ? 'BACKGROUND' : 'ILLUSTRATION'} panels for an original 2D Chinese xianxia RPG.

${gridLine(g, sh)}
Each cell is one complete, separate ${wide ? 'landscape 3:2 battle/scene background' : 'portrait 2:3 full-screen illustration'} filling the cell edge to edge. Separate neighbouring panels with straight 8-px black gutters. Cells ${sh.cells.length + 1}–16: solid black.
${wide ? 'Side-view scenery with depth (sky, distant layer, midground); keep the lower third a fairly open, flat ground area where battle characters will stand. No characters, no creatures in the foreground.' : 'Dramatic, atmospheric composition; keep the center calm enough that a text box can sit over the lower half. No readable text.'}

${STYLE}
- Backgrounds may use more colors (up to ~40 per panel) and ordered dithering for skies, but stay crisp pixel art.

PANELS:
${cellList(sh)}`;
  }
  return `Create a pixel-art SPRITE SHEET for an original 2D Chinese xianxia RPG.

${gridLine(g, sh)}
${SIZE[sh.art]}

${STYLE}

${sh.chroma === 'green' ? BG_GREEN : BG[sh.bg]}

ITEMS:
${cellList(sh)}`;
}

// ───────── 布局参考图（可选上传给 ChatGPT） ─────────
fs.mkdirSync(TPL, { recursive: true });
for (const sh of sheets) {
  const g = GRIDS[sh.grid], [W, H] = g.canvas, n = sh.kind === 'fx' ? sh.cells.length : sh.cells.length;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="${sh.kind === 'fx' ? '#000' : sh.bg === 'transparent' ? '#ff00ff' : '#222'}"/>`;
  for (let i = 0; i < g.cols * g.rows; i++) {
    const r = cellRect(sh.grid, i), used = sh.kind === 'fx' ? Math.floor(i / 8) < n && (i % 8) < sh.cells[Math.floor(i / 8)].frames : i < n;
    svg += `<rect x="${r.x + 2}" y="${r.y + 2}" width="${r.w - 4}" height="${r.h - 4}" fill="none" stroke="${used ? '#ffffff' : '#555'}" stroke-width="2" stroke-dasharray="${used ? '0' : '6 6'}"/>`;
    if (used) svg += `<text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 14}" font-family="sans-serif" font-size="${Math.min(40, r.h / 3)}" fill="#ffffff" text-anchor="middle">${sh.kind === 'fx' ? `${Math.floor(i / 8) + 1}-${i % 8 + 1}` : i + 1}</text>`;
  }
  svg += '</svg>';
  await sharp(Buffer.from(svg)).png({ palette: true, colors: 8 }).toFile(path.join(TPL, `${sh.file}.png`));
}

// ───────── 文档 ─────────
const B = { 1: ['批次 1', '妖兽、首领与人物头像', 'P0', '战斗和对话中最显眼；也用来确认整体画风'], 2: ['批次 2', '地表、装饰、道具与建筑', 'P0', '修行主界面与秘境的场景全部由它们拼成'], 3: ['批次 3', '战斗背景与技能特效', 'P1', '战斗画面的背景与招式表现'], 4: ['批次 4', '物品、装备与界面图标', 'P1', '背包、商店、炼制、地图标记'], 5: ['批次 5', '天劫与剧情插画', 'P2', '天劫、突破、死亡弹窗与封面'] };
const total = sheets.length, assetCount = sheets.reduce((a, s) => a + s.cells.length, 0);
let md = `# 给 ChatGPT 的像素素材生成提示词

> 本文件由 \`npm run art:prompts\` 根据 \`scripts/art-sheets/layout.mjs\` 自动生成，修改布局后请重新生成。裁切导入用同一份布局，所以**顺序、格子、尺寸以本文件为准**。

共 **${total} 张图**，覆盖 **${assetCount} 个素材位**：全部现有角色立绘、妖兽、首领、图块、道具、建筑、特效、图标和插画。

## 1. 使用方法（先读）

1. 按批次顺序生成。先做「第 0 步 试做」，确认画风和裁切效果满意，再做其余批次。
2. 每个批次新开一个 ChatGPT 对话。把该批次每张图的提示词**整段复制**发送，一次只发一张。
3. 第一张满意的图出来后，后续每张都把它作为附件一起发，并补一句：\`Match the pixel scale, outline, palette and lighting of the attached image exactly.\`，用来保持画风统一。
4. 如果 ChatGPT 擅自改了尺寸、少画、多画或画上了文字，回复对应的「返工话术」（第 8 节）让它重画。只有个别格子不对时，可以用图片编辑功能只框选那一格重画。
5. 可选：把 \`docs/art-prompts/templates/\` 中同名的布局参考图作为附件一起发，并说明 \`The attached image only shows the cell layout and numbering. Do not draw the grid, lines or numbers.\`
6. 下载 PNG，**按编号命名**（如 \`S01_beasts.png\`，至少以 \`S01\` 开头），统一放进项目根目录的 \`art-in/\` 文件夹。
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
${Object.entries(GRIDS).map(([k, g]) => `| ${k} | ${g.canvas.join('×')} | ${g.cols}×${g.rows} | ${Math.round(g.canvas[0] / g.cols)}×${Math.round(g.canvas[1] / g.rows)} | ${g.note.split('，').slice(-1)[0]} |`).join('\n')}

通用规则：
- **排列顺序**：从左到右、从上到下，第 1 格在左上角。
- **间距**：物件距格子边缘至少 20–24 px，物件之间互不接触。插画之间用 8 px 黑色分隔线。地表图块铺满整格，不留间距。
- **背景**：精灵类为透明，或纯洋红 #FF00FF（场景道具与建筑 S06–S10 改用纯绿 #00FF00，因为洋红被用作宗门配色标记）；特效为纯黑 #000000（脚本会把亮度转换为透明度）；图块和插画不需要透明。
- **放大倍数**：每张图集内统一（图标约 6 倍、妖兽约 2 倍、头像 3 倍、地表 4 倍、装饰 6 倍、特效约 1.75 倍）。最终尺寸由脚本缩放决定，不要求 ChatGPT 画得分毫不差。

## 3. 统一画风

写在每段提示词里，无需单独发送：
- 16 位机时代风格的复古像素画：硬边、无抗锯齿、无模糊、无渐变柔光。
- 每件物品约 12–16 色，优先使用游戏色板（与 \`ART_STYLE_GUIDE.md\` 一致）。
- 1 像素深色描边，光源在左上，阴影偏冷、高光偏暖。
- 视角：场景物件和建筑为俯视 3/4 视角；妖兽为侧面朝左（战斗中敌人在右侧面向玩家）；头像为 3/4 侧脸；图标为略带角度的正面；地表图块为正俯视。
- 原创的东方玄幻元素，不模仿任何现有作品，图中不出现任何文字。

## 4. 文件命名与分类

- **ChatGPT 输出的图集**：\`S<两位编号>_<英文名>.png\`，例如 \`S15_icons1.png\`，放在 \`art-in/\`（已加入 .gitignore，不提交原图）。
- **裁切结果**：文件名即游戏素材 ID（\`eq_sword1.png\`、\`beast_wolf.png\`、\`tiles_ground.png\`……），先写入 \`assets-import/\`，确认后覆盖 \`public/assets/<分类>/\`。
- **分类目录**：monsters、bosses、portraits、tilesets、buildings、effects、items、equipment、skills、ui、maps。它们与 \`public/assets/asset-manifest.json\` 和 \`docs/ASSET_SPEC.md\` 一致。

## 5. 批次计划与优先级

**第 0 步：试做。** 先生成 S01（妖兽与首领）和 S15（图标 1），各跑一次第 6 节的裁切，看检查图是否满意。不满意就调整措辞或换参考图，满意后再批量生成。

| 批次 | 优先级 | 内容 | 图数 | 说明 |
|---|---|---|---|---|
${Object.entries(B).map(([k, b]) => { const ss = sheets.filter(s => s.batch === +k); return `| ${b[0]} | ${b[2]} | ${b[1]} | ${ss.length}（${ss.map(s => 'S' + String(s.no).padStart(2, '0')).join('、')}） | ${b[3]} |`; }).join('\n')}

各图集的内容：

| 编号 | 名称 | 网格 | 素材数 | 背景 | 导入为 |
|---|---|---|---|---|---|
${sheets.map(s => `| S${String(s.no).padStart(2, '0')} | ${s.title} | ${s.grid} | ${s.cells.length}${s.kind === 'fx' ? ' 个特效' : ''} | ${s.kind === 'fx' ? '纯黑' : s.bg === 'transparent' ? (s.chroma === 'green' ? '透明/纯绿' : '透明/洋红') : '无'} | ${s.kind === 'tile' ? 'tiles_ground（另由脚本生成 5 个动画帧与 64 个边缘过渡）' : s.kind === 'decor' ? 'tiles_decor' : s.cells.some(c => c.id.startsWith('prop:')) ? 'tiles_props 与 bld_*' : s.kind === 'fx' ? 'fx_*（帧横向拼接）' : '同名 PNG'} |`).join('\n')}

## 6. 裁切、检查、导入

\`\`\`bash
npm run art:slice -- art-in                 # 裁切 art-in/ 里的全部图集，结果写入 assets-import/
npm run art:slice -- art-in --only S01,S15  # 只处理指定编号
npm run art:slice -- art-in --flip S01      # 妖兽画成朝右时，水平翻转
# 打开 assets-import/_preview/Sxx.png 目视检查（每个结果放大 3 倍、棋盘格底）
npm run art:apply                           # 覆盖到 public/assets/
npm run assets:validate && npm test         # 校验尺寸、透明度、清单
npm run dev                                 # 进游戏看效果
\`\`\`

脚本对每张图集的处理：
1. 校验画布尺寸，若比例不对会提示。
2. 识别背景：透明、边缘主色、洋红、棋盘格，从画布边缘泛洪去除。
3. 对前景做连通域分析，按重心把内容分配到格子。
4. 取包围盒，等比缩放到目标尺寸（场景物件与妖兽底部对齐，图标居中）。
5. 用 24–64 色做无抖动调色板量化，透明度二值化（特效保留半透明光晕）。
6. 地表图块：取一个平铺周期缩到 32×32，平移首帧生成水、星砂、岩浆、血池的动画帧，按游戏规则自动生成 8 个方向的边缘过渡。
7. 道具与装饰：写回原图集中对应的位置；特效帧横向拼接；传送门三帧拼成一张。
8. 在 \`assets-import/imported.json\` 登记来源。之后 \`npm run assets:generate\` 重新生成程序素材时，会自动再次覆盖这些导入图，不会丢失。

裁切报告会列出：空格子、内容超出格子（可能与相邻物件粘连）、特效空帧。对应格子返工即可，不必整张重画：重新生成后只用 \`--only\` 处理那一张。

**自检**：\`npm run art:selftest\` 用现有素材伪造 27 张"ChatGPT 图集"，加入随机错位，以及洋红、透明、棋盘格三种背景，再裁切回来与原图比较。当前全部通过。

## 7. 不建议用 ChatGPT 生成的素材

| 素材 | 原因 | 做法 |
|---|---|---|
| 角色分层行走图 \`char_*\`（25 张，每张 40 帧） | 身体、服饰、发型、武器分层叠加，要求每帧逐像素对齐；AI 无法保证帧间与层间对齐 | 继续由 \`scripts/generate-assets/characters.mjs\` 程序生成；若想换风格，参考 S02/S03 头像调整其色板与造型 |
| 品阶边框 \`frame_g1..10\` | 是精确的 1–2 像素线框，AI 画反而不准 | 保持程序生成 |
| 世界地图 \`worldmap_0..7\` | 60 个地点的坐标写在游戏数据里，AI 画的地图对不上位置 | 保持程序生成；地图上的地点标记图标已包含在图标批次里 |
| 界面面板与按钮 | 由 CSS 绘制，没有图片 | 不需要 |
| 音乐与音效 | 不属于图片 | 已由 Web Audio 实时合成 |

## 8. 返工话术（直接复制）

- 尺寸不对：\`The image must be exactly WIDTH×HEIGHT px. Regenerate with the same content at that size.\`（把 WIDTH×HEIGHT 换成该图集的画布尺寸）
- 数量或顺序不对：\`There must be exactly N separate items in reading order as listed; item 7 is missing / items 3 and 4 are swapped. Regenerate.\`
- 出现文字或编号：\`Remove all text, numbers and labels. Regenerate without any text.\`
- 不够像素：\`Make it true pixel art: visible square pixels on one grid, no anti-aliasing, no smooth gradients, no blur.\`
- 背景不透明或出现棋盘格：\`Use a real transparent background, or a flat solid #FF00FF magenta background. No checkerboard.\`
- 物件粘连：\`Keep every item inside its own cell with at least 24 px of empty space around it; items must not touch.\`
- 妖兽朝向错误：\`All creatures must face LEFT.\`（也可以不返工，用 \`--flip\` 翻转）
- 画风不统一：附上已通过的图，\`Match the pixel scale, outline, palette and lighting of the attached image exactly.\`

## 9. 许可与记录

- 按 OpenAI 的服务条款，生成内容归使用者所有。提示词均为原创描述，不指向任何现有作品。
- 导入时脚本自动在 \`assets-import/imported.json\` 记录来源。正式发布前，在 \`THIRD_PARTY_ASSETS.md\` 加一行「ChatGPT 生成素材」说明。
- 原始 ChatGPT 图集放在 \`art-in/\`，不提交。仓库只提交裁切后的游戏素材。

---

# 分批提示词

每个代码块就是一次完整的发送内容。
`;
for (const [k, b] of Object.entries(B)) {
  md += `\n## ${b[0]}（${b[2]}）：${b[1]}\n`;
  for (const sh of sheets.filter(s => s.batch === +k)) {
    const g = GRIDS[sh.grid];
    md += `\n### S${String(sh.no).padStart(2, '0')} ${sh.title}\n\n- 保存为：\`art-in/${sh.file}.png\`\n- 画布：${g.note}\n- 布局参考图：\`docs/art-prompts/templates/${sh.file}.png\`\n\n\`\`\`text\n${promptOf(sh)}\n\`\`\`\n`;
  }
}
fs.writeFileSync(DOC, md);
console.log(`写出 ${DOC}（${total} 张图集、${assetCount} 个素材位）与 ${TPL}/ 布局参考图`);
