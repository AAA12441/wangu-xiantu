// 技能特效精灵表：64×64 帧横向排列，一种特效一张（素材 ID：fx_<key>）。
// 同名 .json 记录帧尺寸与动画：play（整段）；飞行类另有 fly（飞行循环，朝右）与 hit（命中爆发）。
// anchor：center（以目标中心对齐）/ ground（帧底部对齐目标脚下）。
// 用法：node scripts/generate-assets/effects.mjs [预览输出目录]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Img, R, rng, bayer } from '../pixel/lib.mjs';

const OUT = 'public/assets/effects', S = 64, C = 32, GROUND = 58;
const TAU = Math.PI * 2;
const ramp = k => R[k];
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => 1 - (1 - t) * (1 - t);

// ───────────── 基础图元 ─────────────
/** 多角星（r1 外径 r2 内径） */
function star(g, cx, cy, r1, r2, n, rot, c) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, r = i % 2 ? r2 : r1; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  g.poly(pts, c);
}
/** 分层星爆：由暗到亮叠三层 */
function burst(g, cx, cy, r, n, rot, cols) {
  cols.forEach((c, k) => { const s = 1 - k * 0.28; if (r * s >= 1) star(g, cx, cy, r * s, r * s * 0.42, n, rot, c); });
}
/** 分层圆 */
function orb(g, cx, cy, r, cols) {
  cols.forEach((c, k) => { const rr = r * (1 - k / cols.length); if (rr >= 0.5) g.ellipse(cx - k * 0.4, cy - k * 0.4, rr, rr, c); });
}
/** 圆环 / 椭圆环（可只画一段弧） */
function ring(g, cx, cy, rx, ry, c, w = 1, a0 = 0, a1 = TAU, gap = 0) {
  const steps = Math.ceil((rx + ry) * 4);
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * i / steps;
    if (gap && Math.floor(i / gap) % 2) continue;
    const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
    if (w === 1) g.set(x, y, c); else g.rect(Math.round(x - w / 2), Math.round(y - w / 2), w, w, c);
  }
}
/** 十字闪光 */
function spark(g, x, y, c, r = 1) {
  x = Math.round(x); y = Math.round(y);
  g.set(x, y, c);
  for (let k = 1; k <= r; k++) { g.set(x - k, y, c); g.set(x + k, y, c); g.set(x, y - k, c); g.set(x, y + k, c); }
}
/** 月牙：大圆减去偏移的圆，限制在角度范围内 */
function crescent(g, cx, cy, r, thick, a0, a1, cols, ox = 0, oy = 0) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d > r) continue;
    const d2 = Math.hypot(dx - ox, dy - oy);
    if (d2 < r - thick * 0.15) continue;
    let a = Math.atan2(dy, dx); while (a < a0) a += TAU; if (a > a1) continue;
    // 两端收尖
    const u = (a - a0) / (a1 - a0), taper = Math.sin(u * Math.PI);
    const depth = (r - d) / (thick * taper + 0.01);
    if (depth > 1) continue;
    g.set(x, y, cols[Math.min(cols.length - 1, Math.floor((1 - Math.abs(depth - 0.35) * 1.5) * cols.length))] ?? cols[0]);
  }
}
/** 折线闪电 */
function zigzag(g, x0, y0, x1, y1, rnd, c, w, jitter = 5, segs = 6) {
  let px = x0, py = y0; const pts = [[x0, y0]];
  for (let i = 1; i <= segs; i++) {
    const t = i / segs, x = lerp(x0, x1, t) + (i < segs ? (rnd() - 0.5) * 2 * jitter : 0), y = lerp(y0, y1, t);
    g.line(px, py, x, y, c, w); px = x; py = y; pts.push([x, y]);
  }
  return pts;
}
/** 给不透明区域外缘描一圈暗色，保证在亮背景上也清晰 */
function rim(g, c) {
  const m = g.clone();
  g.each((x, y) => { if (m.a(x, y)) return; if (m.a(x + 1, y) || m.a(x - 1, y) || m.a(x, y + 1) || m.a(x, y - 1)) g.set(x, y, c); });
}
/** 沿拖尾方向画逐渐稀疏的抖动尾迹 */
function trail(g, x0, y, len, h, cols) {
  for (let i = 0; i < len; i++) {
    const t = i / len, hh = Math.max(1, Math.round(h * (1 - t)));
    for (let j = -hh; j <= hh; j++) {
      if (bayer(x0 - i, y + j) < t * 0.9) continue;
      g.set(x0 - i, y + j, cols[Math.min(cols.length - 1, Math.floor(t * cols.length + Math.abs(j) / (hh + 1)))]);
    }
  }
}

// ───────────── 各特效：draw(g, i, n, rnd) ─────────────
const FX = {};
const def = (key, n, fps, opt, draw) => { FX[key] = { n, fps, draw, ...opt }; };

// 月牙剑光
def('slash', 6, 16, { anchor: 'center', rim: 'blu1' }, (g, i) => {
  // 自右上向左下挥出的粗月牙：先展开，再变细淡出
  const a0 = -2.5, a1 = [-1.5, -0.3, 0.75, 0.75, 0.75, 0.75][i], s0 = [a0, a0, a0, -1.9, -1.0, -0.1][i];
  const th = [8, 12, 14, 11, 7, 3][i], am = -0.85;
  const cols = i < 3 ? ['blu3', 'blu5', 'jad4', 'jad4'] : i < 5 ? ['blu2', 'blu4', 'blu5'] : ['blu2', 'blu3'];
  crescent(g, 26, 40, 30, th, s0, a1, cols, -Math.cos(am) * 11, -Math.sin(am) * 11);
  if (i >= 1 && i <= 3) crescent(g, 22, 44, 24, 4, s0 + 0.3, a1 - 0.2, ['blu2', 'blu4'], -Math.cos(am) * 8, -Math.sin(am) * 8);
  if (i >= 1) for (let k = 0; k < 5; k++) {
    const a = a1 - 0.1 - k * 0.32, d = 32 + (k % 2) * 3 + i;
    if (a > s0 - 0.2) spark(g, 26 + Math.cos(a) * d, 40 + Math.sin(a) * d, i < 4 ? 'jad4' : 'blu4', k === 0 && i < 4 ? 1 : 0);
  }
});

// 飞剑
def('sword', 7, 14, { anchor: 'center', proj: 3, rim: 'ink1' }, (g, i, n, rnd) => {
  const blade = (x, y, len) => {
    g.poly([[x, y - 2], [x + len - 5, y - 2], [x + len, y], [x + len - 5, y + 2], [x, y + 2]], 'jad3');
    g.line(x, y - 1, x + len - 3, y - 1, 'jad4'); g.line(x, y + 2, x + len - 5, y + 2, 'jad1');
    g.line(x + 2, y, x + len - 2, y, 'tea4');
    g.rect(x - 2, y - 5, 2, 11, 'gol3'); g.rect(x - 2, y - 5, 1, 11, 'gol4');
    g.rect(x - 8, y - 1, 6, 3, 'brn2'); g.rect(x - 10, y - 2, 2, 5, 'gol3');
  };
  if (i < 3) {
    const y = C + [0, -1, 1][i];
    trail(g, 24, y, 22, 3, ['tea5', 'tea4', 'tea3', 'tea2']);
    blade(26, y, 30);
    spark(g, 58, y, 'jad4', 1);
    for (let k = 0; k < 3; k++) g.set(6 + ((i * 7 + k * 9) % 18), y + (k - 1) * 5, 'tea5');
  } else {
    const k = i - 3, r = [8, 14, 19, 22][k];
    if (k < 2) blade(30 + k * 6, C, 26 - k * 8);
    for (let a = 0; a < 8; a++) {
      const ang = a * TAU / 8 + 0.3, r0 = r * 0.55, r1 = r + (a % 2) * 3;
      g.line(42 + Math.cos(ang) * r0, C + Math.sin(ang) * r0, 42 + Math.cos(ang) * r1, C + Math.sin(ang) * r1, k < 2 ? 'jad4' : 'tea4', k < 3 ? 2 : 1);
    }
    if (k < 3) burst(g, 42, C, 9 - k * 2, 4, 0.2, ['tea3', 'tea5', 'jad4']);
  }
});

// 剑气波
def('swordqi', 7, 14, { anchor: 'center', proj: 3, rim: 'tea0' }, (g, i) => {
  if (i < 3) {
    const x = 26 + i;
    crescent(g, x, C, 24, 9, -1.15, 1.15, ['tea2', 'tea4', 'tea5', 'jad4'], -9, 0);
    crescent(g, x - 13, C, 19, 4, -0.9, 0.9, ['tea1', 'tea3'], -7, 0);
    for (let k = 0; k < 4; k++) g.rect(4 + (k * 11 + i * 5) % 20, 14 + k * 11, 5, 1, 'tea4');
  } else {
    const k = i - 3, len = [14, 24, 28, 28][k], w = [5, 4, 2, 1][k];
    const col = k < 2 ? 'jad4' : 'tea4';
    for (const s of [-1, 1]) {
      g.line(C - len, C - len * s * 0.8, C + len, C + len * s * 0.8, 'tea3', w + 2);
      g.line(C - len, C - len * s * 0.8, C + len, C + len * s * 0.8, col, w);
    }
    if (k < 3) burst(g, C, C, 11 - k * 3, 4, Math.PI / 4, ['tea4', 'tea5', 'jad4']);
    for (let a = 0; a < 6; a++) spark(g, C + Math.cos(a * 1.05 + k) * (10 + k * 6), C + Math.sin(a * 1.05 + k) * (10 + k * 6), 'tea5', 0);
  }
});

// 灵力弹
def('bolt', 7, 14, { anchor: 'center', proj: 3, rim: 'blu0' }, (g, i) => {
  if (i < 3) {
    const y = C + [0, 1, -1][i];
    trail(g, 40, y, 30, 5, ['blu5', 'blu4', 'blu3', 'blu2']);
    g.poly([[36, y - 6], [50, y - 4], [58, y], [50, y + 4], [36, y + 6], [40, y]], 'blu3');
    g.poly([[40, y - 3], [50, y - 2], [55, y], [50, y + 2], [40, y + 3], [43, y]], 'blu5');
    g.rect(46, y - 1, 7, 2, 'jad4');
    spark(g, 20 + i * 6, y - 8, 'blu5', 0); spark(g, 14 + i * 5, y + 8, 'blu4', 0);
  } else {
    const k = i - 3, r = [7, 13, 18, 22][k];
    ring(g, C, C, r, r, k < 2 ? 'blu5' : 'blu3', k < 2 ? 3 : 2, 0, TAU, k === 3 ? 3 : 0);
    if (k < 3) orb(g, C, C, 9 - k * 3, ['blu3', 'blu4', 'blu5', 'jad4']);
    for (let a = 0; a < 6; a++) spark(g, C + Math.cos(a * 1.05) * (r + 4), C + Math.sin(a * 1.05) * (r + 4), 'blu5', k < 2 ? 1 : 0);
  }
});

// 火球 + 爆炸
def('flame', 8, 14, { anchor: 'center', proj: 3, rim: 'red0' }, (g, i, n, rnd) => {
  if (i < 3) {
    const y = C;
    // 火焰尾：三股向后摆动的火舌
    for (let k = 0; k < 3; k++) {
      const yy = y + (k - 1) * 6 + ((i + k) % 2 ? 1 : -1), len = 24 - Math.abs(k - 1) * 8 + (i * 3 + k * 5) % 6;
      g.poly([[40, yy - 4], [40 - len, yy + ((i + k) % 3 - 1) * 3], [40, yy + 4]], 'red3');
      g.poly([[40, yy - 2], [40 - len * 0.6, yy], [40, yy + 2]], 'red5');
    }
    orb(g, 44, y, 11, ['red3', 'red4', 'red5', 'gol4', 'gol5']);
    spark(g, 14 + i * 4, y - 10, 'red5', 0); spark(g, 20 - i * 3, y + 11, 'gol4', 0);
  } else {
    const k = i - 3, r = [9, 16, 22, 25, 26][k];
    if (k < 3) {
      burst(g, C, C, r + 4, 9, k * 0.4, ['red3', 'red4', 'red5']);
      orb(g, C, C, r * 0.75, ['red4', 'red5', 'gol4', 'gol5', 'jad4'].slice(0, 5 - k));
    } else {
      // 余烬与烟团
      for (let a = 0; a < 7; a++) {
        const ang = a * 0.9 + 0.3, d = r * (0.5 + (a % 3) * 0.2), rr = (k === 3 ? 5 : 3) - a % 2;
        g.ellipse(C + Math.cos(ang) * d, C + Math.sin(ang) * d - (k - 3) * 3, rr, rr, a % 2 ? 'red2' : 'gry2');
        if (k === 3) g.ellipse(C + Math.cos(ang) * d - 1, C + Math.sin(ang) * d - 1, rr - 2, rr - 2, 'red4');
      }
    }
    for (let a = 0; a < 8; a++) { const ang = a * 0.785 + k * 0.2, d = r + 3 + (a % 2) * 3; spark(g, C + Math.cos(ang) * d, C + Math.sin(ang) * d, a % 2 ? 'gol4' : 'red5', 0); }
  }
});

// 冰锥
def('frost', 8, 14, { anchor: 'center', proj: 3, rim: 'blu1' }, (g, i) => {
  const shard = (x, y, len, w, a) => {
    const c = Math.cos(a), s = Math.sin(a), p = (u, v) => [x + u * c - v * s, y + u * s + v * c];
    g.poly([p(0, -w), p(len, 0), p(0, w), p(-len * 0.3, 0)], 'blu4');
    g.poly([p(0, -w), p(len, 0), p(0, 0), p(-len * 0.3, 0)], 'blu5');
    g.line(...p(-len * 0.2, 0), ...p(len * 0.8, 0), 'jad4');
  };
  if (i < 3) {
    shard(36, C, 22, 5, 0); shard(22, C - 11 + i % 2, 15, 3, 0.05); shard(24, C + 12 - i % 2, 14, 3, -0.05);
    for (let k = 0; k < 5; k++) g.rect(4 + (k * 9 + i * 6) % 22, 12 + k * 10, 3, 1, 'blu5');
  } else {
    const k = i - 3;
    if (k < 3) {
      const len = [12, 22, 26][k];
      for (let a = 0; a < 7; a++) { const ang = -Math.PI / 2 + (a - 3) * 0.42; shard(C + Math.cos(ang) * 4, 44 + Math.sin(ang) * 4, len * (a % 2 ? 0.75 : 1), 4, ang); }
      g.ellipse(C, 46, 14, 4, 'blu3'); g.ellipse(C, 45, 10, 2, 'blu5');
    } else {
      // 碎裂
      for (let a = 0; a < 9; a++) {
        const ang = -Math.PI / 2 + (a - 4) * 0.5, d = 14 + (k - 3) * 8 + (a % 3) * 3;
        shard(C + Math.cos(ang) * d, 40 + Math.sin(ang) * d + (k - 3) * 3, 6 - (k - 3) * 2, 2, ang + a);
      }
    }
    for (let a = 0; a < 6; a++) spark(g, 10 + a * 9, 14 + ((a * 17 + k * 7) % 30), 'jad4', k < 2 && a % 2 ? 1 : 0);
  }
});

// 落雷
def('thunder', 7, 16, { anchor: 'ground', rim: 'pur0' }, (g, i, n, rnd) => {
  const r2 = rng(77);
  if (i === 0) { zigzag(g, 30, 0, 34, 30, r2, 'pur4', 1, 4, 4); spark(g, 34, 30, 'pur5', 1); return; }
  if (i <= 3) {
    const w = [0, 5, 4, 2][i];
    const pts = zigzag(g, 30, 0, C, GROUND - 2, r2, 'pur3', w + 2, 7, 7);
    for (let k = 1; k < pts.length; k++) g.line(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], i < 3 ? 'jad4' : 'pur5', w);
    // 分叉
    if (i < 3) for (const k of [2, 4]) { const [x, y] = pts[k], dir = k === 2 ? -1 : 1; zigzag(g, x, y, x + dir * 16, y + 14, r2, 'pur4', 1, 3, 3); }
    // 地面爆光
    const rr = [0, 10, 15, 12][i];
    g.ellipse(C, GROUND - 1, rr, rr * 0.35, 'pur4'); g.ellipse(C, GROUND - 1, rr * 0.6, rr * 0.2, 'jad4');
    for (let a = 0; a < 5; a++) g.line(C, GROUND - 2, C + (a - 2) * (5 + i * 2), GROUND - 8 - (2 - Math.abs(a - 2)) * (3 + i * 2), 'pur5', 1);
  } else {
    // 残留电弧
    const k = i - 4;
    for (let a = 0; a < 4 - k; a++) { const x = 16 + a * 11 + k * 3; zigzag(g, x, GROUND - 4 - a % 2 * 8, x + 6, GROUND - 16 - a % 2 * 6, r2, a % 2 ? 'pur5' : 'pur4', 1, 3, 3); }
    g.ellipse(C, GROUND - 1, 14 - k * 3, 3 - k * 0.5, 'pur3');
    for (let a = 0; a < 5; a++) spark(g, 12 + a * 10, GROUND - 22 - ((a * 13 + k * 5) % 16), 'pur5', 0);
  }
});

// 水浪
def('wave', 8, 12, { anchor: 'ground', rim: 'blu0' }, (g, i) => {
  const cx = 10 + i * 6, h = [10, 20, 30, 36, 34, 26, 16, 8][i];
  // 浪身：左缓右陡，顶端卷曲
  for (let x = 0; x < S; x++) {
    const d = x - cx, top = d < 0 ? h * Math.exp(-d * d / 500) : h * Math.exp(-d * d / 60);
    const base = 5 + Math.sin(x / 5 + i) * 1.5;
    const tt = Math.max(top, i < 6 ? base : base * (8 - i) / 3);
    for (let y = 0; y < tt; y++) {
      const yy = GROUND - y, u = y / (tt + 0.01);
      g.set(x, yy, u > 0.86 ? 'jad4' : u > 0.6 ? 'blu5' : u > 0.3 ? 'blu4' : 'blu3');
    }
  }
  if (i >= 1 && i <= 5) {
    // 卷浪头
    crescent(g, cx + 3, GROUND - h + 7, 9, 5, -2.6, 0.9, ['blu4', 'blu5', 'jad4'], -3, 3);
    for (let k = 0; k < 6; k++) spark(g, cx + 8 + (k * 5) % 14, GROUND - h - 4 + (k * 7) % 14, k % 2 ? 'jad4' : 'blu5', 0);
  }
  if (i >= 5) for (let k = 0; k < 7; k++) spark(g, 8 + k * 8, GROUND - 14 - ((k * 11 + i * 5) % 22), 'blu5', k % 3 === 0 ? 1 : 0);
});

// 法球
def('orb', 7, 12, { anchor: 'center', proj: 3, rim: 'pur0' }, (g, i) => {
  if (i < 3) {
    orb(g, 40, C, 12, ['pur2', 'pur3', 'pur4', 'pur5']);
    g.ellipse(36, C - 4, 3, 2, 'jad4');
    // 环绕的光点
    for (let k = 0; k < 3; k++) { const a = i * 2.1 + k * 2.09; spark(g, 40 + Math.cos(a) * 17, C + Math.sin(a) * 8, 'pur5', 1); }
    ring(g, 40, C, 17, 8, 'pur3', 1, i * 2.1, i * 2.1 + 1.6);
    trail(g, 26, C, 18, 3, ['pur4', 'pur3', 'pur2']);
  } else {
    const k = i - 3, r = [16, 9, 18, 25][k];
    if (k === 0) { orb(g, C, C, 16, ['pur2', 'pur3', 'pur4', 'pur5', 'jad4']); }
    else if (k === 1) { orb(g, C, C, 7, ['pur4', 'pur5', 'jad4']); ring(g, C, C, 16, 16, 'pur3', 1, 0, TAU, 2); }
    else { ring(g, C, C, r, r, k === 2 ? 'pur5' : 'pur3', k === 2 ? 3 : 1, 0, TAU, k === 3 ? 3 : 0); ring(g, C, C, r * 0.6, r * 0.6, 'pur4', 1, 0, TAU, 2); }
    for (let a = 0; a < 8; a++) spark(g, C + Math.cos(a * 0.785 + k) * (r + 3), C + Math.sin(a * 0.785 + k) * (r + 3), 'pur5', k === 2 ? 1 : 0);
  }
});

// 光束
def('beam', 7, 16, { anchor: 'center', proj: 3, rim: 'gol1' }, (g, i) => {
  if (i < 3) {
    const h = [5, 7, 5][i];
    g.rect(0, C - h, 56, h * 2 + 1, 'gol3'); g.rect(0, C - h + 2, 58, h * 2 - 3, 'gol4'); g.rect(0, C - 1, 60, 3, 'jad4');
    orb(g, 54, C, h + 4, ['gol3', 'gol4', 'gol5', 'jad4']);
    for (let k = 0; k < 5; k++) g.rect((k * 13 + i * 9) % 50, C - h - 3 - k % 2 * 2, 6, 1, 'gol5');
    for (let k = 0; k < 5; k++) g.rect((k * 11 + i * 7) % 50, C + h + 3 + k % 2 * 2, 6, 1, 'gol4');
  } else {
    const k = i - 3, r = [12, 18, 22, 24][k];
    if (k < 3) { g.rect(0, C - 4 + k, 32, 9 - k * 2, 'gol4'); g.rect(0, C - 1, 32, 3, 'jad4'); }
    burst(g, C + 4, C, r, 12, k * 0.3, k < 2 ? ['gol3', 'gol4', 'gol5'] : ['gol2', 'gol3']);
    if (k < 3) orb(g, C + 4, C, 10 - k * 3, ['gol4', 'gol5', 'jad4']);
    for (let a = 0; a < 6; a++) spark(g, C + 4 + Math.cos(a * 1.05 + 0.5) * (r + 3), C + Math.sin(a * 1.05 + 0.5) * (r + 3), 'gol5', 0);
  }
});

// 地刺
def('quake', 8, 12, { anchor: 'ground', rim: 'brn0' }, (g, i) => {
  const hs = [0, 8, 22, 34, 36, 30, 16, 5][i];
  // 地裂
  g.ellipse(C, GROUND, 6 + Math.min(i, 3) * 7, 2.5, 'brn1');
  for (let k = 0; k < 5; k++) { const x = 8 + k * 12; g.line(x, GROUND, x + (k % 2 ? 4 : -3), GROUND + 3, 'brn0', 1); }
  if (i === 0) { for (let k = 0; k < 4; k++) spark(g, 18 + k * 9, GROUND - 3 - k % 2 * 2, 'brn4', 0); return; }
  const spikes = [[C, 1, 9], [18, 0.62, 7], [46, 0.7, 7], [8, 0.34, 5], [56, 0.38, 5], [26, 0.5, 5], [39, 0.45, 5]];
  for (const [x, s, w] of spikes) {
    const h = hs * s, lean = (x - C) * 0.18;
    if (h < 2) continue;
    g.poly([[x - w, GROUND], [x + lean, GROUND - h], [x + w, GROUND]], 'brn3');
    g.poly([[x - w, GROUND], [x + lean, GROUND - h], [x - w * 0.1, GROUND]], 'brn5');
    g.poly([[x + w * 0.35, GROUND], [x + lean, GROUND - h], [x + w, GROUND]], 'brn2');
    g.line(x - w * 0.5, GROUND - h * 0.3, x - w * 0.1, GROUND - h * 0.45, 'brn2', 1);
  }
  // 飞石与尘土
  if (i >= 2) for (let k = 0; k < 7; k++) {
    const x = 6 + k * 9, y = GROUND - 12 - ((k * 13) % 20) - (i < 5 ? i * 3 : (8 - i) * 4);
    g.rect(x, y, 2 + k % 2, 2, k % 2 ? 'brn4' : 'gry3');
  }
  if (i >= 5) for (let k = 0; k < 5; k++) g.ellipse(8 + k * 12, GROUND - 3 - (i - 5) * 2, 5 - (i - 5), 3, k % 2 ? 'brn4' : 'brn3');
});

// 空间裂隙
def('void', 8, 12, { anchor: 'center', rim: 'tea5' }, (g, i) => {
  const open = [1, 4, 9, 13, 14, 12, 6, 1][i], len = [10, 20, 26, 28, 28, 27, 22, 12][i];
  const r2 = rng(5);
  // 锯齿状裂口：左右边界各自抖动
  const L = [], Rr = [];
  for (let y = -len; y <= len; y++) {
    const u = 1 - Math.abs(y) / len, w = open * Math.sqrt(u);
    const jl = (r2() - 0.5) * 4 * u, jr = (r2() - 0.5) * 4 * u;
    L.push([C - w + jl + y * 0.12, C + y]); Rr.push([C + w + jr + y * 0.12, C + y]);
  }
  const pts = [...L, ...Rr.reverse()];
  g.poly(pts, (x, y) => (bayer(x, y) < 0.3 && (x + y * 2 + i) % 7 === 0 ? 'pur2' : 'ink0'));
  // 裂隙内的星点
  if (open > 5) for (let k = 0; k < 8; k++) { const x = C + ((k * 7 + i * 3) % (open * 2 - 4)) - open + 2, y = C + ((k * 11) % (len * 1.4)) - len * 0.7; if (g.a(x, y)) g.set(x, y, k % 3 ? 'pur5' : 'tea5'); }
  // 被吸入的碎片
  if (i >= 2 && i <= 6) for (let k = 0; k < 8; k++) {
    const a = k * 0.785 + 0.4, d = 30 - ((i * 5 + k * 3) % 14);
    g.line(C + Math.cos(a) * d, C + Math.sin(a) * d, C + Math.cos(a) * (d - 5), C + Math.sin(a) * (d - 5), k % 2 ? 'tea4' : 'pur4', 1);
  }
});

// 治疗
def('heal', 8, 10, { anchor: 'ground', rim: 'grn0' }, (g, i) => {
  // 脚下光环
  const rr = 10 + Math.min(i, 4) * 3;
  ring(g, C, GROUND - 2, rr, rr * 0.3, i < 6 ? 'grn4' : 'grn2', i < 5 ? 2 : 1, 0, TAU, i > 5 ? 2 : 0);
  if (i < 6) ring(g, C, GROUND - 2, rr * 0.6, rr * 0.18, 'grn5', 1);
  // 上升的十字光点
  const ps = [[14, 0, 2], [24, 3, 3], [36, 1, 2], [48, 4, 3], [30, 6, 2], [42, 7, 2], [19, 5, 2]];
  for (const [x, delay, sz] of ps) {
    const t = i - delay * 0.6; if (t < 0 || t > 6) continue;
    const y = GROUND - 8 - t * 7, c = t > 4.5 ? 'grn3' : 'grn5';
    g.rect(x - sz, y - 1, sz * 2 + 1, 2 + (sz > 2 ? 1 : 0), 'grn4'); g.rect(x - 1, y - sz, 2 + (sz > 2 ? 1 : 0), sz * 2 + 1, 'grn4');
    g.rect(x - sz + 1, y, sz * 2 - 1, 1, c); g.rect(x, y - sz + 1, 1, sz * 2 - 1, c);
  }
  for (let k = 0; k < 6; k++) { const y = GROUND - 6 - ((k * 9 + i * 6) % 44); spark(g, 10 + k * 9, y, k % 2 ? 'grn5' : 'jad4', 0); }
});

// 八卦护罩
def('shield', 8, 10, { anchor: 'ground', rim: 'gol0' }, (g, i) => {
  const grow = [0.35, 0.7, 1, 1, 1, 1, 1, 1][i], r = 27 * grow, cy = GROUND - 26;
  const bright = i === 3 || i === 4, c1 = i >= 6 ? 'gol2' : bright ? 'gol5' : 'gol4', c2 = i >= 6 ? 'gol2' : 'gol3';
  // 八边形外框
  const oct = [...Array(8)].map((_, k) => [C + Math.cos(k * TAU / 8 + TAU / 16) * r, cy + Math.sin(k * TAU / 8 + TAU / 16) * r]);
  for (let k = 0; k < 8; k++) { const [x0, y0] = oct[k], [x1, y1] = oct[(k + 1) % 8]; g.line(x0, y0, x1, y1, c1, i < 6 ? 2 : 1); }
  if (i >= 2) {
    // 卦爻：每条边内侧的三道短线
    for (let k = 0; k < 8; k++) {
      const a = k * TAU / 8;
      for (let m = 0; m < 3; m++) {
        const d = r * (0.62 + m * 0.09), px = C + Math.cos(a) * d, py = cy + Math.sin(a) * d, tx = -Math.sin(a) * 5, ty = Math.cos(a) * 5;
        if ((k + m + (i > 4 ? 1 : 0)) % 3 === 0) { g.line(px - tx, py - ty, px - tx * 0.3, py - ty * 0.3, c2, 1); g.line(px + tx * 0.3, py + ty * 0.3, px + tx, py + ty, c2, 1); }
        else g.line(px - tx, py - ty, px + tx, py + ty, c2, 1);
      }
    }
    // 中心太极
    if (i < 7) { g.ellipse(C, cy, 6, 6, 'gol5'); g.ellipse(C, cy, 6, 6, (x, y) => (x < C ? 'gol5' : 'gol1')); g.ellipse(C, cy - 3, 3, 3, 'gol5'); g.ellipse(C, cy + 3, 3, 3, 'gol1'); g.set(C, cy - 3, 'gol1'); g.set(C, cy + 3, 'gol5'); }
  }
  if (bright) for (let k = 0; k < 8; k++) spark(g, oct[k][0], oct[k][1], 'jad4', 1);
});

// 暗影爪
def('dark', 7, 14, { anchor: 'center', rim: 'ink0' }, (g, i) => {
  const prog = [0.3, 0.65, 1, 1, 1, 1, 1][i], fade = Math.max(0, i - 3);
  for (let k = 0; k < 3; k++) {
    const ox = (k - 1) * 14, x0 = 44 + ox, y0 = 6 + Math.abs(k - 1) * 4, x1 = 16 + ox, y1 = 58 - Math.abs(k - 1) * 4;
    const ex = lerp(x0, x1, prog), ey = lerp(y0, y1, prog);
    const w = Math.max(1, 6 - fade * 2);
    // 爪痕：中段最粗的弧
    for (let s = 0; s <= 30; s++) {
      const t = s / 30, x = lerp(x0, ex, t) + Math.sin(t * Math.PI) * 5, y = lerp(y0, ey, t);
      const ww = Math.max(1, Math.round(w * Math.sin(t * Math.PI * 0.9 + 0.15)));
      g.rect(Math.round(x - ww / 2), Math.round(y), ww, 2, fade > 1 ? 'pur2' : 'pur3');
      if (ww > 2 && fade < 2) g.rect(Math.round(x - ww / 2) + 1, Math.round(y), ww - 2, 2, fade ? 'pur4' : 'pur5');
      if (ww > 4 && !fade) g.set(x, y, 'jad4');
    }
  }
  if (i >= 2 && i <= 4) for (let k = 0; k < 7; k++) g.rect(6 + k * 8, 14 + ((k * 23 + i * 9) % 40), 2, 2, k % 2 ? 'pur4' : 'red3');
});

// 金光
def('light', 8, 12, { anchor: 'center', rim: 'gol1' }, (g, i) => {
  const r = [6, 14, 22, 28, 30, 30, 26, 18][i], rot = i * 0.13;
  const cols = i < 5 ? ['gol3', 'gol4', 'gol5'] : i < 7 ? ['gol2', 'gol3', 'gol4'] : ['gol2', 'gol3'];
  // 长短交错的光芒
  for (let k = 0; k < 12; k++) {
    const a = rot + k * TAU / 12, len = k % 2 ? r * 0.62 : r, w = k % 2 ? 0.1 : 0.16;
    g.poly([[C + Math.cos(a - w) * 5, C + Math.sin(a - w) * 5], [C + Math.cos(a) * len, C + Math.sin(a) * len], [C + Math.cos(a + w) * 5, C + Math.sin(a + w) * 5]], cols[k % 2 ? 0 : 1]);
  }
  if (i < 7) orb(g, C, C, Math.min(11, r * 0.45), [...cols, 'jad4']);
  if (i >= 1 && i <= 5) ring(g, C, C, r * 0.75, r * 0.75, 'gol5', 1, 0, TAU, 2);
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + i * 0.5; spark(g, C + Math.cos(a) * (r * 0.9), C + Math.sin(a) * (r * 0.9), 'jad4', i > 1 && i < 6 && k % 2 ? 1 : 0); }
});

// 毒雾
def('poison', 8, 10, { anchor: 'center', rim: 'grn0' }, (g, i) => {
  const grow = [0.4, 0.7, 0.9, 1, 1, 1, 0.9, 0.7][i];
  const puffs = [[C, 36, 13], [18, 40, 9], [46, 40, 10], [25, 27, 9], [40, 25, 8], [C, 20, 6], [10, 32, 5], [55, 31, 5]];
  const n = i >= 6 ? (i === 6 ? 6 : 4) : puffs.length;
  for (let k = 0; k < n; k++) {
    const [x, y, r] = puffs[k], rr = r * grow, dy = -i * 0.8 + Math.sin(i + k) * 1.5;
    g.ellipse(x, y + dy, rr, rr * 0.85, i >= 6 ? 'grn2' : 'grn3');
  }
  for (let k = 0; k < n; k++) {
    const [x, y, r] = puffs[k], rr = r * grow, dy = -i * 0.8 + Math.sin(i + k) * 1.5;
    if (rr > 3) g.ellipse(x - 1.5, y + dy - 1.5, rr * 0.6, rr * 0.5, (px, py) => (i >= 6 && bayer(px, py) < 0.5 ? null : 'grn4'));
  }
  // 毒泡
  for (let k = 0; k < 6; k++) {
    const x = 10 + k * 9, y = 50 - ((k * 13 + i * 6) % 40), r = 1 + k % 3;
    ring(g, x, y, r, r, k % 2 ? 'grn5' : 'pur4', 1); if (r > 1) g.set(x - 1, y - 1, 'jad4');
  }
});

// 风刃龙卷
def('wind', 8, 14, { anchor: 'center', proj: 3, rim: 'tea1' }, (g, i) => {
  const blade = (cx, cy, r, a, c1, c2) => { crescent(g, cx, cy, r, r * 0.42, a, a + 2.2, [c1, c2, 'jad4'], Math.cos(a + 1.1) * -r * 0.3, Math.sin(a + 1.1) * -r * 0.3); };
  if (i < 3) {
    // 三枚绕中心旋转的风刃
    for (let k = 0; k < 3; k++) { const a = i * 0.7 + k * TAU / 3; blade(40 + Math.cos(a) * 9, C + Math.sin(a) * 9, 12, a + 0.9, 'tea3', 'tea5'); }
    g.ellipse(40, C, 2, 2, 'jad4');
    trail(g, 22, C, 18, 4, ['tea5', 'tea4', 'tea3']);
  } else {
    const k = i - 3, h = [16, 30, 44, 50, 40][k];
    // 漏斗：自下而上变宽的层叠椭圆弧
    for (let y = 0; y < h; y += 4) {
      const u = y / 50, rx = 4 + u * 22, sway = Math.sin(y / 7 + k * 1.3) * 3 * u, yy = 58 - y;
      const ph = k * 1.1 + y * 0.35;
      ring(g, C + sway, yy, rx, 2.2, k === 4 ? 'tea3' : 'tea4', 2, ph, ph + 3.6);
      ring(g, C + sway, yy, rx, 2.2, 'jad4', 1, ph + 0.6, ph + 1.5);
    }
    if (k >= 1 && k <= 3) for (let b = 0; b < 3; b++) { const a = k * 1.4 + b * 2.1; blade(C + Math.cos(a) * 18, 30 + Math.sin(a) * 12 - b * 4, 8, a, 'tea3', 'tea5'); }
  }
});

// 神魂：鬼面魂火
def('soul', 8, 10, { anchor: 'center', rim: 'pur0' }, (g, i) => {
  const y = [44, 38, 33, 30, 29, 29, 27, 24][i], scale = [0.5, 0.8, 1, 1, 1.08, 1, 0.9, 0.7][i], fade = i >= 6;
  const body = fade ? 'pur3' : 'pur5', glow = fade ? 'pur2' : 'pur4';
  // 飘带状魂尾
  for (let k = 0; k < 3; k++) {
    const x = C + (k - 1) * 8 * scale;
    for (let s = 0; s < 22 * scale; s++) {
      const xx = x + Math.sin(s / 4 + i * 0.9 + k) * 3, yy = y + 8 * scale + s, w = Math.max(1, Math.round((4 - s / 6) * scale));
      if (fade && bayer(xx, yy) < 0.4) continue;
      g.rect(Math.round(xx - w / 2), Math.round(yy), w, 1, s < 8 ? body : glow);
    }
  }
  // 头骨
  g.ellipse(C, y, 13 * scale, 12 * scale, glow); g.ellipse(C, y, 11 * scale, 10 * scale, body);
  g.rect(Math.round(C - 6 * scale), Math.round(y + 7 * scale), Math.round(12 * scale), Math.round(6 * scale), body);
  if (scale >= 0.8) {
    const e = Math.round(3 * scale);
    g.ellipse(C - 5 * scale, y + 1, e, e + 1, 'ink0'); g.ellipse(C + 5 * scale, y + 1, e, e + 1, 'ink0');
    if (i >= 3 && i <= 5) { g.set(C - 5 * scale, y + 1, 'red5'); g.set(C + 5 * scale, y + 1, 'red5'); g.set(C - 5 * scale, y + 2, 'red4'); g.set(C + 5 * scale, y + 2, 'red4'); }
    g.poly([[C - 1, y + 5 * scale], [C + 2, y + 5 * scale], [C + 0.5, y + 8 * scale]], 'ink0');
    for (let k = -2; k <= 2; k++) g.rect(Math.round(C + k * 2.4 * scale), Math.round(y + 10 * scale), 1, Math.round(3 * scale), 'pur1');
    g.ellipse(C - 4 * scale, y - 6 * scale, 3 * scale, 2 * scale, 'jad4');
  }
  for (let k = 0; k < 6; k++) spark(g, 8 + k * 10, 10 + ((k * 19 + i * 7) % 44), k % 2 ? 'pur5' : 'tea5', 0);
});

// 阵法
def('array', 8, 10, { anchor: 'ground', rim: 'tea0' }, (g, i) => {
  const grow = [0.4, 0.8, 1, 1, 1, 1, 1, 1][i], rx = 29 * grow, ry = 9 * grow, cy = GROUND - 9, rot = i * 0.22;
  const c1 = i >= 7 ? 'tea2' : 'tea4', c2 = i >= 7 ? 'tea2' : 'tea5';
  ring(g, C, cy, rx, ry, c1, 2); ring(g, C, cy, rx * 0.72, ry * 0.72, c1, 1);
  if (i >= 1) {
    // 内接六芒星（透视压扁）
    const P6 = [...Array(6)].map((_, k) => [C + Math.cos(rot + k * TAU / 6) * rx * 0.72, cy + Math.sin(rot + k * TAU / 6) * ry * 0.72]);
    for (let k = 0; k < 6; k++) { const [x0, y0] = P6[k], [x1, y1] = P6[(k + 2) % 6]; g.line(x0, y0, x1, y1, c2, 1); }
    // 外圈符文刻度
    for (let k = 0; k < 12; k++) { const a = -rot + k * TAU / 12; g.rect(Math.round(C + Math.cos(a) * rx * 0.86) - 1, Math.round(cy + Math.sin(a) * ry * 0.86), 2, 1, 'gol4'); }
  }
  // 升起的光柱
  if (i >= 2 && i <= 6) {
    const h = [0, 0, 14, 30, 42, 42, 26][i];
    for (let k = 0; k < 6; k++) {
      const a = rot + k * TAU / 6, x = Math.round(C + Math.cos(a) * rx * 0.72), y = Math.round(cy + Math.sin(a) * ry * 0.72);
      const hh = h * (0.6 + (k % 2) * 0.4);
      for (let yy = 0; yy < hh; yy++) { if (yy > hh * 0.6 && bayer(x, y - yy) < (yy / hh - 0.6) * 2.5) continue; g.set(x, y - yy, 'tea5'); g.set(x + 1, y - yy, yy % 3 ? 'tea4' : 'tea3'); }
    }
    for (let k = 0; k < 6; k++) spark(g, 10 + k * 9, cy - 10 - ((k * 17 + i * 9) % 36), k % 2 ? 'gol5' : 'tea5', k % 3 === 0 ? 1 : 0);
  }
  if (i === 3 || i === 4) g.ellipse(C, cy, 5, 2, 'jad4');
});

// 法宝：金印镇压
def('treasure', 8, 12, { anchor: 'ground', rim: 'gol0' }, (g, i) => {
  const y = [-8, 6, 22, 34, 34, 33, 34, 34][i];
  const fade = i >= 6;
  // 印身（方印 + 兽钮）
  const seal = (top) => {
    const b = fade ? ['gol1', 'gol2', 'gol3'] : ['gol2', 'gol3', 'gol4'];
    g.rect(15, top + 10, 34, 14, b[1]); g.rect(15, top + 10, 34, 3, b[2]); g.rect(15, top + 10, 4, 14, b[2]); g.rect(44, top + 13, 5, 11, b[0]);
    g.rect(13, top + 20, 38, 4, b[1]); g.rect(13, top + 20, 38, 1, b[2]); g.rect(13, top + 23, 38, 1, b[0]);
    g.rect(24, top + 2, 16, 8, b[1]); g.rect(26, top, 12, 3, b[2]); g.rect(24, top + 2, 3, 8, b[2]); g.rect(36, top + 5, 4, 5, b[0]);
    g.rect(29, top + 4, 6, 3, 'red4');
    // 印面符纹
    if (!fade) { g.rect(22, top + 14, 20, 1, 'gol5'); g.rect(22, top + 17, 20, 1, 'gol5'); g.rect(26, top + 13, 1, 6, 'gol5'); g.rect(37, top + 13, 1, 6, 'gol5'); g.rect(31, top + 13, 2, 6, 'red4'); }
  };
  if (i < 3) for (let k = 0; k < 4; k++) g.rect(18 + k * 9, Math.max(0, y - 14 - k % 2 * 6), 2, 12, k % 2 ? 'gol4' : 'gol5');
  seal(y);
  // 末帧抖动淡出
  if (i === 7) g.each((x, yy) => { if (g.a(x, yy) && bayer(x, yy) < 0.5) g.clear(x, yy); });
  if (i >= 3) {
    // 冲击环与碎石
    const k = i - 3, r = [12, 20, 26, 30, 31][k];
    ring(g, C, GROUND - 1, r, r * 0.25, k < 2 ? 'jad4' : 'gol4', k < 3 ? 2 : 1, 0, TAU, k >= 3 ? 2 : 0);
    if (k < 3) for (let a = 0; a < 6; a++) g.line(C + (a - 2.5) * 9, GROUND - 2, C + (a - 2.5) * (12 + k * 3), GROUND - 10 - k * 4 - (a % 2) * 5, 'gol5', 1);
    for (let a = 0; a < 6; a++) g.rect(5 + a * 10, GROUND - 8 - ((a * 7 + k * 5) % 12) - (k < 3 ? k * 4 : (5 - k) * 3), 2, 2, a % 2 ? 'gol3' : 'brn4');
  }
});

// 时间：钟盘符文
def('time', 8, 10, { anchor: 'center', rim: 'gol0' }, (g, i) => {
  const grow = [0.5, 0.85, 1, 1, 1, 1, 1, 0.9][i], r = 26 * grow, fade = i >= 6;
  const c1 = fade ? 'brn3' : 'brn5', c2 = fade ? 'gol2' : 'gol4';
  ring(g, C, C, r, r, c2, 2, 0, TAU, fade ? 3 : 0); ring(g, C, C, r - 4, r - 4, c1, 1, 0, TAU, i === 7 ? 2 : 0);
  // 十二刻度
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12, r0 = r - (k % 3 ? 7 : 10), r1 = r - 5;
    g.line(C + Math.cos(a) * r0, C + Math.sin(a) * r0, C + Math.cos(a) * r1, C + Math.sin(a) * r1, k % 3 ? c1 : 'jad4', k % 3 ? 1 : 2);
  }
  if (i >= 1) {
    // 逆转的指针与残影
    const ha = -Math.PI / 2 - i * 0.9, ma = -Math.PI / 2 - i * 2.3;
    for (let s = 3; s >= 1; s--) { const a = ma + s * 0.35; if (!fade) g.line(C, C, C + Math.cos(a) * r * 0.72, C + Math.sin(a) * r * 0.72, ['', 'gol3', 'gol2', 'gol1'][s], 1); }
    g.line(C, C, C + Math.cos(ma) * r * 0.74, C + Math.sin(ma) * r * 0.74, fade ? 'gol3' : 'jad4', 1);
    g.line(C, C, C + Math.cos(ha) * r * 0.45, C + Math.sin(ha) * r * 0.45, fade ? 'gol3' : 'gol5', 2);
    g.ellipse(C, C, 2, 2, 'gol5');
  }
  // 沙漏般下落的光砂
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + i * 0.4; spark(g, C + Math.cos(a) * (r + 3), C + Math.sin(a) * (r + 3), k % 2 ? 'gol5' : 'brn5', i > 1 && i < 6 && k % 3 === 0 ? 1 : 0); }
});

// 混沌漩涡
def('chaos', 8, 12, { anchor: 'center', rim: 'ink0' }, (g, i) => {
  const grow = [0.35, 0.65, 0.9, 1, 1, 1, 0.8, 0.5][i], R0 = 28 * grow, rot = i * 0.8;
  // 三条旋臂：灰与赤交替
  for (let arm = 0; arm < 3; arm++) {
    const cols = arm === 1 ? ['red2', 'red3', 'red4'] : arm === 0 ? ['gry2', 'gry3', 'gry4'] : ['gry1', 'gry2', 'red3'];
    for (let s = 0; s < 70; s++) {
      const t = s / 70, a = rot + arm * TAU / 3 + t * 4.2, d = R0 * t, w = Math.max(1, Math.round((1 - t) * 4 + 1));
      const x = C + Math.cos(a) * d, y = C + Math.sin(a) * d * 0.9;
      if (i >= 6 && bayer(x, y) < 0.35) continue;
      g.rect(Math.round(x - w / 2), Math.round(y - w / 2), w, w, cols[t < 0.3 ? 2 : t < 0.65 ? 1 : 0]);
    }
  }
  g.ellipse(C, C, 6 * grow, 6 * grow, 'ink0'); g.ellipse(C, C, 3 * grow, 3 * grow, 'red5');
  if (i >= 2 && i <= 5) { g.set(C, C, 'jad4'); for (let k = 0; k < 7; k++) { const a = k * 0.9 - rot; spark(g, C + Math.cos(a) * (R0 + 2), C + Math.sin(a) * (R0 + 2), k % 2 ? 'red5' : 'gry5', 0); } }
});

// 命中
def('hit', 6, 18, { anchor: 'center', rim: 'gol1' }, (g, i) => {
  const r = [6, 13, 17, 19, 20, 20][i];
  if (i < 3) { burst(g, C, C, r, 4, 0.5, ['gol4', 'gol5', 'jad4']); burst(g, C, C, r * 0.6, 4, 0.5 + Math.PI / 4, ['gol3', 'gol5']); }
  else ring(g, C, C, r * 0.7, r * 0.7, 'gol4', 1, 0, TAU, i - 2);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.2, d0 = r * 0.8, d1 = r + 3 + i;
    if (i >= 1 && i <= 4) g.line(C + Math.cos(a) * d0, C + Math.sin(a) * d0, C + Math.cos(a) * d1, C + Math.sin(a) * d1, i < 3 ? 'jad4' : 'gol4', 1);
    if (i === 5) g.set(C + Math.cos(a) * d1, C + Math.sin(a) * d1, 'gol4');
  }
});

// 暴击
def('crit', 7, 16, { anchor: 'center', rim: 'red0' }, (g, i) => {
  const r = [10, 20, 27, 30, 30, 31, 31][i];
  if (i < 4) {
    burst(g, C, C, r, 8, 0.2 + i * 0.1, ['red4', 'gol4', 'gol5']);
    burst(g, C, C, r * 0.55, 4, 0.2, ['gol5', 'jad4']);
  }
  if (i >= 2) ring(g, C, C, r * 0.8, r * 0.8, i < 5 ? 'gol5' : 'red3', i < 4 ? 2 : 1, 0, TAU, i >= 5 ? i - 2 : 0);
  for (let k = 0; k < 8; k++) {
    const a = k * 0.785 + 0.4, d = r * 0.9 + i * 1.5;
    if (i >= 1 && i <= 5) {
      // 飞溅的三角碎片
      const x = C + Math.cos(a) * d, y = C + Math.sin(a) * d;
      g.poly([[x, y - 2], [x + 3, y + 2], [x - 2, y + 1]], k % 2 ? 'gol4' : 'red4');
    }
    if (i === 6) g.set(C + Math.cos(a) * d, C + Math.sin(a) * d, 'red4');
  }
  if (i < 2) { g.rect(C - 1, 0, 3, S, 'jad4'); g.rect(0, C - 1, S, 3, 'jad4'); }
  if (i >= 4 && i <= 5) burst(g, C, C, 14 - (i - 4) * 6, 4, 0.2, ['red4', 'gol4']);
});

// 突破 / 胜利光柱
def('levelup', 8, 10, { anchor: 'ground', rim: 'gol0' }, (g, i) => {
  const w = [3, 8, 13, 15, 15, 12, 7, 2][i];
  for (let x = -w; x <= w; x++) for (let y = 0; y < S; y++) {
    const u = Math.abs(x) / (w + 0.01);
    if (y < 16 && bayer(C + x, y) < (16 - y) / 16) continue;
    if (u > 0.7 && bayer(C + x, y + i * 2) < 0.5) continue;
    g.set(C + x, GROUND - y + 4, u < 0.25 ? 'jad4' : u < 0.6 ? 'gol5' : 'gol4');
  }
  ring(g, C, GROUND - 1, 12 + i * 2.2, 3 + i * 0.4, i < 6 ? 'gol5' : 'gol3', i < 5 ? 2 : 1, 0, TAU, i >= 6 ? 2 : 0);
  for (let k = 0; k < 8; k++) spark(g, 6 + k * 7.5, GROUND - 6 - ((k * 13 + i * 8) % 50), k % 2 ? 'gol5' : 'jad4', k % 3 === 0 && i > 0 && i < 7 ? 1 : 0);
});

// ───────────── 输出 ─────────────
fs.mkdirSync(OUT, { recursive: true });
const previewDir = process.argv[2];
const sheets = [];
for (const [key, f] of Object.entries(FX)) {
  const sheet = new Img(S * f.n, S);
  for (let i = 0; i < f.n; i++) {
    const g = new Img(S, S);
    f.draw(g, i, f.n, rng(1000 + i * 31 + key.length * 7));
    if (f.rim) rim(g, f.rim);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = g.get(x, y); if (c && c[3]) sheet.set(i * S + x, y, c); }
  }
  const file = path.join(OUT, `fx_${key}.png`);
  await sheet.save(file);
  const anims = { play: { row: 0, from: 0, n: f.n, fps: f.fps } };
  if (f.proj) { anims.fly = { row: 0, from: 0, n: f.proj, fps: f.fps }; anims.hit = { row: 0, from: f.proj, n: f.n - f.proj, fps: f.fps }; }
  fs.writeFileSync(path.join(OUT, `fx_${key}.json`), JSON.stringify({ frameW: S, frameH: S, anims, anchor: f.anchor, proj: !!f.proj }));
  sheets.push({ key, file, n: f.n });
}
console.log(`特效精灵表：${sheets.length} 张 → ${OUT}`);

// 预览：全部特效拼成一张 3 倍图（深色与浅色两种底），便于肉眼检查
if (previewDir) {
  fs.mkdirSync(previewDir, { recursive: true });
  const per = 9, Z = 3;
  for (let p = 0; p * per < sheets.length; p++) {
    const part = sheets.slice(p * per, p * per + per);
    const W = 8 * S * Z, H = part.length * S * Z;
    const comps = [];
    for (let r = 0; r < part.length; r++) {
      const buf = await sharp(part[r].file).resize({ width: part[r].n * S * Z, kernel: 'nearest' }).png().toBuffer();
      comps.push({ input: buf, left: 0, top: r * S * Z });
    }
    // 左半深色底，逐行交替一点亮度，方便分辨帧边界
    const bg = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = Math.floor(x / (S * Z)), fy = Math.floor(y / (S * Z)), light = fy % 3 === 2;
      const v = light ? ((fx + fy) % 2 ? 150 : 165) : ((fx + fy) % 2 ? 22 : 34);
      const k = (y * W + x) * 4; bg[k] = v; bg[k + 1] = v + (light ? 0 : 6); bg[k + 2] = v + (light ? -10 : 10); bg[k + 3] = 255;
    }
    await sharp(bg, { raw: { width: W, height: H, channels: 4 } }).composite(comps).png().toFile(path.join(previewDir, `preview_${p}.png`));
    console.log(`预览 ${p}: ${part.map(s => s.key).join(' ')}`);
  }
}
