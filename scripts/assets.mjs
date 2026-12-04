// 素材导入：assets-src/ 下的原图 → 按规格裁切缩放 → public/assets/*.webp，并生成 src/assets.gen.json 清单
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
const SRC = 'assets-src', OUT = 'public/assets';
// [文件名正则, 宽, 高, 质量]
// [文件名正则, 原生宽, 原生高, 调色板颜色数]。AI 生成的“像素画”是 1024 级大图，像素格并不严格对齐：
// 先按面积平均缩到原生分辨率，再量化调色板、二值化透明度，得到干净的真像素图；游戏内用 image-rendering: pixelated 整数放大显示。
export const RULES = [
  [/^cover$/, 240, 360, 64], [/^bg_(break|death)$/, 240, 360, 48], [/^trib_[a-z]+$/, 240, 360, 48],
  [/^map_[0-3]$/, 200, 260, 48], [/^scene_[a-z0-9_]+$/, 300, 200, 64],
  [/^portrait_[mf]_\d{2}$/, 80, 96, 40], [/^(beast|boss)_[a-z]+$/, 96, 96, 40],
  [/^item_[a-z0-9_]+$/, 32, 32, 24], [/^icon_[a-z]+$/, 32, 32, 24], [/^sect_\d+$/, 32, 32, 24], [/^stone_[0-3]$/, 48, 48, 24],
];
async function pixelate(file, w, h, colors) {
  const { data, info } = await sharp(file).ensureAlpha().resize(w, h, { fit: 'cover', position: 'centre', kernel: 'mitchell' }).raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] >= 128 ? 255 : 0; // 硬边透明
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png({ palette: true, colors, dither: 0 }).toBuffer();
  return sharp(png);
}
fs.mkdirSync(OUT, { recursive: true });
const keys = [], bad = [];
for (const f of fs.existsSync(SRC) ? fs.readdirSync(SRC) : []) {
  const ext = path.extname(f).toLowerCase(); if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) continue;
  const key = path.basename(f, path.extname(f)).toLowerCase();
  if (key === 'app_icon') { const am = await sharp(path.join(SRC, f)).metadata(); const px = await (am.width === 64 && am.height === 64 ? sharp(path.join(SRC, f)) : await pixelate(path.join(SRC, f), 64, 64, 32)).flatten({ background: '#0b1114' }).png().toBuffer(); for (const [n, s] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) await sharp(px).resize(s, s, { kernel: 'nearest' }).png().toFile('public/' + n); continue; }
  const r = RULES.find(r => r[0].test(key)); if (!r) { bad.push(f); continue; }
  const meta = await sharp(path.join(SRC, f)).metadata();
  const img = meta.width === r[1] && meta.height === r[2] ? sharp(path.join(SRC, f)) : await pixelate(path.join(SRC, f), r[1], r[2], r[3]); // 原生尺寸的像素图原样保留
  await img.webp({ lossless: true }).toFile(path.join(OUT, key + '.webp'));
  keys.push(key);
}
for (const f of fs.readdirSync(OUT)) if (!keys.includes(path.basename(f, '.webp'))) fs.rmSync(path.join(OUT, f));
fs.writeFileSync('src/assets.gen.json', JSON.stringify({ keys: keys.sort() }));
console.log(`素材导入 ${keys.length} 项` + (bad.length ? `；文件名不符合规范，已忽略：${bad.join(', ')}` : ''));
