// 由注册表与规格生成 public/assets/asset-manifest.json 和 docs/ASSET_SPEC.md。
// 每项字段：ID、中英文名、文件、路径、尺寸、比例、透明、风格、色板、朝向、帧、布局、用途、中英文提示词、状态、优先级。
import fs from 'node:fs';
import { SPECS, STYLE, STYLE_EN, specOf, WISHLIST } from './specs.mjs';
const reg = JSON.parse(fs.readFileSync('src/assets/registry.gen.json', 'utf8'));
const imported = fs.existsSync('assets-import/imported.json') ? JSON.parse(fs.readFileSync('assets-import/imported.json', 'utf8')) : {};
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const items = [];
for (const [id, e] of Object.entries(reg)) {
  const s = specOf(id) ?? {}; const fw = e.frameW ?? s.frame?.[0], fh = e.frameH ?? s.frame?.[1];
  const frames = fw && fh && e.w && e.h ? Math.floor(e.w / fw) * Math.floor(e.h / fh) : 1, k = e.w && e.h ? gcd(e.w, e.h) : 1;
  items.push({ id, nameCn: s.cn ?? id, nameEn: s.en ?? id, file: e.path.split('/').pop(), path: e.path, size: e.w ? [e.w, e.h] : null, ratio: e.w ? `${e.w / k}:${e.h / k}` : null,
    transparent: s.alpha ?? true, style: STYLE, palette: s.palette ?? '程序化色板（scripts/pixel/lib.mjs 的 P/R 色阶）', facing: s.facing ?? '—', frames, frameSize: fw ? [fw, fh] : null, layout: s.layout ?? '单帧', usage: s.usage ?? '',
    promptCn: `${s.prompt ?? ''}，${STYLE}`, promptEn: `${s.promptEn ?? ''}, ${STYLE_EN}`, status: imported[id] ? 'imported' : 'procedural', source: imported[id]?.source ?? 'scripts/generate-assets', priority: 1 });
}
for (const w of WISHLIST) items.push({ id: w.id, nameCn: w.cn, nameEn: w.en, file: null, path: null, size: null, ratio: null, transparent: null, style: STYLE, palette: null, facing: null, frames: null, frameSize: null, layout: null, usage: w.usage, promptCn: w.prompt, promptEn: w.promptEn, status: 'wanted', source: null, priority: w.priority });
fs.writeFileSync('public/assets/asset-manifest.json', JSON.stringify({ generated: 'scripts/generate-assets/manifest.mjs', count: items.length, items }, null, 1));
// 文档
const byCat = {}; for (const it of items) (byCat[it.path?.split('/')[1] ?? 'wanted'] ||= []).push(it);
let md = `# 素材规格（ASSET_SPEC）\n\n> 本文件由 \`node scripts/generate-assets/manifest.mjs\` 自动生成，请勿手改。完整逐项数据见 \`public/assets/asset-manifest.json\`。\n\n`;
md += `## 通用规则\n\n- 风格：${STYLE}。\n- 素材 ID = 文件名（不含扩展名），全项目唯一；代码只按 ID 取图（\`Assets.get(id)\`）。\n- 只用 PNG；需要透明的必须带 alpha；显示时整数倍放大、最近邻采样。\n- 尺寸：图块 32×32、角色帧 32×48、精英 48×64、普通妖兽 32/64（现有 96）、首领 128+（现有 96）、头像 96×96（现有 80×96）、图标 32×32、特效帧 64×64。\n- 帧图：横排或网格，帧尺寸写在同名 .json 的 \`frameW/frameH\`，动画写在 \`anims\`。\n\n`;
md += `## 替换流程\n\n1. 按下表 ID 准备同尺寸 PNG（可为整数倍尺寸，导入时会按最近邻缩回原尺寸）。\n2. 放进任意文件夹，运行 \`node scripts/generate-assets/import.mjs <文件夹> --source "作者/网址" --license "CC0"\`。\n3. 文件被复制进 \`assets-import/\`（会提交到仓库，重新生成素材时自动覆盖程序化版本），并在 THIRD_PARTY_ASSETS.md 中补登许可信息。\n4. 运行 \`npm run assets:validate\` 验收。\n\n`;
md += `## 规格总览\n\n| 前缀 | 类别 | 中文 | 尺寸/帧 | 透明 | 朝向 | 布局 | 用途 |\n|---|---|---|---|---|---|---|---|\n`;
for (const s of SPECS) md += `| \`${s.re.source.replace(/[\\^()]/g, '')}\` | ${s.cat} | ${s.cn} | ${s.size ? s.size.join('×') : ''}${s.frame ? ` 帧 ${s.frame.join('×')}` : ''} | ${s.alpha ? '是' : '否'} | ${s.facing} | ${s.layout} | ${s.usage} |\n`;
md += `\n## 现有素材（${items.filter(i => i.status !== 'wanted').length} 项）\n\n`;
for (const [cat, list] of Object.entries(byCat)) { if (cat === 'wanted') continue; md += `### ${cat}（${list.length}）\n\n| ID | 尺寸 | 帧 | 状态 |\n|---|---|---|---|\n`; for (const it of list) md += `| \`${it.id}\` | ${it.size ? it.size.join('×') : ''} | ${it.frames} | ${it.status === 'imported' ? '已导入' : '程序生成'} |\n`; md += '\n'; }
md += `## 待补充素材（愿望单）\n\n| ID | 中文 | 用途 | 提示词 | 优先级 |\n|---|---|---|---|---|\n`;
for (const it of byCat.wanted ?? []) md += `| \`${it.id}\` | ${it.nameCn} | ${it.usage} | ${it.promptCn} / ${it.promptEn} | ${it.priority} |\n`;
fs.mkdirSync('docs', { recursive: true }); fs.writeFileSync('docs/ASSET_SPEC.md', md);
console.log(`素材清单：${items.length} 项（含待补充 ${WISHLIST.length}）`);
