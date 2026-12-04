// 场景 300×200、全屏背景 240×360、世界地图 200×260
import { Img, R, P, hex, outline, sphereShade, dith, bayer, rng, noise2, lerp } from './lib.mjs';
import { LOCS } from '../../src/data.ts';
// 地点附近抬升为陆地，保证游戏中的地点不落在海里（地点坐标 0–100 × 0–130，地图 ×2）
const landBump = (tier, x, y) => LOCS.filter(l => l.tier === tier).reduce((s, l) => s + Math.exp(-((x - l.x * 2) ** 2 + (y - l.y * 2) ** 2) / 900) * 0.35, 0);

// ---------- 通用构件 ----------
const sky = (g, ramp, y0 = 0, y1 = g.h, rev = false) => { for (let y = y0; y < y1; y++) for (let x = 0; x < g.w; x++) { const t = (y - y0) / (y1 - y0); g.set(x, y, dith(ramp, rev ? 1 - t : t, x, y)); } };
const stars = (g, n, maxY, seed = 1, cols = ['jad3', 'jad4', 'gol4', 'tea5']) => { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * g.w, y = r() * maxY, c = cols[Math.floor(r() * cols.length)]; g.set(x, y, c); if (r() < 0.08) { g.set(x - 1, y, c); g.set(x + 1, y, c); g.set(x, y - 1, c); g.set(x, y + 1, c); } } };
const orb = (g, cx, cy, r, ramp, halo) => { if (halo) g.circle(cx, cy, r * 2.2, (x, y) => { const d = Math.hypot(x - cx, y - cy) / (r * 2.2); return bayer(x, y) < (1 - d) * 0.5 ? halo : g.get(x, y); }); g.circle(cx, cy, r, (x, y) => dith(ramp, 1 - Math.hypot(x - cx + r * 0.3, y - cy + r * 0.3) / (r * 1.6), x, y)); };
/** 山脊：在 baseY 附近起伏，fill 可以是颜色或 (x,y,top)=>颜色 */
function ridge(g, baseY, amp, seed, fill, { freq = 0.02, sharp = 0.5, x0 = 0, x1 = g.w } = {}) {
  const n = noise2(seed);
  for (let x = x0; x < x1; x++) { const v = n(x * freq, seed * 0.13, 4); const s = Math.abs(v - 0.5) * 2; const top = Math.round(baseY - amp * lerp(v, 1 - s, sharp));
    for (let y = Math.max(0, top); y < g.h; y++) g.set(x, y, typeof fill === 'function' ? fill(x, y, top) : fill); }
}
const peak = (g, x, y, w, h, ramp, snow) => { g.poly([[x - w, y + h], [x, y], [x + w, y + h]], (px, py) => { const lit = px < x + (py - y) * 0.15; const t = lit ? 0.75 : 0.35; let c = dith(ramp, t - (py - y) / h * 0.3, px, py); if (snow && py < y + h * 0.18 + ((px * 7) % 4)) c = lit ? 'jad4' : 'jad2'; return c; }); };
const cloud = (g, cx, cy, w, c1, c2, seed = 1) => { const r = rng(seed); for (let i = 0; i < 7; i++) { const x = cx + (r() - 0.5) * w, y = cy + (r() - 0.5) * w * 0.12, rr = w * (0.1 + r() * 0.12); g.ellipse(x, y, rr * 1.6, rr * 0.7, c1); g.ellipse(x - 1, y + rr * 0.35, rr * 1.4, rr * 0.35, c2); } };
const MN = noise2(909);
const mist = (g, y, h, c, dens = 0.35) => { for (let yy = y; yy < y + h; yy++) for (let x = 0; x < g.w; x++) { const t = 1 - Math.abs(yy - y - h / 2) / (h / 2); const v = MN(x * 0.035, yy * 0.11, 3) * t * (0.9 + dens); if (v > 0.5 || (v > 0.42 && bayer(x, yy) < (v - 0.42) * 10)) g.set(x, yy, c); } };
const bolt = (g, x, y, len, c, c2, seed, branch = true) => { const r = rng(seed); let px = x, py = y; for (let i = 0; i < len; i++) { const nx = px + (r() - 0.5) * 8, ny = py + 3 + r() * 4; g.line(px, py, nx, ny, c2, 3); g.line(px, py, nx, ny, c, 1); if (branch && r() < 0.18) bolt(g, nx, ny, 4 + r() * 4, c, c2, seed + i * 7, false); px = nx; py = ny; } };
const tree = (g, x, y, h, c1, c2, trunk = 'brn1') => { g.rect(x - 1, y - h * 0.3, 2, h * 0.3, trunk); for (let k = 0; k < 4; k++) { const w = h * (0.32 - k * 0.06), yy = y - h * 0.25 - k * h * 0.2; g.poly([[x - w, yy], [x, yy - h * 0.32], [x + w, yy]], (px, py) => px < x ? c2 : c1); } };
const deadTree = (g, x, y, h, c, seed) => { const r = rng(seed); const br = (x0, y0, a, l, d) => { if (d > 4 || l < 2) return; const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; g.line(x0, y0, x1, y1, c, d < 2 ? 2 : 1); br(x1, y1, a - 0.5 - r() * 0.3, l * 0.7, d + 1); br(x1, y1, a + 0.4 + r() * 0.3, l * 0.65, d + 1); }; br(x, y, -Math.PI / 2, h * 0.45, 0); };
const house = (g, x, y, w, h, wall, roof, lit) => { g.rect(x, y - h, w, h, wall); g.poly([[x - 4, y - h], [x + w / 2, y - h - h * 0.8], [x + w + 4, y - h]], roof); g.line(x - 4, y - h, x + w + 4, y - h, 'ink0'); if (lit) g.rect(x + w / 2 - 2, y - h * 0.6, 4, 4, lit); g.rect(x + w * 0.2, y - h * 0.5, 3, h * 0.5, 'ink0'); };
const pagoda = (g, x, y, w, tiers, wall, roof, lit) => { let cy = y; for (let i = 0; i < tiers; i++) { const ww = w - i * w * 0.16, h = 12 - i; g.rect(x - ww / 2, cy - h, ww, h, wall); for (let k = 0; k < ww - 4; k += 6) if (lit) g.rect(x - ww / 2 + 3 + k, cy - h + 3, 2, 4, lit); cy -= h; g.poly([[x - ww / 2 - 7, cy + 1], [x - ww / 2 - 3, cy - 4], [x + ww / 2 + 3, cy - 4], [x + ww / 2 + 7, cy + 1]], roof); g.set(x - ww / 2 - 8, cy, roof); g.set(x + ww / 2 + 8, cy, roof); cy -= 4; } g.line(x, cy, x, cy - 6, 'gol3'); };
const lantern = (g, x, y, c = 'red4') => { g.rect(x - 1, y, 3, 4, c); g.set(x, y - 1, 'ink0'); g.set(x, y + 4, 'gol3'); if (bayer(x, y) > 0.3) { g.set(x - 2, y + 1, 'red2'); g.set(x + 2, y + 2, 'red2'); } };
const ground = (g, y, ramp, seed = 3) => { const n = noise2(seed); for (let yy = y; yy < g.h; yy++) for (let x = 0; x < g.w; x++) g.set(x, yy, dith(ramp, 0.6 - (yy - y) / (g.h - y) * 0.6 + (n(x * 0.08, yy * 0.15, 2) - 0.5) * 0.3, x, yy)); };

// ================= 场景 300×200 =================
const W = 300, H = 200;
const SC = {
  village: () => { const g = new Img(W, H); sky(g, ['pur1', 'pur2', 'red2', 'red3', 'gol3', 'gol4'], 0, 120); orb(g, 210, 92, 14, ['red4', 'gol4', 'gol5'], 'red4');
    ridge(g, 100, 40, 2, 'pur2'); ridge(g, 122, 26, 5, 'pur1'); mist(g, 112, 16, 'red3', 0.3); ground(g, 140, ['grn0', 'grn1', 'grn2', 'brn2']);
    for (let x = 0; x < W; x += 2) if (bayer(x, 150) < 0.3) g.line(x, 148, x + 6, 152, 'grn2');
    house(g, 18, 156, 34, 18, 'brn2', 'brn1', 'gol4'); house(g, 66, 150, 26, 14, 'brn3', 'brn1', 'gol4'); house(g, 228, 156, 36, 18, 'brn2', 'brn1', 'gol4'); house(g, 270, 150, 22, 12, 'brn3', 'brn0');
    for (const [x, y] of [[40, 120], [244, 120]]) for (let i = 0; i < 14; i++) g.set(x + Math.sin(i / 2) * 3, y - i * 2, i % 2 ? 'jad1' : 'jad2');
    tree(g, 120, 152, 40, 'grn2', 'grn1'); tree(g, 196, 148, 30, 'grn2', 'grn1'); return g; },
  city: () => { const g = new Img(W, H); sky(g, ['ink1', 'blu0', 'blu1', 'blu2', 'pur2'], 0, 140); stars(g, 70, 90, 4); orb(g, 60, 36, 10, ['jad2', 'jad3', 'jad4'], 'blu3');
    ridge(g, 118, 22, 9, 'blu1');
    g.rect(0, 116, W, 44, 'ink3'); for (let x = 0; x < W; x += 10) g.rect(x, 110, 6, 6, 'ink3'); g.rect(0, 120, W, 1, 'ink4');
    pagoda(g, 150, 116, 64, 3, 'ink4', 'ink2', 'gol4'); for (const x of [30, 270]) pagoda(g, x, 116, 34, 2, 'ink4', 'ink2', 'gol3');
    for (let x = 6; x < W; x += 13) if (Math.abs(x - 150) > 40) g.rect(x, 128 + (x % 3) * 6, 3, 4, (x % 4) ? 'gol4' : 'red4');
    ground(g, 160, ['ink1', 'ink2', 'ink3', 'gry1']); for (const x of [40, 80, 220, 260]) { g.rect(x, 148, 1, 14, 'brn1'); lantern(g, x, 146); } return g; },
  forest: () => { const g = new Img(W, H); sky(g, ['grn0', 'tea0', 'tea1', 'grn1'], 0, 152); for (let i = 0; i < 30; i++) { const x = (i * 37) % W; tree(g, x, 120 + (i % 3) * 4, 50 + (i % 5) * 6, 'tea1', 'tea0', 'ink2'); }
    mist(g, 100, 40, 'tea3', 0.3); ground(g, 150, ['ink1', 'grn0', 'grn1', 'grn2']);
    for (const [x, h] of [[18, 170], [52, 140], [252, 160], [286, 180]]) { g.rect(x - 5, 0, 10, 160, 'ink2'); g.rect(x - 5, 0, 3, 160, 'grn1'); for (let y = 10; y < 150; y += 18) g.line(x - 5, y, x - 18, y - 8, 'ink2', 2); void h; }
    for (const [x, y] of [[90, 120], [120, 96], [200, 110], [230, 90], [170, 132], [70, 100]]) { g.set(x, y, 'grn5'); g.set(x + 1, y, 'grn4'); } return g; },
  mount: () => { const g = new Img(W, H); sky(g, ['ink1', 'blu0', 'blu1', 'tea1', 'tea2'], 0, 150); stars(g, 50, 70, 6); orb(g, 236, 38, 13, ['jad2', 'jad3', 'jad4'], 'tea3');
    peak(g, 40, 40, 50, 160, ['blu0', 'blu1', 'blu2', 'blu3', 'jad2'], true); peak(g, 262, 52, 46, 150, ['blu0', 'blu1', 'blu2', 'blu3', 'jad2'], true); peak(g, 96, 80, 30, 120, ['ink2', 'blu1', 'blu2'], false);
    for (let i = 0; i < 5; i++) cloud(g, 40 + i * 60, 148 + (i % 2) * 8, 80, 'jad2', 'jad1', i + 3); mist(g, 132, 30, 'jad3', 0.4); g.rect(0, 166, W, 34, 'jad1'); ground(g, 176, ['jad0', 'jad1', 'jad2']); return g; },
  cave: () => { const g = new Img(W, H); g.fill('ink1'); sky(g, ['ink0', 'ink1', 'tea0', 'tea1'], 30, 170);
    const n = noise2(12); g.each((x, y) => { const edge = Math.min(x, W - x) / 90 + (y > 20 ? 0 : 1) * 0; const v = n(x * 0.04, y * 0.04, 3); if (edge + v * 0.6 < 0.65 || y < 18 + v * 20) g.set(x, y, dith(['ink0', 'ink2', 'ink3', 'ink4'], v, x, y)); });
    for (let i = 0; i < 14; i++) { const x = 30 + i * 18 + (i % 3) * 4, l = 10 + (i * 7) % 22; g.poly([[x - 3, 18], [x + 3, 18], [x, 18 + l]], 'ink3'); g.set(x, 18 + l, 'tea4'); g.set(x, 17 + l, 'tea3'); }
    g.ellipse(150, 140, 60, 10, (x, y) => dith(['tea1', 'tea2', 'tea3', 'tea4'], 0.7 - Math.abs(x - 150) / 120, x, y)); mist(g, 120, 30, 'tea4', 0.25);
    ground(g, 160, ['ink1', 'ink2', 'ink3', 'gry1']); g.ellipse(52, 158, 18, 5, 'gry2'); g.ellipse(52, 155, 8, 3, 'red2');
    for (const [x, y] of [[20, 80], [276, 70], [40, 130], [262, 120], [100, 40], [210, 30]]) { g.poly([[x, y - 6], [x + 3, y], [x, y + 6], [x - 3, y]], 'tea3'); g.set(x, y - 2, 'tea5'); } return g; },
  sect: () => { const g = new Img(W, H); sky(g, ['blu1', 'blu2', 'tea2', 'gol2', 'gol3'], 0, 140); cloud(g, 70, 40, 90, 'jad2', 'jad1', 2); cloud(g, 240, 30, 70, 'jad2', 'jad1', 5);
    ridge(g, 96, 30, 21, 'blu1'); peak(g, 236, 60, 60, 140, ['ink2', 'ink3', 'blu1', 'blu2'], false); peak(g, 40, 80, 44, 120, ['ink2', 'ink3', 'blu1'], false);
    pagoda(g, 236, 96, 54, 4, 'red2', 'ink2', 'gol4'); pagoda(g, 44, 120, 38, 3, 'red2', 'ink2', 'gol4');
    for (let i = 0; i < 18; i++) g.rect(72 + i * 2, 160 - i * 3, 14, 2, i % 2 ? 'jad1' : 'jad2'); mist(g, 128, 26, 'jad3', 0.4);
    ground(g, 164, ['ink2', 'gry1', 'gry2', 'jad0']); for (const [x, y] of [[120, 40], [140, 30], [170, 50]]) { g.line(x - 4, y, x, y - 2, 'jad4'); g.line(x, y - 2, x + 4, y, 'jad4'); g.set(x, y - 1, 'red4'); } return g; },
  market: () => { const g = new Img(W, H); sky(g, ['ink1', 'pur0', 'pur1', 'red1'], 0, 130); stars(g, 40, 70, 8);
    g.rect(0, 92, W, 50, 'ink2'); for (let x = 0; x < W; x += 24) g.poly([[x - 4, 92], [x + 12, 80], [x + 28, 92]], 'ink3');
    for (let k = 0; k < 2; k++) for (let x = 0; x < W; x += 6) { const y = 74 + k * 18 + Math.sin(x / 48 * Math.PI) * 8; g.set(x, y, 'ink4'); if (x % 18 === 0) lantern(g, x, y + 1, (x / 18) % 3 ? 'red4' : 'gol4'); }
    for (const x of [10, 62, 226, 272]) { g.rect(x, 124, 34, 20, 'brn2'); g.poly([[x - 4, 124], [x + 17, 110], [x + 38, 124]], (x / 2) % 2 ? 'red2' : 'tea1'); g.rect(x + 3, 128, 28, 3, 'gol3'); for (let i = 0; i < 5; i++) g.circle(x + 6 + i * 6, 134, 1.5, ['tea3', 'red4', 'gol4', 'pur4', 'grn3'][i]); }
    ground(g, 150, ['ink1', 'brn0', 'brn1', 'brn2']); for (let x = 0; x < W; x++) if (bayer(x, 160) < 0.15) g.set(x, 150 + (x % 7), 'red2'); return g; },
  mine: () => { const g = new Img(W, H); sky(g, ['ink0', 'brn0', 'brn1', 'brn2'], 0, 130); ridge(g, 70, 30, 31, (x, y) => dith(['brn0', 'brn1', 'brn2'], 0.5 - (y - 40) / 200, x, y));
    g.ellipse(150, 120, 48, 52, 'ink0'); g.ellipse(150, 124, 40, 46, (x, y) => dith(['ink0', 'brn0', 'red1'], 0.6 - (124 - y) / 60, x, y)); g.rect(104, 70, 6, 90, 'brn2'); g.rect(190, 70, 6, 90, 'brn2'); g.rect(100, 68, 100, 6, 'brn3');
    for (const [x, y, s] of [[30, 90, 8], [60, 120, 6], [250, 100, 9], [280, 130, 6], [130, 40, 5], [214, 60, 7], [20, 150, 5]]) { g.poly([[x, y - s], [x + s * 0.6, y], [x, y + s * 0.6], [x - s * 0.6, y]], 'red4'); g.poly([[x, y - s], [x + s * 0.6, y], [x, y]], 'red5'); g.set(x - 1, y - s + 2, 'gol5'); }
    ground(g, 160, ['brn0', 'brn1', 'brn2', 'brn3']); g.line(110, 180, 300, 168, 'gry2'); g.line(110, 186, 300, 174, 'gry2'); for (let x = 116; x < 300; x += 10) g.line(x, 178 - (x - 110) * 0.06, x, 188 - (x - 110) * 0.06, 'brn2'); return g; },
  ruin: () => { const g = new Img(W, H); sky(g, ['pur0', 'pur1', 'pur2', 'gry2', 'gry3'], 0, 150); orb(g, 220, 44, 16, ['jad1', 'jad2', 'jad3'], 'pur3');
    ridge(g, 120, 30, 41, 'pur1'); mist(g, 118, 24, 'pur3', 0.3);
    const col = (x, top, w = 14) => { g.rect(x, top, w, 170 - top, (px, py) => dith(['gry1', 'gry2', 'gry3', 'gry4'], 0.75 - (px - x) / w * 0.7, px, py)); for (let y = top + 10; y < 170; y += 16) g.line(x, y, x + w - 1, y, 'gry1'); g.poly([[x, top], [x + w * 0.4, top - 6], [x + w * 0.7, top - 2], [x + w, top]], 'gry2'); };
    col(22, 50); col(60, 84); col(232, 64); col(268, 40, 16); g.rect(14, 46, 64, 6, 'gry3'); g.rect(14, 46, 64, 1, 'gry4');
    g.poly([[90, 166], [96, 156], [130, 160], [126, 170]], 'gry2'); ground(g, 166, ['ink2', 'gry1', 'gry2', 'pur1']);
    for (let x = 0; x < W; x += 3) if (bayer(x, 1) < 0.4) g.line(x, 166, x + (x % 2 ? 1 : -1), 160, 'grn1'); return g; },
  forbidden: () => { const g = new Img(W, H); sky(g, ['ink0', 'red0', 'red1', 'red2'], 0, 150); orb(g, 150, 54, 22, ['red3', 'red4', 'red5'], 'red2');
    ridge(g, 120, 30, 51, 'red0'); mist(g, 120, 30, 'red2', 0.3); ground(g, 150, ['ink0', 'red0', 'ink1', 'gry1']);
    deadTree(g, 34, 168, 90, 'ink0', 3); deadTree(g, 270, 166, 100, 'ink0', 5); deadTree(g, 88, 150, 50, 'red0', 7); deadTree(g, 222, 148, 44, 'red0', 9);
    for (const [x, y] of [[70, 176], [240, 180], [118, 186], [196, 184]]) { g.ellipse(x, y, 4, 3, 'jad2'); g.set(x - 1, y, 'ink0'); g.set(x + 1, y, 'ink0'); g.line(x + 4, y + 2, x + 12, y + 3, 'jad1'); }
    for (const [x, y] of [[60, 70], [250, 90], [110, 110], [200, 120]]) { g.set(x, y, 'red5'); g.set(x, y + 1, 'red3'); } return g; },
  star: () => { const g = new Img(W, H); sky(g, ['ink0', 'pur0', 'blu0', 'pur1'], 0, H); stars(g, 160, H, 11);
    for (let x = 0; x < W; x++) for (let k = 0; k < 14; k++) { const y = 40 + x * 0.22 + (k - 7) * 2 + Math.sin(x / 20 + k) * 2; if (bayer(x, Math.round(y)) < 0.25 - Math.abs(k - 7) * 0.03) g.set(x, y, k % 3 ? 'pur3' : 'blu4'); }
    orb(g, 62, 54, 20, ['blu1', 'blu2', 'blu3', 'tea3'], 'blu2'); g.ellipse(62, 54, 34, 5, (x, y) => Math.abs(y - 54) > 2 || x < 40 || x > 84 ? 'pur4' : g.get(x, y));
    g.ellipse(150, 70, 30, 34, (x, y) => (Math.hypot((x - 150) / 30, (y - 70) / 34) > 0.78) ? 'gol3' : dith(['pur1', 'pur2', 'pur4', 'pur5'], 1 - Math.hypot(x - 150, y - 70) / 30, x, y)); g.rect(118, 70, 6, 64, 'gol2'); g.rect(176, 70, 6, 64, 'gol2');
    g.poly([[0, 200], [300, 200], [176, 134], [124, 134]], (x, y) => dith(['ink2', 'gry1', 'gry2', 'jad0'], (y - 134) / 66, x, y)); for (let y = 140; y < 200; y += 8) { const w = 26 + (y - 134) * 1.4; g.line(150 - w, y, 150 + w, y, 'gry1'); } return g; },
  t2: () => { const g = new Img(W, H); sky(g, ['ink0', 'blu0', 'pur0', 'pur1'], 0, H); stars(g, 220, H, 13);
    for (let x = 0; x < W; x++) for (let k = 0; k < 30; k++) { const y = 150 - x * 0.35 + (k - 15) * 2; if (bayer(x, Math.round(y)) < 0.32 - Math.abs(k - 15) * 0.02) g.set(x, y, ['pur3', 'blu3', 'tea3', 'jad2'][k % 4]); }
    orb(g, 230, 150, 50, ['grn0', 'tea1', 'tea2', 'tea3', 'blu4'], 'tea2'); g.ellipse(230, 150, 50, 50, (x, y) => (bayer(x, y) < 0.3 && (x + y) % 9 < 3) ? 'grn2' : g.get(x, y)); orb(g, 50, 40, 8, ['red2', 'red3', 'gol4']); return g; },
  t3: () => { const g = new Img(W, H); const n = noise2(77); g.each((x, y) => g.set(x, y, dith(['ink0', 'pur0', 'pur1', 'pur2', 'gol2', 'gol3'], n(x * 0.02, y * 0.03, 4) * 1.1 - 0.15 + (H - y) / 600, x, y)));
    for (const [x, y, w] of [[40, 120, 50], [250, 90, 60], [160, 50, 30]]) { g.poly([[x - w / 2, y], [x + w / 2, y], [x + w / 4, y + w * 0.5], [x, y + w * 0.7], [x - w / 3, y + w * 0.4]], (px, py) => dith(['ink1', 'ink3', 'gry2'], 0.6 - (py - y) / w, px, py)); pagoda(g, x, y, w * 0.6, 2, 'jad1', 'gol2', 'gol5'); }
    stars(g, 60, H, 17, ['gol4', 'gol5', 'pur5']); return g; },
};

// ================= 全屏背景 240×360 =================
const BW = 240, BH = 360;
function storm(g, ramp, seed) { sky(g, ramp, 0, BH); const n = noise2(seed); g.each((x, y) => { const v = n(x * 0.03, y * 0.05, 4) - Math.max(0, y - 120) / 260; if (v > 0.5) g.set(x, y, dith(ramp.slice(0, 3), (v - 0.5) * 3, x, y)); else if (v > 0.45 && bayer(x, y) < (v - 0.45) * 12) g.set(x, y, ramp[1]); }); }
function peaks(g, y, ramp) { ridge(g, y, 40, 3, (x, yy, top) => dith(ramp, 0.5 - (yy - top) / 80, x, yy)); }
const BG = {
  cover: () => { const g = new Img(BW, BH); sky(g, ['ink0', 'ink1', 'blu0', 'blu1', 'tea1', 'tea2'], 0, 260); stars(g, 90, 140, 21);
    g.poly([[110, 0], [130, 0], [124, 60], [116, 60]], (x, y) => dith(['gol2', 'gol4', 'gol5'], 1 - Math.abs(x - 120) / 10 - y / 90, x, y)); for (let y = 0; y < 90; y++) for (let x = 90; x < 150; x++) if (bayer(x, y) < 0.18 * (1 - Math.abs(x - 120) / 30) * (1 - y / 90)) g.set(x, y, 'gol3');
    for (let i = 0; i < 4; i++) cloud(g, 30 + i * 60, 150 + (i % 2) * 10, 70, 'blu2', 'blu1', i + 1);
    peak(g, 60, 120, 70, 200, ['ink1', 'ink2', 'blu1', 'blu2'], false); peak(g, 190, 140, 62, 200, ['ink1', 'ink2', 'blu1', 'blu2'], false);
    pagoda(g, 60, 150, 50, 4, 'red2', 'ink1', 'gol4'); pagoda(g, 186, 172, 40, 3, 'red2', 'ink1', 'gol4');
    for (let i = 0; i < 5; i++) cloud(g, i * 55, 230 + (i % 2) * 8, 90, 'jad2', 'jad1', i + 9); mist(g, 220, 40, 'jad3', 0.4);
    g.poly([[60, 360], [100, 300], [140, 296], [180, 360]], (x, y) => dith(['ink0', 'ink1', 'ink2'], 0.6 - (y - 296) / 80, x, y));
    const fx = 120, fy = 296; g.rect(fx - 3, fy - 14, 6, 14, 'ink0'); g.circle(fx, fy - 17, 3, 'ink0'); g.line(fx + 3, fy - 13, fx + 8, fy - 4, 'ink0'); g.poly([[fx - 3, fy - 2], [fx - 8, fy + 1], [fx - 3, fy - 8]], 'ink0'); g.set(fx - 3, fy - 17, 'gol2'); return g; },
  bg_break: () => { const g = new Img(BW, BH); sky(g, ['pur1', 'pur2', 'gol2', 'gol3', 'gol4'], 0, BH, true);
    for (let a = 0; a < 24; a++) { const ang = a / 24 * Math.PI * 2; for (let r = 10; r < 300; r += 1) { const x = 120 + Math.cos(ang) * r, y = 160 + Math.sin(ang) * r; if (bayer(Math.round(x), Math.round(y)) < 0.35 * (1 - r / 300)) g.set(x, y, a % 2 ? 'gol5' : 'gol4'); } }
    orb(g, 120, 160, 26, ['gol4', 'gol5', 'jad4'], 'gol5');
    for (let i = 0; i < 6; i++) cloud(g, i * 48, 280 + (i % 2) * 14, 80, 'jad3', 'gol3', i + 4);
    for (const [x, y] of [[50, 250], [190, 240], [120, 300]]) { for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; g.ellipse(x + Math.cos(a + Math.PI) * 7, y - Math.sin(a) * 5, 4, 7, k % 2 ? 'pur4' : 'pur5'); } g.circle(x, y, 3, 'gol4'); } return g; },
  bg_death: () => { const g = new Img(BW, BH); sky(g, ['ink0', 'red0', 'red1', 'red2', 'red3', 'gol3'], 0, 250); orb(g, 120, 230, 30, ['red3', 'red4', 'red5'], 'red3');
    ridge(g, 250, 30, 61, 'red0'); ground(g, 280, ['ink0', 'red0', 'ink1', 'brn1']);
    g.ellipse(120, 300, 50, 18, (x, y) => dith(['ink1', 'brn0', 'brn1'], 0.7 - (x - 70) / 100, x, y));
    g.line(126, 290, 112, 230, 'gry3', 3); g.line(126, 290, 112, 230, 'gry4'); g.line(108, 252, 126, 246, 'brn2', 2); g.poly([[110, 232], [115, 220], [113, 234]], 'gry4');
    const r = rng(9); for (let i = 0; i < 40; i++) { const x = r() * BW, y = r() * 280; g.set(x, y, r() < 0.5 ? 'jad1' : 'gry3'); g.set(x + 1, y, 'gry2'); }
    deadTree(g, 30, 290, 70, 'ink0', 11); return g; },
  trib_thunder: () => { const g = new Img(BW, BH); storm(g, ['ink0', 'pur0', 'pur1', 'pur2', 'blu1'], 5); peaks(g, 300, ['ink0', 'ink1', 'pur1']); bolt(g, 70, 120, 26, 'jad4', 'pur4', 3); bolt(g, 170, 110, 28, 'jad4', 'pur4', 7); return g; },
  trib_five: () => { const g = new Img(BW, BH); storm(g, ['ink0', 'ink1', 'ink2', 'ink3', 'gry1'], 7); const cs = [['gol4', 'gol2'], ['grn4', 'grn2'], ['blu4', 'blu2'], ['red4', 'red2'], ['brn4', 'brn2']];
    for (let a = 0; a < 360; a += 1) { const k = Math.floor(a / 72), ang = a * Math.PI / 180; for (let w = -6; w <= 6; w++) { const r = 80 + w, x = 120 + Math.cos(ang) * r, y = 110 + Math.sin(ang) * r * 0.45; if (bayer(Math.round(x), Math.round(y)) < 0.8 - Math.abs(w) / 8) g.set(x, y, cs[k][Math.abs(w) > 3 ? 1 : 0]); } }
    cs.forEach(([c, c2], i) => bolt(g, 50 + i * 35, 140, 20 - i * 2, c, c2, i + 2)); peaks(g, 310, ['ink0', 'ink1', 'ink2']); return g; },
  trib_nine: () => { const g = new Img(BW, BH); sky(g, ['jad3', 'pur4', 'pur3', 'pur2', 'pur1', 'ink0'], 0, BH); for (let i = 0; i < 9; i++) { const y = 14 + i * 22; for (let x = 0; x < BW; x++) { const yy = y + Math.sin(x / 14 + i) * 4; g.line(x, yy, x, yy + 5, bayer(x, i) < 0.5 ? (i < 3 ? 'jad4' : 'pur4') : 'pur2'); } }
    bolt(g, 120, 200, 24, 'jad4', 'pur5', 11); peaks(g, 310, ['ink0', 'ink1', 'pur1']); return g; },
  trib_heart: () => { const g = new Img(BW, BH); const n = noise2(33); g.each((x, y) => g.set(x, y, dith(['ink0', 'pur0', 'red0', 'pur1', 'red1', 'pur2'], n(x * 0.02, y * 0.02, 4) * 1.2 - 0.1, x, y)));
    const r = rng(4); for (let i = 0; i < 14; i++) { const x = r() * BW, y = r() * 280, s = 6 + r() * 14; g.poly([[x, y], [x + s, y + s * 0.3], [x + s * 0.6, y + s], [x - s * 0.2, y + s * 0.7]], (px, py) => dith(['pur2', 'pur4', 'jad3'], 1 - (px - x) / s, px, py)); }
    for (let i = 0; i < 7; i++) { const x = 20 + i * 34, y = 200 + (i % 2) * 16, h = 46 + (i % 3) * 8; g.rect(x - 4, y - h, 8, h, 'ink0'); g.circle(x, y - h - 5, 5, 'ink0'); g.set(x - 2, y - h - 5, 'red4'); g.set(x + 2, y - h - 5, 'red4'); }
    ground(g, 300, ['ink0', 'pur0', 'red0']); return g; },
  trib_chaos: () => { const g = new Img(BW, BH); const n = noise2(44); g.each((x, y) => g.set(x, y, dith(['ink0', 'gry0', 'gry1', 'gry2', 'jad1', 'jad2'], n(x * 0.025, y * 0.02, 4) * 1.3 - 0.15, x, y)));
    bolt(g, 60, 40, 30, 'gol5', 'ink0', 13); bolt(g, 180, 60, 30, 'gol4', 'ink0', 17); bolt(g, 120, 10, 20, 'gol5', 'gol1', 19); peaks(g, 316, ['ink0', 'gry0', 'gry1']); return g; },
  trib_ancient: () => { const g = new Img(BW, BH); storm(g, ['ink0', 'blu0', 'blu1', 'pur1', 'pur2'], 9); peaks(g, 316, ['ink0', 'ink1', 'blu0']);
    const cx = 120; const fig = new Img(BW, BH); fig.circle(cx, 92, 14, 'x'); fig.poly([[cx - 18, 106], [cx + 18, 106], [cx + 30, 160], [cx + 44, 220], [cx + 26, 290], [cx - 26, 290], [cx - 44, 220], [cx - 30, 160]], 'x'); fig.poly([[cx + 18, 112], [cx + 62, 150], [cx + 56, 160], [cx + 24, 130]], 'x'); fig.poly([[cx - 18, 112], [cx - 50, 170], [cx - 42, 174], [cx - 22, 134]], 'x');
    fig.each((x, y) => { if (!fig.a(x, y)) return; const e = !fig.a(x + 1, y) || !fig.a(x - 1, y) || !fig.a(x, y + 1) || !fig.a(x, y - 1); if (e) g.set(x, y, 'jad4'); else if (bayer(x, y) < 0.22) g.set(x, y, 'blu4'); });
    g.set(cx - 5, 92, 'jad4'); g.set(cx + 5, 92, 'jad4'); bolt(g, cx + 60, 150, 10, 'jad4', 'blu4', 21); return g; },
  trib_emperor: () => { const g = new Img(BW, BH); storm(g, ['ink0', 'pur0', 'pur1', 'gol1', 'gol2'], 12); orb(g, 56, 70, 18, ['gol3', 'gol4', 'gol5'], 'gol3'); orb(g, 186, 62, 13, ['jad2', 'jad3', 'jad4'], 'jad2'); stars(g, 40, 140, 31, ['gol4', 'jad4']);
    const cx = 120, fig = new Img(BW, BH); fig.circle(cx, 140, 11, 'x'); fig.rect(cx - 4, 150, 8, 6, 'x'); fig.poly([[cx - 16, 156], [cx + 16, 156], [cx + 24, 250], [cx - 24, 250]], 'x'); fig.poly([[cx - 16, 160], [cx - 26, 200], [cx - 18, 204], [cx - 12, 172]], 'x'); fig.poly([[cx + 16, 160], [cx + 26, 200], [cx + 18, 204], [cx + 12, 172]], 'x');
    g.circle(cx, 180, 70, (x, y) => bayer(x, y) < 0.2 * (1 - Math.hypot(x - cx, y - 180) / 70) ? 'gol4' : g.get(x, y));
    fig.each((x, y) => { if (fig.a(x, y)) g.set(x, y, dith(['gol3', 'gol4', 'gol5'], 0.8 - (x - cx + 20) / 60, x, y)); }); outline(g, 'ink0'); peaks(g, 310, ['ink0', 'ink1', 'pur0']); return g; },
  trib_dao: () => { const g = new Img(BW, BH); sky(g, ['ink0', 'blu0', 'pur0', 'pur1', 'blu1'], 0, BH); stars(g, 140, BH, 41);
    for (let y = 230; y < BH; y++) for (let x = 0; x < BW; x++) { const t = (y - 230) / 130; if (bayer(x, y) < 0.55) g.set(x, y, dith(['pur1', 'pur2', 'pur3', 'pur4'], t + Math.sin(x / 8 + y / 3) * 0.15, x, y)); }
    orb(g, 120, 100, 30, ['gol3', 'gol4', 'gol5', 'jad4'], 'gol4'); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.line(120 + Math.cos(a) * 34, 100 + Math.sin(a) * 34, 120 + Math.cos(a) * 46, 100 + Math.sin(a) * 46, 'gol5'); }
    for (let i = 0; i < 9; i++) { const x = 16 + i * 26; for (let y = 140; y < 240; y++) if ((y + i * 3) % 6 < 3) g.set(x + Math.sin(y / 9 + i) * 2, y, 'gol4'); }
    g.circle(120, 100, 14, (x, y) => (Math.abs(x - 120) < 2 || Math.abs(y - 100) < 2 || Math.abs(Math.hypot(x - 120, y - 100) - 10) < 1) ? 'gol1' : g.get(x, y)); return g; },
  trib_immortal: () => { const g = new Img(BW, BH); sky(g, ['red0', 'red1', 'pur1', 'gol2', 'gol3', 'jad3'], 0, BH, true);
    g.rect(84, 40, 72, 100, (x, y) => dith(['gol3', 'gol4', 'gol5', 'jad4'], 1 - Math.abs(x - 120) / 36, x, y)); g.rect(76, 30, 8, 112, 'red2'); g.rect(156, 30, 8, 112, 'red2'); g.rect(68, 24, 104, 8, 'red3'); g.poly([[60, 24], [180, 24], [172, 14], [68, 14]], 'ink1'); g.rect(76, 36, 88, 3, 'gol3');
    for (let i = 0; i < 12; i++) { const x = 30 + i * 16; for (let y = 140; y < 330; y++) if (bayer(x, y) < 0.6) g.set(x + Math.sin(y / 12 + i) * 3, y, i % 3 ? 'gol4' : 'red4'); }
    cloud(g, 40, 150, 90, 'red3', 'red2', 3); cloud(g, 200, 160, 90, 'red3', 'red2', 6); peaks(g, 320, ['ink0', 'red0', 'red1']); return g; },
};

// ================= 世界地图 200×260 =================
const MW = 200, MH = 260;
function terrain(seed, colorFn) { const g = new Img(MW, MH), n = noise2(seed); g.each((x, y) => g.set(x, y, colorFn(n(x * 0.018, y * 0.018, 5), x, y))); return g; }
const MAP = {
  map_0: () => { const g = terrain(101, (h, x, y) => { const b = landBump(0, x, y), e = Math.max(h + 0.1 - Math.hypot(x - 100, y - 130) / 520, b > 0.1 ? 0.41 + Math.min(0.08, b - 0.1) : 0);
      if (e < 0.36) return dith(['blu0', 'blu1', 'blu2'], e / 0.36, x, y); if (e < 0.39) return dith(['brn2', 'brn3'], 0.5, x, y);
      if (e < 0.55) return dith(['grn1', 'grn2', 'grn3'], (e - 0.39) / 0.16, x, y); if (e < 0.64) return dith(['tea0', 'grn0', 'grn1'], (e - 0.55) / 0.09, x, y);
      return dith(['gry2', 'gry3', 'jad1', 'jad2'], (e - 0.64) / 0.2, x, y); });
    g.curve([[0, 40], [60, 80], [40, 140], [100, 156], [170, 200], [200, 250]], 'blu2', 3); g.curve([[0, 40], [60, 80], [40, 140], [100, 156], [170, 200], [200, 250]], 'blu3', 1);
    const r = rng(5); for (let i = 0; i < 60; i++) { const x = r() * MW, y = r() * MH, c = g.get(x, y); if (c[1] > c[2] && c[1] > 70) for (let k = 0; k < 3; k++) { g.set(x + k * 2, y, 'grn0'); g.set(x + k * 2 + 1, y - 2, 'grn0'); } }
    return g; },
  map_1: () => { const bn = noise2(55); const g = terrain(202, (h, x, y) => { const b = landBump(1, x, y), e = Math.max(h + 0.08 - Math.hypot(x - 100, y - 130) / 420 - Math.max(0, x - 170) / 80, b > 0.1 ? 0.41 + Math.min(0.1, b - 0.1) : 0); const j = (bn(x * 0.02, y * 0.02, 3) - 0.5) * 90;
      if (e < 0.36) return dith(['blu0', 'blu1', 'blu2'], e / 0.36, x, y);
      if (y + j < 56) return dith(['gry3', 'jad1', 'jad2', 'jad3'], e, x, y);
      if (x + j < 50) return dith(['brn1', 'brn2', 'brn3', 'brn4'], e, x, y);
      if (y + j > 196) return dith(['grn0', 'grn1', 'grn2'], e, x, y);
      if (e > 0.66) return dith(['gry2', 'gry3', 'jad1'], (e - 0.66) * 4, x, y); return dith(['grn1', 'grn2', 'grn3', 'brn3'], (e - 0.36) * 2.5, x, y); });
    for (const [cx, cy] of [[176, 44], [20, 44]]) g.circle(cx, cy, 34, (x, y) => { const d = Math.hypot(x - cx, y - cy) / 34; return bayer(x, y) < 1.1 - d ? dith(['ink0', 'pur0', 'red0'], 1 - d, x, y) : g.get(x, y); });
    g.curve([[100, 0], [90, 70], [120, 130], [100, 200], [60, 260]], 'blu2', 2); return g; },
  map_2: () => { const g = new Img(MW, MH); sky(g, ['ink0', 'blu0', 'pur0', 'ink0'], 0, MH); stars(g, 300, MH, 51);
    for (let x = 0; x < MW; x++) for (let k = 0; k < 24; k++) { const y = 240 - x * 1.0 + (k - 12) * 2; if (bayer(x, Math.round(y)) < 0.3 - Math.abs(k - 12) * 0.02) g.set(x, y, ['pur2', 'blu2', 'tea2'][k % 3]); }
    g.curve([[30, 230], [60, 150], [140, 160], [170, 50]], 'gol2', 2); for (const [x, y, r, rp] of [[160, 200, 12, R.red], [40, 60, 16, R.tea], [130, 30, 8, R.pur], [176, 110, 9, R.blu]]) orb(g, x, y, r, rp.slice(1, 5)); return g; },
  map_3: () => { const g = terrain(303, (h, x, y) => dith(['ink0', 'pur0', 'pur1', 'pur2', 'gol1', 'gol2'], h * 1.2 - 0.12, x, y));
    for (const [x, y, w] of [[60, 210, 40], [130, 160, 46], [80, 100, 36], [150, 70, 32], [100, 24, 26]]) g.poly([[x - w / 2, y], [x + w / 2, y - 3], [x + w / 3, y + w * 0.4], [x - w / 4, y + w * 0.35]], (px, py) => dith(['ink1', 'gry1', 'gry2', 'jad1'], 0.7 - (py - y) / w, px, py));
    g.rect(92, 4, 16, 14, (x, y) => dith(['gol3', 'gol4', 'gol5'], 1 - Math.abs(x - 100) / 8, x, y)); stars(g, 80, MH, 61, ['gol4', 'pur5']); return g; },
};
// 地图整体压暗，避免抢过标注
for (const k in MAP) { const f = MAP[k]; MAP[k] = () => { const g = f(); g.each((x, y) => { const c = g.get(x, y); g.set(x, y, [c[0] * 0.62 | 0, c[1] * 0.62 | 0, c[2] * 0.66 | 0, 255]); }); return g; }; }

// 不透明素材：任何未上色的像素用相邻颜色补齐（向上取色）
const solid = f => () => { const g = f(); for (let x = 0; x < g.w; x++) for (let y = 0; y < g.h; y++) if (!g.a(x, y)) g.set(x, y, y ? g.get(x, y - 1) : 'ink1'); return g; };
export const ASSETS = {};
for (const k in SC) ASSETS['scene_' + k] = solid(SC[k]);
for (const k in BG) ASSETS[k] = solid(BG[k]);
for (const k in MAP) ASSETS[k] = MAP[k];
void P; void hex; void sphereShade;
