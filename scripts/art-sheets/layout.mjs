// 精灵图集布局：每张 ChatGPT 生成图包含哪些素材、顺序、格子、目标尺寸。
// 这是唯一的真实来源：prompts.mjs 据此生成提示词文档，slice.mjs 据此裁切导入。
import fs from 'node:fs';
import { createServer } from 'vite';
import * as C from './catalog.mjs';
import { UI_FRAMES, UI_ICONS } from './ui-kit.mjs';

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
export const REG = read('src/assets/registry.gen.json');
const GROUND = read('public/assets/tilesets/tiles_ground.json'), DECOR = read('public/assets/tilesets/tiles_decor.json'), PROPS = read('public/assets/tilesets/tiles_props.json');

/** 从游戏代码读取中文名与属性（Vite SSR 直接加载 TS） */
async function gameData() {
  const s = await createServer({ root: process.cwd(), logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try { const it = await s.ssrLoadModule('/src/data/items.ts'), rl = await s.ssrLoadModule('/src/data/realms.ts'); return { ITEMS: it.ITEMS, EQUIPS: it.EQUIPS, BEASTS: it.BEASTS, WORLDS: rl.WORLDS }; } finally { await s.close(); }
}

/** ChatGPT 只能输出这三种尺寸 */
export const GRIDS = {
  L24: { canvas: [1536, 1024], cols: 6, rows: 4, note: '横版 1536×1024，6 列 × 4 行，每格 256×256' },
  S16: { canvas: [1024, 1024], cols: 4, rows: 4, note: '方形 1024×1024，4 列 × 4 行，每格 256×256' },
  P16: { canvas: [1024, 1536], cols: 4, rows: 4, note: '竖版 1024×1536，4 列 × 4 行，每格 256×384' },
  W16: { canvas: [1536, 1024], cols: 4, rows: 4, note: '横版 1536×1024，4 列 × 4 行，每格 384×256（3:2 横幅插画）' },
  T16: { canvas: [1024, 1536], cols: 4, rows: 4, note: '竖版 1024×1536，4 列 × 4 行，每格 256×384（2:3 竖幅插画）' },
  F96: { canvas: [1024, 1536], cols: 8, rows: 12, note: '竖版 1024×1536，8 列 × 12 行，每格 128×128（每行一个特效的连续帧）' },
  // 参考图重绘：整张画布只有一幅图，area 为有效区域（与参考图中的位置一一对应）
  RMAP: { canvas: [1024, 1536], cols: 1, rows: 1, area: { x: 0, y: 102, w: 1024, h: 1331 }, note: '竖版 1024×1536，地图占中间 1024×1331，上下各留约 102 像素黑边' },
  RCHR: { canvas: [1024, 1024], cols: 1, rows: 1, area: { x: 0, y: 32, w: 1024, h: 960 }, note: '方形 1024×1024，精灵表占中间 1024×960（8 列 × 5 行，每帧 128×192），上下各留 32 像素' },
};
/** 参考图目录（prompts-ui.mjs 生成，随仓库提交） */
export const REF_DIR = 'docs/art-prompts/ref';

const chunk = (a, n) => { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };
const size = id => { const e = REG[id]; if (!e) throw new Error('registry 中没有 ' + id); return [e.w, e.h]; };

export async function buildLayout() {
  const { ITEMS, EQUIPS, BEASTS, WORLDS } = await gameData();
  const sheets = [];
  const add = s => { sheets.push({ ...s, no: sheets.length + 1, file: `S${String(sheets.length + 1).padStart(2, '0')}_${s.key}` }); };

  // ── 批次 1：妖兽、首领、人物头像 ──
  add({ key: 'beasts', batch: 1, title: '妖兽与首领', grid: 'S16', kind: 'sprite', bg: 'transparent', align: 'bottom', art: 'large',
    cells: [...BEASTS.map(b => ({ id: b.art, cn: b.name, desc: C.BEAST_DESC[b.id] })), ...BEASTS.map(b => ({ id: b.bossArt, cn: b.name + '·首领', desc: C.BOSS_DESC[b.id] }))] });
  for (const [sex, list, cn] of [['m', C.PORTRAIT_M, '男'], ['f', C.PORTRAIT_F, '女']])
    add({ key: 'portraits_' + sex, batch: 1, title: `人物半身像（${cn}）`, grid: 'P16', kind: 'sprite', bg: 'transparent', align: 'bottom', art: 'portrait',
      cells: list.map((d, i) => ({ id: `portrait_${sex}_${String(i + 1).padStart(2, '0')}`, cn: `${cn}${i + 1}`, desc: d })) });

  // ── 批次 2：主界面场景（图块、装饰、道具、建筑） ──
  const ground = Object.keys(C.GROUND_DESC).filter(k => k in GROUND.tiles);
  add({ key: 'ground', batch: 2, title: '地表图块（无缝）', grid: 'L24', kind: 'tile', bg: 'none', cells: ground.map(k => ({ id: 'tile:' + k, cn: C.CN[k], desc: C.GROUND_DESC[k] })) });
  add({ key: 'decor', batch: 2, title: '地面装饰叠加层', grid: 'L24', kind: 'decor', bg: 'transparent',
    cells: Object.keys(DECOR.tiles).map(k => ({ id: 'decor:' + k, cn: C.CN[k], desc: C.DECOR_DESC[k] })) });
  const props = Object.entries(PROPS.sprites).map(([k, v]) => ({ id: 'prop:' + k, cn: C.CN[k], desc: C.PROP_DESC[k], target: [v.w, v.h], rc: !!v.rc }));
  const rcOf = id => { const f = `public/assets/buildings/${id}.json`; return fs.existsSync(f) && !!read(f).rc; };
  const tiers = Object.keys(C.TIER_LOOK).map(Number), tiered = Object.keys(C.BUILDING_DESC).filter(k => REG[`bld_${k}_1`]);
  const singles = Object.keys(C.BUILDING_DESC).filter(k => REG[`bld_${k}`]);
  const bcells = [];
  for (const k of tiered) for (const t of tiers) bcells.push({ id: `bld_${k}_${t}`, cn: `${C.CN[k]}·${t}级`, desc: `${C.BUILDING_DESC[k]}, ${C.TIER_LOOK[t]}`, rc: rcOf(`bld_${k}_${t}`) });
  for (const k of singles) {
    const meta = fs.existsSync(`public/assets/buildings/bld_${k}.json`) ? read(`public/assets/buildings/bld_${k}.json`) : {};
    const n = meta.frames ?? 1;
    for (let f = 0; f < n; f++) bcells.push({ id: n > 1 ? `bld_${k}#${f}` : `bld_${k}`, cn: C.CN[k] + (n > 1 ? `·第${f + 1}帧` : ''), desc: C.BUILDING_DESC[k] + (n > 1 ? `, animation frame ${f + 1} of ${n} (portal swirl rotates a little each frame, building identical)` : ''), target: n > 1 ? [meta.frameW, meta.frameH] : undefined, rc: !!meta.rc });
  }
  chunk([...props, ...bcells], 24).forEach((c, i) => add({ key: 'world' + (i + 1), batch: 2, title: `场景道具与建筑 ${i + 1}`, grid: 'L24', kind: 'sprite', bg: 'transparent', chroma: 'green', align: 'bottom', art: 'prop', cells: c }));

  // ── 批次 3：战斗背景与技能特效 ──
  chunk(Object.keys(C.SCENE_DESC), 16).forEach((c, i) => add({ key: 'scenes' + (i + 1), batch: 3, title: '战斗与场景背景', grid: 'W16', kind: 'panel', bg: 'none', cells: c.map(id => ({ id, cn: C.CN[id], desc: C.SCENE_DESC[id] })) }));
  const fx = Object.keys(C.FX_DESC).map(id => { const m = read(`public/assets/effects/${id}.json`); return { id, cn: C.CN[id], desc: C.FX_DESC[id], frames: m.anims.play.n, proj: !!m.proj, fly: m.anims.fly?.n }; });
  chunk(fx, 12).forEach((c, i) => add({ key: 'fx' + (i + 1), batch: 3, title: `技能特效 ${i + 1}`, grid: 'F96', kind: 'fx', bg: 'black', cells: c }));

  // ── 批次 4：图标 ──
  const icons = [];
  for (const id of Object.keys(C.SKILL_DESC)) icons.push({ id, cn: C.CN[id], desc: C.SKILL_DESC[id] });
  for (const id of Object.keys(C.EMBLEM_DESC)) icons.push({ id, cn: C.CN[id], desc: C.EMBLEM_DESC[id] });
  for (const id of Object.keys(C.MAPICON_DESC)) icons.push({ id, cn: C.CN[id], desc: 'map marker: ' + C.MAPICON_DESC[id] + ', bold simple silhouette readable at 24 px' });
  icons.push({ id: 'app_icon', cn: C.CN.app_icon, desc: C.APP_ICON_DESC, fill: true });
  const catOrder = ['herb', 'seed', 'treasure', 'ore', 'core', 'shard', 'pill', 'talisman', 'array', 'egg', 'token', 'misc'];
  for (const cat of catOrder) for (const it of ITEMS.filter(i => i.cat === cat)) {
    const d = C.ITEM_DESC[it.id]; if (!d) throw new Error('缺少物品描述 ' + it.id); icons.push({ id: it.icon, cn: it.name, desc: d });
  }
  const shapeOrder = Object.keys(C.EQUIP_SHAPE);
  const eqs = [...EQUIPS].sort((a, b) => shapeOrder.indexOf(a.id.replace(/\d+$/, '')) - shapeOrder.indexOf(b.id.replace(/\d+$/, '')) || a.grade - b.grade);
  for (const e of eqs) {
    const shape = e.id.replace(/\d+$/, ''); if (!C.EQUIP_SHAPE[shape]) throw new Error('缺少装备形状描述 ' + shape);
    icons.push({ id: 'eq_' + e.id, cn: e.name, desc: `${C.EQUIP_SHAPE[shape]}; ${C.GRADE_LOOK[e.grade]}${e.elem && C.ELEM_LOOK[e.elem] ? '; ' + C.ELEM_LOOK[e.elem] : ''}` });
  }
  chunk(icons, 24).forEach((c, i) => add({ key: 'icons' + (i + 1), batch: 4, title: `图标 ${i + 1}`, grid: 'L24', kind: 'sprite', bg: 'transparent', align: 'center', art: 'icon', cells: c }));

  // ── 批次 5：天劫与剧情插画 ──
  chunk(Object.keys(C.PANEL_DESC), 16).forEach((c, i) => add({ key: 'illust' + (i + 1), batch: 5, title: '天劫与剧情插画', grid: 'T16', kind: 'panel', bg: 'none', cells: c.map(id => ({ id, cn: C.CN[id], desc: C.PANEL_DESC[id] })) }));

  // ── 批次 6：界面一新（框体、界面图标、品阶边框） ──
  add({ key: 'ui_frames', batch: 6, title: '界面框体（九宫格）', grid: 'L24', kind: 'ui', bg: 'transparent', cells: UI_FRAMES.map(f => ({ id: f.id, cn: f.cn, desc: f.desc, target: f.size, mode: f.mode ?? 'nine', hollow: !!f.hollow })) });
  add({ key: 'ui_icons', batch: 6, title: '界面图标', grid: 'L24', kind: 'sprite', bg: 'transparent', align: 'center', art: 'icon', cells: UI_ICONS.map(f => ({ id: f.id, cn: f.cn, desc: f.desc, target: f.size })) });
  add({ key: 'grade_frames', batch: 6, title: '品阶边框', grid: 'S16', kind: 'ui', bg: 'transparent', cells: Array.from({ length: 10 }, (_, i) => ({ id: `frame_g${i + 1}`, cn: `品阶边框·${C.GRADE_CN[i + 1]}`, desc: C.FRAME_DESC[i + 1], target: [36, 36], mode: 'nine', hollow: true })) });
  // ── 批次 7：世界地图（参考图重绘，地点位置不变） ──
  for (const w of WORLDS) if (REG['worldmap_' + w.id]) add({ key: 'worldmap_' + w.id, batch: 7, title: `世界地图·${w.name}`, grid: 'RMAP', kind: 'ref', sub: 'map', bg: 'none', cells: [{ id: 'worldmap_' + w.id, cn: w.name, desc: `${w.desc} ${C.MAP_LOOK[w.id] ?? ''}` }] });
  // ── 批次 8：人物分层精灵（参考图重绘，轮廓与标记色不变） ──
  for (const id of Object.keys(REG).filter(k => k.startsWith('char_') && k !== 'char_hair_5' /* 光头：几乎是空图层 */).sort((a, b) => C.charOrder(a) - C.charOrder(b))) add({ key: id, batch: 8, title: `人物图层·${C.CHAR_LAYER_CN(id)}`, grid: 'RCHR', kind: 'ref', sub: 'char', bg: 'none', cells: [{ id, cn: C.CHAR_LAYER_CN(id), desc: C.CHAR_LAYER_DESC(id) }] });
  for (const sh of sheets) if (sh.kind === 'ref') { sh.ref = `${REF_DIR}/${sh.file}.png`; }

  // 补全目标尺寸
  for (const s of sheets) for (const c of s.cells) {
    if (c.target) continue;
    if (c.id.startsWith('tile:') || c.id.startsWith('decor:')) c.target = [32, 32];
    else if (s.kind === 'fx') c.target = [64, 64];
    else c.target = size(c.id);
  }
  return sheets;
}

/** 某格在画布上的矩形（浮点，左上角起，行优先） */
export function cellRect(grid, i, canvas) {
  const g = GRIDS[grid], [W, H] = canvas ?? g.canvas, cw = W / g.cols, ch = H / g.rows;
  if (g.area) { const k = W / g.canvas[0]; return { x: g.area.x * k, y: g.area.y * k, w: g.area.w * k, h: g.area.h * k, col: 0, row: 0 }; }
  const col = i % g.cols, row = Math.floor(i / g.cols);
  return { x: col * cw, y: row * ch, w: cw, h: ch, col, row };
}
/** 特效表：第 r 个特效的第 f 帧 */
export const fxCell = (r, f) => r * 8 + f; // 每行 8 帧
export { GROUND, DECOR, PROPS };
