// 物品 / 装备图标（32×32）与品阶边框（36×36）生成器。
// 用法：node scripts/generate-assets/icons.mjs [--sheets <目录>]
//   输出 public/assets/items/it_<物品id>.png、public/assets/equipment/eq_<装备id>.png、public/assets/ui/frame_g1..10.png
//   --sheets 额外输出按类别分组的 4 倍预览图（审图用）。
// 图标 id 与 src/data/items.ts 一一对应（tests/items.test.ts 校验）。全部逐像素绘制：统一调色板、左上光源、1px 深色描边。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Img, R, hex, outline, shadeEdges, sphereShade, dith, bayer } from '../pixel/lib.mjs';

const S = 32;
const mk = () => new Img(S, S);
const ol = g => outline(g, 'ink0');
/** 收尾：可选按色阶做边缘明暗，再描边 */
const fin = (g, ramp) => { if (ramp) shadeEdges(g, R[ramp]); return ol(g); };
/** 描边外的抖动灵光 */
function glow(img, c, r = 1, den = 0.55) {
  const m = img.clone();
  m.each((x, y) => {
    if (m.a(x, y)) return;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (m.a(x + dx, y + dy)) { if (bayer(x, y) < den) img.set(x, y, c); return; }
  });
  return img;
}
/** 只画在透明处（用于光环、尾迹等衬在主体后面的装饰） */
function under(g, fn) { const t = mk(); fn(t); t.each((x, y) => { if (t.a(x, y) && !g.a(x, y)) g.set(x, y, t.get(x, y)); }); return g; }
const spark = (g, x, y, c = 'jad4') => { for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) g.set(x + dx, y + dy, c); };
const dots = (g, list, c) => { for (const [x, y] of list) g.set(x, y, c); };
/** 虚线光环 */
const halo = (g, cx, cy, r, c, n = 16, ry = r) => under(g, t => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; t.set(cx + Math.cos(a) * r, cy + Math.sin(a) * ry, c); } });
/** 放射光芒 */
const rays = (g, cx, cy, r0, r1, n, c, off = 0) => under(g, t => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + off; t.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, c); } });
const ball = (g, cx, cy, r, ramp, base = 2) => g.circle(cx, cy, r, sphereShade(cx, cy, r, R[ramp], base));
/** 叶片 / 花瓣：从基部到尖端的梭形 */
function leaf(g, x0, y0, x1, y1, w, c, vein) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, px = -dy / l * w, py = dx / l * w;
  g.poly([[x0, y0], [mx + px, my + py], [x1, y1], [mx - px, my - py]], c);
  g.line(x0, y0, x1, y1, vein ?? c);
}
/** 挖空（圆环等） */
const hole = (g, cx, cy, rx, ry = rx) => g.each((x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy <= 1) g.clear(x, y); });
/** 对已画像素重新着色 */
const recolor = (g, fn) => g.each((x, y) => { if (g.a(x, y)) { const c = fn(x, y); if (c) g.set(x, y, c); } });

const ITEMS = {}, EQUIPS = {};

// ═════════════════════════ 灵草 ═════════════════════════
const soil = g => { g.line(12, 29, 20, 29, 'brn2'); g.set(11, 30, 'brn1'); g.set(21, 30, 'brn1'); g.line(13, 30, 19, 30, 'brn1'); };
Object.assign(ITEMS, {
  herb1: () => { // 凝露草：两片嫩叶的小芽 + 露珠
    const g = mk(); g.line(16, 28, 16, 17, 'grn2');
    leaf(g, 16, 21, 8, 12, 3, 'grn3', 'grn4'); leaf(g, 16, 19, 24, 9, 3, 'grn4', 'grn5');
    soil(g); ol(g); g.set(10, 14, 'tea5'); g.set(22, 11, 'tea5'); g.set(22, 12, 'tea4'); return g;
  },
  herb2: () => { // 赤阳花：五瓣红花
    const g = mk(); g.line(16, 29, 16, 15, 'grn2'); leaf(g, 16, 24, 9, 21, 2, 'grn3', 'grn4'); leaf(g, 16, 22, 23, 19, 2, 'grn3', 'grn4');
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2; g.circle(16 + Math.cos(a) * 5, 10 + Math.sin(a) * 5, 3, i < 2 || i === 4 ? 'red4' : 'red3'); }
    g.circle(16, 10, 2, 'gol4'); ol(g); g.set(15, 9, 'gol5'); g.set(13, 5, 'red5'); g.set(10, 8, 'red5'); return g;
  },
  herb3: () => { // 紫纹参：人参根 + 紫纹 + 顶叶
    const g = mk();
    g.poly([[13, 12], [19, 12], [20, 20], [17, 25], [15, 25], [12, 20]], 'brn4');
    g.line(13, 21, 8, 27, 'brn4', 2); g.line(19, 21, 24, 28, 'brn4', 2); g.line(16, 25, 16, 30, 'brn3'); g.line(9, 27, 6, 28, 'brn3'); g.line(24, 28, 27, 27, 'brn3');
    shadeEdges(g, R.brn);
    for (const y of [14, 17, 20]) g.line(13, y, 19, y + 1, 'pur3');
    g.line(16, 12, 16, 7, 'grn2'); leaf(g, 16, 8, 9, 4, 2, 'grn3', 'grn4'); leaf(g, 16, 8, 23, 4, 2, 'grn4', 'grn5'); g.circle(16, 5, 1.5, 'red4');
    return ol(g);
  },
  herb4: () => { // 玄冰莲：蓝白莲花浮于叶上
    const g = mk(); g.ellipse(16, 25, 12, 4, 'tea1'); g.ellipse(16, 24, 11, 3, 'tea2'); g.line(8, 24, 24, 24, 'tea3');
    leaf(g, 16, 23, 5, 14, 3, 'blu3', 'blu4'); leaf(g, 16, 23, 27, 14, 3, 'blu2', 'blu3');
    leaf(g, 16, 23, 10, 8, 3, 'blu4', 'blu5'); leaf(g, 16, 23, 22, 8, 3, 'blu3', 'blu4'); leaf(g, 16, 24, 16, 5, 3.5, 'blu5', 'jad4');
    ol(g); dots(g, [[5, 8], [27, 7], [24, 3]], 'blu5'); spark(g, 8, 4, 'jad4'); return g;
  },
  herb5: () => { // 星辉芝：紫色灵芝 + 金斑 + 孢子
    const g = mk(); g.poly([[14, 17], [18, 17], [19, 28], [13, 28]], 'jad2'); g.line(14, 18, 14, 27, 'jad3'); g.line(18, 18, 18, 27, 'jad1');
    g.ellipse(16, 13, 12, 6, sphereShade(16, 16, 13, R.pur, 3)); g.ellipse(16, 17, 10, 2, 'pur1');
    g.ellipse(22, 23, 5, 3, sphereShade(22, 25, 6, R.pur, 3)); g.line(18, 25, 26, 25, 'pur1');
    dots(g, [[10, 11], [15, 9], [20, 10], [23, 13], [13, 13], [22, 22]], 'gol4'); soil(g); ol(g);
    dots(g, [[4, 5], [9, 2], [27, 4], [29, 10], [22, 2], [3, 12]], 'gol4'); dots(g, [[6, 3], [25, 6], [29, 16]], 'pur5'); return g;
  },
  herb6: () => { // 龙血藤：盘曲赤藤 + 滴落的血浆
    const g = mk();
    g.curve([[8, 29], [2, 18], [22, 22], [20, 12], [18, 4], [28, 5]], 'red2', 3); g.curve([[8, 29], [2, 18], [22, 22], [20, 12], [18, 4], [28, 5]], 'red4', 1);
    leaf(g, 9, 21, 3, 14, 2.5, 'grn2', 'grn3'); leaf(g, 21, 15, 28, 13, 2.5, 'grn3', 'grn4'); leaf(g, 19, 7, 12, 4, 2.5, 'grn3', 'grn4');
    dots(g, [[12, 23], [17, 21], [21, 9], [25, 5]], 'red5');
    ol(g); g.rect(26, 9, 2, 3, 'red4'); g.set(26, 9, 'red5'); g.set(27, 14, 'red3'); g.set(14, 27, 'red4'); g.set(14, 29, 'red3'); glow(g, 'red3', 1, 0.25); return g;
  },
  herb7: () => { // 九窍玲珑果：金果生九窍，垂于枝头
    const g = mk(); g.curve([[4, 6], [12, 2], [18, 4], [17, 9]], 'brn2', 2); leaf(g, 9, 5, 3, 11, 2.5, 'grn3', 'grn4'); leaf(g, 17, 5, 25, 3, 2.5, 'grn4', 'grn5');
    ball(g, 17, 19, 9.5, 'gol', 2);
    dots(g, [[13, 14], [17, 13], [21, 15], [12, 19], [17, 19], [22, 20], [14, 24], [18, 25], [21, 24]], 'gol0');
    dots(g, [[13, 15], [17, 14], [21, 16], [12, 20], [17, 20], [22, 21], [14, 25], [18, 26]], 'gol1');
    ol(g); g.set(12, 13, 'gol5'); g.set(13, 12, 'gol5'); glow(g, 'gol3', 1, 0.3); dots(g, [[28, 10], [5, 24]], 'gol5'); return g;
  },
  herb8: () => { // 月华仙兰：弯月衬白兰
    const g = mk();
    g.line(16, 29, 16, 17, 'grn2'); leaf(g, 16, 28, 8, 20, 2, 'grn3', 'grn4'); leaf(g, 16, 28, 24, 20, 2, 'grn2', 'grn3'); leaf(g, 16, 28, 12, 15, 1.5, 'grn4', 'grn5');
    leaf(g, 16, 15, 7, 12, 2.5, 'blu5', 'jad4'); leaf(g, 16, 15, 25, 12, 2.5, 'blu4', 'blu5'); leaf(g, 16, 15, 16, 5, 3, 'jad4', 'blu5');
    leaf(g, 16, 15, 11, 20, 2, 'blu4', 'blu5'); leaf(g, 16, 15, 21, 20, 2, 'blu3', 'blu4'); g.circle(16, 14, 1.6, 'pur4'); g.set(16, 14, 'gol4');
    ol(g);
    under(g, t => { t.circle(22, 9, 8, 'gol4'); hole(t, 19, 7, 7); });
    glow(g, 'blu4', 1, 0.3); spark(g, 5, 5, 'jad4'); g.set(27, 22, 'blu5'); return g;
  },
  herb9: () => { // 混元九叶草：九叶各色 + 光环
    const g = mk(); g.line(16, 30, 16, 14, 'gol3');
    const cols = [['grn4', 'grn5'], ['tea4', 'tea5'], ['blu4', 'blu5'], ['pur4', 'pur5'], ['gol4', 'gol5'], ['red4', 'red5'], ['blu4', 'blu5'], ['tea4', 'tea5'], ['grn4', 'grn5']];
    for (let i = 0; i < 9; i++) { const a = -Math.PI + (i / 8) * Math.PI, len = i % 2 ? 8 : 10.5; leaf(g, 16, 16, 16 + Math.cos(a) * len, 16 + Math.sin(a) * len, 2.2, cols[i][0], cols[i][1]); }
    leaf(g, 16, 25, 10, 22, 1.5, 'gol3', 'gol4'); leaf(g, 16, 25, 22, 22, 1.5, 'gol3', 'gol4'); g.circle(16, 16, 2, 'gol5');
    ol(g); halo(g, 16, 15, 14, 'gol4', 24); glow(g, 'gol5', 1, 0.3); spark(g, 4, 27, 'pur5'); spark(g, 28, 27, 'tea5'); return g;
  },
});

// ═════════════════════════ 灵矿 ═════════════════════════
/** 岩块：不规则多面体，三个明暗面 */
function rock(g, ramp, pts = [[6, 22], [10, 10], [20, 7], [27, 15], [25, 26], [12, 28]], c = [17, 16]) {
  const r = R[ramp]; g.poly(pts, r[1]);
  g.poly([pts[1], pts[2], c], r[3]); g.poly([pts[0], pts[1], c, pts[5]], r[2]); g.poly([pts[2], pts[3], c], r[2]);
  return g;
}
/** 晶簇：一根竖直尖晶 */
function shardCrystal(g, x, yb, h, w, ramp, lean = 0) {
  const r = R[ramp], xt = x + lean;
  g.poly([[x - w, yb], [xt - w, yb - h + w], [xt, yb - h], [xt + w, yb - h + w], [x + w, yb]], r[3]);
  g.poly([[x - w, yb], [xt - w, yb - h + w], [xt, yb - h], [x, yb]], r[4]);
  g.line(xt, yb - h, x, yb, r[5]); g.line(x + w - 1, yb, xt + w - 1, yb - h + w, r[2]);
}
Object.assign(ITEMS, {
  ore1: () => { const g = rock(mk(), 'gry'); dots(g, [[12, 14], [20, 19], [15, 22], [22, 12], [10, 20]], 'gry0'); dots(g, [[13, 14], [21, 19], [16, 12]], 'gry4'); return ol(g); },
  ore2: () => { // 赤铜精：褐岩嵌铜红矿粒
    const g = rock(mk(), 'brn', [[5, 21], [9, 11], [19, 6], [27, 13], [26, 25], [13, 28]]);
    for (const [x, y] of [[11, 15], [19, 11], [21, 20], [14, 23], [24, 16]]) { g.rect(x, y, 3, 2, 'red3'); g.set(x, y, 'red5'); g.set(x + 2, y + 1, 'red2'); }
    return ol(g);
  },
  ore3: () => { // 寒玉髓：圆润的蓝白玉卵
    const g = mk(); g.ellipse(19, 21, 9, 7, sphereShade(19, 21, 9, R.blu, 3)); g.ellipse(11, 16, 7, 8, sphereShade(11, 16, 8, R.blu, 4));
    g.curve([[7, 14], [10, 18], [14, 16]], 'jad4'); g.curve([[16, 22], [20, 24], [25, 21]], 'blu5');
    ol(g); g.set(8, 11, 'jad4'); g.set(9, 11, 'jad4'); spark(g, 26, 9, 'blu5'); return g;
  },
  ore4: () => { // 紫纹钢：钢锭 + 紫色灵纹
    const g = mk(); g.poly([[4, 17], [20, 9], [28, 13], [28, 20], [12, 28], [4, 24]], 'gry2'); g.poly([[4, 17], [20, 9], [28, 13], [12, 21]], 'gry4'); g.poly([[12, 21], [28, 13], [28, 20], [12, 28]], 'gry1');
    g.curve([[7, 17], [12, 14], [14, 18], [20, 12], [25, 14]], 'pur4'); g.curve([[13, 25], [18, 20], [22, 22], [27, 17]], 'pur3'); g.line(5, 19, 5, 23, 'pur3'); g.line(8, 20, 9, 25, 'pur3');
    ol(g); g.set(19, 10, 'gry5'); g.set(20, 10, 'gry5'); return g;
  },
  ore5: () => { // 星陨铁：带熔痕的陨星 + 尾焰
    const g = mk(); g.circle(14, 19, 9, sphereShade(14, 19, 9, R.ink, 2)); g.circle(11, 17, 2, 'ink1'); g.circle(17, 22, 1.5, 'ink1'); g.set(16, 14, 'ink1'); g.set(10, 23, 'ink1');
    g.curve([[8, 21], [12, 20], [13, 24], [18, 25]], 'red4'); g.curve([[14, 12], [16, 16], [20, 16]], 'gol4'); g.set(19, 20, 'red5');
    ol(g); under(g, t => { t.poly([[19, 12], [29, 2], [23, 16]], 'red3'); t.poly([[20, 13], [27, 5], [22, 15]], 'red5'); t.line(22, 13, 28, 4, 'gol4'); });
    dots(g, [[30, 6], [26, 1], [29, 11]], 'gol4'); return g;
  },
  ore6: () => { // 白曜庚金：三根锋利的白金晶簇
    const g = mk(); shardCrystal(g, 9, 27, 14, 3, 'jad', -2); shardCrystal(g, 23, 27, 15, 3, 'jad', 3); shardCrystal(g, 16, 28, 24, 4, 'gol');
    g.ellipse(16, 27, 11, 2.5, 'gry2'); g.line(7, 27, 25, 27, 'gry3'); ol(g); spark(g, 16, 3, 'gol5'); g.set(5, 10, 'jad4'); g.set(28, 9, 'jad4'); return g;
  },
  ore7: () => { // 虚空晶砂：紫晶八面体，内含虚空黑核，四周浮砂
    const g = mk(); g.poly([[16, 4], [25, 15], [16, 27], [7, 15]], 'pur3'); g.poly([[16, 4], [16, 27], [7, 15]], 'pur4'); g.poly([[16, 4], [25, 15], [16, 15]], 'pur2'); g.poly([[16, 15], [25, 15], [16, 27]], 'pur1');
    g.line(7, 15, 25, 15, 'pur5'); g.circle(16, 15, 3, 'ink0'); g.set(15, 14, 'pur5'); ol(g);
    dots(g, [[4, 6], [27, 5], [29, 22], [3, 23], [26, 27], [7, 28]], 'pur4'); dots(g, [[6, 8], [28, 24], [5, 21]], 'pur5'); glow(g, 'pur3', 1, 0.3); return g;
  },
  ore8: () => { // 太初玄晶：大块切面仙晶 + 光环
    const g = mk(); const pts = [[16, 3], [25, 10], [27, 20], [19, 29], [9, 27], [5, 15], [9, 7]], r = R.tea, c = [17, 16];
    g.poly(pts, r[2]); g.poly([pts[0], pts[1], c], r[4]); g.poly([pts[6], pts[0], c], r[5]); g.poly([pts[5], pts[6], c], r[3]); g.poly([pts[2], pts[3], c], r[1]); g.poly([pts[1], pts[2], c], r[3]);
    g.line(17, 16, pts[4][0], pts[4][1], r[1]); dots(g, [[14, 12], [19, 20], [12, 21]], 'gol4');
    ol(g); glow(g, 'tea4', 1, 0.5); spark(g, 27, 4, 'jad4'); spark(g, 4, 26, 'gol5'); return g;
  },
  lingshi_ore: () => { // 灵石原矿：灰岩里长出青色灵石
    const g = mk(); shardCrystal(g, 11, 21, 17, 3, 'tea', -2); shardCrystal(g, 22, 21, 13, 3, 'tea', 2); shardCrystal(g, 16, 21, 11, 2, 'tea', 1);
    rock(g, 'gry', [[4, 25], [8, 19], [22, 18], [28, 22], [25, 29], [9, 29]], [16, 23]); g.rect(13, 25, 3, 2, 'tea3'); g.set(13, 25, 'tea5'); g.rect(21, 24, 2, 2, 'tea3');
    return ol(g);
  },
  xianjing_ore: () => { // 仙晶原矿：金白仙晶 + 闪光
    const g = mk(); shardCrystal(g, 10, 19, 11, 3, 'gol', -2); shardCrystal(g, 22, 19, 10, 3, 'gol', 2); shardCrystal(g, 16, 19, 16, 3, 'jad');
    rock(g, 'pur', [[4, 24], [8, 17], [23, 16], [28, 21], [25, 28], [9, 29]], [16, 22]); g.rect(13, 23, 2, 2, 'gol4'); g.rect(21, 22, 2, 2, 'gol4');
    ol(g); glow(g, 'gol4', 1, 0.3); spark(g, 26, 6, 'jad4'); g.set(5, 9, 'gol5'); return g;
  },
  shard: () => { // 法则碎片：带符纹的发光残片
    const g = mk(); const pts = [[9, 5], [21, 3], [26, 14], [19, 18], [23, 28], [11, 24], [5, 14]];
    g.poly(pts, 'tea2'); g.poly([[9, 5], [21, 3], [16, 12]], 'tea4'); g.poly([[9, 5], [16, 12], [11, 24], [5, 14]], 'tea3'); g.poly([[19, 18], [23, 28], [11, 24], [16, 12]], 'tea1');
    g.line(10, 10, 19, 8, 'gol4'); g.line(14, 9, 13, 20, 'gol4'); g.line(9, 15, 18, 14, 'gol4'); g.line(15, 19, 19, 24, 'gol3');
    ol(g); glow(g, 'tea4', 1, 0.5); dots(g, [[27, 22], [29, 19], [3, 6]], 'tea5'); return g;
  },
  chaos: () => { // 混沌精华：阴阳未分的旋涡
    const g = mk(); const cols = ['pur2', 'pur3', 'pur4', 'red3', 'gol3', 'ink2'];
    g.circle(16, 16, 10, (x, y) => { const d = Math.hypot(x - 16, y - 16), a = Math.atan2(y - 16, x - 16) + d * 0.45; const k = Math.floor(((a / (Math.PI * 2) + 1) % 1) * 3 + bayer(x, y) * 0.8); return cols[(k % 3) * 2 + (d < 5 ? 0 : 1)] ?? 'pur3'; });
    g.circle(16, 16, 2.5, 'ink0'); g.set(15, 15, 'pur5'); ol(g);
    under(g, t => { t.curve([[16, 3], [28, 4], [30, 16]], 'pur4'); t.curve([[16, 29], [4, 28], [2, 16]], 'red4'); });
    glow(g, 'pur4', 1, 0.35); dots(g, [[4, 5], [28, 27]], 'gol4'); return g;
  },
});

// ═════════════════════════ 妖丹 ═════════════════════════
Object.assign(ITEMS, {
  core1: () => { // 兽血晶：粗糙的红色小晶块
    const g = mk(); g.poly([[11, 12], [18, 9], [23, 14], [22, 22], [15, 25], [9, 20]], 'red2'); g.poly([[11, 12], [18, 9], [16, 17]], 'red4'); g.poly([[11, 12], [16, 17], [15, 25], [9, 20]], 'red3'); g.poly([[18, 9], [23, 14], [16, 17]], 'red3');
    ol(g); g.set(13, 13, 'red5'); return g;
  },
  core2: () => { const g = mk(); ball(g, 16, 17, 7, 'grn'); g.curve([[10, 16], [14, 13], [18, 20], [22, 17]], 'grn5'); g.curve([[11, 20], [14, 18], [17, 23], [20, 21]], 'grn1'); ol(g); g.set(13, 13, 'jad4'); return g; },
  core3: () => { // 赤焰妖丹：丹心一团火
    const g = mk(); ball(g, 16, 17, 8, 'red'); g.poly([[16, 11], [19, 16], [18, 21], [14, 21], [13, 17]], 'red5'); g.poly([[16, 15], [18, 19], [16, 21], [14, 19]], 'gol4'); ol(g); g.set(12, 12, 'jad4'); dots(g, [[16, 6], [18, 7]], 'red5'); return g;
  },
  core4: () => { // 金纹妖丹：两道金环
    const g = mk(); ball(g, 16, 16, 8.5, 'gol'); g.curve([[8, 14], [16, 18], [24, 14]], 'gol5'); g.curve([[8, 18], [16, 22], [24, 18]], 'gol1'); g.circle(16, 12, 1.2, 'gol5'); ol(g); g.set(12, 11, 'jad4'); glow(g, 'gol3', 1, 0.2); return g;
  },
  core5: () => { // 紫府妖丹：内有菱形紫府
    const g = mk(); ball(g, 16, 16, 9, 'pur'); g.poly([[16, 10], [21, 16], [16, 22], [11, 16]], 'pur5'); g.poly([[16, 13], [19, 16], [16, 19], [13, 16]], 'pur1'); g.set(16, 16, 'gol4');
    ol(g); g.set(11, 10, 'jad4'); glow(g, 'pur4', 1, 0.3); return g;
  },
  core6: () => { // 玄冥妖丹：幽蓝丹体 + 冷月
    const g = mk(); ball(g, 16, 16, 9.5, 'blu', 1); g.circle(17, 16, 4.5, 'blu5'); g.circle(19, 15, 4, 'blu1'); ol(g); g.set(11, 10, 'blu5');
    glow(g, 'blu4', 1, 0.35); dots(g, [[4, 8], [27, 25], [28, 7]], 'blu5'); return g;
  },
  core7: () => { // 劫雷妖丹：丹内闪电 + 体外电弧
    const g = mk(); ball(g, 16, 16, 9.5, 'pur', 1); g.line(18, 9, 14, 15, 'gol5'); g.line(14, 15, 18, 16, 'gol5'); g.line(18, 16, 14, 23, 'gol5'); g.line(19, 9, 15, 15, 'gol4');
    ol(g); under(g, t => { t.line(3, 9, 6, 13, 'pur5'); t.line(6, 13, 4, 16, 'pur5'); t.line(28, 17, 26, 21, 'pur5'); t.line(26, 21, 29, 24, 'pur5'); t.line(22, 3, 25, 6, 'pur5'); });
    glow(g, 'pur4', 1, 0.4); return g;
  },
  core8: () => { // 仙兽内丹：玉白丹体 + 金星
    const g = mk(); ball(g, 16, 16, 10, 'jad', 3); spark(g, 16, 16, 'gol4'); dots(g, [[14, 14], [18, 14], [14, 18], [18, 18]], 'gol3'); g.set(16, 16, 'gol5');
    ol(g); glow(g, 'gol4', 1, 0.5); halo(g, 16, 16, 14, 'jad4', 12); return g;
  },
  core9: () => { // 太古神丹：金丹 + 放射神光
    const g = mk(); ball(g, 16, 16, 9, 'gol', 3); g.circle(16, 16, 4, 'red4'); g.circle(16, 16, 2.5, 'gol5'); g.set(16, 16, 'jad4');
    ol(g); rays(g, 16, 16, 12, 15, 8, 'gol4'); rays(g, 16, 16, 11, 13, 8, 'red5', Math.PI / 8); glow(g, 'gol5', 1, 0.45); g.set(11, 10, 'jad4'); return g;
  },
});

// ═════════════════════════ 天材地宝 ═════════════════════════
Object.assign(ITEMS, {
  tr_zhuguo: () => { // 朱果：一枝双果
    const g = mk(); g.curve([[16, 3], [15, 8], [11, 12]], 'brn2'); g.curve([[16, 3], [19, 8], [21, 13]], 'brn2'); leaf(g, 16, 4, 24, 2, 2.5, 'grn3', 'grn4');
    ball(g, 10, 19, 6.5, 'red', 3); ball(g, 21, 21, 7, 'red', 3); ol(g); g.set(7, 16, 'jad4'); g.set(18, 17, 'jad4'); glow(g, 'red4', 1, 0.25); return g;
  },
  tr_puti: () => { // 净心菩提子：木珠上的"天眼"纹，托于绿叶
    const g = mk(); leaf(g, 3, 26, 29, 22, 5, 'grn2', 'grn3'); ball(g, 16, 15, 9, 'brn', 3);
    g.ellipse(16, 15, 4, 2.5, 'brn1'); g.ellipse(16, 15, 2, 1.5, 'gol4'); g.curve([[9, 12], [16, 8], [23, 12]], 'brn5'); g.curve([[9, 19], [16, 23], [23, 19]], 'brn1');
    ol(g); g.set(11, 9, 'brn5'); halo(g, 16, 15, 12.5, 'gol4', 10); return g;
  },
  tr_lingru: () => { // 地脉灵乳：石盏盛乳 + 一滴将落
    const g = mk(); g.poly([[12, 1], [20, 1], [18, 7], [16, 10], [14, 7]], 'gry3'); g.line(13, 2, 15, 8, 'gry4');
    g.poly([[5, 17], [27, 17], [24, 27], [8, 27]], 'gry2'); g.ellipse(16, 17, 11, 3, 'gry3'); g.ellipse(16, 17, 9, 2, 'jad4'); g.line(9, 17, 14, 16, 'jad3'); g.rect(11, 27, 10, 2, 'gry1'); g.line(8, 20, 10, 26, 'gry3');
    ol(g); g.rect(15, 12, 2, 3, 'jad4'); g.set(15, 12, 'tea5'); glow(g, 'tea4', 1, 0.2); return g;
  },
  tr_shisui: () => { // 慧明石髓：裂开的顽石里淌出蓝髓
    const g = rock(mk(), 'gry', [[5, 21], [9, 9], [20, 5], [27, 13], [26, 25], [12, 28]]);
    g.poly([[13, 11], [19, 13], [21, 21], [15, 24], [11, 18]], 'blu3'); g.poly([[14, 13], [18, 14], [19, 20], [15, 22], [13, 18]], 'blu5'); g.set(16, 17, 'jad4'); g.line(15, 24, 15, 28, 'blu4');
    ol(g); g.rect(15, 29, 1, 2, 'blu5'); glow(g, 'blu4', 1, 0.2); spark(g, 26, 5, 'blu5'); return g;
  },
  tr_hunmu: () => { // 养魂木心：木段截面，紫色年轮
    const g = mk(); g.poly([[6, 12], [20, 6], [28, 12], [28, 22], [14, 28], [6, 22]], 'brn2'); g.poly([[6, 12], [20, 6], [28, 12], [14, 18]], 'brn4'); g.poly([[14, 18], [28, 12], [28, 22], [14, 28]], 'brn1');
    g.ellipse(17, 12, 6, 3, 'pur3'); g.ellipse(17, 12, 3.5, 1.6, 'pur5'); g.set(17, 12, 'jad4'); for (const x of [8, 11, 17, 21, 25]) g.line(x, 20 - (x > 14 ? (x - 14) * 0.4 : 0), x, 25 - (x > 14 ? (x - 14) * 0.4 : 0), 'brn0');
    ol(g); glow(g, 'pur4', 1, 0.25); dots(g, [[25, 3], [28, 6]], 'pur5'); return g;
  },
  tr_wudaocha: () => { // 悟道古茶：三片金脉茶叶 + 一缕茶烟
    const g = mk(); leaf(g, 16, 27, 6, 14, 4, 'grn2', 'gol4'); leaf(g, 16, 27, 26, 15, 4, 'grn3', 'gol4'); leaf(g, 16, 28, 16, 9, 4, 'grn4', 'gol5'); g.rect(15, 27, 2, 3, 'brn2');
    ol(g); under(g, t => { t.curve([[10, 9], [7, 6], [12, 4], [9, 1]], 'jad3'); t.curve([[22, 9], [25, 6], [21, 4], [24, 1]], 'jad3'); }); glow(g, 'gol4', 1, 0.2); return g;
  },
  tr_jinlian: () => { // 气运金莲子：金色莲蓬
    const g = mk(); g.line(16, 22, 15, 30, 'grn2', 2); g.poly([[5, 11], [27, 11], [22, 23], [10, 23]], 'gol2'); g.ellipse(16, 11, 11, 5, 'gol3'); g.ellipse(16, 10, 9, 3.5, 'gol4');
    for (const [x, y] of [[10, 10], [14, 9], [18, 9], [22, 10], [12, 12], [16, 12], [20, 12]]) { g.set(x, y, 'gol1'); g.set(x, y - 1, 'gol5'); }
    g.line(8, 15, 11, 22, 'gol3'); ol(g); glow(g, 'gol4', 1, 0.45); spark(g, 27, 4, 'gol5'); return g;
  },
  tr_shoutao: () => { // 千年寿桃
    const g = mk(); g.poly([[16, 5], [24, 10], [27, 18], [22, 26], [16, 28], [10, 26], [5, 18], [8, 10]], (x, y) => dith(['red3', 'red4', 'red5', 'sk3', 'sk4'], 1 - (y - 5) / 26 + (16 - x) / 60, x, y));
    g.curve([[16, 7], [14, 15], [16, 27]], 'red3'); leaf(g, 16, 27, 5, 26, 3, 'grn3', 'grn4'); leaf(g, 16, 27, 27, 26, 3, 'grn2', 'grn3'); g.line(16, 5, 17, 2, 'brn2');
    ol(g); g.set(10, 11, 'jad4'); g.set(11, 10, 'jad4'); glow(g, 'red5', 1, 0.2); return g;
  },
  tr_xiling: () => { // 洗灵仙露：叶尖一大滴清露
    const g = mk(); leaf(g, 2, 28, 26, 20, 5, 'grn2', 'grn3'); g.poly([[16, 4], [22, 14], [22, 19], [16, 23], [10, 19], [10, 14]], 'tea3');
    g.circle(16, 16, 6.5, sphereShade(16, 16, 6.5, R.tea, 3)); g.poly([[16, 4], [19, 10], [13, 10]], 'tea4'); g.line(16, 5, 14, 10, 'tea5');
    ol(g); g.rect(12, 13, 2, 2, 'jad4'); glow(g, 'tea4', 1, 0.4); spark(g, 26, 6, 'tea5'); g.set(5, 8, 'tea5'); return g;
  },
  tr_longxue: () => { // 真龙精血：血滴中盘着金龙纹
    const g = mk(); g.poly([[16, 2], [23, 13], [25, 19], [22, 26], [16, 29], [10, 26], [7, 19], [9, 13]], 'red3'); g.circle(16, 19, 9, sphereShade(16, 19, 9.5, R.red, 3));
    g.poly([[16, 2], [20, 10], [12, 10]], 'red4');
    g.curve([[12, 15], [22, 14], [20, 22], [12, 21], [13, 25], [20, 25]], 'gol4'); g.set(12, 14, 'gol5'); g.set(11, 15, 'gol5'); g.set(21, 25, 'gol5');
    ol(g); g.set(14, 7, 'red5'); glow(g, 'gol4', 1, 0.35); dots(g, [[4, 6], [27, 8]], 'red5'); return g;
  },
  tr_qinglian: () => { // 造化青莲：盛开青莲 + 光环
    const g = mk();
    leaf(g, 16, 25, 3, 17, 3.5, 'tea2', 'tea3'); leaf(g, 16, 25, 29, 17, 3.5, 'tea1', 'tea2'); leaf(g, 16, 25, 8, 9, 3.5, 'tea3', 'tea4'); leaf(g, 16, 25, 24, 9, 3.5, 'tea2', 'tea3');
    leaf(g, 16, 26, 16, 5, 4, 'tea4', 'tea5'); leaf(g, 16, 26, 11, 17, 2.5, 'tea5', 'jad4'); leaf(g, 16, 26, 21, 17, 2.5, 'tea4', 'tea5');
    g.ellipse(16, 27, 8, 2, 'grn2'); g.line(10, 27, 22, 27, 'grn3'); g.circle(16, 21, 1.5, 'gol4');
    ol(g); halo(g, 16, 14, 14, 'gol4', 20, 12); glow(g, 'tea5', 1, 0.35); spark(g, 27, 4, 'jad4'); return g;
  },
  tr_ziqi: () => { // 鸿蒙紫气：盘旋收束的一缕紫气
    const g = mk();
    for (const [c, w] of [['pur2', 3], ['pur4', 2]]) { let px, py; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * Math.PI * 4.2 + 0.6, rad = 1.5 + t * 11.5, x = 16 + Math.cos(a) * rad, y = 16 + Math.sin(a) * rad * 0.9; if (i) g.line(px, py, x, y, c, t > 0.85 && w === 3 ? 2 : w); px = x; py = y; } }
    { let px, py; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * Math.PI * 4.2 + 0.6, rad = 1.5 + t * 11.5, x = 16 + Math.cos(a) * rad - 0.5, y = 16 + Math.sin(a) * rad * 0.9 - 0.5; if (i && i % 3) g.line(px, py, x, y, 'pur5'); px = x; py = y; } }
    g.circle(16, 16, 1.5, 'jad4');
    ol(g); glow(g, 'pur4', 1, 0.3); spark(g, 4, 5, 'gol5'); spark(g, 28, 4, 'pur5'); g.set(3, 27, 'gol4'); return g;
  },
});

// ═════════════════════════ 丹药 ═════════════════════════
/** 圆丹：球体 + 高光 */
function pillBall(ramp, r = 9, deco, cy = 16.5) {
  const g = mk(); ball(g, 15.5, cy, r, ramp, 2); if (deco) deco(g); ol(g);
  const hx = Math.round(15.5 - r * 0.5), hy = Math.round(cy - r * 0.6); g.set(hx, hy, 'jad4'); g.set(hx + 1, hy, 'jad4'); g.set(hx, hy + 1, 'jad4'); return g;
}
/** 纸包药散 */
function powder(ramp) {
  const g = mk(); g.poly([[6, 12], [26, 10], [27, 24], [7, 26]], 'jad3'); g.poly([[6, 12], [26, 10], [16, 18]], 'jad4'); g.poly([[7, 26], [27, 24], [16, 18]], 'jad2');
  g.line(6, 12, 16, 18, 'jad1'); g.line(26, 10, 16, 18, 'jad1'); g.rect(13, 16, 6, 5, R[ramp][3]); g.rect(14, 17, 4, 3, R[ramp][4]); g.line(4, 18, 28, 17, 'red3');
  ol(g); dots(g, [[9, 28], [12, 29], [22, 28]], R[ramp][4]); return g;
}
// 修炼丹九阶：颜色 + 丹纹数量 + 灵光
const QI_STYLE = [null, null, ['tea', 7, 1], ['grn', 8, 1], ['gol', 8, 2], ['pur', 8.5, 2], ['blu', 9, 2], ['red', 9, 3], ['jad', 9.5, 3], ['gol', 9.5, 3]];
ITEMS.pill_qi1 = () => powder('tea');
for (let k = 2; k <= 9; k++) ITEMS['pill_qi' + k] = () => {
  const [ramp, r, lines] = QI_STYLE[k];
  const g = pillBall(ramp, r, g => {
    for (let i = 0; i < lines; i++) { const y = 16.5 + (i - (lines - 1) / 2) * 4; for (let x = 4; x < 28; x++) { const yy = Math.round(y + (x % 4 < 2 ? 0 : 1)); if (g.a(x, yy)) g.set(x, yy, R[ramp][5]); } }
  });
  if (k >= 5) glow(g, R[ramp][4], 1, 0.15 + k * 0.04);
  if (k >= 7) { g.set(26, 6, 'jad4'); g.set(5, 26, R[ramp][5]); }
  if (k === 8) halo(g, 15.5, 16.5, 13, 'gol4', 12);
  if (k === 9) { rays(g, 15.5, 16.5, 12, 15, 8, 'gol5'); spark(g, 27, 4, 'jad4'); }
  return g;
};
/** 药瓶：belly 圆肚瓶（疗伤）/ vial 细长瓶（回灵） */
function bottle(kind, ramp, tier) {
  const g = mk(), r = R[ramp];
  if (kind === 'belly') {
    const rr = 6.5 + tier * 0.6, cy = 28 - rr - 1;
    ball(g, 16, cy, rr, ramp, 2); g.rect(14, cy - rr - 3, 5, 4, r[3]); g.rect(14, cy - rr - 3, 1, 4, r[4]); g.rect(13, cy - rr - 4, 7, 2, 'red3'); g.rect(13, cy - rr - 4, 3, 1, 'red5');
    g.rect(13, cy - 2, 7, 5, 'jad3'); g.line(15, cy, 17, cy - 1, r[2]); g.line(15, cy + 1, 18, cy, r[2]);
    if (tier >= 3) g.rect(11, cy + rr - 3, 11, 1, 'gol4');
    if (tier >= 4) { g.rect(12, cy - rr + 1, 9, 1, 'gol4'); g.line(20, cy - rr - 3, 24, cy - rr - 1, 'red4'); g.line(24, cy - rr - 1, 23, cy - rr + 3, 'red3'); }
  } else {
    const h = 15 + tier, top = 28 - h;
    g.poly([[12, top + 4], [20, top + 4], [22, 28], [10, 28]], r[2]); g.rect(14, top, 5, 5, r[3]); g.rect(13, top - 1, 7, 2, 'brn3'); g.rect(13, top - 1, 3, 1, 'brn5');
    g.poly([[12, top + 4], [14, top + 4], [13, 28], [10, 28]], r[4]); g.line(20, top + 5, 21, 27, r[1]); g.rect(10, 27, 13, 1, r[1]);
    g.poly([[16, top + 8], [19, top + 13], [16, top + 16], [13, top + 13]], r[5]); g.set(15, top + 12, 'jad4');
    if (tier >= 3) g.rect(11, 24, 11, 1, 'gol4');
    if (tier >= 4) { g.rect(12, top + 5, 8, 1, 'gol4'); g.line(20, top, 24, top + 2, 'tea4'); g.line(24, top + 2, 23, top + 6, 'tea3'); }
  }
  ol(g);
  if (tier >= 5) glow(g, r[4], 1, 0.35);
  if (tier >= 6) { halo(g, 16, 15, 14.5, 'gol4', 14); spark(g, 26, 5, 'jad4'); }
  return g;
}
ITEMS.pill_heal1 = () => powder('grn');
ITEMS.pill_mp1 = () => powder('blu');
const HEAL_RAMP = [null, null, 'grn', 'grn', 'tea', 'gol', 'jad'], MP_RAMP = [null, null, 'blu', 'blu', 'pur', 'tea', 'jad'];
for (let k = 2; k <= 6; k++) { ITEMS['pill_heal' + k] = () => bottle('belly', HEAL_RAMP[k], k); ITEMS['pill_mp' + k] = () => bottle('vial', MP_RAMP[k], k); }
// 突破丹：丹上金裂纹，背后放射芒刺（数量、颜色随境界变化）
const BREAK_STYLE = { 4: ['jad', 4], 5: ['tea', 4], 6: ['gol', 6], 7: ['pur', 6], 8: ['blu', 8], 9: ['ink', 8], 10: ['red', 10], 11: ['grn', 10], 12: ['pur', 12], 13: ['gol', 12] };
for (let n = 4; n <= 13; n++) ITEMS['pill_break' + n] = () => {
  const [ramp, spikes] = BREAK_STYLE[n], crack = ramp === 'gol' ? 'red4' : 'gol4';
  const g = pillBall(ramp, 7.5 + (n >= 8 ? 1 : 0), g => { g.line(13, 10, 16, 16, crack); g.line(16, 16, 14, 20, crack); g.line(16, 16, 20, 21, crack); if (n >= 10) g.line(16, 16, 20, 12, crack); }, 16);
  const tip = n >= 12 ? 'jad4' : R[ramp === 'ink' ? 'pur' : ramp][4];
  under(g, t => { for (let i = 0; i < spikes; i++) { const a = i / spikes * Math.PI * 2 - Math.PI / 2, r0 = 10, r1 = i % 2 ? 12.5 : 15; t.line(15.5 + Math.cos(a) * r0, 16 + Math.sin(a) * r0, 15.5 + Math.cos(a) * r1, 16 + Math.sin(a) * r1, tip); } });
  if (n >= 9) glow(g, R[ramp === 'ink' ? 'pur' : ramp][4], 1, 0.3);
  if (n === 12) { g.line(25, 2, 28, 6, 'pur5'); g.line(28, 6, 26, 8, 'pur5'); g.line(3, 22, 5, 26, 'pur5'); }
  if (n === 13) halo(g, 15.5, 16, 15, 'jad4', 20);
  return g;
};
// 延寿丹：寿桃形
[['red', 6], ['red', 7], ['gol', 8], ['jad', 9]].forEach(([ramp, r], i) => ITEMS['pill_life' + (i + 1)] = () => {
  const g = mk(); ball(g, 16, 18, r, ramp, 3); g.poly([[16, 18 - r - 2], [19, 18 - r + 2], [13, 18 - r + 2]], R[ramp][4]); g.set(16, 18 - r - 2, R[ramp][5]);
  g.curve([[16, 18 - r], [13, 18], [16, 18 + r]], R[ramp][2]); if (i >= 2) recolor(g, (x, y) => (y < 14 && x > 14 && bayer(x, y) < 0.35 ? 'red5' : null)); leaf(g, 16, 18 + r, 16 - r - 2, 18 + r - 1, 2, i >= 2 ? 'gol3' : 'grn3', i >= 2 ? 'gol5' : 'grn4'); leaf(g, 16, 18 + r, 16 + r + 2, 18 + r - 1, 2, i >= 2 ? 'gol2' : 'grn2', i >= 2 ? 'gol4' : 'grn3');
  ol(g); g.set(16 - Math.round(r * 0.5), 18 - Math.round(r * 0.5), 'jad4');
  if (i >= 1) glow(g, R[ramp][4], 1, 0.15 + i * 0.12);
  if (i >= 2) { g.set(26, 6, 'gol5'); g.set(5, 9, 'gol5'); }
  if (i === 3) { halo(g, 16, 17, 14.5, 'gol4', 16); spark(g, 27, 4, 'jad4'); }
  return g;
});
Object.assign(ITEMS, {
  pill_detox: () => { // 化毒丹：白丹 + 被逼出的紫色毒滴
    const g = pillBall('jad', 8, g => { g.curve([[9, 18], [14, 13], [17, 20], [23, 15]], 'grn3'); }, 15);
    g.poly([[25, 20], [28, 25], [25, 28], [22, 25]], 'pur3'); g.set(24, 24, 'pur5'); g.set(19, 28, 'pur3'); g.set(28, 17, 'pur4'); return ol(g);
  },
  pill_injury: () => pillBall('jad', 8.5, g => { // 续骨丹：缠着绷带的骨白丹
    for (let i = -12; i <= 12; i++) for (const o of [0, 1, 2]) { if (g.a(16 + i, 14 - i * 0.5 + o)) g.set(16 + i, 14 - i * 0.5 + o, o === 1 ? 'brn5' : 'brn4'); if (g.a(16 + i, 14 + i * 0.6 + o + 3)) g.set(16 + i, 14 + i * 0.6 + o + 3, o === 1 ? 'brn4' : 'brn3'); }
  }),
  pill_heart: () => { // 清心丹：玉丹坐于紫莲
    const g = mk(); g.ellipse(15.5, 24, 12, 4, 'pur3'); g.poly([[4, 24], [8, 17], [14, 23]], 'pur4'); g.poly([[27, 24], [23, 17], [17, 23]], 'pur4'); g.poly([[10, 25], [15.5, 18], [21, 25]], 'pur5'); shadeEdges(g, R.pur);
    const p = mk(); ball(p, 15.5, 13, 7.5, 'jad', 3); g.draw(p, 0, 0); ol(g); g.set(12, 9, 'jad4'); g.set(13, 9, 'jad4'); return g;
  },
  pill_found: () => pillBall('brn', 9, g => { for (let i = 11; i <= 20; i++) { g.set(i, 12, 'brn5'); g.set(i, 21, 'brn5'); g.set(11, i + 1, 'brn5'); g.set(20, i + 1, 'brn5'); } g.rect(14, 15, 4, 4, 'gol4'); }),
  pill_insight: () => { // 悟道丹：丹上一只慧眼
    const g = pillBall('pur', 9, g => { g.ellipse(15.5, 16.5, 6, 3.5, 'jad4'); g.circle(15.5, 16.5, 2.5, 'gol3'); g.circle(15.5, 16.5, 1, 'ink0'); g.curve([[9, 16], [15, 11], [22, 16]], 'pur1'); });
    rays(g, 15.5, 16.5, 12, 14, 6, 'gol4', Math.PI / 6); return g;
  },
  pill_trib: () => { // 渡劫丹：紫丹 + 劫雷
    const g = pillBall('pur', 8.5, g => { g.line(17, 9, 13, 16, 'gol5'); g.line(13, 16, 18, 17, 'gol5'); g.line(18, 17, 14, 24, 'gol5'); });
    for (const [a, b, c, d] of [[3, 6, 6, 10], [6, 10, 4, 13], [26, 20, 29, 24], [29, 24, 27, 28], [25, 3, 27, 7]]) g.line(a, b, c, d, 'pur5'); return g;
  },
  pill_atk: () => { // 暴血丹：赤丹生刺
    const g = pillBall('red', 8, g => { g.poly([[16, 11], [20, 18], [16, 22], [12, 18]], 'red1'); g.set(15, 17, 'red5'); });
    under(g, t => { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.4; t.line(15.5 + Math.cos(a) * 10, 16.5 + Math.sin(a) * 10, 15.5 + Math.cos(a) * 13, 16.5 + Math.sin(a) * 13, 'red4'); } }); return g;
  },
  pill_def: () => pillBall('gol', 9, g => { // 金刚丹：龟甲六角纹
    for (const [cx, cy] of [[15, 16], [10, 13], [20, 13], [10, 20], [20, 20], [15, 10], [15, 23]]) { for (const [dx, dy] of [[-2, -1], [-1, -2], [0, -2], [1, -2], [2, -1], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 2], [-2, 1], [-2, 0]]) if (g.a(cx + dx, cy + dy)) g.set(cx + dx, cy + dy, 'gol1'); }
  }),
  pill_spd: () => { // 神行丹：青丹带风翼
    const g = pillBall('tea', 7, null, 17);
    for (const [y, l, c] of [[11, 8, 'tea5'], [15, 10, 'tea4'], [19, 8, 'tea3']]) { g.line(24, y + 2, 24 + l, y - 3, c); g.line(24, y + 3, 23 + l, y - 1, c); }
    g.line(1, 14, 5, 14, 'tea3'); g.line(0, 18, 5, 18, 'tea4'); g.line(2, 22, 6, 22, 'tea3'); return g;
  },
  pill_cult1: () => pillBall('tea', 8, g => { g.curve([[16, 17], [19, 13], [12, 11], [10, 18], [16, 24], [22, 18]], 'tea5'); }),
  pill_cult2: () => { const g = pillBall('blu', 9.5, g => { g.curve([[16, 17], [19, 13], [12, 11], [10, 18], [16, 24], [22, 18], [21, 10], [13, 8]], 'jad4'); }); glow(g, 'blu4', 1, 0.4); dots(g, [[3, 8], [28, 6], [27, 27], [4, 25]], 'tea5'); return g; },
  pill_bone: () => pillBall('brn', 8.5, g => { g.line(11, 12, 20, 21, 'jad3'); g.line(12, 12, 21, 21, 'jad4'); g.line(20, 12, 11, 21, 'jad3'); g.line(21, 12, 12, 21, 'jad4'); for (const [x, y] of [[11, 12], [21, 12], [11, 21], [21, 21]]) g.circle(x, y, 1, 'jad4'); }),
  pill_wu: () => { // 启智丹：蓝丹上一点灵光
    const g = pillBall('blu', 8, g => { spark(g, 16, 17, 'gol5'); dots(g, [[14, 15], [18, 15], [14, 19], [18, 19]], 'gol3'); }, 18);
    g.poly([[16, 2], [18, 6], [16, 8], [14, 6]], 'gol4'); g.set(16, 5, 'jad4'); return g;
  },
  pill_soul: () => { const g = pillBall('pur', 8.5, g => { g.circle(16, 17, 3, 'pur5'); g.circle(16, 17, 1.5, 'jad4'); g.curve([[16, 14], [21, 10], [18, 6]], 'pur5'); }); under(g, t => t.curve([[18, 7], [20, 4], [17, 2]], 'pur4')); return g; },
  pill_xin: () => pillBall('jad', 8.5, g => { leaf(g, 16, 21, 16, 11, 2.5, 'tea3', 'tea4'); leaf(g, 16, 21, 10, 15, 2, 'tea2', 'tea3'); leaf(g, 16, 21, 22, 15, 2, 'tea2', 'tea3'); }),
});

// ═════════════════════════ 符箓 ═════════════════════════
const SIGIL = {
  fire: (g, c, c2) => { g.poly([[16, 9], [20, 16], [19, 21], [13, 21], [12, 16]], c); g.poly([[16, 14], [18, 18], [16, 21], [14, 18]], c2); },
  thunder: (g, c) => { g.line(18, 8, 13, 15, c, 2); g.line(13, 15, 19, 15, c, 2); g.line(19, 15, 14, 23, c, 2); },
  ice: (g, c) => { g.line(16, 9, 16, 22, c); g.line(11, 12, 21, 19, c); g.line(21, 12, 11, 19, c); dots(g, [[14, 9], [18, 9], [14, 22], [18, 22]], c); },
  sword: (g, c, c2) => { g.line(16, 8, 16, 20, c, 2); g.line(12, 19, 20, 19, c2); g.line(16, 20, 16, 23, c2); g.set(16, 7, c); },
  shield: (g, c) => { g.circle(16, 15, 5.5, c); hole(g, 16, 15, 3.5); g.set(16, 15, c); },
  heal: (g, c, c2) => { leaf(g, 16, 22, 16, 9, 3.5, c, c2); g.line(13, 18, 16, 20, c2); g.line(19, 16, 16, 18, c2); },
  haste: (g, c) => { for (const y of [9, 14, 19]) { g.line(12, y + 4, 16, y, c); g.line(16, y, 20, y + 4, c); } },
  seal: (g, c) => { for (let i = 11; i <= 21; i++) { g.set(i, 9, c); g.set(i, 22, c); } for (let i = 9; i <= 22; i++) { g.set(11, i, c); g.set(21, i, c); } g.line(13, 11, 19, 20, c); g.line(19, 11, 13, 20, c); },
  weak: (g, c) => { for (const y of [9, 13, 17, 21]) { g.circle(16, y + 1, 2.2, c); hole(g, 16, y + 1, 1); } },
  escape: (g, c) => { g.line(16, 8, 16, 21, c, 2); g.line(12, 18, 16, 22, c, 2); g.line(21, 18, 17, 22, c, 2); g.line(11, 24, 21, 24, c); },
};
/** 符纸：tier 1 黄纸 / 2 朱边黄纸 / 3 紫符金篆 / 4 玉符流光 */
function talisman(sig, tier, ink) {
  const g = mk(); const paper = [null, ['brn5', 'brn4'], ['gol4', 'gol3'], ['pur2', 'pur1'], ['jad4', 'jad3']][tier];
  g.rect(9, 3, 15, 26, paper[0]); g.rect(22, 3, 2, 26, paper[1]); g.rect(9, 27, 15, 2, paper[1]);
  if (tier === 1) { g.set(9, 28, null); g.clear(9, 28); g.clear(23, 3); }
  if (tier >= 2) { g.rect(9, 3, 15, 2, tier === 2 ? 'red3' : 'gol4'); g.rect(9, 26, 15, 1, tier === 2 ? 'red3' : 'gol4'); }
  if (tier >= 3) { for (let y = 6; y < 26; y += 3) { g.set(10, y, 'gol3'); g.set(22, y, 'gol3'); } }
  const c = tier === 3 ? 'gol4' : R[ink][ink === 'gol' ? 2 : 3], c2 = tier === 3 ? 'gol5' : R[ink][tier === 4 ? 2 : 5];
  const t = mk(); SIGIL[sig](t, c, c2); t.each((x, y) => { if (t.a(x, y)) g.set(x, y, t.get(x, y)); });
  if (tier === 3) recolor(g, (x, y) => (x >= 11 && x <= 21 && y >= 6 && y <= 24 && bayer(x, y) < 0.12 && g.get(x, y)[0] === hex('pur2')[0] ? R[ink][3] : null));
  ol(g);
  if (tier >= 3) glow(g, R[ink][4], 1, tier === 4 ? 0.55 : 0.3);
  if (tier === 4) { spark(g, 27, 5, 'jad4'); spark(g, 5, 25, R[ink][5]); }
  return g;
}
const TALI_INK = { fire: 'red', thunder: 'pur', ice: 'blu', sword: 'tea', shield: 'gol', heal: 'grn', haste: 'tea', seal: 'ink', weak: 'brn', escape: 'brn' };
for (const [k, n] of [['fire', 4], ['thunder', 4], ['ice', 3], ['sword', 4], ['shield', 3], ['heal', 3]]) for (let t = 1; t <= n; t++) ITEMS[`tali_${k}${t}`] = () => talisman(k, t, TALI_INK[k]);
ITEMS.tali_haste = () => talisman('haste', 2, 'tea'); ITEMS.tali_seal = () => talisman('seal', 2, 'pur'); ITEMS.tali_weak = () => talisman('weak', 2, 'brn'); ITEMS.tali_escape = () => talisman('escape', 2, 'grn');

// ═════════════════════════ 阵盘 ═════════════════════════
const ngon = (n, r, cx = 16, cy = 16, off = 0) => [...Array(n)].map((_, i) => [cx + r * Math.cos(i * Math.PI * 2 / n + off), cy + r * Math.sin(i * Math.PI * 2 / n + off)]);
/** tier 1..4：铜 / 金 / 紫金 / 玉 */
const ARR_RAMP = [null, ['brn', 'brn1'], ['gol', 'brn2'], ['pur', 'ink3'], ['jad', 'tea1']];
function arrayDisc(kind, tier) {
  const g = mk(), [ramp, inner] = ARR_RAMP[tier], r = R[ramp];
  const shape = { qi: ngon(8, 13, 16, 16, Math.PI / 8), ward: ngon(6, 13.5, 16, 16, Math.PI / 6), trib: ngon(16, 13), trap: [[4, 4], [28, 4], [28, 28], [4, 28]], kill: ngon(3, 15, 16, 18, -Math.PI / 2) }[kind];
  const shrink = k => shape.map(([x, y]) => [16 + (x - 16) * k, (kind === 'kill' ? 18 : 16) + (y - (kind === 'kill' ? 18 : 16)) * k]);
  g.poly(shape, r[2]); g.poly(shrink(0.74), inner); shadeEdges(g, r);
  const cy = kind === 'kill' ? 18 : 16;
  if (kind === 'qi') { const in8 = shrink(0.72); for (let i = 0; i < 8; i++) g.line(16, 16, in8[i][0], in8[i][1], r[3]); g.circle(16, 16, 3.5, 'tea3'); g.circle(15, 15, 1.2, 'tea5'); if (tier >= 2) for (const [x, y] of ngon(4, 8)) g.set(x, y, 'tea4'); if (tier >= 3) for (const [x, y] of ngon(4, 8, 16, 16, Math.PI / 4)) g.set(x, y, 'tea5'); }
  if (kind === 'ward') { g.poly([[8, 21], [12, 13], [15, 17], [19, 10], [24, 21]], r[3]); g.poly([[19, 10], [24, 21], [19, 21]], r[1]); g.line(8, 22, 24, 22, r[4]); if (tier >= 2) g.circle(16, 8, 1.3, 'gol5'); if (tier >= 3) for (const [x, y] of ngon(6, 12, 16, 16, Math.PI / 6)) g.set(x, y, 'tea5'); }
  if (kind === 'trib') { g.circle(16, 16, 6, r[1]); g.line(18, 8, 13, 15, 'gol5', 2); g.line(13, 15, 19, 16, 'gol5', 2); g.line(19, 16, 14, 24, 'gol5', 2); for (const [x, y] of ngon(tier * 2 + 2, 11)) g.set(x, y, 'pur5'); }
  if (kind === 'trap') { for (const k of [10, 16, 22]) { g.line(k, 7, k, 25, r[3]); g.line(7, k, 25, k, r[3]); } g.circle(16, 16, 2.5, 'pur4'); g.set(15, 15, 'pur5'); for (const [x, y] of [[7, 7], [25, 7], [7, 25], [25, 25]]) g.rect(x - 1, y - 1, 2, 2, tier >= 2 ? 'pur4' : r[3]); }
  if (kind === 'kill') { for (const [x, y] of ngon(3, 7, 16, cy, -Math.PI / 2)) { g.line(16, cy, x, y, 'red4', 2); g.set(x, y, 'jad4'); } g.circle(16, cy, 2, 'red5'); if (tier >= 2) for (const [x, y] of ngon(3, 5, 16, cy, Math.PI / 2)) g.set(x, y, 'gol5'); }
  ol(g);
  if (tier >= 3) glow(g, kind === 'kill' ? 'red4' : kind === 'trib' ? 'pur4' : 'tea4', 1, tier === 4 ? 0.55 : 0.3);
  if (tier >= 4) { spark(g, 28, 3, 'jad4'); g.set(3, 28, 'gol5'); }
  return g;
}
for (let t = 1; t <= 4; t++) ITEMS['array_qi' + t] = () => arrayDisc('qi', t);
for (const k of ['ward', 'trib', 'trap', 'kill']) for (let t = 1; t <= 3; t++) ITEMS[`array_${k}${t}`] = () => arrayDisc(k, k === 'trib' ? t + 1 : t);

// ═════════════════════════ 灵种 ═════════════════════════
/** 一撮种子：形状与颜色对应所结灵草，其中一粒已发芽 */
const SEED = [null, ['tea', 'oval'], ['gol', 'drop'], ['brn', 'nub'], ['blu', 'round'], ['pur', 'round'], ['red', 'bean']];
for (let k = 1; k <= 6; k++) ITEMS['seed' + k] = () => {
  const g = mk(), [ramp, sh] = SEED[k], r = R[ramp];
  const one = (x, y, big) => {
    const s = big ? 1.25 : 1;
    if (sh === 'oval') g.ellipse(x, y, 3 * s, 4 * s, sphereShade(x, y, 4 * s, r, 3));
    else if (sh === 'drop') { g.circle(x, y + 1, 3.2 * s, sphereShade(x, y + 1, 3.5 * s, r, 3)); g.poly([[x, y - 5 * s], [x + 3 * s, y], [x - 3 * s, y]], r[4]); }
    else if (sh === 'nub') { g.ellipse(x, y, 4 * s, 3 * s, sphereShade(x, y, 4 * s, r, 3)); g.set(x - 4 * s, y + 2, r[2]); g.set(x + 4 * s, y + 2, r[2]); g.line(x - 2, y, x + 2, y, 'pur3'); }
    else if (sh === 'round') { g.circle(x, y, 3.6 * s, sphereShade(x, y, 3.6 * s, r, 3)); g.set(x, y - 3 * s, k === 4 ? 'jad4' : 'gol4'); if (k === 5) { g.set(x - 1, y, 'gol4'); g.set(x + 2, y + 1, 'gol4'); } }
    else { g.ellipse(x, y, 4.5 * s, 3 * s, sphereShade(x, y, 4.5 * s, r, 3)); g.set(x - 1, y - 1, r[1]); g.set(x, y - 1, r[1]); }
  };
  one(9, 23, false); one(23, 24, false); one(16, 18, true);
  g.line(16, 13, 16, 8, 'grn3'); leaf(g, 16, 9, 11, 5, 1.8, 'grn3', 'grn4'); leaf(g, 16, 9, 21, 4, 1.8, 'grn4', 'grn5');
  ol(g); g.set(14, 16, 'jad4');
  if (k >= 4) glow(g, r[4], 1, 0.12 + (k - 3) * 0.1);
  if (k >= 5) { g.set(27, 9, r[5]); g.set(5, 12, r[5]); }
  return g;
};

// ═════════════════════════ 妖兽蛋 ═════════════════════════
function egg(ramp, deco, big = false) {
  const g = mk(), rx = big ? 9.5 : 8.5, ry = big ? 12 : 11;
  g.ellipse(16, 17, rx, ry, (x, y) => { const narrow = y < 17 ? 1 - (17 - y) / ry * 0.22 : 1; return Math.abs(x - 16) <= rx * narrow + 0.3 ? sphereShade(16, 17, ry, R[ramp], 2)(x, y) : null; });
  if (deco) { const t = mk(); deco(t); t.each((x, y) => { if (t.a(x, y) && g.a(x, y)) g.set(x, y, t.get(x, y)); }); }
  ol(g); g.set(12, 10, 'jad4'); g.set(12, 11, 'jad4'); g.set(13, 10, 'jad4'); return g;
}
Object.assign(ITEMS, {
  egg_wolf: () => egg('gry', t => { for (const [x, y] of [[8, 12], [19, 8], [9, 21], [20, 20]]) { t.line(x, y, x + 5, y + 4, 'ink2', 2); } t.poly([[16, 14], [19, 17], [16, 20], [13, 17]], 'tea4'); t.set(16, 17, 'tea5'); }),
  egg_snake: () => egg('grn', t => { for (let y = 6; y < 30; y += 4) for (let x = 6 + (y % 8 ? 2 : 0); x < 28; x += 4) { t.set(x, y, 'grn1'); t.set(x - 1, y + 1, 'grn1'); t.set(x + 1, y + 1, 'grn1'); t.set(x, y + 2, 'grn5'); } }),
  egg_ape: () => egg('brn', t => { t.rect(5, 16, 22, 3, 'gol3'); t.rect(5, 16, 22, 1, 'gol4'); for (const [x, y] of [[10, 10], [14, 8], [19, 10], [11, 23], [16, 25], [21, 23]]) { t.set(x, y, 'brn1'); t.set(x, y + 1, 'brn1'); } }),
  egg_bird: () => egg('red', t => { for (const [x, y] of [[10, 22], [16, 24], [21, 21]]) t.poly([[x, y - 5], [x + 2, y], [x, y + 2], [x - 2, y]], 'gol4'); for (const [x, y] of [[12, 12], [19, 10], [16, 15], [21, 15]]) t.set(x, y, 'gol5'); }),
  egg_turtle: () => egg('blu', t => { for (const [cx, cy] of [[16, 17], [10, 13], [22, 13], [10, 22], [22, 22], [16, 8], [16, 26]]) { const h = ngon(6, 3.6, cx, cy); h.forEach(([x, y], i) => t.line(x, y, h[(i + 1) % 6][0], h[(i + 1) % 6][1], 'blu0')); } t.circle(16, 17, 1.5, 'tea4'); }),
  egg_golem: () => { // 石灵之心：岩块裂缝透出金光
    const g = rock(mk(), 'gry', [[6, 20], [9, 9], [19, 5], [27, 12], [26, 24], [14, 28]]); g.circle(16, 16, 3.5, 'gol4'); g.circle(16, 16, 1.8, 'gol5');
    for (const [a, b, c, d] of [[16, 16, 10, 12], [16, 16, 23, 11], [16, 16, 21, 24], [16, 16, 11, 23], [10, 12, 9, 15], [23, 11, 21, 8]]) g.line(a, b, c, d, 'gol4');
    ol(g); glow(g, 'gol3', 1, 0.3); return g;
  },
  egg_ghost: () => { // 幽魂灯：灯笼里一团幽火
    const g = mk(); g.line(16, 1, 16, 5, 'gry3'); g.rect(11, 5, 11, 2, 'ink4'); g.rect(11, 25, 11, 2, 'ink4'); g.rect(13, 27, 7, 2, 'ink3');
    g.poly([[11, 7], [22, 7], [24, 16], [22, 25], [11, 25], [9, 16]], 'pur1'); g.line(11, 7, 9, 16, 'ink5'); g.line(9, 16, 11, 25, 'ink5'); g.line(16, 7, 16, 25, 'ink4');
    g.poly([[16, 10], [20, 17], [19, 22], [13, 22], [12, 17]], 'pur4'); g.poly([[16, 14], [18, 18], [16, 22], [14, 18]], 'pur5'); g.set(16, 19, 'jad4');
    ol(g); glow(g, 'pur4', 1, 0.3); dots(g, [[5, 9], [27, 12], [26, 5]], 'pur5'); return g;
  },
  egg_dragon: () => { // 蛟龙蛋：金鳞大蛋 + 雷纹
    const g = egg('gol', t => { for (let y = 5; y < 30; y += 3) for (let x = 5 + (y % 2 ? 2 : 0); x < 28; x += 4) { t.set(x, y, 'gol1'); t.set(x + 1, y + 1, 'gol1'); t.set(x - 1, y + 1, 'gol1'); } t.line(17, 9, 13, 16, 'pur4', 2); t.line(13, 16, 19, 17, 'pur4', 2); t.line(19, 17, 15, 25, 'pur4', 2); }, true);
    glow(g, 'gol4', 1, 0.5); spark(g, 27, 5, 'pur5'); g.set(4, 24, 'gol5'); return g;
  },
});

// ═════════════════════════ 令牌与杂项 ═════════════════════════
Object.assign(ITEMS, {
  token_shengxian: () => { // 升仙令：青玉令牌 + 红穗
    const g = mk(); g.poly([[16, 3], [23, 8], [23, 23], [9, 23], [9, 8]], 'tea2'); g.poly([[16, 6], [21, 9], [21, 21], [11, 21], [11, 9]], 'tea1'); shadeEdges(g, R.tea);
    g.line(16, 9, 16, 19, 'gol4', 2); g.line(13, 12, 20, 12, 'gol4'); g.line(12, 16, 21, 16, 'gol4'); g.set(13, 19, 'gol4'); g.set(20, 19, 'gol4');
    g.circle(16, 5, 1, 'ink1'); g.rect(15, 23, 3, 2, 'red3'); g.line(15, 25, 13, 30, 'red4'); g.line(16, 25, 16, 30, 'red3'); g.line(17, 25, 19, 30, 'red4'); return ol(g);
  },
  token_shenyu: () => { // 神域令：金令嵌紫晶
    const g = mk(); g.poly([[16, 2], [20, 5], [24, 5], [24, 25], [16, 29], [8, 25], [8, 5], [12, 5]], 'gol3'); g.poly([[16, 6], [21, 8], [21, 23], [16, 26], [11, 23], [11, 8]], 'gol1'); shadeEdges(g, R.gol);
    g.poly([[16, 10], [20, 15], [16, 21], [12, 15]], 'pur4'); g.poly([[16, 10], [16, 21], [12, 15]], 'pur5'); g.set(15, 14, 'jad4'); dots(g, [[12, 9], [20, 9], [12, 22], [20, 22]], 'gol5');
    ol(g); glow(g, 'gol4', 1, 0.45); spark(g, 27, 5, 'pur5'); g.set(4, 26, 'gol5'); return g;
  },
  map_fragment: () => { // 藏宝图残片：撕裂的羊皮纸 + 虚线 + 红叉
    const g = mk(); g.poly([[4, 7], [24, 4], [28, 9], [25, 14], [28, 19], [26, 27], [9, 28], [6, 22], [8, 16], [4, 12]], 'brn5'); g.poly([[24, 4], [28, 9], [25, 14], [28, 19], [26, 27], [23, 27], [24, 14]], 'brn4');
    g.curve([[8, 10], [12, 8], [14, 12], [11, 15]], 'grn2'); for (const [x, y] of [[12, 18], [14, 20], [16, 21], [18, 19], [20, 17]]) g.set(x, y, 'brn2');
    g.line(20, 11, 23, 14, 'red3'); g.line(23, 11, 20, 14, 'red3'); g.line(9, 24, 14, 25, 'brn3'); g.line(17, 25, 22, 24, 'brn3');
    return ol(g);
  },
  beast_food: () => { // 饲灵丸：叶上三粒褐丸
    const g = mk(); leaf(g, 2, 25, 30, 23, 6, 'grn2', 'grn3'); ball(g, 11, 20, 4.5, 'brn', 3); ball(g, 21, 20, 4.5, 'brn', 3); ball(g, 16, 13, 5, 'brn', 3);
    dots(g, [[15, 14], [18, 12], [10, 21], [22, 19]], 'red4'); ol(g); g.set(14, 10, 'brn5'); g.set(9, 18, 'brn5'); g.set(19, 18, 'brn5'); return g;
  },
});

// ═════════════════════════ 装备：武器 ═════════════════════════
function sword({ blade = 'gry', len = 20, w = 2, guard = 'gol', grip = 'brn', wing = false, core }) {
  const g = mk(), b = R[blade];
  for (let i = 0; i < len; i++) {
    const x = 9 + i, y = 22 - i, ww = Math.min(w, len - i); // 末端收窄成剑尖
    for (let k = -ww + 1; k <= ww - 1; k++) {
      g.set(x + k, y + k, k < 0 ? b[5] : k === 0 ? (core && i > 1 && i < len - 3 ? core : b[4]) : b[2]);
      if (k < ww - 1) g.set(x + k + 1, y + k, k < 0 ? b[4] : b[3]);
    }
  }
  g.line(5, 22, 11, 28, R[guard][3], 2); g.set(5, 22, R[guard][4]); g.set(6, 22, R[guard][4]);
  if (wing) { g.line(3, 20, 5, 22, R[guard][4], 2); g.line(11, 28, 13, 30, R[guard][2], 2); }
  g.line(4, 26, 7, 29, R[grip][3], 2); g.set(3, 30, R[guard][4]); g.set(2, 30, R[guard][3]); g.set(2, 29, R[guard][4]);
  return g;
}
function blade({ ramp = 'gry', broad = 0, edge, guard = 'gol', grip = 'brn', back }) {
  const g = mk(), r = R[ramp];
  g.poly([[6, 24], [21 - broad, 4], [28, 3], [28 + 0, 10 + broad], [11, 28]], r[3]); g.line(8, 25, 26, 6 + broad, edge ?? r[5]); g.line(7, 23, 21 - broad, 5, back ?? r[1]); g.line(10, 27, 27, 10 + broad, r[4]);
  g.line(3, 24, 10, 31, R[guard][3], 2); g.set(3, 24, R[guard][4]); g.line(2, 28, 4, 30, R[grip][3], 2); g.set(1, 31, R[guard][4]);
  return g;
}
const rod = (g, ramp) => { g.line(4, 29, 22, 11, R[ramp][2], 2); g.line(4, 28, 21, 11, R[ramp][4]); g.set(3, 30, R[ramp][1]); };
Object.assign(EQUIPS, {
  sword1: () => { const g = sword({ blade: 'brn', len: 17, guard: 'brn', grip: 'gry' }); return ol(g); },
  sword2: () => { const g = sword({ blade: 'gry', len: 19, guard: 'brn', grip: 'tea' }); ol(g); return g; },
  sword3: () => { const g = sword({ blade: 'blu', len: 20, guard: 'jad', grip: 'blu', core: 'jad4' }); ol(g); dots(g, [[14, 9], [22, 16], [26, 12], [12, 12]], 'jad4'); spark(g, 25, 17, 'blu5'); return g; },
  sword4: () => {
    const g = sword({ blade: 'pur', len: 20, guard: 'gol', grip: 'pur' }); ol(g);
    for (const [a, b, c, d] of [[12, 10, 15, 12], [15, 12, 14, 15], [22, 14, 25, 15], [25, 15, 24, 19], [20, 3, 23, 5]]) g.line(a, b, c, d, 'pur5'); glow(g, 'pur4', 1, 0.3); return g;
  },
  sword6: () => { const g = sword({ blade: 'blu', len: 21, guard: 'gol', grip: 'blu', wing: true, core: 'gol4' }); ol(g); glow(g, 'blu4', 1, 0.4); spark(g, 26, 14, 'gol5'); spark(g, 11, 8, 'jad4'); dots(g, [[20, 20], [6, 14]], 'gol4'); return g; },
  sword8: () => { const g = sword({ blade: 'jad', len: 21, w: 3, guard: 'gol', grip: 'red', wing: true, core: 'gol3' }); ol(g); glow(g, 'gol4', 1, 0.5); spark(g, 27, 12, 'jad4'); g.line(1, 16, 5, 12, 'gol4'); g.line(16, 30, 20, 26, 'gol4'); return g; },
  sword10: () => {
    const g = sword({ blade: 'jad', len: 21, w: 2, guard: 'pur', grip: 'tea', wing: true }); recolor(g, (x, y) => (x + y > 20 && x > 8 && bayer(x, y) < 0.3 ? ['tea5', 'pur5', 'gol5', 'blu5'][(x >> 2) % 4] : null));
    ol(g); glow(g, 'jad4', 1, 0.45); halo(g, 17, 14, 15, 'gol5', 14); spark(g, 27, 20, 'pur5'); spark(g, 9, 6, 'tea5'); return g;
  },
  blade1: () => { // 厚背柴刀：短而宽的方头刀
    const g = mk(); g.poly([[10, 21], [20, 6], [27, 8], [27, 13], [15, 26]], 'gry3'); g.line(10, 21, 20, 6, 'gry1'); g.line(14, 25, 26, 13, 'gry5'); g.set(23, 10, 'gry1');
    g.line(4, 29, 11, 22, 'brn3', 2); g.line(4, 28, 10, 22, 'brn4'); return ol(g);
  },
  blade2: () => { const g = blade({ ramp: 'gry', guard: 'red', grip: 'ink' }); g.curve([[10, 23], [15, 18], [18, 13], [24, 7]], 'red4'); g.line(14, 21, 17, 19, 'red3'); g.line(19, 15, 22, 12, 'red3'); ol(g); g.set(27, 13, 'red4'); g.set(28, 16, 'red3'); return g; },
  blade3: () => { const g = blade({ ramp: 'gry', broad: 3, guard: 'brn', grip: 'brn', back: 'brn2' }); for (const [x, y] of [[11, 18], [14, 14], [17, 10]]) g.circle(x, y, 1, 'gry0'); return ol(g); },
  blade6: () => {
    const g = blade({ ramp: 'red', broad: 1, edge: 'gol5', guard: 'gol', grip: 'red' }); ol(g);
    under(g, t => { for (const [x, y] of [[13, 12], [17, 8], [21, 3]]) { t.poly([[x, y + 3], [x - 3, y - 3], [x + 1, y - 1], [x + 2, y - 5], [x + 4, y + 1]], 'red4'); t.set(x, y - 1, 'gol4'); } });
    glow(g, 'red4', 1, 0.35); dots(g, [[29, 14], [8, 9]], 'gol4'); return g;
  },
  blade9: () => {
    const g = blade({ ramp: 'pur', broad: 2, edge: 'gol5', guard: 'gol', grip: 'pur', back: 'ink1' }); for (const [x, y] of [[12, 19], [16, 14], [20, 9]]) { g.set(x, y, 'gol4'); g.set(x + 1, y, 'gol3'); }
    g.poly([[20, 5], [17, 2], [22, 3]], 'pur2'); ol(g); glow(g, 'pur4', 1, 0.5); halo(g, 17, 15, 15, 'gol4', 14); spark(g, 28, 18, 'gol5'); return g;
  },
  staff2: () => { const g = mk(); rod(g, 'brn'); g.poly([[19, 9], [22, 6], [27, 7], [24, 13]], 'brn3'); ball(g, 24, 8, 4, 'red', 3); ol(g); g.set(22, 6, 'jad4'); dots(g, [[29, 3], [27, 1]], 'red5'); return g; },
  staff4: () => { // 碧潮杖：弯月杖首托水珠
    const g = mk(); rod(g, 'blu'); g.circle(23, 9, 7, 'blu3'); hole(g, 25, 7, 5.5); shadeEdges(g, R.blu); ball(g, 25, 7, 3, 'tea', 3);
    ol(g); g.set(24, 6, 'jad4'); under(g, t => { t.curve([[12, 10], [14, 7], [17, 9]], 'blu4'); t.curve([[26, 17], [28, 15], [30, 17]], 'blu4'); }); return g;
  },
  staff5: () => { // 玄冥法杖：冰晶杖首
    const g = mk(); rod(g, 'ink'); g.poly([[23, 1], [28, 6], [26, 13], [20, 12], [18, 6]], 'blu3'); g.poly([[23, 1], [23, 12], [18, 6]], 'blu5'); g.poly([[23, 1], [28, 6], [23, 7]], 'blu4'); g.line(18, 13, 21, 11, 'gry4');
    ol(g); glow(g, 'blu4', 1, 0.35); dots(g, [[29, 12], [15, 3], [30, 2]], 'jad4'); return g;
  },
  staff7: () => { // 九霄雷杖：金杖三叉引雷
    const g = mk(); rod(g, 'gol'); g.line(21, 11, 26, 6, 'gol4', 2); g.line(21, 10, 19, 3, 'gol3', 2); g.line(22, 12, 29, 13, 'gol3', 2); ball(g, 25, 7, 2.5, 'pur', 3);
    ol(g); for (const [a, b, c, d] of [[27, 5, 30, 1], [18, 2, 16, 0], [30, 12, 31, 9], [24, 2, 23, 0], [29, 9, 31, 6]]) g.line(a, b, c, d, 'pur5');
    glow(g, 'pur4', 1, 0.4); spark(g, 10, 12, 'gol5'); return g;
  },
});
function whisk(handle, hair, tip) {
  const g = mk(); g.line(4, 29, 14, 19, R[handle][2], 2); g.line(4, 28, 13, 19, R[handle][4]); g.circle(15, 18, 2, R[handle][3]); g.set(3, 30, 'red3'); g.set(2, 31, 'red4');
  const strands = [[[15, 17], [20, 4], [28, 6], [29, 20]], [[15, 17], [22, 7], [27, 10], [26, 24]], [[15, 17], [20, 10], [25, 14], [23, 27]], [[16, 18], [20, 14], [22, 18], [19, 28]], [[15, 17], [18, 5], [25, 3], [30, 13]]];
  strands.forEach((s, i) => g.curve(s, R[hair][i % 2 ? 4 : 5], 2)); strands.forEach((s, i) => g.curve(s, R[hair][i % 2 ? 3 : 4], 1));
  if (tip) for (const s of strands) g.set(s[3][0], s[3][1], tip);
  return g;
}
function fan(ramp, rib, deco) {
  const g = mk(), r = R[ramp], px = 16, py = 28;
  g.each((x, y) => { const dx = x - px, dy = y - py, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); if (d <= 22 && d >= 7 && a > -Math.PI * 0.86 && a < -Math.PI * 0.14) g.set(x, y, d > 20 ? r[2] : dith([r[3], r[4], r[5]], 1 - (x + y - 8) / 40, x, y)); });
  for (let i = 0; i <= 6; i++) { const a = -Math.PI * 0.86 + i / 6 * Math.PI * 0.72; g.line(px, py, px + Math.cos(a) * 21, py + Math.sin(a) * 21, R[rib][i < 3 ? 3 : 2]); }
  if (deco) deco(g); g.circle(px, py, 1.5, 'gol4'); return g;
}
Object.assign(EQUIPS, {
  whisk5: () => { const g = whisk('brn', 'jad'); ol(g); glow(g, 'jad3', 1, 0.2); return g; },
  whisk8: () => { const g = whisk('gol', 'jad', 'gol4'); g.circle(15, 18, 2, 'pur4'); ol(g); glow(g, 'gol4', 1, 0.5); spark(g, 8, 8, 'jad4'); g.set(30, 26, 'gol5'); return g; },
  fan3: () => { const g = fan('jad', 'brn', g => { g.curve([[9, 14], [13, 10], [17, 14], [22, 11]], 'tea3'); g.curve([[11, 18], [15, 15], [20, 17]], 'tea3'); }); ol(g); g.line(27, 22, 30, 24, 'tea4'); g.line(26, 25, 29, 28, 'tea3'); return g; },
  fan6: () => { // 焚风羽扇：赤羽成扇
    const g = mk(); g.line(16, 30, 16, 22, 'gol3', 2);
    const cols = [['red2', 'red3'], ['red3', 'red4'], ['red4', 'red5'], ['red4', 'gol4'], ['red4', 'red5'], ['red3', 'red4'], ['red2', 'red3']];
    for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.9 + i / 6 * Math.PI * 0.8; leaf(g, 16, 22, 16 + Math.cos(a) * 17, 22 + Math.sin(a) * 18, 3, cols[i][0], cols[i][1]); }
    for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.9 + i / 6 * Math.PI * 0.8; g.set(16 + Math.cos(a) * 14, 22 + Math.sin(a) * 15, 'gol5'); }
    g.circle(16, 22, 2, 'gol4'); ol(g); glow(g, 'red4', 1, 0.35); dots(g, [[4, 4], [28, 5], [30, 14]], 'gol4'); return g;
  },
});

// ═════════════════════════ 装备：护甲 / 法衣 ═════════════════════════
const ARMOR_BODY = [[6, 9], [12, 6], [20, 6], [26, 9], [27, 26], [5, 26]];
function armor(ramp, { pauldron, collar = 'ink3', deco }) {
  const g = mk(), r = R[ramp];
  g.poly(ARMOR_BODY, r[2]); g.poly([[12, 6], [16, 12], [20, 6]], collar);
  if (deco) { const t = mk(); deco(t, r); t.each((x, y) => { if (t.a(x, y) && g.a(x, y)) g.set(x, y, t.get(x, y)); }); }
  shadeEdges(g, r);
  if (pauldron) { const p = R[pauldron]; g.poly([[1, 9], [6, 5], [11, 7], [9, 13], [3, 14]], p[3]); g.poly([[31, 9], [26, 5], [21, 7], [23, 13], [29, 14]], p[2]); g.line(2, 9, 6, 6, p[4]); g.line(6, 6, 10, 7, p[4]); g.line(22, 7, 26, 6, p[3]); }
  return g;
}
Object.assign(EQUIPS, {
  armor1: () => { const g = armor('brn', { collar: 'brn0', deco: (t) => { t.line(16, 12, 16, 26, 'brn1'); for (let y = 14; y < 26; y += 3) { t.set(15, y, 'brn5'); t.set(17, y + 1, 'brn5'); } t.rect(5, 19, 22, 2, 'brn1'); } }); g.poly([[5, 26], [8, 29], [11, 26]], 'brn3'); g.poly([[21, 26], [24, 29], [27, 26]], 'brn2'); return ol(g); },
  armor2: () => ol(armor('gry', { collar: 'brn1', deco: (t, r) => { for (let y = 10; y < 27; y += 3) for (let x = 5 + (y % 2 ? 2 : 0); x < 28; x += 4) { t.set(x, y, r[0]); t.set(x + 1, y, r[0]); t.set(x + 2, y + 1, r[4]); } t.rect(5, 19, 22, 2, 'brn2'); t.rect(14, 19, 4, 2, 'gol3'); } })),
  armor3: () => ol(armor('tea', { collar: 'ink2', deco: (t) => { for (const [cx, cy] of [[11, 13], [21, 13], [16, 18], [11, 23], [21, 23], [16, 9]]) for (const [x, y] of ngon(6, 3.6, cx, cy)) t.set(x, y, 'tea0'); t.circle(16, 18, 1.5, 'tea5'); } })),
  armor4: () => ol(armor('red', { pauldron: 'red', collar: 'gol2', deco: (t) => { t.poly([[16, 13], [20, 19], [16, 25], [12, 19]], 'red4'); t.poly([[16, 16], [18, 19], [16, 23], [14, 19]], 'gol4'); t.rect(5, 26, 22, 1, 'gol3'); } })),
  armor5: () => { const g = armor('ink', { pauldron: 'gol', collar: 'gol3', deco: (t) => { t.line(16, 12, 16, 26, 'gol3'); for (const y of [15, 19, 23]) { t.curve([[7, y + 1], [11, y - 2], [16, y]], 'gol4'); t.curve([[25, y + 1], [21, y - 2], [16, y]], 'gol3'); } } }); ol(g); glow(g, 'gol3', 1, 0.15); return g; },
  armor6: () => { const g = armor('brn', { pauldron: 'gry', collar: 'gry1', deco: (t) => { t.rect(5, 14, 22, 2, 'gry3'); t.rect(5, 21, 22, 2, 'gry3'); t.rect(14, 12, 4, 14, 'gry4'); for (const [x, y] of [[8, 11], [24, 11], [8, 18], [24, 18], [8, 24], [24, 24]]) t.set(x, y, 'gol4'); } }); g.rect(0, 12, 4, 3, 'gry2'); g.rect(28, 12, 4, 3, 'gry1'); ol(g); glow(g, 'brn4', 1, 0.2); return g; },
  armor7: () => { const g = armor('jad', { pauldron: 'gol', collar: 'gol3', deco: (t) => { t.circle(16, 18, 4.5, 'gol4'); t.circle(16, 18, 2.5, 'gol5'); for (const [x, y] of ngon(8, 7, 16, 18)) t.set(x, y, 'gol3'); t.rect(5, 25, 22, 1, 'gol3'); } }); ol(g); glow(g, 'gol4', 1, 0.4); spark(g, 28, 3, 'jad4'); return g; },
  armor8: () => { const g = armor('tea', { pauldron: 'jad', collar: 'jad3', deco: (t) => { t.poly([[16, 12], [22, 16], [16, 25], [10, 16]], 'tea4'); t.poly([[16, 14], [19, 17], [16, 22], [13, 17]], 'jad4'); t.line(7, 12, 10, 24, 'tea5'); t.line(25, 12, 22, 24, 'tea1'); } }); ol(g); glow(g, 'tea4', 1, 0.5); spark(g, 4, 3, 'jad4'); g.set(28, 29, 'tea5'); return g; },
  armor9: () => { const g = armor('pur', { pauldron: 'gol', collar: 'gol4', deco: (t) => { t.line(16, 12, 16, 26, 'gol4'); t.poly([[16, 14], [21, 18], [16, 23], [11, 18]], 'ink1'); t.circle(16, 18, 2, 'red4'); t.set(16, 18, 'gol5'); for (const y of [13, 17, 21, 25]) { t.set(8, y, 'gol3'); t.set(24, y, 'gol3'); } } }); g.poly([[4, 5], [6, 1], [8, 5]], 'gol4'); g.poly([[24, 5], [26, 1], [28, 5]], 'gol3'); ol(g); glow(g, 'pur4', 1, 0.5); halo(g, 16, 16, 15.5, 'gol4', 12); return g; },
  armor10: () => {
    const g = armor('jad', { pauldron: 'jad', collar: 'pur3', deco: (t) => { t.circle(16, 18, 5, 'ink1'); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; t.set(16 + Math.cos(a) * 3.5, 18 + Math.sin(a) * 3.5, ['tea5', 'pur5', 'gol5', 'blu5'][i % 4]); } t.set(16, 18, 'jad4'); t.line(7, 11, 9, 25, 'pur4'); t.line(25, 11, 23, 25, 'tea4'); } });
    ol(g); halo(g, 16, 16, 15.5, 'gol5', 16); glow(g, 'jad4', 1, 0.4); spark(g, 4, 3, 'pur5'); spark(g, 28, 28, 'tea5'); return g;
  },
});
const ROBE_BODY = [[12, 4], [20, 4], [26, 7], [31, 19], [26, 22], [22, 14], [24, 29], [8, 29], [10, 14], [6, 22], [1, 19], [6, 7]];
function robe(ramp, { trim = 'jad3', sash = 'brn2', deco, lapel }) {
  const g = mk(), r = R[ramp];
  g.poly(ROBE_BODY, r[3]); g.poly([[1, 19], [6, 22], [7, 20], [3, 17]], r[1]); g.poly([[31, 19], [26, 22], [25, 20], [29, 17]], r[1]);
  g.poly([[16, 12], [24, 29], [16, 29]], r[2]);
  if (deco) { const t = mk(); deco(t, r); t.each((x, y) => { if (t.a(x, y) && g.a(x, y)) g.set(x, y, t.get(x, y)); }); }
  shadeEdges(g, r);
  g.line(12, 4, 16, 13, lapel ?? trim); g.line(20, 4, 16, 13, lapel ?? trim); g.line(13, 4, 16, 11, 'ink2'); g.line(19, 4, 16, 11, 'ink2'); g.line(14, 4, 18, 4, 'ink2'); g.line(15, 5, 17, 5, 'ink2');
  g.rect(10, 17, 13, 2, sash); g.line(8, 28, 24, 28, trim); g.line(2, 19, 6, 21, trim); g.line(30, 19, 26, 21, trim);
  return g;
}
Object.assign(EQUIPS, {
  robe1: () => { const g = robe('brn', { trim: 'brn2', sash: 'brn1', deco: t => { t.rect(18, 22, 3, 3, 'brn1'); t.set(19, 23, 'brn5'); } }); return ol(g); },
  robe2: () => ol(robe('blu', { trim: 'jad3', sash: 'jad2', deco: t => { t.curve([[11, 22], [13, 20], [15, 22], [13, 24]], 'blu5'); } })),
  robe3: () => { const g = robe('jad', { trim: 'tea3', sash: 'tea2', deco: t => { for (const [x, y] of [[4, 12], [24, 11], [10, 22], [18, 24]]) t.curve([[x, y + 2], [x + 2, y - 1], [x + 5, y + 1], [x + 3, y + 3]], 'tea3'); } }); return ol(g); },
  robe4: () => { const g = robe('ink', { trim: 'gol3', sash: 'pur3', deco: t => { for (const [x, y] of [[5, 11], [9, 9], [25, 10], [27, 15], [11, 23], [14, 26], [20, 22], [19, 14], [12, 13], [4, 16]]) t.set(x, y, 'gol4'); t.line(11, 23, 14, 26, 'ink5'); t.line(14, 26, 20, 22, 'ink5'); t.line(5, 11, 9, 9, 'ink5'); } }); ol(g); spark(g, 28, 4, 'gol4'); return g; },
  robe5: () => { const g = robe('pur', { trim: 'gol4', sash: 'red3', deco: (t) => { t.each((x, y) => { if (y > 20) t.set(x, y, dith(['pur3', 'red3', 'red4', 'red5'], (y - 20) / 9, x, y)); }); } }); ol(g); glow(g, 'pur4', 1, 0.3); return g; },
  robe6: () => { const g = robe('gry', { trim: 'jad4', sash: 'ink2', deco: t => { t.circle(16, 23, 3.2, 'jad4'); t.each((x, y) => { if (t.a(x, y) && x > 16) t.set(x, y, 'ink1'); }); t.set(15, 22, 'ink1'); t.set(17, 24, 'jad4'); } }); ol(g); glow(g, 'jad2', 1, 0.3); dots(g, [[3, 5], [29, 6]], 'jad4'); return g; },
  robe7: () => { const g = robe('jad', { trim: 'gol4', sash: 'gol3', lapel: 'red4', deco: t => { for (const [x, y] of [[12, 24], [16, 25], [20, 24]]) leaf(t, 16, 28, x, y - 3, 1.8, 'red4', 'red5'); leaf(t, 4, 14, 8, 11, 1.5, 'red4', 'red5'); leaf(t, 28, 14, 24, 11, 1.5, 'red3', 'red4'); } }); ol(g); glow(g, 'gol4', 1, 0.4); spark(g, 28, 3, 'gol5'); return g; },
  robe8: () => { // 九天羽衣：袖口与下摆成羽
    const g = robe('blu', { trim: 'jad4', sash: 'gol4', deco: t => { for (let i = 0; i < 6; i++) { leaf(t, 9 + i * 3, 22, 8 + i * 3, 29, 1.6, i % 2 ? 'blu5' : 'jad4', 'blu3'); } for (const x of [3, 5, 27, 29]) leaf(t, x, 15, x + (x < 16 ? -1 : 1), 21, 1.4, 'jad4', 'blu4'); } });
    ol(g); glow(g, 'blu5', 1, 0.5); spark(g, 4, 4, 'jad4'); g.set(28, 27, 'blu5'); return g;
  },
  robe9: () => { const g = robe('red', { trim: 'gol4', sash: 'gol4', lapel: 'gol5', deco: t => { t.curve([[11, 26], [10, 21], [15, 22], [13, 25], [19, 26], [22, 22]], 'gol4'); t.set(10, 20, 'gol5'); for (const [x, y] of [[4, 12], [27, 13], [8, 9], [24, 9]]) t.rect(x, y, 2, 2, 'gol4'); } }); g.poly([[13, 3], [16, 0], [19, 3]], 'gol4'); ol(g); glow(g, 'gol4', 1, 0.5); halo(g, 16, 16, 15.5, 'gol5', 12); return g; },
  robe10: () => {
    const g = robe('jad', { trim: 'tea4', sash: 'pur4', lapel: 'pur4', deco: t => { for (const [x, y, c] of [[5, 12], [27, 13], [12, 22], [20, 24], [13, 14], [20, 13]].map((p, i) => [...p, ['tea5', 'pur5', 'gol5'][i % 3]])) spark(t, x, y, c); } });
    ol(g); halo(g, 16, 15, 15.5, 'gol5', 16); glow(g, 'jad4', 1, 0.4); spark(g, 3, 4, 'tea5'); spark(g, 29, 27, 'pur5'); return g;
  },
});

// ═════════════════════════ 装备：饰品 ═════════════════════════
const cord = (g, c = 'red3') => { g.line(16, 1, 16, 7, c); g.set(15, 2, c); g.set(17, 2, c); };
const tassel = (g, y, c = 'red3', c2 = 'red4') => { g.rect(15, y, 3, 2, c); g.line(15, y + 2, 13, y + 5, c2); g.line(16, y + 2, 16, y + 5, c); g.line(17, y + 2, 19, y + 5, c2); };
function ring(band, gemFn) {
  const g = mk(); g.ellipse(16, 20, 9, 8, R[band][3]); hole(g, 16, 20, 6, 5); shadeEdges(g, R[band]); g.line(9, 17, 11, 14, R[band][5]); if (gemFn) gemFn(g); return g;
}
function bracelet(ramp, deco) {
  const g = mk(), r = R[ramp]; g.ellipse(16, 16, 13, 10, r[3]); hole(g, 16, 14.5, 9, 5.5); shadeEdges(g, r);
  g.curve([[5, 13], [8, 8], [16, 7]], r[5]); if (deco) deco(g, r); return g;
}
Object.assign(EQUIPS, {
  pendant1: () => { const g = mk(); cord(g); g.circle(16, 15, 7, 'grn3'); hole(g, 16, 15, 3); shadeEdges(g, R.grn); tassel(g, 22); return ol(g); },
  pendant3: () => { // 清心玉佩：方形镂空青玉 + 绳结
    const g = mk(); cord(g, 'tea3'); g.poly([[16, 7], [19, 9], [16, 11], [13, 9]], 'tea4'); g.poly([[9, 11], [23, 11], [24, 23], [8, 23]], 'tea3'); g.rect(13, 14, 6, 6, null); g.each((x, y) => { if (x >= 13 && x < 19 && y >= 14 && y < 20) g.clear(x, y); });
    shadeEdges(g, R.tea); g.rect(15, 16, 2, 2, 'tea5'); tassel(g, 23, 'tea2', 'tea3'); ol(g); g.set(10, 12, 'jad4'); return g;
  },
  pendant5: () => { // 养魂玉：紫玉勾玉形
    const g = mk(); cord(g, 'pur3'); g.circle(16, 15, 8, 'pur3'); hole(g, 21, 18, 4.5); g.circle(14, 12, 2, 'ink1'); shadeEdges(g, R.pur); g.set(14, 12, 'pur5');
    tassel(g, 23, 'pur2', 'pur4'); ol(g); glow(g, 'pur4', 1, 0.3); g.set(26, 8, 'pur5'); return g;
  },
  pendant7: () => { // 圣心佩：金镶白玉心形
    const g = mk(); cord(g, 'gol3'); g.poly([[16, 12], [20, 7], [25, 9], [25, 15], [16, 25], [7, 15], [7, 9], [12, 7]], 'gol3'); g.poly([[16, 14], [20, 10], [23, 11], [23, 15], [16, 22], [9, 15], [9, 11], [12, 10]], 'jad3');
    g.poly([[16, 14], [12, 10], [9, 11], [9, 15], [16, 22]], 'jad4'); g.circle(16, 16, 1.5, 'red4'); tassel(g, 25, 'gol3', 'gol4'); ol(g); glow(g, 'gol4', 1, 0.45); spark(g, 27, 5, 'jad4'); return g;
  },
  pendant9: () => { // 帝心玉玺佩：方玺 + 盘龙钮
    const g = mk(); cord(g, 'gol4'); g.rect(8, 13, 17, 11, 'gol3'); g.rect(10, 15, 13, 7, 'red3'); g.poly([[11, 13], [13, 8], [16, 10], [19, 8], [21, 13]], 'gol4'); shadeEdges(g, R.gol);
    g.line(12, 17, 20, 17, 'gol5'); g.line(16, 16, 16, 21, 'gol5'); g.line(12, 20, 20, 20, 'gol5'); tassel(g, 24, 'pur3', 'pur4');
    ol(g); glow(g, 'gol4', 1, 0.55); halo(g, 16, 16, 15, 'gol5', 14); spark(g, 27, 5, 'jad4'); return g;
  },
  ring2: () => ol(ring('brn', g => { g.rect(14, 9, 5, 4, 'tea3'); g.set(14, 9, 'tea5'); })),
  ring4: () => { const g = ring('gry', g => { g.poly([[16, 5], [20, 10], [16, 14], [12, 10]], 'jad3'); g.poly([[16, 5], [16, 14], [12, 10]], 'jad4'); }); ol(g); spark(g, 23, 5, 'jad4'); return g; },
  ring6: () => { const g = ring('gol', g => { g.ellipse(16, 10, 5, 3.5, 'jad4'); g.circle(16, 10, 2, 'pur4'); g.set(16, 10, 'ink0'); }); ol(g); glow(g, 'pur4', 1, 0.3); return g; },
  ring8: () => { const g = ring('jad', g => { g.poly([[16, 4], [21, 9], [16, 14], [11, 9]], 'red3'); g.poly([[16, 4], [16, 14], [11, 9]], 'red5'); g.set(14, 8, 'jad4'); g.set(8, 20, 'gol4'); g.set(24, 20, 'gol4'); }); ol(g); glow(g, 'red5', 1, 0.45); spark(g, 26, 5, 'gol5'); return g; },
  ring10: () => {
    const g = ring('pur', g => { ball(g, 16, 9, 4.5, 'jad', 3); g.set(16, 9, 'gol5'); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.set(16 + Math.cos(a) * 3, 9 + Math.sin(a) * 3, ['tea5', 'pur5', 'gol5'][i % 3]); } });
    ol(g); halo(g, 16, 16, 15, 'gol5', 16); glow(g, 'jad4', 1, 0.4); spark(g, 27, 4, 'tea5'); spark(g, 4, 6, 'pur5'); return g;
  },
  bracelet2: () => ol(bracelet('brn', (g, r) => { for (const x of [8, 12, 16, 20, 24]) g.line(x, 21 + (x === 16 ? 2 : x === 12 || x === 20 ? 1.5 : 0), x, 23 + (x === 16 ? 2 : x === 12 || x === 20 ? 1.5 : 0), r[1]); })),
  bracelet4: () => { const g = bracelet('jad', (g) => { for (let x = 5; x < 28; x += 3) { const y = 16 + Math.sqrt(Math.max(0, 1 - ((x - 16) / 13) ** 2)) * 8; g.line(x, y - 3, x + 1, y, 'tea3'); } g.circle(16, 24, 2, 'tea4'); g.set(15, 23, 'tea5'); }); return ol(g); },
  bracelet6: () => { // 伏龙镯：金镯两端龙首相对
    const g = bracelet('gol', (g) => { g.each((x, y) => { if (y < 9 && Math.abs(x - 16) < 3) g.clear(x, y); }); g.circle(12, 7, 2.2, 'gol4'); g.circle(20, 7, 2.2, 'gol3'); g.set(12, 6, 'red4'); g.set(20, 6, 'red4'); g.set(10, 5, 'gol5'); g.set(22, 5, 'gol5'); for (let x = 6; x < 27; x += 4) g.set(x, 22 + (Math.abs(x - 16) < 5 ? 3 : 0), 'gol1'); });
    ol(g); glow(g, 'gol4', 1, 0.35); g.set(16, 4, 'red5'); return g;
  },
  bracelet8: () => { const g = bracelet('pur', (g) => { for (const [x, y] of [[6, 20], [11, 24], [16, 25], [21, 24], [26, 20]]) { g.circle(x, y, 1.5, 'gol4'); g.set(x, y, 'gol5'); } g.line(8, 9, 12, 12, 'pur5'); }); ol(g); under(g, t => { t.line(27, 4, 24, 8, 'pur5'); t.line(24, 8, 27, 9, 'pur5'); t.line(4, 3, 6, 6, 'pur5'); }); glow(g, 'pur4', 1, 0.5); spark(g, 28, 27, 'gol5'); return g; },
});

// ═════════════════════════ 装备：飞行法器 ═════════════════════════
const cloudPuff = (t, x, y, c = 'jad3', c2 = 'jad4') => { t.ellipse(x, y, 4, 2, c); t.circle(x - 1, y - 1, 1.6, c2); t.circle(x + 2, y - 1, 1.3, c2); };
function gourdBody(g, ramp, cx1, cy1, r1, cx2, cy2, r2) { ball(g, cx1, cy1, r1, ramp, 2); ball(g, cx2, cy2, r2, ramp, 2); }
function lotus(ramp, tiers, seat = 'gol') {
  const g = mk(), r = R[ramp], up = tiers >= 2 ? 3 : 0;
  /** 带深色边线的花瓣，保证相邻花瓣不糊成一团 */
  const petal = (x0, y0, x1, y1, w, k) => { leaf(g, x0, y0, x1, y1, w + 1, r[1], r[1]); leaf(g, x0, y0, x1, y1, w, r[k], r[Math.min(5, k + 1)]); };
  if (tiers >= 2) { petal(15, 22, 7, 5, 2.5, 2); petal(17, 22, 25, 5, 2.5, 2); petal(16, 22, 16, 2, 3, 3); }
  petal(14, 23, 2, 14, 2.5, 3); petal(18, 23, 30, 14, 2.5, 2);
  petal(15, 23, 8, 8 + up, 2.5, 4); petal(17, 23, 24, 8 + up, 2.5, 3); petal(16, 24, 16, 7 + up, 3, 4);
  g.ellipse(16, 25, 11, 3, R[seat][2]); g.line(6, 24, 26, 24, R[seat][4]); g.ellipse(16, 28, 7, 1.5, R[seat][1]);
  return g;
}
Object.assign(EQUIPS, {
  boat1: () => { // 竹叶舟：一片卷起的竹叶
    const g = mk(); g.poly([[2, 16], [10, 19], [24, 19], [30, 14], [25, 24], [9, 24]], 'grn3'); g.poly([[2, 16], [10, 19], [24, 19], [30, 14], [24, 21], [9, 21]], 'grn4'); g.line(4, 17, 28, 16, 'grn2'); for (const x of [10, 15, 20]) g.line(x, 20, x - 1, 23, 'grn2');
    ol(g); under(g, t => { t.line(5, 27, 12, 27, 'blu4'); t.line(16, 28, 26, 28, 'blu3'); }); return g;
  },
  boat2: () => { const g = mk(); g.poly([[3, 19], [29, 19], [25, 25], [8, 25]], 'brn3'); g.rect(4, 19, 25, 1, 'brn4'); g.line(16, 18, 16, 5, 'brn1'); g.poly([[17, 5], [26, 15], [17, 15]], 'jad3'); g.poly([[15, 7], [8, 16], [15, 16]], 'jad2'); g.line(9, 22, 24, 22, 'brn2'); ol(g); under(g, t => { t.curve([[2, 22], [-2, 16], [5, 15]], 'tea3'); t.curve([[30, 22], [34, 16], [27, 15]], 'tea3'); }); return g; },
  boat4: () => { // 流云舟：白舟乘云
    const g = mk(); g.poly([[2, 14], [8, 17], [25, 17], [31, 11], [26, 23], [8, 23]], 'jad3'); g.poly([[2, 14], [8, 17], [25, 17], [31, 11], [27, 19], [8, 19]], 'jad4'); g.rect(12, 11, 9, 6, 'tea2'); g.poly([[10, 11], [23, 11], [21, 8], [12, 8]], 'tea3'); g.line(9, 21, 26, 21, 'tea3'); g.set(30, 11, 'gol4');
    ol(g); under(g, t => { cloudPuff(t, 8, 27); cloudPuff(t, 18, 28); cloudPuff(t, 26, 26); }); return g;
  },
  boat7: () => { // 破空梭：斜飞的梭形飞舟 + 虚空尾迹
    const g = mk(); g.poly([[29, 3], [24, 16], [10, 26], [5, 27], [6, 22], [16, 8]], 'pur3'); g.poly([[29, 3], [16, 8], [6, 22], [5, 27]], 'pur4'); g.line(27, 5, 7, 25, 'pur5'); g.poly([[18, 11], [22, 13], [16, 18], [13, 16]], 'tea3'); g.set(17, 13, 'tea5'); g.poly([[10, 26], [14, 29], [16, 23]], 'pur2'); g.poly([[6, 22], [3, 18], [10, 17]], 'pur2');
    ol(g); under(g, t => { t.line(4, 29, 0, 31, 'pur5'); t.line(2, 26, 0, 27, 'pur4'); t.line(7, 30, 5, 31, 'pur4'); t.line(24, 22, 28, 20, 'pur3'); t.line(26, 25, 30, 24, 'pur3'); }); glow(g, 'pur4', 1, 0.3); spark(g, 29, 3, 'jad4'); return g;
  },
  boat9: () => { // 星槎帝辇：金舟华盖
    const g = mk(); g.poly([[1, 15], [7, 18], [25, 18], [31, 13], [26, 25], [7, 25]], 'gol3'); g.poly([[1, 15], [7, 18], [25, 18], [31, 13], [27, 20], [7, 20]], 'gol4'); g.line(8, 23, 25, 23, 'red4'); for (const x of [10, 15, 20]) g.rect(x, 21, 2, 2, 'pur4');
    g.rect(11, 9, 1, 9, 'red3'); g.rect(20, 9, 1, 9, 'red3'); g.poly([[7, 9], [25, 9], [22, 5], [10, 5]], 'pur3'); g.poly([[7, 9], [25, 9], [24, 7], [8, 7]], 'pur4'); g.line(7, 9, 25, 9, 'gol4'); g.circle(16, 4, 1.5, 'gol5'); g.rect(13, 12, 6, 6, 'red2'); g.set(31, 12, 'jad4');
    ol(g); under(g, t => { for (const [x, y] of [[4, 28], [10, 29], [18, 28], [25, 29], [29, 27]]) t.set(x, y, 'gol5'); }); glow(g, 'gol4', 1, 0.5); spark(g, 28, 4, 'jad4'); spark(g, 4, 6, 'pur5'); return g;
  },
  gourd3: () => { // 御风葫芦：横卧的葫芦 + 风痕
    const g = mk(); gourdBody(g, 'grn', 12, 15, 8, 23, 15, 5.5); g.rect(28, 14, 3, 3, 'brn3'); g.rect(17, 9, 2, 13, 'red3'); ol(g); g.set(8, 10, 'jad4'); g.set(9, 10, 'jad4');
    under(g, t => { t.line(2, 26, 14, 26, 'tea4'); t.line(8, 29, 24, 29, 'tea3'); t.curve([[14, 26], [18, 26], [18, 23], [15, 24]], 'tea4'); }); return g;
  },
  gourd6: () => {
    const g = mk(); gourdBody(g, 'pur', 12, 14, 8.5, 23, 14, 5.5); g.rect(28, 13, 3, 3, 'gol3'); g.rect(17, 7, 2, 15, 'gol4'); g.circle(12, 14, 3, 'gol3'); g.circle(12, 14, 1.5, 'pur1'); ol(g); g.set(7, 9, 'jad4'); g.set(8, 9, 'jad4');
    under(g, t => { t.line(1, 25, 15, 25, 'pur5'); t.line(6, 28, 26, 28, 'pur4'); t.line(12, 31, 22, 31, 'pur3'); t.curve([[15, 25], [19, 25], [19, 22], [16, 23]], 'pur5'); }); glow(g, 'gol4', 1, 0.3); spark(g, 28, 5, 'gol5'); return g;
  },
  lotus5: () => { const g = lotus('tea', 1, 'grn'); ol(g); glow(g, 'tea4', 1, 0.2); return g; },
  lotus8: () => { const g = lotus('red', 2, 'gol'); ol(g); glow(g, 'gol4', 1, 0.5); spark(g, 27, 4, 'jad4'); g.set(4, 8, 'gol5'); return g; },
  lotus10: () => {
    const g = lotus('jad', 2, 'pur'); for (const [x, y, c] of [[16, 5, 'gol5'], [8, 8, 'tea5'], [24, 8, 'pur5'], [9, 13, 'pur5'], [23, 13, 'tea5'], [16, 12, 'gol5']]) g.set(x, y, c);
    ol(g); halo(g, 16, 13, 15.5, 'gol5', 18, 13); glow(g, 'jad4', 1, 0.4); spark(g, 4, 4, 'tea5'); spark(g, 28, 4, 'pur5'); return g;
  },
});

// ═════════════════════════ 装备：储物 ═════════════════════════
function bag(ramp, { tie = 'brn3', deco }) {
  const g = mk(), r = R[ramp];
  g.poly([[11, 10], [21, 10], [26, 18], [26, 25], [22, 29], [10, 29], [6, 25], [6, 18]], r[2]); g.each((x, y) => { if (g.a(x, y)) g.set(x, y, sphereShade(16, 20, 11, r, 2)(x, y)); });
  g.poly([[10, 4], [14, 6], [18, 6], [22, 4], [21, 10], [11, 10]], r[3]); g.line(10, 4, 11, 9, r[4]); g.line(14, 6, 14, 9, r[1]); g.line(18, 6, 18, 9, r[1]);
  g.rect(11, 10, 11, 2, tie); g.line(21, 11, 25, 14, tie); g.line(25, 14, 24, 17, tie);
  if (deco) deco(g, r); return g;
}
function sring(band, face, deco) {
  const g = mk(); g.ellipse(16, 21, 9, 7.5, R[band][3]); hole(g, 16, 21, 6, 4.5); shadeEdges(g, R[band]);
  g.poly([[10, 7], [22, 7], [24, 10], [22, 16], [10, 16], [8, 10]], R[band][2]); g.poly([[11, 8], [21, 8], [22, 10], [21, 15], [11, 15], [10, 10]], R[face][1]);
  g.curve([[16, 12], [18, 10], [14, 9], [12, 12], [16, 14], [20, 12]], R[face][4]); g.set(16, 12, R[face][5]); g.line(10, 7, 22, 7, R[band][5]);
  if (deco) deco(g); return g;
}
Object.assign(EQUIPS, {
  bag1: () => { const g = bag('brn', { tie: 'brn1', deco: (g) => { g.rect(15, 20, 5, 4, 'brn4'); g.set(15, 20, 'brn1'); g.set(19, 23, 'brn1'); g.set(15, 23, 'brn1'); g.set(19, 20, 'brn1'); } }); return ol(g); },
  bag2: () => ol(bag('blu', { tie: 'jad2', deco: (g) => { g.circle(16, 21, 3.2, 'tea3'); hole(g, 16, 21, 1.5); g.rect(15, 20, 3, 3, 'blu1'); } })),
  bag3: () => { const g = bag('pur', { tie: 'gol3', deco: (g) => { g.circle(16, 21, 4, 'jad4'); g.each((x, y) => { if (Math.hypot(x - 16, y - 21) <= 4 && (x > 16 || Math.hypot(x - 16, y - 23) < 2) && Math.hypot(x - 16, y - 19) >= 2) g.set(x, y, 'ink1'); }); g.set(16, 19, 'ink1'); g.set(16, 23, 'jad4'); } }); return ol(g); },
  bag5: () => { const g = bag('gol', { tie: 'red3', deco: (g) => { g.poly([[16, 16], [21, 21], [16, 26], [11, 21]], 'gol1'); g.poly([[16, 18], [19, 21], [16, 24], [13, 21]], 'tea4'); g.set(15, 20, 'tea5'); g.line(7, 26, 25, 26, 'gol1'); } }); ol(g); glow(g, 'gol4', 1, 0.3); return g; },
  bag8: () => {
    const g = bag('jad', { tie: 'gol4', deco: (g) => { g.curve([[10, 24], [12, 17], [20, 17], [20, 23], [14, 24], [15, 20]], 'pur4'); g.set(15, 20, 'pur5'); g.line(7, 27, 25, 27, 'gol4'); g.line(9, 15, 23, 15, 'gol4'); } });
    ol(g); glow(g, 'gol4', 1, 0.5); spark(g, 28, 5, 'jad4'); g.set(3, 9, 'pur5'); return g;
  },
  sring4: () => ol(sring('gry', 'tea')),
  sring6: () => { const g = sring('gol', 'grn', g => { g.set(12, 14, 'grn5'); g.set(20, 14, 'grn5'); }); ol(g); glow(g, 'gol3', 1, 0.25); g.set(27, 5, 'grn5'); return g; },
  sring7: () => { const g = sring('jad', 'blu', g => { g.poly([[12, 14], [15, 10], [17, 14]], 'grn3'); g.poly([[16, 14], [19, 11], [21, 14]], 'grn4'); g.circle(19, 9, 1, 'gol4'); }); ol(g); glow(g, 'blu4', 1, 0.4); spark(g, 27, 4, 'jad4'); return g; },
  sring9: () => { const g = sring('gol', 'pur', g => { dots(g, [[12, 9], [20, 10], [13, 14], [19, 14], [15, 9]], 'jad4'); g.circle(16, 5, 2, 'pur4'); g.set(16, 4, 'pur5'); }); ol(g); glow(g, 'pur4', 1, 0.5); halo(g, 16, 16, 15, 'gol5', 14); spark(g, 27, 5, 'jad4'); return g; },
  sring10: () => {
    const g = sring('jad', 'ink', g => { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.set(16 + Math.cos(a) * 4, 11.5 + Math.sin(a) * 3, ['tea5', 'pur5', 'gol5', 'blu5'][i % 4]); } g.set(16, 11, 'jad4'); g.set(16, 12, 'jad4'); });
    ol(g); halo(g, 16, 16, 15, 'gol5', 16); glow(g, 'jad4', 1, 0.4); spark(g, 27, 4, 'tea5'); spark(g, 4, 5, 'pur5'); return g;
  },
});

// ═════════════════════════ 装备：法宝 ═════════════════════════
const fire = (g, x, y, s = 1) => { g.poly([[x, y - 5 * s], [x + 3 * s, y], [x + 2 * s, y + 2 * s], [x - 2 * s, y + 2 * s], [x - 3 * s, y]], 'red4'); g.poly([[x, y - 2 * s], [x + 1.5 * s, y + 1 * s], [x - 1.5 * s, y + 1 * s]], 'gol4'); };
function furnace(ramp, { lid = true, fireC, legs = 'brn1', band }) {
  const g = mk(), r = R[ramp];
  g.ellipse(16, 20, 11, 8, sphereShade(16, 18, 12, r, 2)); for (const x of [8, 23]) g.rect(x - 1, 26, 3, 4, legs);
  if (lid) { g.rect(10, 9, 12, 4, r[2]); g.rect(10, 9, 12, 1, r[4]); g.rect(8, 12, 16, 2, r[3]); g.rect(14, 6, 4, 3, r[3]); g.set(14, 6, r[5]); } else { g.ellipse(16, 12, 9, 2.5, r[1]); g.ellipse(16, 12, 7, 1.5, 'ink1'); g.rect(6, 11, 21, 1, r[3]); }
  g.rect(13, 18, 6, 5, 'ink1'); g.rect(14, 19, 4, 3, fireC ?? 'red3'); g.set(15, 19, 'gol4'); if (band) g.rect(6, 16, 21, 1, band);
  g.rect(4, 15, 2, 4, r[2]); g.rect(26, 15, 2, 4, r[1]);
  return g;
}
function pagoda(tiers, wall, roof, top = 'gol') {
  const g = mk(), h = Math.floor(24 / tiers);
  for (let i = 0; i < tiers; i++) { const w = 20 - i * (12 / (tiers - 1)), y = 28 - i * h, x = Math.round(16 - w / 2); g.rect(x, y - h + 1, Math.round(w), h - 1, R[wall][i % 2 ? 3 : 2]); g.rect(x, y - h + 1, 2, h - 1, R[wall][4]); g.rect(x - 2, y - h, Math.round(w) + 4, 1, R[roof][3]); g.set(x - 3, y - h, R[roof][4]); g.set(x - 3, y - h - 1, R[roof][4]); g.set(x + Math.round(w) + 2, y - h, R[roof][2]); g.set(x + Math.round(w) + 2, y - h - 1, R[roof][2]); if (h >= 5) g.rect(15, y - h + 2, 2, h - 2, 'ink1'); }
  g.rect(4, 28, 24, 2, R[wall][1]); g.line(16, 28 - tiers * h, 16, 28 - tiers * h - 3, R[top][4]); g.circle(16, 28 - tiers * h - 1, 1.2, R[top][5]);
  return g;
}
function cauldron(ramp, pat) {
  const g = mk(), r = R[ramp]; g.rect(5, 10, 22, 3, r[2]); g.rect(5, 10, 22, 1, r[4]); g.ellipse(16, 17, 10, 8, sphereShade(16, 15, 11, r, 2));
  g.rect(6, 5, 3, 6, r[2]); g.rect(23, 5, 3, 6, r[2]); g.rect(6, 5, 3, 1, r[4]); g.rect(23, 5, 3, 1, r[4]); g.set(7, 8, 'ink1'); g.set(24, 8, 'ink1');
  for (const x of [9, 16, 23]) g.rect(x - 1, 24, 2, 5, r[1]); g.curve([[8, 17], [11, 14], [14, 18], [17, 14], [20, 18], [24, 15]], pat ?? r[5]); return g;
}
function mirror(rim, face, { handle = true, oct = false, deco }) {
  const g = mk(); if (oct) g.poly(ngon(8, 12, 16, 14, Math.PI / 8), R[rim][2]); else g.circle(16, 14, 11, R[rim][2]);
  shadeEdges(g, R[rim]); g.circle(16, 14, 8, (x, y) => dith(R[face].slice(2, 6), 1 - ((x - 8) + (y - 6)) / 22, x, y)); g.line(11, 10, 15, 7, 'jad4'); g.line(12, 13, 14, 11, 'jad4');
  if (handle) { g.rect(14, 25, 4, 5, R[rim][2]); g.rect(14, 25, 1, 5, R[rim][4]); g.rect(11, 29, 10, 2, R[rim][3]); } else { g.rect(15, 26, 3, 2, 'red3'); g.line(15, 28, 13, 31, 'red4'); g.line(17, 28, 19, 31, 'red4'); }
  if (deco) deco(g); return g;
}
function seal(ramp, knob, base = 'red3') {
  const g = mk(), r = R[ramp]; g.rect(6, 18, 20, 11, r[2]); g.rect(6, 18, 20, 2, r[4]); g.rect(22, 20, 4, 9, r[1]); knob(g, r); g.rect(6, 27, 20, 2, base); g.rect(6, 29, 20, 1, 'red1');
  for (const x of [10, 15, 20]) g.line(x, 21, x, 25, r[1]); g.line(9, 23, 22, 23, r[1]); return g;
}
function bell(ramp, { handle = false, runes, wide = 0 }) {
  const g = mk(), r = R[ramp];
  if (handle) { g.rect(15, 1, 3, 7, 'brn3'); g.rect(15, 1, 1, 7, 'brn5'); g.rect(13, 1, 7, 2, 'brn2'); } else { g.rect(14, 2, 4, 4, r[2]); hole(g, 16, 4, 1); }
  g.poly([[11 - wide, 7], [21 + wide, 7], [25 + wide, 24], [7 - wide, 24]], (x, y) => dith(r.slice(1, 6), 1 - (x - 7 + wide) / (18 + wide * 2), x, y)); g.rect(5 - wide, 24, 22 + wide * 2, 3, r[2]); g.rect(5 - wide, 24, 22 + wide * 2, 1, r[4]);
  for (let y = 11; y < 22; y += 5) g.rect(10 - wide, y, 12 + wide * 2, 1, r[1]); if (runes) for (const [x, y] of [[12, 14], [16, 13], [20, 14], [11, 19], [15, 18], [19, 19], [22, 18]]) { g.set(x, y, runes); g.set(x, y + 1, runes); }
  g.rect(15, 27, 2, 3, r[3]); g.set(15, 29, r[5]); return g;
}
function hulu(ramp, sash = 'red3') {
  const g = mk(); ball(g, 16, 21, 8.5, ramp, 2); ball(g, 16, 10, 5.5, ramp, 2); g.rect(14, 3, 4, 3, 'brn3'); g.rect(14, 3, 1, 3, 'brn5'); g.rect(11, 14, 10, 2, sash); g.line(20, 15, 23, 18, sash); g.line(23, 18, 22, 21, sash); return g;
}
Object.assign(EQUIPS, {
  furnace1: () => { const g = furnace('brn', { lid: false, legs: 'brn0', fireC: 'red2' }); ol(g); g.set(15, 7, 'gry4'); g.set(17, 5, 'gry3'); g.set(16, 3, 'gry3'); return g; },
  furnace2: () => { const g = furnace('tea', { legs: 'tea0', band: 'tea4' }); ol(g); dots(g, [[15, 3], [17, 2], [16, 0]], 'gry4'); return g; },
  furnace5: () => { const g = furnace('red', { legs: 'gol1', fireC: 'gol4', band: 'gol4' }); g.rect(14, 6, 4, 3, 'gol3'); g.rect(10, 9, 12, 1, 'gol4'); ol(g); under(g, t => { fire(t, 16, 3, 1); fire(t, 5, 26, 0.8); fire(t, 27, 26, 0.8); }); glow(g, 'red4', 1, 0.35); return g; },
  disc3: () => { // 五行阵盘：圆盘五色星位
    const g = mk(); g.circle(16, 16, 13, 'brn3'); g.circle(16, 16, 10.5, 'brn1'); shadeEdges(g, R.brn); const pts = ngon(5, 7.5, 16, 16, -Math.PI / 2), cols = ['gol4', 'grn4', 'blu4', 'red4', 'brn5'];
    for (let i = 0; i < 5; i++) g.line(pts[i][0], pts[i][1], pts[(i + 2) % 5][0], pts[(i + 2) % 5][1], 'brn3'); pts.forEach(([x, y], i) => { g.circle(x, y, 1.6, cols[i]); }); g.circle(16, 16, 1.5, 'jad4'); return ol(g);
  },
  disc6: () => { // 周天阵盘：星图
    const g = mk(); g.circle(16, 16, 13.5, 'gol3'); g.circle(16, 16, 11.5, 'blu0'); shadeEdges(g, R.gol); for (const [x, y] of ngon(12, 12.5)) g.set(x, y, 'gol1');
    const st = [[10, 10], [14, 12], [19, 9], [22, 14], [18, 18], [12, 19], [15, 23], [21, 22], [8, 15]]; for (let i = 0; i + 1 < st.length; i += 1) if (i % 3 !== 2) g.line(st[i][0], st[i][1], st[i + 1][0], st[i + 1][1], 'blu2'); for (const [x, y] of st) g.set(x, y, 'jad4'); spark(g, 16, 16, 'gol5');
    ol(g); glow(g, 'blu4', 1, 0.4); spark(g, 28, 4, 'jad4'); return g;
  },
  pagoda4: () => ol(pagoda(4, 'jad', 'tea')),
  pagoda7: () => { const g = pagoda(5, 'ink', 'red', 'gol'); for (let i = 0; i < 5; i++) g.set(16, 26 - i * 4, 'red5'); ol(g); glow(g, 'red3', 1, 0.3); dots(g, [[3, 6], [29, 8]], 'red5'); return g; },
  pagoda10: () => { const g = pagoda(5, 'jad', 'gol', 'pur'); for (let i = 0; i < 5; i++) g.set(16, 26 - i * 4, ['tea4', 'pur4', 'red4', 'blu4', 'gol4'][i]); ol(g); halo(g, 16, 15, 15.5, 'gol5', 16); glow(g, 'gol4', 1, 0.4); spark(g, 4, 5, 'tea5'); spark(g, 28, 5, 'pur5'); return g; },
  cauldron4: () => ol(cauldron('brn', 'pur4')),
  cauldron8: () => { const g = cauldron('jad', 'gol4'); g.rect(5, 10, 22, 1, 'gol4'); for (const x of [9, 16, 23]) g.rect(x - 1, 27, 2, 2, 'gol3'); g.circle(16, 19, 1.5, 'tea4'); ol(g); under(g, t => { t.curve([[12, 8], [9, 5], [14, 3], [11, 0]], 'tea4'); t.curve([[19, 8], [22, 5], [17, 3], [20, 0]], 'tea5'); t.set(16, 6, 'gol5'); t.set(16, 3, 'gol4'); }); glow(g, 'tea4', 1, 0.5); spark(g, 28, 22, 'gol5'); return g; },
  mirror1: () => ol(mirror('brn', 'gry', { handle: false, oct: true })),
  mirror5: () => { const g = mirror('gol', 'jad', {}); ol(g); under(g, t => { t.poly([[22, 8], [31, 0], [31, 5]], 'gol5'); t.line(24, 12, 31, 9, 'gol4'); }); glow(g, 'jad4', 1, 0.35); return g; },
  mirror9: () => {
    const g = mirror('pur', 'blu', { deco: g => { g.curve([[16, 14], [19, 11], [13, 9], [10, 14], [16, 20], [22, 15], [20, 8]], 'jad4'); g.circle(16, 14, 1.5, 'ink0'); for (const [x, y] of ngon(8, 10, 16, 14)) g.set(x, y, 'gol4'); } });
    ol(g); halo(g, 16, 14, 14, 'gol5', 16); glow(g, 'pur4', 1, 0.5); spark(g, 28, 26, 'jad4'); return g;
  },
  seal3: () => ol(seal('brn', (g, r) => { g.poly([[8, 18], [12, 9], [15, 13], [19, 6], [24, 18]], r[3]); g.poly([[19, 6], [24, 18], [19, 18]], r[1]); g.set(19, 7, 'jad3'); g.set(18, 8, 'jad3'); g.set(12, 10, r[5]); })),
  seal7: () => { // 覆海印：蓝玉印 + 浪纹钮
    const g = seal('blu', (g, r) => { g.poly([[9, 18], [10, 10], [15, 6], [22, 9], [23, 18]], r[3]); g.circle(17, 11, 3, r[1]); g.curve([[10, 13], [13, 7], [20, 8], [20, 13], [16, 13]], r[5]); g.set(22, 8, 'jad4'); }, 'gol3');
    ol(g); under(g, t => { t.curve([[1, 28], [3, 23], [6, 26]], 'blu4'); t.curve([[26, 26], [29, 23], [31, 28]], 'blu4'); t.set(4, 20, 'blu5'); t.set(28, 19, 'blu5'); }); glow(g, 'blu4', 1, 0.35); return g;
  },
  bell2: () => { const g = bell('brn', { handle: true }); ol(g); under(g, t => { t.curve([[3, 12], [1, 16], [3, 20]], 'gry4'); t.curve([[29, 12], [31, 16], [29, 20]], 'gry4'); }); return g; },
  bell6: () => { const g = bell('tea', { runes: 'pur4', wide: 1 }); ol(g); under(g, t => { t.curve([[2, 10], [0, 16], [2, 22]], 'pur4'); t.curve([[30, 10], [32, 16], [30, 22]], 'pur4'); }); glow(g, 'pur4', 1, 0.3); return g; },
  bell9: () => {
    const g = bell('gol', { runes: 'red4', wide: 2 }); g.rect(3, 24, 26, 1, 'jad4'); g.circle(16, 9, 1.5, 'red4');
    ol(g); under(g, t => { for (const k of [0, 2]) { t.curve([[3 - k, 6 + k], [0 - k, 15], [3 - k, 24 - k]], 'gol5'); t.curve([[29 + k, 6 + k], [32 + k, 15], [29 + k, 24 - k]], 'gol5'); } }); glow(g, 'gol4', 1, 0.55); spark(g, 27, 3, 'jad4'); spark(g, 5, 3, 'jad4'); return g;
  },
  hulu4: () => { const g = hulu('grn'); ol(g); g.set(13, 7, 'jad4'); under(g, t => { for (const [x, y, l] of [[19, 2, 5], [22, 4, 6], [20, 6, 3]]) { t.line(x, y, x + l, y - l * 0.6, 'jad4'); t.set(x + l, y - l * 0.6, 'tea5'); } }); return g; },
  hulu8: () => {
    const g = hulu('ink', 'gol4'); g.rect(14, 3, 4, 3, 'pur3'); g.circle(16, 21, 3.5, 'pur3'); g.circle(16, 21, 2, 'ink0'); g.set(15, 20, 'pur5');
    ol(g); g.set(13, 7, 'ink5'); under(g, t => { t.curve([[16, 2], [24, 0], [28, 6], [22, 9]], 'pur5'); t.curve([[16, 2], [8, -1], [3, 5], [8, 9]], 'pur4'); t.set(27, 10, 'gol4'); t.set(4, 11, 'gol4'); }); glow(g, 'pur4', 1, 0.5); spark(g, 27, 26, 'gol5'); return g;
  },
  crystal8: () => { // 法则结晶：悬浮棱晶 + 环轨
    const g = mk(); g.poly([[16, 2], [23, 12], [16, 28], [9, 12]], 'tea3'); g.poly([[16, 2], [16, 28], [9, 12]], 'tea5'); g.poly([[16, 2], [23, 12], [16, 12]], 'tea4'); g.poly([[16, 12], [23, 12], [16, 28]], 'tea2'); g.line(9, 12, 23, 12, 'jad4'); g.line(13, 9, 14, 6, 'jad4');
    ol(g); under(g, t => { for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; t.set(16 + Math.cos(a) * 14, 17 + Math.sin(a) * 4, i % 2 ? 'pur4' : 'pur5'); } }); glow(g, 'tea4', 1, 0.5); spark(g, 27, 5, 'jad4'); g.set(5, 27, 'pur5'); return g;
  },
  crystal10: () => {
    const g = mk(); g.poly([[16, 1], [24, 11], [16, 29], [8, 11]], 'jad3'); g.poly([[16, 1], [16, 29], [8, 11]], 'jad4'); g.poly([[16, 1], [24, 11], [16, 11]], 'jad3'); g.poly([[16, 11], [24, 11], [16, 29]], 'jad2');
    g.line(16, 3, 12, 10, 'tea5'); g.line(18, 13, 17, 24, 'pur4'); g.line(11, 13, 14, 20, 'gol5'); g.line(20, 9, 22, 11, 'red5'); g.line(8, 11, 24, 11, 'jad4'); g.circle(16, 14, 1.5, 'gol5');
    ol(g); under(g, t => { for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; t.set(16 + Math.cos(a) * 14, 16 + Math.sin(a) * 4, 'gol5'); t.set(16 + Math.cos(a) * 5, 16 + Math.sin(a) * 14, i % 2 ? 'pur5' : 'tea5'); } });
    glow(g, 'jad4', 1, 0.4); spark(g, 27, 4, 'jad4'); spark(g, 5, 27, 'tea5'); return g;
  },
  amulet6: () => { // 无瑕护心佩：金镶白玉锁
    const g = mk(); cord(g, 'red3'); g.poly([[8, 8], [24, 8], [26, 16], [16, 26], [6, 16]], 'gol3'); g.poly([[10, 10], [22, 10], [23, 16], [16, 23], [9, 16]], 'jad3'); g.poly([[10, 10], [16, 10], [16, 23], [9, 16]], 'jad4');
    g.line(13, 14, 19, 14, 'tea3'); g.line(16, 12, 16, 19, 'tea3'); g.circle(16, 15, 1.2, 'tea4'); tassel(g, 26, 'red3', 'red4'); ol(g); g.set(11, 11, 'jad4'); glow(g, 'jad3', 1, 0.35); spark(g, 27, 6, 'jad4'); return g;
  },
});

// ═════════════════════════ 品阶边框 36×36 ═════════════════════════
const FRAME_COL = [null, ['gry2', 'gry3', 'gry4'], ['gol1', 'gol2', 'gol3'], ['blu2', 'blu3', 'blu4'], ['grn2', 'grn3', 'grn4'], ['pur2', 'pur3', 'pur4'], ['tea2', 'tea3', 'tea4'], ['red2', 'red4', 'red5'], ['red2', 'red4', 'sk3'], ['gol2', 'gol4', 'gol5'], ['pur3', 'jad3', 'jad4']];
function frame(grade) {
  const N = 36, g = new Img(N, N), [d, m, l] = FRAME_COL[grade], M = N - 1;
  const box = (o, c) => { for (let i = o; i <= M - o; i++) { g.set(i, o, c); g.set(i, M - o, c); g.set(o, i, c); g.set(M - o, i, c); } };
  /** 四角对称绘制 */
  const corner = fn => { for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) fn((x, y, c) => g.set(fx ? M - x : x, fy ? M - y : y, c)); };
  /** 四边中点对称绘制（以上边为模板，x 为相对中线的偏移） */
  const mid = fn => { fn((dx, y, c) => g.set(17.5 + dx, y, c)); fn((dx, y, c) => g.set(17.5 + dx, M - y, c)); fn((dx, y, c) => g.set(y, 17.5 + dx, c)); fn((dx, y, c) => g.set(M - y, 17.5 + dx, c)); };
  box(0, 'ink0'); box(1, m);
  // 左上受光、右下背光
  for (let i = 1; i <= M - 1; i++) { g.set(i, 1, l); g.set(1, i, l); g.set(i, M - 1, d); g.set(M - 1, i, d); }
  if (grade === 1) { corner(p => p(1, 1, d)); }
  if (grade === 2) { corner(p => { p(2, 2, l); p(1, 1, 'ink0'); p(2, 1, 'ink0'); p(1, 2, 'ink0'); p(3, 1, m); p(1, 3, m); p(3, 2, 'ink0'); p(2, 3, 'ink0'); }); for (const [x, y] of [[0, 0], [1, 0], [0, 1]]) for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.clear(fx ? M - x : x, fy ? M - y : y); }
  if (grade >= 3) box(2, 'ink0');
  if (grade === 3) { corner(p => { for (let i = 0; i < 4; i++) { p(2, 2 + i, m); p(2 + i, 2, m); } p(3, 3, 'ink0'); p(1, 1, 'ink0'); p(0, 0, 'ink0'); }); }
  if (grade === 4) { corner(p => { for (let i = 2; i < 8; i++) { p(2, i, l); p(i, 2, l); p(3, i, 'ink0'); p(i, 3, 'ink0'); } p(3, 3, m); p(2, 8, 'ink0'); p(8, 2, 'ink0'); }); }
  const diamond = (p, r, c, c2) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const dd = Math.abs(x) + Math.abs(y); if (dd <= r) p(2 + x, 2 + y, dd === r ? 'ink0' : dd === 0 ? c2 : c); } };
  if (grade === 5) { corner(p => diamond(p, 3, m, l)); }
  if (grade === 6) { corner(p => diamond(p, 3, m, 'jad4')); mid(p => { for (let x = -2; x <= 2; x++) { p(x, 2, l); p(x, 3, 'ink0'); } p(-3, 2, 'ink0'); p(3, 2, 'ink0'); p(0, 3, l); p(0, 4, 'ink0'); p(-1, 3, 'ink0'); p(1, 3, 'ink0'); }); }
  const flourish = (p, c, c2) => { for (let i = 2; i < 10; i++) { p(2, i, c); p(i, 2, c); } for (let i = 3; i < 7; i++) { p(3, i, c2); p(i, 3, c2); } p(4, 4, c); p(5, 5, c2); p(3, 10, 'ink0'); p(10, 3, 'ink0'); p(2, 10, 'ink0'); p(10, 2, 'ink0'); for (let i = 4; i < 10; i++) { p(i < 7 ? 4 : 3, i, 'ink0'); p(i, i < 7 ? 4 : 3, 'ink0'); } p(4, 4, c); p(5, 5, c2); p(6, 5, 'ink0'); p(5, 6, 'ink0'); p(6, 6, 'ink0'); };
  const gem = (p, c, c2) => { for (let x = -2; x <= 2; x++) for (let y = 0; y <= 4; y++) { const dd = Math.abs(x) + Math.abs(y - 2); if (dd <= 2) p(x, y, dd === 2 ? 'ink0' : dd === 0 ? c2 : c); } };
  if (grade === 7) { corner(p => flourish(p, l, m)); mid(p => gem(p, 'gol4', 'gol5')); }
  if (grade === 8) { box(3, m); box(4, 'ink0'); for (let i = 3; i <= M - 3; i++) { g.set(i, 3, l); g.set(3, i, l); } corner(p => flourish(p, l, m)); mid(p => gem(p, 'jad3', 'jad4')); }
  if (grade >= 9) {
    box(3, m); box(4, 'ink0'); for (let i = 3; i <= M - 3; i++) { g.set(i, 3, l); g.set(3, i, l); }
    corner(p => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8 - y; x++) p(x, y, x + y === 7 - 0 || x === 0 || y === 0 ? 'ink0' : x + y < 3 ? l : (x + y) % 2 ? m : d); p(2, 2, grade === 10 ? 'tea5' : 'red4'); p(3, 2, l); p(2, 3, l); p(1, 1, l); });
    mid(p => { for (let x = -4; x <= 4; x++) for (let y = 0; y <= 5; y++) { const dd = Math.abs(x) + Math.abs(y - 1) * 1.5; if (dd <= 4.5) p(x, y, dd > 3 ? 'ink0' : dd < 1 ? (grade === 10 ? 'pur5' : 'red4') : l); } });
  }
  if (grade === 10) {
    // 道阶：外沿流光（四色抖动）
    for (let i = 5; i <= M - 5; i++) if (i % 3 === 0 && Math.abs(i - 17.5) > 6) { const c = ['tea5', 'pur5', 'gol5', 'blu5'][(i / 3 | 0) % 4]; g.set(i, 1, c); g.set(i, M - 1, c); g.set(1, i, c); g.set(M - 1, i, c); }
    corner(p => { p(8, 5, 'gol5'); p(5, 8, 'gol5'); p(9, 5, 'ink0'); p(5, 9, 'ink0'); });
  }
  return g;
}

// ═════════════════════════ 输出 ═════════════════════════
const args = process.argv.slice(2), si = args.indexOf('--sheets'), sheetDir = si >= 0 ? args[si + 1] : null;
const OUT_I = 'public/assets/items', OUT_E = 'public/assets/equipment', OUT_U = 'public/assets/ui';
for (const d of [OUT_I, OUT_E, OUT_U]) fs.mkdirSync(d, { recursive: true });
// 清理旧版图标（item_* / stone_*）以及不再存在的 it_* / eq_*
for (const f of fs.readdirSync(OUT_I)) if (/^(item_|stone_)/.test(f) || (/^it_/.test(f) && !ITEMS[f.slice(3, -4)])) fs.rmSync(path.join(OUT_I, f));
for (const f of fs.readdirSync(OUT_E)) if (/^eq_/.test(f) && !EQUIPS[f.slice(3, -4)]) fs.rmSync(path.join(OUT_E, f));

const made = {};
for (const [id, fn] of Object.entries(ITEMS)) { const g = fn(); made['it_' + id] = g; await g.save(`${OUT_I}/it_${id}.png`); }
for (const [id, fn] of Object.entries(EQUIPS)) { const g = fn(); made['eq_' + id] = g; await g.save(`${OUT_E}/eq_${id}.png`); }
const frames = []; for (let k = 1; k <= 10; k++) { const g = frame(k); frames.push(g); await g.save(`${OUT_U}/frame_g${k}.png`); }
console.log(`图标：物品 ${Object.keys(ITEMS).length}，装备 ${Object.keys(EQUIPS).length}，品阶边框 10`);

/** 预览图：每格 36×36（放大 4 倍），深色底 */
async function sheet(file, ids, cols = 10, withFrames = false) {
  const cell = 40, rows = Math.ceil(ids.length / cols), img = new Img(cols * cell, rows * cell).fill('ink3');
  ids.forEach((id, i) => {
    const ox = (i % cols) * cell + 2, oy = Math.floor(i / cols) * cell + 2;
    img.rect(ox, oy, 36, 36, 'ink2');
    const g = typeof id === 'string' ? made[id] : id;
    if (g.w === 36) img.draw(g, ox, oy); else img.draw(g, ox + 2, oy + 2);
    if (withFrames) img.draw(frames[i % 10], ox, oy);
  });
  const buf = await sharp(Buffer.from(img.d.buffer), { raw: { width: img.w, height: img.h, channels: 4 } }).resize(img.w * 4, img.h * 4, { kernel: 'nearest' }).png().toBuffer();
  fs.writeFileSync(path.join(sheetDir, file), buf);
}
if (sheetDir) {
  fs.mkdirSync(sheetDir, { recursive: true });
  const it = re => Object.keys(ITEMS).filter(k => re.test(k)).map(k => 'it_' + k), eqs = re => Object.keys(EQUIPS).filter(k => re.test(k)).map(k => 'eq_' + k);
  await sheet('01_materials.png', it(/^(herb|ore|core|lingshi|xianjing|shard|chaos)/), 9);
  await sheet('02_treasure_misc.png', it(/^(tr_|seed|egg|token|map|beast)/), 8);
  await sheet('03_pills_a.png', it(/^pill_(qi|heal|mp)/), 9);
  await sheet('04_pills_b.png', it(/^pill_(?!qi|heal|mp)/), 10);
  await sheet('05_talisman_array.png', it(/^(tali|array)/), 8);
  await sheet('06_weapons.png', eqs(/^(sword|blade|staff|whisk|fan)/), 7);
  await sheet('07_armor_robe.png', eqs(/^(armor|robe)/), 10);
  await sheet('08_acc_flyer_storage.png', eqs(/^(pendant|ring|bracelet|boat|gourd|lotus|bag|sring)/), 9);
  await sheet('09_treasures.png', eqs(/^(furnace|disc|pagoda|cauldron|mirror|seal|bell|hulu|crystal|amulet)/), 8);
  await sheet('10_frames.png', [...frames, ...['it_herb1', 'it_pill_qi2', 'eq_sword3', 'eq_armor4', 'it_core5', 'eq_lotus5' in made ? 'eq_lotus5' : 'it_core6', 'eq_staff7', 'eq_hulu8', 'eq_blade9', 'eq_sword10']], 10, false);
  await sheet('11_framed.png', ['it_herb1', 'it_pill_qi2', 'eq_sword3', 'eq_armor4', 'it_core5', 'eq_lotus5', 'eq_staff7', 'eq_hulu8', 'eq_blade9', 'eq_sword10'], 10, true);
  console.log('预览图 →', sheetDir);
}
