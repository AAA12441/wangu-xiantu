// 自检：用现有素材伪造"ChatGPT 生成的图集"（随机错位、洋红底/透明底/棋盘格假透明），
// 再用 slice.mjs 裁回来，与原图比较。证明裁切流程在格子不完全对齐时也可靠。
//   node scripts/art-sheets/selftest.mjs [输出目录]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { buildLayout, GRIDS, cellRect, REG, GROUND, DECOR, PROPS } from './layout.mjs';
import { sliceSheets } from './slice.mjs';

const OUT = process.argv[2] ?? '/tmp/art-selftest', IN = path.join(OUT, 'in'), RES = path.join(OUT, 'out');
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(IN, { recursive: true });
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const raw = async (file, rect) => { let s = sharp(file); if (rect) s = s.extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h }); const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { w: info.width, h: info.height, d: data }; };
const scaled = async (im, w, h, kernel = 'nearest') => (await sharp(im.d, { raw: { width: im.w, height: im.h, channels: 4 } }).resize(w, h, { fit: 'fill', kernel }).png().toBuffer());
const srcOf = async id => {
  if (id.startsWith('tile:')) { const i = GROUND.tiles[id.slice(5)]; return raw('public/assets/tilesets/tiles_ground.png', { x: (i % GROUND.cols) * 32, y: Math.floor(i / GROUND.cols) * 32, w: 32, h: 32 }); }
  if (id.startsWith('decor:')) { const i = DECOR.tiles[id.slice(6)], c = DECOR.cols ?? 8; return raw('public/assets/tilesets/tiles_decor.png', { x: (i % c) * 32, y: Math.floor(i / c) * 32, w: 32, h: 32 }); }
  if (id.startsWith('prop:')) { const s = PROPS.sprites[id.slice(5)]; return raw('public/assets/tilesets/tiles_props.png', s); }
  const m = id.match(/^(.+)#(\d+)$/); if (m) { const meta = JSON.parse(fs.readFileSync(`public/assets/buildings/${m[1]}.json`, 'utf8')); return raw(`public/assets/buildings/${m[1]}.png`, { x: +m[2] * meta.frameW, y: 0, w: meta.frameW, h: meta.frameH }); }
  return raw(path.join('public', REG[id].path));
};
const BG = ['magenta', 'transparent', 'checker'];
const sheets = await buildLayout(), originals = {};
for (const sh of sheets) {
  const g = GRIDS[sh.grid], [W, H] = g.canvas, comp = [], bgKind = sh.kind === 'fx' ? 'black' : sh.kind === 'sprite' || sh.kind === 'decor' || sh.kind === 'ui' ? BG[sh.no % 3] : 'none';
  // 参考图重绘：直接把参考图当作"ChatGPT 的输出"，应能还原参考图所用的旧素材
  if (sh.kind === 'ref') { const c = sh.cells[0]; const a = GRIDS[sh.grid].area; originals[c.id] = sh.sub === 'map' ? await raw(await sharp(sh.ref).extract({ left: a.x, top: a.y, width: a.w, height: a.h }).resize(480, 624, { kernel: 'nearest' }).png().toBuffer()) : await raw(sh.ref.replace(/\.png$/, '.orig.png')); fs.copyFileSync(sh.ref, path.join(IN, `${sh.file}.png`)); continue; }
  if (sh.kind === 'fx') {
    for (let r = 0; r < sh.cells.length; r++) { const c = sh.cells[r], strip = await raw(`public/assets/effects/${c.id}.png`); originals[c.id] = strip;
      for (let k = 0; k < c.frames; k++) { const rc = cellRect(sh.grid, r * 8 + k), fr = await raw(`public/assets/effects/${c.id}.png`, { x: k * 64, y: 0, w: 64, h: 64 }); comp.push({ input: await scaled(fr, 120, 120), left: Math.round(rc.x + 4), top: Math.round(rc.y + 4) }); } }
  } else for (let i = 0; i < sh.cells.length; i++) {
    const c = sh.cells[i], rc = cellRect(sh.grid, i), src = await srcOf(c.id); originals[c.id] = src;
    if (sh.kind === 'tile') { const t = await scaled(src, 128, 128); for (const [dx, dy] of [[0, 0], [128, 0], [0, 128], [128, 128]]) comp.push({ input: t, left: rc.x + dx, top: rc.y + dy }); continue; }
    if (c.mode === 'tile') { const q = Math.round(rc.w * 0.4), m = Math.round((rc.w - 2 * q) / 2); const t = await scaled(src, q, q); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) comp.push({ input: t, left: Math.round(rc.x + m + dx * q), top: Math.round(rc.y + m + dy * q) }); continue; } // 留出边距，不贴画布边缘
    if (sh.kind === 'panel') { comp.push({ input: await scaled(src, Math.round(rc.w - 10), Math.round(rc.h - 10), 'nearest'), left: Math.round(rc.x + 5), top: Math.round(rc.y + 5) }); continue; }
    const k = sh.kind === 'decor' ? 6 : Math.max(1, Math.floor(Math.min((rc.w * 0.78) / src.w, (rc.h * 0.78) / src.h))), w = src.w * k, h = src.h * k;
    const jx = Math.round((rnd() - 0.5) * rc.w * 0.14), jy = Math.round((rnd() - 0.5) * rc.h * 0.14);
    comp.push({ input: await scaled(src, w, h), left: Math.round(rc.x + (rc.w - w) / 2 + jx), top: Math.round(rc.y + (rc.h - h) / 2 + jy) });
  }
  const bg = bgKind === 'magenta' ? (sh.chroma === 'green' ? { r: 0, g: 255, b: 0, alpha: 1 } : { r: 255, g: 0, b: 255, alpha: 1 }) : bgKind === 'black' || bgKind === 'none' ? { r: 0, g: 0, b: 0, alpha: 1 } : { r: 0, g: 0, b: 0, alpha: 0 };
  let base = sharp({ create: { width: W, height: H, channels: 4, background: bg } });
  if (bgKind === 'checker') { const t = Buffer.alloc(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = ((x >> 4) + (y >> 4)) & 1 ? 204 : 255, p = (y * W + x) * 4; t[p] = t[p + 1] = t[p + 2] = v; t[p + 3] = 255; } base = sharp(t, { raw: { width: W, height: H, channels: 4 } }); }
  await base.composite(comp).png().toFile(path.join(IN, `${sh.file}.png`));
}
const { outputs, report } = await sliceSheets({ dir: IN, out: RES, quiet: true, log: false });
// 比较：两边都裁掉透明边、缩到同一尺寸后，比透明掩码交并比 + 不透明像素平均色差
const norm = im => { let x0 = im.w, y0 = im.h, x1 = -1, y1 = -1; for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.d[(y * im.w + x) * 4 + 3] >= 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } if (x1 < 0) return im; const w = x1 - x0 + 1, h = y1 - y0 + 1, S = 32, o = { w: S, h: S, d: new Uint8ClampedArray(S * S * 4) }; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const sx = x0 + Math.floor(x * w / S), sy = y0 + Math.floor(y * h / S), a = (sy * im.w + sx) * 4, b = (y * S + x) * 4; for (let k = 0; k < 4; k++) o.d[b + k] = im.d[a + k]; } return o; };
const cmp = (a0, b0) => { const fx = a0.w > 64 && a0.h === 64; const a = fx ? a0 : norm(a0), b = fx ? b0 : norm(b0); if (a.w !== b.w || a.h !== b.h) return { iou: 0, diff: 999 }; let i = 0, u = 0, d = 0, n = 0; for (let p = 0; p < a.d.length; p += 4) { const A = a.d[p + 3] >= 128, B = b.d[p + 3] >= 128; if (A && B) { i++; d += Math.abs(a.d[p] - b.d[p]) + Math.abs(a.d[p + 1] - b.d[p + 1]) + Math.abs(a.d[p + 2] - b.d[p + 2]); n++; } if (A || B) u++; } return { iou: u ? i / u : 1, diff: n ? d / n / 3 : 0 }; };
const rows = []; let bad = 0;
for (const sh of sheets) {
  const r = sh.cells.map(c => { const o = outputs[c.id]; return o ? cmp(originals[c.id], o) : { iou: 0, diff: 999, missing: true }; });
  const iou = r.reduce((a, b) => a + b.iou, 0) / r.length, diff = r.reduce((a, b) => a + Math.min(b.diff, 255), 0) / r.length, worst = Math.min(...r.map(x => x.iou)), miss = r.filter(x => x.missing).length;
  // 地面装饰多为零散的单像素点，缩放后位置会有一两像素偏差，只要求不缺失且平均交并比过半
  const ok = sh.kind === 'fx' || sh.kind === 'panel' ? miss === 0 : sh.kind === 'ref' ? miss === 0 && worst > 0.95 && diff < 12 : sh.kind === 'decor' ? miss === 0 && iou > 0.5 : miss === 0 && worst > 0.4 && iou > 0.85;
  if (!ok) bad++; const low = sh.cells.map((c, i) => [c.id, r[i].iou]).filter(x => x[1] < 0.7).map(x => `${x[0]}=${x[1].toFixed(2)}`); rows.push(`${ok ? '✓' : '✗'} ${sh.file.padEnd(18)} ${sh.kind.padEnd(6)} 平均IoU ${iou.toFixed(3)} 最差 ${worst.toFixed(3)} 色差 ${diff.toFixed(1)} 缺失 ${miss}${low.length && sh.kind !== 'fx' ? '  偏低：' + low.join(' ') : ''}`);
}
console.log(rows.join('\n'));
if (report.length) console.log('\n裁切报告：\n- ' + report.slice(0, 30).join('\n- '));
console.log(`\n${bad ? `✗ ${bad} 张图集未通过` : '✓ 全部图集通过'}；伪造输入在 ${IN}，裁切结果在 ${RES}`);
process.exit(bad ? 1 : 0);
