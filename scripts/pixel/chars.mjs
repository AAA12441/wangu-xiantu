// 人物半身像 80×96（男女各16）、妖兽与首领 96×96
import { Img, R, outline, shadeEdges, sphereShade, dith, bayer, rng } from './lib.mjs';

// ================= 人物 =================
const HAIR = { blk: ['ink0', 'ink1', 'ink2', 'ink3', 'ink4'], brn: ['brn0', 'brn1', 'brn2', 'brn3', 'brn4'], wht: ['jad0', 'jad1', 'jad2', 'jad3', 'jad4'], gry: ['gry1', 'gry2', 'gry3', 'gry4', 'gry5'], blu: ['blu0', 'blu1', 'blu2', 'blu3', 'blu4'], pur: ['pur0', 'pur1', 'pur2', 'pur3', 'pur4'] };
const CX = 40, CY = 42, RX = 14, RY = 17;

function inHead(x, y, grow = 0) { const dx = (x - CX) / (RX + grow), dy = (y - CY) / (RY + grow); return dx * dx + dy * dy <= 1; }

/** c: { sex, hair, hairC, robe, robe2, skin, age, brow, eye, mouth, acc, beard, scar } */
export function person(c) {
  const g = new Img(80, 96), hr = HAIR[c.hairC || 'blk'], rb = R[c.robe || 'tea'], rb2 = R[c.robe2 || 'jad'], sk = c.skin === 1 ? ['sk0', 'sk0', 'sk1', 'sk2', 'sk3'] : ['sk0', 'sk1', 'sk2', 'sk3', 'sk4'];
  const long = c.sex === 1 || ['long', 'loose'].includes(c.hair);
  // 1. 背后长发
  if (long && c.hair !== 'veilhood') { const w = c.hair === 'ponyside' ? 13 : 18, bot = c.hair === 'bunhigh' || c.hair === 'twin' ? 70 : 84; g.poly([[CX - w, 34], [CX + w, 34], [CX + w + 3, bot], [CX + 6, bot + 4], [CX - 6, bot + 4], [CX - w - 3, bot]], (x, y) => dith(hr.slice(0, 4), 0.55 - (x - CX) / 60 + (y - 34) / 300, x, y)); }
  if (c.hair === 'ponyside') g.poly([[CX + 12, 30], [CX + 20, 34], [CX + 22, 70], [CX + 16, 82], [CX + 12, 60]], hr[2]);
  // 2. 身体与衣袍（交领右衽）
  const body = [[4, 96], [8, 80], [22, 70], [33, 66], [47, 66], [58, 70], [72, 80], [76, 96]];
  g.poly(body, (x, y) => { const t = 0.6 - (x - 40) / 70; return t > 0.75 ? rb[4] : t > 0.45 ? rb[3] : t > 0.38 && bayer(x, y) < 0.5 ? rb[3] : rb[2]; });
  if (c.acc === 'armor') { g.poly([[8, 80], [22, 70], [30, 70], [26, 86], [10, 88]], rb[3]); g.poly([[72, 80], [58, 70], [50, 70], [54, 86], [70, 88]], rb[2]); for (let y = 78; y < 96; y += 4) g.line(26, y, 54, y, rb[1]); }
  if (c.acc === 'fur') for (let x = 10; x < 70; x += 3) g.poly([[x, 72 + Math.abs(x - 40) / 5], [x + 4, 72 + Math.abs(x - 40) / 5], [x + 2, 79 + Math.abs(x - 40) / 5 + (x % 2) * 2]], 'brn3');
  // 衣领
  g.poly([[30, 66], [36, 66], [46, 86], [42, 90]], rb2[3]); g.poly([[50, 66], [44, 66], [41, 79], [43, 81]], rb2[2]);
  g.line(30, 66, 44, 90, rb2[4]); g.line(50, 66, 42, 81, rb2[1]);
  g.line(42, 88, 76, 96, rb[1]);
  if (c.acc !== 'fur') { g.rect(4, 90, 72, 3, c.belt || 'gol2'); g.rect(4, 90, 72, 1, c.belt ? R[c.belt.slice(0, 3)][4] : 'gol3'); }
  if (c.acc === 'sword') { g.line(62, 96, 72, 62, 'brn2', 2); g.line(70, 66, 76, 64, 'gol3', 2); g.line(73, 62, 78, 48, 'gry4', 2); }
  if (c.acc === 'bow') { g.curve([[66, 96], [80, 74], [70, 48]], 'brn3', 2); g.line(66, 96, 70, 48, 'jad2'); }
  if (c.acc === 'book') { g.rect(50, 80, 16, 12, 'jad3'); g.rect(57, 80, 2, 12, 'brn2'); for (let y = 83; y < 90; y += 2) { g.line(52, y, 55, y, 'gry2'); g.line(60, y, 64, y, 'gry2'); } }
  if (c.acc === 'furnace') { g.ellipse(58, 88, 9, 7, sphereShade(58, 86, 9, R.brn, 2)); g.rect(53, 79, 10, 3, 'brn2'); g.set(57, 76, 'red4'); g.set(58, 75, 'red5'); g.set(59, 77, 'red3'); }
  if (c.acc === 'beads') for (let i = 0; i < 11; i++) g.circle(28 + i * 2.4, 70 + Math.sin(i / 10 * Math.PI) * 8, 1.2, 'brn3');
  if (c.acc === 'silver') { for (let i = 0; i < 9; i++) g.set(30 + i * 2.5, 69 + Math.sin(i / 8 * Math.PI) * 5, 'gry5'); }
  // 3. 脖子
  g.rect(35, 54, 10, 13, sk[2]); g.rect(35, 54, 3, 13, sk[3]); g.rect(35, 62, 10, 2, sk[1]);
  // 4. 耳朵与头
  for (const ex of [CX - RX, CX + RX]) g.ellipse(ex, 45, 2.5, 4, sk[2]);
  g.ellipse(CX, CY, RX, RY, (x, y) => { const dx = (x - CX) / RX, dy = (y - CY) / RY; if (dx > 0.62 || dy > 0.86 || (dx > 0.45 && bayer(x, y) < 0.5)) return sk[2]; if (dx < -0.45 && dy < -0.1 && dy > -0.7) return sk[4]; return sk[3]; });
  if (c.acc === 'earring' || c.sex === 1 && c.acc !== 'veil') { g.set(CX - RX, 50, 'gol4'); g.set(CX - RX, 51, 'gol3'); g.set(CX + RX, 50, 'gol4'); g.set(CX + RX, 51, 'gol3'); }
  // 5. 五官
  const eyeY = 45, ew = c.eye === 'narrow' ? 1 : 2;
  for (const [x0, dir] of [[31, 1], [44, -1]]) {
    g.rect(x0, eyeY, 5, 1, 'ink0');
    if (ew > 1) { const ic = c.eyeC || 'ink1'; g.set(x0, eyeY + 1, 'jad3'); g.rect(x0 + 1, eyeY + 1, 3, 2, ic); g.set(x0 + 4, eyeY + 1, 'jad3'); g.set(x0 + 1, eyeY + 1, 'jad4'); g.set(x0 + 2, eyeY + 2, c.eyeC === 'pur3' ? 'pur4' : 'ink0'); g.set(x0 + 3, eyeY + 2, ic); g.set(x0, eyeY + 2, 'sk2'); g.set(x0 + 4, eyeY + 2, 'sk2'); }
    else { g.rect(x0 + 1, eyeY + 1, 3, 1, 'ink1'); g.set(x0 + 2, eyeY + 1, 'ink0'); }
    // 眉
    const b = c.brow || 'calm', by = eyeY - 4;
    if (b === 'calm') g.line(x0, by, x0 + 4, by, hr[1]);
    else if (b === 'fierce') g.line(x0 + (dir > 0 ? 0 : 4), by - 1, x0 + (dir > 0 ? 4 : 0), by + 1, hr[0]);
    else if (b === 'soft') { g.line(x0 + (dir > 0 ? 0 : 4), by + 1, x0 + 2, by, hr[1]); g.line(x0 + 2, by, x0 + (dir > 0 ? 4 : 0), by, hr[1]); }
    else if (b === 'sly') g.line(x0 + (dir > 0 ? 0 : 4), by, x0 + (dir > 0 ? 4 : 0), by - 2, hr[1]);
    if (c.sex === 1 && ew > 1) g.set(x0 + (dir > 0 ? -1 : 5), eyeY, 'ink0');
  }
  g.set(40, 51, 'sk1'); g.set(41, 51, 'sk1'); g.set(39, 52, 'sk2');
  const m = c.mouth || 'flat';
  if (m === 'flat') g.line(c.sex ? 38 : 37, 55, c.sex ? 41 : 42, 55, c.sex ? 'red3' : 'sk0');
  else if (m === 'smile') { g.line(38, 55, 41, 55, c.sex ? 'red3' : 'sk0'); g.set(37, 54, c.sex ? 'red3' : 'sk0'); g.set(42, 54, c.sex ? 'red3' : 'sk0'); }
  else if (m === 'frown') { g.line(37, 55, 42, 55, 'sk0'); g.set(36, 56, 'sk0'); g.set(43, 56, 'sk0'); }
  else if (m === 'smirk') { g.line(37, 55, 41, 55, 'sk0'); g.set(42, 54, 'sk0'); g.set(43, 53, 'sk0'); }
  if ((c.age || 0) >= 2) { g.line(29, 49, 31, 50, 'sk1'); g.line(49, 50, 51, 49, 'sk1'); g.line(34, 38, 38, 38, 'sk1'); g.line(42, 38, 46, 38, 'sk1'); g.line(35, 53, 34, 56, 'sk1'); g.line(45, 53, 46, 56, 'sk1'); }
  if (c.age === 1) { g.line(35, 53, 34, 55, 'sk1'); g.line(45, 53, 46, 55, 'sk1'); }
  if (c.scar) g.line(46, 40, 51, 50, 'red2');
  if (c.blush) { g.set(31, 50, 'red4'); g.set(32, 50, 'red4'); g.set(48, 50, 'red4'); g.set(49, 50, 'red4'); }
  // 6. 胡须
  if (c.beard === 'goatee') g.poly([[37, 57], [43, 57], [41, 66], [39, 66]], hr[2]);
  if (c.beard === 'full') { g.poly([[27, 48], [30, 56], [36, 60], [44, 60], [50, 56], [53, 48], [53, 60], [46, 72], [40, 76], [34, 72], [27, 60]], (x, y) => dith(hr.slice(1, 5), 0.6 - (x - 40) / 60, x, y)); g.line(37, 56, 43, 56, 'sk1'); }
  if (c.beard === 'long') { g.poly([[34, 56], [46, 56], [44, 74], [40, 82], [36, 74]], (x, y) => dith(hr.slice(2, 5), 0.7 - (x - 40) / 30, x, y)); g.line(33, 54, 37, 53, hr[2]); g.line(43, 53, 47, 54, hr[2]); }
  // 7. 头发前层
  const cap = hl => g.ellipse(CX, CY - 2, RX + 2, RY + 2, (x, y) => y < hl(x) ? dith(hr.slice(1, 5), 0.6 - (x - CX) / 40 - (y - 22) / 60, x, y) : g.get(x, y));
  const h = c.hair;
  if (h === 'bald') { g.each((x, y) => { if (inHead(x, y) && y < 30 && bayer(x, y) > 0.8) g.set(x, y, 'sk1'); }); for (const [x, y] of [[36, 28], [40, 27], [44, 28], [38, 31], [42, 31]]) g.set(x, y, 'gol3'); }
  else if (h === 'messy') { cap(x => 35 + ((x * 7) % 5) - Math.abs(x - 40) * 0.1); for (let i = 0; i < 8; i++) { const x = 27 + i * 3.6; g.poly([[x, 28], [x + 4, 27], [x + 1 + (i % 2) * 2, 18 + (i % 3) * 2]], hr[2 + (i % 2)]); } }
  else if (h === 'part') { cap(x => 33 + Math.abs(x - 40) * 0.42 - (x === 40 || x === 41 ? 3 : 0)); }
  else if (h === 'bangs') { cap(x => 39 - ((x >> 1) % 2) * 2 - (Math.abs(x - 40) > 10 ? -4 : 0)); }
  else cap(x => 34 + Math.abs(x - 40) * 0.38);
  // 发髻、冠、发饰
  const bun = (x, y, r) => { g.circle(x, y, r, sphereShade(x, y, r, hr, 2)); };
  if (['topknot', 'crown', 'pin'].includes(h) || (c.sex === 0 && ['part', 'long'].includes(h) && !c.hat)) { bun(40, 22, 5); g.rect(35, 25, 10, 2, 'gol3'); }
  if (h === 'crown') { g.poly([[33, 24], [47, 24], [45, 14], [40, 11], [35, 14]], (x, y) => dith(R.gol.slice(2, 6), 0.8 - (x - 33) / 18, x, y)); g.line(28, 20, 52, 20, 'gol4'); g.set(40, 15, 'red4'); }
  if (h === 'pin' || h === 'bunhigh') { if (h === 'bunhigh') { bun(40, 20, 7); bun(40, 13, 4); } g.line(30, 22, 52, 14, 'gol4'); g.circle(52, 14, 1.5, 'red4'); g.set(53, 16, 'gol3'); g.set(53, 18, 'gol3'); }
  if (h === 'twin') { bun(29, 25, 4.5); bun(51, 25, 4.5); for (const x of [29, 51]) { g.rect(x - 3, 28, 7, 1, 'red4'); g.line(x + (x < 40 ? -3 : 3), 29, x + (x < 40 ? -5 : 5), 37, 'red3'); } }
  if (h === 'ponyside') { bun(52, 24, 4); g.rect(50, 27, 5, 2, 'tea3'); }
  if (h === 'flower') { for (const [x, y, col] of [[30, 26, 'red4'], [33, 24, 'pur4'], [28, 29, 'red5']]) { g.circle(x, y, 2, col); g.set(x, y, 'gol4'); } }
  if (h === 'band') { g.line(25, 34, 55, 34, c.bandC || 'red3', 2); g.line(25, 36, 20, 46, c.bandC || 'red3'); }
  if (h === 'nun') { g.ellipse(CX, CY - 4, RX + 3, RY - 1, (x, y) => y < 36 ? dith(R.jad.slice(1, 5), 0.7 - (x - 40) / 40, x, y) : g.get(x, y)); g.poly([[24, 34], [27, 34], [24, 70], [18, 70]], 'jad2'); g.poly([[56, 34], [53, 34], [56, 70], [62, 70]], 'jad1'); }
  if (h === 'veilhood') { g.ellipse(CX, CY - 2, RX + 4, RY + 3, (x, y) => (!inHead(x, y, -1) || y < 36) ? dith(R.pur.slice(0, 4), 0.6 - (x - 40) / 40, x, y) : g.get(x, y)); g.poly([[20, 40], [26, 40], [22, 74], [12, 80]], 'pur1'); g.poly([[60, 40], [54, 40], [58, 74], [68, 80]], 'pur1'); }
  if (c.hat === 'straw') { g.poly([[8, 34], [40, 12], [72, 34], [66, 37], [14, 37]], (x, y) => dith(R.brn.slice(2, 6), 0.75 - (x - 8) / 80 - (y - 12) / 60, x, y)); for (let x = 16; x < 66; x += 5) g.line(40, 13, x, 36, 'brn2'); g.rect(14, 37, 52, 3, 'ink1'); g.each((x, y) => { if (inHead(x, y) && y < 46 && y >= 40 && bayer(x, y) < 0.5) g.set(x, y, 'sk1'); }); }
  if (c.acc === 'veil') g.poly([[25, 50], [55, 50], [54, 64], [40, 68], [26, 64]], (x, y) => dith(['pur3', 'pur4', 'pur5'], 0.6 - (x - 40) / 50 + (bayer(x, y) < 0.2 ? 0.3 : 0), x, y));
  if (c.acc === 'mark') { g.set(40, 37, 'red4'); g.set(40, 38, 'red3'); g.set(39, 37, 'red3'); g.set(41, 37, 'red3'); }
  outline(g, 'ink0');
  return g;
}

const M = [
  { hair: 'part', brow: 'calm', mouth: 'flat', robe: 'tea', robe2: 'jad' },                                // 沉稳青年
  { hair: 'messy', brow: 'fierce', mouth: 'smirk', robe: 'red', robe2: 'ink', hairC: 'blk', acc: 'band' }, // 好战少年
  { hair: 'topknot', brow: 'sly', eye: 'narrow', mouth: 'smirk', robe: 'gol', robe2: 'brn', age: 1, beard: 'goatee' }, // 精明中年
  { hair: 'part', brow: 'soft', mouth: 'smile', robe: 'grn', robe2: 'jad', hairC: 'brn' },                  // 仁厚青年
  { hair: 'long', brow: 'calm', eye: 'narrow', mouth: 'flat', robe: 'jad', robe2: 'blu', hairC: 'wht' },   // 孤傲白衣
  { hair: 'topknot', brow: 'sly', eye: 'narrow', mouth: 'frown', robe: 'pur', robe2: 'ink', age: 1, scar: 1 }, // 阴鸷中年
  { hair: 'topknot', brow: 'soft', mouth: 'flat', robe: 'brn', robe2: 'jad', hairC: 'wht', age: 2, beard: 'long' }, // 老者
  { hair: 'messy', brow: 'calm', mouth: 'smile', robe: 'blu', robe2: 'gol', hairC: 'brn', blush: 0 },     // 意气少年
  { hair: 'long', brow: 'fierce', mouth: 'frown', robe: 'brn', robe2: 'gry', hairC: 'gry', age: 1, scar: 1, beard: 'goatee' }, // 散修
  { hair: 'crown', brow: 'calm', mouth: 'smirk', robe: 'pur', robe2: 'gol', belt: 'gol3' },                // 世家子
  { hair: 'band', brow: 'fierce', mouth: 'frown', robe: 'brn', robe2: 'brn', acc: 'fur', beard: 'full', skin: 1 }, // 蛮荒
  { hair: 'pin', brow: 'fierce', eye: 'narrow', mouth: 'flat', robe: 'ink', robe2: 'tea', acc: 'sword' },   // 剑修
  { hair: 'part', brow: 'soft', mouth: 'smile', robe: 'tea', robe2: 'jad', acc: 'book', hairC: 'blk' },     // 儒雅
  { hair: 'bald', brow: 'soft', eye: 'narrow', mouth: 'flat', robe: 'gol', robe2: 'red', acc: 'beads', skin: 1, age: 1 }, // 苦行
  { hair: 'long', hat: 'straw', brow: 'calm', mouth: 'flat', robe: 'gry', robe2: 'ink' },                    // 斗笠
  { hair: 'crown', brow: 'fierce', mouth: 'frown', robe: 'blu', robe2: 'gol', hairC: 'gry', age: 2, beard: 'long', acc: 'armor' }, // 长老
];
const F = [
  { hair: 'long', brow: 'calm', eye: 'narrow', mouth: 'flat', robe: 'blu', robe2: 'jad', hairC: 'blk' },   // 清冷
  { hair: 'ponyside', brow: 'fierce', mouth: 'smirk', robe: 'red', robe2: 'jad', acc: 'sword' },            // 英气
  { hair: 'bunhigh', brow: 'sly', mouth: 'smirk', robe: 'pur', robe2: 'gol', blush: 1 },                    // 妩媚
  { hair: 'flower', brow: 'soft', mouth: 'smile', robe: 'grn', robe2: 'jad', hairC: 'brn' },                // 医修
  { hair: 'long', brow: 'calm', eye: 'narrow', mouth: 'flat', robe: 'jad', robe2: 'jad', hairC: 'wht', acc: 'mark' }, // 白衣
  { hair: 'pin', brow: 'fierce', eye: 'narrow', mouth: 'frown', robe: 'ink', robe2: 'red' },                 // 黑衣
  { hair: 'bunhigh', brow: 'soft', mouth: 'smile', robe: 'brn', robe2: 'jad', hairC: 'wht', age: 2 },       // 老妪
  { hair: 'twin', brow: 'soft', mouth: 'smile', robe: 'red', robe2: 'gol', blush: 1, hairC: 'brn' },        // 活泼
  { hair: 'band', brow: 'fierce', mouth: 'flat', robe: 'brn', robe2: 'gry', hairC: 'brn', bandC: 'tea3', scar: 1 }, // 女散修
  { hair: 'bunhigh', brow: 'calm', mouth: 'flat', robe: 'gol', robe2: 'red', belt: 'red3' },                // 贵女
  { hair: 'long', brow: 'calm', mouth: 'smile', robe: 'tea', robe2: 'gol', acc: 'silver', skin: 1, hairC: 'blk' }, // 异族
  { hair: 'veilhood', brow: 'calm', eye: 'narrow', robe: 'pur', robe2: 'ink', acc: 'veil', eyeC: 'pur3' },   // 面纱
  { hair: 'pin', brow: 'soft', mouth: 'flat', robe: 'tea', robe2: 'brn', acc: 'furnace' },                   // 丹师
  { hair: 'nun', brow: 'soft', eye: 'narrow', mouth: 'flat', robe: 'jad', robe2: 'gry', acc: 'beads' },      // 女尼
  { hair: 'ponyside', brow: 'fierce', mouth: 'flat', robe: 'grn', robe2: 'brn', acc: 'bow', hairC: 'blk' }, // 猎手
  { hair: 'crown', brow: 'fierce', mouth: 'frown', robe: 'pur', robe2: 'gol', hairC: 'gry', age: 1, belt: 'gol3' }, // 女宗主
];

// ================= 妖兽 =================
const B = 96;
const tube = (g, pts, r0, r1, col, steps = 60) => { for (let i = 0; i <= steps; i++) { const t = i / steps; let q = pts.map(a => a.slice()); while (q.length > 1) q = q.slice(1).map((b, k) => [q[k][0] + (b[0] - q[k][0]) * t, q[k][1] + (b[1] - q[k][1]) * t]); const r = r0 + (r1 - r0) * t; g.circle(q[0][0], q[0][1], r, typeof col === 'function' ? col : col); } };
const fur = (cx, cy, r, ramp = R.gry, base = 2) => sphereShade(cx, cy, r, ramp, base, -0.6, -0.7, 3);
const eyes = (g, pts, c, big = 1) => { for (const [x, y] of pts) { g.rect(x, y, 2 + big, 2, c); g.set(x, y, 'jad4'); } };
const spikes = (g, from, to, n, len, c) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t; g.poly([[x - 2.5, y + 1], [x + 2.5, y + 1], [x + 1, y - len]], c); } };

function finish(g, boss, eyeC) { shadeEdges(g, R.gry); outline(g, 'ink0'); if (boss) { const m = g.clone(); m.each((x, y) => { if (m.a(x, y)) return; for (let r = 1; r <= 3; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (m.a(x + dx, y + dy)) { if (bayer(x, y) < 0.6 / r) g.set(x, y, r === 1 ? 'red3' : 'red2'); return; } }); } void eyeC; return g; }
const horns = (g, pts) => { for (const [x, y, dx] of pts) { g.poly([[x - 3, y + 2], [x + 3, y + 2], [x + dx, y - 12]], (px, py) => dith(R.gol.slice(2, 6), 0.8 - (py - y + 12) / 16, px, py)); } };

export const BEAST = {
  wolf: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'gol4';
    tube(g, [[20, 62], [6, 56], [8, 38]], 6, 3, 'gry2'); // 尾
    g.ellipse(46, 58, 28, 16, fur(46, 56, 28)); spikes(g, [28, 44], [64, 44], 7, boss ? 10 : 7, 'gry3');
    for (const [x, h] of [[26, 0], [36, 2], [56, 2], [66, 0]]) { g.rect(x, 66, 7, 22 - h, x % 20 < 10 ? 'gry2' : 'gry1'); g.rect(x - 1, 86 - h, 9, 3, 'gry3'); for (let k = 0; k < 3; k++) g.set(x + k * 3, 89 - h, 'jad3'); }
    g.ellipse(74, 40, 15, 13, fur(74, 38, 15)); g.poly([[78, 42], [95, 46], [93, 54], [78, 54]], 'gry3'); g.poly([[80, 52], [93, 53], [90, 58], [80, 57]], 'gry1');
    g.poly([[64, 32], [66, 14], [74, 28]], 'gry2'); g.poly([[76, 28], [82, 12], [86, 30]], 'gry3'); g.set(81, 18, 'red2'); g.set(67, 20, 'red2');
    for (const x of [83, 89]) { g.poly([[x, 54], [x + 2, 54], [x + 1, 59]], 'jad4'); }
    eyes(g, [[78, 37]], e); g.line(74, 34, 82, 36, 'ink0'); if (boss) { horns(g, [[70, 28, -4], [80, 26, 4]]); g.line(60, 50, 52, 62, 'red2'); g.line(61, 52, 53, 64, 'red1'); }
    return finish(g, boss); },
  snake: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'gol4';
    const body = (x, y) => { const s = ((x + y * 2) >> 2) % 2; return dith(R.gry.slice(1, 5), 0.55 - (x - 48) / 120 + (s ? 0.12 : 0), x, y); };
    tube(g, [[10, 84], [30, 92], [80, 92], [86, 74], [70, 64], [30, 70], [20, 56], [36, 44]], 3, 11, body, 120);
    tube(g, [[36, 44], [56, 38], [60, 22]], 11, 9, body); g.ellipse(64, 20, 14, 9, fur(64, 18, 14));
    g.poly([[62, 12], [80, 16], [82, 24], [66, 28]], 'gry3'); g.poly([[70, 26], [84, 25], [80, 32], [68, 30]], 'red2');
    g.poly([[74, 27], [76, 27], [75, 35]], 'jad4'); g.poly([[79, 27], [81, 27], [80, 33]], 'jad4'); g.line(82, 30, 88, 34, 'red3'); g.line(88, 34, 90, 32, 'red3'); g.line(88, 34, 90, 36, 'red3');
    for (let i = 0; i < 6; i++) g.line(42 + i * 2, 50 - i * 4, 50 + i * 2, 50 - i * 4, 'jad2');
    eyes(g, [[66, 15]], e); if (boss) { horns(g, [[58, 12, -6], [66, 10, 2]]); spikes(g, [44, 44], [58, 30], 4, 6, 'gry4'); }
    return finish(g, boss); },
  bird: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'gol4';
    for (const s of [-1, 1]) { const x0 = 48; g.poly([[x0 + s * 8, 36], [x0 + s * 46, 14], [x0 + s * 44, 24], [x0 + s * 47, 30], [x0 + s * 40, 38], [x0 + s * 42, 46], [x0 + s * 30, 52], [x0 + s * 10, 54]], (x, y) => dith(R.gry.slice(1, 5), 0.5 - s * (x - 48) / 120 + (bayer(x, y) < 0.1 ? 0.2 : 0), x, y));
      for (let k = 0; k < 4; k++) g.line(x0 + s * 12, 40 + k * 3, x0 + s * (40 - k * 4), 22 + k * 7, 'gry1'); }
    g.ellipse(48, 52, 11, 18, fur(48, 50, 11)); g.poly([[40, 66], [56, 66], [62, 88], [48, 82], [34, 88]], 'gry2'); for (let i = 0; i < 4; i++) g.line(38 + i * 6, 70, 36 + i * 7, 86, 'gry1');
    g.circle(48, 30, 8, fur(48, 28, 8)); g.poly([[45, 34], [51, 34], [48, 44]], 'gol3'); g.line(48, 34, 48, 43, 'gol1');
    for (const x of [42, 54]) { g.line(x, 68, x, 74, 'gol2', 2); g.line(x - 3, 76, x + 3, 76, 'gol3'); g.set(x - 3, 77, 'ink0'); g.set(x + 3, 77, 'ink0'); }
    eyes(g, [[43, 27], [50, 27]], e, 0); if (boss) { for (const x of [42, 48, 54]) g.poly([[x - 2, 23], [x + 2, 23], [x, 12 + Math.abs(x - 48) / 2]], 'gol4'); }
    return finish(g, boss); },
  ape: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'gol4';
    for (const s of [-1, 1]) { tube(g, [[48 + s * 22, 40], [48 + s * 36, 62], [48 + s * 34, 84]], 8, 7, fur(48 + s * 30, 60, 20)); g.ellipse(48 + s * 34, 86, 8, 6, 'gry2'); }
    g.ellipse(48, 60, 24, 24, fur(48, 56, 24)); g.ellipse(48, 66, 13, 14, 'gry3'); for (let y = 58; y < 78; y += 4) g.line(40, y, 56, y, 'gry2');
    g.rect(32, 82, 12, 10, 'gry2'); g.rect(52, 82, 12, 10, 'gry2');
    g.ellipse(48, 30, 13, 12, fur(48, 28, 13)); g.ellipse(48, 36, 8, 6, 'gry4'); g.rect(36, 24, 24, 3, 'gry1'); g.line(44, 39, 52, 39, 'ink0'); g.set(45, 34, 'ink1'); g.set(51, 34, 'ink1');
    eyes(g, [[40, 27], [53, 27]], e, 0); if (boss) { g.poly([[36, 20], [60, 20], [58, 10], [53, 15], [48, 8], [43, 15], [38, 10]], 'gol3'); g.line(30, 52, 40, 64, 'red2'); g.line(58, 50, 64, 60, 'red2'); }
    return finish(g, boss); },
  turtle: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'gol4';
    for (const [x, y] of [[22, 74], [74, 74], [30, 82], [66, 82]]) { g.ellipse(x, y, 8, 6, 'gry2'); for (let k = -1; k <= 1; k++) g.set(x + k * 3, y + 5, 'jad3'); }
    tube(g, [[84, 66], [92, 72]], 4, 2, 'gry2');
    g.ellipse(48, 58, 34, 22, 'gry1'); g.ellipse(48, 54, 32, 22, fur(44, 46, 34));
    for (const [hx, hy] of [[48, 46], [34, 50], [62, 50], [40, 62], [56, 62], [26, 60], [70, 60], [48, 36]]) g.poly([...Array(6)].map((_, i) => [hx + 6 * Math.cos(i * Math.PI / 3), hy + 5 * Math.sin(i * Math.PI / 3)]), (x, y) => (Math.abs(x - hx) + Math.abs(y - hy) > 6 ? 'gry1' : g.get(x, y)));
    g.rect(16, 70, 64, 4, 'gry3'); tube(g, [[20, 62], [10, 58], [8, 50]], 7, 9, fur(8, 50, 10)); g.ellipse(6, 50, 10, 8, fur(6, 48, 10));
    eyes(g, [[1, 46]], e); g.line(0, 53, 6, 54, 'ink0'); if (boss) { spikes(g, [22, 38], [74, 38], 8, 10, 'gry4'); g.line(38, 40, 50, 66, 'red2'); }
    return finish(g, boss); },
  ghost: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'tea4';
    const cloak = (x, y) => dith(['ink1', 'gry0', 'gry1', 'gry2', 'gry3'], 0.6 - (x - 48) / 70 - (y - 20) / 200, x, y);
    g.poly([[48, 8], [64, 18], [70, 44], [80, 70], [86, 92], [76, 86], [70, 94], [62, 86], [54, 94], [46, 86], [38, 94], [30, 86], [22, 92], [16, 86], [26, 66], [28, 40], [34, 16]], cloak);
    for (const s of [-1, 1]) g.poly([[48 + s * 16, 40], [48 + s * 40, 52], [48 + s * 44, 62], [48 + s * 36, 60], [48 + s * 20, 56]], cloak);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.line(48 + s * 40, 60, 48 + s * (44 + k * 2), 66 + k * 2, 'gry3');
    g.ellipse(48, 28, 11, 13, 'ink0'); eyes(g, [[41, 26], [52, 26]], e, 1); g.line(44, 36, 52, 36, 'gry2');
    for (const [x, y] of [[20, 20], [78, 26], [14, 46], [84, 44]]) g.set(x, y, e);
    if (boss) { g.poly([[36, 12], [60, 12], [58, 2], [54, 8], [48, 0], [42, 8], [38, 2]], 'gol3'); g.rect(36, 12, 24, 2, 'gol2'); }
    outline(g, 'ink0'); if (boss) finish(g, true); return g; },
  dragon: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'gol4';
    const sc = (x, y) => { const s = ((x + y) >> 2) % 2; return dith(R.gry.slice(1, 5), 0.55 - (x - 48) / 110 + (s ? 0.1 : 0), x, y); };
    tube(g, [[8, 90], [30, 70], [72, 92], [88, 62], [58, 48], [30, 52], [36, 28]], 3, 10, sc, 140);
    spikes(g, [50, 48], [80, 64], 5, 6, 'gry4');
    for (const [x, y] of [[40, 76], [66, 84], [76, 56]]) { g.line(x, y, x + 4, y + 8, 'gry2', 2); for (let k = -1; k <= 1; k++) g.line(x + 4, y + 8, x + 4 + k * 3, y + 12, 'jad3'); }
    g.ellipse(42, 22, 14, 10, fur(42, 20, 14)); g.poly([[48, 20], [64, 22], [64, 30], [48, 32]], 'gry3'); g.poly([[50, 30], [64, 30], [60, 35], [50, 34]], 'gry1');
    g.poly([[34, 14], [30, -2], [40, 12]], 'gol3'); g.curve([[62, 30], [74, 34], [80, 28]], 'jad2'); g.curve([[60, 22], [72, 16], [78, 20]], 'jad2');
    g.poly([[56, 31], [58, 31], [57, 35]], 'jad4'); eyes(g, [[44, 18]], e);
    if (boss) { horns(g, [[42, 12, 6]]); spikes(g, [26, 26], [36, 14], 3, 5, 'gry4'); }
    return finish(g, boss); },
  golem: boss => { const g = new Img(B, B), e = boss ? 'red4' : 'tea4';
    const st = (x, y) => dith(R.gry.slice(1, 5), 0.6 - (x - 48) / 90 - (y - 20) / 220 + (((x >> 3) + (y >> 3)) % 2 ? 0.08 : 0), x, y);
    for (const s of [-1, 1]) { g.rect(48 + s * 30 - 8, 34, 16, 30, st); g.rect(48 + s * 32 - 9, 64, 18, 14, st); }
    g.rect(26, 30, 44, 40, st); g.rect(30, 70, 14, 22, st); g.rect(52, 70, 14, 22, st); g.rect(34, 8, 28, 22, st);
    for (const [a, b, c, d] of [[34, 40, 48, 50], [48, 50, 62, 40], [48, 50, 48, 64], [36, 82, 40, 90], [58, 80, 60, 88]]) g.line(a, b, c, d, e);
    g.rect(38, 16, 6, 3, e); g.rect(52, 16, 6, 3, e); g.rect(40, 24, 16, 2, 'gry0');
    for (const [x, y] of [[30, 34], [62, 58], [44, 72]]) g.line(x, y, x + 5, y + 3, 'gry0');
    if (boss) { spikes(g, [26, 30], [70, 30], 6, 8, 'gry4'); g.poly([[34, 8], [62, 8], [58, 0], [48, 4], [38, 0]], 'gol3'); }
    return finish(g, boss); },
};

export const ASSETS = {};
M.forEach((c, i) => { ASSETS['portrait_m_' + String(i + 1).padStart(2, '0')] = () => person({ sex: 0, ...c }); });
F.forEach((c, i) => { ASSETS['portrait_f_' + String(i + 1).padStart(2, '0')] = () => person({ sex: 1, ...c }); });
for (const k of Object.keys(BEAST)) { ASSETS['beast_' + k] = () => BEAST[k](false); ASSETS['boss_' + k] = () => BEAST[k](true); }
void rng;
