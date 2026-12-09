// 可探索像素世界地图：八层世界各一张俯视大地图（480×624），地形由该层各地点的位置与类型驱动。
// 另生成地图节点图标（24×24）。固定种子、幂等。
// 用法：node scripts/generate-assets/worldmap.mjs [--preview] [--only=0,1]
//   --preview 额外输出放大预览到 /tmp/claude-0/s/264156727782/scratchpad/worldmap/
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Img, rng, bayer, dith, noise2, outline } from '../pixel/lib.mjs';

const W = 480, H = 624, MX = 20, MY = 24;
const OUT_MAP = 'public/assets/maps', OUT_UI = 'public/assets/ui';
const PREVIEW_DIR = '/tmp/claude-0/s/264156727782/scratchpad/worldmap';
const ARGS = process.argv.slice(2);
const PREVIEW = ARGS.includes('--preview');
const ONLY = (ARGS.find(a => a.startsWith('--only=')) || '').slice(7);
const ONLY_SET = ONLY ? new Set(ONLY.split(',').map(Number)) : null;

// ───────────────────────── 读取地点数据（解析 regions.ts，避免依赖 TS 运行时） ─────────────────────────
function loadRegions() {
  const src = fs.readFileSync('src/data/regions.ts', 'utf8');
  const head = /^\s*r\('(\w+)',\s*(\d+),\s*'([^']+)',\s*'(\w+)',\s*([\d.]+),\s*([\d.]+),\s*[\d.]+,\s*\d+,\s*\[[^\]]*\],\s*\[((?:\[[^\]]*\],?\s*)*)\]/;
  const list = [];
  for (const line of src.split('\n')) {
    const m = head.exec(line);
    if (!m) continue;
    const links = [...m[7].matchAll(/\['(\w+)',\s*(\d+)\]/g)].map(k => k[1]);
    list.push({ id: m[1], world: +m[2], name: m[3], type: m[4], x: +m[5], y: +m[6], links, hidden: /hidden:\s*true/.test(line) });
  }
  const map = Object.fromEntries(list.map(r => [r.id, r]));
  // 补全双向连接
  for (const r of list) for (const to of r.links) if (map[to] && !map[to].links.includes(r.id)) map[to].links.push(r.id);
  for (const r of list) { r.px = Math.round(MX + r.x / 100 * (W - 2 * MX)); r.py = Math.round(MY + r.y / 100 * (H - 2 * MY)); }
  if (list.length < 50) throw new Error('regions.ts 解析失败：只得到 ' + list.length + ' 个地点');
  return list;
}
const REGIONS = loadRegions();

// ───────────────────────── 小工具 ─────────────────────────
function hash(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 循环色带抖动：t 任意实数，按小数部分在环形色阶中取色 */
function cyc(ramp, t, x, y) {
  const f = (t - Math.floor(t)) * ramp.length, k = Math.floor(f), r = f - k;
  return ramp[(k + (r > bayer(x, y) ? 1 : 0)) % ramp.length];
}
/** 字符画图章：以底边中心为锚点 */
function stamp(img, pat, x, y, map) {
  const h = pat.length, w = pat[0].length, ox = x - (w >> 1), oy = y - h + 1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const ch = pat[j][i];
    if (ch !== '.' && map[ch]) img.set(ox + i, oy + j, map[ch]);
  }
}
/** 两遍倒角距离场：到 mask=1 像素的近似距离 */
function distField(mask) {
  const d = new Float32Array(W * H).fill(1e6);
  for (let i = 0; i < W * H; i++) if (mask[i]) d[i] = 0;
  const A = 1, B = 1.4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + A);
    if (y > 0) { v = Math.min(v, d[i - W] + A); if (x > 0) v = Math.min(v, d[i - W - 1] + B); if (x < W - 1) v = Math.min(v, d[i - W + 1] + B); }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let v = d[i];
    if (x < W - 1) v = Math.min(v, d[i + 1] + A);
    if (y < H - 1) { v = Math.min(v, d[i + W] + A); if (x < W - 1) v = Math.min(v, d[i + W + 1] + B); if (x > 0) v = Math.min(v, d[i + W - 1] + B); }
    d[i] = v;
  }
  return d;
}
function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy || 1;
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / L);
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}

// ───────────────────────── 群系 ─────────────────────────
const BIOMES = ['plain', 'farm', 'forest', 'mount', 'hill', 'snow', 'desert', 'sect', 'mine', 'battle', 'cave', 'tomb', 'ruin', 'demon', 'isle', 'forbid', 'rift', 'star', 'road', 'crystal', 'source', 'none'];
const B = Object.fromEntries(BIOMES.map((b, i) => [b, i]));
const TYPE_BIOME = { town: 'farm', city: 'farm', sect: 'sect', mountain: 'mount', forest: 'forest', mine: 'mine', battlefield: 'battle', cave: 'cave', ruin: 'ruin', demon: 'demon', island: 'isle', forbidden: 'forbid', rift: 'rift', star: 'star', tomb: 'tomb', road: 'road' };
/** 地点类型的影响半径（像素） */
const TYPE_R = { town: 36, city: 46, sect: 38, mountain: 46, forest: 54, mine: 34, battlefield: 46, cave: 30, ruin: 34, demon: 48, island: 54, forbidden: 50, rift: 32, star: 60, tomb: 36, road: 24 };
/** 覆盖型群系：无视海陆直接绘制 */
const OVERRIDE = new Set([B.forbid, B.rift, B.star, B.source]);
/** 不提供陆地的地点类型 */
const NO_LAND = new Set(['island', 'forbidden', 'rift', 'star']);

// ───────────────────────── 各层世界主题 ─────────────────────────
const DEF_C = {
  grass: ['grn2', 'grn3'], tuft: 'grn4', flower: 'gol4',
  tree: ['grn0', 'grn1', 'grn2', 'grn3'], trunk: 'brn1', floor: 'grn1',
  mt: ['brn1', 'brn2', 'brn3', 'brn4'], mtAlt: ['ink4', 'gry2', 'gry3', 'gry4'], mtGround: ['grn2', 'brn3'],
  snow: ['blu4', 'jad3', 'jad4'], sand: ['brn3', 'brn4', 'brn5'],
  beach: ['brn4', 'brn5'], rim: 'grn1', skirt: ['brn2', 'brn1', 'ink3', 'ink1'],
  water: ['tea3', 'blu3', 'blu3', 'blu2', 'blu2', 'blu1'], wave: 'blu4', foam: 'jad4',
  road: ['brn4', 'brn5'], bridge: ['brn2', 'brn5'], lane: 'blu5',
  shimmer: '#cfe6ff',
};
const THEMES = [
  { // 0 凡人界：朴素的土绿色大陆
    mode: 'continent', sea: 'water', landBase: 0.68, rivers: 2, lakes: 1, snowline: 0.13, desert: [0.8, 0.26, 70],
    forestAt: 0.6, mountAt: 0.66, mtSize: [5, 8], steep: 1, c: {},
  },
  { // 1 修真界：草木丰茂、山势雄伟
    mode: 'continent', sea: 'water', landBase: 0.72, rivers: 3, lakes: 2, snowline: 0.17, desert: [0.82, 0.3, 62],
    forestAt: 0.55, mountAt: 0.62, mtSize: [7, 12], steep: 1.25,
    c: { grass: ['grn3', 'grn4'], tuft: 'grn5', mt: ['ink4', 'gry2', 'gry3', 'gry4'], mtAlt: ['tea0', 'tea1', 'tea2', 'tea3'], mtGround: ['grn2', 'grn3'], tree: ['grn0', 'grn1', 'grn2', 'grn4'] },
  },
  { // 2 灵界：紫青色的神秘浮岛群
    mode: 'isles', sea: 'cloud', isleR: 76, free: 0.7, lakes: 1, rivers: 0,
    bg: ['plain', 'forest', 'plain', 'crystal', 'forest', 'mount'],
    mtSize: [7, 11], steep: 1.3,
    c: {
      grass: ['tea2', 'tea3'], tuft: 'tea4', flower: 'pur5', tree: ['pur0', 'pur1', 'pur2', 'pur3'], trunk: 'ink3', floor: 'pur1',
      mt: ['pur0', 'pur1', 'pur2', 'pur3'], mtGround: ['tea2', 'pur2'], rim: 'tea1', skirt: ['pur2', 'pur1', 'pur0', 'ink1'],
      cloud: ['pur0', 'pur1', 'blu1', 'pur2'], puff: ['pur3', 'pur2'], water: ['tea4', 'tea3', 'tea3', 'tea2'], wave: 'tea5',
      road: ['pur3', 'pur5'], lane: 'pur4', shimmer: '#e2d2ff', crystalC: ['tea2', 'tea4', 'tea5'],
    },
  },
  { // 3 仙界：金色云海与悬浮仙山
    mode: 'isles', sea: 'cloud', isleR: 70, free: 0.72, lakes: 1, rivers: 0,
    bg: ['plain', 'mount', 'forest', 'plain', 'mount', 'hill'],
    mtSize: [8, 13], steep: 1.45,
    c: {
      grass: ['grn3', 'grn4'], tuft: 'grn5', flower: 'red5', tree: ['grn0', 'grn1', 'grn3', 'gol4'], floor: 'grn2',
      mt: ['tea0', 'tea1', 'tea2', 'tea3'], mtGround: ['grn3', 'tea2'], rim: 'grn2', skirt: ['brn3', 'brn2', 'brn1', 'gol1'],
      cloud: ['gol3', 'gol4', 'gol4', 'gol5'], puff: ['jad4', 'gol5'], puffShade: 'gol3', water: ['tea5', 'tea4', 'tea4', 'tea3'], wave: 'jad4',
      road: ['gol4', 'gol5'], lane: 'gol5', shimmer: '#fff6d8',
    },
  },
  { // 4 神域：淡金白色的晶质法则山川
    mode: 'continent', sea: 'cloud', landBase: 0.6, rivers: 1, lakes: 1, snowline: 0, desert: null,
    forestAt: 0.62, mountAt: 0.6, mtSize: [8, 13], steep: 1.6, bgMount: 'crystal',
    c: {
      grass: ['gol4', 'gol5'], tuft: 'jad4', flower: 'tea4', tree: ['gol1', 'gol2', 'gol3', 'jad4'], trunk: 'gol1', floor: 'gol3',
      mt: ['gol2', 'gol3', 'jad3', 'jad4'], mtGround: ['gol4', 'jad3'], rim: 'gol3', beach: ['gol3', 'gol4'],
      skirt: ['gol3', 'gol2', 'gol1', 'gol0'],
      cloud: ['blu3', 'blu3', 'blu4', 'blu4'], puff: ['jad4', 'blu5'], water: ['tea5', 'tea4', 'blu4', 'blu4'], wave: 'jad4',
      road: ['jad3', 'jad4'], bridge: ['gol2', 'jad4'], lane: 'jad4', shimmer: '#fbf8ef', crystalC: ['blu3', 'blu5', 'jad4'],
    },
  },
  { // 5 混沌界：紫红混沌海中的秩序孤岛
    mode: 'isles', sea: 'chaos', isleR: 58, free: 0.73, lakes: 0, rivers: 0, swirl: 'hundunhai',
    bg: ['ruin', 'crystal', 'mount', 'ruin'], typeBiome: { rift: 'none' },
    mtSize: [6, 10], steep: 1.3,
    c: {
      grass: ['jad0', 'jad1'], tuft: 'tea4', flower: 'tea5', tree: ['tea0', 'tea1', 'tea2', 'tea4'], trunk: 'ink3', floor: 'tea1',
      mt: ['ink3', 'gry2', 'gry3', 'gry4'], mtGround: ['jad0', 'gry2'], rim: 'tea4', skirt: ['gry2', 'gry1', 'ink3', 'ink1'],
      road: ['tea3', 'tea5'], lane: 'tea4', shimmer: '#e2d2ff', crystalC: ['tea2', 'tea4', 'tea5'],
    },
  },
  { // 6 诸天万界：星海、古路与世界碎片
    mode: 'isles', sea: 'stars', isleR: 52, free: 0.7, lakes: 0, rivers: 0, grandRoad: true,
    bg: ['plain', 'desert', 'snow', 'forest', 'demon', 'mount', 'crystal', 'ruin'],
    mtSize: [6, 10], steep: 1.2,
    c: { rim: 'ink4', skirt: ['gry2', 'gry1', 'ink3', 'ink1'], road: ['jad1', 'jad3'], lane: 'gol4', shimmer: '#fff6d8', crystalC: ['blu2', 'blu4', 'blu5'] },
  },
  { // 7 原初之地：发光的原初之海
    mode: 'isles', sea: 'lumin', isleR: 44, free: 0.7, lakes: 0, rivers: 0, swirl: 'daoyuan',
    bg: ['crystal', 'plain', 'crystal'], typeBiome: { rift: 'none', forbidden: 'source' },
    mtSize: [6, 10], steep: 1.5,
    c: {
      grass: ['gol4', 'gol5'], tuft: 'jad4', flower: 'pur4', tree: ['gol2', 'gol3', 'jad3', 'jad4'], trunk: 'gol2', floor: 'gol3',
      rim: 'gol3', skirt: ['gol3', 'gol2', 'blu2', 'blu1'], road: ['jad4', 'gol5'], lane: 'gol5', shimmer: '#ffffff',
      crystalC: ['pur3', 'pur5', 'jad4'],
    },
  },
];

// ───────────────────────── 图章（小树、山峰、房屋……） ─────────────────────────
const PAT = {
  tree: ['.lll.', 'lmmmd', 'mmmdd', '.ddo.', '..t..'],
  bush: ['.lm.', 'lmmd', '.dd.'],
  pine: ['..l..', '.lmd.', '.lmd.', 'lmmdd', '..t..'],
  bigtree: ['..lll..', '.lmmmd.', 'lmmmmdd', 'lmmmddd', '.mdddo.', '...t...', '...t...'],
  house: ['.rrr.', 'rrrRR', 'wwwWW', 'wdwWW'],
  hall: ['..rrrr..', '.rrrrRR.', 'rrrrrRRR', '.wwwwWW.', '.wdwwWW.'],
  pagoda: ['...g...', '..rrR..', '.rrrRR.', '..wwW..', '.rrrRR.', 'rrrrRRR', '.wdwWW.'],
  tower: ['.g.', 'rrR', 'wwW', 'rrR', 'wwW', 'wdW'],
  boulder: ['.hh.', 'hmmd', 'mmdd'],
  rock: ['hm', 'md'],
  crystal: ['.h.', 'hcd', 'hcd', '.d.'],
  crystal2: ['.h...', 'hcd.h', 'hcdhc', 'hcdhd', '.d.d.'],
  sword: ['s...', '.s..', '..sb', '..b.'],
  sword2: ['..s', '..s', '.bb', '..b'],
  bone: ['b..b', '.bb.', 'b..b'],
  skull: ['.bbb.', 'bkbkb', '.bbb.', '.b.b.'],
  column: ['hd', 'hd', 'hd', 'hd', 'hd', 'mm'],
  column2: ['h.', 'hd', 'hd', 'hd', 'mm'],
  fallen: ['hhhhh.', 'dddddm'],
  arch: ['hhhhhhh', 'hd...hd', 'hd...hd', 'hd...hd', 'mm...mm'],
  stele: ['.h.', 'hmd', 'hmd', 'hmd', 'ooo'],
  stele2: ['.hh.', 'hmmd', 'hgmd', 'hmmd', 'hgmd', 'oooo'],
  dead: ['o.o..', '.oo.o', '..oo.', '..o..', '..o..'],
  spike: ['..h..', '..hd.', '.hmd.', '.hmdd', 'hmmdd'],
  palm: ['l.l.l', '.lml.', '..t..', '..t..'],
  wave: ['.ww.', 'w..w'],
  wave2: ['.ww...', 'w..ww.'],
  puff: ['..hhh...hh..', '.hhhhh.hhhh.', 'hhhhhhhhhhhh', '.ssssssssss.'],
  puff2: ['.hhh..', 'hhhhh.', 'hhhhhh', '.ssss.'],
  puff3: ['...hhhh.....hhh...', '.hhhhhhhh.hhhhhhh.', 'hhhhhhhhhhhhhhhhhh', 'hhhhhhhhhhhhhhhhhh', '.ssssssssssssssss.'],
  tuft: ['g.g', '.g.'],
  dune: ['.hhhh..', 'h....ss'],
  wisp: ['.pp...', 'p..pp.', '....pp'],
  eyes: ['r.r'],
  plus: ['.s.', 'sws', '.s.'],
  glint: ['..s..', '..s..', 'sswss', '..s..', '..s..'],
  shard: ['.h.', 'hcd', '.d.'],
  cave: ['.hhhh.', 'hmkkmd', 'mkkkkd', 'mkkkkd'],
  gate: ['g.....g', 'ggggggg', '.h...d.', 'ggggggg', '.h...d.', '.h...d.', '.h...d.'],
  boat: ['..w..', '.ww..', 'bbbbb', '.bbb.'],
};

/** 山峰：峰顶在 (x, y-s)，底边在 y；c=[描边, 暗面, 亮面, 高光]；snow 为雪线比例 */
function gMount(img, x, y, s, c, steep, snow, snowC, seed) {
  const hgt = Math.round(s * steep);
  const ph = hash(seed, 7, 3) * 6;
  for (let r = 0; r <= hgt; r++) {
    const yy = y - hgt + r, half = Math.round(r / steep);
    const ridge = Math.round(Math.sin(r * 0.8 + ph) * half * 0.22 - half * 0.18);
    for (let dx = -half; dx <= half; dx++) {
      let col = dx <= ridge ? c[2] : c[1];
      if (dx <= ridge && dx === -half && r > 1) col = c[3];
      if (dx > ridge && dx <= ridge + 2 && ((r + dx) & 1)) col = c[2];
      if (dx > ridge && r > hgt * 0.6 && ((dx + r * 2) % 4 === 0)) col = c[0];
      const sl = hgt * snow + (((dx + 64) % 3 === 0) ? 1 : 0) + (((dx + 64) % 5 === 0) ? 1 : 0);
      if (snow > 0 && r < sl) col = dx <= ridge ? snowC[2] : snowC[0];
      img.set(x + dx, yy, col);
    }
    img.set(x - half - 1, yy, 'ink0');
    img.set(x + half + 1, yy, 'ink0');
  }
  img.set(x, y - hgt - 1, 'ink0');
}
/** 晶体山：多棱面尖峰 */
function gCrystalMt(img, x, y, s, c, seed) {
  const n = 2 + Math.floor(hash(seed, 1, 9) * 2);
  for (let k = 0; k < n; k++) {
    const ox = Math.round((k - (n - 1) / 2) * s * 0.7), hh = Math.round(s * (1.1 + hash(seed, k, 5) * 0.9)), half = Math.max(2, Math.round(s * 0.32));
    const lean = Math.round((hash(seed, k, 8) - 0.5) * 3);
    for (let r = 0; r <= hh; r++) {
      const t = r / hh, hw = Math.round(half * Math.min(1, t * 2.4)), cx = x + ox + Math.round(lean * (1 - t));
      for (let dx = -hw; dx <= hw; dx++) img.set(cx + dx, y - hh + r, dx < -hw * 0.3 ? c[2] : dx <= hw * 0.3 ? c[1] : c[0]);
      img.set(cx - hw - 1, y - hh + r, 'ink0'); img.set(cx + hw + 1, y - hh + r, 'ink0');
    }
    img.set(x + ox + lean, y - hh - 1, 'ink0');
  }
}
function gHill(img, x, y, c, w = 5) {
  for (let dx = -w; dx <= w; dx++) {
    const hh = Math.round(Math.sqrt(1 - (dx * dx) / ((w + 0.5) * (w + 0.5))) * (w * 0.7));
    for (let j = 0; j <= hh; j++) img.set(x + dx, y - j, j === hh ? (dx < w * 0.3 ? c[3] : c[2]) : dx > w * 0.2 ? c[1] : c[2]);
    img.set(x + dx, y - hh - 1, 'ink0');
  }
  img.set(x - w - 1, y, 'ink0'); img.set(x + w + 1, y, 'ink0');
}
function gField(img, x, y, seed) {
  const w = 8 + Math.floor(hash(seed, 2, 1) * 6), h = 5 + Math.floor(hash(seed, 3, 1) * 4);
  const kind = hash(seed, 4, 1), a = kind < 0.4 ? 'gol3' : kind < 0.75 ? 'grn4' : 'brn3', b = kind < 0.4 ? 'gol4' : kind < 0.75 ? 'grn3' : 'brn4';
  const vert = hash(seed, 5, 1) < 0.5;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const edge = i === 0 || j === 0 || i === w - 1 || j === h - 1;
    img.set(x - (w >> 1) + i, y - h + 1 + j, edge ? 'grn1' : ((vert ? i : j) & 1) ? a : b);
  }
}
function gCrater(img, x, y, seed) {
  const rx = 3 + Math.floor(hash(seed, 1, 2) * 4), ry = Math.max(2, Math.round(rx * 0.55));
  for (let j = -ry - 1; j <= ry + 1; j++) for (let i = -rx - 1; i <= rx + 1; i++) {
    const d = (i * i) / (rx * rx) + (j * j) / (ry * ry);
    if (d <= 0.6) img.set(x + i, y + j, j < 0 ? 'brn1' : 'brn2');
    else if (d <= 1.25) img.set(x + i, y + j, j < 0 ? 'brn5' : 'brn2');
  }
}
function gLava(img, x, y, seed) {
  let cx = x, cy = y; const n = 6 + Math.floor(hash(seed, 1, 4) * 10); let dir = hash(seed, 2, 4) * 6.28;
  for (let k = 0; k < n; k++) {
    img.set(cx, cy, k % 4 === 1 ? 'gol4' : k % 3 === 0 ? 'red5' : 'red4');
    if (hash(seed, k, 6) < 0.25) img.set(cx + 1, cy, 'red3');
    dir += (hash(seed, k, 5) - 0.5) * 1.6;
    cx += Math.round(Math.cos(dir)); cy += Math.round(Math.sin(dir) * 0.8);
  }
}
/** 虚空裂缝：锯齿状的黑色裂口，边缘发亮 */
function gTear(img, x, y, len, edge, core = 'ink0') {
  let cx = x;
  for (let j = -len; j <= len; j++) {
    const t = 1 - Math.abs(j) / len, hw = Math.round(t * 4 + (hash(j, len, 5) < 0.4 ? 1 : 0));
    cx += Math.round((hash(j, x, 3) - 0.5) * 2.4);
    for (let i = -hw - 1; i <= hw + 1; i++) img.set(cx + i, y + j, Math.abs(i) > hw ? edge[1] : Math.abs(i) === hw ? edge[0] : core);
    if (hash(j, y, 9) < 0.3) img.set(cx + (hash(j, 1, 1) < 0.5 ? -hw - 3 : hw + 3), y + j, edge[0]);
  }
}

// ───────────────────────── 生成一层世界 ─────────────────────────
function genWorld(wi) {
  const T = THEMES[wi], C = { ...DEF_C, ...T.c };
  const regs = REGIONS.filter(r => r.world === wi).map(r => ({ ...r, biome: B[(T.typeBiome && T.typeBiome[r.type]) || TYPE_BIOME[r.type]], R: TYPE_R[r.type] }));
  const byId = Object.fromEntries(regs.map(r => [r.id, r]));
  const nLand = noise2(1100 + wi * 31), nWx = noise2(1200 + wi * 31), nWy = noise2(1300 + wi * 31);
  const nMoist = noise2(1400 + wi * 31), nHigh = noise2(1500 + wi * 31), nDet = noise2(1600 + wi * 31), nIsl = noise2(1700 + wi * 31);
  const N = W * H;
  const land = new Uint8Array(N), biome = new Uint8Array(N), owner = new Int8Array(N).fill(-1), block = new Uint8Array(N);
  const links = [];
  for (const r of regs) for (const to of r.links) if (byId[to] && r.id < to) links.push([r, byId[to]]);
  const swirl = (T.swirl && byId[T.swirl]) || { px: W / 2, py: H / 2 };

  // 1) 地点归属 + 海陆
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const wx = x + (nWx(x / 42, y / 42) - 0.5) * 44, wy = y + (nWy(x / 42, y / 42) - 0.5) * 44;
    let best = 9, bi = -1, v = -1, carve = 1;
    for (let k = 0; k < regs.length; k++) {
      const r = regs[k], d = Math.hypot(wx - r.px, wy - r.py), sc = d / r.R + (bayer(x, y) - 0.5) * 0.12;
      if (sc < best) { best = sc; bi = k; }
      if (!NO_LAND.has(r.type)) {
        const dd = Math.hypot(x - r.px, y - r.py) * 0.5 + d * 0.5;
        v = Math.max(v, T.mode === 'continent' ? 1.05 - dd / 70 * 0.55 : 1 - dd / (2 * T.isleR) + (r.type === 'road' ? -0.12 : 0));
      } else if (r.type === 'island') {
        carve = Math.min(carve, 0.2 + d / 90);
      }
    }
    if (T.mode === 'continent') {
      const e = Math.max(Math.abs(x - W / 2) / (W / 2), Math.abs(y - H / 2) / (H / 2));
      const base = T.landBase + (nLand(x / 105, y / 105) - 0.5) * 1.0 - e * e * e * 0.85;
      v = Math.max(v, base);
      for (const [a, b] of links) {
        if (NO_LAND.has(a.type) || NO_LAND.has(b.type)) continue;
        v = Math.max(v, 0.9 - segDist(wx, wy, a.px, a.py, b.px, b.py) / 40 * 0.4);
      }
      v = Math.min(v, carve);
    } else {
      // 浮岛世界：地点周围成岛，另有零散的自由浮岛
      const f = nIsl(x / 46, y / 46, 3);
      if (f > T.free) v = Math.max(v, 0.5 + (f - T.free) * 4);
    }
    let isLand = v > 0.5;
    if (best < 1) { owner[i] = bi; }
    // 群岛：海中以高频噪声生成小岛
    if (bi >= 0 && regs[bi].type === 'island' && best < 1.15) {
      const r = regs[bi], d = Math.hypot(x - r.px, y - r.py);
      isLand = nIsl(x / 15, y / 15, 2) + Math.max(0, 1 - d / 13) * 0.5 > 0.6 && best < 0.95;
    }
    land[i] = isLand ? 1 : 0;
  }
  // 去掉过小的陆地碎屑与内陆小水洼（连通域过滤）
  cleanup(land, 1, 14); cleanup(land, 0, 40);

  // 2) 背景群系
  const dSea0 = distField(land.map(v => 1 - v));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (owner[i] >= 0) { biome[i] = regs[owner[i]].biome; if (biome[i] !== B.none) continue; }
    let b = B.plain;
    if (T.mode === 'continent') {
      const hgt = nHigh(x / 64, y / 64), m = nMoist(x / 52, y / 52);
      const sl = T.snowline * H + (nDet(x / 60, y / 60) - 0.5) * 70;
      const des = T.desert ? Math.hypot(x - T.desert[0] * W, y - T.desert[1] * H) / T.desert[2] + (nDet(x / 30 + 9, y / 30) - 0.5) * 0.7 : 9;
      if (T.snowline && y < sl) b = B.snow;
      else if (des < 1) b = B.desert;
      else if (hgt > T.mountAt) b = T.bgMount ? B[T.bgMount] : B.mount;
      else if (hgt > T.mountAt - 0.05) b = B.hill;
      else if (m > T.forestAt) b = B.forest;
    } else {
      const k = Math.floor(nMoist(x / 90, y / 90, 2) * T.bg.length * 1.6) % T.bg.length;
      b = B[T.bg[k]];
    }
    biome[i] = b;
  }

  // 3) 湖泊与河流（仅大陆/指定世界）
  const water = new Uint8Array(N); // 1 湖 2 河
  const r0 = rng(900 + wi);
  const farFromSites = (x, y, dReg, dLink) => regs.every(r => Math.hypot(x - r.px, y - r.py) > dReg) && links.every(([a, b]) => segDist(x, y, a.px, a.py, b.px, b.py) > dLink);
  const lakes = [];
  for (let n = 0, tries = 0; n < (T.lakes || 0) && tries < 4000; tries++) {
    const x = 30 + Math.floor(r0() * (W - 60)), y = 40 + Math.floor(r0() * (H - 80)), i = y * W + x;
    if (!land[i] || dSea0[i] < 26 || OVERRIDE.has(biome[i]) || biome[i] === B.desert) continue;
    if (!farFromSites(x, y, 46, 16) || lakes.some(l => Math.hypot(l.x - x, l.y - y) < 150)) continue;
    const rad = T.mode === 'continent' ? 15 + r0() * 8 : 10 + r0() * 5;
    lakes.push({ x, y, rad }); n++;
    for (let yy = y - 34; yy <= y + 34; yy++) for (let xx = x - 40; xx <= x + 40; xx++) {
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const d = Math.hypot((xx - x) / 1.35, yy - y) / (rad * (0.7 + nDet(xx / 14, yy / 14) * 0.7));
      if (d < 1 && land[yy * W + xx]) water[yy * W + xx] = 1;
    }
  }
  const grad = (x, y) => {
    const g = (xx, yy) => dSea0[clamp(Math.round(yy), 0, H - 1) * W + clamp(Math.round(xx), 0, W - 1)];
    const gx = g(x + 5, y) - g(x - 5, y), gy = g(x, y + 5) - g(x, y - 5), l = Math.hypot(gx, gy) || 1;
    return [gx / l, gy / l];
  };
  // 河源：在山地里挑离海最远的若干点，彼此拉开距离
  const cands = [];
  for (let tries = 0; tries < 5000; tries++) {
    const x = 30 + Math.floor(r0() * (W - 60)), y = 30 + Math.floor(r0() * (H - 60)), i = y * W + x;
    const okB = biome[i] === B.mount || biome[i] === B.snow || biome[i] === B.hill || biome[i] === B.sect || biome[i] === B.crystal;
    if (land[i] && okB && dSea0[i] > 40 && farFromSites(x, y, 28, 0)) cands.push({ x, y, d: dSea0[i] });
  }
  cands.sort((p, q) => q.d - p.d);
  const sources = [];
  for (const c of cands) {
    if (sources.length >= (T.rivers || 0)) break;
    if (sources.some(s => Math.hypot(s.x - c.x, s.y - c.y) < 140)) continue;
    sources.push(c);
    let fx = c.x, fy = c.y; const ph = r0() * 6;
    for (let step = 0; step < 3000; step++) {
      const ix = Math.round(fx), iy = Math.round(fy);
      if (ix < 2 || iy < 2 || ix >= W - 2 || iy >= H - 2 || !land[iy * W + ix]) break;
      const wide = step > 160 ? 2 : 1;
      for (let b = 0; b <= wide; b++) for (let a = 0; a <= wide; a++) {
        const j = (iy + b) * W + ix + a;
        if (land[j] && !OVERRIDE.has(biome[j])) water[j] = water[j] || 2;
      }
      let [gx, gy] = grad(fx, fy); gx = -gx; gy = -gy;
      const ang = clamp(Math.sin(step / 13 + ph) * 1.0 + (nDet(fx / 28, fy / 28) - 0.5) * 1.4, -1.25, 1.25);
      let dx = gx * Math.cos(ang) - gy * Math.sin(ang), dy = gx * Math.sin(ang) + gy * Math.cos(ang);
      for (const r of regs) { // 绕开地点
        const d = Math.hypot(fx - r.px, fy - r.py);
        if (d < 22) { dx += -(fy - r.py) / d * (22 - d) / 6 + (fx - r.px) / d * 0.6; dy += (fx - r.px) / d * (22 - d) / 6 + (fy - r.py) / d * 0.6; }
      }
      const l = Math.hypot(dx, dy) || 1; fx += dx / l * 0.8; fy += dy / l * 0.8;
    }
  }
  for (let i = 0; i < N; i++) if (water[i]) block[i] = 1;

  // 4) 道路（沿 links）
  const road = new Uint8Array(N); // 1 路 2 桥 3 航线点 4 古路边
  for (const [a, b] of links) {
    const len = Math.hypot(b.px - a.px, b.py - a.py), bend = (hash(a.px, b.py, 77) - 0.5) * len * 0.3;
    const mx = (a.px + b.px) / 2 - (b.py - a.py) / len * bend, my = (a.py + b.py) / 2 + (b.px - a.px) / len * bend;
    const steps = Math.ceil(len * 2);
    let acc = 0, lx = a.px, ly = a.py;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      const x = Math.round(u * u * a.px + 2 * u * t * mx + t * t * b.px), y = Math.round(u * u * a.py + 2 * u * t * my + t * t * b.py);
      if (x === lx && y === ly) continue;
      acc += Math.hypot(x - lx, y - ly); lx = x; ly = y;
      if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
      const i = y * W + x;
      if (T.grandRoad) {
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const j = i + dy * W + dx, m = Math.max(Math.abs(dx), Math.abs(dy));
          if (m <= 2) road[j] = 1; else if (!road[j]) road[j] = 4;
        }
        continue;
      }
      if (OVERRIDE.has(biome[i])) { if (Math.floor(acc) % 6 === 0) road[i] = 3; continue; }
      if (water[i]) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) road[i + dy * W + dx] = 2; continue; }
      if (!land[i]) { if (Math.floor(acc) % 5 === 0) road[i] = 3; continue; }
      road[i] = 1;
    }
  }
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x;
    if (road[i] === 1 || road[i] === 2 || road[i] === 4) for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) block[i + dy * W + dx] = 1;
  }

  // 5) 距离场（最终海陆）
  const seaMask = new Uint8Array(N), landMask = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const wet = !land[i] || water[i] === 1; seaMask[i] = wet ? 1 : 0; landMask[i] = wet ? 0 : 1; }
  const dSea = distField(seaMask), dLand = distField(landMask);

  // 6) 逐像素地表
  const img = new Img(W, H);
  const skirt = new Uint8Array(N);
  const floating = T.mode === 'isles' || T.sea !== 'water';
  if (floating) { // 浮岛底部的岩壁裙边
    for (let x = 0; x < W; x++) for (let y = 1; y < H; y++) {
      if (land[(y - 1) * W + x] && !land[y * W + x]) {
        const k = 4 + Math.round(nDet(x / 9, y / 40) * 7 + (hash(x >> 1, 3, wi) < 0.3 ? 2 : 0));
        for (let j = 0; j < k && y + j < H; j++) { if (land[(y + j) * W + x]) break; skirt[(y + j) * W + x] = 1 + Math.min(3, Math.floor(j / k * 4)); }
      }
    }
  }
  const seaColor = (x, y, i) => {
    const d = dLand[i], n = nDet(x / 34, y / 34);
    if (T.sea === 'water' || water[i] === 1) {
      if (d <= 1.5 && hash(x >> 1, y, 5) < 0.45) return C.foam;
      return dith(C.water, clamp((d - 1) / 60 + (n - 0.5) * 0.25), x, y);
    }
    if (T.sea === 'cloud') {
      const t = nDet(x / 80, y / 26, 3);
      return dith(C.cloud, clamp((t - 0.25) * 2), x, y);
    }
    if (T.sea === 'chaos') {
      const dx = x - swirl.px, dy = y - swirl.py, rr = Math.hypot(dx, dy);
      const t = Math.atan2(dy, dx) / 6.2832 * 3 + rr / 60 + (n - 0.5) * 1.1;
      return cyc(['pur0', 'pur1', 'pur2', 'red1', 'red2', 'pur2', 'pur1', 'ink1'], t, x, y);
    }
    if (T.sea === 'stars') {
      const t = nDet(x / 70, y / 70, 4);
      return dith(['ink0', 'ink0', 'blu0', 'pur0', 'pur1', 'pur2'], clamp((t - 0.3) * 1.9), x, y);
    }
    // lumin：自本源向外扩散的光纹
    const rr = Math.hypot(x - swirl.px, (y - swirl.py) * 1.25);
    return cyc(['blu2', 'blu3', 'tea3', 'tea4', 'tea5', 'tea4', 'tea3', 'blu3'], rr / 46 - (n - 0.5) * 1.3, x, y);
  };
  const groundColor = (x, y, i, b) => {
    const n = nDet(x / 22, y / 22), n2 = nDet(x / 9 + 40, y / 9);
    switch (b) {
      case B.plain: case B.none: return dith(C.grass, sstep(0.38, 0.62, n), x, y);
      case B.farm: return dith(C.grass, sstep(0.25, 0.5, n), x, y);
      case B.forest: return C.floor;
      case B.mount: case B.hill: return dith(C.mtGround, sstep(0.44, 0.6, n * 0.7 + n2 * 0.3), x, y);
      case B.sect: return dith([C.mtGround[0], C.grass[0], C.grass[1]], sstep(0.3, 0.7, n), x, y);
      case B.snow: return dith([C.snow[1], C.snow[2]], sstep(0.3, 0.6, n), x, y);
      case B.desert: return dith([C.sand[1], C.sand[2]], sstep(0.35, 0.65, n), x, y);
      case B.battle: return dith(['brn2', 'brn3', 'brn4', 'brn4'], clamp(n * 1.3 - 0.1), x, y);
      case B.mine: return dith(['brn2', 'gry2', 'gry3'], clamp(n2 * 1.2 - 0.1), x, y);
      case B.cave: return dith(['ink4', 'gry2'], sstep(0.3, 0.7, n2), x, y);
      case B.tomb: return dith(['gry2', 'jad0'], sstep(0.3, 0.7, n), x, y);
      case B.ruin: return dith(['brn3', 'jad0', 'jad1'], clamp(n * 1.4 - 0.2), x, y);
      case B.demon: return dith(['ink1', 'red0', 'red1'], clamp(n2 * 1.5 - 0.25), x, y);
      case B.isle: return dSea[i] <= 2.2 ? C.beach[1] : dith(C.grass, n * 0.6, x, y);
      case B.road: return ((x + (y >> 2 & 1) * 3) % 6 === 0 || y % 4 === 0) ? 'jad0' : dith(['jad1', 'jad2'], n2, x, y);
      case B.crystal: return dith([C.rim, C.grass[0], C.grass[1]], clamp(n * 1.5 - 0.1), x, y);
      default: return C.grass[0];
    }
  };
  const overrideColor = (x, y, i, b, r) => {
    const dx = x - r.px, dy = y - r.py, rr = Math.hypot(dx, dy), n = nDet(x / 18, y / 18);
    if (b === B.forbid) return cyc(['ink0', 'ink0', 'ink1', 'pur0', 'ink0', 'ink2'], Math.atan2(dy, dx) / 6.2832 * 2 + rr / 26 + n * 0.8, x, y);
    if (b === B.rift) return cyc(['ink0', 'pur0', 'pur1', 'pur0'], rr / 16 + n, x, y);
    if (b === B.star) return dith(['ink0', 'ink0', 'blu0', 'pur0', 'pur1'], clamp(n * 1.6 - 0.3), x, y);
    // source：大道本源的光涡
    return cyc(['gol5', 'jad4', 'gol4', 'tea5', 'jad4', 'pur5'], Math.atan2(dy, dx) / 6.2832 * 3 - rr / 20 + n * 0.5, x, y);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, b = biome[i];
    let col;
    if (OVERRIDE.has(b)) col = overrideColor(x, y, i, b, regs[owner[i]]);
    else if (!land[i]) col = skirt[i] ? skirtColor(C, skirt[i], x, y) : seaColor(x, y, i);
    else if (water[i]) col = water[i] === 1 ? seaColor(x, y, i) : ((x + y * 2 + Math.floor(nDet(x / 5, y / 5) * 4)) % 7 === 0 ? 'blu5' : dSea[i] > 0 && hash(x, y, 3) < 0.5 ? C.water[1] : C.water[0]);
    else {
      col = groundColor(x, y, i, b);
      const dark = b === B.demon || b === B.cave || b === B.snow || b === B.tomb;
      if (T.sea === 'water' && !dark && b !== B.isle && dSea[i] <= 2.5 + bayer(x, y) * 1.5 && !water[i]) col = dSea[i] <= 1.5 ? C.beach[1] : C.beach[0];
      else if (floating && dSea[i] <= 1.2) col = C.rim;
    }
    img.set(x, y, col);
  }
  // 河岸描暗、海岸线下缘描边
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (land[i] && !water[i] && !OVERRIDE.has(biome[i]) && water[i - W] === 2) img.set(x, y, 'grn1');
    if (floating && !land[i] && land[i - W] && !OVERRIDE.has(biome[i])) img.set(x, y, 'ink0');
  }
  // 道路
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, v = road[i];
    if (!v) continue;
    if (T.grandRoad) {
      if (v === 4) img.set(x, y, 'ink0');
      else if (v === 1) img.set(x, y, ((x >> 1) + (y >> 1)) % 4 === 0 ? 'jad0' : hash(x >> 1, y >> 1, 4) < 0.25 ? C.road[1] : hash(x, y, 8) < 0.06 ? 'gol4' : C.road[0]);
    } else if (v === 1) img.set(x, y, hash(x, y, 2) < 0.2 ? C.road[1] : C.road[0]);
    else if (v === 2) img.set(x, y, (x + y) % 2 ? C.bridge[0] : C.bridge[1]);
    else if (v === 3) img.set(x, y, C.lane);
  }

  // 7) 图章：按 y 排序后绘制
  const stamps = [];
  const rs = rng(4000 + wi * 13);
  const add = (y, fn) => stamps.push({ y, fn });
  const nearSite = (x, y, d) => regs.some(r => Math.hypot(x - r.px, y - r.py - 2) < d);
  const mtC = C.mt, snowC = C.snow;
  /** layer: { cell, p, big?, fn(x,y,seed,own) }；where: 接受的群系判定 */
  const scatter = (cell, p, big, where, fn) => {
    for (let cy = 0; cy < H; cy += cell) for (let cx = 0; cx < W; cx += cell) {
      const x = Math.floor(cx + rs() * cell), y = Math.floor(cy + rs() * cell), roll = rs(), seed = Math.floor(rs() * 1e6);
      if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
      const i = y * W + x;
      if (!where(i, x, y)) continue;
      const pp = typeof p === 'function' ? p(x, y, i) : p;
      if (roll > pp) continue;
      if (big && (block[i] || block[i - 3] || block[i + 3] || nearSite(x, y, 11))) continue;
      if (!big && block[i]) continue;
      add(y, () => fn(x, y, seed, i));
    }
  };
  const onLand = b => i => land[i] && !water[i] && biome[i] === b && dSea[i] > 2;
  const treeMap = { l: C.tree[3], m: C.tree[2], d: C.tree[1], o: C.tree[0], t: C.trunk };
  const snowTree = { l: 'jad4', m: 'jad3', d: C.tree[2], o: C.tree[0], t: C.trunk };
  const rockMap = { h: 'gry4', m: 'gry3', d: 'gry1' };
  const siteD = (x, y, i) => { const r = regs[owner[i]]; return r ? Math.hypot(x - r.px, y - r.py) / r.R : 1; };

  // 平原
  scatter(9, 0.3, false, onLand(B.plain), (x, y) => stamp(img, PAT.tuft, x, y, { g: C.tuft }));
  scatter(20, 0.38, false, onLand(B.plain), (x, y, s) => stamp(img, s % 5 === 0 ? PAT.bigtree : s % 3 === 0 ? PAT.bush : PAT.tree, x, y, treeMap));
  scatter(26, 0.25, false, onLand(B.plain), (x, y) => img.set(x, y, C.flower));
  scatter(60, 0.2, true, onLand(B.plain), (x, y) => gHill(img, x, y, [C.grass[0], C.grass[0], C.grass[1], C.tuft], 5));
  // 城镇田野
  scatter(15, 0.5, true, onLand(B.farm), (x, y, s) => gField(img, x, y, s));
  scatter(11, (x, y, i) => 0.55 - siteD(x, y, i) * 0.55, true, onLand(B.farm), (x, y, s, i) => {
    const city = regs[owner[i]] && regs[owner[i]].type === 'city';
    const m = { r: s % 3 ? 'red4' : 'blu3', R: s % 3 ? 'red2' : 'blu2', w: 'jad3', W: 'jad1', d: 'brn1', g: 'gol4' };
    stamp(img, city && s % 4 === 0 ? PAT.hall : city && s % 7 === 0 ? PAT.tower : PAT.house, x, y, m);
  });
  scatter(18, 0.3, false, onLand(B.farm), (x, y) => stamp(img, PAT.tree, x, y, treeMap));
  scatter(9, 0.2, false, onLand(B.farm), (x, y) => stamp(img, PAT.tuft, x, y, { g: C.tuft }));
  // 森林：密集树冠
  scatter(5, 0.94, false, onLand(B.forest), (x, y, s) => stamp(img, s % 4 === 0 ? PAT.pine : PAT.tree, x, y, treeMap));
  scatter(17, 0.35, false, onLand(B.forest), (x, y) => stamp(img, PAT.bigtree, x, y, treeMap));
  // 山脉与丘陵
  const mtSize = s => T.mtSize[0] + (s % (T.mtSize[1] - T.mtSize[0] + 1));
  /** 成片换色：同一条山脉用同一套岩石色 */
  const mtAt = (x, y) => (C.mtAlt && nMoist(x / 70 + 5, y / 70 + 3) > 0.52 ? C.mtAlt : C.mt);
  scatter(12, 0.85, true, onLand(B.mount), (x, y, s) => gMount(img, x, y, mtSize(s), mtAt(x, y), T.steep, s % 5 < 2 || y < H * 0.3 ? 0.4 : 0, snowC, s));
  scatter(11, 0.25, false, onLand(B.mount), (x, y) => stamp(img, PAT.pine, x, y, treeMap));
  scatter(11, 0.55, true, onLand(B.hill), (x, y, s) => gHill(img, x, y, [mtC[1], mtC[1], mtC[2], mtC[3]], 4 + s % 3));
  scatter(13, 0.4, false, onLand(B.hill), (x, y, s) => stamp(img, s % 2 ? PAT.pine : PAT.tree, x, y, treeMap));
  // 雪山
  scatter(12, 0.75, true, onLand(B.snow), (x, y, s) => gMount(img, x, y, mtSize(s), ['ink4', 'blu3', 'jad3', 'jad4'], T.steep, 0.6, ['blu4', 'jad3', 'jad4'], s));
  scatter(9, 0.3, false, onLand(B.snow), (x, y) => stamp(img, PAT.pine, x, y, snowTree));
  // 沙漠
  scatter(10, 0.5, false, onLand(B.desert), (x, y) => stamp(img, PAT.dune, x, y, { h: 'gol5', s: C.sand[0] }));
  scatter(24, 0.3, false, onLand(B.desert), (x, y, s) => stamp(img, s % 2 ? PAT.boulder : PAT.rock, x, y, { h: 'brn5', m: 'brn3', d: 'brn1' }));
  scatter(30, 0.3, true, onLand(B.desert), (x, y, s) => gMount(img, x, y, 4 + s % 3, ['brn1', 'brn2', 'brn4', 'brn5'], 0.8, 0, snowC, s));
  scatter(34, 0.25, false, onLand(B.desert), (x, y) => stamp(img, PAT.dead, x, y, { o: 'brn1' }));
  // 宗门：险峰上的小亭阁
  scatter(15, 0.62, true, onLand(B.sect), (x, y, s) => {
    const sz = mtSize(s) + 1; gMount(img, x, y, sz, mtAt(x, y), T.steep * 1.25, s % 3 === 0 ? 0.35 : 0, snowC, s);
    if (s % 5 < 3) stamp(img, PAT.pagoda, x - 1, y - Math.round(sz * T.steep * 1.25) - 1, { r: 'red4', R: 'red2', w: 'jad4', W: 'jad1', d: 'brn1', g: 'gol4' });
  });
  scatter(10, 0.4, false, onLand(B.sect), (x, y, s) => stamp(img, s % 4 === 0 ? PAT.house : s % 4 === 1 ? PAT.tree : PAT.pine, x, y, { ...treeMap, r: 'red4', R: 'red2', w: 'jad4', W: 'jad1' }));
  // 矿脉：乱石与晶簇
  scatter(8, 0.45, false, onLand(B.mine), (x, y, s) => stamp(img, s % 2 ? PAT.boulder : PAT.rock, x, y, rockMap));
  scatter(11, 0.45, false, onLand(B.mine), (x, y, s) => {
    const pc = s % 3 === 0 ? { h: 'pur5', c: 'pur4', d: 'pur2' } : { h: 'tea5', c: 'tea4', d: 'tea2' };
    stamp(img, s % 4 === 0 ? PAT.crystal2 : PAT.crystal, x, y, pc); img.set(x, y - 4, 'jad4');
  });
  scatter(17, 0.45, true, onLand(B.mine), (x, y, s) => gMount(img, x, y, 4 + s % 4, ['ink3', 'gry1', 'gry3', 'gry4'], 0.9, 0, snowC, s));
  // 古战场：弹坑、残剑、白骨
  scatter(15, 0.5, true, onLand(B.battle), (x, y, s) => gCrater(img, x, y, s));
  scatter(9, 0.32, false, onLand(B.battle), (x, y, s) => {
    const k = s % 5;
    if (k < 2) stamp(img, k ? PAT.sword : PAT.sword2, x, y, { s: 'gry5', b: 'brn1' });
    else if (k < 4) stamp(img, k === 2 ? PAT.bone : PAT.skull, x, y, { b: 'jad3', k: 'ink0' });
    else stamp(img, PAT.dead, x, y, { o: 'ink1' });
  });
  scatter(11, 0.3, false, onLand(B.battle), (x, y) => stamp(img, PAT.dune, x, y, { h: 'brn5', s: 'brn2' }));
  // 洞窟：暗色山崖与洞口
  scatter(11, 0.8, true, onLand(B.cave), (x, y, s) => gMount(img, x, y, 5 + s % 4, ['ink1', 'ink4', 'gry2', 'gry3'], 0.85, 0, snowC, s));
  scatter(18, 0.5, false, onLand(B.cave), (x, y) => stamp(img, PAT.cave, x, y, { h: 'gry3', m: 'gry2', d: 'ink3', k: 'ink0' }));
  // 陵墓：石碑与荒丘
  scatter(10, 0.45, false, onLand(B.tomb), (x, y, s) => stamp(img, s % 4 === 0 ? PAT.stele2 : PAT.stele, x, y, { h: 'jad3', m: 'jad1', d: 'gry2', o: 'ink2', g: 'gol4' }));
  scatter(14, 0.5, true, onLand(B.tomb), (x, y, s) => gHill(img, x, y, ['ink4', 'ink4', 'gry2', 'gry3'], 4 + s % 4));
  scatter(16, 0.3, false, onLand(B.tomb), (x, y) => stamp(img, PAT.dead, x, y, { o: 'ink1' }));
  // 遗迹：断柱
  scatter(9, 0.42, false, onLand(B.ruin), (x, y, s) => {
    const k = s % 6, m = { h: 'jad3', d: 'jad0', m: 'gry2' };
    stamp(img, k === 0 ? PAT.arch : k < 3 ? PAT.column : k < 5 ? PAT.column2 : PAT.fallen, x, y, m);
  });
  scatter(12, 0.3, false, onLand(B.ruin), (x, y, s) => stamp(img, s % 2 ? PAT.boulder : PAT.rock, x, y, { h: 'jad2', m: 'jad1', d: 'gry2' }));
  scatter(15, 0.25, false, onLand(B.ruin), (x, y, s) => stamp(img, s % 2 ? PAT.dead : PAT.tuft, x, y, { o: 'brn1', g: 'grn2' }));
  // 魔域：熔岩裂缝、尖石、枯树
  scatter(12, 0.65, false, onLand(B.demon), (x, y, s) => gLava(img, x, y, s));
  scatter(10, 0.4, true, onLand(B.demon), (x, y, s) => (s % 3 === 0
    ? gMount(img, x, y, 4 + s % 4, ['ink0', 'ink2', 'red1', 'red2'], 1.5, 0, snowC, s)
    : stamp(img, PAT.spike, x, y, { h: 'red2', m: 'red1', d: 'ink1' })));
  scatter(12, 0.35, false, onLand(B.demon), (x, y, s) => stamp(img, s % 4 === 0 ? PAT.skull : PAT.dead, x, y, { o: 'ink0', b: 'jad2', k: 'red4' }));
  // 群岛
  scatter(6, 0.5, false, i => land[i] && biome[i] === B.isle && dSea[i] > 1.5, (x, y, s) => stamp(img, s % 3 === 0 ? PAT.palm : PAT.bush, x, y, treeMap));
  scatter(26, 0.5, true, i => land[i] && biome[i] === B.isle && dSea[i] > 5, (x, y, s) => gMount(img, x, y, 4 + s % 3, mtC, 1.1, 0, snowC, s));
  // 古路：界碑
  scatter(11, 0.4, false, onLand(B.road), (x, y, s) => stamp(img, s % 3 === 0 ? PAT.stele2 : PAT.column, x, y, { h: 'jad4', m: 'jad2', d: 'jad0', o: 'ink2', g: 'gol4' }));
  // 晶质山
  const cc = C.crystalC || ['tea2', 'tea4', 'tea5'];
  scatter(15, 0.55, true, onLand(B.crystal), (x, y, s) => gCrystalMt(img, x, y, 5 + s % 5, cc, s));
  scatter(10, 0.3, false, onLand(B.crystal), (x, y) => stamp(img, PAT.crystal, x, y, { h: cc[2], c: cc[1], d: cc[0] }));
  // 禁区黑雾
  scatter(9, 0.5, false, i => biome[i] === B.forbid, (x, y, s) => stamp(img, PAT.wisp, x, y, { p: s % 3 === 0 ? 'pur2' : s % 3 === 1 ? 'pur1' : 'ink3' }));
  scatter(22, 0.35, false, i => biome[i] === B.forbid, (x, y, s) => stamp(img, PAT.eyes, x, y, { r: s % 2 ? 'red4' : 'pur4' }));
  scatter(26, 0.3, false, i => biome[i] === B.forbid, (x, y) => stamp(img, PAT.dead, x, y, { o: 'ink3' }));
  // 虚空裂缝碎片 / 星空
  scatter(9, 0.35, false, i => biome[i] === B.rift, (x, y, s) => stamp(img, PAT.shard, x, y, { h: 'pur5', c: s % 2 ? 'pur4' : 'pur3', d: 'pur2' }));
  const starFn = (x, y, s) => {
    const k = s % 12;
    if (k === 0) stamp(img, PAT.glint, x, y, { s: 'blu4', w: 'jad4' });
    else if (k < 3) stamp(img, PAT.plus, x, y, { s: k === 1 ? 'gol3' : 'blu3', w: 'jad4' });
    else img.set(x, y, k < 6 ? 'jad4' : k < 9 ? 'blu4' : k < 11 ? 'gol4' : 'pur4');
  };
  scatter(6, 0.32, false, i => biome[i] === B.star, starFn);
  scatter(7, 0.3, false, i => biome[i] === B.source, (x, y, s) => stamp(img, s % 4 === 0 ? PAT.glint : PAT.plus, x, y, { s: 'gol5', w: '#ffffff' }));
  // 海面 / 云海 / 混沌 / 星海
  const openSea = i => !land[i] && !skirt[i] && !OVERRIDE.has(biome[i]) && !road[i];
  if (T.sea === 'water') {
    scatter(13, 0.3, false, i => openSea(i) && dLand[i] > 4, (x, y, s, i) => stamp(img, s % 2 ? PAT.wave : PAT.wave2, x, y, { w: dLand[i] > 40 ? C.water[2] : C.wave }));
    scatter(70, 0.3, false, i => openSea(i) && dLand[i] > 14, (x, y) => stamp(img, PAT.boat, x, y, { w: 'jad4', b: 'brn2' }));
  } else if (T.sea === 'cloud') {
    scatter(14, (x, y) => (nDet(x / 80, y / 26, 3) > 0.5 ? 0.85 : 0.3), false, i => openSea(i) && dLand[i] > 3, (x, y, s) => stamp(img, s % 4 === 0 ? PAT.puff3 : s % 2 ? PAT.puff : PAT.puff2, x, y, { h: s % 3 ? C.puff[0] : C.puff[1], s: C.puffShade || C.cloud[0] }));
  } else if (T.sea === 'chaos') {
    scatter(13, 0.3, false, openSea, (x, y, s) => (s % 3 === 0 ? stamp(img, PAT.plus, x, y, { s: 'pur4', w: 'pur5' }) : stamp(img, PAT.wisp, x, y, { p: s % 2 ? 'red3' : 'pur3' })));
    scatter(40, 0.3, false, openSea, (x, y) => gTear(img, x, y, 5, ['red4', 'red2']));
  } else if (T.sea === 'stars') {
    scatter(6, 0.3, false, openSea, starFn);
  } else {
    scatter(12, 0.32, false, openSea, (x, y, s) => stamp(img, s % 3 === 0 ? PAT.glint : s % 3 === 1 ? PAT.plus : PAT.wave2, x, y, { s: 'jad4', w: '#ffffff' }));
  }
  // 湖面波纹
  scatter(10, 0.3, false, i => water[i] === 1 && dLand[i] > 3, (x, y) => stamp(img, PAT.wave, x, y, { w: C.wave }));

  // 地点专属的大型特征
  for (const r of regs) {
    const y0 = r.py + 0.5;
    if (r.biome === B.rift) add(y0, () => { gTear(img, r.px, r.py, 15, ['pur5', 'pur3']); gTear(img, r.px + 9, r.py + 5, 7, ['pur4', 'pur2']); gTear(img, r.px - 10, r.py - 4, 6, ['pur4', 'pur2']); });
    if (r.biome === B.road) add(r.py - 20, () => {
      img.ellipse(r.px, r.py + 2, 13, 8, (x, y) => ((x + y) & 1 ? 'jad2' : 'jad3'));
      img.ellipse(r.px, r.py + 2, 9, 5, (x, y) => ((x + y) % 3 === 0 ? 'tea4' : 'jad1'));
      stamp(img, PAT.gate, r.px, r.py - 7, { g: 'gol4', h: 'jad4', d: 'jad1' });
    });
    if (r.biome === B.source) add(y0, () => { img.ellipse(r.px, r.py, 9, 7, '#ffffff'); img.ellipse(r.px, r.py, 5, 4, 'gol5'); img.ellipse(r.px, r.py, 2, 2, 'ink0'); });
    if (r.biome === B.none && T.sea === 'chaos') add(y0, () => { for (let k = 0; k < 4; k++) gTear(img, r.px + (k - 1.5) * 11, r.py + (k % 2) * 8 - 4, 7 + k, ['pur5', 'pur3'], 'pur0'); });
    if (r.biome === B.none && T.sea === 'lumin') add(y0, () => {
      for (let a = 0; a < 80; a++) {
        const t = a / 80 * 6.2832, rad = a % 2 ? 17 : 23;
        img.set(r.px + Math.cos(t) * rad, r.py + Math.sin(t) * rad * 0.7, a % 4 === 0 ? 'gol5' : '#ffffff');
      }
      img.ellipse(r.px, r.py, 11, 7, (x, y) => ((x + y) & 1 ? 'tea5' : '#ffffff'));
    });
    if (r.biome === B.forbid) add(y0, () => { img.ellipse(r.px, r.py, 10, 7, (x, y) => ((x + y) & 1 ? 'ink0' : 'pur0')); img.ellipse(r.px, r.py, 6, 4, 'ink0'); });
    if (r.biome === B.demon) add(r.py - 14, () => stamp(img, PAT.gate, r.px, r.py - 12, { g: 'red2', h: 'ink3', d: 'ink0' }));
  }
  stamps.sort((a, b) => a.y - b.y);
  for (const s of stamps) s.fn();

  // 水面闪光点（视图层用少量精灵做波光）
  const shimmer = [];
  const r2 = rng(7000 + wi);
  for (let cy = 12; cy < H - 12; cy += 30) for (let cx = 12; cx < W - 12; cx += 30) {
    const x = Math.floor(cx + r2() * 26), y = Math.floor(cy + r2() * 26), i = y * W + x;
    if (x < W && y < H && openSea(i) && dLand[i] > 5 && !nearSite(x, y, 16)) shimmer.push([x, y]);
    else if (x < W && y < H && water[i] === 1 && dLand[i] > 3) shimmer.push([x, y]);
  }
  const meta = { world: wi, regions: Object.fromEntries(regs.map(r => [r.id, { px: r.px, py: r.py }])), shimmer, shimmerColor: C.shimmer };
  return { img, meta, regs };
}
function skirtColor(C, k, x, y) {
  const c = C.skirt[k - 1];
  if (k < 4 && (x % 3 === 0) && bayer(x, y) > 0.5) return C.skirt[k];
  return c;
}
/** 连通域过滤：把面积小于 min 的 val 区域翻转 */
function cleanup(mask, val, min) {
  const seen = new Uint8Array(W * H), stack = [];
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || mask[s] !== val) continue;
    const comp = [s]; seen[s] = 1; stack.push(s);
    while (stack.length) {
      const i = stack.pop(), x = i % W;
      for (const j of [i - W, i + W, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) {
        if (j < 0 || j >= W * H || seen[j] || mask[j] !== val) continue;
        seen[j] = 1; stack.push(j); if (comp.length <= min) comp.push(j);
      }
    }
    if (comp.length < min) for (const i of comp) mask[i] = 1 - val;
  }
}

// ───────────────────────── 节点图标（24×24） ─────────────────────────
const S = 24;
const ICONS = {
  town(g) {
    stamp(g, ['....rrrr....', '...rrrrrR...', '..rrrrrrRR..', '.rrrrrrrRRR.', '..wwwwwwWW..', '..wwddwwWW..', '..wwddwwWW..'], 9, 20, HOUSE_C);
    stamp(g, ['...rrr...', '..rrrrR..', '.rrrrrRR.', '..wwwWW..', '..wdwWW..'], 17, 13, { ...HOUSE_C, r: 'blu3', R: 'blu2' });
    stamp(g, ['.lll.', 'lmmmd', 'lmmdd', '.mdd.', '..t..', '..t..'], 19, 21, TREE_C);
    g.rect(3, 21, 12, 1, 'brn3');
  },
  city(g) {
    g.rect(3, 13, 18, 8, (x, y) => ((x + (y & 1) * 2) % 4 === 0 || y === 13 ? 'jad1' : 'jad3'));
    for (const x of [3, 7, 11, 15, 19]) g.rect(x, 11, 2, 2, 'jad3');
    g.rect(10, 16, 4, 5, 'ink1'); g.rect(10, 15, 4, 1, 'brn2');
    stamp(g, ['.....g.....', '....rrR....', '..rrrrrRR..', '.rrrrrrrRRR', '...wwwWW...', '.rrrrrrrRR.', 'rrrrrrrrRRR'], 12, 10, { ...HOUSE_C, g: 'gol4' });
    g.rect(18, 13, 3, 8, 'jad1');
  },
  sect(g) {
    const m = { ...HOUSE_C, g: 'gol4', w: 'jad4' };
    stamp(g, ['.....g.....', '.....g.....', '....rrR....', '...rrrRR...', '....wwW....', '...rrrRR...', '..rrrrrRR..', '....wwW....', '...wwwWW...', '..rrrrrRR..', '.rrrrrrrRR.', 'rrrrrrrrRRR', '...wwwWW...', '...wdwWW...', '...wdwWW...'], 12, 19, m);
    g.rect(5, 20, 14, 1, 'jad2'); g.rect(3, 21, 18, 1, 'jad1');
  },
  mountain(g) {
    gMount(g, 15, 21, 8, ['brn1', 'brn2', 'brn3', 'brn4'], 1.0, 0, ['blu4', 'jad3', 'jad4'], 5);
    gMount(g, 10, 21, 11, ['ink4', 'gry2', 'gry3', 'gry4'], 1.5, 0.42, ['blu4', 'jad3', 'jad4'], 3);
  },
  forest(g) {
    stamp(g, ['...lll...', '..lmmmd..', '.lmmmmdd.', 'lmmmmmddd', 'lmmmmdddd', '.mmddddo.', '..dddoo..', '....t....', '....t....'], 8, 16, TREE_C);
    stamp(g, ['...l...', '..lmd..', '..lmd..', '.lmmdd.', '.lmmdd.', 'lmmmddd', 'lmmmddd', '...t...', '...t...'], 17, 18, TREE_C);
    stamp(g, ['..lll..', '.lmmmd.', 'lmmmmdd', 'lmmmddd', '.mdddo.', '...t...', '...t...'], 11, 21, TREE_C);
  },
  mine(g) {
    stamp(g, ['...h.....', '..hcd..h.', '..hcd.hcd', '.hhcdhhcd', '.hccdhccd', 'hhccdhccd', 'hcccdhcdd', '.dddd.dd.'], 14, 21, { h: 'tea5', c: 'tea4', d: 'tea2' });
    g.line(4, 19, 14, 6, 'brn3'); g.line(5, 19, 15, 6, 'brn2');
    g.curve([[8, 5], [14, 3], [20, 8]], 'gry4', 2, 12); g.curve([[9, 6], [14, 5], [19, 9]], 'gry2', 1, 12);
  },
  battlefield(g) {
    g.line(5, 4, 17, 18, 'gry5', 2); g.line(6, 4, 18, 18, 'gry3');
    g.line(19, 4, 7, 18, 'gry5', 2); g.line(18, 4, 6, 18, 'gry3');
    g.rect(15, 17, 5, 2, 'gol3'); g.rect(18, 19, 2, 2, 'brn2');
    g.rect(4, 17, 5, 2, 'gol3'); g.rect(4, 19, 2, 2, 'brn2');
  },
  cave(g) {
    g.ellipse(12, 15, 9, 7, (x, y) => (x + y < 24 ? 'gry3' : 'gry2'));
    g.rect(2, 16, 20, 6, (x, y) => (x + y < 30 ? 'gry3' : 'gry2'));
    g.ellipse(12, 17, 5, 5, 'ink0'); g.rect(7, 17, 11, 5, 'ink0');
    g.rect(8, 21, 9, 1, 'ink3'); g.set(6, 10, 'gry4'); g.set(7, 9, 'gry4'); g.set(8, 9, 'gry4');
    stamp(g, ['l.l', '.l.'], 19, 12, { l: 'grn3' });
  },
  ruin(g) {
    const c = { h: 'jad3', d: 'jad1', m: 'jad0' };
    g.rect(5, 5, 4, 15, (x) => (x < 7 ? c.h : c.d)); g.rect(4, 4, 6, 2, c.h); g.rect(4, 19, 6, 2, c.m);
    g.rect(14, 11, 4, 9, (x) => (x < 16 ? c.h : c.d)); g.set(14, 10, c.h); g.set(15, 10, c.h); g.set(15, 9, c.h); g.rect(13, 19, 6, 2, c.m);
    g.rect(18, 20, 4, 2, c.d); g.rect(10, 20, 3, 1, c.d); g.rect(2, 21, 20, 1, 'brn3');
  },
  demon(g) {
    g.rect(5, 9, 14, 13, (x, y) => (x < 8 ? 'red2' : x > 15 ? 'red0' : 'red1'));
    g.ellipse(12, 9, 7, 5, (x) => (x < 9 ? 'red2' : 'red1'));
    g.ellipse(12, 17, 4, 4, 'ink0'); g.rect(8, 17, 9, 5, 'ink0');
    g.rect(8, 9, 3, 2, 'gol4'); g.rect(14, 9, 3, 2, 'gol4'); g.set(9, 10, 'red5'); g.set(15, 10, 'red5');
    g.line(5, 6, 3, 2, 'jad3'); g.line(6, 6, 4, 2, 'jad1'); g.line(19, 6, 21, 2, 'jad3'); g.line(18, 6, 20, 2, 'jad1');
    for (const x of [9, 11, 13, 15]) g.set(x, 13, 'jad3');
  },
  island(g) {
    g.ellipse(12, 19, 10, 3, 'blu3'); g.rect(3, 20, 4, 1, 'blu5'); g.rect(17, 21, 4, 1, 'blu5');
    g.ellipse(12, 17, 7, 3, (x, y) => (y < 17 ? 'grn3' : 'brn5'));
    gMount(g, 9, 16, 5, ['brn1', 'brn2', 'brn3', 'brn4'], 1.2, 0, [], 2);
    g.line(16, 16, 17, 8, 'brn2');
    stamp(g, ['.ll...ll.', 'lmmlllmml', '..lmdml..', '.lm...ml.', '.m.....d.'], 17, 10, TREE_C);
  },
  forbidden(g) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - 11.5, dy = y - 11.5, r = Math.hypot(dx, dy);
      if (r > 10.5) continue;
      const t = Math.atan2(dy, dx) / 6.2832 * 2 + r / 7;
      g.set(x, y, r < 2.5 ? 'ink0' : cyc(['ink0', 'pur1', 'pur2', 'ink1'], t, x, y));
    }
    g.set(11, 11, 'red4'); g.set(12, 11, 'red4'); g.set(5, 6, 'pur4'); g.set(18, 16, 'pur4'); g.set(17, 5, 'pur3');
  },
  rift(g) {
    g.ellipse(12, 12, 8, 10, (x, y) => ((x + y) & 1 ? 'pur1' : 'pur0'));
    gTear(g, 12, 12, 9, ['pur5', 'pur4']);
    g.set(5, 7, 'pur5'); g.set(19, 15, 'pur5'); g.set(18, 6, 'jad4');
  },
  star(g) {
    g.ellipse(12, 12, 10, 10, (x, y) => ((x * 3 + y) % 5 === 0 ? 'blu1' : 'blu0'));
    for (let k = 0; k <= 8; k++) { const w = k < 3 ? 0 : k < 6 ? 1 : 2; g.rect(12 - w, 3 + k, w * 2 + 1, 1, 'gol4'); g.rect(12 - w, 21 - k, w * 2 + 1, 1, 'gol3'); g.rect(3 + k, 12 - w, 1, w * 2 + 1, 'gol4'); g.rect(21 - k, 12 - w, 1, w * 2 + 1, 'gol3'); }
    g.rect(11, 11, 3, 3, 'gol5'); g.set(6, 6, 'jad4'); g.set(18, 7, 'blu4'); g.set(17, 18, 'jad4'); g.set(6, 17, 'pur4');
  },
  tomb(g) {
    g.ellipse(12, 19, 10, 4, (x, y) => (x + y < 30 ? 'gry3' : 'gry2'));
    g.rect(8, 6, 8, 13, (x) => (x < 10 ? 'jad3' : x < 14 ? 'jad2' : 'jad0')); g.rect(9, 4, 6, 2, 'jad3'); g.rect(10, 3, 4, 1, 'jad3');
    g.rect(11, 8, 2, 2, 'gol3'); g.rect(11, 11, 2, 2, 'gol3'); g.rect(11, 14, 2, 2, 'gol3');
    g.rect(6, 18, 12, 2, 'jad0');
  },
  road(g) {
    g.poly([[7, 22], [17, 22], [14, 12], [10, 12]], (x, y) => ((y & 3) === 0 ? 'jad0' : (x + y) & 1 ? 'jad2' : 'jad1'));
    g.rect(4, 5, 3, 13, (x) => (x < 5 ? 'jad4' : 'jad1')); g.rect(17, 5, 3, 13, (x) => (x < 18 ? 'jad4' : 'jad1'));
    g.rect(3, 4, 18, 2, 'gol4'); g.rect(2, 3, 20, 1, 'gol3'); g.rect(5, 8, 14, 1, 'gol3');
    g.rect(8, 9, 8, 8, (x, y) => ((x + y) % 3 === 0 ? 'tea5' : 'tea4'));
  },
  player(g) {
    g.poly([[5, 3], [19, 3], [19, 12], [12, 21], [5, 12]], (x, y) => (x < 9 ? 'gol5' : x > 15 ? 'gol3' : 'gol4'));
    g.ellipse(12, 9, 3, 3, 'red3'); g.set(11, 8, 'red5');
  },
  event(g) {
    g.poly([[12, 1], [22, 12], [12, 23], [2, 12]], (x, y) => (x + y < 22 ? 'gol4' : 'gol3'));
    g.rect(11, 6, 3, 8, 'red1'); g.rect(11, 16, 3, 3, 'red1'); g.set(7, 9, 'gol5'); g.set(8, 8, 'gol5'); g.set(9, 7, 'gol5');
  },
  lock(g) {
    g.ellipse(12, 9, 5, 5, 'gry4'); g.ellipse(12, 9, 3, 3, null);
    for (let y = 5; y < 13; y++) for (let x = 9; x < 16; x++) if (Math.hypot(x - 12, y - 9) < 3) g.clear(x, y);
    g.rect(6, 11, 13, 10, (x, y) => (x < 9 ? 'gol4' : x > 15 ? 'gol2' : 'gol3')); g.rect(6, 11, 13, 1, 'gol5');
    g.rect(11, 14, 3, 2, 'ink1'); g.rect(12, 16, 1, 2, 'ink1');
  },
  secret(g) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - 11.5, dy = (y - 12) * 0.85, r = Math.hypot(dx, dy);
      if (r > 9) continue;
      g.set(x, y, r > 7.4 ? 'gol4' : cyc(['tea2', 'tea4', 'tea5', 'tea3'], Math.atan2(dy, dx) / 6.2832 * 2 - r / 5, x, y));
    }
    g.rect(11, 11, 2, 2, 'jad4'); g.set(4, 4, 'tea5'); g.set(19, 5, 'gol5'); g.set(20, 19, 'tea5'); g.set(3, 18, 'gol5');
  },
};
const HOUSE_C = { r: 'red4', R: 'red2', w: 'jad3', W: 'jad1', d: 'brn1' };
const TREE_C = { l: 'grn4', m: 'grn3', d: 'grn2', o: 'grn1', t: 'brn2' };

async function genIcons() {
  const out = {};
  for (const [id, fn] of Object.entries(ICONS)) {
    const g = new Img(S, S); fn(g); outline(g, 'ink0');
    out[id] = g;
    await g.save(path.join(OUT_UI, `mapicon_${id}.png`));
  }
  return out;
}

// ───────────────────────── 输出 ─────────────────────────
async function upscale(img, k, file) {
  await sharp(Buffer.from(img.d.buffer), { raw: { width: img.w, height: img.h, channels: 4 } })
    .resize(img.w * k, img.h * k, { kernel: 'nearest' }).png().toFile(file);
}
async function main() {
  fs.mkdirSync(OUT_MAP, { recursive: true }); fs.mkdirSync(OUT_UI, { recursive: true });
  if (PREVIEW) fs.mkdirSync(PREVIEW_DIR, { recursive: true });
  const icons = await genIcons();
  if (PREVIEW) { // 图标预览：一排放大 4 倍
    const ids = Object.keys(icons), sheet = new Img(ids.length * 26 + 2, 28).fill('grn3');
    sheet.rect(sheet.w >> 1, 0, sheet.w, 28, 'blu2');
    ids.forEach((id, k) => sheet.draw(icons[id], 2 + k * 26, 2));
    await upscale(sheet, 4, path.join(PREVIEW_DIR, 'icons.png'));
  }
  for (let wi = 0; wi < THEMES.length; wi++) {
    if (ONLY_SET && !ONLY_SET.has(wi)) continue;
    const { img, meta, regs } = genWorld(wi);
    await img.save(path.join(OUT_MAP, `worldmap_${wi}.png`));
    fs.writeFileSync(path.join(OUT_MAP, `worldmap_${wi}.json`), JSON.stringify(meta));
    if (PREVIEW) {
      await upscale(img, 2, path.join(PREVIEW_DIR, `world_${wi}_x2.png`));
      const marked = img.clone();
      for (const r of regs) marked.draw(icons[r.type], r.px - 12, r.py - 14);
      await upscale(marked, 2, path.join(PREVIEW_DIR, `world_${wi}_icons_x2.png`));
      // 四个象限的 3 倍裁切，便于检查细节
      for (let q = 0; q < 4; q++) {
        const cw = W / 2, ch = H / 2, crop = new Img(cw, ch), ox = (q & 1) * cw, oy = (q >> 1) * ch;
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) crop.set(x, y, marked.get(ox + x, oy + y));
        await upscale(crop, 3, path.join(PREVIEW_DIR, `world_${wi}_q${q}_x3.png`));
      }
    }
    console.log(`worldmap_${wi}: ${regs.length} 个地点`);
  }
}
await main();
