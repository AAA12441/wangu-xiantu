// 生成第二期提示词 docs/ART_PROMPTS_CHATGPT_UI.md（中文，批次 6–8：界面一新、世界地图、人物分层），
// 以及布局参考图 docs/art-prompts/templates/S28–S30 和重绘参考图 docs/art-prompts/ref/S31–S62。
//   node scripts/art-sheets/prompts-ui.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { buildLayout, GRIDS, cellRect, REF_DIR } from './layout.mjs';

const DOC = 'docs/ART_PROMPTS_CHATGPT_UI.md', TPL = 'docs/art-prompts/templates';
const sheets = (await buildLayout()).filter(s => s.batch >= 6);
const code = sh => 'S' + String(sh.no).padStart(2, '0');

// ───────── 提示词片段 ─────────
const STYLE = `【统一画风】
- 16 位主机时代的精致像素画：所有像素落在同一个方形像素网格上，边缘锐利；不要抗锯齿、模糊、柔和渐变，不要水彩、厚涂、3D 渲染或照片质感。
- 限定色板，优先使用：墨蓝 #0b1114 #1a262b #33474e · 石青 #1f4a4f #4f9a96 #7fe0d0 · 古金 #4a3a1c #c9a961 #f3dc9a · 玉白 #8d9a96 #e9e4d4 · 紫 #4a3a6a #7d6bb3 #b58cff · 朱红 #7a2a22 #b3402f #e0624f · 翠绿 #2f6a46 #4f9a5a #8fd68a · 天蓝 #2c4a7a #4a7ab8 #7fb4ec · 赭石 #6b4a30 #9c6e44 #c9a26b。
- 1 像素深色描边，光源统一来自左上方，暗部略偏冷、亮部略偏暖。
- 原创的东方修仙设计语言：飞檐、青铜、玉石、符箓、云纹、回纹、如意。不要西式中世纪元素。
- 全部为原创设计，不模仿任何现有游戏、动画、影视或小说中的角色、标志或道具。
- 画面中绝对不要出现任何文字、字母、数字、标签、水印或签名。`;
const BG = `【背景】完全透明（PNG 透明通道）。如果无法输出透明，就用单一的纯洋红色 #FF00FF 作背景。不要画棋盘格；素材内部不要使用洋红或接近洋红的颜色；背景上不要有投影。`;
const gridLine = (g, sh) => `【布局】一整张图，尺寸正好 ${g.canvas[0]}×${g.canvas[1]} 像素。想象一个看不见的网格：${g.cols} 列 × ${g.rows} 行，每格 ${g.canvas[0] / g.cols}×${g.canvas[1] / g.rows} 像素。按阅读顺序（从左到右，再从上到下）把下面的部件依次放进格子，一格一个，部件之间不要相连；不要画格线、编号或文字。${sh.cells.length < g.cols * g.rows ? `只用前 ${sh.cells.length} 格，其余格子留空。` : ''}
我附上了一张布局参考图（白框 = 要画的格子，数字 = 部件顺序），它只用来确认位置，不要把白框和数字画进图里。`;
const ratio = ([w, h]) => { const gcd = (a, b) => (b ? gcd(b, a % b) : a), k = gcd(w, h); return `${w / k}:${h / k}`; };
const list = sh => sh.cells.map((c, i) => { const r = cellRect(sh.grid, i); return `${i + 1}.（第 ${r.row + 1} 行第 ${r.col + 1} 列）${c.cn} [比例 ${ratio(c.target)}${c.mode === 'tile' ? '，无缝平铺，铺满整格' : ''}] —— ${c.desc}`; }).join('\n');

function promptOf(sh) {
  const g = GRIDS[sh.grid];
  if (sh.key === 'ui_frames') return `为一款原创的 2D 东方修仙像素 RPG（手机竖屏）绘制一整套【界面框体素材】：面板、对话框、按钮、页签、物品格、顶栏、底栏等。

${gridLine(g, sh)}

【画法】
- 每格画一个独立部件，放在格子正中，四周至少留 24 像素空白。
- 九宫格框体（除标注“无缝平铺”或比例不是 1:1 的部件外）：画成正方形，约 192×192 像素，相当于 48×48 像素原图放大 4 倍。四个角可以有装饰；四条边的中段必须是可以拉伸平铺的简单花纹，不要在边的中间画独特图案；中心区域是纯色或极淡的纹理，因为游戏会把它拉伸成各种尺寸。
- 边框粗细统一：外描边加主边框约占原图 6–8 像素（放大后 24–32 像素）。
- 比例不是 1:1 的部件，按括号里的宽高比画（例如 2:1 就是宽是高的两倍）。
- 标注“中心镂空”的部件，中心必须是背景（透明或洋红）。
- 整体是同一套视觉：深靛蓝底色 + 石青线条 + 古金点缀，沉稳精致；中心区域要足够暗、足够平，白色和金色文字放在上面要清晰。
- 同一组按钮（普通 / 按下 / 金 / 翠玉 / 朱红 / 描边）外形完全一致，只换颜色与状态。

${STYLE}

${BG}

【部件清单】
${list(sh)}`;
  if (sh.key === 'ui_icons') return `为一款原创的 2D 东方修仙像素 RPG（手机竖屏）绘制一套【界面图标】：底部导航与常用按钮的图标。

${gridLine(g, sh)}

【画法】
- 每个图标是 48×48 像素原图放大约 4 倍（约 190×190 像素），放在格子正中，四周至少留 24 像素空白。
- 粗轮廓、剪影清晰，缩小到 24 像素仍然一眼能认出；细节少而精。
- 整套风格统一：以古金色为主体色，辅以石青、朱红、翠绿点缀，1 像素深色描边，左上方受光。
- 前 5 个是底部导航图标，造型要彼此协调、大小一致。

${STYLE}

${BG}

【图标清单】
${list(sh)}`;
  if (sh.key === 'grade_frames') return `为一款原创的 2D 东方修仙像素 RPG 绘制 10 个【物品品阶边框】：背包物品格外面的一圈方框，从最低的凡阶到最高的道阶逐级华丽。

${gridLine(g, sh)}

【画法】
- 每个边框是 36×36 像素原图放大 5 倍（180×180 像素）的正方形方框，放在格子正中。
- 中心镂空：方框内部必须是背景（透明或洋红），游戏会把物品图标放在中间。
- 边框宽度约为原图 3–5 像素（放大后 15–25 像素），越高阶越宽、越华丽，但都不能挡住中间。
- 10 个边框是同一套造型语言的递进，颜色严格按描述。

${STYLE}

${BG}

【边框清单】
${list(sh)}`;
  const c = sh.cells[0];
  if (sh.sub === 'map') return `我上传了一张参考图（${sh.file}.png）。请以它为底稿，重新绘制一张【像素风世界地图】，用于一款原创的 2D 东方修仙 RPG。

【必须保持】
- 画布正好 1024×1536 像素。地图占中间 1024×1331 区域，上下各约 102 像素的黑边保持纯黑。
- 海岸线、湖泊、河流、山脉、森林、平原、城镇的位置和形状与参考图一致。游戏会在这些位置上放地点标记，任何偏移都会让地点落到错误的地形上。
- 纯俯视视角，比例和参考图一样。

【可以改进】
- 地形的质感、色彩层次和细节：山体的明暗、树冠、海浪与浅滩、田地、道路、雾气，让它像精致的 16 位主机 RPG 世界地图。

【这一界】${c.cn}：${c.desc}

【不要画】地名、地点图标、边框、罗盘、图例或任何文字。

${STYLE}`;
  return `我上传了一张参考图（${sh.file}.png）。这是人物行走图的一个图层：8 列 × 5 行共 40 帧，每帧原图 32×48 像素，放大 4 倍后是 128×192 像素，排在 1024×1024 画布的中间（上下各留 32 像素灰边）。
请在完全相同的位置、相同的姿势和轮廓内，把每一帧重新精绘，用于一款原创的 2D 东方修仙 RPG。

【必须保持】
- 画布正好 1024×1024 像素。每一帧的位置、大小、姿势和朝向与参考图逐帧一致。游戏会把身体、衣服、头发、武器几个图层叠在一起，任何偏移都会让它们错位。
- 不要超出参考图的轮廓，也不要缩小轮廓；参考图里空白的帧保持空白。
- 标记色：参考图里的品红（皮肤）、黄色（头发）、绿色（衣服主色）、蓝色（衣服副色）区域，继续用同一色相由深到浅的 4 个色阶来画明暗，不要换成真实颜色。游戏运行时会把它们换成玩家选择的肤色、发色和服装颜色。
- 背景保持参考图的纯灰色 #808080，不要透明，不要加阴影或地面。

【可以改进】衣褶、发丝、明暗层次、描边，让人物更精致，像高质量的 16 位主机 RPG 行走图。

【帧说明】第 1 行：向下走 4 帧 + 面朝下站立 2 帧。第 2 行：侧面走 4 帧 + 侧面站立 2 帧。第 3 行：向上走 4 帧 + 背面站立 2 帧。第 4 行：攻击 3 帧、施法 3 帧、受击 1 帧、倒地 1 帧。第 5 行：打坐 2 帧、御剑飞行 2 帧、突破 2 帧，最后 2 格为空。

【本图层】${c.cn}：${c.desc}

${STYLE}`;
}

// ───────── 布局图与参考图 ─────────
fs.mkdirSync(TPL, { recursive: true }); fs.mkdirSync(REF_DIR, { recursive: true });
for (const sh of sheets) {
  const g = GRIDS[sh.grid], [W, H] = g.canvas;
  if (sh.kind !== 'ref') {
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#ff00ff"/>`;
    for (let i = 0; i < g.cols * g.rows; i++) {
      const r = cellRect(sh.grid, i), c = sh.cells[i];
      if (!c) { svg += `<rect x="${r.x + 2}" y="${r.y + 2}" width="${r.w - 4}" height="${r.h - 4}" fill="none" stroke="#555" stroke-width="2" stroke-dasharray="6 6"/>`; continue; }
      const k = Math.min(192 / c.target[0], 192 / c.target[1]), bw = c.target[0] * k, bh = c.target[1] * k;
      svg += `<rect x="${r.x + 2}" y="${r.y + 2}" width="${r.w - 4}" height="${r.h - 4}" fill="none" stroke="#fff" stroke-width="2"/><rect x="${r.x + (r.w - bw) / 2}" y="${r.y + (r.h - bh) / 2}" width="${bw}" height="${bh}" fill="none" stroke="#ffffff88" stroke-width="2" stroke-dasharray="8 6"/><text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 14}" font-family="sans-serif" font-size="40" fill="#fff" text-anchor="middle">${i + 1}</text>`;
    }
    await sharp(Buffer.from(svg + '</svg>')).png({ palette: true, colors: 8 }).toFile(path.join(TPL, `${sh.file}.png`));
    continue;
  }
  const c = sh.cells[0], src = path.join('public/assets', sh.sub === 'map' ? 'maps' : 'characters', c.id + '.png'), a = g.area;
  if (sh.sub === 'map') {
    const up = await sharp(src).resize(a.w, a.h, { kernel: 'nearest', fit: 'fill' }).png().toBuffer();
    await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } }).composite([{ input: up, left: a.x, top: a.y }]).png().toFile(sh.ref);
  } else {
    fs.copyFileSync(src, sh.ref.replace(/\.png$/, '.orig.png'));
    const up = await sharp(src).resize(a.w, a.h, { kernel: 'nearest' }).png().toBuffer();
    let grid = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`;
    for (let x = 1; x < 8; x++) grid += `<rect x="${x * 128 - 1}" y="${a.y}" width="2" height="${a.h}" fill="#767676"/>`;
    for (let y = 1; y < 5; y++) grid += `<rect x="0" y="${a.y + y * 192 - 1}" width="${W}" height="2" fill="#767676"/>`;
    await sharp({ create: { width: W, height: H, channels: 3, background: '#808080' } }).composite([{ input: Buffer.from(grid + '</svg>') }, { input: up, left: a.x, top: a.y }]).png().toFile(sh.ref);
  }
}

// ───────── 文档 ─────────
const B = {
  6: ['批次 6', 'P0', '界面一新：框体、界面图标、品阶边框', '改动最显眼：所有面板、按钮、页签、底栏都会换皮；也是确认整体界面画风的一步'],
  7: ['批次 7', 'P1', '世界地图（参考图重绘）', '世界页的大地图，8 界各一张'],
  8: ['批次 8', 'P2', '人物分层行走图（参考图重绘）', '主角与 NPC 在场景中的小人；张数最多，建议最后做'],
};
const count = k => sheets.filter(s => s.batch === k).length;
let md = `# 万古仙途 · ChatGPT 像素素材提示词（第二期：界面一新、世界地图、人物分层）

> 本文件由 \`node scripts/art-sheets/prompts-ui.mjs\` 生成，图集布局的唯一来源是 \`scripts/art-sheets/layout.mjs\`（第 6–8 批）。
> 第一期（妖兽、头像、场景、特效、图标、插画，S01–S27）已全部导入；见 \`docs/ART_PROMPTS_CHATGPT.md\`。

## 0. 这一期做什么

第一期之后，游戏里还在使用程序生成旧图的部分如下，本期全部换掉：

| 部分 | 旧做法 | 本期做法 | 图集 |
|---|---|---|---|
| 面板、对话框、按钮、页签、物品格、顶栏、底栏、输入框、提示条、进度条 | CSS 画的细线框 | 九宫格像素框体（游戏已改为读取图片皮肤，缺图时自动退回 CSS） | S28 |
| 底部导航、返回、菜单等图标 | 只有文字 | 像素图标 | S29 |
| 物品品阶边框 \`frame_g1..10\` | 程序画的细线框 | 逐级华丽的像素边框 | S30 |
| 世界地图 \`worldmap_0..7\` | 程序生成 | 以旧地图为参考图重绘，地点位置不变 | S31–S38 |
| 人物分层行走图 \`char_*\` | 程序生成 | 以旧图层为参考图逐帧重绘，轮廓与换色标记不变 | S39–S62 |

共 ${sheets.length} 张图。第一期的 PWA 桌面图标会在导入后由 \`npm run art:pwa\` 用新的应用图标重新生成。

## 1. 使用方法

1. 按批次顺序做，每批新开一个 ChatGPT 对话，一次只发一张图的提示词。
2. **S28–S30（界面）**：先上传对应的布局参考图 \`docs/art-prompts/templates/Sxx_*.png\`，再整段复制提示词发送。
3. **S31–S62（地图、人物）**：先上传对应的重绘参考图 \`docs/art-prompts/ref/Sxx_*.png\`，再整段复制提示词发送。这两类必须带参考图，否则位置对不上。
4. 下载生成的图，文件名以编号开头（如 \`S28.png\`、\`S40_body.png\`），全部放进仓库根目录的 \`art-in/\`（不会提交）。
5. 裁切并检查：\`npm run art:slice -- art-in --only S28,S29,S30\`，打开 \`assets-import/_preview/\` 目视检查，命令行里的“需要注意”逐条看。
6. 满意后应用：\`npm run art:apply\`，再 \`npm run art:pwa && npm run assets:validate && npm test\`。

ChatGPT 只能输出三种尺寸：1024×1024、1536×1024、1024×1536。本期每张图的尺寸都已经按此设计。

## 2. 两种新的裁切方式

- **九宫格框体（S28、S30）**：每格取内容的包围盒，拉伸到目标尺寸（如 48×48），再做像素化。游戏用 CSS \`border-image\` 把它切成九块拉伸，所以四条边中段要能平铺。框体按“2 倍像素”使用：48×48 的图在手机上显示为 24×24 CSS 像素，iPhone 上正好一比一，边缘锐利。
- **参考图重绘（S31–S62）**：
  - 地图：截取中间的地图区域缩回 480×624。地点坐标沿用原来的数据，所以要求 ChatGPT 保持海岸线与地形位置。
  - 人物：截取中间区域缩回 256×240，然后**以原图层的轮廓为准**：原图透明的像素一律透明，原图的描边保留；原图是换色标记色的像素，按新图的明暗重新分配到同一组标记色阶；其余像素取新图颜色。这样即使 ChatGPT 画得偏了一两个像素，图层之间也不会错位，换肤色、发色、衣服颜色的功能也照常工作。代价是轮廓不会变，主要提升的是内部的明暗与细节。

## 3. 批次计划与优先级

| 批次 | 优先级 | 内容 | 图数 | 说明 |
|---|---|---|---|---|
${Object.entries(B).map(([k, b]) => `| ${b[0]} | ${b[1]} | ${b[2]} | ${count(+k)}（${sheets.filter(s => s.batch === +k).map(code).join('、')}） | ${b[3]} |`).join('\n')}

建议先只做 S28，导入后在手机上看一眼整体界面，满意再做其余。

## 4. 命名与分类

| 编号 | 文件名建议 | 输出素材 |
|---|---|---|
${sheets.map(sh => `| ${code(sh)} | \`${sh.file}.png\` | ${sh.cells.length > 3 ? `${sh.cells[0].id} … ${sh.cells[sh.cells.length - 1].id}（${sh.cells.length} 个）` : sh.cells.map(c => '`' + c.id + '`').join('、')} |`).join('\n')}

## 5. 提示词
`;
for (const k of [6, 7, 8]) {
  md += `\n### ${B[k][0]}（${B[k][1]}）：${B[k][2]}\n`;
  for (const sh of sheets.filter(s => s.batch === k)) {
    const g = GRIDS[sh.grid], att = sh.kind === 'ref' ? `先上传参考图 \`${sh.ref}\`` : `先上传布局图 \`${TPL}/${sh.file}.png\``;
    md += `\n#### ${code(sh)} ${sh.title}（${g.canvas.join('×')}）\n\n${att}，再发送：\n\n\`\`\`text\n${promptOf(sh)}\n\`\`\`\n`;
  }
}
md += `
## 6. 返工话术（直接复制）

- 尺寸不对：\`图片必须正好是 宽×高 像素，请用同样的内容按这个尺寸重新生成。\`
- 出现文字或编号：\`去掉图中所有文字、数字和标签，其余不变，重新生成。\`
- 九宫格边中间有独特图案：\`每个框体四条边的中段请改成可以重复拉伸的简单花纹，只在四个角保留装饰。\`
- 框体中心太亮、太花：\`框体中心改成平整的深色，方便在上面显示白色文字。\`
- 镂空部件中心被填上了：\`第 N 个部件的中心必须完全镂空（透明或纯洋红），只保留边框。\`
- 地图地形位置变了：\`海岸线和山脉的位置必须和我上传的参考图完全一致，只改画法和质感，请重画。\`
- 人物帧错位或超出轮廓：\`每一帧都必须和参考图在同一位置、同样大小、同样姿势，不要超出参考图的轮廓。\`
- 人物标记色被换成真实颜色：\`品红、黄、绿、蓝这四种标记色必须保留原来的色相（只改深浅），游戏会在运行时替换它们。\`

## 7. 许可

提示词只描述原创设计，不指向任何现有作品。生成的图片按 OpenAI 服务条款归使用者所有。导入时会在 \`assets-import/imported.json\` 记录来源，提交前把它同步到 \`docs/art-import-log.json\`，并更新 \`THIRD_PARTY_ASSETS.md\`。
`;
fs.writeFileSync(DOC, md);
console.log(`写出 ${DOC}（${sheets.length} 张图集）、${TPL}/S28–S30 布局图、${REF_DIR}/ 参考图`);
