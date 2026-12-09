// 素材验收：文件存在、ID 唯一、尺寸符合规格、帧尺寸整除、需要透明的带 alpha、整张不全透明。
// 用法：node scripts/generate-assets/validate.mjs（数据引用的素材 ID 是否存在由 tests/assets.test.ts 检查）
import fs from 'node:fs';
import sharp from 'sharp';
import { specOf } from './specs.mjs';
const reg = JSON.parse(fs.readFileSync('src/assets/registry.gen.json', 'utf8'));
const errs = [], warns = [];
for (const [id, e] of Object.entries(reg)) {
  const file = 'public/' + e.path; if (!fs.existsSync(file)) { errs.push(`${id}: 文件不存在 ${file}`); continue; }
  if (!/\.(png|webp)$/.test(file)) continue;
  const s = specOf(id); if (!s) warns.push(`${id}: 没有对应规格（specs.mjs）`);
  if (s?.size && (e.w !== s.size[0] || e.h !== s.size[1])) errs.push(`${id}: 尺寸 ${e.w}×${e.h}，规格为 ${s.size.join('×')}`);
  const fw = e.frameW ?? s?.frame?.[0], fh = e.frameH ?? s?.frame?.[1];
  if (fw && (e.w % fw || e.h % fh)) errs.push(`${id}: ${e.w}×${e.h} 不能被帧尺寸 ${fw}×${fh} 整除`);
  const m = await sharp(file).metadata();
  if (s?.alpha && !m.hasAlpha) errs.push(`${id}: 需要透明通道`);
  if (m.hasAlpha && id !== 'char_hair_5' /* 光头：故意为空 */) { const st = await sharp(file).stats(); if (st.channels[3] && st.channels[3].max === 0) errs.push(`${id}: 整张透明（空图）`); }
}
for (const w of warns) console.warn('⚠ ' + w);
for (const x of errs) console.error('✗ ' + x);
console.log(`验收 ${Object.keys(reg).length} 项：错误 ${errs.length}，提醒 ${warns.length}`);
process.exit(errs.length ? 1 : 0);
