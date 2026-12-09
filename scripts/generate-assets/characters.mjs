// 模块化像素人物生成器：输出分层精灵表（身体 / 服装 / 发型 / 武器 / 饰品 / 御剑特效）到 public/assets/characters/。
// 每张表 8 列 × 5 行，单帧 32×48；所有图层使用同一套姿势表，保证逐帧对齐。
// 身体、服装、头发用「标记色」绘制，运行时（src/render/characters.ts）按肤色 / 发色 / 服装主辅色换色。
// 用法：node scripts/generate-assets/characters.mjs [--preview <目录>]
import fs from 'node:fs';
import path from 'node:path';
import { Img, P, hex, outline } from '../pixel/lib.mjs';

const FW = 32, FH = 48, COLS = 8, ROWS = 5;
const OUT = 'public/assets/characters';

// ---------- 标记色（暗 → 亮，各 4 阶；与统一调色板无任何重合） ----------
export const MARKERS = {
  skin: ['#4b004b', '#870087', '#c300c3', '#ff00ff'],
  c1: ['#004b00', '#008700', '#00c300', '#00ff00'],
  c2: ['#00004b', '#000087', '#0000c3', '#0000ff'],
  hair: ['#4b4b00', '#878700', '#c3c300', '#ffff00'],
};
const S = MARKERS.skin, C1 = MARKERS.c1, C2 = MARKERS.c2, H = MARKERS.hair;
const key = v => (v[0] << 16) | (v[1] << 8) | v[2];
const MK_OF = new Map();
for (const ramp of Object.values(MARKERS)) ramp.forEach((c, i) => MK_OF.set(key(hex(c)), { ramp, i }));
const INK = hex('ink0'), INK_KEY = key(INK);

// ---------- 动画表（与运行时 ANIMS 一致） ----------
export const ANIMS = {
  walk_down: { row: 0, from: 0, n: 4, fps: 8 }, idle_down: { row: 0, from: 4, n: 2, fps: 2 },
  walk_side: { row: 1, from: 0, n: 4, fps: 8 }, idle_side: { row: 1, from: 4, n: 2, fps: 2 },
  walk_up: { row: 2, from: 0, n: 4, fps: 8 }, idle_up: { row: 2, from: 4, n: 2, fps: 2 },
  attack: { row: 3, from: 0, n: 3, fps: 10 }, cast: { row: 3, from: 3, n: 3, fps: 6 },
  hurt: { row: 3, from: 6, n: 1, fps: 1 }, dead: { row: 3, from: 7, n: 1, fps: 1 },
  meditate: { row: 4, from: 0, n: 2, fps: 1.5 }, fly: { row: 4, from: 2, n: 2, fps: 6 },
  breakthrough: { row: 4, from: 4, n: 2, fps: 5 },
};

// ---------- 基础绘制工具 ----------
const lerp = (a, b, t) => a + (b - a) * t;
const inEl = (x, y, cx, cy, rx, ry) => { const dx = (x - cx) / rx, dy = (y - cy) / ry; return dx * dx + dy * dy <= 1; };
/** 粗线：沿折线逐点盖 w×w 方块（坐标为方块左上角） */
function limb(t, pts, w, col) {
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
    for (let i = 0; i <= n; i++) t.rect(Math.round(lerp(ax, bx, i / n)), Math.round(lerp(ay, by, i / n)), w, w, col);
  }
}
/** 梯形：自上而下逐行插值左右边界 */
function trap(t, y0, xl0, xr0, y1, xl1, xr1, col) {
  for (let y = y0; y <= y1; y++) {
    const k = y1 === y0 ? 0 : (y - y0) / (y1 - y0), xl = Math.round(lerp(xl0, xl1, k)), xr = Math.round(lerp(xr0, xr1, k));
    for (let x = xl; x <= xr; x++) t.set(x, y, typeof col === 'function' ? col(x, y) : col);
  }
}
/** 标记色自动明暗：左上受光提亮一阶，右下背光压暗一阶（仅处理基准阶 2） */
function autoshade(t) {
  const m = t.clone();
  m.each((x, y) => {
    if (!m.a(x, y)) return; const mk = MK_OF.get(key(m.get(x, y))); if (!mk || mk.i !== 2) return;
    if (!m.a(x + 1, y) || !m.a(x, y + 1)) t.set(x, y, mk.ramp[1]);
    else if (!m.a(x - 1, y) || !m.a(x, y - 1)) t.set(x, y, mk.ramp[3]);
  });
}
/** 把部件盖到图层上；部件边缘压在已有像素上时，把被压像素改为其色阶最暗色，形成内部分隔线 */
function blitSep(dst, t, sep) {
  if (sep) t.each((x, y) => {
    if (t.a(x, y) || !dst.a(x, y)) return;
    if (!(t.a(x + 1, y) || t.a(x - 1, y) || t.a(x, y + 1) || t.a(x, y - 1))) return;
    const mk = MK_OF.get(key(dst.get(x, y))); if (mk) dst.set(x, y, mk.ramp[0]);
  });
  dst.draw(t);
}
class Frame {
  constructor() { this.img = new Img(FW, FH); }
  part(fn, { shade = true, sep = true } = {}) { const t = new Img(FW, FH); fn(t); if (shade) autoshade(t); blitSep(this.img, t, sep); return this; }
}

// ---------- 姿势 ----------
// 脚底最低一行 y=45（描边在 46），脚底中心 x=16。头部中心 (15.5,20)，12×11 像素。
function front(o = {}) {
  const dy = o.dy || 0, up = -(o.lift || 0), g = 45 + up;
  return {
    view: o.back ? 'back' : 'front', ground: g, head: [15.5, 20 + dy + up], top: 26 + dy + up, hip: 36 + (o.hipDy || 0) + up,
    arms: [{ s: [10, 27 + dy + up], h: o.aL || [10, 34 + dy + up], out: -1 }, { s: [20, 27 + dy + up], h: o.aR || [20, 34 + dy + up], out: 1 }],
    feet: [{ x: 12, y: g - (o.lL || 0) }, { x: 17, y: g - (o.lR || 0) }],
    sway: o.sway || 0, flare: o.flare || 0, tilt: o.tilt || 0, wind: o.wind || 0, wp: o.wp, lean: 0, float: !!o.lift,
  };
}
const back = o => front({ ...o, back: true });
function side(o = {}) {
  const dy = o.dy || 0, up = -(o.lift || 0), g = 45 + up, ln = o.lean || 0;
  return {
    view: 'side', ground: g, lean: ln, head: [15.5 + ln, 20 + dy + up], top: 26 + dy + up, hip: 36 + (o.hipDy || 0) + up,
    arms: [{ s: [15 + ln, 27 + dy + up], h: o.aF || [15, 34 + dy + up], out: -1, far: true }, { s: [15 + ln, 27 + dy + up], h: o.aN || [15, 34 + dy + up], out: -1 }],
    feet: [{ x: 14 + (o.fF || 0), y: g - (o.lF || 0) }, { x: 14 + (o.fN || 0), y: g - (o.lN || 0) }],
    sway: o.sway || 0, flare: o.flare || 0, tilt: 0, wind: o.wind || 0, wp: o.wp, lying: !!o.lying, fly: !!o.fly,
  };
}
function sit(o = {}) {
  const dy = o.dy || 0;
  return {
    view: 'front', sit: true, ground: 45, head: [15.5, 25 + dy], top: 31 + dy, hip: 41,
    arms: [{ s: [10, 32 + dy], h: [8, 39], out: -1 }, { s: [20, 32 + dy], h: [22, 39], out: 1 }],
    feet: [], sway: 0, flare: 0, tilt: 0, wind: 0, lean: 0,
  };
}
const WALK_F = [
  { lR: 2, aL: [10, 33], aR: [20, 35], tilt: -1 }, { dy: -1, hipDy: -1, sway: 1 },
  { lL: 2, aL: [10, 35], aR: [20, 33], tilt: 1 }, { dy: -1, hipDy: -1, sway: -1 },
];
const WALK_S = [
  { fN: 3, fF: -3, aN: [12, 33], aF: [18, 33] }, { dy: -1, hipDy: -1, lF: 2, fF: 1, aN: [14, 33], aF: [16, 33] },
  { fN: -3, fF: 3, aN: [18, 33], aF: [12, 33] }, { dy: -1, hipDy: -1, lN: 2, fN: 1, aN: [16, 33], aF: [14, 33] },
];
const POSES = [
  [...WALK_F.map(front), front(), front({ dy: 1 }), null, null],
  [...WALK_S.map(side), side(), side({ dy: 1 }), null, null],
  [...WALK_F.map(back), back(), back({ dy: 1 }), null, null],
  [
    // 攻击：蓄势（收臂后拉）→ 挥出（前弓步 + 弧光）→ 收势（下劈到底）
    side({ lean: -1, fN: -2, fF: 2, aN: [10, 30], aF: [18, 30], wp: { ang: -125 } }),
    side({ lean: 2, fN: 3, fF: -3, aN: [19, 28], aF: [12, 31], wp: { ang: -8, open: true, swish: { c: [16, 28], r: 13, a0: -150, a1: -20 } } }),
    side({ lean: 2, dy: 1, fN: 3, fF: -3, aN: [19, 33], aF: [12, 30], wp: { ang: 55, open: true, swish: { c: [17, 29], r: 13, a0: -25, a1: 40, thin: true } } }),
    // 施法：起手 → 掐诀前指 → 灵光最盛
    side({ aN: [19, 30], aF: [18, 31], wp: { ang: -90 } }),
    side({ aN: [21, 27], aF: [19, 29], wp: { ang: -90, open: true, glow: 1 } }),
    side({ dy: -1, aN: [21, 26], aF: [20, 28], wp: { ang: -80, open: true, glow: 2 } }),
    // 受击：后仰、单脚离地
    side({ lean: -2, fN: 1, fF: -2, lF: 1, aN: [19, 29], aF: [10, 30], wp: { ang: 25 } }),
    // 倒地：侧立姿势沿对角线翻转为横躺（头朝左）
    side({ lift: 1, lying: true, aN: [18, 31], fN: 1, fF: -1, wp: { at: [22, 27], ang: 90, hand: false } }),
  ],
  [
    sit(), sit({ dy: 1 }),
    side({ lift: 3, fly: true, wind: 2, fN: 2, fF: -2, aN: [12, 30], aF: [17, 29] }),
    side({ lift: 3, fly: true, wind: 3, dy: 1, fN: 2, fF: -2, aN: [12, 31], aF: [17, 30] }),
    front({ lift: 2, aL: [6, 17], aR: [24, 17], flare: 2, wind: 2, wp: null }),
    front({ lift: 3, aL: [5, 16], aR: [25, 16], flare: 3, wind: 3, wp: null }),
    null, null,
  ],
];

// ---------- 身体 ----------
const EYE = P.ink1;
function drawHead(F, p, sex) {
  const [hx, hy] = p.head;
  F.part(t => {
    t.ellipse(hx, hy, 6, 5.6, S[2]);
    if (p.view === 'side') t.set(hx + 6.5, hy + 2, S[2]);
  });
  // 五官直接画在图层上（不参与明暗）
  const im = F.img;
  if (p.view === 'front') {
    const ex = [hx - 2.5, hx + 2.5];
    for (const x of ex) im.rect(x, hy + 1, 1, 2, EYE);
    if (sex === 1) { im.set(ex[0] - 1, hy + 1, EYE); im.set(ex[1] + 1, hy + 1, EYE); im.set(ex[0] - 1, hy + 3, S[1]); im.set(ex[1] + 1, hy + 3, S[1]); }
    else { im.set(ex[0], hy, S[1]); im.set(ex[1], hy, S[1]); }
  } else if (p.view === 'side') {
    im.rect(hx + 3.5, hy + 1, 1, 2, EYE); if (sex === 1) im.set(hx + 2.5, hy + 1, EYE);
    im.set(hx - 0.5, hy + 1, S[1]); im.set(hx - 0.5, hy + 2, S[1]); im.set(hx + 4.5, hy + 4, S[1]);
  }
}
function drawBody(F, p, sex) {
  const sideV = p.view === 'side';
  const arm = a => F.part(t => limb(t, [a.s, a.h], 2, S[2]));
  const torso = () => F.part(t => {
    for (let y = p.top; y < p.hip; y++) {
      const sx = sideV ? Math.round(p.lean * (1 - (y - p.top) / Math.max(1, p.hip - 1 - p.top))) : 0;
      sideV ? t.rect(12 + sx, y, 7, 1, S[2]) : t.rect(12, y, 8, 1, S[2]);
    }
    for (let x = 14; x <= 17; x++) t.set(x + (sideV ? p.lean : 0), p.top, S[1]);
  });
  if (p.sit) {
    F.part(t => t.ellipse(15.5, p.ground - 2.5, 8.5, 3, S[2]));
    torso(); p.arms.forEach(arm); drawHead(F, p, sex); return;
  }
  const leg = (f, i) => F.part(t => {
    if (sideV) { limb(t, [[14, p.hip - 1], [f.x, f.y - 4]], 3, S[2]); t.rect(f.x, f.y - 1, 5, 2, S[2]); }
    else { t.rect(f.x, p.hip - 1, 3, f.y - p.hip, S[2]); t.rect(f.x - (i ? 0 : 1), f.y - 1, 4, 2, S[2]); }
  });
  if (sideV) { arm(p.arms[0]); leg(p.feet[0], 0); torso(); leg(p.feet[1], 1); drawHead(F, p, sex); arm(p.arms[1]); }
  else { p.feet.forEach(leg); torso(); p.arms.forEach(arm); drawHead(F, p, sex); }
}

// ---------- 服装 ----------
const GOLD = [P.gol2, P.gol3, P.gol4];
export const STYLES = {
  // long：长袍；tunic：短衣下摆相对胯部的行数；sl：袖宽 [肩, 袖口]；cover：袖长占手臂比例
  cloth: { name: '布衣', tunic: 2, sl: [2, 3], cover: 0.7, pants: C2, shoe: [P.brn1, P.brn2], sash: 'rope' },
  robe: { name: '道袍', long: true, hemW: 2, sl: [3, 5], cover: 1, shoe: [P.gry1, P.gry2], sash: 'sash', collar: true },
  martial: { name: '劲装', tunic: 1, sl: [2, 2], cover: 1, pants: C1, pantsDark: true, boots: true, bracer: true, sash: 'belt', flap: true, collar: true },
  fayi: { name: '法衣', long: true, hemW: 3, sl: [3, 6], cover: 1, shoe: [P.gry1, P.gry2], sash: 'sash', collar: true, mantle: true, panel: true, goldHem: true, cuff: true },
  demon: { name: '魔袍', long: true, hemW: 2, sl: [3, 5], cover: 1, shoe: [P.ink3, P.ink4], sash: 'sash', collar: true, ragged: true, spikes: true, panel: true },
  monk: { name: '僧衣', long: true, hemW: 2, sl: [3, 4], cover: 1, shoe: [P.brn1, P.brn3], kasaya: true, beads: true },
  noble: { name: '华服', long: true, hemW: 2, sl: [3, 5], cover: 1, shoe: [P.gry1, P.gry2], sash: 'gold', collar: true, band: true, cuff: true, strip: true, pendant: true },
};
/** 袖子：垂臂时向外侧加宽，抬臂 / 平举时向下垂坠 */
function sleeve(t, a, st) {
  const [sx, sy] = a.s, [hx, hy] = a.h, dx = hx - sx, dy = hy - sy, L = Math.max(1, Math.hypot(dx, dy));
  const droop = hy < sy - 2 || Math.abs(dx) >= Math.abs(dy), end = st.cover >= 1 ? L - 2 : L * st.cover;
  for (let u = 0; u <= end; u += 0.5) {
    const k = u / L, x = Math.round(sx + dx * k), y = Math.round(sy + dy * k), w = Math.round(lerp(st.sl[0], st.sl[1], u / Math.max(1, end)));
    const cuff = (st.cuff || st.bracer) && u > end - (st.bracer ? 3 : 2);
    const col = cuff ? C2[2] : C1[2];
    if (droop) t.rect(x, y, 2, Math.max(2, w), col);
    else if (a.out < 0) t.rect(x + 2 - w, y, w, 2, col); else t.rect(x, y, w, 2, col);
  }
}
const hand = (F, a) => F.part(t => { t.rect(a.h[0], a.h[1], 2, 2, S[2]); t.set(a.h[0] + 1, a.h[1] + 1, S[1]); }, { shade: false });
function drawOutfit(F, p, st, frameNo) {
  const sideV = p.view === 'side', backV = p.view === 'back', g = p.ground, { top, hip } = p, ln = sideV ? p.lean : 0;
  const waist = hip - 4, hemY = g - 2;
  const tx0 = 12, tx1 = sideV ? 18 : 19;           // 躯干左右边界（胯部）
  const leanAt = y => sideV ? Math.round(ln * (1 - (y - top) / Math.max(1, hip - 1 - top))) : 0;
  const pantsCol = st.pants ? (st.pantsDark ? st.pants[1] : st.pants[2]) : null;
  const shoe = f => F.part(t => {
    const sc = st.shoe || [C2[1], C2[2]];
    if (sideV) { t.rect(f.x, f.y - 1, 5, 2, sc[0]); t.rect(f.x, f.y - 1, 4, 1, sc[1]); if (st.boots) t.rect(f.x, f.y - 5, 3, 4, sc[1]); }
    else { const x = f.x - (f === p.feet[0] ? 1 : 0); t.rect(x, f.y - 1, 4, 2, sc[0]); t.rect(x, f.y - 1, 3, 1, sc[1]); if (st.boots) t.rect(f.x, f.y - 5, 3, 4, sc[1]); }
  }, { shade: false });
  const leg = f => {
    if (pantsCol) F.part(t => { sideV ? limb(t, [[14, hip - 1], [f.x, f.y - 4]], 3, pantsCol) : t.rect(f.x, hip - 1, 3, f.y - hip, pantsCol); });
    shoe(f);
  };
  // 下摆（长袍）
  const skirt = () => F.part(t => {
    let xl = tx0 - st.hemW - p.flare + p.sway, xr = tx1 + st.hemW + p.flare + p.sway;
    if (sideV) {
      const fx = p.feet.map(f => f.x);
      xl = Math.min(13, Math.min(...fx)) - st.hemW - p.wind * 2; xr = Math.max(18, Math.max(...fx) + 3) + (st.hemW > 1 ? 1 : 0) - (p.wind ? 1 : 0);
    }
    trap(t, hip - 2, tx0, tx1, hemY, xl, xr, C1[2]);
    if (p.tilt) for (let x = xl; x <= xr; x++) if (p.tilt < 0 ? x <= 15 : x >= 16) t.set(x, hemY + 1, C1[2]);
    if (sideV && p.wind) for (let i = 0; i < p.wind + 1; i++) { t.clear(xl + i, hemY - (p.wind > 2 ? 0 : i)); t.clear(xl, hemY - i); }
    const y0 = hip + 1, n = hemY - y0;
    // 衣褶
    for (let y = y0; y <= hemY; y++) {
      const k = (y - y0) / Math.max(1, n), mid = (xl + xr) / 2, a0 = (tx0 + tx1) / 2;
      const fx1 = Math.round(lerp(a0 - 2, mid - 3 - p.flare, k)), fx2 = Math.round(lerp(a0 + 2, mid + 3 + p.flare, k));
      if (!st.panel && !st.strip) { if (y > y0 + 1) t.set(fx1, y, C1[1]); if (y > y0 + 3) t.set(fx2, y, C1[1]); }
      const cx = Math.round(lerp(a0, mid, k) - 0.5);
      if (st.panel && !backV) { if (sideV) { t.set(edge(y) - 1, y, C2[2]); t.set(edge(y), y, C2[1]); } else { t.rect(cx - 1, y, 4, 1, C2[2]); t.set(cx - 2, y, C1[0]); t.set(cx + 3, y, C1[0]); } }
      if (st.strip && !backV) { if (sideV) t.set(edge(y), y, C2[2]); else t.rect(cx, y, 2, 1, C2[2]); }
      if ((st.panel || st.strip) && backV && y > y0 + 1) t.set(cx + (y & 1 ? 0 : 1), y, C1[1]);
    }
    function edge(y) { let x = FW - 1; while (x > 0 && !t.a(x, y)) x--; return x; }
    if (st.band) for (let x = xl - 1; x <= xr + 1; x++) for (const y of [hemY - 1, hemY, hemY + 1]) if (t.a(x, y)) t.set(x, y, y === hemY - 1 ? C2[3] : C2[2]);
    if (st.goldHem) for (let x = xl - 1; x <= xr + 1; x++) for (const y of [hemY - 1, hemY + 1, hemY]) if (t.a(x, y) && (y === hemY - 1 || t.a(x, y + 1) === 0)) t.set(x, y, y === hemY - 1 ? GOLD[1] : GOLD[0]);
    if (st.ragged) for (let x = xl; x <= xr; x++) { const k = ((x + frameNo * 2) % 4 + 4) % 4; if (k === 0) { t.clear(x, hemY); t.clear(x, hemY + 1); } else if (k === 2) t.set(x, hemY + 1, C1[2]); }
  });
  // 上身
  const torso = () => F.part(t => {
    const bot = st.long ? hip - 2 : hip - 1 + st.tunic;
    for (let y = top; y <= bot; y++) t.rect(tx0 + leanAt(y), y, tx1 - tx0 + 1, 1, C1[2]);
    if (st.flap && !p.sit) { const fx = sideV ? 16 : 14; t.rect(fx, hip, sideV ? 3 : 4, 4, C1[2]); for (let x = fx; x < fx + (sideV ? 3 : 4); x++) t.set(x, hip + 3, C2[2]); }
    if (backV) { if (st.collar) for (let x = 14; x <= 17; x++) t.set(x, top, C2[2]); return; }
    const l0 = leanAt(top);
    if (sideV) {
      // 侧面领口：前襟一道斜线
      t.set(18 + l0, top, S[1]); t.set(17 + l0, top, S[1]);
      if (st.collar) { t.set(16 + l0, top, C2[2]); t.set(17 + l0, top + 1, C2[2]); t.set(18 + leanAt(top + 2), top + 2, C2[2]); t.set(18 + leanAt(top + 3), top + 3, C2[2]); }
      else { t.set(17 + l0, top + 1, C1[1]); t.set(18 + leanAt(top + 2), top + 2, C1[1]); }
    } else {
      // 正面交领（y 形）
      t.set(15, top, S[1]); t.set(16, top, S[1]); t.set(15, top + 1, S[1]);
      const cc = st.collar ? C2[2] : C1[1];
      t.set(17, top, cc); t.set(16, top + 1, cc); t.set(15, top + 2, cc); t.set(14, top + 3, cc); if (st.long || st.tunic > 1) t.set(13, top + 4, cc);
      t.set(14, top, cc); t.set(14, top + 1, cc);
    }
    if (st.beads) { const bx = sideV ? [17, 18, 18] : [13, 14, 16, 17, 18]; bx.forEach((x, i) => t.set(x + l0, top + 1 + (sideV ? i : [0, 1, 2, 1, 0][i]), P.brn4)); }
  });
  const belt = () => {
    if (!st.sash) return;
    F.part(t => {
      const col = st.sash === 'gold' ? GOLD[1] : st.sash === 'rope' ? C2[1] : C2[2], rows = st.sash === 'rope' ? 1 : 2;
      for (let i = 0; i < rows; i++) { const y = waist + 1 + i; t.rect(tx0 + leanAt(y), y, tx1 - tx0 + 1, 1, i ? (st.sash === 'gold' ? GOLD[0] : C2[1]) : col); }
      const kx = sideV ? 17 : backV ? 15 : 14;
      if (st.sash === 'gold') { t.rect(sideV ? 18 : 15, waist + 1, sideV ? 1 : 2, 2, GOLD[2]); }
      if (st.sash === 'belt') t.rect(sideV ? 18 : 15, waist + 1, sideV ? 1 : 2, 2, GOLD[1]);
      if (st.sash === 'sash' && !p.sit) { t.rect(kx, waist + 3, 1, 4, C2[2]); t.set(kx + 1, waist + 3, C2[1]); if (st.goldHem) t.set(kx, waist + 7, GOLD[1]); }
      if (st.sash === 'rope' && !p.sit) t.rect(kx, waist + 2, 1, 2, C2[1]);
      if (st.pendant && !p.sit && !backV) { const px = sideV ? 16 : 18; t.set(px, waist + 3, GOLD[0]); t.rect(px, waist + 4, 1, 2, P.tea4); }
    }, { shade: false });
  };
  const kasaya = () => F.part(t => {
    const n = hip - 2 - top;
    for (let y = top; y <= hip - 2; y++) {
      const k = (y - top) / n, xc = sideV ? Math.round(lerp(17 + ln, 13, k)) : Math.round(backV ? lerp(13, 18, k) : lerp(18, 13, k));
      t.rect(Math.max(tx0 + leanAt(y), xc - 1), y, Math.min(3, tx1 + leanAt(y) - xc + 2), 1, C2[2]);
    }
  });
  const mantle = () => F.part(t => {
    trap(t, top, tx0 + ln, tx1 + ln, top + 3, tx0 - (sideV ? 1 : 3) + ln, tx1 + (sideV ? 1 : 3) + ln, C2[2]);
    for (let x = 0; x < FW; x++) if (t.a(x, top + 3)) t.set(x, top + 3, GOLD[1]);
    if (!backV && !sideV) { t.set(15, top, S[1]); t.set(16, top, S[1]); t.set(15, top + 1, GOLD[1]); t.set(16, top + 1, GOLD[1]); }
  });
  const spikes = () => F.part(t => {
    // 魔袍：竖起的尖领与肩刺
    if (sideV) { t.rect(11 + ln, top - 2, 2, 3, C2[2]); t.set(11 + ln, top - 3, C2[2]); t.set(12 + ln, top, C2[1]); }
    else for (const s of [-1, 1]) { const x = s < 0 ? 11 : 20; t.rect(x, top - 2, 1, 3, C2[2]); t.set(x + s, top - 1, C2[2]); t.set(x + s, top, C2[2]); t.set(x + s, top - 3, C2[2]); t.set(x + s * 2, top + 1, C2[2]); }
  });
  const lap = () => F.part(t => {
    // 打坐：盘起的双腿
    const col = st.long ? C1[2] : pantsCol, dk = st.long ? C1[1] : (st.pants || C1)[st.pantsDark ? 0 : 1];
    t.ellipse(15.5, g - 2.5, 9.2, 3.2, col);
    for (let i = 0; i < 7; i++) { t.set(11 + i, g - 1 - Math.round(i / 3), dk); if (i < 5) t.set(20 - i, g - 2 + Math.round(i / 4), dk); }
    if (st.band) for (let x = 6; x < 26; x++) if (t.a(x, g) && !t.a(x, g + 1)) t.set(x, g, C2[2]);
    if (st.goldHem) for (let x = 6; x < 26; x++) if (t.a(x, g) && !t.a(x, g + 1)) t.set(x, g, GOLD[1]);
  });
  const slv = a => { F.part(t => sleeve(t, a, st)); hand(F, a); };

  if (p.sit) { lap(); torso(); if (st.kasaya) kasaya(); belt(); p.arms.forEach(slv); if (st.mantle) mantle(); if (st.spikes) spikes(); }
  else if (sideV) {
    slv(p.arms[0]); leg(p.feet[0]); if (!st.long) { torso(); leg(p.feet[1]); } else { leg(p.feet[1]); skirt(); torso(); }
    if (st.kasaya) kasaya(); belt(); if (st.spikes) spikes(); slv(p.arms[1]); if (st.mantle) mantle();
  } else {
    p.feet.forEach(leg); if (st.long) skirt(); torso(); if (st.kasaya) kasaya(); belt(); if (st.spikes) spikes(); p.arms.forEach(slv); if (st.mantle) mantle();
  }
}

// ---------- 发型 ----------
export const HAIRS = [
  { name: '束发髻', sex: 'm' }, { name: '披肩长发', sex: 'mf' }, { name: '高马尾', sex: 'mf' }, { name: '双丫髻', sex: 'f' },
  { name: '短发', sex: 'm' }, { name: '光头', sex: 'm' }, { name: '束发冠', sex: 'm' }, { name: '长发簪', sex: 'f' },
];
const FRINGE = { part: [2, 4, 5.2, 5.2], bangs: [-1, -1, 4, 5.2, 5.2], messy: [-1, 3, 5.2] };
function drawHair(F, p, n) {
  if (n === 5) return;
  const [hx, hy] = p.head, v = p.view, w = p.wind || 0;
  const fr = n === 3 || n === 7 ? FRINGE.bangs : n === 4 ? FRINGE.messy : FRINGE.part;
  const capTest = (x, y) => {
    if (v === 'back') return true;
    if (v === 'front') { const r = y - (hy - 2); if (r < 0) return true; const gap = fr[r]; return gap !== undefined && Math.abs(x - hx) > gap; }
    return y <= hy - 4 || x <= hx - 1.5 - Math.max(0, y - (hy + 1)) * 1.5 || (y === hy - 3 && x <= hx + 4) || (y === hy - 2 && x <= hx + 2) || (x <= hx + 0.5 && y <= hy - 1);
  };
  const cap = t => {
    for (let y = hy - 9; y <= hy + 7; y++) for (let x = 0; x < FW; x++) if (inEl(x, y, hx, hy - 0.6, 6.6, 6.1) && capTest(x, y)) t.set(x, y, (x - hx) * 0.7 + (y - (hy - 2)) * 0.5 > 3.2 ? H[1] : H[2]);
    if (n === 4 && v !== 'back') { t.set(hx - 2.5, hy - 8, H[2]); t.set(hx + 1.5, hy - 8, H[2]); t.set(hx + 3.5, hy - 7, H[2]); if (v === 'front') { t.set(hx - 1.5, hy - 1, H[2]); t.set(hx + 2.5, hy - 1, H[2]); } }
    if (fr === FRINGE.bangs && v === 'front') { t.clear(hx - 0.5, hy - 1); t.set(hx - 0.5, hy - 2, H[1]); }
    for (let x = hx - 3.5; x <= hx - 0.5; x++) if (t.a(x, hy - 5)) t.set(x, hy - 5, H[3]);
  };
  /** 披散的长发：len 为垂到头部中心以下的行数 */
  const long = (t, len, lock) => {
    if (v === 'back') {
      for (let y = hy + 4; y <= hy + len; y++) { const k = (y - hy - 4) / (len - 4), hw = lerp(6.3, 4.6, k) + (w ? 1 : 0); for (let x = 0; x < FW; x++) if (Math.abs(x - hx) <= hw && !(y === hy + len && (x & 1))) t.set(x, y, (x === Math.round(hx - 2) || x === Math.round(hx + 2.5)) && y > hy + 5 ? H[1] : H[2]); }
    } else if (v === 'front') {
      for (const s of [-1, 1]) for (let y = hy + 1; y <= hy + lock - (w ? 3 : 0); y++) {
        const k = (y - hy - 1) / lock, off = w ? Math.round(k * (w + 1)) : 0;
        t.set(hx + s * (6.5 + off), y, H[2]); if (k < 0.75) t.set(hx + s * (5.5 + off), y, H[2]);
      }
    } else {
      for (let y = hy + 2; y <= hy + len; y++) {
        const k = (y - hy - 2) / (len - 2), off = Math.round(k * w * 2.2), x1 = hx - 4.5 - Math.round(k) - off + (k > 0.85 ? -1 : 0), x0 = hx - 6.5 - Math.round(k) - off;
        for (let x = x0; x <= x1; x++) t.set(x, y - (w > 1 ? Math.round(k * (w - 1) * 1.5) : 0), H[2]);
      }
    }
  };
  const buns = [], bun = (t, bx, by, rx, ry) => buns.push([bx, by + 1, rx, ry]);
  const deco = [];                                   // 发饰（固定色，不参与明暗）
  F.part(t => {
    cap(t);
    if (n === 0) { bun(t, v === 'side' ? hx - 1 : hx, hy - 9, 2.4, 2.2); deco.push(im => im.rect(Math.round((v === 'side' ? hx - 1 : hx) - 1.5), hy - 7, 4, 1, P.tea3)); }
    if (n === 1) long(t, 13, 11);
    if (n === 2) {
      if (v === 'front') { bun(t, hx, hy - 8.5, 1.8, 1.6); for (let y = hy; y <= hy + 8 - w; y++) { t.set(hx + 7.5 + (y > hy + 5 ? 1 : 0) + (w ? 1 : 0), y, H[2]); if (y > hy + 2) t.set(hx + 6.5 + (w ? 1 : 0), y, H[2]); } deco.push(im => im.rect(hx - 1.5, hy - 7, 4, 1, P.red3)); }
      else if (v === 'back') { bun(t, hx, hy - 8, 2, 1.8); for (let y = hy - 6; y <= hy + 11; y++) { const hw = y < hy + 8 ? 1.6 : 0.6; for (let x = 0; x < FW; x++) if (Math.abs(x - hx) <= hw) t.set(x, y, y > hy - 5 && x === Math.round(hx + 0.5) ? H[1] : H[2]); } deco.push(im => im.rect(hx - 1.5, hy - 6, 4, 1, P.red3)); }
      else {
        const lift = w > 1 ? w : 0;
        for (let i = 0; i <= 13; i++) { const k = i / 13, x = Math.round(hx - 7.5 - Math.sin(k * 2.6) * 1.6 - k * w * 2.5), y = Math.round(hy - 5 + k * (13 - lift * 3)); t.rect(x, y, k < 0.85 ? 2 : 1, 1 + (lift ? 1 : 0), H[2]); }
        deco.push(im => im.rect(hx - 7.5, hy - 6, 2, 2, P.red3));
      }
    }
    if (n === 3) {
      if (v === 'side') { bun(t, hx - 2, hy - 8, 2.6, 2.4); deco.push(im => im.rect(hx - 3.5, hy - 6, 3, 1, P.red3)); }
      else { for (const s of [-1, 1]) { bun(t, hx + s * 5, hy - 7.5, 2.5, 2.4); for (let y = hy + 1; y <= hy + 4; y++) t.set(hx + s * 6.5, y, H[2]); } deco.push(im => { im.rect(hx - 6.5, hy - 5, 3, 1, P.red3); im.rect(hx + 3.5, hy - 5, 3, 1, P.red3); }); }
    }
    if (n === 6) {
      const bx = v === 'side' ? hx - 1 : hx; bun(t, bx, hy - 8.5, 2, 1.8); long(t, 9, 6);
      deco.push(im => { im.rect(bx - 1.5, hy - 10, 4, 3, GOLD[1]); im.rect(bx - 1.5, hy - 10, 2, 1, GOLD[2]); im.rect(bx - 0.5, hy - 11, 2, 1, GOLD[1]); im.set(bx - 0.5, hy - 9, P.tea4); im.set(bx + 0.5, hy - 9, P.tea4); im.rect(bx - 4.5, hy - 9, 3, 1, GOLD[2]); im.rect(bx + 2.5, hy - 9, 3, 1, GOLD[1]); });
    }
    if (n === 7) {
      const bx = v === 'side' ? hx - 3 : hx; bun(t, bx, hy - 8, 3, 2); long(t, 14, 12);
      deco.push(im => { for (let i = 0; i < 5; i++) im.set(bx + 1.5 + i, hy - 8 - Math.round(i * 0.6), GOLD[2]); im.set(bx + 6.5, hy - 11, P.red4); im.set(bx + 6.5, hy - 10, P.red3); });
    }
  });
  buns.forEach(b => F.part(t => t.ellipse(...b, H[2])));
  deco.forEach(d => d(F.img));
}

// ---------- 武器 ----------
export const WEAPONS = ['sword', 'staff', 'blade', 'fan'];
function weaponSpec(p, kind) {
  if (p.wp === null) return null;
  if (p.fly && kind === 'sword') return null;        // 御剑时佩剑在脚下
  const frontV = p.view === 'front', nh = p.arms[p.view === 'side' ? 1 : 0].h;
  if (p.sit) return kind === 'fan' ? { at: [9, p.hip - 2], ang: -30, hand: true, sitHand: true } : { at: [kind === 'staff' ? 12 : 9, p.hip - 1], ang: 0, lapW: true };
  if (p.view === 'back') return { strapped: true };
  const base = { at: [nh[0], nh[1] + 1], hand: true, ...(p.wp || {}) };
  if (base.ang === undefined) base.ang = kind === 'staff' ? (frontV ? -90 : -25) : kind === 'fan' ? (frontV ? 100 : 50) : frontV ? 105 : 140;
  return base;
}
function drawWeapon(F, p, kind) {
  const w = weaponSpec(p, kind); if (!w) return null;
  const im = F.img;
  if (w.strapped) {
    // 背后斜背
    if (kind === 'fan') return null;
    const t0 = p.top;
    if (kind === 'staff') { im.line(22, t0 + 14, 9, t0 - 4, P.brn3); im.rect(7, t0 - 7, 3, 3, P.tea4); im.set(7, t0 - 7, P.tea5); im.set(9, t0 - 4, GOLD[1]); }
    else { if (kind === 'blade') im.line(22, t0 + 11, 13, t0 + 1, P.brn1); im.line(21, t0 + 11, 12, t0 + 1, P.brn2); im.rect(11, t0, 2, 2, GOLD[1]); im.line(10, t0 - 1, 9, t0 - 2, P.brn3); im.set(8, t0 - 3, kind === 'blade' ? P.red3 : GOLD[2]); }
    return null;
  }
  const a = w.ang * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), [gx, gy] = w.at;
  const at = d => [Math.round(gx + dx * d), Math.round(gy + dy * d)];
  const seg = (d0, d1, c, wd = 1) => { const [x0, y0] = at(d0), [x1, y1] = at(d1); im.line(x0, y0, x1, y1, c, wd); };
  const px = Math.round(-dy), py = Math.round(dx);     // 垂直方向（护手）
  if (kind === 'sword') {
    seg(3, 12, P.jad3); seg(3, 9, P.jad4); const [tx, ty] = at(12); im.set(tx, ty, P.tea5);
    const [qx, qy] = at(2); im.set(qx + px, qy + py, GOLD[1]); im.set(qx - px, qy - py, GOLD[1]); im.set(qx, qy, GOLD[2]);
    seg(-2, 1, P.brn2); const [bx, by] = at(-2); im.set(bx, by, P.tea4);
  } else if (kind === 'blade') {
    { const [x0, y0] = at(4), [x1, y1] = at(10); im.line(x0, y0, x1, y1, P.gry3, 2); } seg(3, 11, P.gry5);
    const [qx, qy] = at(2); im.set(qx + px, qy + py, GOLD[0]); im.set(qx - px, qy - py, GOLD[1]); im.set(qx, qy, GOLD[1]);
    seg(-2, 1, P.brn1); const [bx, by] = at(-3); im.set(bx, by, P.red3); im.set(bx - px, by - py + 1, P.red4);
  } else if (kind === 'staff') {
    const carry = w.ang === -25;                     // 侧面行走：平端在腰间
    const lo = w.lapW ? -3 : w.ang === -90 ? -(p.ground - gy) : carry ? -8 : -7, hi = w.lapW ? 15 : w.ang === -90 ? Math.min(19, gy - 6) : 13;
    seg(lo, hi, P.brn3); seg(lo, lo + 2, P.brn2);
    const [ox, oy] = at(hi + 1); im.rect(ox - 1, oy - 1, 3, 3, P.tea4); im.set(ox - 1, oy - 1, P.tea5); im.set(ox + 1, oy + 1, P.tea3);
    const [rx, ry] = at(hi - 1); im.set(rx, ry, GOLD[1]);
    w.orb = [ox, oy];
  } else if (kind === 'fan') {
    if (w.open) {
      for (let d = -55; d <= 55; d += 3) { const b = a + d * Math.PI / 180; for (let r = 3; r <= 9; r++) im.set(gx + Math.cos(b) * r, gy + Math.sin(b) * r, r === 9 ? GOLD[1] : (Math.round(d / 22) & 1) ? P.jad2 : P.jad3); }
      for (const d of [-55, 0, 55]) { const b = a + d * Math.PI / 180; im.line(gx, gy, gx + Math.cos(b) * 8, gy + Math.sin(b) * 8, P.red3); }
    } else { seg(0, 7, P.jad3); seg(0, 2, P.red3); const [tx, ty] = at(8); im.set(tx, ty, GOLD[1]); }
  }
  if (w.hand) { im.rect(w.at[0], w.at[1] - 1, 2, 2, S[2]); im.set(w.at[0] + 1, w.at[1], S[1]); }
  return w;
}
/** 不描边的特效：挥砍弧光、法杖灵光 */
function weaponFx(F, p, kind, w) {
  if (!w) return; const im = F.img;
  if (w.swish && kind !== 'staff') {
    const { c, r, a0, a1, thin } = w.swish, hi = kind === 'fan' ? P.gol5 : P.jad4, lo = kind === 'fan' ? P.gol4 : P.tea4;
    for (let d = a0; d <= a1; d += 2) {
      const b = d * Math.PI / 180, k = (d - a0) / (a1 - a0), x = c[0] + Math.cos(b) * r, y = c[1] + Math.sin(b) * r;
      if (!im.a(x, y)) im.set(x, y, hi);
      if (!thin && k > 0.3) { const x2 = c[0] + Math.cos(b) * (r - 1), y2 = c[1] + Math.sin(b) * (r - 1); if (!im.a(x2, y2)) im.set(x2, y2, k > 0.6 ? hi : lo); }
      if (!thin && k > 0.65) { const x3 = c[0] + Math.cos(b) * (r - 2), y3 = c[1] + Math.sin(b) * (r - 2); if (!im.a(x3, y3)) im.set(x3, y3, lo); }
    }
  }
  if (w.swish && kind === 'staff' && w.orb) { const [ox, oy] = w.orb; for (const [x, y] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) if (!im.a(ox + x, oy + y)) im.set(ox + x, oy + y, P.tea5); }
  if (w.glow) {
    const o = kind === 'staff' && w.orb ? w.orb : kind === 'fan' ? [w.at[0] + 7, w.at[1] - 3] : [w.at[0] + Math.round(Math.cos(w.ang * Math.PI / 180) * 13), w.at[1] + Math.round(Math.sin(w.ang * Math.PI / 180) * 13)];
    const pts = w.glow > 1 ? [[-2, 0], [2, 0], [0, -2], [0, 2], [-3, -3], [3, -3], [-3, 3], [3, 3]] : [[-2, -1], [2, 1], [1, -2], [-1, 2]];
    for (const [x, y] of pts) if (!im.a(o[0] + x, o[1] + y)) im.set(o[0] + x, o[1] + y, (x + y) & 1 ? P.tea4 : P.tea5);
  }
}

// ---------- 饰品 ----------
export const ACCS = { hat: '斗笠', mask: '面巾', halo: '佛光' };
function drawAcc(F, p, kind) {
  const [hx, hy] = p.head, im = F.img, v = p.view;
  if (kind === 'hat') {
    F.part(t => {
      trap(t, hy - 9, hx - 1, hx + 1, hy - 5, hx - 7.5, hx + 7.5, (x, y) => (x + y * 2) % 5 === 0 ? P.brn3 : x < hx - 1 ? P.brn5 : P.brn4);
      for (let x = hx - 8.5; x <= hx + 8.5; x++) t.set(x, hy - 4, x > hx + 3 ? P.brn2 : P.brn3);
      t.set(hx - 0.5, hy - 10, P.brn3); t.set(hx + 0.5, hy - 10, P.brn3);
    }, { shade: false });
  } else if (kind === 'mask') {
    if (v === 'back') { im.rect(hx - 5.5, hy + 2, 12, 1, P.gry1); im.rect(hx - 0.5, hy + 3, 2, 3, P.gry1); return; }
    for (let y = hy + 3; y <= hy + 5; y++) for (let x = 0; x < FW; x++) if (inEl(x, y, hx, hy, 6, 5.6) && (v === 'front' || x > hx - 1)) im.set(x, y, y === hy + 3 ? P.gry2 : P.gry1);
    if (v === 'side') { im.set(hx + 6.5, hy + 3, P.gry2); im.rect(hx - 5.5, hy + 3, 5, 1, P.gry1); }
  } else if (kind === 'halo') {
    const cy = hy - 1;
    for (let y = cy - 11; y <= cy + 11; y++) for (let x = 0; x < FW; x++) {
      const d = Math.hypot(x - hx, y - cy); if (d < 8.7 || d > 10.2 || y > hy + 4) continue;
      im.set(x, y, d < 9.5 ? P.gol5 : P.gol3);
    }
  }
}

// ---------- 御剑特效（画在身体之下） ----------
function drawFly(F, p, i) {
  if (!p.fly) return; const im = F.img, y = p.ground + 1;
  im.rect(6, y, 21, 1, P.jad4); im.rect(6, y + 1, 21, 1, P.jad2); im.rect(27, y, 2, 1, P.tea5); im.set(27, y + 1, P.jad3); im.set(29, y, P.tea5);
  im.rect(5, y - 1, 1, 4, GOLD[1]); im.set(5, y - 1, GOLD[2]); im.rect(2, y, 3, 2, P.brn2); im.set(1, y, P.tea4);
  return () => {
    // 剑光拖尾（不描边）
    for (let k = 0; k < 4; k++) { const x = (k * 7 + i * 3) % 24 + 3; im.set(x, y + 3, P.tea4); im.set(x + 1, y + 3, P.tea5); }
    for (let k = 0; k < 2; k++) im.set(i ? 1 - k : k, y - 1 + k * 3, P.tea4);
  };
}

// ---------- 逐帧合成一张图层表 ----------
/** 倒地帧：沿对角线翻转（保留左上光源），人物横躺、头朝左 */
function transpose(src) { const o = new Img(FW, FH); o.each((X, Y) => { const v = src.get(Y - 23, X + 13); if (v && v[3]) o.set(X, Y, v); }); return o; }
function cleanHead(img, pre, p, { cutFill }) {
  const [hx, hy] = p.head;
  img.each((x, y) => {
    if (!inEl(x, y, hx, hy, 6, 5.6) && !(p.view === 'side' && x === hx + 6.5 && y === hy + 2)) return;
    if (cutFill) img.clear(x, y); else if (!pre.a(x, y)) img.clear(x, y);
  });
}
function sheet(draw) {
  const out = new Img(FW * COLS, FH * ROWS);
  POSES.forEach((row, r) => row.forEach((p, c) => {
    if (!p) return;
    let img = draw(p, r * COLS + c);
    if (p.lying) img = transpose(img);
    out.draw(img, c * FW, r * FH);
  }));
  return out;
}
const LAYERS = {};
function build() {
  for (const [i, sx] of ['m', 'f'].entries()) LAYERS[`char_body_${sx}`] = { kind: 'body', img: sheet(p => { const F = new Frame(); drawBody(F, p, i); outline(F.img); return F.img; }) };
  for (const [id, st] of Object.entries(STYLES)) LAYERS[`char_outfit_${id}`] = { kind: 'outfit', name: st.name, img: sheet((p, no) => {
    const F = new Frame(); drawOutfit(F, p, st, no);
    cleanHead(F.img, F.img, p, { cutFill: true }); const pre = F.img.clone(); outline(F.img); cleanHead(F.img, pre, p, {});
    return F.img;
  }) };
  HAIRS.forEach((h, n) => LAYERS[`char_hair_${n}`] = { kind: 'hair', name: h.name, sex: h.sex, img: sheet(p => {
    const F = new Frame(); drawHair(F, p, n); const pre = F.img.clone(); outline(F.img); cleanHead(F.img, pre, p, {}); return F.img;
  }) });
  for (const k of WEAPONS) LAYERS[`char_weapon_${k}`] = { kind: 'weapon', img: sheet(p => { const F = new Frame(); const w = drawWeapon(F, p, k); outline(F.img); weaponFx(F, p, k, w); return F.img; }) };
  for (const [k, name] of Object.entries(ACCS)) LAYERS[`char_acc_${k}`] = { kind: 'acc', name, img: sheet(p => { const F = new Frame(); drawAcc(F, p, k); if (k === 'hat') outline(F.img); return F.img; }) };
  LAYERS.char_fx_fly = { kind: 'fx', img: sheet((p, no) => { const F = new Frame(); const post = drawFly(F, p, no & 1); outline(F.img); post?.(); return F.img; }) };
}

// ---------- 预览用换色（与运行时 rampOf 同一算法） ----------
export const SKIN_TONES = [
  ['#b8876a', '#e2b999', '#f3d9c4', '#fff0e2'], ['#6e4636', '#b8876a', '#e2b999', '#f3d9c4'], ['#6b4a30', '#9c6e44', '#c9a26b', '#ead2a2'],
  ['#3b2a22', '#6b4a30', '#9c6e44', '#c9a26b'], ['#8d9a96', '#b8b4a6', '#e9e4d4', '#fbf8ef'],
];
export const HAIR_COLORS = [
  ['#0b1114', '#121b1f', '#24343a', '#33474e'], ['#1e140e', '#3b2a22', '#6b4a30', '#9c6e44'], ['#70787e', '#a0a8ae', '#d4dade', '#fbf8ef'],
  ['#0e1830', '#1c2f4a', '#2c4a7a', '#4a7ab8'], ['#24080c', '#4a1018', '#7a2a22', '#b3402f'], ['#1a1428', '#2a2140', '#4a3a6a', '#7d6bb3'],
  ['#2b3236', '#4a5258', '#70787e', '#a0a8ae'],
];
export function rampOf(h) {
  const [r, g, b] = hex(h), lum = 0.3 * r + 0.59 * g + 0.11 * b;
  const lift = Math.max(0, (56 - lum) / 56) * 0.16, drop = Math.max(0, (lum - 205) / 50) * 0.14;
  const mix = (k, w) => [r, g, b].map((v, i) => Math.round(Math.max(0, Math.min(255, (v * k) * (1 - w) + [255, 250, 236][i] * w))));
  const cool = v => [Math.round(v[0] * 0.92), Math.round(v[1] * 0.96), Math.min(255, Math.round(v[2] * 1.04 + 4))];
  return [cool(mix(0.5 - drop, lift * 0.4)), cool(mix(0.74 - drop, lift * 0.7)), mix(1 - drop, lift), mix(1 - drop * 0.3, 0.3 + lift)];
}
function compose(a, only) {
  const out = new Img(FW * COLS, FH * ROWS);
  const ids = ['char_fx_fly', `char_body_${a.sex ? 'f' : 'm'}`, `char_outfit_${a.outfit}`, `char_hair_${a.hair}`, a.weapon && a.weapon !== 'none' ? `char_weapon_${a.weapon}` : null, a.acc ? `char_acc_${a.acc}` : null];
  for (const id of ids) if (id && (!only || only.includes(id))) { const L = LAYERS[id].img; L.each((x, y) => { if (L.a(x, y)) out.set(x, y, L.get(x, y)); }); }
  const map = new Map(), put = (mk, ramp) => mk.forEach((m, i) => map.set(key(hex(m)), typeof ramp[i] === 'string' ? hex(ramp[i]) : [...ramp[i], 255]));
  put(S, SKIN_TONES[a.skin]); put(H, HAIR_COLORS[a.hairColor]); put(C1, rampOf(a.c1)); put(C2, rampOf(a.c2));
  out.each((x, y) => { if (!out.a(x, y)) return; const v = map.get(key(out.get(x, y))); if (v) out.set(x, y, v); });
  return out;
}
function scaled(src, k, bg) {
  const o = new Img(src.w * k, src.h * k); if (bg) o.fill(bg);
  src.each((x, y) => { if (src.a(x, y)) o.rect(x * k, y * k, k, k, src.get(x, y)); });
  return o;
}

// ---------- 主流程 ----------
build();
fs.mkdirSync(OUT, { recursive: true });
for (const [id, L] of Object.entries(LAYERS)) {
  await L.img.save(path.join(OUT, id + '.png'));
  const meta = { frameW: FW, frameH: FH, cols: COLS, layer: L.kind, anims: ANIMS };
  if (L.name) meta.name = L.name; if (L.sex) meta.sex = L.sex;
  if (L.kind !== 'fx' && L.kind !== 'acc') meta.markers = L.kind === 'hair' ? { hair: H } : L.kind === 'body' ? { skin: S } : L.kind === 'weapon' ? { skin: S } : MARKERS;
  fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(meta));
}
console.log(`人物图层：${Object.keys(LAYERS).length} 张 → ${OUT}`);

const pi = process.argv.indexOf('--preview');
if (pi > 0) {
  const dir = process.argv[pi + 1]; fs.mkdirSync(dir, { recursive: true });
  const APPS = [
    { sex: 0, skin: 1, hair: 0, hairColor: 0, outfit: 'robe', c1: '#4a7ab8', c2: '#e9e4d4', weapon: 'sword' },
    { sex: 1, skin: 0, hair: 7, hairColor: 0, outfit: 'fayi', c1: '#7d6bb3', c2: '#f3dc9a', weapon: 'fan' },
    { sex: 0, skin: 2, hair: 4, hairColor: 1, outfit: 'cloth', c1: '#6b4a30', c2: '#c9a26b', weapon: 'none', acc: 'hat' },
    { sex: 0, skin: 4, hair: 1, hairColor: 2, outfit: 'demon', c1: '#2a2140', c2: '#7a2a22', weapon: 'blade' },
    { sex: 0, skin: 2, hair: 5, hairColor: 0, outfit: 'monk', c1: '#c9a961', c2: '#b3402f', weapon: 'staff', acc: 'halo' },
    { sex: 1, skin: 0, hair: 3, hairColor: 4, outfit: 'martial', c1: '#b3402f', c2: '#2b3236', weapon: 'blade' },
    { sex: 0, skin: 1, hair: 6, hairColor: 0, outfit: 'noble', c1: '#e9e4d4', c2: '#c9a961', weapon: 'sword' },
    { sex: 1, skin: 1, hair: 2, hairColor: 3, outfit: 'robe', c1: '#2f6a46', c2: '#c9a961', weapon: 'staff' },
    { sex: 0, skin: 3, hair: 2, hairColor: 5, outfit: 'martial', c1: '#24080c', c2: '#b3402f', weapon: 'sword', acc: 'mask' },
    { sex: 1, skin: 0, hair: 1, hairColor: 2, outfit: 'fayi', c1: '#fbf8ef', c2: '#7fb4ec', weapon: 'sword' },
  ];
  const BG = '#5a7a5c';
  for (const [i, a] of APPS.entries()) await scaled(compose(a), 3, BG).save(path.join(dir, `app_${i}.png`));
  // 分层检查：只看身体、只看服装
  await scaled(compose(APPS[0], ['char_body_m']), 3, BG).save(path.join(dir, 'layer_body.png'));
  // 1× 总览：所有外观的待机 / 行走首帧并排
  const ov = new Img(APPS.length * FW * 2, FH * 3 * 2).fill(BG);
  APPS.forEach((a, i) => { const s = compose(a); [[4, 0], [4, 1], [4, 2]].forEach(([c, r], j) => { for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (s.a(c * FW + x, r * FH + y)) ov.rect(i * FW * 2 + x * 2, j * FH * 2 + y * 2, 2, 2, s.get(c * FW + x, r * FH + y)); }); });
  await ov.save(path.join(dir, 'overview.png'));
  console.log('预览已输出：' + dir);
}
