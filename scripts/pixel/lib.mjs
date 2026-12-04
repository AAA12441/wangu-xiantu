// 极简像素绘图库：所有素材都在原生分辨率上逐像素绘制，再按调色板着色、描边、明暗。
import sharp from 'sharp';

// ---------- 调色板（全部素材共用，保证风格统一） ----------
export const P = {
  ink0: '#05080a', ink1: '#0b1114', ink2: '#121b1f', ink3: '#1a262b', ink4: '#24343a', ink5: '#33474e',
  tea0: '#153236', tea1: '#1f4a4f', tea2: '#2f6f72', tea3: '#4f9a96', tea4: '#7fe0d0', tea5: '#c4f4ea',
  gol0: '#2e2410', gol1: '#4a3a1c', gol2: '#8a7340', gol3: '#c9a961', gol4: '#f3dc9a', gol5: '#fff6d8',
  jad0: '#5c6460', jad1: '#8d9a96', jad2: '#b8b4a6', jad3: '#e9e4d4', jad4: '#fbf8ef',
  pur0: '#1a1428', pur1: '#2a2140', pur2: '#4a3a6a', pur3: '#7d6bb3', pur4: '#b58cff', pur5: '#e2d2ff',
  red0: '#24080c', red1: '#4a1018', red2: '#7a2a22', red3: '#b3402f', red4: '#e0624f', red5: '#ff9a6a',
  grn0: '#0f2a22', grn1: '#1f4a3c', grn2: '#2f6a46', grn3: '#4f9a5a', grn4: '#8fd68a', grn5: '#d2f5b0',
  blu0: '#0e1830', blu1: '#1c2f4a', blu2: '#2c4a7a', blu3: '#4a7ab8', blu4: '#7fb4ec', blu5: '#cfe6ff',
  brn0: '#1e140e', brn1: '#3b2a22', brn2: '#6b4a30', brn3: '#9c6e44', brn4: '#c9a26b', brn5: '#ead2a2',
  gry0: '#141719', gry1: '#2b3236', gry2: '#4a5258', gry3: '#70787e', gry4: '#a0a8ae', gry5: '#d4dade',
  sk0: '#6e4636', sk1: '#b8876a', sk2: '#e2b999', sk3: '#f3d9c4', sk4: '#fff0e2',
};
// 色阶：材质从暗到亮
export const R = {
  ink: ['ink1', 'ink2', 'ink3', 'ink4', 'ink5'], tea: ['tea0', 'tea1', 'tea2', 'tea3', 'tea4', 'tea5'], gol: ['gol0', 'gol1', 'gol2', 'gol3', 'gol4', 'gol5'],
  jad: ['gry2', 'jad0', 'jad1', 'jad2', 'jad3', 'jad4'], pur: ['pur0', 'pur1', 'pur2', 'pur3', 'pur4', 'pur5'], red: ['red0', 'red1', 'red2', 'red3', 'red4', 'red5'],
  grn: ['grn0', 'grn1', 'grn2', 'grn3', 'grn4', 'grn5'], blu: ['blu0', 'blu1', 'blu2', 'blu3', 'blu4', 'blu5'], brn: ['brn0', 'brn1', 'brn2', 'brn3', 'brn4', 'brn5'],
  gry: ['gry0', 'gry1', 'gry2', 'gry3', 'gry4', 'gry5'], sk: ['sk0', 'sk0', 'sk1', 'sk2', 'sk3', 'sk4'],
};
export const hex = h => { h = P[h] || h; const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255, 255]; };

export function rng(seed) { let s = seed | 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(r => r.map(v => (v + 0.5) / 16));
export const bayer = (x, y) => BAYER[y & 3][x & 3];

export class Img {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { x |= 0; y |= 0; if (!this.in(x, y)) return null; const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  a(x, y) { x |= 0; y |= 0; return this.in(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0; }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (!this.in(x, y) || c == null) return; const v = typeof c === 'string' ? hex(c) : c; const i = (y * this.w + x) * 4; this.d[i] = v[0]; this.d[i + 1] = v[1]; this.d[i + 2] = v[2]; this.d[i + 3] = v[3] ?? 255; }
  clear(x, y) { x |= 0; y |= 0; if (this.in(x, y)) this.d[(y * this.w + x) * 4 + 3] = 0; }
  fill(c) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, c); return this; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, typeof c === 'function' ? c(x + i, y + j) : c); return this; }
  // 填充：c 可以是颜色，也可以是 (x,y)=>颜色
  ellipse(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const dx = (x - cx) / (rx + 0.01), dy = (y - cy) / (ry + 0.01); if (dx * dx + dy * dy <= 1) this.set(x, y, typeof c === 'function' ? c(x, y) : c); } return this; }
  circle(cx, cy, r, c) { return this.ellipse(cx, cy, r, r, c); }
  poly(pts, c) {
    const ys = pts.map(p => p[1]); const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    for (let y = y0; y <= y1; y++) { const xs = []; const yy = y + 0.5;
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + (yy - ay) / (by - ay) * (bx - ax)); }
      xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, typeof c === 'function' ? c(x, y) : c); }
    return this;
  }
  line(x0, y0, x1, y1, c, w = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { if (w === 1) this.set(x0, y0, c); else this.rect(x0 - (w >> 1), y0 - (w >> 1), w, w, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    return this;
  }
  // 贝塞尔折线
  curve(pts, c, w = 1, steps = 40) { let [px, py] = bez(pts, 0); for (let i = 1; i <= steps; i++) { const [x, y] = bez(pts, i / steps); this.line(px, py, x, y, c, w); px = x; py = y; } return this; }
  draw(src, ox = 0, oy = 0, flip = false) { for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const sx = flip ? src.w - 1 - x : x, i = (y * src.w + sx) * 4; if (src.d[i + 3] > 0) this.set(ox + x, oy + y, [src.d[i], src.d[i + 1], src.d[i + 2], 255]); } return this; }
  clone() { const c = new Img(this.w, this.h); c.d.set(this.d); return c; }
  each(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) fn(x, y); }
  async save(file) { await sharp(Buffer.from(this.d.buffer), { raw: { width: this.w, height: this.h, channels: 4 } }).png().toFile(file); }
}
const bez = (p, t) => { let q = p.map(a => a.slice()); while (q.length > 1) q = q.slice(1).map((b, i) => [q[i][0] + (b[0] - q[i][0]) * t, q[i][1] + (b[1] - q[i][1]) * t]); return q[0]; };

/** 外描边：透明像素若与不透明像素相邻，则涂上描边色。selective=true 时按相邻颜色取最暗色阶（选择性描边） */
export function outline(img, c = 'ink0', diag = false) {
  const m = img.clone(), N = diag ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  img.each((x, y) => { if (m.a(x, y)) return; for (const [dx, dy] of N) if (m.a(x + dx, y + dy)) { img.set(x, y, c); return; } });
  return img;
}
/** 光源左上：边缘受光一侧提亮一阶，背光一侧压暗一阶（根据所在色阶查找） */
export function shadeEdges(img, ramp, { hi = 1, lo = 1 } = {}) {
  const cols = ramp.map(hex), idx = v => cols.findIndex(c => c[0] === v[0] && c[1] === v[1] && c[2] === v[2]);
  const m = img.clone();
  m.each((x, y) => {
    if (!m.a(x, y)) return; const v = m.get(x, y), k = idx(v); if (k < 0) return;
    const litL = !m.a(x - 1, y) || !m.a(x, y - 1), dk = !m.a(x + 1, y) || !m.a(x, y + 1) || (lo > 1 && (!m.a(x + 2, y) || !m.a(x, y + 2)));
    if (dk) img.set(x, y, cols[Math.max(0, k - 1)]); else if (litL && hi) img.set(x, y, cols[Math.min(cols.length - 1, k + 1)]);
  });
  return img;
}
/** 以 (lx,ly) 为光源方向，对一个形状按到中心的方向做体积明暗（球体、柱体等） */
export function sphereShade(cx, cy, r, ramp, base = 2, lx = -0.6, ly = -0.7, bands = 3) {
  return (x, y) => { const dx = (x - cx) / r, dy = (y - cy) / r, z = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)); const l = Math.max(0, -(dx * lx + dy * ly) * 0.8 + z * 0.6) ; let k = base - 1 + Math.floor(l * bands + bayer(x, y) * 0.9); return ramp[Math.max(0, Math.min(ramp.length - 1, k))]; };
}
/** 抖动渐变：t∈[0,1] 映射到色阶 */
export const dith = (ramp, t, x, y) => { const f = Math.max(0, Math.min(0.9999, t)) * (ramp.length - 1); const k = Math.floor(f), r = f - k; return ramp[Math.min(ramp.length - 1, k + (r > bayer(x, y) ? 1 : 0))]; };
export function noise2(seed) { const r = rng(seed), G = 64, g = Array.from({ length: G * G }, () => r()); const at = (i, j) => g[((j % G + G) % G) * G + ((i % G + G) % G)]; const s = t => t * t * (3 - 2 * t);
  const v = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j); return at(i, j) * (1 - fx) * (1 - fy) + at(i + 1, j) * fx * (1 - fy) + at(i, j + 1) * (1 - fx) * fy + at(i + 1, j + 1) * fx * fy; };
  return (x, y, oct = 4) => { let a = 0, amp = 1, f = 1, t = 0; for (let o = 0; o < oct; o++) { a += v(x * f, y * f) * amp; t += amp; amp *= 0.5; f *= 2; } return a / t; }; }
export const lerp = (a, b, t) => a + (b - a) * t;
