// 32×32 物品图标、功法类别图标、势力徽记，48×48 原石，64×64 应用图标
import { Img, R, P, hex, outline, shadeEdges, sphereShade, dith, bayer, rng } from './lib.mjs';

const S = 32;
const mk = () => new Img(S, S);
const fin = (img, ramp, o = 'ink0') => { if (ramp) shadeEdges(img, ramp); outline(img, o); return img; };
const glow = (img, c, r = 1) => { const m = img.clone(); m.each((x, y) => { if (m.a(x, y)) return; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (m.a(x + dx, y + dy)) { if (bayer(x, y) < 0.55) img.set(x, y, c); return; } }); return img; };
const spark = (img, x, y, c = 'jad4') => { img.set(x, y, c); img.set(x - 1, y, c); img.set(x + 1, y, c); img.set(x, y - 1, c); img.set(x, y + 1, c); };
const R2 = (r, a, b) => R[r].slice(a, b);

// ---------- 丹药 ----------
function pill(ramp, deco) {
  const g = mk(); g.circle(15.5, 16.5, 9.5, sphereShade(15.5, 16.5, 9.5, R[ramp], 2, -0.6, -0.7, 3));
  if (deco) deco(g); fin(g, null); g.set(11, 11, 'jad4'); g.set(12, 11, 'jad4'); g.set(11, 12, 'jad4'); return g;
}
const PILL = {
  p_qi: () => pill('tea', g => { for (let x = 9; x <= 22; x++) if (g.a(x, 17)) g.set(x, 17 + (x % 4 < 2 ? 0 : 1), 'tea5'); }),
  p_heal: () => { const g = pill('grn'); g.poly([[21, 6], [27, 3], [26, 9]], 'grn4'); g.line(21, 7, 25, 5, 'grn2'); outline(g); return g; },
  p_mp: () => pill('blu', g => { for (let x = 9; x <= 22; x++) { if (g.a(x, 15)) g.set(x, 15 + Math.round(Math.sin(x)), 'blu5'); if (g.a(x, 20)) g.set(x, 20 + Math.round(Math.cos(x)), 'blu4'); } }),
  p_break: () => pill('red', g => { g.line(12, 10, 15, 16, 'gol4'); g.line(15, 16, 13, 20, 'gol4'); g.line(15, 16, 20, 22, 'gol5'); }),
  p_trib: () => { const g = pill('pur'); for (const [a, b, c, d] of [[3, 8, 6, 12], [6, 12, 4, 15], [26, 18, 29, 22], [29, 22, 27, 26]]) g.line(a, b, c, d, 'pur5'); return g; },
  p_life: () => { const g = pill('jad'); [[15, 6], [16, 5], [17, 4], [16, 3], [15, 2]].forEach(([x, y]) => g.set(x, y, 'gol4')); g.circle(17, 4, 1.2, 'gol3'); outline(g); return g; },
  p_body: () => pill('brn', g => { g.rect(9, 15, 13, 1, 'brn2'); g.rect(15, 9, 1, 14, 'brn2'); }),
  p_soul: () => { const g = pill('pur', g => g.circle(17, 18, 2.5, 'pur5')); return g; },
  p_found: () => pill('brn', g => { g.rect(11, 12, 9, 9, null); for (let i = 11; i < 21; i++) { g.set(i, 12, 'brn5'); g.set(i, 20, 'brn5'); g.set(11, i - 0, 'brn5'); g.set(20, i - 0, 'brn5'); } }),
  p_heart: () => { const g = mk(); g.ellipse(15.5, 24, 12, 4, 'pur3'); g.poly([[6, 24], [10, 19], [15, 23]], 'pur4'); g.poly([[25, 24], [21, 19], [16, 23]], 'pur4'); shadeEdges(g, R.pur); const p = pill('jad'); g.draw(p, 0, -3); outline(g); return g; },
};

// ---------- 资源晶石 ----------
function crystal(ramp, big, sparks) {
  const g = mk(); const pts = big ? [[16, 3], [25, 10], [27, 20], [19, 29], [9, 27], [5, 15], [9, 7]] : [[16, 6], [23, 11], [24, 20], [17, 26], [10, 24], [7, 15], [10, 9]];
  g.poly(pts, R[ramp][2]);
  // 切面
  g.poly([pts[0], pts[1], [17, 16]], R[ramp][4]); g.poly([pts[6], pts[0], [17, 16]], R[ramp][5]); g.poly([pts[5], pts[6], [17, 16]], R[ramp][3]);
  g.poly([pts[2], pts[3], [17, 16]], R[ramp][1]); g.line(17, 16, pts[4][0], pts[4][1], R[ramp][1]);
  fin(g, null); if (sparks) for (const [x, y] of sparks) spark(g, x, y); return g;
}
const RES = {
  yuan: () => { const g = crystal('jad'); g.set(14, 13, 'gol4'); g.set(18, 18, 'gol4'); g.set(15, 20, 'gol3'); return g; },
  shenyuan: () => { const g = crystal('gol', true, [[27, 5], [4, 24]]); glow(g, 'gol4'); return g; },
  xianyuan: () => { const g = crystal('pur', true); g.each((x, y) => { const c = g.get(x, y); if (c && c[3] && c[0] !== 5) { const t = (Math.sin((x + y) / 3) + 1) / 2; if (bayer(x, y) < 0.35) g.set(x, y, ['tea4', 'gol4', 'red5', 'blu4', 'pur5'][Math.floor(t * 4.99)]); } }); glow(g, 'pur5'); spark(g, 26, 5); spark(g, 5, 26, 'gol5'); return g; },
};

// ---------- 灵药、矿石、材料 ----------
const MAT = {
  m_herb: () => { const g = mk(); g.line(16, 29, 16, 12, 'grn2', 1); for (const [ax, ay, bx, by] of [[16, 16, 8, 6], [16, 13, 17, 3], [16, 18, 25, 9]]) { g.line(ax, ay, bx, by, 'grn3', 2); g.line(ax, ay, bx, by, 'grn4', 1); } g.line(13, 29, 19, 29, 'brn2'); g.set(12, 30, 'brn2'); g.set(20, 30, 'brn2'); return fin(g, null); },
  m_herb2: () => { const g = mk(); g.rect(15, 18, 3, 11, 'brn3'); g.ellipse(16, 14, 12, 7, sphereShade(16, 12, 12, R.red, 2)); g.ellipse(16, 18, 10, 2, 'red1'); for (const [x, y] of [[10, 12], [20, 10], [15, 9], [22, 14]]) g.set(x, y, 'gol4'); fin(g, null); glow(g, 'pur4'); return g; },
  m_ore: () => { const g = mk(); g.poly([[6, 22], [10, 9], [20, 6], [27, 14], [25, 26], [12, 28]], 'gry1'); g.poly([[10, 9], [20, 6], [17, 15]], 'gry3'); g.poly([[6, 22], [10, 9], [17, 15], [12, 28]], 'gry2'); for (const [x, y] of [[12, 14], [20, 19], [15, 22], [22, 12]]) { g.set(x, y, 'gry5'); g.set(x + 1, y, 'gry4'); } return fin(g, null); },
  m_ore2: () => { const g = mk(); g.poly([[5, 20], [9, 8], [21, 5], [28, 13], [26, 26], [11, 28]], 'blu1'); g.poly([[9, 8], [21, 5], [18, 15]], 'blu3'); g.poly([[5, 20], [9, 8], [18, 15], [11, 28]], 'blu2'); for (const [x, y] of [[12, 13], [21, 19], [14, 23], [23, 11], [17, 9], [25, 22]]) g.set(x, y, 'jad4'); fin(g, null); spark(g, 27, 5); return g; },
  m_rune: () => { const g = mk(); g.poly([[6, 10], [24, 5], [27, 22], [14, 27], [5, 21]], 'tea2'); g.poly([[24, 5], [27, 22], [20, 13]], 'tea1'); shadeEdges(g, R.tea); for (const [a, b, c, d] of [[10, 12, 20, 10], [15, 11, 14, 22], [10, 18, 21, 17], [19, 17, 20, 22]]) g.line(a, b, c, d, 'gol4'); outline(g); return g; },
  m_scroll: () => { const g = mk(); g.poly([[4, 21], [22, 7], [27, 12], [9, 26]], 'brn4'); for (let i = 0; i < 6; i++) g.line(7 + i * 3, 21 - i * 2.3, 10 + i * 3, 24 - i * 2.3, 'brn2'); g.line(4, 21, 22, 7, 'brn5'); g.ellipse(25, 9, 2.5, 2.5, 'brn2'); g.poly([[8, 25], [11, 27], [9, 29], [6, 27]], 'brn3'); fin(g, null); return g; },
  m_core: () => { const g = mk(); g.circle(16, 16, 10, sphereShade(16, 16, 10, R.red, 2)); g.circle(16, 16, 4, 'red5'); g.circle(16, 16, 2, 'gol5'); g.set(12, 11, 'red5'); fin(g, null); return g; },
};

// ---------- 杂物 ----------
const MISC = {
  a_array: () => { const g = mk(); const oct = [...Array(8)].map((_, i) => [16 + 13 * Math.cos(i * Math.PI / 4 + Math.PI / 8), 16 + 13 * Math.sin(i * Math.PI / 4 + Math.PI / 8)]); g.poly(oct, 'gol2'); const in8 = oct.map(([x, y]) => [16 + (x - 16) * 0.72, 16 + (y - 16) * 0.72]); g.poly(in8, 'brn2'); for (let i = 0; i < 8; i++) g.line(16, 16, in8[i][0], in8[i][1], 'gol3'); g.circle(16, 16, 3.5, 'tea3'); g.circle(15, 15, 1.2, 'tea5'); fin(g, R.gol); return g; },
  f_boat: () => { const g = mk(); g.poly([[3, 19], [29, 19], [25, 25], [8, 25]], 'brn3'); g.rect(4, 19, 25, 1, 'brn4'); g.line(16, 18, 16, 5, 'brn1'); g.poly([[17, 5], [26, 15], [17, 15]], 'jad3'); g.poly([[15, 7], [8, 16], [15, 16]], 'jad2'); g.curve([[2, 21], [-2, 15], [5, 14]], 'tea3'); g.curve([[30, 21], [34, 15], [27, 14]], 'tea3'); fin(g, null); return g; },
};

// ---------- 兵器、防具、饰品 ----------
function sword({ blade = 'gry', len = 20, w = 2, guard = 'gol', grip = 'brn', glowC, tip = 'jad4' }) {
  const g = mk();
  for (let i = 0; i < len; i++) { const x = 9 + i, y = 22 - i; for (let k = -w + 1; k <= w - 1; k++) g.set(x + k, y + k, i > len - 3 ? R[blade][3] : R[blade][k <= 0 ? 4 : 2]); g.set(x - w, y - w + 1, R[blade][5]); }
  g.set(9 + len, 22 - len, tip);
  g.line(5, 22, 11, 28, R[guard][3], 2); g.line(4, 26, 7, 29, R[grip][3], 2); g.set(3, 30, R[guard][4]); g.set(2, 30, R[guard][3]);
  fin(g, null); if (glowC) glow(g, glowC); return g;
}
const WEAP = {
  w1: () => sword({ blade: 'gry', len: 19 }),
  w2: () => sword({ blade: 'blu', len: 21, w: 1, guard: 'jad', grip: 'jad', glowC: 'blu4' }),
  w3: () => { const g = mk(); g.line(5, 28, 24, 9, 'brn2', 2); g.poly([[22, 5], [29, 3], [27, 10]], 'gry4'); g.poly([[20, 9], [26, 13], [23, 15]], 'gry3'); outline(g); for (const [a, b, c, d] of [[25, 2, 28, 0], [29, 6, 31, 8], [20, 3, 21, 1]]) g.line(a, b, c, d, 'pur5'); glow(g, 'pur4'); return g; },
  w4: () => { const g = mk(); g.poly([[6, 24], [22, 5], [28, 4], [27, 11], [11, 28]], 'gry3'); g.line(8, 25, 25, 6, 'gry5'); g.line(10, 27, 27, 9, 'gry1'); g.line(3, 25, 9, 31, 'gol3', 2); g.line(2, 29, 4, 31, 'brn3', 2); return fin(g, R.gry); },
  w5: () => { const g = mk(); g.line(4, 29, 23, 10, 'red2', 2); g.poly([[20, 9], [30, 3], [27, 12]], 'gol3'); g.poly([[18, 11], [14, 5], [23, 8]], 'gol4'); outline(g); for (const [x, y] of [[29, 1], [31, 5], [25, 2], [30, 9]]) { g.set(x, y, 'red5'); g.set(x, y + 1, 'gol5'); } glow(g, 'red4'); return g; },
  a1: () => { const g = mk(); g.poly([[6, 9], [12, 6], [20, 6], [26, 9], [27, 26], [5, 26]], 'gry2'); g.poly([[12, 6], [16, 13], [20, 6]], 'gry1'); g.line(16, 13, 16, 26, 'gry1'); g.rect(5, 18, 22, 2, 'brn2'); return fin(g, R.gry); },
  a2: () => { const g = mk(); g.poly([[5, 9], [12, 5], [20, 5], [27, 9], [26, 27], [6, 27]], 'grn1'); for (const [cx, cy] of [[12, 12], [20, 12], [16, 18], [11, 23], [21, 23]]) g.poly([[cx - 3, cy], [cx, cy - 3], [cx + 3, cy], [cx, cy + 3]], 'grn2'); g.poly([[12, 5], [16, 10], [20, 5]], 'ink3'); return fin(g, R.grn); },
  a3: () => { const g = mk(); g.poly([[5, 9], [12, 5], [20, 5], [27, 9], [26, 27], [6, 27]], 'blu1'); g.poly([[12, 5], [16, 11], [20, 5]], 'gol3'); g.line(16, 11, 16, 27, 'gol2'); const r = rng(3); for (let i = 0; i < 9; i++) g.set(7 + Math.floor(r() * 18), 12 + Math.floor(r() * 14), 'jad4'); return fin(g, R.blu); },
  a4: () => { const g = mk(); g.poly([[4, 10], [10, 4], [22, 4], [28, 10], [27, 28], [5, 28]], 'gol3'); g.poly([[4, 10], [10, 4], [10, 14], [5, 16]], 'gol4'); g.poly([[28, 10], [22, 4], [22, 14], [27, 16]], 'gol2'); g.circle(16, 15, 4, 'gol5'); g.circle(16, 15, 2, 'gol3'); for (let y = 20; y < 28; y += 3) g.rect(7, y, 18, 1, 'gol1'); fin(g, R.gol); glow(g, 'gol4'); return g; },
  t1: () => { const g = mk(); g.line(16, 2, 16, 8, 'red3'); g.circle(16, 17, 9, 'tea2'); g.circle(16, 17, 3.5, null); g.each((x, y) => { if (Math.hypot(x - 16, y - 17) < 3.6) g.clear(x, y); }); shadeEdges(g, R.tea); g.rect(14, 26, 5, 2, 'red3'); g.line(15, 28, 13, 31, 'red3'); g.line(17, 28, 19, 31, 'red3'); return fin(g, null); },
  t2: () => { const g = mk(); g.line(9, 27, 23, 27, 'gry4', 2); g.line(11, 26, 13, 20, 'gry4'); g.line(21, 26, 19, 20, 'gry4'); g.circle(16, 14, 8, sphereShade(16, 14, 8, R.pur, 2)); g.set(13, 10, 'jad4'); fin(g, null); glow(g, 'pur4'); return g; },
  t3: () => { const g = mk(); for (const ox of [0, 11]) { g.poly([[5 + ox, 5], [12 + ox, 5], [12 + ox, 22], [16 + ox, 24], [16 + ox, 28], [4 + ox, 28]], ox ? 'gry3' : 'gry2'); g.curve([[7 + ox, 12], [12 + ox, 10], [9 + ox, 16]], 'tea4'); } return fin(g, R.gry); },
  t4: () => { const g = mk(); g.circle(16, 16, 12, sphereShade(16, 16, 12, R.gol, 2)); g.circle(16, 16, 9.5, (x, y) => (x + y) % 2 ? 'gol2' : 'gol3'); g.rect(13, 13, 6, 6, null); g.each((x, y) => { if (x >= 13 && x < 19 && y >= 13 && y < 19) g.clear(x, y); }); for (const [x, y] of [[16, 9], [16, 22], [9, 16], [22, 16]]) g.rect(x - 1, y - 1, 2, 2, 'gol1'); fin(g, null); glow(g, 'gol4'); return g; },
};

// ---------- 法宝 ----------
const TREASURE = {
  z_ding: () => { const g = mk(); g.rect(5, 10, 22, 3, 'gol2'); g.ellipse(16, 17, 10, 8, sphereShade(16, 15, 11, R.gol, 2)); g.rect(6, 6, 3, 5, 'gol2'); g.rect(23, 6, 3, 5, 'gol2'); g.rect(6, 6, 3, 1, 'gol4'); g.rect(23, 6, 3, 1, 'gol4'); for (const x of [9, 16, 23]) g.rect(x - 1, 24, 2, 5, 'gol1'); g.curve([[9, 18], [12, 15], [15, 18], [18, 15], [21, 18]], 'gol5'); return fin(g, null); },
  z_zhong: () => { const g = mk(); g.rect(14, 2, 4, 4, 'gol2'); g.poly([[10, 6], [22, 6], [25, 24], [7, 24]], (x, y) => dith(R2('gol', 1, 6), 1 - (x - 7) / 18, x, y)); g.rect(5, 24, 22, 3, 'gol2'); for (let y = 10; y < 22; y += 4) g.rect(11, y, 10, 1, 'gol1'); g.rect(15, 27, 2, 3, 'gol3'); return fin(g, null); },
  z_ta: () => { const g = mk(); for (let i = 0; i < 6; i++) { const w = 20 - i * 3, y = 27 - i * 4, x = 16 - w / 2; g.rect(x, y - 3, w, 3, 'gry3'); g.rect(x - 2, y, w + 4, 1, 'tea2'); g.set(x - 2, y - 1, 'tea2'); g.set(x + w + 1, y - 1, 'tea2'); } g.line(16, 3, 16, 0, 'gol4'); g.circle(16, 4, 1.4, 'gol5'); fin(g, null); glow(g, 'gol4'); return g; },
  z_jian: () => { const g = sword({ blade: 'jad', len: 19, w: 2, guard: 'tea', grip: 'tea', glowC: 'tea4' }); g.line(1, 20, 6, 15, 'tea4'); g.line(4, 25, 8, 21, 'tea3'); return g; },
  z_lu: () => { const g = mk(); g.ellipse(16, 21, 11, 8, sphereShade(16, 19, 12, R.brn, 2)); g.rect(10, 9, 12, 5, 'brn2'); g.rect(8, 13, 16, 2, 'brn3'); for (const x of [9, 23]) g.rect(x - 1, 27, 3, 3, 'brn1'); g.rect(13, 19, 6, 4, 'red1'); g.rect(14, 20, 4, 2, 'red4'); fin(g, null); for (const [x, y, c] of [[14, 7, 'red4'], [16, 5, 'red5'], [18, 7, 'red4'], [16, 3, 'gol4'], [15, 6, 'gol4'], [17, 6, 'red5'], [13, 8, 'red3'], [19, 8, 'red3']]) g.set(x, y, c); return g; },
  z_jing: () => { const g = mk(); g.circle(16, 14, 11, 'gol2'); g.circle(16, 14, 8.5, (x, y) => dith(R2('jad', 2, 6), 1 - ((x - 8) + (y - 6)) / 30, x, y)); g.rect(14, 25, 4, 5, 'gol2'); g.rect(11, 29, 10, 2, 'gol3'); g.line(11, 10, 15, 7, 'jad4'); fin(g, R.gol); glow(g, 'jad4'); return g; },
  z_yin: () => { const g = mk(); g.rect(6, 19, 20, 10, 'tea2'); g.poly([[9, 19], [12, 11], [16, 6], [20, 11], [23, 19]], 'tea3'); g.poly([[16, 6], [20, 11], [23, 19], [17, 19]], 'tea2'); g.rect(6, 27, 20, 2, 'red3'); return fin(g, R.tea); },
  z_hulu: () => { const g = mk(); g.circle(16, 22, 8.5, sphereShade(16, 22, 8.5, R.grn, 2)); g.circle(16, 11, 5.5, sphereShade(16, 11, 5.5, R.grn, 2)); g.rect(14, 4, 4, 3, 'brn3'); g.rect(11, 15, 10, 2, 'red3'); g.line(20, 16, 23, 19, 'red3'); fin(g, null); for (const [x, y] of [[18, 2], [20, 1], [22, 2], [24, 1]]) g.set(x, y, 'tea4'); return g; },
};

// ---------- 功法类别图标 ----------
export const ICONS = {
  main: () => { const g = mk(); g.poly([[3, 9], [15, 7], [16, 25], [4, 26]], 'jad3'); g.poly([[17, 7], [29, 9], [28, 26], [16, 25]], 'jad2'); for (let y = 11; y < 24; y += 3) { g.line(6, y, 13, y - 0.3, 'gol2'); g.line(19, y, 26, y + 0.3, 'gol2'); } g.rect(15, 6, 2, 20, 'brn2'); fin(g, null); glow(g, 'gol4'); return g; },
  aux: () => { const g = mk(); g.circle(16, 16, 12, (x, y) => { const top = Math.hypot(x - 16, y - 10) < 6, bot = Math.hypot(x - 16, y - 22) < 6; return top ? 'ink2' : bot ? 'jad3' : x < 16 ? 'jad3' : 'ink2'; }); g.circle(16, 10, 1.6, 'jad3'); g.circle(16, 22, 1.6, 'ink2'); g.set(10, 12, 'jad4'); return fin(g, null, 'gol3'); },
  body: () => { const g = mk(); g.rect(8, 10, 16, 12, 'gol3'); for (let i = 0; i < 4; i++) { g.rect(8 + i * 4, 7, 3, 5, 'gol3'); g.set(10 + i * 4, 8, 'gol4'); } g.rect(6, 12, 3, 8, 'gol2'); g.rect(10, 22, 12, 6, 'gol2'); for (let i = 1; i < 4; i++) g.line(8 + i * 4, 12, 8 + i * 4, 16, 'gol1'); return fin(g, R.gol); },
  atk: () => { const g = mk(); for (let i = 0; i < 22; i++) g.rect(5 + i, 26 - i, 2, 2, i < 4 ? 'gry4' : 'jad4'); g.line(4, 24, 9, 29, 'tea3'); g.line(10, 27, 28, 5, 'tea4'); fin(g, null); glow(g, 'tea4'); return g; },
  def: () => { const g = mk(); g.poly([[16, 3], [27, 7], [26, 18], [16, 29], [6, 18], [5, 7]], 'gol2'); g.poly([[16, 7], [23, 9], [22, 17], [16, 24], [10, 17], [9, 9]], 'tea2'); g.line(16, 7, 16, 24, 'gol3'); g.line(10, 13, 22, 13, 'gol3'); return fin(g, R.gol); },
  move: () => { const g = mk(); for (const [y, l, c] of [[9, 20, 'tea4'], [16, 24, 'tea3'], [23, 16, 'tea2']]) { g.line(4, y, 4 + l, y, c, 2); g.curve([[4 + l, y], [8 + l, y - 1], [8 + l, y - 5], [4 + l, y - 4]], c); } return fin(g, null); },
  soul: () => { const g = mk(); g.ellipse(16, 16, 13, 7, 'jad3'); g.circle(16, 16, 5.5, 'pur3'); g.circle(16, 16, 2.5, 'ink0'); g.set(14, 14, 'jad4'); fin(g, null); glow(g, 'pur4'); return g; },
  forbid: () => { const g = mk(); g.poly([[16, 3], [21, 11], [25, 13], [25, 22], [20, 29], [12, 29], [7, 22], [8, 15], [12, 12], [13, 17], [16, 12]], 'red3'); g.poly([[16, 13], [20, 19], [19, 26], [13, 26], [12, 21]], 'red4'); g.poly([[16, 19], [18, 23], [16, 26], [14, 23]], 'gol4'); fin(g, null); glow(g, 'red4'); return g; },
  array: () => { const g = mk(); g.circle(16, 16, 13, 'pur1'); g.circle(16, 16, 11, null); g.each((x, y) => { if (Math.hypot(x - 16, y - 16) < 11.5) g.clear(x, y); }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI * 3 / 4; g.line(16 + 11 * Math.cos(a), 16 + 11 * Math.sin(a), 16 + 11 * Math.cos(b), 16 + 11 * Math.sin(b), 'pur4'); } g.circle(16, 16, 2, 'pur5'); fin(g, null); glow(g, 'pur4'); return g; },
};

// ---------- 势力徽记 ----------
const SHIELD = [[4, 4], [28, 4], [28, 16], [16, 29], [4, 16]];
function emblem(ramp, shape, inner) {
  const g = mk(); if (shape === 'round') g.circle(16, 16, 13.5, R[ramp][2]); else g.poly(SHIELD, R[ramp][2]);
  const r2 = new Img(S, S); if (shape === 'round') r2.circle(16, 16, 11, 'x'); else r2.poly([[7, 7], [25, 7], [25, 15.5], [16, 25.5], [7, 15.5]], 'x');
  g.each((x, y) => { if (r2.a(x, y)) g.set(x, y, R[ramp][1]); }); inner(g, R[ramp]); return fin(g, null, 'ink0');
}
export const SECTS = [
  () => emblem('red', 'round', (g, r) => { g.circle(16, 13, 4, 'gol4'); g.poly([[6, 22], [11, 14], [15, 19], [20, 12], [26, 22]], 'red4'); g.poly([[11, 14], [15, 19], [12, 22]], 'red3'); }),
  () => emblem('tea', 'round', (g) => { g.circle(16, 16, 9, 'tea3'); g.circle(16, 16, 7, 'tea1'); g.rect(11, 14, 10, 2, 'jad3'); g.rect(13, 11, 6, 3, 'jad3'); g.poly([[10, 11], [22, 11], [20, 9], [12, 9]], 'jad4'); g.rect(12, 16, 2, 4, 'jad3'); g.rect(18, 16, 2, 4, 'jad3'); }),
  () => emblem('gol', 'shield', (g) => { g.line(16, 7, 16, 24, 'jad4'); g.line(15, 7, 15, 23, 'jad3'); g.rect(11, 18, 10, 2, 'gol4'); g.rect(14, 20, 4, 4, 'brn3'); for (const [x, y] of [[10, 10], [22, 10]]) g.circle(x, y, 2, 'gol4'); }),
  () => emblem('grn', 'shield', (g) => { g.poly([[9, 9], [13, 14], [16, 10], [19, 14], [23, 9], [22, 19], [16, 24], [10, 19]], 'grn4'); g.set(13, 16, 'red4'); g.set(19, 16, 'red4'); g.line(14, 20, 18, 20, 'grn1'); }),
  () => emblem('pur', 'round', (g) => { g.ellipse(16, 21, 8, 3, 'gol3'); for (const [x, y] of [[11, 18], [16, 15], [21, 18]]) g.poly([[x - 3, y + 2], [x, y - 4], [x + 3, y + 2]], 'gol4'); g.line(13, 6, 18, 12, 'pur5'); g.line(18, 12, 15, 13, 'pur5'); g.line(15, 13, 19, 9, 'pur5'); }),
  () => emblem('blu', 'round', (g) => { g.circle(16, 15, 7, 'blu5'); g.circle(19, 13, 6, 'blu1'); for (const [x, y] of [[9, 22], [16, 24], [23, 22]]) g.poly([[x, y - 3], [x + 2, y], [x, y + 3], [x - 2, y]], 'blu4'); }),
  () => emblem('red', 'shield', (g) => { g.line(16, 8, 16, 22, 'gol4'); g.line(9, 11, 23, 11, 'gol4'); g.line(9, 11, 7, 17, 'gol3'); g.line(9, 11, 11, 17, 'gol3'); g.line(23, 11, 21, 17, 'gol3'); g.line(23, 11, 25, 17, 'gol3'); g.rect(6, 17, 6, 1, 'gol3'); g.rect(20, 17, 6, 1, 'gol3'); g.poly([[14, 22], [18, 22], [17, 19], [15, 19]], 'red5'); }),
  () => emblem('pur', 'shield', (g) => { g.circle(14, 14, 6, 'jad4'); g.circle(17, 12, 5, 'pur1'); g.poly([[11, 24], [13, 19], [16, 21], [19, 19], [21, 24]], 'jad2'); g.set(14, 21, 'pur0'); g.set(18, 21, 'pur0'); }),
];

// ---------- 原石 48×48 ----------
export function stone(gr) {
  const g = new Img(48, 48), r = rng(11 + gr * 7), ramp = [['gry', 'brn'], ['gry', 'tea'], ['blu', 'pur'], ['gol', 'brn']][gr];
  const pts = [...Array(11)].map((_, i) => { const a = i / 11 * Math.PI * 2, d = 15 + r() * 6; return [24 + Math.cos(a) * d, 25 + Math.sin(a) * d * 0.82]; });
  g.poly(pts, (x, y) => { const t = 1 - ((x - 6) + (y - 6)) / 60 + (r() - 0.5) * 0.15; return dith(R[ramp[0]].slice(0, 5), t, x, y); });
  for (let i = 0; i < 26 + gr * 4; i++) { const x = 8 + Math.floor(r() * 32), y = 9 + Math.floor(r() * 30); if (g.a(x, y) && g.a(x + 1, y)) g.set(x, y, R[ramp[1]][r() < 0.5 ? 1 : 3]); }
  const crack = gr === 0 ? 'gry1' : gr === 1 ? 'tea3' : gr === 2 ? 'gol3' : 'gol5';
  for (let k = 0; k < 2 + gr * 2; k++) { let x = 12 + r() * 24, y = 12 + r() * 22; for (let s = 0; s < 6 + gr * 2; s++) { const nx = x + (r() * 6 - 3), ny = y + (r() * 6 - 2); if (g.a(nx, ny)) g.line(x, y, nx, ny, crack); x = nx; y = ny; } }
  outline(g); if (gr === 3) glow(g, 'gol4'); return g;
}

// ---------- 应用图标 64×64 ----------
export function appIcon() {
  const g = new Img(64, 64);
  g.each((x, y) => g.set(x, y, dith(['ink1', 'ink2', 'tea0', 'tea1', 'tea2'], 1 - y / 64 * 1.1 + 0.05, x, y)));
  g.circle(32, 22, 13, (x, y) => dith(['gol3', 'gol4', 'gol5', 'jad4'], 1 - Math.hypot(x - 28, y - 18) / 16, x, y));
  g.circle(32, 22, 15, (x, y) => g.get(x, y)[0] > 150 ? g.get(x, y) : bayer(x, y) < 0.4 ? 'gol2' : g.get(x, y));
  g.poly([[0, 52], [12, 38], [20, 44], [32, 26], [44, 42], [52, 36], [64, 48], [64, 64], [0, 64]], 'ink1');
  g.poly([[32, 26], [44, 42], [36, 42]], 'ink3'); g.poly([[12, 38], [20, 44], [14, 44]], 'ink3');
  g.curve([[2, 56], [20, 50], [44, 50], [62, 56]], 'tea2'); for (let x = 4; x < 60; x += 6) g.set(x, 59, 'tea1');
  for (let i = 0; i < 64; i++) { g.set(i, 0, 'gol2'); g.set(i, 63, 'gol2'); g.set(0, i, 'gol2'); g.set(63, i, 'gol2'); g.set(i, 2, 'gol1'); g.set(i, 61, 'gol1'); g.set(2, i, 'gol1'); g.set(61, i, 'gol1'); }
  return g;
}

export const ITEM_DRAW = { ...PILL, ...RES, ...MAT, ...MISC, ...WEAP, ...TREASURE,
  h_immortal: () => { const g = mk(); g.line(16, 30, 16, 14, 'gol2'); for (const [ax, ay, bx, by] of [[16, 18, 8, 12], [16, 18, 24, 12], [16, 24, 10, 28], [16, 24, 22, 28]]) g.line(ax, ay, bx, by, 'gol3', 2); g.circle(16, 10, 3.5, 'gol4'); g.ellipse(16, 16, 3, 2.5, 'gol3'); for (const [x, y] of [[12, 30], [14, 31], [18, 31], [20, 30]]) g.set(x, y, 'gol4'); fin(g, null); g.set(15, 9, 'gol5'); glow(g, 'gol5', 2); spark(g, 6, 6, 'pur5'); spark(g, 26, 5, 'tea5'); return g; },
};
void P; void hex;
