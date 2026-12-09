// 地图图块 / 场景物件 / 建筑 的程序化像素生成器。
// 输出：public/assets/tilesets/tiles_ground|tiles_decor|tiles_props.png(+json)
//       public/assets/buildings/bld_*.png(+json)
// 运行：node scripts/generate-assets/tiles.mjs（幂等、固定种子）
import fs from 'node:fs';
import path from 'node:path';
import { Img, R, hex, rng, outline, sphereShade, bayer, lerp } from '../pixel/lib.mjs';
import { drawProps } from './tiles.props.mjs';
import { drawBuildings } from './tiles.buildings.mjs';

export const T = 32;
const OUT_T = 'public/assets/tilesets', OUT_B = 'public/assets/buildings';
const hs = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; };
const clamp01 = v => Math.max(0, Math.min(0.9999, v));

/** 周期噪声：在 32px 内有 cells 个格点，左右/上下无缝 */
export function pnoise(seed, cells) {
  const r = rng(seed), g = Array.from({ length: cells * cells }, () => r()), s = t => t * t * (3 - 2 * t);
  const at = (a, b) => g[((b % cells + cells) % cells) * cells + ((a % cells + cells) % cells)];
  return (x, y) => {
    const fx = x / T * cells, fy = y / T * cells, i = Math.floor(fx), j = Math.floor(fy), u = s(fx - i), v = s(fy - j);
    return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
  };
}
/** 无缝纹理：噪声量化到色阶（不抖动，成块） */
function tex(im, ramp, seed, { k = 1.5, cells = [4, 8], bias = 0, ox = 0 } = {}) {
  const a = pnoise(seed, cells[0]), b = pnoise(seed + 7, cells[1]);
  im.each((x, y) => {
    const n = a(x + ox, y) * 0.6 + b(x + ox, y) * 0.4, t = clamp01((n - 0.5) * k + 0.5 + bias);
    im.set(x, y, ramp[Math.floor(t * ramp.length)]);
  });
}
/** 环绕写像素（保证细节跨边界无缝） */
const W = (im, x, y, c) => im.set(((Math.round(x) % T) + T) % T, ((Math.round(y) % T) + T) % T, c);

// ───────────────────────── 地面图块 ─────────────────────────
const G = {}, GORDER = [];
const gadd = (name, fn) => { const im = new Img(T, T); fn(im, rng(hs(name))); G[name] = im; GORDER.push(name); };

function grassBase(im) { im.fill('grn2'); const a = pnoise(11, 8), b2 = pnoise(13, 16); im.each((x, y) => { const n = a(x, y) * 0.5 + b2(x, y) * 0.5; if (n > 0.7 && bayer(x, y) < 0.6) im.set(x, y, 'grn3'); else if (n < 0.3 && bayer(x, y) < 0.5) im.set(x, y, 'grn1'); }); }
function blades(im, r, n, cols = ['grn3', 'grn4']) {
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * T), y = Math.floor(r() * T);
    W(im, x, y, cols[0]); W(im, x, y - 1, cols[0]); W(im, x + 1, y - 2, cols[1]); W(im, x - 1, y - 1, 'grn1');
  }
}
gadd('grass0', (im, r) => { grassBase(im); blades(im, r, 7); });
gadd('grass1', (im, r) => { grassBase(im); blades(im, r, 14); for (let i = 0; i < 4; i++) { const x = r() * T, y = r() * T; W(im, x, y, 'grn1'); W(im, x + 1, y, 'grn1'); } });
gadd('grass2', (im, r) => {
  grassBase(im); blades(im, r, 8);
  for (let i = 0; i < 4; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T), c = ['jad4', 'gol4', 'pur4', 'red5'][i]; W(im, x, y, c); W(im, x, y + 1, 'grn4'); }
});
gadd('dirt', (im, r) => {
  tex(im, ['brn2', 'brn3', 'brn3', 'brn3', 'brn3', 'brn4'], 21, { k: 1.3, cells: [8, 16] });
  for (let i = 0; i < 7; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); W(im, x, y, 'brn4'); W(im, x + 1, y, 'brn4'); W(im, x, y + 1, 'brn2'); W(im, x + 1, y + 1, 'brn2'); }
  for (let i = 0; i < 3; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); W(im, x, y, 'gry4'); W(im, x + 1, y, 'gry3'); W(im, x, y + 1, 'brn1'); W(im, x + 1, y + 1, 'brn1'); }
});
// 城砖：16×8 错缝
gadd('stone', (im, r) => {
  const tone = Array.from({ length: 16 }, () => r());
  im.each((x, y) => {
    const row = y >> 3, bx = (x + (row & 1) * 8) % 16, by = y & 7, id = (row * 2 + ((x + (row & 1) * 8) >> 4)) % 16;
    let c = tone[id] < 0.25 ? 'jad0' : 'gry3';
    if (bx === 0 || by === 0) c = 'gry1'; else if (by === 1 || bx === 1) c = tone[id] < 0.25 ? 'jad1' : 'gry4'; else if (by === 7 || bx === 15) c = 'gry2';
    im.set(x, y, c);
  });
  for (let i = 0; i < 5; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); W(im, x, y, 'gry2'); W(im, x + 1, y + 1, 'gry2'); }
});
// 御道：16×16 大方石
gadd('stone2', (im, r) => {
  im.each((x, y) => {
    const bx = x & 15, by = y & 15; let c = 'jad1';
    if (bx === 0 || by === 0) c = 'gry2'; else if (bx === 1 || by === 1) c = 'jad2'; else if (bx === 15 || by === 15) c = 'jad0';
    else if (bayer(x, y) < 0.12) c = 'jad0';
    im.set(x, y, c);
  });
  for (let i = 0; i < 3; i++) { let x = Math.floor(r() * T), y = Math.floor(r() * T); for (let k = 0; k < 4; k++) { W(im, x, y, 'gry2'); x += 1; y += r() < 0.5 ? 1 : 0; } }
});
gadd('plank', (im, r) => {
  const joints = [5, 21, 13, 29];
  im.each((x, y) => {
    const by = y & 7, row = y >> 3; let c = 'brn3';
    if (by === 7) c = 'brn1'; else if (by === 0) c = 'brn4'; else if (by === 6) c = 'brn2';
    if (x === joints[row] && by !== 7) c = 'brn1';
    if ((x === joints[row] + 2 || x === (joints[row] + 30) % T) && by === 3) c = 'brn1';
    im.set(x, y, c);
  });
  for (let i = 0; i < 10; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * 4) * 8 + 2 + Math.floor(r() * 3); W(im, x, y, 'brn2'); W(im, x + 1, y, 'brn2'); W(im, x + 2, y, 'brn2'); }
});
gadd('sand', (im, r) => {
  tex(im, ['brn4', 'brn5', 'brn5', 'brn5', 'brn5'], 31, { k: 1.2, cells: [8, 16] });
  for (let i = 0; i < 5; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); for (let k = 0; k < 5; k++) W(im, x + k, y + (k > 2 ? 1 : 0), 'brn3'); }
  for (let i = 0; i < 6; i++) W(im, r() * T, r() * T, 'jad4');
});
gadd('snow', (im, r) => {
  tex(im, ['blu5', 'jad4', 'jad4', 'jad4', 'jad4'], 41, { k: 1.3 });
  for (let i = 0; i < 6; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); W(im, x, y, 'blu4'); W(im, x + 1, y, 'blu5'); }
  for (let i = 0; i < 5; i++) W(im, r() * T, r() * T, '#ffffff');
});
gadd('rock', (im, r) => {
  tex(im, ['ink4', 'gry1', 'gry1', 'gry1', 'gry2'], 51, { k: 1.3, cells: [8, 16] });
  for (let i = 0; i < 4; i++) { let x = Math.floor(r() * T), y = Math.floor(r() * T); for (let k = 0; k < 5; k++) { W(im, x, y, 'ink3'); x += r() < 0.6 ? 1 : 0; y += r() < 0.6 ? 1 : 0; } }
  for (let i = 0; i < 5; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); W(im, x, y, 'gry3'); W(im, x, y + 1, 'ink4'); }
});
gadd('demon', (im, r) => {
  tex(im, ['red0', 'red0', 'red1', 'red1', 'red1'], 61, { k: 1.2, cells: [8, 16] });
  for (let i = 0; i < 3; i++) { let x = Math.floor(r() * T), y = Math.floor(r() * T); for (let k = 0; k < 6; k++) { W(im, x, y, 'red2'); x += r() < 0.7 ? 1 : 0; y += r() < 0.5 ? 1 : -1; } }
  for (let i = 0; i < 5; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); W(im, x, y, 'ink1'); W(im, x + 1, y, 'ink1'); }
});
// 遗迹石板：不规则大石板 + 裂缝青苔
gadd('ruin', (im, r) => {
  im.each((x, y) => {
    const row = y >> 4, bx = (x + row * 6) % 16, by = y & 15; let c = 'gry2';
    if (bx === 0 || by === 0) c = bayer(x, y) < 0.45 ? 'grn1' : 'ink4'; else if (bx === 1 || by === 1) c = 'gry3'; else if (bx === 15 || by === 15) c = 'gry1';
    else if (bayer(x + 1, y) < 0.14) c = 'gry1';
    im.set(x, y, c);
  });
  for (let i = 0; i < 4; i++) { let x = Math.floor(r() * T), y = Math.floor(r() * T); for (let k = 0; k < 6; k++) { W(im, x, y, 'ink4'); x += r() < 0.5 ? 1 : -1; y += 1; } }
  for (let i = 0; i < 4; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); W(im, x, y, 'grn2'); W(im, x + 1, y, 'grn1'); }
});
for (let f = 0; f < 3; f++) gadd('water' + f, im => {
  tex(im, ['blu1', 'blu2', 'blu2', 'blu2', 'blu2', 'blu3'], 71, { k: 1.4, ox: f * 3 });
  const r = rng(77);
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(r() * T) + f * 2, y = Math.floor(r() * T), len = 3 + Math.floor(r() * 4), ph = Math.floor(r() * 3);
    if ((ph + f) % 3 === 2) continue;
    for (let k = 0; k < len; k++) W(im, x + k, y, k === 1 && (ph + f) % 3 === 0 ? 'blu5' : 'blu4');
  }
});
gadd('cloud', (im, r) => {
  tex(im, ['blu5', 'jad4', 'jad4', 'jad3', 'jad4', 'jad4'], 81, { k: 1.6, cells: [2, 4] });
  for (let i = 0; i < 5; i++) { const x = Math.floor(r() * T), y = Math.floor(r() * T); for (let k = 0; k < 5; k++) W(im, x + k, y - (k === 0 || k === 4 ? 0 : 1), 'blu5'); }
  for (let i = 0; i < 4; i++) W(im, r() * T, r() * T, '#ffffff');
});
gadd('void', (im, r) => {
  tex(im, ['pur0', 'pur1', 'pur1', 'pur1', 'pur1', 'pur2'], 91, { k: 1.3, cells: [4, 8] });
  for (let i = 0; i < 5; i++) W(im, r() * T, r() * T, 'pur3');
  for (let i = 0; i < 2; i++) W(im, r() * T, r() * T, 'tea4');
});
for (let f = 0; f < 2; f++) gadd('star' + f, im => {
  tex(im, ['ink1', 'ink1', 'ink1', 'blu0', 'blu0'], 95, { k: 1.1, cells: [4, 8] });
  const r = rng(99);
  for (let i = 0; i < 11; i++) {
    const x = Math.floor(r() * T), y = Math.floor(r() * T), c = ['jad4', 'gol4', 'blu4', 'jad2', 'pur4'][i % 5], tw = (i + f) % 2 === 0;
    W(im, x, y, tw ? c : 'gry3');
    if (i % 4 === 0 && tw) { W(im, x - 1, y, 'blu2'); W(im, x + 1, y, 'blu2'); W(im, x, y - 1, 'blu2'); W(im, x, y + 1, 'blu2'); }
  }
});
for (let f = 0; f < 2; f++) gadd('lava' + f, im => {
  tex(im, ['red1', 'red2', 'red3', 'red3', 'red4', 'gol4'], 101, { k: 1.8, ox: f * 4 });
  const r = rng(103);
  for (let i = 0; i < 5; i++) { const x = Math.floor(r() * T) + f, y = Math.floor(r() * T); W(im, x, y, 'gol5'); W(im, x + 1, y, 'red5'); }
});
for (let f = 0; f < 2; f++) gadd('blood' + f, im => {
  tex(im, ['red0', 'red1', 'red1', 'red1', 'red2'], 111, { k: 1.5, ox: f * 3 });
  const r = rng(113);
  for (let i = 0; i < 6; i++) { const x = Math.floor(r() * T) + f * 2, y = Math.floor(r() * T); W(im, x, y, 'red3'); W(im, x + 1, y, 'red3'); if (i % 3 === f) W(im, x + 2, y, 'red4'); }
});
gadd('farm', im => {
  im.each((x, y) => { const by = y & 7; im.set(x, y, by === 0 ? 'brn1' : by === 1 ? 'brn3' : by < 5 ? 'brn2' : 'brn1'); });
  for (let y = 2; y < T; y += 8) for (let x = 3; x < T; x += 6) { im.set(x, y, 'grn3'); im.set(x - 1, y - 1, 'grn4'); im.set(x + 1, y - 1, 'grn3'); im.set(x, y + 1, 'grn1'); }
});
gadd('herbfield', im => {
  im.each((x, y) => { const by = y & 7; im.set(x, y, by === 0 ? 'ink3' : by === 1 ? 'brn2' : 'brn1'); });
  for (let y = 3, k = 0; y < T; y += 8) for (let x = 4; x < T; x += 8, k++) {
    im.set(x, y, 'grn3'); im.set(x - 1, y - 1, 'grn4'); im.set(x + 1, y - 1, 'grn4'); im.set(x - 2, y, 'grn2'); im.set(x + 2, y, 'grn2');
    im.set(x, y - 2, k % 3 === 0 ? 'tea5' : k % 3 === 1 ? 'gol4' : 'pur4'); im.set(x, y + 1, 'grn1');
  }
});

// 过渡边缘：基底地形向相邻地块（道路/水面等）伸出的不规则边，绘制在相邻地块之上
const EDGE_BASES = { grass: ['grass0', 'grn0'], sand: ['sand', 'brn2'], snow: ['snow', 'blu3'], rock: ['rock', 'ink2'], demon: ['demon', 'ink0'], cloud: ['cloud', 'blu4'], void: ['void', 'ink0'], star: ['star0', 'ink0'] };
for (const [base, [src, rim]] of Object.entries(EDGE_BASES)) {
  const s = G[src], pn = pnoise(hs(base) & 0xffff, 8), d = i => 2 + Math.floor(pn(i, 3) * 4);
  const mk = (suffix, test) => gadd(`${base}_e${suffix}`, im => im.each((x, y) => { const v = test(x, y); if (v > 0) im.set(x, y, s.get(x, y)); else if (v === 0) im.set(x, y, rim); }));
  // test 返回 >0 内部，0 镶边，<0 透明
  mk('n', (x, y) => d(x) - y); mk('s', (x, y) => d(x + 9) - (31 - y)); mk('w', (x, y) => d(y + 5) - x); mk('e', (x, y) => d(y + 17) - (31 - x));
  const corner = (cx, cy) => (x, y) => { const q = Math.hypot(x - cx, y - cy); return q < 3.6 ? 1 : q < 4.6 ? 0 : -1; };
  mk('nw', corner(-0.5, -0.5)); mk('ne', corner(31.5, -0.5)); mk('sw', corner(-0.5, 31.5)); mk('se', corner(31.5, 31.5));
}

// ───────────────────────── 平铺装饰（不阻挡、画在地面之上） ─────────────────────────
const D = {}, DORDER = [];
const dadd = (name, fn) => { const im = new Img(T, T); fn(im, rng(hs(name))); D[name] = im; DORDER.push(name); };
const dot = (im, x, y, ...cs) => cs.forEach((c, i) => im.set(x + i, y, c));
dadd('tuft', (im, r) => { for (let i = 0; i < 4; i++) { const x = 5 + r() * 22, y = 8 + r() * 20; im.line(x, y, x - 1, y - 4, 'grn3'); im.line(x + 1, y, x + 1, y - 5, 'grn4'); im.line(x + 2, y, x + 4, y - 3, 'grn3'); im.set(x + 1, y + 1, 'grn1'); } });
const flowers = (cols, core) => (im, r) => { for (let i = 0; i < 5; i++) { const x = Math.round(4 + r() * 24), y = Math.round(5 + r() * 22), c = cols[i % cols.length]; im.set(x, y - 1, c); im.set(x - 1, y, c); im.set(x + 1, y, c); im.set(x, y + 1, c); im.set(x, y, core); im.set(x, y + 2, 'grn4'); im.set(x, y + 3, 'grn1'); } };
dadd('flowers_w', flowers(['jad4', 'gol4', 'jad4'], 'gol3'));
dadd('flowers_p', flowers(['pur4', 'red5', 'pur5'], 'gol4'));
dadd('pebbles', (im, r) => { for (let i = 0; i < 4; i++) { const x = Math.round(4 + r() * 22), y = Math.round(5 + r() * 22); im.rect(x, y, 3, 2, 'gry3'); im.set(x, y, 'gry5'); im.set(x + 1, y, 'gry4'); im.rect(x, y + 2, 3, 1, 'ink3'); } });
dadd('mushroom', (im, r) => { for (let i = 0; i < 3; i++) { const x = Math.round(6 + r() * 20), y = Math.round(8 + r() * 18); im.rect(x - 2, y, 5, 2, 'red3'); im.rect(x - 1, y - 1, 3, 1, 'red4'); im.set(x - 1, y, 'jad4'); im.set(x + 1, y - 1, 'jad4'); im.rect(x, y + 2, 1, 2, 'jad3'); im.set(x - 2, y + 2, 'ink3'); } });
dadd('leaves', (im, r) => { for (let i = 0; i < 7; i++) { const x = Math.round(3 + r() * 26), y = Math.round(3 + r() * 26), c = ['red4', 'gol3', 'brn3', 'red3'][i % 4]; im.set(x, y, c); im.set(x + 1, y, c); im.set(x + 1, y + 1, 'brn2'); } });
dadd('petals', (im, r) => { for (let i = 0; i < 9; i++) { const x = Math.round(3 + r() * 26), y = Math.round(3 + r() * 26); im.set(x, y, i % 3 ? 'red5' : 'sk3'); if (i % 2) im.set(x + 1, y, 'sk4'); } });
dadd('bones', im => {
  im.line(8, 20, 18, 14, 'jad3'); im.line(8, 21, 18, 15, 'jad1'); dot(im, 6, 19, 'jad4', 'jad4'); dot(im, 18, 12, 'jad4', 'jad4'); dot(im, 7, 22, 'jad3'); dot(im, 20, 14, 'jad3');
  for (let i = 0; i < 4; i++) { im.line(20 + i * 2, 20, 21 + i * 2, 25, 'jad3'); im.set(20 + i * 2, 26, 'jad1'); } im.line(19, 19, 27, 19, 'jad4'); im.line(19, 20, 27, 20, 'ink3');
});
dadd('skull', im => {
  im.ellipse(15, 15, 4.4, 4, 'jad3'); im.rect(13, 18, 5, 3, 'jad3'); im.rect(12, 12, 3, 2, 'jad4'); dot(im, 13, 15, 'ink1', 'ink1'); dot(im, 16, 15, 'ink1', 'ink1'); im.set(15, 17, 'ink2');
  dot(im, 13, 20, 'ink3', 'jad4', 'ink3', 'jad4', 'ink3'); outline(im, 'ink0'); im.line(20, 22, 26, 20, 'jad2'); im.set(27, 19, 'jad4'); im.set(19, 23, 'jad4');
});
dadd('crack', (im, r) => { let x = 6, y = 6; for (let k = 0; k < 22; k++) { im.set(x, y, 'ink2'); if (k % 7 === 3) { im.set(x + 1, y - 1, 'ink2'); im.set(x + 2, y - 2, 'ink3'); } x += r() < 0.75 ? 1 : 0; y += r() < 0.6 ? 1 : 0; } });
dadd('rune_mark', im => {
  im.rect(11, 11, 10, 1, 'tea3'); im.rect(11, 20, 10, 1, 'tea3'); im.rect(11, 11, 1, 10, 'tea3'); im.rect(20, 11, 1, 10, 'tea3');
  im.line(13, 13, 18, 18, 'tea4'); im.line(18, 13, 13, 18, 'tea4'); im.set(15, 15, 'tea5'); im.set(16, 16, 'tea5'); im.set(9, 15, 'tea2'); im.set(22, 16, 'tea2'); im.set(15, 9, 'tea2'); im.set(16, 22, 'tea2');
});
dadd('moss', (im, r) => { for (let i = 0; i < 16; i++) { const x = Math.round(8 + r() * 14 + r() * 4), y = Math.round(9 + r() * 14); im.set(x, y, i % 3 ? 'grn2' : 'grn3'); im.set(x + 1, y, 'grn1'); } });
dadd('shell', im => {
  im.ellipse(10, 20, 3, 2.4, 'sk3'); im.set(9, 19, 'sk4'); im.line(8, 21, 12, 21, 'sk1'); im.set(10, 23, 'brn3');
  im.ellipse(22, 11, 2.5, 2, 'jad3'); im.set(21, 10, 'jad4'); im.line(21, 13, 23, 13, 'jad1'); dot(im, 17, 25, 'red5', 'red4'); im.set(18, 24, 'red5'); im.set(17, 26, 'red3');
});
dadd('blood', (im, r) => { im.ellipse(15, 17, 6, 3.4, 'red1'); im.ellipse(13, 16, 3, 1.6, 'red2'); for (let i = 0; i < 6; i++) im.set(6 + r() * 20, 9 + r() * 16, 'red1'); im.set(12, 15, 'red3'); });
dadd('embers', (im, r) => { let x = 5, y = 20; for (let k = 0; k < 20; k++) { im.set(x, y, k % 5 === 2 ? 'gol4' : 'red4'); im.set(x, y + 1, 'red1'); x += 1; y += r() < 0.4 ? -1 : r() < 0.5 ? 1 : 0; } });
dadd('stardust', (im, r) => { for (let i = 0; i < 8; i++) { const x = Math.round(3 + r() * 26), y = Math.round(3 + r() * 26); im.set(x, y, ['blu5', 'pur4', 'gol4', 'tea5'][i % 4]); if (i % 3 === 0) { im.set(x - 1, y, 'blu3'); im.set(x + 1, y, 'blu3'); } } });
dadd('lily', im => {
  im.ellipse(11, 19, 5, 3, 'grn3'); im.ellipse(10, 18, 3, 1.4, 'grn4'); im.line(11, 19, 15, 21, 'blu2'); im.ellipse(22, 12, 4, 2.4, 'grn2'); im.ellipse(21, 11, 2, 1, 'grn3');
  im.set(22, 10, 'sk4'); im.set(21, 11, 'red5'); im.set(23, 11, 'red5'); im.set(22, 11, 'gol4'); im.set(22, 9, 'red5'); im.ellipse(11, 22.5, 5, 0.6, 'blu1');
});
dadd('reed', (im, r) => { for (let i = 0; i < 5; i++) { const x = Math.round(6 + i * 5 + r() * 2), y = 27 - Math.round(r() * 4), h = 10 + Math.round(r() * 8); im.line(x, y, x + (i % 2 ? 1 : -1), y - h, 'grn3'); im.rect(x + (i % 2 ? 1 : -1), y - h - 2, 1, 3, 'brn3'); im.set(x, y + 1, 'blu1'); } });
dadd('stepping', im => { for (const [x, y, w] of [[6, 5, 8], [16, 13, 9], [7, 22, 9]]) { im.ellipse(x + w / 2, y + 2, w / 2, 2.4, 'gry3'); im.ellipse(x + w / 2 - 1, y + 1.4, w / 2 - 1.6, 1, 'gry4'); im.ellipse(x + w / 2, y + 4.6, w / 2, 0.6, 'ink3'); } });
dadd('sword_broken', im => {
  im.line(13, 8, 17, 23, 'jad1', 2); im.line(13, 8, 16, 21, 'jad3'); im.line(10, 12, 18, 10, 'gol2'); im.line(12, 5, 13, 8, 'brn2'); im.set(12, 4, 'gol3');
  im.ellipse(17, 24, 4, 1.4, 'ink3'); im.set(22, 20, 'gry3'); im.set(23, 21, 'gry2'); im.line(22, 14, 26, 24, 'brn2'); im.set(26, 25, 'gry4');
});
dadd('snowdrift', im => { im.ellipse(14, 18, 9, 4, 'jad4'); im.ellipse(20, 15, 6, 3, 'jad4'); im.ellipse(15, 21, 9, 1.2, 'blu4'); im.set(10, 16, '#ffffff'); im.set(19, 13, '#ffffff'); });
dadd('glowmoss', (im, r) => { for (let i = 0; i < 10; i++) { const x = Math.round(6 + r() * 20), y = Math.round(6 + r() * 20); im.set(x, y, i % 3 ? 'tea3' : 'tea5'); im.set(x + 1, y + 1, 'tea1'); } });
dadd('rails', im => {
  for (let y = 1; y < T; y += 6) { im.rect(8, y, 16, 2, 'brn2'); im.rect(8, y + 2, 16, 1, 'brn0'); }
  im.rect(11, 0, 2, T, 'gry4'); im.rect(13, 0, 1, T, 'gry1'); im.rect(19, 0, 2, T, 'gry4'); im.rect(21, 0, 1, T, 'gry1');
});
dadd('cloudwisp', im => { im.ellipse(12, 17, 8, 3, 'jad4'); im.ellipse(19, 14, 6, 3, 'jad4'); im.ellipse(14, 20, 9, 1, 'blu5'); im.set(9, 15, '#ffffff'); im.set(18, 12, '#ffffff'); });

// ───────────────────────── 输出 ─────────────────────────
function blit(dst, src, ox, oy) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const i = (y * src.w + x) * 4; if (!src.d[i + 3]) continue;
    const j = ((oy + y) * dst.w + ox + x) * 4; dst.d[j] = src.d[i]; dst.d[j + 1] = src.d[i + 1]; dst.d[j + 2] = src.d[i + 2]; dst.d[j + 3] = src.d[i + 3];
  }
}
const writeJson = (file, obj) => fs.writeFileSync(file, JSON.stringify(obj));
async function gridSheet(file, order, map, cols, extra = {}) {
  const rows = Math.ceil(order.length / cols), sheet = new Img(cols * T, rows * T), tiles = {};
  order.forEach((n, i) => { blit(sheet, map[n], (i % cols) * T, Math.floor(i / cols) * T); tiles[n] = i; });
  await sheet.save(file + '.png'); writeJson(file + '.json', { frameW: T, frameH: T, cols, tiles, ...extra });
}
/** 货架式打包不同尺寸的精灵 */
async function atlas(file, list, width = 512) {
  const sorted = [...list].sort((a, b) => b.img.h - a.img.h || b.img.w - a.img.w);
  let x = 0, y = 0, rowH = 0; const pos = [];
  for (const s of sorted) { if (x + s.img.w > width) { x = 0; y += rowH; rowH = 0; } pos.push([s, x, y]); x += s.img.w; rowH = Math.max(rowH, s.img.h); }
  const sheet = new Img(width, y + rowH), sprites = {};
  for (const [s, px, py] of pos) { blit(sheet, s.img, px, py); sprites[s.name] = { x: px, y: py, w: s.img.w, h: s.img.h, ...s.meta }; }
  const ordered = {}; for (const s of list) ordered[s.name] = sprites[s.name];
  await sheet.save(file + '.png'); writeJson(file + '.json', { sprites: ordered });
}

fs.mkdirSync(OUT_T, { recursive: true }); fs.mkdirSync(OUT_B, { recursive: true });
const ANIM = { water0: ['water0', 'water1', 'water2'], star0: ['star0', 'star1'], lava0: ['lava0', 'lava1'], blood0: ['blood0', 'blood1'] };
await gridSheet(path.join(OUT_T, 'tiles_ground'), GORDER, G, 16, { anims2: ANIM, edgeBases: Object.keys(EDGE_BASES) });
await gridSheet(path.join(OUT_T, 'tiles_decor'), DORDER, D, 8);
/** 精灵最上方非透明行（用于名称标签定位） */
const topOf = (im, x0 = 0, w = im.w) => { for (let y = 0; y < im.h; y++) for (let x = x0; x < x0 + w; x++) if (im.d[(y * im.w + x) * 4 + 3] > 200) return y; return 0; };
const props = drawProps();
for (const p of props) p.meta.top = topOf(p.img);
await atlas(path.join(OUT_T, 'tiles_props'), props);
const blds = drawBuildings();
for (const b of blds) b.meta.top = topOf(b.img, 0, b.meta.frameW ?? b.img.w);
for (const f of fs.readdirSync(OUT_B)) if (f.startsWith('bld_')) fs.unlinkSync(path.join(OUT_B, f));
for (const b of blds) { await b.img.save(path.join(OUT_B, b.name + '.png')); writeJson(path.join(OUT_B, b.name + '.json'), b.meta); }
console.log(`图块：地面 ${GORDER.length}，装饰 ${DORDER.length}，物件 ${props.length}，建筑 ${blds.length}`);
