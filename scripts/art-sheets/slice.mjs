// 把 ChatGPT 生成的精灵图集裁切成游戏素材，并（可选）写入 public/assets。
//
//   node scripts/art-sheets/slice.mjs <图集文件夹> [--only S01,S15] [--flip S01] [--out assets-import] [--source 来源] [--license 许可]
//   node scripts/art-sheets/slice.mjs --apply            # 把 assets-import 中的结果覆盖到 public/assets（同 assets:import --apply）
//
// 图集文件名以编号开头即可识别：S01.png、S01_beasts.png、S01-v2.png 都对应第 1 张。
// 每张图集会在 <out>/_preview/ 生成一张检查图（放大 3 倍、棋盘格底），务必目视检查后再 --apply。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { buildLayout, GRIDS, cellRect, GROUND, DECOR, PROPS } from './layout.mjs';

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
if (args[0] === '--apply') { await import('../generate-assets/import.mjs'); process.exit(0); }

// ───────── 图像小工具（RGBA Uint8 缓冲） ─────────
const img = (w, h) => ({ w, h, d: new Uint8ClampedArray(w * h * 4) });
async function load(file) { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { w: info.width, h: info.height, d: new Uint8ClampedArray(data) }; }
const toSharp = im => sharp(Buffer.from(im.d.buffer, im.d.byteOffset, im.d.length), { raw: { width: im.w, height: im.h, channels: 4 } });
async function resize(im, w, h, kernel = 'mitchell') { const { data } = await toSharp(im).resize(w, h, { fit: 'fill', kernel }).raw().toBuffer({ resolveWithObject: true }); return { w, h, d: new Uint8ClampedArray(data) }; }
function crop(im, x, y, w, h) { x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); const o = img(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const sx = x + i, sy = y + j; if (sx < 0 || sy < 0 || sx >= im.w || sy >= im.h) continue; const a = (sy * im.w + sx) * 4, b = (j * w + i) * 4; for (let k = 0; k < 4; k++) o.d[b + k] = im.d[a + k]; } return o; }
function blit(dst, src, x, y) { for (let j = 0; j < src.h; j++) for (let i = 0; i < src.w; i++) { const dx = x + i, dy = y + j; if (dx < 0 || dy < 0 || dx >= dst.w || dy >= dst.h) continue; const a = (j * src.w + i) * 4, b = (dy * dst.w + dx) * 4; if (src.d[a + 3] === 0) continue; for (let k = 0; k < 4; k++) dst.d[b + k] = src.d[a + k]; } }
function clearRect(dst, x, y, w, h) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) dst.d.fill(0, (j * dst.w + i) * 4, (j * dst.w + i) * 4 + 4); }
const roll = (im, dx, dy) => { const o = img(im.w, im.h); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const a = (y * im.w + x) * 4, b = (((y + dy) % im.h + im.h) % im.h * im.w + ((x + dx) % im.w + im.w) % im.w) * 4; for (let k = 0; k < 4; k++) o.d[b + k] = im.d[a + k]; } return o; };
const flipX = im => { const o = img(im.w, im.h); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const a = (y * im.w + x) * 4, b = (y * im.w + im.w - 1 - x) * 4; for (let k = 0; k < 4; k++) o.d[b + k] = im.d[a + k]; } return o; };
/** 调色板量化（无抖动）+ 透明度二值化，得到干净的像素画 */
async function pixelize(im, colors = 32, hardAlpha = true, thr = 128) {
  if (hardAlpha) for (let i = 3; i < im.d.length; i += 4) im.d[i] = im.d[i] >= thr ? 255 : 0;
  const buf = await toSharp(im).png({ palette: true, colors, dither: 0 }).toBuffer();
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, d: new Uint8ClampedArray(data) };
}
/** 宗门配色标记：洋红色相 → 主色标记色阶，青色色相 → 辅色标记色阶（与 LocalSceneView 的 M1/M2 一致） */
const M1 = [0x3a003a, 0x6a006a, 0xa000a0, 0xd800d8, 0xff5cff], M2 = [0x003a3a, 0x006a6a, 0x00a0a0, 0x00d8d8, 0x5cffff];
function markers(im) {
  let n = 0;
  for (let i = 0; i < im.d.length; i += 4) {
    if (im.d[i + 3] !== 255) continue; const r = im.d[i] / 255, g = im.d[i + 1] / 255, b = im.d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
    if (c < 0.25 || mx < 0.12) continue; let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; h = (h * 60 + 360) % 360;
    const ramp = h > 280 && h < 330 ? M1 : h > 165 && h < 200 && c > 0.4 ? M2 : null; if (!ramp) continue;
    const lv = Math.max(0, Math.min(4, Math.floor((mx + mn) / 2 * 5.5))), v = ramp[lv]; im.d[i] = v >> 16; im.d[i + 1] = (v >> 8) & 255; im.d[i + 2] = v & 255; n++;
  }
  return n;
}
const save = (im, file) => toSharp(im).png({ compressionLevel: 9 }).toFile(file);

// ───────── 背景识别 ─────────
/** 统计画布边缘的主色：纯色底、洋红底、假透明棋盘格都能识别 */
function borderColors(im) {
  const hist = new Map(), q = (r, g, b) => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
  const push = (x, y) => { const i = (y * im.w + x) * 4; if (im.d[i + 3] < 128) return; const k = q(im.d[i], im.d[i + 1], im.d[i + 2]); hist.set(k, (hist.get(k) ?? 0) + 1); };
  for (let x = 0; x < im.w; x += 2) { push(x, 0); push(x, im.h - 1); } for (let y = 0; y < im.h; y += 2) { push(0, y); push(im.w - 1, y); }
  const total = [...hist.values()].reduce((a, b) => a + b, 0); if (!total) return [];
  const top = [...hist.entries()].sort((a, b) => b[1] - a[1]); const out = []; let acc = 0;
  for (const [k, n] of top) { if (out.length >= 3 || acc / total > 0.9) break; out.push([((k >> 8) & 15) * 16 + 8, ((k >> 4) & 15) * 16 + 8, (k & 15) * 16 + 8]); acc += n; }
  return acc / total > 0.6 ? out : [];
}
/** 前景掩码：从画布边缘泛洪所有"像背景"的像素（透明、边缘主色、洋红），被包围的同色像素保留为前景 */
const KEYS = { magenta: (r, g, b) => r > 190 && b > 190 && g < 90, green: (r, g, b) => g > 200 && r < 90 && b < 90 };
function foreground(im, key = 'magenta') {
  const isKey = KEYS[key], extraBg = [];
  const bgs = [...borderColors(im), ...extraBg], n = im.w * im.h, cand = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const i = p * 4, r = im.d[i], g = im.d[i + 1], b = im.d[i + 2];
    if (im.d[i + 3] < 128) { cand[p] = 1; continue; }
    if (isKey(r, g, b)) { cand[p] = 1; continue; } // 色键（洋红或纯绿）
    for (const c of bgs) if (Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) < 54) { cand[p] = 1; break; }
  }
  const bg = new Uint8Array(n), st = [];
  const seed = p => { if (cand[p] && !bg[p]) { bg[p] = 1; st.push(p); } };
  for (let x = 0; x < im.w; x++) { seed(x); seed((im.h - 1) * im.w + x); } for (let y = 0; y < im.h; y++) { seed(y * im.w); seed(y * im.w + im.w - 1); }
  while (st.length) { const p = st.pop(), x = p % im.w, y = (p / im.w) | 0; if (x > 0) seed(p - 1); if (x < im.w - 1) seed(p + 1); if (y > 0) seed(p - im.w); if (y < im.h - 1) seed(p + im.w); }
  // 透明/洋红像素即使被包围也视为背景（镂空部分）
  for (let p = 0; p < n; p++) { const i = p * 4; if (im.d[i + 3] < 128 || isKey(im.d[i], im.d[i + 1], im.d[i + 2])) bg[p] = 1; }
  const fg = new Uint8Array(n); for (let p = 0; p < n; p++) fg[p] = bg[p] ? 0 : 1; return fg;
}
/** 连通域（半分辨率、8 邻接），返回每块的包围盒、像素数、重心 */
function components(fg, w, h) {
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2), m = new Uint8Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fg[y * w + x]) m[(y >> 1) * W + (x >> 1)] = 1;
  const lab = new Int32Array(W * H), comps = []; let id = 0;
  for (let p = 0; p < W * H; p++) {
    if (!m[p] || lab[p]) continue; id++; const st = [p]; lab[p] = id; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0, sx = 0, sy = 0;
    while (st.length) { const q = st.pop(), x = q % W, y = (q / W) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const r = ny * W + nx; if (m[r] && !lab[r]) { lab[r] = id; st.push(r); } } }
    comps.push({ x0: x0 * 2, y0: y0 * 2, x1: x1 * 2 + 1, y1: y1 * 2 + 1, n: n * 4, cx: sx / n * 2 + 1, cy: sy / n * 2 + 1 });
  }
  return comps;
}

// ───────── 各类格子的处理 ─────────
const PAD = { icon: 1, portrait: 0, large: 2, prop: 0 };
/** 精灵：按重心把连通域分配到格子，取并集包围盒，等比缩放进目标尺寸 */
const bboxOf = box => { let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; for (const c of box.comps) { x0 = Math.min(x0, c.x0); y0 = Math.min(y0, c.y0); x1 = Math.max(x1, c.x1); y1 = Math.max(y1, c.y1); } return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 }; };
/** scaleBox：同一动画的多帧共用一个缩放比例（取各帧包围盒的最大宽高），避免帧间忽大忽小 */
async function sprite(im, fg, box, target, align, art, warn, scaleBox) {
  const [tw, th] = target, pad = PAD[art] ?? 0, bb = bboxOf(box);
  if (!bb) { warn('格子是空的'); return null; }
  const { x0, y0, w: bw, h: bh } = bb, cut = crop(im, x0, y0, bw, bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (!fg[(y0 + y) * im.w + x0 + x]) cut.d[(y * bw + x) * 4 + 3] = 0;
  if (bw > box.w * 1.15 || bh > box.h * 1.15) warn(`内容 ${bw}×${bh} 超出格子，可能与相邻素材粘连`);
  const sw = scaleBox?.w ?? bw, shh = scaleBox?.h ?? bh, k = Math.min((tw - pad * 2) / sw, (th - pad * 2) / shh), nw = Math.max(1, Math.round(bw * k)), nh = Math.max(1, Math.round(bh * k));
  const small = await pixelize(await resize(cut, nw, nh), 32), out = img(tw, th);
  const ox = Math.round((tw - nw) / 2), oy = align === 'bottom' ? th - nh - pad : Math.round((th - nh) / 2);
  blit(out, small, ox, oy); return out;
}
/** 地面装饰：保持比例，以内容中心取 3/4 格宽的方窗（代表一整块 32×32 地面） */
async function decor(im, fg, box, warn) {
  if (!box.comps.length) { warn('格子是空的'); return null; }
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; for (const c of box.comps) { x0 = Math.min(x0, c.x0); y0 = Math.min(y0, c.y0); x1 = Math.max(x1, c.x1); y1 = Math.max(y1, c.y1); }
  const s = Math.round(box.w * 0.75), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cut = crop(im, cx - s / 2, cy - s / 2, s, s);
  const fx = Math.round(cx - s / 2), fy = Math.round(cy - s / 2);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const X = fx + x, Y = fy + y; if (X < 0 || Y < 0 || X >= im.w || Y >= im.h || !fg[Y * im.w + X]) cut.d[(y * s + x) * 4 + 3] = 0; }
  return pixelize(await resize(cut, 32, 32, 'cubic'), 24, true, 72);
}
/** 地表图块：取格子中心一个平铺周期（格宽的一半），缩到 32×32 */
async function tile(im, r) { const s = Math.min(r.w, r.h) / 2, cut = crop(im, r.x + r.w / 2 - s / 2, r.y + r.h / 2 - s / 2, s, s); for (let i = 3; i < cut.d.length; i += 4) cut.d[i] = 255; return pixelize(await resize(cut, 32, 32, 'cubic'), 24, false); }
/** 插画：去掉格间分隔线，铺满目标尺寸 */
async function panel(im, r, target) { const ix = r.w * 0.035, iy = r.h * 0.035, cut = crop(im, r.x + ix, r.y + iy, r.w - ix * 2, r.h - iy * 2); for (let i = 3; i < cut.d.length; i += 4) cut.d[i] = 255; const { data } = await toSharp(cut).resize(target[0], target[1], { fit: 'cover', kernel: 'mitchell' }).raw().toBuffer({ resolveWithObject: true }); return pixelize({ w: target[0], h: target[1], d: new Uint8ClampedArray(data) }, 64, false); }
/** 特效帧：黑底 → 亮度即透明度（发光类特效允许半透明） */
async function fxFrame(im, r) {
  const cut = crop(im, r.x + 3, r.y + 3, r.w - 6, r.h - 6);
  for (let i = 0; i < cut.d.length; i += 4) { const m = Math.max(cut.d[i], cut.d[i + 1], cut.d[i + 2]); const a = Math.max(0, Math.min(1, (m - 18) / 200)); if (cut.d[i + 3] < 128) { cut.d[i + 3] = 0; continue; } cut.d[i + 3] = Math.round(a * 255); if (a > 0) for (let k = 0; k < 3; k++) cut.d[i + k] = Math.min(255, Math.round(cut.d[i + k] / Math.max(a, 0.35))); }
  const out = await resize(cut, 64, 64); for (let i = 3; i < out.d.length; i += 4) if (out.d[i] < 24) out.d[i] = 0; return out;
}


/** 界面框体：九宫格 = 内容包围盒拉伸填满目标尺寸；tile = 取中心一个平铺周期；sprite = 保持比例居中 */
async function uiCell(im, fg, box, c, warn) {
  if (c.mode === 'tile') { const r = box, s = Math.min(r.w, r.h) / 2, cut = crop(im, r.x + r.w / 2 - s / 2, r.y + r.h / 2 - s / 2, s, s); for (let i = 3; i < cut.d.length; i += 4) cut.d[i] = 255; return pixelize(await resize(cut, c.target[0], c.target[1], 'cubic'), 24, false); }
  if (c.mode === 'sprite') return sprite(im, fg, box, c.target, 'center', 'icon', warn);
  const bb = bboxOf(box); if (!bb) { warn('格子是空的'); return null; }
  const cut = crop(im, bb.x0, bb.y0, bb.w, bb.h);
  for (let y = 0; y < bb.h; y++) for (let x = 0; x < bb.w; x++) if (!fg[(bb.y0 + y) * im.w + bb.x0 + x]) cut.d[(y * bb.w + x) * 4 + 3] = 0;
  const [tw, th] = c.target, r = Math.log((bb.w / bb.h) / (tw / th));
  let out;
  if (Math.abs(r) > 0.15) {
    // 宽高比不符：按较短边等比缩放，再取两端各一半拼接（九宫格的边中段可平铺，拼接不会变形）
    const wide = r > 0, k = wide ? th / bb.h : tw / bb.w, sw = Math.max(tw, Math.round(bb.w * k)), sh = Math.max(th, Math.round(bb.h * k));
    const big = await resize(cut, sw, sh, 'cubic'), o = img(tw, th);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const sx = wide ? (x < tw / 2 ? x : sw - tw + x) : x, sy = wide ? y : (y < th / 2 ? y : sh - th + y), a = (sy * sw + sx) * 4, b = (y * tw + x) * 4;
      for (let q = 0; q < 4; q++) o.d[b + q] = big.d[a + q];
    }
    out = await pixelize(o, 32);
    if (Math.abs(r) > 1.5) warn(`宽高比 ${(bb.w / bb.h).toFixed(2)} 与要求的 ${(tw / th).toFixed(2)} 相差很大，已按九宫格拼接，请目视检查`);
  } else out = await pixelize(await resize(cut, tw, th, 'cubic'), 32);
  if (c.hollow) { const cx = c.target[0] >> 1, cy = c.target[1] >> 1; if (out.d[(cy * out.w + cx) * 4 + 3]) warn('框体中心不是镂空的（应为背景色）'); }
  return out;
}
/** 人物图层重绘：轮廓锁定为原图（保证图层对齐），标记色按新图明暗重新分级，其余像素取新图颜色 */
function charRepaint(orig, neo, markers) {
  const fam = new Map(); for (const [k, list] of Object.entries(markers ?? {})) list.forEach((h, lv) => fam.set(parseInt(h.slice(1), 16), [k, lv]));
  const out = img(orig.w, orig.h), byFam = {};
  const lum = (d, i) => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
  for (let p = 0; p < orig.w * orig.h; p++) {
    const i = p * 4; if (orig.d[i + 3] < 128) continue; const key = (orig.d[i] << 16) | (orig.d[i + 1] << 8) | orig.d[i + 2], f = fam.get(key);
    out.d[i + 3] = 255;
    if (f) { (byFam[f[0]] ??= []).push([p, lum(neo.d, i), f[1]]); continue; }
    const dark = lum(orig.d, i) < 0.1 || neo.d[i + 3] < 128; const src = dark ? orig.d : neo.d; for (let k = 0; k < 3; k++) out.d[i + k] = src[i + k];
    if (fam.has((out.d[i] << 16) | (out.d[i + 1] << 8) | out.d[i + 2])) out.d[i] ^= 1; // 避免误撞标记色
  }
  // 每个标记色族：按新图亮度排序，沿用原图各色阶的像素占比
  for (const [k, list] of Object.entries(byFam)) {
    const ramp = markers[k].map(h => parseInt(h.slice(1), 16)), cnt = ramp.map((_, lv) => list.filter(x => x[2] === lv).length);
    list.sort((a, b) => a[1] - b[1]); let lv = 0, used = 0;
    for (const [p] of list) { while (lv < ramp.length - 1 && used >= cnt[lv]) { lv++; used = 0; } used++; const v = ramp[lv], i = p * 4; out.d[i] = v >> 16; out.d[i + 1] = (v >> 8) & 255; out.d[i + 2] = v & 255; }
  }
  return out;
}
async function refCell(im, sh, c) {
  const r = cellRect(sh.grid, 0), cut = crop(im, r.x, r.y, r.w, r.h); for (let i = 3; i < cut.d.length; i += 4) cut.d[i] = 255;
  if (sh.sub === 'map') return pixelize(await resize(cut, c.target[0], c.target[1], 'cubic'), 64, false);
  const orig = await load(sh.ref.replace(/\.png$/, '.orig.png')), neo = await pixelize(await resize(cut, orig.w, orig.h, 'cubic'), 48, false);
  const meta = JSON.parse(fs.readFileSync(`public/assets/characters/${c.id}.json`, 'utf8'));
  return charRepaint(orig, neo, meta.markers);
}

// ───────── 图块边缘过渡（与 tiles.mjs 的规则一致：1 北 2 南 4 西 8 东 + 四角） ─────────
const EDGE_BASES = { grass: 'grass0', sand: 'sand', snow: 'snow', rock: 'rock', demon: 'demon', cloud: 'cloud', void: 'void', star: 'star0' };
function edgeTiles(base, seed) {
  let sr = 0, sg = 0, sb = 0; for (let i = 0; i < base.d.length; i += 4) { sr += base.d[i]; sg += base.d[i + 1]; sb += base.d[i + 2]; } const n = base.d.length / 4, rim = [sr / n * 0.62, sg / n * 0.62, sb / n * 0.66];
  const noise = i => { const h = Math.sin((i * 12.9898 + seed * 78.233)) * 43758.5453; return h - Math.floor(h); }, sm = i => { const a = Math.floor(i / 3), t = i / 3 - a; return noise(a) * (1 - t) + noise(a + 1) * t; }, d = i => 2 + Math.floor(sm(i) * 4);
  const mk = test => { const o = img(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const v = test(x, y), p = (y * 32 + x) * 4; if (v > 0) { for (let k = 0; k < 4; k++) o.d[p + k] = base.d[p + k]; } else if (v === 0) { o.d[p] = rim[0]; o.d[p + 1] = rim[1]; o.d[p + 2] = rim[2]; o.d[p + 3] = 255; } } return o; };
  const corner = (cx, cy) => (x, y) => { const q = Math.hypot(x - cx, y - cy); return q < 3.6 ? 1 : q < 4.6 ? 0 : -1; };
  return { n: mk((x, y) => d(x) - y), s: mk((x, y) => d(x + 9) - (31 - y)), w: mk((x, y) => d(y + 5) - x), e: mk((x, y) => d(y + 17) - (31 - x)), nw: mk(corner(-0.5, -0.5)), ne: mk(corner(31.5, -0.5)), sw: mk(corner(-0.5, 31.5)), se: mk(corner(31.5, 31.5)) };
}
const ANIM_FRAMES = { water0: [['water1', 4, 2], ['water2', 8, 4]], star0: [['star1', 16, 16]], lava0: [['lava1', 0, 4]], blood0: [['blood1', 4, 0]] };

// ───────── 主流程 ─────────
export async function sliceSheets({ dir, only, flip = [], out = 'assets-import', source = 'ChatGPT 图像生成（OpenAI）；提示词见 docs/ART_PROMPTS_CHATGPT.md', license = 'OpenAI 服务条款：生成内容归使用者所有', quiet = false, log: doLog = true }) {
  const sheets = await buildLayout(), files = fs.readdirSync(dir).filter(f => /^S\d\d/i.test(f) && /\.(png|webp|jpe?g)$/i.test(f));
  fs.mkdirSync(path.join(out, '_preview'), { recursive: true });
  const outputs = {}, report = [], say = (...a) => { if (!quiet) console.log(...a); };
  for (const sh of sheets) {
    const code = `S${String(sh.no).padStart(2, '0')}`; if (only && !only.includes(code)) continue;
    const f = files.filter(x => x.toUpperCase().startsWith(code)).sort().pop(); if (!f) continue;
    const g = GRIDS[sh.grid]; let im = await load(path.join(dir, f));
    if (im.w !== g.canvas[0] || im.h !== g.canvas[1]) {
      const ra = im.w / im.h, rb = g.canvas[0] / g.canvas[1]; if (Math.abs(ra / rb - 1) > 0.03) report.push(`${code}：画布 ${im.w}×${im.h} 比例与要求的 ${g.canvas.join('×')} 不符，已强制缩放，请检查格子是否错位`);
      im = await resize(im, g.canvas[0], g.canvas[1], 'cubic');
    }
    say(`${code} ${sh.title}（${f}）`);
    const warn = id => msg => report.push(`${code} ${id}：${msg}`);
    if (sh.kind === 'ref') { outputs[sh.cells[0].id] = await refCell(im, sh, sh.cells[0]); await preview(sh, outputs, path.join(out, '_preview', `${code}.png`)); continue; }
    if (sh.kind === 'ui') {
      const fg = foreground(im, 'magenta'), comps = components(fg, im.w, im.h).filter(c => c.n >= 12), boxes = sh.cells.map((_, i) => ({ ...cellRect(sh.grid, i), comps: [] }));
      for (const c of comps) { const col = Math.min(g.cols - 1, Math.floor(c.cx / (im.w / g.cols))), row = Math.min(g.rows - 1, Math.floor(c.cy / (im.h / g.rows))); const b = boxes[row * g.cols + col]; if (b) b.comps.push(c); }
      for (let i = 0; i < sh.cells.length; i++) { const r = await uiCell(im, fg, boxes[i], sh.cells[i], warn(sh.cells[i].id)); if (r) outputs[sh.cells[i].id] = r; }
    } else if (sh.kind === 'sprite' || sh.kind === 'decor') {
      const fg = foreground(im, sh.chroma ?? 'magenta'), comps = components(fg, im.w, im.h).filter(c => c.n >= 12);
      const boxes = sh.cells.map((_, i) => ({ ...cellRect(sh.grid, i), comps: [] }));
      for (const c of comps) { const col = Math.min(g.cols - 1, Math.floor(c.cx / (im.w / g.cols))), row = Math.min(g.rows - 1, Math.floor(c.cy / (im.h / g.rows))); const b = boxes[row * g.cols + col]; if (b) b.comps.push(c); }
      const groups = {}; sh.cells.forEach((c, i) => { const m = c.id.match(/^(.+)#\d+$/), b = bboxOf(boxes[i]); if (m && b) { const gq = (groups[m[1]] ??= { w: 0, h: 0 }); gq.w = Math.max(gq.w, b.w); gq.h = Math.max(gq.h, b.h); } });
      for (let i = 0; i < sh.cells.length; i++) {
        const c = sh.cells[i], w = warn(c.id), grp = groups[c.id.replace(/#\d+$/, '')];
        let r = sh.kind === 'decor' ? await decor(im, fg, boxes[i], w) : await sprite(im, fg, boxes[i], c.target, sh.align, sh.art, w, c.id.includes('#') ? grp : undefined);
        if (r && flip.includes(code)) r = flipX(r); if (r && c.rc && !markers(r)) report.push(`${code} ${c.id}：没有找到洋红/青色标记色，游戏内无法按宗门换色`); if (r) outputs[c.id] = r;
      }
    } else if (sh.kind === 'tile') { for (let i = 0; i < sh.cells.length; i++) outputs[sh.cells[i].id] = await tile(im, cellRect(sh.grid, i)); }
    else if (sh.kind === 'panel') { for (let i = 0; i < sh.cells.length; i++) outputs[sh.cells[i].id] = await panel(im, cellRect(sh.grid, i), sh.cells[i].target); }
    else if (sh.kind === 'fx') {
      for (let r = 0; r < sh.cells.length; r++) { const c = sh.cells[r], strip = img(64 * c.frames, 64); let empty = 0;
        for (let k = 0; k < c.frames; k++) { const fr = await fxFrame(im, cellRect(sh.grid, r * 8 + k)); let a = 0; for (let i = 3; i < fr.d.length; i += 4) a += fr.d[i] > 0; if (a < 8) empty++; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const s = (y * 64 + x) * 4, d = (y * strip.w + k * 64 + x) * 4; for (let q = 0; q < 4; q++) strip.d[d + q] = fr.d[s + q]; } }
        if (empty) report.push(`${code} ${c.id}：${empty} 帧几乎是空的`); outputs[c.id] = strip; }
    }
    await preview(sh, outputs, path.join(out, '_preview', `${code}.png`));
  }
  // 组合：地表、装饰、道具图集、多帧建筑
  const written = {};
  const groundIds = Object.keys(outputs).filter(k => k.startsWith('tile:'));
  if (groundIds.length) {
    const sheet = await load('public/assets/tilesets/tiles_ground.png'), put = (name, t) => { const i = GROUND.tiles[name]; if (i === undefined) return; const x = (i % GROUND.cols) * 32, y = Math.floor(i / GROUND.cols) * 32; clearRect(sheet, x, y, 32, 32); blit(sheet, t, x, y); };
    for (const id of groundIds) { const name = id.slice(5), t = outputs[id]; put(name, t); for (const [fname, dx, dy] of ANIM_FRAMES[name] ?? []) put(fname, roll(t, dx, dy)); }
    for (const [b, src] of Object.entries(EDGE_BASES)) { const t = outputs['tile:' + src]; if (!t) continue; const e = edgeTiles(t, b.length * 7 + 3); for (const k of Object.keys(e)) put(`${b}_e${k}`, e[k]); }
    written.tiles_ground = sheet;
  }
  const decorIds = Object.keys(outputs).filter(k => k.startsWith('decor:'));
  if (decorIds.length) { const sheet = await load('public/assets/tilesets/tiles_decor.png'), cols = DECOR.cols ?? 8; for (const id of decorIds) { const i = DECOR.tiles[id.slice(6)], x = (i % cols) * 32, y = Math.floor(i / cols) * 32; clearRect(sheet, x, y, 32, 32); blit(sheet, outputs[id], x, y); } written.tiles_decor = sheet; }
  const propIds = Object.keys(outputs).filter(k => k.startsWith('prop:'));
  if (propIds.length) { const sheet = await load('public/assets/tilesets/tiles_props.png'); for (const id of propIds) { const s = PROPS.sprites[id.slice(5)]; clearRect(sheet, s.x, s.y, s.w, s.h); blit(sheet, outputs[id], s.x, s.y); } written.tiles_props = sheet; }
  const multi = {}; for (const id of Object.keys(outputs)) { const m = id.match(/^(.+)#(\d+)$/); if (m) (multi[m[1]] ??= [])[+m[2]] = outputs[id]; }
  for (const [id, frames] of Object.entries(multi)) { if (frames.some(f => !f)) { report.push(`${id}：动画帧不全，跳过`); continue; } const fw = frames[0].w, s = img(fw * frames.length, frames[0].h); frames.forEach((f, i) => blit(s, f, i * fw, 0)); written[id] = s; }
  for (const [id, im] of Object.entries(outputs)) if (!id.includes(':') && !id.includes('#')) written[id] = im;
  // 写出并登记来源
  const logFile = path.join(out, 'imported.json'), logj = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : {};
  for (const [id, im] of Object.entries(written)) { await save(im, path.join(out, id + '.png')); if (doLog) logj[id] = { source, license, file: 'art-sheets', date: new Date().toISOString().slice(0, 10) }; }
  if (doLog) fs.writeFileSync(logFile, JSON.stringify(logj, null, 1));
  say(`\n写出 ${Object.keys(written).length} 个素材文件到 ${out}/，检查图在 ${out}/_preview/`);
  if (report.length) say('\n需要注意：\n- ' + report.join('\n- '));
  return { outputs, written, report };
}
/** 检查图：每个结果放大 3 倍排在棋盘格上 */
async function preview(sh, outputs, file) {
  const items = sh.kind === 'fx' ? sh.cells.map(c => outputs[c.id]).filter(Boolean) : sh.cells.map(c => outputs[c.id]).filter(Boolean); if (!items.length) return;
  const S = 3, cols = sh.kind === 'fx' ? 1 : 6, cw = Math.max(...items.map(i => i.w)) * S + 8, ch = Math.max(...items.map(i => i.h)) * S + 8, rows = Math.ceil(items.length / cols), p = img(cols * cw, rows * ch);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const v = ((x >> 3) + (y >> 3)) & 1 ? 70 : 50, i = (y * p.w + x) * 4; p.d[i] = p.d[i + 1] = p.d[i + 2] = v; p.d[i + 3] = 255; }
  items.forEach((im, n) => { const ox = (n % cols) * cw + 4, oy = Math.floor(n / cols) * ch + 4; for (let y = 0; y < im.h * S; y++) for (let x = 0; x < im.w * S; x++) { const a = (((y / S) | 0) * im.w + ((x / S) | 0)) * 4, al = im.d[a + 3] / 255; if (!al) continue; const b = ((oy + y) * p.w + ox + x) * 4; for (let k = 0; k < 3; k++) p.d[b + k] = Math.round(im.d[a + k] * al + p.d[b + k] * (1 - al)); } });
  await save(p, file);
}

if (import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const dir = args.find(a => !a.startsWith('--') && !['--only', '--flip', '--out', '--source', '--license'].includes(args[args.indexOf(a) - 1]));
  if (!dir || !fs.existsSync(dir)) { console.error('用法：node scripts/art-sheets/slice.mjs <图集文件夹> [--only S01,S02] [--flip S01] [--out assets-import]\n      node scripts/art-sheets/slice.mjs --apply'); process.exit(1); }
  await sliceSheets({ dir, only: opt('--only')?.split(','), flip: opt('--flip', '').split(','), out: opt('--out', 'assets-import'), source: opt('--source'), license: opt('--license') });
}
