// 场景物件（树木、山石、灯笼、石狮、剑碑……）逐像素绘制；由 tiles.mjs 调用并打包为 tiles_props 图集。
// 约定：物件以底边中心为锚点；w/h 为 32 的整数倍或 48/64 高；描边 ink0；底部投影为整块半透明。
import { Img, R, rng, outline, sphereShade, bayer } from '../pixel/lib.mjs';

/** 可换色标记色阶：运行时把 M1 换成宗门主色、M2 换成辅色（由暗到亮 5 阶） */
export const M1 = ['#3a003a', '#6a006a', '#a000a0', '#d800d8', '#ff5cff'];
export const M2 = ['#003a3a', '#006a6a', '#00a0a0', '#00d8d8', '#5cffff'];

/** 在透明处垫一块半透明椭圆投影 */
export function under(im, cx, cy, rx, ry, a = 84) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const dx = (x - cx) / (rx + 0.01), dy = (y - cy) / (ry + 0.01);
    if (dx * dx + dy * dy <= 1 && im.in(x, y) && !im.a(x, y)) im.set(x, y, [5, 8, 10, a]);
  }
}
/** 描边 + 投影 */
export function fin(im, sh) { outline(im, 'ink0'); if (sh) under(im, sh[0], sh[1], sh[2], sh[3]); return im; }
const dot = (im, x, y, ...cs) => cs.forEach((c, i) => im.set(x + i, y, c));
/** 整块半透明辉光（只画在透明处） */
export function glow(im, cx, cy, r, col, a = 70) {
  const n = parseInt(col.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255, a];
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= r && im.in(x, y) && !im.a(x, y)) im.set(x, y, c);
}

// ── 树 ──
function pine(ramp, snow) {
  const im = new Img(32, 64), cx = 16;
  im.rect(15, 50, 3, 11, 'brn2'); im.rect(15, 50, 1, 11, 'brn3'); im.rect(17, 52, 1, 9, 'brn1');
  for (let k = 3; k >= 0; k--) {
    const top = 3 + k * 10, h = 17, hw = 6 + k * 2.6;
    for (let j = 0; j <= h; j++) {
      const half = Math.max(0.6, (j / h) * hw + (j % 4 === 3 ? 1 : 0));
      for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
        let c = x < cx - half * 0.25 ? ramp[3] : x > cx + half * 0.45 ? ramp[1] : ramp[2];
        if (j >= h - 1) c = ramp[1]; if (j === h) c = ramp[0];
        if (snow && j < 5 + k && x <= cx + 1 && bayer(x, top + j) < 0.8) c = j < 3 ? 'jad4' : 'blu5';
        im.set(x, top + j, c);
      }
    }
    im.set(cx - 2, top + 6, ramp[4]); im.set(cx - 3, top + 10, ramp[4]);
  }
  return fin(im, [16, 60, 9, 3]);
}
function broadleaf(ramp, o = {}) {
  const im = new Img(48, 64);
  im.poly([[21, 61], [22, 36], [26, 36], [28, 61]], 'brn2'); im.rect(22, 38, 1, 22, 'brn3'); im.rect(26, 40, 1, 21, 'brn1');
  im.line(24, 44, 31, 36, 'brn2', 2); im.line(23, 46, 16, 38, 'brn2', 2); dot(im, 19, 61, 'brn2', 'brn2'); dot(im, 28, 61, 'brn2', 'brn1');
  if (o.bare) {
    const r = rng(5);
    const br = (x0, y0, a, l, d) => { if (d > 3 || l < 3) return; const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; im.line(x0, y0, x1, y1, d < 1 ? 'brn2' : 'brn1', d < 1 ? 2 : 1); br(x1, y1, a - 0.5 - r() * 0.3, l * 0.72, d + 1); br(x1, y1, a + 0.45 + r() * 0.3, l * 0.72, d + 1); };
    br(24, 38, -Math.PI / 2 - 0.5, 12, 0); br(24, 38, -Math.PI / 2 + 0.5, 12, 0); br(24, 40, -Math.PI / 2, 14, 0);
    if (o.snow) im.each((x, y) => { if (y < 40 && im.a(x, y) && !im.a(x, y - 1) && bayer(x, y) < 0.75) im.set(x, y - 1, 'jad4'); });
    return fin(im, [24, 61, 12, 3]);
  }
  for (const [x, y, rr] of [[24, 34, 9], [12, 29, 9], [36, 29, 9], [24, 23, 14], [15, 17, 9], [33, 16, 9], [24, 11, 9]]) im.circle(x, y, rr, sphereShade(x, y, rr, ramp, 2));
  const r = rng(9);
  for (let i = 0; i < 16; i++) { const x = Math.round(8 + r() * 32), y = Math.round(6 + r() * 30); if (im.a(x, y) && im.a(x + 1, y + 1)) { im.set(x, y, ramp[4]); im.set(x + 1, y + 1, ramp[1]); } }
  if (o.dots) for (let i = 0; i < 14; i++) { const x = Math.round(7 + r() * 34), y = Math.round(5 + r() * 32); if (im.a(x, y)) im.set(x, y, o.dots); }
  return fin(im, [24, 61, 13, 3]);
}
function bamboo() {
  const im = new Img(32, 64), r = rng(3);
  for (const [x, top, lean] of [[7, 12, -1], [13, 4, 0], [19, 9, 1], [25, 16, 1]]) {
    for (let y = top; y < 61; y++) {
      const xx = x + Math.round(lean * (61 - y) / 30);
      im.set(xx, y, 'grn3'); im.set(xx + 1, y, 'grn2'); if ((y - top) % 8 === 7) { im.set(xx, y, 'grn1'); im.set(xx + 1, y, 'grn1'); im.set(xx, y - 1, 'grn4'); }
    }
    for (let i = 0; i < 7; i++) {
      const y = top + 2 + Math.floor(r() * 26), xx = x + Math.round(lean * (61 - y) / 30), dir = r() < 0.5 ? -1 : 1, l = 4 + Math.floor(r() * 3);
      im.line(xx, y, xx + dir * l, y + 2 + Math.floor(r() * 2), i % 2 ? 'grn4' : 'grn3'); im.line(xx, y + 1, xx + dir * (l - 1), y + 3, 'grn2');
    }
  }
  return fin(im, [16, 60, 12, 3]);
}
function deadTree(c1, c2) {
  const im = new Img(32, 64), r = rng(21);
  const br = (x0, y0, a, l, d) => { if (d > 3 || l < 3) return; const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; im.line(x0, y0, x1, y1, d < 1 ? c1 : c2, d < 1 ? 2 : 1); br(x1, y1, a - 0.55 - r() * 0.3, l * 0.7, d + 1); br(x1, y1, a + 0.5 + r() * 0.3, l * 0.7, d + 1); };
  im.poly([[13, 61], [15, 34], [18, 34], [20, 61]], c1); im.rect(15, 36, 1, 24, c2); im.set(16, 46, 'ink1'); im.set(16, 47, 'ink1');
  br(16, 36, -Math.PI / 2 - 0.45, 11, 0); br(17, 36, -Math.PI / 2 + 0.5, 11, 0); br(16, 42, -Math.PI / 2 - 1.1, 7, 1);
  return fin(im, [16, 61, 9, 2.6]);
}

// ── 石 ──
function rockBlob(im, cx, cy, rx, ry, ramp = R.gry) {
  im.ellipse(cx, cy, rx, ry, (x, y) => sphereShade(cx, cy - ry * 0.2, Math.max(rx, ry) * 1.05, ramp, 2, -0.6, -0.75, 3)(x, y));
  // 切面：顶部平台与右下暗面
  im.ellipse(cx - rx * 0.15, cy - ry * 0.45, rx * 0.6, ry * 0.3, ramp[4]); im.line(cx - rx * 0.5, cy - ry * 0.1, cx + rx * 0.2, cy + ry * 0.1, ramp[2]);
  im.line(cx + rx * 0.2, cy + ry * 0.1, cx + rx * 0.4, cy + ry * 0.8, ramp[1]);
}
function rock() { const im = new Img(32, 32); rockBlob(im, 15, 20, 10, 8); rockBlob(im, 22, 24, 5, 4); dot(im, 8, 26, 'grn2', 'grn3'); return fin(im, [16, 28, 12, 3]); }
function boulder() { const im = new Img(64, 48); rockBlob(im, 24, 26, 18, 16); rockBlob(im, 44, 32, 14, 11); rockBlob(im, 14, 38, 8, 6); dot(im, 30, 43, 'grn2', 'grn3', 'grn2'); return fin(im, [32, 43, 28, 4]); }
function cliff() {
  const im = new Img(32, 48), r = rng(41);
  im.each((x, y) => { if (y < 6) return; const t = y < 18 ? 0 : (y - 18) / 30; im.set(x, y, y < 18 ? (bayer(x, y) < 0.3 ? 'gry3' : 'gry2') : ['gry1', 'gry1', 'ink4', 'ink3'][Math.min(3, Math.floor(t * 4 + bayer(x, y) * 0.9))]); });
  for (let x = 0; x < 32; x++) { const h = 6 + Math.round(Math.sin(x * 0.39) * 1.5 + 1.5); for (let y = 6; y < h; y++) im.clear(x, y); im.set(x, h, 'gry4'); im.set(x, 18, 'gry3'); im.set(x, 19, 'ink2'); }
  for (let i = 0; i < 7; i++) { const x = Math.floor(r() * 32), y0 = 21 + Math.floor(r() * 12); for (let y = y0; y < y0 + 6 + r() * 8 && y < 47; y++) im.set(x, y, 'ink2'); im.set((x + 1) % 32, y0 + 1, 'gry2'); }
  for (let x = 0; x < 32; x++) im.set(x, 47, 'ink0');
  for (let x = 0; x < 32; x++) { let y = 0; while (y < 48 && !im.a(x, y)) y++; if (y > 0) im.set(x, y - 1, 'ink0'); }
  return im;
}
function cliffTop() { // 崖顶（整格，四向无缝）
  const im = new Img(32, 32), r = rng(43);
  im.each((x, y) => im.set(x, y, bayer(x, y) < 0.22 ? 'gry3' : 'gry2'));
  for (let i = 0; i < 6; i++) { let x = Math.floor(r() * 32), y = Math.floor(r() * 32); for (let k = 0; k < 5; k++) { im.set(x % 32, y % 32, 'gry1'); x += 1; y += r() < 0.5 ? 1 : 0; } }
  for (let i = 0; i < 5; i++) { const x = Math.floor(r() * 30), y = Math.floor(r() * 30); im.set(x, y, 'gry4'); im.set(x + 1, y, 'gry4'); im.set(x, y + 1, 'gry1'); }
  return im;
}
function shard(im, x, y, h, w, ramp) { // 底部中心 (x,y)，高 h 的晶簇
  im.poly([[x - w, y], [x - w, y - h * 0.55], [x, y - h], [x + w, y - h * 0.5], [x + w, y]], ramp[3]);
  im.poly([[x - w, y], [x - w, y - h * 0.55], [x, y - h], [x, y]], ramp[4]); im.line(x, y - h, x, y, ramp[5]); im.line(x + w, y - h * 0.5, x + w, y, ramp[2]);
}
function ore(ramp, col) {
  const im = new Img(32, 32); rockBlob(im, 16, 22, 11, 7, ['ink2', 'ink4', 'gry1', 'gry2', 'gry3', 'gry4']);
  shard(im, 12, 20, 12, 2, ramp); shard(im, 18, 19, 15, 3, ramp); shard(im, 23, 22, 9, 2, ramp); im.set(18, 3, '#ffffff'); im.set(9, 9, ramp[5]);
  outline(im, 'ink0'); glow(im, 17, 13, 10, col, 46); under(im, 16, 28, 12, 3); return im;
}
function stalagmite() {
  const im = new Img(32, 48);
  for (const [x, h, w] of [[10, 22, 4], [18, 34, 5], [25, 16, 3]]) { im.poly([[x - w, 44], [x, 44 - h], [x + w, 44]], 'gry2'); im.poly([[x - w, 44], [x, 44 - h], [x, 44]], 'gry3'); im.line(x - 1, 44 - h + 3, x - w + 1, 42, 'gry4'); im.set(x, 44 - h, 'tea4'); }
  im.ellipse(16, 44, 12, 2, 'gry1'); return fin(im, [16, 45, 13, 2.5]);
}
function meteor() {
  const im = new Img(32, 32); rockBlob(im, 16, 20, 11, 9, ['ink0', 'ink2', 'ink3', 'ink4', 'gry1', 'gry2']);
  im.line(10, 16, 15, 21, 'blu4'); im.line(15, 21, 14, 26, 'blu3'); im.line(15, 21, 22, 19, 'blu4'); im.set(15, 21, 'blu5');
  outline(im, 'ink0'); glow(im, 16, 20, 13, '#7fb4ec', 34); under(im, 16, 28, 12, 3); return im;
}
function spike() {
  const im = new Img(32, 48);
  for (const [x, h, w] of [[9, 26, 4], [17, 40, 5], [24, 20, 4]]) { im.poly([[x - w, 45], [x + 1, 45 - h], [x + w, 45]], 'ink2'); im.poly([[x - w, 45], [x + 1, 45 - h], [x, 45]], 'ink4'); im.line(x, 45 - h + 4, x - w + 2, 43, 'pur2'); im.line(x + 1, 45 - h + 8, x + 2, 42, 'red2'); im.set(x + 1, 45 - h + 9, 'red4'); }
  return fin(im, [16, 45, 13, 2.5]);
}

// ── 灵植 ──
function herb(bud, bud2) {
  const im = new Img(32, 32);
  for (const [dx, dy] of [[-7, -4], [7, -4], [-5, -9], [5, -9], [-8, 0], [8, 0]]) { im.line(16, 25, 16 + dx, 25 + dy, 'grn3', 2); im.set(16 + dx, 25 + dy, 'grn4'); im.set(16 + dx, 26 + dy, 'grn2'); }
  im.line(16, 25, 16, 11, 'grn4'); im.rect(15, 8, 3, 3, bud); im.set(16, 7, bud2); im.set(16, 9, bud2); im.set(14, 9, bud); im.set(18, 9, bud);
  outline(im, 'ink0'); glow(im, 16, 9, 6, '#7fe0d0', 60); im.set(11, 5, bud2); im.set(22, 7, bud2); under(im, 16, 27, 9, 2.4); return im;
}
function bush(fl) {
  const im = new Img(32, 32);
  for (const [x, y, rr] of [[11, 21, 6], [21, 21, 6], [16, 16, 7]]) im.circle(x, y, rr, sphereShade(x, y, rr, R.grn, 2));
  if (fl) for (const [x, y] of [[9, 18], [15, 12], [20, 16], [23, 22], [13, 22], [18, 20]]) { im.set(x, y, fl); im.set(x + 1, y, 'gol4'); }
  return fin(im, [16, 27, 11, 2.6]);
}

// ── 器物 ──
function lantern() {
  const im = new Img(32, 48);
  im.rect(15, 14, 2, 31, 'brn1'); im.rect(15, 14, 1, 31, 'brn2'); im.rect(13, 43, 6, 3, 'gry3'); im.rect(13, 43, 6, 1, 'gry4');
  im.rect(15, 11, 9, 2, 'brn1'); im.rect(22, 13, 1, 3, 'gol2');
  im.rect(19, 16, 7, 9, 'red3'); im.rect(20, 16, 3, 9, 'red4'); im.rect(21, 18, 3, 5, 'gol4'); im.set(22, 20, 'gol5'); im.rect(20, 15, 5, 1, 'gol2'); im.rect(20, 25, 5, 1, 'gol2'); im.rect(22, 26, 1, 3, 'gol3');
  return fin(im, [16, 45, 7, 2]);
}
function stoneLamp() {
  const im = new Img(32, 48);
  im.rect(11, 42, 10, 3, 'gry3'); im.rect(11, 42, 10, 1, 'gry4'); im.rect(14, 28, 4, 14, 'gry3'); im.rect(14, 28, 1, 14, 'gry4'); im.rect(17, 28, 1, 14, 'gry2');
  im.rect(11, 25, 10, 3, 'gry3'); im.rect(12, 17, 8, 8, 'gry3'); im.rect(14, 19, 4, 5, 'gol4'); im.set(15, 21, 'gol5'); im.rect(12, 17, 1, 8, 'gry4');
  im.poly([[8, 17], [16, 10], [24, 17]], 'gry2'); im.line(9, 16, 16, 11, 'gry4'); im.rect(15, 8, 2, 2, 'gry4');
  return fin(im, [16, 45, 8, 2]);
}
function lion() {
  const im = new Img(32, 48), g = R.gry;
  im.rect(8, 36, 16, 9, 'gry3'); im.rect(8, 36, 16, 2, 'gry4'); im.rect(8, 43, 16, 2, 'gry2'); im.rect(10, 39, 12, 1, 'gry2');
  im.ellipse(17, 29, 7, 7, sphereShade(17, 29, 8, g, 3)); im.rect(11, 28, 3, 8, 'gry4'); im.rect(15, 30, 3, 6, 'gry3'); im.rect(11, 35, 4, 1, 'gry5');
  im.circle(14, 19, 6.4, sphereShade(14, 19, 7, g, 3));
  for (const [x, y] of [[9, 15], [12, 12], [16, 12], [19, 15], [20, 19], [19, 23]]) { im.circle(x, y, 1.6, 'gry4'); im.set(x, y, 'gry5'); im.set(x + 1, y + 1, 'gry2'); }
  dot(im, 11, 18, 'ink1'); dot(im, 15, 18, 'ink1'); im.rect(11, 21, 5, 2, 'gry2'); dot(im, 12, 22, 'ink1', 'jad4', 'ink1'); im.set(13, 20, 'ink3');
  im.circle(20, 33, 2, 'gry4'); im.set(19, 32, 'gry5');
  return fin(im, [16, 45, 11, 2.4]);
}
function stele() { // 剑碑：巨石剑插于碑座
  const im = new Img(32, 48);
  im.poly([[6, 45], [9, 37], [23, 37], [26, 45]], 'gry3'); im.line(9, 37, 23, 37, 'gry5'); im.line(7, 44, 25, 44, 'gry2');
  im.rect(13, 12, 7, 26, 'jad2'); im.rect(13, 12, 2, 26, 'jad3'); im.rect(18, 12, 2, 26, 'jad1'); im.rect(16, 12, 1, 26, 'gry3');
  im.rect(9, 9, 15, 3, 'gol2'); im.rect(9, 9, 15, 1, 'gol3'); im.rect(15, 2, 3, 7, 'brn2'); im.rect(15, 2, 1, 7, 'brn3'); im.rect(14, 1, 5, 2, 'gol3');
  for (let y = 16; y < 34; y += 5) { im.set(16, y, 'tea4'); im.set(15, y + 1, 'tea4'); im.set(17, y + 1, 'tea4'); im.set(16, y + 2, 'tea5'); }
  return fin(im, [16, 45, 11, 2.4]);
}
function swordFloat() {
  const im = new Img(32, 48);
  im.rect(15, 14, 3, 20, 'jad3'); im.rect(15, 14, 1, 20, 'jad4'); im.rect(17, 14, 1, 20, 'blu4'); im.set(16, 34, 'jad3'); im.set(16, 35, 'jad4');
  im.rect(12, 12, 9, 2, 'gol3'); im.rect(12, 12, 9, 1, 'gol4'); im.rect(15, 6, 3, 6, 'blu2'); im.set(16, 5, 'gol4'); im.set(16, 12, 'tea4');
  outline(im, 'ink0'); glow(im, 16, 22, 8, '#7fb4ec', 40); return im;
}
function ding(big, fire) { // 香炉 / 丹炉
  const im = new Img(32, 48), cy = big ? 30 : 33, rx = big ? 10 : 8, ry = big ? 9 : 7, g = R.gol;
  im.rect(16 - rx + 2, cy + ry - 2, 3, 46 - cy - ry, 'gol1'); im.rect(16 + rx - 4, cy + ry - 2, 3, 46 - cy - ry, 'gol1'); im.rect(15, cy + ry - 1, 3, 45 - cy - ry, 'gol2');
  im.ellipse(16, cy, rx, ry, sphereShade(16, cy, rx + 1, g, 2)); im.rect(16 - rx, cy - ry + 1, rx * 2 + 1, 3, 'gol2'); im.rect(16 - rx, cy - ry + 1, rx * 2 + 1, 1, 'gol4');
  im.rect(16 - rx - 1, cy - ry - 2, 2, 5, 'gol3'); im.rect(16 + rx, cy - ry - 2, 2, 5, 'gol2');
  im.ellipse(16, cy - ry - 1, rx - 3, 3, 'gol3'); im.rect(15, cy - ry - 6, 3, 3, 'gol4'); im.rect(13, cy - 1, 7, 1, 'gol1'); im.rect(13, cy + 2, 7, 1, 'gol1');
  if (fire) { im.rect(13, cy + 1, 7, 4, 'red4'); im.rect(14, cy + 2, 5, 2, 'gol4'); im.set(16, cy + 2, 'gol5'); }
  outline(im, 'ink0');
  if (fire) glow(im, 16, cy + 2, 12, '#ff9a6a', 44);
  for (let i = 0; i < 5; i++) im.set(16 + [0, 1, 0, -1, 0][i], cy - ry - 8 - i * 2, i < 3 ? 'jad2' : 'jad1');
  under(im, 16, 45, rx + 1, 2.4); return im;
}
function banner() {
  const im = new Img(32, 64);
  im.rect(8, 4, 2, 57, 'brn2'); im.rect(8, 4, 1, 57, 'brn3'); im.rect(7, 2, 4, 3, 'gol3'); im.set(8, 1, 'gol4'); im.rect(8, 8, 17, 2, 'brn1');
  for (let y = 10; y < 42; y++) for (let x = 11; x < 24; x++) {
    const wave = Math.round(Math.sin(y * 0.35) * 1); let c = M1[2];
    if (x === 11 || x === 23) c = M2[3]; else if (x < 15) c = M1[3]; else if (x > 20) c = M1[1];
    if (y > 38 && ((x - 11) % 4 < 2) === (y > 40)) continue;
    im.set(x + wave, y, c);
  }
  im.rect(15, 18, 5, 5, M2[3]); im.rect(16, 19, 3, 3, M2[4]); im.rect(16, 26, 3, 1, M2[3]); im.rect(16, 29, 3, 1, M2[3]);
  im.rect(6, 59, 6, 2, 'gry3');
  return fin(im, [10, 61, 6, 2]);
}
function flag() {
  const im = new Img(32, 48);
  im.rect(10, 4, 2, 41, 'brn2'); im.rect(10, 4, 1, 41, 'brn3'); im.set(10, 3, 'gol4'); im.set(11, 3, 'gol3');
  im.poly([[12, 6], [27, 12], [12, 19]], M1[2]); im.poly([[12, 6], [27, 12], [12, 11]], M1[3]); im.line(12, 19, 26, 13, M1[1]); im.rect(13, 11, 4, 3, M2[3]);
  return fin(im, [11, 45, 5, 2]);
}
function well() {
  const im = new Img(32, 48);
  im.rect(8, 16, 2, 24, 'brn2'); im.rect(22, 16, 2, 24, 'brn2'); im.rect(8, 16, 1, 24, 'brn3');
  im.poly([[4, 16], [16, 7], [28, 16]], 'brn3'); im.poly([[4, 16], [16, 7], [16, 16]], 'brn4'); im.rect(4, 16, 25, 2, 'brn1'); im.rect(10, 20, 12, 1, 'brn1'); im.rect(15, 21, 1, 8, 'jad1'); im.rect(14, 29, 4, 3, 'brn2');
  im.ellipse(16, 38, 10, 6, 'gry3'); im.ellipse(16, 36, 10, 4, 'gry4'); im.ellipse(16, 36, 7, 2.6, 'blu1'); im.ellipse(15, 36, 3, 1, 'blu3');
  for (let x = 8; x < 25; x += 4) im.rect(x, 40, 1, 3, 'gry2');
  return fin(im, [16, 43, 12, 3]);
}
function stall(aw1, aw2, goods, dark) {
  const im = new Img(64, 64), r = rng(dark ? 8 : 4);
  im.rect(6, 22, 2, 38, 'brn2'); im.rect(56, 22, 2, 38, 'brn2'); im.rect(6, 22, 1, 38, 'brn3');
  im.rect(8, 28, 48, 16, dark ? 'ink2' : 'brn1'); // 棚内阴影
  im.rect(6, 42, 52, 4, 'brn4'); im.rect(6, 42, 52, 1, 'brn5'); im.rect(6, 46, 52, 14, 'brn2'); im.rect(6, 46, 52, 1, 'brn1');
  for (let x = 12; x < 56; x += 10) im.rect(x, 47, 1, 13, 'brn1'); im.rect(6, 58, 52, 2, 'brn1');
  for (let i = 0; i < 8; i++) { const x = 9 + i * 6, c = goods[i % goods.length]; if (i % 3 === 2) { im.rect(x, 37, 4, 5, c); im.rect(x, 37, 1, 5, 'jad4'); im.rect(x + 1, 36, 2, 1, 'brn3'); } else { im.rect(x, 39, 4, 3, c); im.set(x + 1, 39, 'jad4'); im.set(x + 1 + Math.floor(r() * 2), 38, c); } }
  for (let y = 10; y < 26; y++) { const half = 26 + Math.round((y - 10) * 0.3); for (let x = 32 - half; x <= 32 + half; x++) { const stripe = Math.floor((x - 2) / 6) % 2 === 0; im.set(x, y, y === 10 ? 'brn1' : stripe ? aw1 : aw2); } }
  for (let x = 2; x < 62; x++) { const k = (x - 2) % 6; if (k === 0 || k === 5) continue; const stripe = Math.floor((x - 2) / 6) % 2 === 0; im.set(x, 26, stripe ? aw1 : aw2); if (k === 2 || k === 3) im.set(x, 27, stripe ? aw1 : aw2); }
  im.rect(2, 24, 60, 1, dark ? 'pur0' : 'ink4');
  if (dark) { im.rect(29, 14, 6, 5, 'jad3'); im.set(30, 16, 'ink0'); im.set(33, 16, 'ink0'); im.rect(30, 19, 4, 1, 'jad2'); im.rect(48, 30, 3, 5, 'pur3'); im.set(49, 31, 'pur5'); }
  else { im.rect(46, 29, 5, 7, 'red3'); im.rect(47, 30, 3, 5, 'gol4'); im.rect(48, 27, 1, 2, 'brn1'); }
  outline(im, 'ink0'); if (dark) glow(im, 49, 32, 5, '#b58cff', 60); under(im, 32, 60, 28, 3); return im;
}
function crates() {
  const im = new Img(32, 32);
  const box = (x, y, w, h) => { im.rect(x, y, w, h, 'brn3'); im.rect(x, y, w, 1, 'brn5'); im.rect(x, y, 1, h, 'brn4'); im.rect(x, y + h - 1, w, 1, 'brn1'); im.rect(x + w - 1, y, 1, h, 'brn2'); im.line(x + 1, y + 1, x + w - 2, y + h - 2, 'brn2'); im.rect(x, y + (h >> 1), w, 1, 'brn2'); };
  box(3, 15, 13, 13); box(7, 5, 11, 10); im.ellipse(23, 22, 5, 6, sphereShade(23, 22, 6, R.brn, 2)); im.rect(21, 14, 5, 2, 'brn2'); im.rect(20, 13, 7, 1, 'red3'); im.rect(21, 20, 4, 4, 'red3'); im.set(22, 21, 'gol4');
  return fin(im, [16, 28, 13, 2.6]);
}
function fence() {
  const im = new Img(32, 32);
  im.rect(0, 14, 32, 2, 'brn3'); im.rect(0, 14, 32, 1, 'brn4'); im.rect(0, 21, 32, 2, 'brn3'); im.rect(0, 23, 32, 1, 'brn1');
  for (const x of [4, 15, 26]) { im.rect(x, 9, 3, 19, 'brn2'); im.rect(x, 9, 1, 19, 'brn4'); im.rect(x, 8, 3, 1, 'brn4'); }
  outline(im, 'ink0'); for (let y = 0; y < 32; y++) { if (im.a(1, y) && im.get(0, y) && !im.a(0, y)) im.set(0, y, 'ink0'); }
  under(im, 16, 28, 15, 1.6); return im;
}
function remains() {
  const im = new Img(32, 32);
  for (let i = 0; i < 5; i++) { im.line(9 + i * 3, 24, 10 + i * 3, 12 - (i === 2 ? 2 : 0), 'jad3'); im.set(10 + i * 3, 11 - (i === 2 ? 2 : 0), 'jad4'); im.line(10 + i * 3, 24, 11 + i * 3, 14, 'jad1'); }
  im.line(7, 18, 24, 16, 'jad3'); im.line(6, 25, 25, 25, 'jad2'); im.ellipse(25, 22, 4, 3.6, 'jad3'); im.set(24, 22, 'ink1'); im.set(27, 22, 'ink1'); im.rect(23, 25, 5, 1, 'jad1');
  im.rect(14, 20, 3, 3, 'red4'); im.set(15, 21, 'gol5');
  outline(im, 'ink0'); glow(im, 15, 21, 5, '#ff9a6a', 70); under(im, 16, 27, 12, 2.6); return im;
}
function skullpile() {
  const im = new Img(32, 32);
  const sk = (x, y) => { im.ellipse(x, y, 4, 3.6, 'jad3'); im.rect(x - 2, y + 2, 5, 3, 'jad2'); im.rect(x - 3, y - 2, 3, 2, 'jad4'); im.set(x - 2, y, 'ink1'); im.set(x + 1, y, 'ink1'); im.set(x - 1, y + 3, 'ink3'); im.set(x + 1, y + 3, 'ink3'); };
  sk(9, 22); sk(22, 22); sk(16, 20); sk(15, 12);
  return fin(im, [16, 27, 13, 2.6]);
}
function pillar(broken) {
  const im = new Img(32, broken ? 48 : 64), h = im.h, top = broken ? 20 : 8;
  im.rect(9, h - 8, 14, 5, 'jad1'); im.rect(9, h - 8, 14, 1, 'jad3'); im.rect(11, top, 10, h - 8 - top, 'jad2');
  im.rect(11, top, 2, h - 8 - top, 'jad4'); im.rect(13, top, 2, h - 8 - top, 'jad3'); im.rect(18, top, 3, h - 8 - top, 'jad1'); im.rect(16, top, 1, h - 8 - top, 'jad0');
  if (broken) { im.poly([[11, 20], [14, 15], [17, 21], [21, 17], [21, 22], [11, 22]], 'jad2'); im.set(14, 16, 'jad4'); im.rect(23, 40, 5, 3, 'jad1'); im.set(23, 40, 'jad3'); im.rect(4, 41, 4, 2, 'jad0'); dot(im, 12, 34, 'grn2', 'grn1'); im.line(15, 24, 18, 33, 'gry2'); }
  else { im.rect(9, 5, 14, 4, 'jad2'); im.rect(9, 5, 14, 1, 'jad4'); im.rect(10, 9, 12, 2, 'gol3'); im.rect(10, h - 11, 12, 2, 'gol2'); }
  return fin(im, [16, h - 3, 10, 2.4]);
}
function rune(f) { // 阵法圆环（平铺于地面）
  const im = new Img(64, 64), c = f ? 'tea4' : 'tea3', c2 = f ? 'tea5' : 'tea4', cx = 31.5, cy = 33.5;
  im.each((x, y) => {
    const dx = x - cx, dy = (y - cy) * 1.45, d = Math.hypot(dx, dy);
    if (Math.abs(d - 28) < 0.9 || Math.abs(d - 24) < 0.6 || Math.abs(d - 11) < 0.7) im.set(x, y, c);
    else if (d < 24 && d > 11 && Math.abs(((Math.atan2(dy, dx) / Math.PI * 4 + 8.5) % 1) - 0.5) < 0.06) im.set(x, y, 'tea2');
  });
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8, x = cx + Math.cos(a) * 18, y = cy + Math.sin(a) * 18 / 1.45; im.rect(x - 1, y - 1, 3, 2, c2); im.set(x + (k % 2 ? 2 : -2), y, c); }
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 - Math.PI / 2, b = a + Math.PI * 2 / 3; im.line(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10 / 1.45, cx + Math.cos(b) * 10, cy + Math.sin(b) * 10 / 1.45, c2); }
  im.rect(31, 33, 2, 2, f ? '#ffffff' : 'tea5');
  return im;
}
function crystal(ramp, col) {
  const im = new Img(32, 64);
  im.poly([[16, 8], [23, 24], [16, 44], [9, 24]], ramp[3]); im.poly([[16, 8], [16, 44], [9, 24]], ramp[4]); im.poly([[16, 8], [19, 24], [16, 44], [13, 24]], ramp[5]); im.line(9, 24, 23, 24, ramp[2]);
  im.poly([[16, 26], [23, 24], [16, 44]], ramp[2]); im.set(14, 14, '#ffffff'); im.set(13, 16, '#ffffff');
  im.poly([[6, 40], [8, 46], [6, 50], [4, 46]], ramp[4]); im.poly([[26, 34], [28, 39], [26, 43], [24, 39]], ramp[3]);
  outline(im, 'ink0'); glow(im, 16, 26, 13, col, 40); return im;
}
function grave() {
  const im = new Img(32, 32);
  im.ellipse(16, 23, 11, 6, sphereShade(16, 24, 12, R.brn, 2)); im.rect(14, 8, 4, 12, 'brn3'); im.rect(14, 8, 1, 12, 'brn4'); im.rect(11, 11, 10, 2, 'brn3'); im.rect(15, 14, 2, 4, 'jad3');
  dot(im, 7, 26, 'grn2', 'grn3'); dot(im, 22, 27, 'grn2');
  return fin(im, [16, 28, 12, 2.4]);
}
function tombstone() {
  const im = new Img(32, 48);
  im.rect(8, 40, 16, 5, 'gry2'); im.rect(8, 40, 16, 1, 'gry4'); im.rect(10, 16, 12, 24, 'gry3'); im.ellipse(16, 16, 6, 5, 'gry3'); im.rect(10, 16, 2, 24, 'gry4'); im.rect(20, 16, 2, 24, 'gry2');
  for (let y = 18; y < 36; y += 4) { im.rect(15, y, 2, 2, 'ink3'); im.set(14, y + 1, 'ink4'); }
  dot(im, 10, 37, 'grn2', 'grn3', 'grn1'); im.line(18, 12, 21, 20, 'gry1'); im.set(12, 13, 'gry5');
  return fin(im, [16, 45, 10, 2.4]);
}
function cushion() { // 蒲团 + 聚灵垫（平铺）
  const im = new Img(32, 32);
  im.rect(3, 9, 26, 19, 'pur2'); im.rect(3, 9, 26, 1, 'gol3'); im.rect(3, 27, 26, 1, 'gol2'); im.rect(3, 9, 1, 19, 'gol3'); im.rect(28, 9, 1, 19, 'gol2');
  im.rect(5, 11, 22, 15, 'pur1'); for (const [x, y] of [[6, 12], [24, 12], [6, 24], [24, 24]]) { im.rect(x, y, 2, 1, 'tea4'); im.set(x, y + (y < 18 ? 1 : -1), 'tea3'); }
  im.ellipse(16, 19, 8, 5, 'brn3'); im.ellipse(16, 18, 8, 4.4, 'brn4'); im.ellipse(16, 18, 5, 2.6, 'brn5'); im.ellipse(16, 18, 2, 1, 'brn3');
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; im.set(16 + Math.cos(a) * 7, 18 + Math.sin(a) * 3.8, 'brn2'); }
  outline(im, 'ink0'); return im;
}
function signpost(kind) {
  const im = new Img(32, 48);
  im.rect(15, 12, 2, 33, 'brn2'); im.rect(15, 12, 1, 33, 'brn3'); im.rect(13, 43, 6, 2, 'gry3');
  if (kind === 'exit') {
    im.poly([[6, 14], [24, 14], [27, 17], [24, 20], [6, 20]], 'brn4'); im.rect(6, 14, 18, 1, 'brn5'); im.rect(9, 16, 10, 1, 'brn1'); im.rect(9, 18, 7, 1, 'brn1');
    im.poly([[26, 24], [8, 24], [5, 27], [8, 30], [26, 30]], 'brn3'); im.rect(8, 24, 18, 1, 'brn4'); im.rect(12, 26, 10, 1, 'brn1'); im.rect(12, 28, 6, 1, 'brn1');
  } else {
    im.rect(6, 13, 20, 10, 'brn4'); im.rect(6, 13, 20, 1, 'brn5'); im.rect(6, 22, 20, 1, 'brn2'); im.line(10, 20, 14, 15, 'red3'); im.line(14, 15, 17, 19, 'red3'); im.line(17, 19, 21, 15, 'red3'); im.set(22, 15, 'red4');
    im.rect(14, 8, 4, 5, 'red3'); im.rect(14, 8, 1, 5, 'red4'); im.set(18, 11, 'red2'); im.set(19, 12, 'red3');
  }
  return fin(im, [16, 45, 7, 2]);
}
function board() { // 告示牌（悬赏 / 招工）
  const im = new Img(64, 48);
  im.rect(8, 12, 3, 33, 'brn2'); im.rect(53, 12, 3, 33, 'brn2'); im.rect(8, 12, 1, 33, 'brn3'); im.rect(53, 12, 1, 33, 'brn3');
  im.poly([[3, 12], [32, 3], [61, 12]], 'brn2'); im.poly([[3, 12], [32, 3], [32, 6], [8, 13]], 'brn4'); im.rect(3, 12, 59, 2, 'brn1');
  im.rect(11, 16, 42, 20, 'brn3'); im.rect(11, 16, 42, 1, 'brn4'); im.rect(11, 35, 42, 1, 'brn1');
  const paper = (x, y, w, h, c, seal) => { im.rect(x, y, w, h, c); for (let j = 2; j < h - 2; j += 2) im.rect(x + 1, y + j, w - 2 - (j % 4 ? 2 : 0), 1, 'ink4'); if (seal) im.rect(x + w - 3, y + h - 3, 2, 2, 'red3'); };
  paper(14, 18, 10, 13, 'jad4', 1); paper(26, 19, 9, 11, 'gol5', 0); paper(37, 18, 12, 14, 'jad3', 1); im.set(19, 18, 'red3'); im.set(30, 19, 'red3'); im.set(43, 18, 'red3');
  return fin(im, [32, 45, 26, 2.4]);
}
function wall() { // 城墙段：左右无缝
  const im = new Img(32, 64);
  for (let y = 14; y < 62; y++) for (let x = 0; x < 32; x++) {
    const row = (y - 14) >> 3, bx = (x + (row & 1) * 8) % 16, by = (y - 14) & 7; let c = y < 22 ? 'gry3' : 'gry2';
    if (y >= 22 && (bx === 0 || by === 0)) c = 'ink4'; else if (y >= 22 && by === 1) c = 'gry3'; if (y === 22 || y === 23) c = 'ink3'; if (y === 14) c = 'gry5';
    if (y > 54) c = by === 0 || bx === 0 ? 'ink3' : 'gry1';
    im.set(x, y, c);
  }
  for (let x = 0; x < 32; x++) { if ((x >> 3) % 2 === 0) { im.rect(x, 6, 1, 8, 'gry3'); im.set(x, 6, 'gry5'); } im.set(x, 62, 'ink0'); }
  for (const x of [0, 16]) { im.rect(x + 7, 7, 1, 7, 'gry1'); im.rect(x, 7, 1, 7, 'gry4'); }
  for (let x = 0; x < 32; x++) { let y = 0; while (y < 64 && !im.a(x, y)) y++; if (y > 0) im.set(x, y - 1, 'ink0'); }
  return im;
}
function cart() {
  const im = new Img(32, 32);
  im.poly([[5, 12], [27, 12], [24, 24], [8, 24]], 'gry2'); im.rect(5, 12, 23, 2, 'gry4'); im.line(8, 15, 9, 23, 'gry3'); im.line(24, 15, 23, 23, 'gry1'); im.rect(10, 18, 12, 1, 'gry1');
  im.poly([[8, 12], [12, 7], [17, 9], [21, 6], [25, 12]], 'ink4'); im.rect(12, 8, 2, 2, 'tea4'); im.rect(19, 8, 2, 2, 'tea5'); im.set(16, 10, 'tea3'); im.set(22, 10, 'gol4');
  im.circle(10, 25, 2.4, 'ink3'); im.circle(22, 25, 2.4, 'ink3'); im.set(10, 25, 'gry4'); im.set(22, 25, 'gry4');
  return fin(im, [16, 28, 12, 2.2]);
}
function buddha() {
  const im = new Img(32, 64), g = R.gol;
  im.rect(6, 52, 20, 9, 'gry3'); im.rect(6, 52, 20, 2, 'gry4'); im.rect(6, 59, 20, 2, 'gry2');
  for (let k = 0; k < 5; k++) { im.ellipse(8 + k * 4, 50, 2.4, 3, 'red5'); im.set(8 + k * 4, 48, 'sk4'); }
  im.ellipse(16, 40, 9, 9, sphereShade(16, 40, 10, g, 2)); im.ellipse(16, 47, 10, 3, 'gol2'); im.ellipse(15, 46, 7, 1.6, 'gol3');
  im.circle(16, 24, 5.4, sphereShade(16, 24, 6, g, 3)); im.rect(14, 17, 5, 2, 'gol2'); im.rect(15, 15, 3, 2, 'gol3');
  dot(im, 13, 24, 'gol1', 'gol1'); dot(im, 17, 24, 'gol1', 'gol1'); im.set(16, 22, 'red4'); im.rect(15, 27, 3, 1, 'gol1'); im.rect(13, 40, 7, 2, 'gol4'); im.rect(11, 30, 1, 6, 'gol1');
  outline(im, 'ink0'); glow(im, 16, 24, 9, '#f3dc9a', 44); under(im, 16, 61, 12, 2.4); return im;
}
function rack() { // 兵器架
  const im = new Img(32, 48);
  im.rect(5, 22, 2, 23, 'brn2'); im.rect(25, 22, 2, 23, 'brn2'); im.rect(5, 24, 22, 2, 'brn3'); im.rect(5, 38, 22, 2, 'brn3'); im.rect(5, 24, 22, 1, 'brn4');
  im.rect(10, 6, 1, 38, 'brn4'); im.poly([[9, 6], [10, 1], [12, 6]], 'jad3'); im.rect(9, 7, 3, 1, 'red3');
  im.rect(15, 10, 2, 26, 'jad3'); im.rect(15, 10, 1, 26, 'jad4'); im.rect(13, 36, 6, 1, 'gol3'); im.rect(15, 37, 2, 5, 'brn1');
  im.rect(21, 8, 1, 36, 'brn3'); im.poly([[19, 8], [22, 3], [25, 9], [22, 12]], 'gry4'); im.set(22, 6, 'gry5');
  return fin(im, [16, 45, 12, 2.2]);
}
function disc() { // 阵盘
  const im = new Img(32, 32);
  im.rect(12, 20, 8, 7, 'gry3'); im.rect(12, 20, 1, 7, 'gry4'); im.rect(10, 26, 12, 2, 'gry2');
  im.ellipse(16, 15, 11, 6, 'gol2'); im.ellipse(16, 14, 11, 5.4, 'gol3'); im.ellipse(16, 14, 8, 3.6, 'ink3'); im.ellipse(16, 14, 5, 2.2, 'tea3'); im.ellipse(16, 14, 2, 1, 'tea5');
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; im.set(16 + Math.cos(a) * 7, 14 + Math.sin(a) * 3, 'tea4'); }
  outline(im, 'ink0'); glow(im, 16, 12, 8, '#7fe0d0', 50); under(im, 16, 28, 10, 2.2); return im;
}
function haystack() {
  const im = new Img(32, 32);
  im.ellipse(16, 20, 11, 9, sphereShade(16, 20, 12, ['brn1', 'brn2', 'brn3', 'gol3', 'gol4', 'gol5'], 2)); im.poly([[9, 13], [16, 5], [23, 13]], 'gol3'); im.poly([[9, 13], [16, 5], [16, 13]], 'gol4');
  for (let i = 0; i < 8; i++) im.line(8 + i * 2.2, 15 + (i % 3), 9 + i * 2.2, 25, 'brn3');
  return fin(im, [16, 28, 12, 2.4]);
}
function drum() {
  const im = new Img(32, 48);
  im.line(8, 26, 5, 45, 'brn2', 2); im.line(24, 26, 27, 45, 'brn2', 2); im.rect(6, 36, 20, 2, 'brn1');
  im.ellipse(16, 22, 11, 12, 'red3'); im.ellipse(16, 22, 8, 10, 'sk3'); im.ellipse(15, 21, 6, 8, 'sk4'); im.ellipse(16, 22, 2, 3, 'red4');
  for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; im.set(16 + Math.cos(a) * 9.6, 22 + Math.sin(a) * 11, 'gol4'); }
  return fin(im, [16, 45, 12, 2.2]);
}

/** 返回 [{name,img,meta}]；meta: foot 占地（格）、flat 平铺、light 光源、rc 可换色、bob 悬浮、sway 摇曳 */
export function drawProps() {
  const L = [];
  const add = (name, img, meta = {}) => L.push({ name, img, meta });
  const pink = ['red1', 'red2', 'red3', 'red4', 'red5', 'sk3'], aut = ['brn1', 'red2', 'red3', 'red4', 'gol3', 'gol4'], dark = ['ink1', 'tea0', 'tea1', 'grn1', 'grn2', 'grn3'];
  add('pine', pine(R.grn), { sway: 1 }); add('pine_snow', pine(R.grn, true), { sway: 1 }); add('pine_dark', pine(dark), { sway: 1 });
  add('broadleaf', broadleaf(R.grn), { sway: 1 }); add('broadleaf_autumn', broadleaf(aut), { sway: 1 });
  add('broadleaf_winter', broadleaf(R.grn, { bare: 1, snow: 1 })); add('broadleaf_dark', broadleaf(dark), { sway: 1 });
  add('peach', broadleaf(pink, { dots: 'sk4' }), { sway: 1 }); add('spirit_tree', broadleaf(R.tea, { dots: 'gol5' }), { sway: 1, light: [24, 22] });
  add('bamboo', bamboo(), { sway: 1 }); add('dead', deadTree('brn1', 'brn2')); add('dead_grey', deadTree('ink4', 'gry2'));
  add('rock', rock()); add('boulder', boulder(), { foot: [2, 1] }); add('cliff', cliff()); add('cliff_top', cliffTop()); add('stalagmite', stalagmite()); add('meteor', meteor()); add('spike', spike());
  add('ore', ore(R.tea, '#7fe0d0'), { light: [16, 14] }); add('ore_pur', ore(R.pur, '#b58cff'), { light: [16, 14] }); add('ore_gol', ore(R.gol, '#f3dc9a'), { light: [16, 14] });
  add('herb', herb('tea4', 'tea5'), { light: [16, 9] }); add('herb_red', herb('red4', 'gol5'), { light: [16, 9] }); add('herb_pur', herb('pur4', 'pur5'), { light: [16, 9] });
  add('bush', bush()); add('bush_flower', bush('red5'));
  add('lantern', lantern(), { light: [22, 20] }); add('stone_lamp', stoneLamp(), { light: [16, 21] }); add('lion', lion()); add('stele', stele()); add('sword_float', swordFloat(), { bob: 1 });
  add('burner', ding(false, false), { fx: [['smoke', 16, 14]] }); add('furnace', ding(true, true), { light: [16, 32], fx: [['smoke', 16, 10]] });
  add('banner', banner(), { rc: 1 }); add('flag', flag(), { rc: 1 }); add('well', well());
  add('stall', stall('red3', 'jad3', ['red4', 'tea4', 'gol4', 'jad3', 'grn4', 'pur4']), { foot: [2, 1] });
  add('stall_black', stall('pur1', 'ink3', ['pur4', 'red3', 'jad1', 'pur3'], true), { foot: [2, 1], light: [49, 32] });
  add('crates', crates()); add('fence', fence()); add('remains', remains()); add('skullpile', skullpile());
  add('pillar', pillar(false)); add('pillar_broken', pillar(true));
  add('rune0', rune(0), { foot: [2, 2], flat: 1 }); add('rune1', rune(1), { foot: [2, 2], flat: 1 });
  add('crystal', crystal(R.tea, '#7fe0d0'), { bob: 1, light: [16, 26] }); add('crystal_pur', crystal(R.pur, '#b58cff'), { bob: 1, light: [16, 26] }); add('crystal_gol', crystal(R.gol, '#f3dc9a'), { bob: 1, light: [16, 26] });
  add('grave', grave()); add('tombstone', tombstone()); add('cushion', cushion(), { flat: 1 });
  add('sign_exit', signpost('exit')); add('sign_trail', signpost('trail')); add('board', board(), { foot: [2, 1] });
  add('wall', wall()); add('cart', cart()); add('buddha', buddha(), { light: [16, 24] }); add('rack', rack()); add('disc', disc(), { light: [16, 13] });
  add('haystack', haystack()); add('drum', drum());
  return L;
}
