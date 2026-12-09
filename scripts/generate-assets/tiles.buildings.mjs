// 建筑（多格精灵）：参数化的中式楼阁（飞檐、瓦顶、立柱、台阶）+ 若干特殊建筑；由 tiles.mjs 调用。
// 屋顶/旗帜使用可换色标记色阶 M1（主色）M2（辅色），运行时替换为宗门配色。
import { Img, R, rng, outline, sphereShade, bayer } from '../pixel/lib.mjs';
import { M1, M2, under, fin, glow } from './tiles.props.mjs';

const WALLS = { plaster: ['jad3', 'jad2', 'jad1'], wood: ['brn3', 'brn2', 'brn1'], red: ['red3', 'red2', 'red1'], dark: ['ink4', 'ink3', 'ink2'], stone: ['gry3', 'gry2', 'gry1'], white: ['jad4', 'jad3', 'jad2'] };
const PILS = { red: ['red4', 'red3', 'red2'], brn: ['brn3', 'brn2', 'brn1'], ink: ['pur2', 'ink3', 'ink1'], gol: ['gol4', 'gol3', 'gol2'], jade: ['jad4', 'jad2', 'jad0'] };
const STRAW = ['brn1', 'brn2', 'brn3', 'brn4', 'brn5'], STRAW2 = ['brn0', 'brn1', 'brn2', 'brn3', 'brn4'];
const GREY = ['ink3', 'gry1', 'gry2', 'gry3', 'gry4'], GREY2 = ['ink2', 'ink4', 'gry2', 'gry4', 'gry5'];

/** 飞檐瓦顶：y0 正脊行，y1 檐口行（中部），hr 正脊半宽，he 檐口半宽 */
function roof(im, cx, y0, y1, hr, he, o = {}) {
  const R1 = o.ramp ?? M1, R2 = o.trim ?? M2, lift = o.lift ?? 3, H = y1 - y0, N = Math.max(5, Math.round(he / 2.6));
  for (let y = y0; y <= y1; y++) {
    const t = (y - y0) / H, half = Math.round(hr + (he - hr) * (0.45 * t + 0.55 * t * t));
    for (let dx = -half; dx <= half; dx++) {
      const u = Math.abs(dx) / he, yb = y1 - Math.round(lift * u * u * u);
      if (y > yb) continue;
      const span = 2 * half + 1, col = Math.floor((dx + half) / span * N), colP = Math.floor((dx - 1 + half) / span * N);
      let k = dx < -half * 0.1 ? 3 : 2;                    // 左亮右暗
      if (col !== colP && dx > -half) k -= 1;              // 瓦垄
      if (t < 0.18) k = Math.max(1, k - 1);
      let c = R1[k];
      if (y >= yb - 1) c = ((dx + 300) % 3 === 0) ? R2[1] : (y === yb ? R2[2] : R2[3]); // 檐口瓦当
      else if (y === yb - 2) c = R1[1];
      if (Math.abs(dx) >= half - 1 && y < yb - 1) c = dx < 0 ? R1[1] : R1[0];             // 戗脊
      im.set(cx + dx, y, c);
    }
  }
  if (!o.noTips) for (const s of [-1, 1]) { // 翘角
    const ty = y1 - lift;
    im.set(cx + s * (he + 1), ty - 1, R2[3]); im.set(cx + s * (he + 2), ty - 2, R2[3]); im.set(cx + s * (he + 2), ty - 3, R2[4]); im.set(cx + s * (he + 1), ty, R2[2]);
  }
  if (o.ridge) {
    im.rect(cx - hr - 1, y0 - 3, hr * 2 + 3, 3, R1[0]); im.rect(cx - hr - 1, y0 - 3, hr * 2 + 3, 1, R2[3]); im.rect(cx - hr, y0 - 3, Math.max(1, hr), 1, R2[4]);
    for (const s of [-1, 1]) { im.rect(cx + s * (hr + 2) - (s > 0 ? 0 : 1), y0 - 5, 2, 5, R2[3]); im.set(cx + s * (hr + 3), y0 - 6, R2[4]); im.set(cx + s * (hr + 2), y0 - 6, R2[3]); }
    if (o.orb) { im.rect(cx - 1, y0 - 7, 3, 4, R2[4]); im.set(cx, y0 - 8, R2[4]); im.set(cx - 1, y0 - 4, R2[2]); }
  } else if (o.spire) {
    im.rect(cx - hr, y0 - 2, hr * 2 + 1, 2, R1[0]); im.rect(cx - 1, y0 - 5, 3, 3, 'gol3'); im.set(cx - 1, y0 - 5, 'gol5');
    im.rect(cx, y0 - 12, 1, 7, 'gol3'); im.rect(cx - 1, y0 - 9, 3, 1, 'gol4'); im.set(cx, y0 - 13, 'gol5');
  } else im.rect(cx - hr, y0, hr * 2 + 1, 1, R1[0]);
}
function hangLantern(im, x, y, lights) {
  im.rect(x, y, 1, 2, 'ink2'); im.rect(x - 1, y + 2, 3, 4, 'red4'); im.set(x, y + 3, 'gol5'); im.set(x, y + 4, 'gol4'); im.set(x - 1, y + 2, 'red5'); im.set(x, y + 6, 'gol3');
  lights.push([x, y + 4, 22]);
}
function door(im, cx, yB, dw, dh, kind, lights) {
  const x = cx - (dw >> 1), y = yB - dh + 1;
  im.rect(x - 1, y - 1, dw + 2, dh + 1, 'brn0');
  if (kind === 'open' || kind === 'glow' || kind === 'red') {
    im.rect(x, y, dw, dh, 'ink1');
    const c = kind === 'glow' ? ['gol2', 'gol3', 'gol4'] : kind === 'red' ? ['red1', 'red3', 'red4'] : ['ink3', 'brn1', 'brn2'];
    im.rect(x + 1, yB - (dh >> 1), dw - 2, dh >> 1, c[0]); im.rect(x + 2, yB - (dh >> 2), dw - 4, dh >> 2, c[1]); if (kind !== 'open') im.rect(cx - 1, yB - 3, 2, 3, c[2]);
    if (kind !== 'open') lights.push([cx, yB - 4, 26]);
  } else if (kind === 'gold') {
    im.rect(x, y, dw, dh, 'gol2'); im.rect(x, y, dw, 1, 'gol4'); im.rect(x, y, 1, dh, 'gol3'); im.rect(cx, y, 1, dh, 'gol0');
    for (let j = 2; j < dh - 1; j += 3) for (let i = 1; i < dw - 1; i += 3) im.set(x + i, y + j, 'gol4');
    im.rect(cx - 2, yB - (dh >> 1) - 1, 5, 4, 'gol0'); im.rect(cx - 1, yB - (dh >> 1), 3, 2, 'gol5');
  } else {
    im.rect(x, y, dw, dh, kind === 'dark' ? 'ink3' : 'red2'); im.rect(x, y, 1, dh, kind === 'dark' ? 'ink4' : 'red3'); im.rect(cx, y, 1, dh, 'ink1');
    for (let j = 2; j < dh - 3; j += 4) { im.set(x + 2, y + j, 'gol3'); im.set(x + dw - 3, y + j, 'gol3'); if (dw > 10) { im.set(cx - 2, y + j, 'gol3'); im.set(cx + 2, y + j, 'gol3'); } }
    im.set(cx - 2, yB - (dh >> 1) + 2, 'gol4'); im.set(cx + 2, yB - (dh >> 1) + 2, 'gol4');
  }
  im.rect(x - 1, y - 2, dw + 2, 1, 'gol2');
}
function windowAt(im, x0, x1, y0, y1, lit) {
  im.rect(x0 - 1, y0 - 1, x1 - x0 + 3, y1 - y0 + 3, 'brn1'); im.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, lit ? 'gol4' : 'ink3');
  for (let x = x0 + 2; x <= x1; x += 3) im.rect(x, y0, 1, y1 - y0 + 1, lit ? 'gol2' : 'brn3');
  for (let y = y0 + 2; y <= y1; y += 3) im.rect(x0, y, x1 - x0 + 1, 1, lit ? 'gol2' : 'brn3');
}
/**
 * 参数化楼阁。s.levels 自下而上 [{ww 墙宽, wh 墙高, rh 屋顶高, ov 出檐}]。
 * 返回 { im, cx, base, geo, lights }，调用者可继续加装饰后再 fin()。
 */
function pavilion(w, h, s) {
  const im = new Img(w, h), cx = (w >> 1) + (s.dx ?? 0), base = h - 3, ph = s.plat ?? 5, lights = [];
  const [wa, wb, wc] = WALLS[s.wall ?? 'plaster'], [pa, pb, pc] = PILS[s.pil ?? 'red'];
  let y = base - ph; const geo = [];
  s.levels.forEach((L, i) => {
    const up = s.levels[i + 1], wallTop = y - L.wh, y1 = wallTop + 3, y0 = y1 - L.rh;
    geo.push({ ...L, wallBot: y, wallTop, y0, y1, top: !up, hr: L.hr ?? (up ? (up.ww >> 1) + 2 : s.spire ? 2 : Math.max(3, Math.round(L.ww * 0.3))) });
    y = y0 + 3;
  });
  if (s.pre) s.pre(im, cx, base, geo);
  // 台基与台阶
  const g0 = geo[0], x0 = cx - (g0.ww >> 1), x1 = x0 + g0.ww - 1, dw = s.dw ?? 12;
  if (ph > 0) {
    im.rect(x0 - 4, base - ph, g0.ww + 8, ph + 1, 'gry3'); im.rect(x0 - 4, base - ph, g0.ww + 8, 1, 'gry5'); if (ph > 2) im.rect(x0 - 4, base - ph + 1, g0.ww + 8, 1, 'gry4'); im.rect(x0 - 4, base, g0.ww + 8, 1, 'gry2');
    for (let x = x0 - 4 + 7; x < x1 + 4; x += 9) im.rect(x, base - ph + 2, 1, Math.max(0, ph - 2), 'gry2');
    const sw = dw + 8; for (let j = 0; j <= ph; j++) im.rect(cx - (sw >> 1), base - ph + j, sw, 1, j % 2 ? 'gry2' : 'jad2');
    im.rect(cx - (sw >> 1) - 1, base - ph, 1, ph + 1, 'gry5'); im.rect(cx + (sw >> 1), base - ph, 1, ph + 1, 'gry1');
  }
  for (let i = geo.length - 1; i >= 0; i--) {
    const g = geo[i], a0 = cx - (g.ww >> 1), a1 = a0 + g.ww - 1, yT = g.wallTop, yB = g.wallBot;
    im.rect(a0, yT, g.ww, yB - yT + 1, wa);
    if (s.wall === 'wood') for (let x = a0 + 3; x < a1; x += 4) im.rect(x, yT, 1, yB - yT + 1, wb);
    if (s.wall === 'stone' || s.wall === 'dark') for (let yy = yT; yy <= yB; yy++) for (let x = a0; x <= a1; x++) { const row = (yy - yT) >> 2, bx = (x - a0 + (row & 1) * 4) % 8; if (bx === 0 || ((yy - yT) & 3) === 0) im.set(x, yy, wb); }
    if (i === 0) im.rect(a0, yB - 3, g.ww, 4, wb);
    im.rect(a0, yT, g.ww, 6, wb); im.rect(a0, yT, g.ww, 4, wc);          // 檐下阴影
    // 额枋
    im.rect(a0, yT + 4, g.ww, 2, s.fancy ? 'tea2' : pc); if (s.fancy) for (let x = a0 + 2; x < a1; x += 4) im.set(x, yT + 4, 'gol3');
    // 立柱
    const np = g.ww < 30 ? 2 : 2 * Math.round(g.ww / 36) + 2, px = [];
    for (let k = 0; k < np; k++) px.push(Math.round(a0 + k * (g.ww - 3) / (np - 1)));
    const mid = np / 2 - 1;
    for (let k = 0; k < np - 1; k++) {
      const b0 = px[k] + 3, b1 = px[k + 1] - 1, bw = b1 - b0 + 1;
      if (i === 0 && k === mid && s.door !== 'none') continue;
      const wy0 = yT + 8, wy1 = i === 0 ? yB - 6 : yB - 4;
      if (bw >= 7 && wy1 - wy0 >= 3 && !s.noWin) windowAt(im, b0 + 2, b1 - 2, wy0, wy1, s.lit && (k + i) % 2 === 0);
    }
    if (i === 0 && s.door !== 'none') {
      const dh = Math.min(g.wh - 7, s.dh ?? 18); door(im, cx, yB, dw, dh, s.door ?? 'double', lights);
      if (s.sign) { im.rect(cx - 7, yT + 3, 14, 6, 'ink1'); im.rect(cx - 6, yT + 4, 12, 4, 'ink3'); for (let k = 0; k < 3; k++) im.rect(cx - 4 + k * 4, yT + 5, 2, 2, 'gol4'); im.rect(cx - 7, yT + 3, 14, 1, 'gol2'); }
    }
    for (const x of px) { im.rect(x, yT + 4, 3, yB - yT - 3, pb); im.rect(x, yT + 4, 1, yB - yT - 3, pa); im.rect(x + 2, yT + 4, 1, yB - yT - 3, pc); if (i === 0) { im.rect(x - 1, yB - 1, 5, 2, 'gry4'); im.rect(x - 1, yB, 5, 1, 'gry2'); } }
    if (i === 0 && s.lanterns) for (const x of s.lanterns === 4 ? [a0 + 5, a1 - 5, cx - (dw >> 1) - 4, cx + (dw >> 1) + 4] : [cx - (dw >> 1) - 4, cx + (dw >> 1) + 4]) hangLantern(im, x, yT + 5, lights);
    roof(im, cx, g.y0, g.y1, g.hr, (g.ww >> 1) + g.ov, { ramp: s.ramp, trim: s.trim, lift: s.lift, noTips: s.noTips, ridge: g.top && !s.spire, spire: g.top && s.spire, orb: g.top && s.orb });
  }
  return { im, cx, base, geo, lights, x0, x1 };
}
const fire = (im, x, y, big) => { im.rect(x - 1, y - 2, 3, 3, 'red4'); im.rect(x, y - 4, 1, 3, 'gol4'); im.set(x, y - 1, 'gol5'); if (big) { im.rect(x - 2, y - 1, 5, 2, 'red4'); im.rect(x - 1, y - 5, 2, 3, 'red5'); im.set(x, y - 6, 'gol4'); } };
const brazier = (im, x, y, lights, fx) => { im.rect(x - 1, y - 8, 3, 8, 'ink3'); im.rect(x - 3, y - 10, 7, 3, 'gry2'); im.rect(x - 3, y - 10, 7, 1, 'gry4'); im.rect(x - 2, y, 5, 1, 'ink3'); fire(im, x, y - 11, true); lights.push([x, y - 13, 30]); fx.push(['fire', x, y - 12]); };
function miniDing(im, x, y, lights, fx, big) { // 炉脚底中心 (x,y)
  const rx = big ? 8 : 6, ry = big ? 7 : 5, cy = y - ry - 3;
  im.rect(x - rx + 1, y - 4, 2, 4, 'gol1'); im.rect(x + rx - 2, y - 4, 2, 4, 'gol1');
  im.ellipse(x, cy, rx, ry, sphereShade(x, cy, rx + 1, R.gol, 2)); im.rect(x - rx, cy - ry + 1, rx * 2 + 1, 2, 'gol2'); im.rect(x - rx, cy - ry + 1, rx * 2 + 1, 1, 'gol4');
  im.rect(x - rx - 1, cy - ry - 1, 2, 4, 'gol3'); im.rect(x + rx, cy - ry - 1, 2, 4, 'gol2'); im.ellipse(x, cy - ry, rx - 3, 2, 'gol3'); im.rect(x - 1, cy - ry - 3, 2, 2, 'gol4');
  im.rect(x - 3, cy + 1, 6, 3, 'red4'); im.rect(x - 2, cy + 2, 4, 1, 'gol5');
  lights.push([x, cy + 2, 26]); fx.push(['smoke', x, cy - ry - 5]);
}
const miniCrystal = (im, x, y, h, ramp) => { im.poly([[x - 2, y], [x - 2, y - h * 0.6], [x, y - h], [x + 2, y - h * 0.6], [x + 2, y]], ramp[3]); im.rect(x - 2, y - Math.round(h * 0.6), 2, Math.round(h * 0.6), ramp[4]); im.line(x, y - h, x, y, ramp[5]); };

/** 返回 [{name, img, meta}]；meta: foot 占地 [w,h]（格，底边对齐）、rc 可换色、def 默认配色、lights、fx、frames */
export function drawBuildings() {
  const L = [];
  const add = (name, img, meta) => L.push({ name, img, meta: { foot: [Math.round(img.w / 32), 1], ...meta } });
  const done = (name, p, meta = {}, sh = true) => {
    outline(p.im, 'ink0'); if (sh) under(p.im, p.cx, p.base + 1, (p.x1 - p.x0) / 2 + 8, 2.4);
    add(name, p.im, { rc: 1, lights: p.lights, ...meta });
  };

  // ── 民居 ──
  done('bld_hut', pavilion(64, 64, { levels: [{ ww: 40, wh: 16, rh: 20, ov: 7 }], ramp: STRAW, trim: STRAW2, lift: 1, noTips: 1, wall: 'wood', pil: 'brn', plat: 2, door: 'open', dw: 9 }), { rc: 0 });
  done('bld_hut2', pavilion(64, 64, { levels: [{ ww: 44, wh: 17, rh: 18, ov: 6 }], ramp: STRAW2, trim: STRAW, lift: 1, noTips: 1, wall: 'plaster', pil: 'brn', plat: 2, door: 'double', dw: 8, lit: 1 }), { rc: 0 });
  done('bld_house', pavilion(64, 64, { levels: [{ ww: 42, wh: 18, rh: 20, ov: 7 }], ramp: GREY, trim: GREY2, wall: 'plaster', pil: 'brn', plat: 3, dw: 9, lanterns: 2 }), { rc: 0 });
  done('bld_house2', pavilion(64, 64, { levels: [{ ww: 44, wh: 14, rh: 12, ov: 6 }, { ww: 34, wh: 10, rh: 14, ov: 6 }], ramp: GREY, trim: GREY2, wall: 'wood', pil: 'brn', plat: 2, dw: 8, lit: 1 }), { rc: 0 });

  // ── 功能建筑 ──
  { // 客栈：两层 + 酒旗 + 灯笼
    const p = pavilion(96, 96, { levels: [{ ww: 68, wh: 22, rh: 16, ov: 9 }, { ww: 50, wh: 14, rh: 20, ov: 9 }], wall: 'wood', plat: 4, door: 'glow', dw: 12, lanterns: 4, sign: 1, lit: 1 });
    p.im.rect(88, 40, 2, 52, 'brn2'); p.im.rect(88, 40, 1, 52, 'brn3'); p.im.rect(82, 42, 6, 1, 'brn1'); p.im.rect(82, 43, 6, 14, 'jad3'); p.im.rect(82, 43, 1, 14, 'jad4'); p.im.rect(84, 46, 2, 2, 'red3'); p.im.rect(84, 50, 2, 4, 'red3'); p.im.set(83, 57, 'jad3'); p.im.set(86, 57, 'jad3');
    done('bld_inn', p, { foot: [3, 2], def: ['#2f6f72', '#c9a961'] });
  }
  { // 坊市：敞口大厅 + 货箱
    const p = pavilion(96, 96, { levels: [{ ww: 74, wh: 26, rh: 26, ov: 8 }], wall: 'wood', plat: 4, door: 'open', dw: 22, dh: 19, lanterns: 4, sign: 1, fancy: 1 }), im = p.im;
    for (const [x, c] of [[14, 'tea4'], [20, 'red4'], [72, 'gol4'], [78, 'pur4']]) { im.rect(x, 82, 6, 7, 'brn3'); im.rect(x, 82, 6, 1, 'brn5'); im.rect(x + 5, 82, 1, 7, 'brn1'); im.rect(x + 1, 80, 4, 2, c); im.set(x + 2, 80, 'jad4'); }
    for (let k = 0; k < 4; k++) im.rect(40 + k * 5, 84, 3, 3, ['red4', 'gol4', 'tea4', 'jad3'][k]);
    done('bld_market', p, { foot: [3, 2], def: ['#b3402f', '#c9a961'] });
  }
  done('bld_auction', pavilion(96, 96, { levels: [{ ww: 70, wh: 24, rh: 16, ov: 9 }, { ww: 48, wh: 13, rh: 14, ov: 8 }, { ww: 28, wh: 10, rh: 16, ov: 7 }], wall: 'red', pil: 'gol', plat: 6, dw: 14, lanterns: 4, sign: 1, fancy: 1, orb: 1, lit: 1 }), { foot: [3, 2], def: ['#4a3a6a', '#f3dc9a'] });
  { // 散修盟 / 公会：两层 + 侧旗
    const p = pavilion(96, 96, { levels: [{ ww: 70, wh: 24, rh: 18, ov: 9 }, { ww: 44, wh: 14, rh: 20, ov: 9 }], wall: 'plaster', plat: 5, dw: 12, sign: 1, fancy: 1, lanterns: 2 }), im = p.im;
    for (const x of [6, 88]) { im.rect(x, 44, 2, 48, 'brn2'); im.rect(x, 44, 1, 48, 'brn3'); im.set(x, 43, 'gol4'); im.rect(x - 3, 47, 8, 18, M1[2]); im.rect(x - 3, 47, 2, 18, M1[3]); im.rect(x - 3, 47, 8, 1, M2[3]); im.rect(x - 1, 52, 4, 4, M2[3]); im.set(x - 3, 65, M1[2]); im.set(x + 4, 65, M1[2]); }
    done('bld_guild', p, { foot: [3, 2], def: ['#2c4a7a', '#c9a961'] });
  }

  // ── 宗门主殿（三档）──
  done('bld_hall_1', pavilion(128, 96, { levels: [{ ww: 88, wh: 26, rh: 28, ov: 13 }], plat: 7, dw: 14, sign: 1, fancy: 1, lanterns: 2 }), { foot: [4, 2] });
  done('bld_hall_2', pavilion(128, 96, { levels: [{ ww: 92, wh: 24, rh: 18, ov: 13 }, { ww: 60, wh: 14, rh: 22, ov: 11 }], plat: 7, dw: 14, sign: 1, fancy: 1, lanterns: 4, orb: 1 }), { foot: [4, 2] });
  { const p = pavilion(128, 128, { levels: [{ ww: 96, wh: 28, rh: 20, ov: 12 }, { ww: 68, wh: 16, rh: 18, ov: 12 }, { ww: 42, wh: 14, rh: 24, ov: 11 }], plat: 11, dw: 16, dh: 20, sign: 1, fancy: 1, lanterns: 4, orb: 1, pil: 'gol', wall: 'red', lit: 1 }), im = p.im;
    for (const x of [p.x0 - 3, p.x1]) { im.rect(x, p.base - 19, 4, 8, 'jad2'); im.rect(x, p.base - 19, 1, 8, 'jad4'); im.rect(x - 1, p.base - 21, 6, 2, 'gol3'); im.rect(x + 1, p.base - 24, 2, 3, 'gol4'); }
    done('bld_hall_3', p, { foot: [4, 3] }); }
  { // 佛寺：金顶红墙 + 香炉
    const p = pavilion(128, 96, { levels: [{ ww: 90, wh: 24, rh: 18, ov: 13 }, { ww: 56, wh: 14, rh: 22, ov: 11 }], plat: 7, dw: 16, door: 'glow', wall: 'red', pil: 'gol', fancy: 1, orb: 1, lanterns: 2 }), fx = [];
    miniDing(p.im, 26, p.base + 1, p.lights, fx, true); miniDing(p.im, 102, p.base + 1, p.lights, fx, true);
    done('bld_temple', p, { foot: [4, 2], fx, def: ['#c9a961', '#b3402f'] }); }
  { // 魔殿：黑墙、骨刺、血光门、火盆
    const fx = [];
    const p = pavilion(128, 96, { levels: [{ ww: 90, wh: 26, rh: 20, ov: 13 }, { ww: 54, wh: 14, rh: 22, ov: 12 }], plat: 6, dw: 16, door: 'red', wall: 'dark', pil: 'ink', lift: 5, noWin: 1 }), im = p.im, g = p.geo;
    for (const gg of g) for (let k = -2; k <= 2; k++) { if (!gg.top && Math.abs(k) < 2) continue; const x = p.cx + k * (gg.top ? gg.hr / 2 : (gg.ww >> 1) / 2.2), y = gg.top ? gg.y0 - 4 : gg.y0 + 2 + Math.abs(k) * 2; im.poly([[x - 2, y], [x, y - 8], [x + 2, y]], 'jad2'); im.line(x - 1, y - 1, x, y - 7, 'jad4'); }
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const x = p.cx + s * (16 + k * 14), y = g[0].wallTop + 10; im.rect(x - 2, y, 5, 6, 'red4'); im.rect(x - 1, y + 1, 3, 3, 'red5'); im.rect(x - 3, y - 1, 7, 1, 'ink1'); p.lights.push([x, y + 3, 18]); }
    im.ellipse(p.cx, g[0].wallTop + 5, 5, 4, 'jad3'); im.rect(p.cx - 3, g[0].wallTop + 8, 7, 3, 'jad2'); im.set(p.cx - 2, g[0].wallTop + 5, 'red4'); im.set(p.cx + 2, g[0].wallTop + 5, 'red4'); im.set(p.cx, g[0].wallTop + 9, 'ink1');
    brazier(im, 14, p.base + 1, p.lights, fx); brazier(im, 114, p.base + 1, p.lights, fx);
    done('bld_demon_hall', p, { foot: [4, 2], fx, def: ['#4a1018', '#2a2140'] });
  }
  // 佛塔
  done('bld_pagoda', pavilion(64, 128, { levels: [{ ww: 44, wh: 16, rh: 12, ov: 8 }, { ww: 36, wh: 10, rh: 11, ov: 7 }, { ww: 30, wh: 10, rh: 11, ov: 7 }, { ww: 24, wh: 9, rh: 11, ov: 6 }, { ww: 18, wh: 9, rh: 13, ov: 6 }], plat: 6, dw: 8, door: 'glow', wall: 'red', pil: 'gol', spire: 1, lit: 1 }), { def: ['#c9a961', '#b3402f'] });
  { // 山门牌坊：中间可通行
    const im = new Img(96, 96), lights = [];
    for (const x of [11, 79]) {
      im.rect(x, 40, 6, 52, 'red3'); im.rect(x, 40, 2, 52, 'red4'); im.rect(x + 5, 40, 1, 52, 'red2'); im.rect(x - 2, 84, 10, 8, 'gry3'); im.rect(x - 2, 84, 10, 2, 'gry5'); im.rect(x - 2, 90, 10, 2, 'gry2');
      im.ellipse(x + 3, 82, 5, 4, 'gry4'); im.rect(x, 62, 6, 2, 'gol3');
    }
    im.rect(8, 44, 80, 6, 'tea2'); im.rect(8, 44, 80, 1, 'tea3'); im.rect(8, 49, 80, 1, 'tea1'); for (let x = 12; x < 86; x += 6) im.rect(x, 46, 2, 2, 'gol3');
    im.rect(14, 34, 68, 4, 'red2'); im.rect(14, 34, 68, 1, 'red3'); for (const x of [26, 66]) im.rect(x, 38, 4, 6, 'red3');
    im.rect(34, 28, 28, 16, 'ink1'); im.rect(36, 30, 24, 12, 'ink3'); im.rect(34, 28, 28, 1, 'gol3'); im.rect(34, 43, 28, 1, 'gol2'); for (let k = 0; k < 3; k++) { im.rect(39 + k * 7, 33, 4, 6, 'gol4'); im.set(40 + k * 7, 35, 'gol2'); im.set(41 + k * 7, 37, 'gol2'); }
    roof(im, 48, 14, 30, 30, 43, { ridge: 1 }); roof(im, 14, 26, 36, 5, 12, {}); roof(im, 82, 26, 36, 5, 12, {});
    hangLantern(im, 24, 50, lights); hangLantern(im, 72, 50, lights);
    outline(im, 'ink0'); under(im, 14, 92, 10, 2.4); under(im, 82, 92, 10, 2.4);
    add('bld_gate', im, { foot: [3, 1], rc: 1, lights, pass: [1] });
  }

  // ── 宗门设施（三档）──
  const libLv = [[{ ww: 40, wh: 16, rh: 13, ov: 8 }, { ww: 28, wh: 10, rh: 14, ov: 7 }], [{ ww: 42, wh: 15, rh: 12, ov: 8 }, { ww: 32, wh: 9, rh: 11, ov: 7 }, { ww: 22, wh: 9, rh: 13, ov: 7 }], [{ ww: 44, wh: 14, rh: 12, ov: 8 }, { ww: 36, wh: 9, rh: 11, ov: 7 }, { ww: 28, wh: 9, rh: 11, ov: 7 }, { ww: 20, wh: 9, rh: 12, ov: 6 }]];
  libLv.forEach((levels, t) => done(`bld_library_${t + 1}`, pavilion(64, 96, { levels, plat: 4 + t, dw: 8, spire: 1, fancy: t > 0, lit: t > 0, lanterns: t > 1 ? 2 : 0, pil: t > 1 ? 'gol' : 'red', sign: 1 })));
  for (let t = 1; t <= 3; t++) { // 炼丹房：阁 + 丹炉
    const fx = [], levels = t === 1 ? [{ ww: 40, wh: 18, rh: 20, ov: 8 }] : t === 2 ? [{ ww: 42, wh: 18, rh: 14, ov: 8 }, { ww: 26, wh: 10, rh: 15, ov: 7 }] : [{ ww: 42, wh: 18, rh: 13, ov: 8 }, { ww: 30, wh: 10, rh: 12, ov: 7 }, { ww: 18, wh: 9, rh: 13, ov: 6 }];
    const p = pavilion(64, 96, { levels, plat: 4, dw: 9, door: 'glow', wall: t === 3 ? 'red' : 'plaster', pil: t === 3 ? 'gol' : 'red', fancy: t > 1, orb: t === 3, dx: -4 });
    miniDing(p.im, 52, p.base + 2, p.lights, fx, t > 1); if (t === 3) miniDing(p.im, 8, p.base + 2, p.lights, fx, false);
    done(`bld_alchemy_${t}`, p, { fx });
  }
  for (let t = 1; t <= 3; t++) { // 炼器阁：石墙 + 烟囱炉火 + 铁砧
    const fx = [], lights2 = [];
    const chim = (im, x, top) => { im.rect(x, top, 9, 70 - top, 'gry2'); im.rect(x, top, 2, 70 - top, 'gry3'); im.rect(x + 7, top, 2, 70 - top, 'gry1'); for (let y = top + 3; y < 70; y += 4) im.rect(x, y, 9, 1, 'ink4'); im.rect(x - 1, top, 11, 2, 'gry4'); im.rect(x + 2, top - 1, 5, 1, 'red4'); fire(im, x + 4, top - 1, t > 1); lights2.push([x + 4, top - 3, 28]); fx.push(['fire', x + 4, top - 2], ['smoke', x + 4, top - 8]); };
    const p = pavilion(64, 96, { levels: t < 3 ? [{ ww: 40, wh: 20, rh: 18 + t * 2, ov: 8 }] : [{ ww: 42, wh: 20, rh: 14, ov: 8 }, { ww: 26, wh: 10, rh: 14, ov: 7 }], plat: 3, dw: 10, door: 'red', wall: 'stone', pil: t === 3 ? 'gol' : 'brn', dx: -5, noWin: t === 1, pre: im => { chim(im, 46, 30 - t * 5); if (t === 3) chim(im, 2, 34); } }), im = p.im;
    im.rect(6, p.base - 5, 9, 2, 'gry4'); im.rect(5, p.base - 6, 11, 1, 'gry5'); im.rect(8, p.base - 3, 5, 3, 'gry2'); im.rect(6, p.base, 9, 1, 'gry1'); im.line(12, p.base - 12, 15, p.base - 7, 'brn3'); im.rect(10, p.base - 14, 4, 3, 'gry3');
    p.lights.push(...lights2); done(`bld_forge_${t}`, p, { fx });
  }
  for (let t = 1; t <= 3; t++) { // 弟子宿舍
    const levels = t < 3 ? [{ ww: 74, wh: 17 + t, rh: 16 + t * 2, ov: 8 }] : [{ ww: 76, wh: 18, rh: 13, ov: 8 }, { ww: 58, wh: 12, rh: 16, ov: 8 }];
    done(`bld_dorm_${t}`, pavilion(96, 96, { levels, plat: 3, dw: 9, wall: t === 1 ? 'wood' : 'plaster', pil: 'brn', lanterns: t > 1 ? 2 : 0, lit: t > 1, fancy: t === 3 }));
  }
  for (let t = 1; t <= 3; t++) { // 宝库：石墙金门
    const levels = t < 3 ? [{ ww: 40, wh: 19, rh: 14 + t * 2, ov: 7 }] : [{ ww: 42, wh: 19, rh: 12, ov: 7 }, { ww: 26, wh: 9, rh: 13, ov: 6 }];
    const p = pavilion(64, 96, { levels, plat: 4 + t, dw: 12, door: 'gold', wall: 'stone', pil: t > 1 ? 'gol' : 'brn', noWin: 1, orb: t === 3, fancy: t > 1 }), im = p.im;
    if (t > 1) for (const x of [6, 52]) { im.rect(x, p.base - 6, 7, 6, 'brn2'); im.rect(x, p.base - 6, 7, 2, 'gol3'); im.rect(x + 3, p.base - 4, 1, 2, 'gol5'); if (t === 3) { im.rect(x + 1, p.base - 8, 5, 2, 'gol4'); im.set(x + 2, p.base - 9, 'gol5'); } }
    done(`bld_vault_${t}`, p);
  }
  for (let t = 1; t <= 3; t++) { // 演武场：石台 + 太极 + 角旗
    const im = new Img(96, 64), lights = [], fx = [];
    im.rect(4, 14, 88, 37, 'jad1'); for (let y = 14; y < 51; y++) for (let x = 4; x < 92; x++) if ((x - 4) % 11 === 0 || (y - 14) % 9 === 0) im.set(x, y, 'gry3');
    im.rect(4, 14, 88, 2, t === 3 ? 'gol3' : 'jad3'); im.rect(4, 49, 88, 2, t === 3 ? 'gol3' : 'jad2'); im.rect(4, 14, 2, 37, t === 3 ? 'gol4' : 'jad3'); im.rect(90, 14, 2, 37, t === 3 ? 'gol2' : 'jad0');
    if (t > 1) { im.rect(10, 19, 76, 27, 'red2'); im.rect(12, 21, 72, 23, 'red3'); im.rect(10, 19, 76, 1, 'gol3'); im.rect(10, 45, 76, 1, 'gol2'); }
    const rr = t === 3 ? 12 : 10;
    im.ellipse(48, 32, rr, rr * 0.72, (x, y) => (x < 48 ? 'jad4' : 'ink3')); im.ellipse(48, 32 - rr * 0.36, rr / 2, rr * 0.36, 'jad4'); im.ellipse(48, 32 + rr * 0.36, rr / 2, rr * 0.36, 'ink3');
    im.rect(47, Math.round(32 - rr * 0.36), 2, 2, 'ink3'); im.rect(47, Math.round(32 + rr * 0.36) - 1, 2, 2, 'jad4');
    if (t === 3) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; im.set(48 + Math.cos(a) * (rr + 2), 32 + Math.sin(a) * (rr + 2) * 0.72, 'gol4'); }
    im.rect(4, 51, 88, 9, 'gry3'); im.rect(4, 51, 88, 1, 'gry2'); im.rect(4, 59, 88, 1, 'gry1'); for (let x = 12; x < 90; x += 12) im.rect(x, 53, 1, 6, 'gry2'); im.rect(40, 52, 16, 8, 'jad2'); for (let j = 53; j < 60; j += 2) im.rect(40, j, 16, 1, 'gry2');
    for (const [x, y] of [[6, 14], [87, 14], [6, 50], [87, 50]]) { im.rect(x, y - 12, 2, 13, 'brn2'); im.rect(x, y - 12, 1, 13, 'brn3'); im.poly([[x + 2, y - 12], [x + 9, y - 9], [x + 2, y - 6]], M1[2]); im.line(x + 2, y - 12, x + 8, y - 10, M1[3]); im.set(x, y - 13, 'gol4'); }
    if (t > 1) { im.ellipse(20, 12, 5, 6, 'red3'); im.ellipse(20, 12, 3, 4, 'sk3'); im.rect(15, 17, 11, 2, 'brn2'); im.rect(70, 6, 1, 12, 'brn4'); im.rect(74, 5, 2, 13, 'jad3'); im.rect(78, 6, 1, 12, 'brn3'); im.rect(68, 12, 13, 1, 'brn2'); im.set(70, 5, 'jad4'); im.set(78, 5, 'gry4'); }
    if (t === 3) { brazier(im, 16, 51, lights, fx); brazier(im, 80, 51, lights, fx); }
    outline(im, 'ink0'); under(im, 48, 60, 46, 2.4);
    add(`bld_arena_${t}`, im, { foot: [3, 2], rc: 1, lights, fx });
  }
  const fenceRect = (im, x0, y0, x1, y1, c = ['brn4', 'brn3', 'brn1']) => {
    im.rect(x0, y0, x1 - x0 + 1, 2, c[1]); im.rect(x0, y0, x1 - x0 + 1, 1, c[0]); im.rect(x0, y1 - 5, x1 - x0 + 1, 2, c[1]); im.rect(x0, y1 - 5, x1 - x0 + 1, 1, c[0]);
    for (let x = x0; x <= x1; x += 8) { im.rect(x, y0 - 4, 2, 7, c[1]); im.set(x, y0 - 4, c[0]); im.rect(x, y1 - 9, 2, 10, c[1]); im.rect(x, y1 - 9, 1, 10, c[0]); im.set(x + 1, y1, c[2]); }
    for (let y = y0; y < y1 - 6; y += 8) { im.rect(x0, y, 2, 6, c[1]); im.rect(x1 - 1, y, 2, 6, c[1]); }
  };
  for (let t = 1; t <= 3; t++) { // 灵药园
    const im = new Img(96, 64), lights = [];
    im.rect(5, 12, 86, 45, 'brn1'); for (let y = 14; y < 56; y += 7) { im.rect(7, y, 82, 1, 'ink3'); im.rect(7, y + 1, 82, 1, 'brn2'); }
    for (let y = 17, k = 0; y < 54; y += 7) for (let x = 10; x < 88; x += t === 1 ? 10 : 6, k++) {
      if (t === 3 && x > 38 && x < 58 && y > 20 && y < 46) continue;
      im.set(x, y, 'grn3'); im.set(x - 1, y - 1, 'grn4'); im.set(x + 1, y - 1, 'grn4'); im.set(x, y + 1, 'grn1');
      if (t > 1) { im.set(x - 2, y, 'grn2'); im.set(x + 2, y, 'grn2'); im.set(x, y - 2, ['tea5', 'gol4', 'pur4', 'red5'][k % 4]); }
      if (t === 3 && k % 3 === 0) { im.set(x, y - 3, 'tea5'); im.set(x, y - 2, '#ffffff'); }
    }
    if (t === 3) { im.rect(46, 30, 4, 14, 'brn2'); im.rect(46, 30, 1, 14, 'brn3'); for (const [x, y, r] of [[48, 22, 9], [41, 27, 6], [55, 27, 6]]) im.circle(x, y, r, sphereShade(x, y, r, R.tea, 2)); for (const [x, y] of [[44, 20], [52, 24], [48, 28], [40, 28], [56, 22]]) { im.set(x, y, 'gol5'); im.set(x, y + 1, 'gol3'); } lights.push([48, 24, 30]); }
    fenceRect(im, 3, 9, 92, 60);
    outline(im, 'ink0'); if (t > 1) for (let k = 0; k < 4 * t; k++) lights.push([14 + (k * 23) % 70, 18 + (k * 13) % 34, 10]);
    under(im, 48, 60, 46, 2);
    add(`bld_garden_${t}`, im, { foot: [3, 2], lights });
  }
  for (let t = 1; t <= 3; t++) { // 灵兽园
    const im = new Img(96, 64), lights = [], post = t === 3 ? ['gry5', 'gry3', 'gry1'] : undefined;
    im.rect(5, 12, 86, 45, 'grn2'); for (let k = 0; k < 40; k++) { const x = 7 + (k * 37) % 82, y = 14 + (k * 23) % 40; im.set(x, y, k % 3 ? 'grn3' : 'grn1'); im.set(x, y - 1, 'grn3'); }
    im.ellipse(70, 44, 12, 5, 'brn3'); im.ellipse(69, 43, 9, 3, 'brn4');
    // 兽舍
    im.rect(10, 22, 24, 14, 'brn3'); for (let x = 13; x < 34; x += 4) im.rect(x, 22, 1, 14, 'brn2'); im.rect(18, 27, 8, 9, 'ink1'); im.rect(18, 27, 8, 1, 'brn1');
    roof(im, 22, 8, 22, 6, 16, { lift: 2 });
    const wolf = (x, y, c1, c2, eye) => { im.ellipse(x, y, 7, 4, c1); im.ellipse(x - 1, y - 1, 5, 2, c2); im.circle(x + 7, y - 3, 3.4, c1); im.poly([[x + 5, y - 6], [x + 6, y - 9], [x + 8, y - 6]], c1); im.poly([[x + 8, y - 6], [x + 10, y - 9], [x + 10, y - 5]], c1); im.rect(x + 9, y - 2, 3, 2, c2); im.set(x + 8, y - 4, eye); im.rect(x - 5, y + 3, 2, 4, c1); im.rect(x + 3, y + 3, 2, 4, c1); im.line(x - 7, y - 1, x - 10, y - 5, c1, 2); };
    wolf(56, 30, 'gry3', 'gry4', 'gol5');
    if (t > 1) { im.ellipse(74, 24, 5, 4, 'jad4'); im.line(77, 22, 80, 13, 'jad4', 2); im.rect(79, 11, 3, 2, 'jad3'); im.set(82, 12, 'gol3'); im.set(80, 11, 'red4'); im.rect(72, 28, 1, 7, 'ink3'); im.rect(76, 28, 1, 7, 'ink3'); im.poly([[68, 22], [63, 26], [70, 26]], 'ink3'); }
    if (t === 3) { wolf(40, 48, 'tea2', 'tea3', 'tea5'); im.set(47, 44, '#ffffff'); lights.push([44, 46, 22]); im.rect(80, 40, 4, 4, 'tea4'); im.set(81, 41, 'tea5'); lights.push([82, 42, 14]); }
    fenceRect(im, 3, 9, 92, 60, post);
    outline(im, 'ink0'); under(im, 48, 60, 46, 2);
    add(`bld_beast_${t}`, im, { foot: [3, 2], rc: 1, lights });
  }
  for (let t = 1; t <= 3; t++) { // 聚灵阵：阵环 + 灵晶
    const im = new Img(64, 64), lights = [], cx = 31.5, cy = 36.5, c = t === 1 ? 'tea3' : 'tea4', c2 = t === 3 ? 'tea5' : 'tea4';
    im.ellipse(cx, cy, 29, 20, 'gry2'); im.ellipse(cx, cy - 1, 29, 19.4, 'gry3'); im.ellipse(cx, cy - 1, 26, 17, 'ink4');
    im.each((x, y) => { const dx = x - cx, dy = (y - cy + 1) * 1.5, d = Math.hypot(dx, dy); if (Math.abs(d - 24) < 0.9 || Math.abs(d - 20) < 0.6 || Math.abs(d - 9) < 0.7) im.set(x, y, c); else if (d < 20 && d > 9 && Math.abs(((Math.atan2(dy, dx) / Math.PI * 4 + 8.5) % 1) - 0.5) < 0.07) im.set(x, y, 'tea2'); });
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 - Math.PI / 2, b = a + Math.PI * 2 / 3; im.line(cx + Math.cos(a) * 8, cy - 1 + Math.sin(a) * 8 / 1.5, cx + Math.cos(b) * 8, cy - 1 + Math.sin(b) * 8 / 1.5, c2); }
    const pts = t === 1 ? [[8, 38], [56, 38]] : [[8, 38], [56, 38], [20, 26], [44, 26], [20, 52], [44, 52]].slice(0, t === 2 ? 4 : 6);
    for (const [x, y] of pts) { miniCrystal(im, x, y, t === 3 ? 14 : 10, R.tea); lights.push([x, y - 6, 14]); }
    if (t > 1) { im.rect(30, 33, 4, 4, 'tea4'); im.rect(31, 34, 2, 2, '#ffffff'); lights.push([32, 35, 20]); }
    if (t === 3) { im.poly([[32, 8], [37, 20], [32, 30], [27, 20]], 'tea4'); im.poly([[32, 8], [32, 30], [27, 20]], 'tea5'); im.set(30, 16, '#ffffff'); lights.push([32, 20, 30]); }
    outline(im, 'ink0'); if (t === 3) glow(im, 32, 20, 12, '#7fe0d0', 50);
    add(`bld_qi_${t}`, im, { foot: [2, 2], lights });
  }
  for (let t = 1; t <= 3; t++) { // 护宗大阵：阵眼石碑
    const im = new Img(64, 96), lights = [], h = 34 + t * 12, top = 86 - h;
    im.rect(14, 84, 36, 8, 'gry3'); im.rect(14, 84, 36, 2, 'gry5'); im.rect(14, 90, 36, 2, 'gry2'); im.rect(20, 78, 24, 6, 'gry3'); im.rect(20, 78, 24, 1, 'gry5');
    im.poly([[24, 78], [26, top], [38, top], [40, 78]], 'gry2'); im.poly([[24, 78], [26, top], [30, top], [29, 78]], 'gry4'); im.poly([[36, 78], [35, top], [38, top], [40, 78]], 'gry1');
    for (let y = top + 6; y < 74; y += 8) { im.rect(31, y, 3, 1, 'tea4'); im.set(32, y + 1, 'tea5'); im.set(31, y + 2, 'tea4'); im.set(33, y + 2, 'tea4'); im.rect(31, y + 3, 3, 1, 'tea3'); lights.push([32, y + 2, 9]); }
    im.poly([[25, top], [32, top - 8], [39, top]], t === 3 ? 'gol3' : 'gry3'); im.poly([[25, top], [32, top - 8], [32, top]], t === 3 ? 'gol4' : 'gry4');
    outline(im, 'ink0');
    const ring = (cy, rx, col) => { for (let a = 0; a < 80; a++) { const an = a / 80 * Math.PI * 2, x = Math.round(32 + Math.cos(an) * rx), y = Math.round(cy + Math.sin(an) * rx * 0.28); if (Math.sin(an) > -0.15 || !im.a(x, y)) im.set(x, y, col); } };
    if (t > 1) ring(top + 14, 15, 'tea4'); if (t === 3) { ring(top + 30, 19, 'tea3'); im.rect(31, top - 14, 3, 3, 'tea5'); im.set(32, top - 15, '#ffffff'); glow(im, 32, top - 12, 7, '#7fe0d0', 60); lights.push([32, top - 12, 26]); }
    under(im, 32, 92, 20, 2.4);
    add(`bld_ward_${t}`, im, { lights });
  }
  const mound = (im, cx, cy, rx, ry, ramp) => { im.ellipse(cx, cy, rx, ry, (x, y) => (y > cy + 2 ? null : sphereShade(cx, cy, Math.max(rx, ry), ramp, 2, -0.6, -0.7, 3)(x, y))); };
  for (let t = 1; t <= 3; t++) { // 矿洞口
    const im = new Img(64, 64), lights = [], rk = ['ink4', 'gry1', 'gry2', 'gry3', 'gry4', 'gry5'];
    mound(im, 32, 58, 30, 50, rk); im.rect(2, 56, 60, 5, 'gry1');
    for (let k = 0; k < 10; k++) { const x = 8 + (k * 17) % 48, y = 16 + (k * 11) % 26; if (im.a(x, y)) { im.line(x, y, x + 3, y + 4, 'ink3'); im.set(x - 1, y, 'gry3'); } }
    im.rect(22, 30, 20, 30, 'ink0'); im.ellipse(32, 31, 10, 6, 'ink0'); im.rect(25, 46, 14, 14, 'ink1');
    const fr = t === 3 ? ['gol4', 'gol3', 'gol1'] : ['brn4', 'brn3', 'brn1'];
    im.rect(19, 28, 4, 32, fr[1]); im.rect(19, 28, 1, 32, fr[0]); im.rect(41, 28, 4, 32, fr[1]); im.rect(44, 28, 1, 32, fr[2]); im.rect(17, 24, 30, 5, fr[1]); im.rect(17, 24, 30, 1, fr[0]); im.rect(17, 28, 30, 1, fr[2]);
    im.rect(27, 50, 1, 11, 'gry4'); im.rect(36, 50, 1, 11, 'gry4'); for (let y = 51; y < 61; y += 3) im.rect(26, y, 12, 1, 'brn2');
    im.rect(15, 32, 1, 3, 'ink2'); im.rect(13, 35, 5, 6, 'gol3'); im.rect(14, 36, 3, 4, 'gol5'); lights.push([15, 38, 24]);
    if (t > 1) { im.poly([[46, 50], [62, 50], [60, 58], [48, 58]], 'gry2'); im.rect(46, 50, 17, 2, 'gry4'); im.poly([[48, 50], [51, 46], [55, 48], [58, 45], [61, 50]], 'ink4'); im.rect(51, 47, 2, 2, 'tea4'); im.rect(57, 46, 2, 2, 'tea5'); im.circle(50, 59, 2, 'ink3'); im.circle(59, 59, 2, 'ink3'); lights.push([55, 47, 12]); }
    if (t === 3) { miniCrystal(im, 10, 30, 12, R.tea); miniCrystal(im, 52, 22, 14, R.tea); miniCrystal(im, 30, 14, 10, R.pur); lights.push([10, 24, 14], [52, 15, 14], [30, 9, 12]); }
    outline(im, 'ink0'); under(im, 32, 61, 30, 2);
    add(`bld_mine_${t}`, im, { lights });
  }
  { // 洞府：崖壁圆门
    const im = new Img(64, 64), lights = [], rk = ['ink3', 'gry1', 'gry2', 'gry3', 'gry4', 'gry5'];
    mound(im, 32, 58, 30, 52, rk); im.rect(2, 56, 60, 5, 'gry2');
    for (let k = 0; k < 9; k++) { const x = 8 + (k * 19) % 48, y = 14 + (k * 13) % 24; if (im.a(x, y)) { im.line(x, y, x + 2, y + 5, 'gry1'); im.set(x - 1, y, 'gry4'); } }
    im.circle(32, 44, 14, 'jad1'); im.circle(32, 44, 13, 'jad2'); im.circle(32, 44, 11, 'brn2'); im.rect(18, 56, 29, 5, 'gry3'); im.rect(18, 56, 29, 1, 'gry5');
    im.each((x, y) => { if (Math.hypot(x - 32, y - 44) < 11) im.set(x, y, x === 32 ? 'ink1' : (x % 4 === 0 ? 'brn1' : x < 32 ? 'brn3' : 'brn2')); });
    im.circle(28, 45, 1.6, 'gol3'); im.circle(36, 45, 1.6, 'gol3'); im.rect(27, 26, 11, 3, 'ink3'); for (let k = 0; k < 3; k++) im.rect(28 + k * 3, 27, 2, 1, 'tea4');
    roof(im, 32, 16, 25, 8, 19, { lift: 2 });
    for (const [x, y] of [[6, 50], [54, 48], [12, 36], [50, 30]]) { im.set(x, y, 'grn2'); im.set(x + 1, y, 'grn3'); im.set(x, y + 1, 'grn1'); }
    im.rect(51, 38, 1, 3, 'ink2'); im.rect(49, 41, 5, 6, 'gol3'); im.rect(50, 42, 3, 4, 'gol5'); lights.push([51, 44, 24], [32, 27, 10]);
    outline(im, 'ink0'); under(im, 32, 61, 30, 2);
    add('bld_cave', im, { rc: 1, lights, def: ['#2f6f72', '#c9a961'] });
  }
  { // 陵墓入口
    const im = new Img(96, 96), lights = [];
    mound(im, 48, 90, 46, 70, ['grn0', 'grn1', 'grn2', 'grn2', 'grn3', 'grn3']); im.rect(3, 86, 90, 6, 'brn2');
    for (let k = 0; k < 26; k++) { const x = 8 + (k * 29) % 80, y = 30 + (k * 17) % 50; if (im.a(x, y) && im.a(x, y - 3)) { im.set(x, y, 'grn1'); im.set(x, y - 1, 'grn3'); } }
    im.rect(28, 48, 40, 44, 'gry3'); for (let y = 48; y < 92; y += 6) for (let x = 28; x < 68; x++) { im.set(x, y, 'gry1'); if ((x + (y / 6 & 1) * 5) % 10 === 0) im.rect(x, y, 1, 6, 'gry2'); }
    im.rect(28, 48, 2, 44, 'gry4'); im.rect(66, 48, 2, 44, 'gry1'); im.rect(24, 42, 48, 7, 'gry2'); im.rect(24, 42, 48, 2, 'gry4'); im.rect(22, 40, 52, 2, 'gry3');
    im.rect(38, 58, 20, 34, 'ink0'); im.rect(36, 56, 24, 3, 'gry4'); im.rect(36, 58, 2, 34, 'gry4'); im.rect(58, 58, 2, 34, 'gry1');
    im.rect(40, 82, 16, 10, 'tea0'); im.rect(43, 86, 10, 6, 'tea1'); im.rect(46, 89, 4, 3, 'tea3');
    for (let k = 0; k < 3; k++) { im.rect(41 + k * 5, 45, 3, 2, 'ink3'); im.set(42 + k * 5, 45, 'tea4'); }
    for (const x of [14, 76]) { im.rect(x, 68, 7, 22, 'gry3'); im.rect(x, 68, 2, 22, 'gry4'); im.ellipse(x + 3, 68, 3.5, 3, 'gry3'); im.rect(x - 1, 88, 9, 3, 'gry2'); for (let y = 72; y < 86; y += 4) im.rect(x + 3, y, 2, 2, 'ink3'); }
    im.rect(34, 90, 28, 2, 'jad1');
    outline(im, 'ink0'); glow(im, 48, 90, 6, '#7fe0d0', 50); lights.push([48, 86, 26]); under(im, 48, 92, 46, 2.4);
    add('bld_tomb', im, { foot: [3, 2], lights });
  }
  { // 残破神祠
    const im = new Img(64, 64), lights = [];
    im.rect(6, 54, 52, 6, 'gry3'); im.rect(6, 54, 52, 1, 'gry5'); im.rect(6, 59, 52, 1, 'gry1'); for (let x = 12; x < 58; x += 9) im.rect(x, 55, 1, 5, 'gry2');
    im.poly([[8, 54], [8, 22], [13, 18], [16, 26], [20, 24], [20, 54]], 'jad1'); im.rect(8, 24, 2, 30, 'jad2'); im.line(12, 28, 16, 40, 'gry2'); im.line(16, 40, 14, 50, 'gry2');
    im.poly([[46, 54], [46, 38], [50, 34], [54, 40], [56, 54]], 'jad1'); im.rect(46, 40, 2, 14, 'jad2'); im.rect(21, 44, 25, 10, 'jad0'); im.rect(21, 44, 25, 1, 'jad1');
    im.poly([[4, 22], [22, 8], [38, 14], [30, 26], [10, 30]], GREY[2]); im.poly([[4, 22], [22, 8], [24, 11], [8, 25]], GREY[3]); for (let k = 0; k < 5; k++) im.line(8 + k * 5, 26 - k * 1, 14 + k * 5, 12 + k, GREY[1]); im.line(4, 23, 10, 30, GREY2[3]);
    im.rect(26, 40, 14, 14, 'gry2'); im.rect(25, 38, 16, 3, 'gry4'); im.rect(30, 44, 6, 6, 'ink3'); im.rect(31, 45, 4, 1, 'tea4'); im.rect(32, 46, 2, 3, 'tea5'); im.rect(31, 49, 4, 1, 'tea3'); lights.push([33, 47, 16]);
    im.rect(40, 50, 6, 4, 'jad0'); im.set(40, 50, 'jad2'); im.rect(2, 57, 5, 3, 'jad0'); for (const [x, y] of [[9, 52], [22, 43], [48, 37], [36, 53]]) { im.set(x, y, 'grn2'); im.set(x + 1, y, 'grn3'); im.set(x + 1, y + 1, 'grn1'); }
    outline(im, 'ink0'); under(im, 32, 60, 30, 2.4);
    add('bld_shrine_ruin', im, { lights });
  }
  { // 飞升台：玉台 + 四柱 + 接引仙光
    const im = new Img(128, 96), lights = [];
    im.poly([[10, 62], [28, 48], [100, 48], [118, 62], [118, 80], [100, 90], [28, 90], [10, 80]], 'jad1'); im.poly([[10, 62], [28, 48], [100, 48], [118, 62], [100, 76], [28, 76]], 'jad3');
    im.poly([[14, 62], [30, 50], [98, 50], [114, 62], [98, 73], [30, 73]], 'jad4'); for (let x = 24; x < 110; x += 12) im.line(x, 76, x, 89, 'jad0'); im.line(10, 62, 28, 76, 'gol3'); im.line(28, 76, 100, 76, 'gol3'); im.line(100, 76, 118, 62, 'gol2'); im.line(28, 48, 100, 48, 'gol4');
    im.each((x, y) => { const dx = x - 63.5, dy = (y - 61.5) * 2.2, d = Math.hypot(dx, dy); if (d < 30 && (Math.abs(d - 22) < 1 || Math.abs(d - 12) < 0.8)) im.set(x, y, 'gol3'); else if (d < 22 && d > 12 && Math.abs(((Math.atan2(dy, dx) / Math.PI * 4 + 8.5) % 1) - 0.5) < 0.08) im.set(x, y, 'gol4'); else if (d < 5) im.set(x, y, 'gol5'); });
    im.rect(52, 76, 24, 16, 'jad2'); for (let j = 77; j < 92; j += 3) im.rect(52, j, 24, 1, 'gry3'); im.rect(51, 76, 1, 16, 'jad4'); im.rect(76, 76, 1, 16, 'jad0');
    const pil = (x, y, h) => { im.rect(x, y - h, 6, h, 'jad3'); im.rect(x, y - h, 2, h, 'jad4'); im.rect(x + 4, y - h, 2, h, 'jad1'); im.rect(x - 1, y - h - 3, 8, 3, 'gol3'); im.rect(x - 1, y - h - 3, 8, 1, 'gol5'); im.rect(x + 1, y - h - 7, 4, 4, 'gol4'); im.set(x + 2, y - h - 8, 'gol5'); im.rect(x - 1, y - 2, 8, 2, 'jad1'); lights.push([x + 3, y - h - 5, 16]); };
    pil(27, 54, 30); pil(95, 54, 30); pil(13, 80, 34); pil(109, 80, 34);
    outline(im, 'ink0');
    for (let y = 0; y < 60; y++) for (let x = 54; x < 74; x++) if (!im.a(x, y)) im.set(x, y, x > 58 && x < 69 ? [255, 246, 216, 120] : [243, 220, 154, 60]);
    lights.push([64, 60, 40], [64, 30, 30]); under(im, 64, 91, 56, 2.6);
    add('bld_ascend', im, { foot: [4, 2], lights, fx: [['beam', 64, 58]] });
  }
  { // 传送阵：石拱门 + 光涡（3 帧）
    const sheet = new Img(192, 96), lights = [[32, 54, 36]];
    for (let f = 0; f < 3; f++) {
      const im = new Img(64, 96);
      im.ellipse(32, 86, 29, 8, 'gry2'); im.ellipse(32, 84, 29, 8, 'gry3'); im.ellipse(32, 83, 26, 6.4, 'gry4');
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + f * 0.17; im.set(32 + Math.cos(a) * 22, 83 + Math.sin(a) * 5, 'tea4'); }
      im.each((x, y) => {
        const dx = x - 32, dy = y - 36, d = Math.hypot(dx, dy);
        const inside = (y >= 36 && x >= 18 && x <= 45 && y <= 80) || (y < 36 && d <= 14);
        const frame = (y >= 36 && y <= 82 && ((x >= 11 && x <= 17) || (x >= 46 && x <= 52))) || (y < 36 && d > 14 && d <= 21);
        if (frame) im.set(x, y, x < 14 || (y < 36 && dx < -6) ? 'jad4' : x > 49 || (y < 36 && dx > 8) ? 'jad1' : 'jad2');
        else if (inside) {
          const ex = x - 32, ey = (y - 54) * 0.75, dd = Math.hypot(ex, ey), v = ((Math.atan2(ey, ex) / (Math.PI * 2) * 3 + dd * 0.11 - f / 3) % 1 + 2) % 1;
          im.set(x, y, dd < 3 ? '#ffffff' : dd < 6 ? 'tea5' : v < 0.3 ? 'tea5' : v < 0.6 ? 'tea4' : v < 0.85 ? 'tea3' : 'blu3');
        }
      });
      for (const x of [11, 46]) for (let y = 42; y < 78; y += 9) { im.rect(x + 2, y, 3, 1, 'tea4'); im.set(x + 3, y + 1, f === (y % 3) ? 'tea5' : 'tea3'); im.rect(x + 2, y + 2, 3, 1, 'tea4'); }
      im.rect(9, 78, 11, 5, 'jad1'); im.rect(44, 78, 11, 5, 'jad1'); im.rect(9, 78, 11, 1, 'jad3'); im.rect(44, 78, 11, 1, 'jad3');
      im.rect(28, 12, 9, 6, 'gol3'); im.rect(28, 12, 9, 1, 'gol5'); im.rect(31, 14, 3, 2, 'tea5'); roof(im, 32, 5, 12, 6, 26, { ramp: GREY, trim: ['gol0', 'gol1', 'gol2', 'gol3', 'gol4'], lift: 3 });
      outline(im, 'ink0'); under(im, 32, 91, 28, 2.4);
      for (let y = 0; y < 96; y++) for (let x = 0; x < 64; x++) { const c = im.get(x, y); if (c[3]) sheet.set(f * 64 + x, y, c); }
    }
    add('bld_portal', sheet, { foot: [2, 1], frameW: 64, frameH: 96, frames: 3, lights });
  }
  void rng; void bayer; void fin;
  return L;
}
