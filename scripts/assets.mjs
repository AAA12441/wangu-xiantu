// 素材导入：assets-src/ 下的原图 → 按规格裁切缩放 → public/assets/*.webp，并生成 src/assets.gen.json 清单
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
const SRC = 'assets-src', OUT = 'public/assets';
// [文件名正则, 宽, 高, 质量]
export const RULES = [
  [/^cover$/, 900, 1350, 82], [/^bg_(break|death)$/, 900, 1350, 80], [/^trib_[a-z]+$/, 900, 1350, 80],
  [/^map_[0-3]$/, 1000, 1300, 82], [/^scene_[a-z0-9_]+$/, 1280, 853, 80],
  [/^portrait_[mf]_\d{2}$/, 400, 480, 84], [/^(beast|boss)_[a-z]+$/, 384, 384, 84],
  [/^item_[a-z0-9_]+$/, 128, 128, 86], [/^icon_[a-z]+$/, 128, 128, 86], [/^sect_\d+$/, 128, 128, 86], [/^stone_[0-3]$/, 256, 256, 84],
];
fs.mkdirSync(OUT, { recursive: true });
const keys = [], bad = [];
for (const f of fs.existsSync(SRC) ? fs.readdirSync(SRC) : []) {
  const ext = path.extname(f).toLowerCase(); if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) continue;
  const key = path.basename(f, path.extname(f)).toLowerCase();
  if (key === 'app_icon') { for (const [n, s] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) await sharp(path.join(SRC, f)).resize(s, s, { fit: 'cover' }).flatten({ background: '#0b1114' }).png().toFile('public/' + n); continue; }
  const r = RULES.find(r => r[0].test(key)); if (!r) { bad.push(f); continue; }
  await sharp(path.join(SRC, f)).resize(r[1], r[2], { fit: 'cover', position: 'centre' }).webp({ quality: r[3] }).toFile(path.join(OUT, key + '.webp'));
  keys.push(key);
}
for (const f of fs.readdirSync(OUT)) if (!keys.includes(path.basename(f, '.webp'))) fs.rmSync(path.join(OUT, f));
fs.writeFileSync('src/assets.gen.json', JSON.stringify({ keys: keys.sort() }));
console.log(`素材导入 ${keys.length} 项` + (bad.length ? `；文件名不符合规范，已忽略：${bad.join(', ')}` : ''));
