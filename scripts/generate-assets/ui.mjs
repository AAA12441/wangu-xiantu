// 界面套件的程序化基线：九宫格框体、背景纹理、界面图标。
// 外观刻意贴近原有 CSS 像素边框，换上 ChatGPT 生成的版本前界面观感不变。
//   输出 public/assets/ui/ui_*.png（框体同名 .json 记录九宫格切边 slice）
import fs from 'node:fs';
import { Img } from '../pixel/lib.mjs';
import { UI_FRAMES, UI_ICONS } from '../art-sheets/ui-kit.mjs';

const OUT = 'public/assets/ui'; fs.mkdirSync(OUT, { recursive: true });
const C = { ink: '#05070b', pn: '#1b2130', pn2: '#242c3f', ln: '#3b4764', ln2: '#5a6a8f', gold: '#e8c170', gold2: '#c9a961', jade: '#74d3a2', red: '#e56a5e', bg: '#0d1017', bg2: '#151a25', dark: '#10131c', hud1: '#1c2233', hud2: '#141926' };

/** 由外向内的同心描边 rings=[[颜色, 粗细]]，fill 为中心色（null = 镂空） */
function frame(w, h, rings, fill, { cut = 0, bottom = null, top = null } = {}) {
  const g = new Img(w, h); let k = 0;
  for (const [c, t] of rings) { for (let i = 0; i < t; i++, k++) { g.rect(k, k, w - k * 2, 1, c); g.rect(k, h - 1 - k, w - k * 2, 1, c); g.rect(k, k, 1, h - k * 2, c); g.rect(w - 1 - k, k, 1, h - k * 2, c); } }
  if (fill) g.rect(k, k, w - k * 2, h - k * 2, fill);
  if (bottom) g.rect(k, h - k - bottom[1], w - k * 2, bottom[1], bottom[0]);
  if (top) g.rect(k, k, w - k * 2, top[1], top[0]);
  for (let i = 0; i < cut; i++) for (let j = 0; j < cut - i; j++) for (const [x, y] of [[i, j], [w - 1 - i, j], [i, h - 1 - j], [w - 1 - i, h - 1 - j]]) g.clear(x, y);
  return g;
}
const corners = (g, c, s = 3) => { for (const [x, y] of [[4, 4], [g.w - 4 - s, 4], [4, g.h - 4 - s], [g.w - 4 - s, g.h - 4 - s]]) g.rect(x, y, s, s, c); return g; };
const btn = (face, line, dark) => frame(48, 48, [[C.ink, 2], [line, 2]], face, { cut: 1, bottom: [dark, 6], top: ['#ffffff22', 0] });

const FRAMES = {
  ui_panel: () => corners(frame(48, 48, [[C.ink, 2], [C.ln, 2], [C.pn, 4]], C.pn), C.ln2, 2),
  ui_dialog: () => corners(frame(48, 48, [[C.ink, 2], [C.gold, 2], [C.pn, 2], [C.gold2, 2]], C.pn), C.gold, 4),
  ui_btn: () => btn(C.pn2, C.ln2, '#1a2030'),
  ui_btn_down: () => frame(48, 48, [[C.ink, 2], [C.ln2, 2]], '#1f2636', { cut: 1, top: ['#151a26', 4] }),
  ui_btn_pri: () => corners(btn('#7a5a1e', C.gold, '#553e12'), '#fff4d6', 2),
  ui_btn_jade: () => btn('#1f5b45', C.jade, '#153f30'),
  ui_btn_danger: () => btn('#6b2623', C.red, '#4a1a18'),
  ui_btn_ghost: () => frame(48, 48, [[C.ink, 2], [C.ln, 2]], null, { cut: 1 }),
  ui_tab: () => frame(48, 48, [[C.ln, 2]], C.pn, { cut: 2 }),
  ui_tab_on: () => frame(48, 48, [['#fff4d6', 2]], C.gold, { cut: 2 }),
  ui_slot: () => frame(48, 48, [[C.ink, 2], ['#2c3650', 2]], C.dark, { top: ['#090b11', 3] }),
  ui_list: () => { const g = frame(48, 48, [[C.ink, 2], ['#2c3650', 2]], C.pn); g.rect(5, 8, 1, 32, C.gold2); return g; },
  ui_header: () => { const g = frame(48, 48, [], C.hud2); g.rect(0, 0, 48, 16, C.hud1); g.rect(0, 16, 48, 14, '#181e2c'); g.rect(0, 42, 48, 2, C.ln); g.rect(0, 44, 48, 4, C.ink); return g; },
  ui_nav: () => { const g = frame(48, 48, [], C.hud2); g.rect(0, 0, 48, 4, C.ink); g.rect(0, 4, 48, 2, C.ln); return g; },
  ui_input: () => frame(48, 48, [[C.ln, 4]], C.ink, { top: ['#000000', 2] }),
  ui_toast: () => frame(48, 48, [[C.ink, 2], [C.jade, 4]], C.dark),
  ui_face: () => corners(frame(48, 48, [[C.ink, 2], [C.gold, 4]], null), C.gold, 2),
  ui_advice: () => frame(48, 48, [['#2f5f6e', 2]], '#12202a'),
  ui_bar: () => frame(48, 24, [[C.ink, 2], [C.ln, 2]], null),
  ui_tag: () => frame(24, 24, [[C.ln2, 2]], C.pn2, { cut: 1 }),
  ui_bg: () => { const g = new Img(64, 64).fill(C.bg); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (((x * 7 + y * 13) % 31) === 0) g.set(x, y, C.bg2); return g; },
  ui_divider: () => { const g = new Img(96, 16); g.rect(4, 7, 88, 2, C.gold2); for (let i = 0; i < 6; i++) g.rect(48 - i, 8 - (6 - i), i * 2, (6 - i) * 2, C.gold); return g; },
  ui_nav_on: () => { const g = new Img(48, 16); g.rect(8, 0, 32, 6, C.gold); g.rect(4, 0, 4, 4, C.gold2); g.rect(40, 0, 4, 4, C.gold2); return g; },
  ui_dot: () => { const g = new Img(16, 16); g.circle(7.5, 7.5, 7, C.ink); g.circle(7.5, 7.5, 5, C.red); g.rect(5, 4, 2, 2, '#ffffff'); return g; },
};

// 图标：简洁的几何剪影（48×48，留 4 像素边）
const ICON = {
  ui_nav_home: g => { g.circle(24, 14, 6, C.gold); g.ellipse(24, 34, 16, 8, C.gold2); g.rect(16, 18, 16, 14, C.gold2); },
  ui_nav_world: g => { g.rect(6, 10, 36, 28, C.gold2); g.poly([[10, 34], [20, 16], [28, 30], [34, 22], [40, 34]], '#4f7a5a'); },
  ui_nav_char: g => { g.circle(24, 15, 8, C.gold); g.poly([[10, 42], [14, 26], [34, 26], [38, 42]], C.gold2); },
  ui_nav_sect: g => { g.poly([[4, 18], [24, 6], [44, 18]], C.gold); g.rect(10, 18, 6, 22, C.gold2); g.rect(32, 18, 6, 22, C.gold2); g.rect(8, 24, 32, 4, C.gold); },
  ui_nav_more: g => { for (const x of [10, 24, 38]) g.circle(x, 24, 5, x === 24 ? C.gold : C.gold2); },
  ui_ic_stone: g => { g.poly([[24, 4], [40, 22], [24, 44], [8, 22]], '#7fe0d0'); g.poly([[24, 4], [24, 44], [8, 22]], '#4f9a96'); },
  ui_ic_back: g => { g.poly([[6, 24], [22, 10], [22, 18], [42, 18], [42, 30], [22, 30], [22, 38]], C.gold); },
  ui_ic_close: g => { g.line(10, 10, 38, 38, C.red, 6); g.line(38, 10, 10, 38, C.red, 6); },
  ui_ic_pause: g => { g.rect(12, 8, 8, 32, C.gold); g.rect(28, 8, 8, 32, C.gold); },
  ui_ic_play: g => { g.poly([[12, 6], [40, 24], [12, 42]], C.gold); },
  ui_ic_fast: g => { g.poly([[4, 10], [24, 24], [4, 38]], C.gold); g.poly([[22, 10], [44, 24], [22, 38]], C.gold); },
  ui_ic_auto: g => { g.circle(24, 24, 17, C.gold); g.circle(24, 24, 11, null); for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if ((x - 24) ** 2 + (y - 24) ** 2 < 121) g.clear(x, y); g.poly([[30, 2], [42, 8], [32, 16]], C.gold); g.circle(24, 24, 4, C.gold2); },
  ui_ic_settings: g => { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.rect(24 + Math.cos(a) * 16 - 4, 24 + Math.sin(a) * 16 - 4, 8, 8, C.gold2); } g.circle(24, 24, 13, C.gold); g.circle(24, 24, 5, C.ink); },
  ui_ic_save: g => { for (let i = 0; i < 6; i++) g.rect(8 + i * 6, 8, 5, 32, i % 2 ? '#c9a26b' : '#9c6e44'); g.rect(6, 22, 36, 4, C.red); },
  ui_ic_bag: g => { g.ellipse(24, 30, 16, 14, '#9c6e44'); g.rect(18, 8, 12, 10, '#9c6e44'); g.rect(16, 16, 16, 3, C.red); },
  ui_ic_tech: g => { g.rect(10, 6, 28, 36, '#2c4a7a'); g.rect(12, 8, 24, 32, '#4a7ab8'); g.circle(24, 24, 5, C.gold); g.rect(10, 6, 3, 36, C.gold2); },
  ui_ic_craft: g => { g.ellipse(24, 30, 16, 11, '#8a7340'); g.rect(10, 38, 4, 6, '#8a7340'); g.rect(34, 38, 4, 6, '#8a7340'); g.poly([[24, 4], [30, 18], [18, 18]], C.red); },
  ui_ic_trade: g => { for (const [x, y] of [[18, 20], [28, 28]]) { g.circle(x, y, 12, C.gold); g.rect(x - 3, y - 3, 6, 6, C.ink); } },
  ui_ic_people: g => { for (const x of [16, 32]) { g.circle(x, 14, 6, C.gold); g.poly([[x - 10, 42], [x - 7, 24], [x + 7, 24], [x + 10, 42]], C.gold2); } },
  ui_ic_rank: g => { g.rect(4, 26, 13, 16, C.gold2); g.rect(17, 16, 14, 26, C.gold); g.rect(31, 30, 13, 12, C.gold2); g.circle(24, 8, 4, '#fff4d6'); },
  ui_ic_codex: g => { g.poly([[4, 10], [24, 14], [24, 42], [4, 38]], '#e9e4d4'); g.poly([[44, 10], [24, 14], [24, 42], [44, 38]], '#b8b4a6'); g.circle(34, 26, 5, '#9c6e44'); },
  ui_ic_lock: g => { g.rect(10, 20, 28, 22, '#a0a8ae'); g.rect(16, 6, 16, 16, null); g.rect(15, 8, 4, 14, '#70787e'); g.rect(29, 8, 4, 14, '#70787e'); g.rect(15, 6, 18, 4, '#70787e'); g.rect(22, 26, 4, 10, C.ink); },
  ui_ic_warn: g => { g.poly([[24, 4], [44, 42], [4, 42]], C.red); g.rect(22, 16, 4, 14, '#ffffff'); g.rect(22, 34, 4, 4, '#ffffff'); },
  ui_ic_check: g => { g.line(8, 24, 20, 36, C.jade, 6); g.line(20, 36, 40, 10, C.jade, 6); },
};
function outline(g) { const o = g.clone(); g.each((x, y) => { if (g.a(x, y)) return; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g.a(x + dx, y + dy)) { o.set(x, y, C.ink); break; } }); return o; }

let n = 0;
for (const f of UI_FRAMES) {
  const g = FRAMES[f.id](); if (g.w !== f.size[0] || g.h !== f.size[1]) throw new Error(`${f.id} 尺寸不符`);
  await g.save(`${OUT}/${f.id}.png`); n++;
  const meta = f.slice ? { slice: f.slice } : f.mode === 'tile' ? { tile: true } : null;
  if (meta) fs.writeFileSync(`${OUT}/${f.id}.json`, JSON.stringify(meta));
}
for (const ic of UI_ICONS) { const g = new Img(48, 48); ICON[ic.id](g); await outline(g).save(`${OUT}/${ic.id}.png`); n++; }
console.log(`界面套件：${n} 项`);
