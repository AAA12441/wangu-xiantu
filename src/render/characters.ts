// 模块化像素人物：把身体 / 服装 / 发型 / 武器 / 饰品图层（scripts/generate-assets/characters.mjs 生成）
// 按外观合成并换色为一张离屏精灵表，再按动画帧绘制；同时负责人物身周的灵气 / 光环 / 法则异象。
// 纯逻辑部分（外观推导、帧表、色阶）不依赖 DOM，可在 node / vitest 下运行。
import type { GameState, NPC, Elem, PathId } from '../core/types';
import { Assets } from './assets';
import { SECT_THEME, type SectTheme } from '../data/sects';
import { REALMS } from '../data/realms';
import { ELEM_COLORS } from '../data/traits';
import { DAYS_YEAR } from '../core/time';

export interface Appearance {
  sex: 0 | 1; skin: number; hair: number; hairColor: number;
  outfit: string; c1: string; c2: string;               // 服装款式与主/辅色（#rrggbb）
  weapon?: 'none' | 'sword' | 'staff' | 'blade' | 'fan'; acc?: string;
  aura?: number;      // 0 无 1 微弱灵气 2 灵光 3 光环 4 法则异象
  auraColor?: string;
}
export type CharAnim = 'idle_down' | 'idle_side' | 'idle_up' | 'walk_down' | 'walk_side' | 'walk_up' | 'attack' | 'cast' | 'hurt' | 'dead' | 'meditate' | 'fly' | 'breakthrough';
export const FRAME_W = 32, FRAME_H = 48;
/** 精灵表列数 / 行数；帧内脚底锚点（脚底中心在第 16 列左缘、第 46 行上缘） */
export const SHEET_COLS = 8, SHEET_ROWS = 5, FOOT_X = 16, FOOT_Y = 46;

/** 动画表：所在行、起始列、帧数、帧率（t 以秒计，全部循环播放；一次性动作请传入动作开始后的秒数） */
export const ANIMS: Record<CharAnim, { row: number; from: number; n: number; fps: number }> = {
  walk_down: { row: 0, from: 0, n: 4, fps: 8 }, idle_down: { row: 0, from: 4, n: 2, fps: 2 },
  walk_side: { row: 1, from: 0, n: 4, fps: 8 }, idle_side: { row: 1, from: 4, n: 2, fps: 2 },
  walk_up: { row: 2, from: 0, n: 4, fps: 8 }, idle_up: { row: 2, from: 4, n: 2, fps: 2 },
  attack: { row: 3, from: 0, n: 3, fps: 10 }, cast: { row: 3, from: 3, n: 3, fps: 6 },
  hurt: { row: 3, from: 6, n: 1, fps: 1 }, dead: { row: 3, from: 7, n: 1, fps: 1 },
  meditate: { row: 4, from: 0, n: 2, fps: 1.5 }, fly: { row: 4, from: 2, n: 2, fps: 6 },
  breakthrough: { row: 4, from: 4, n: 2, fps: 5 },
};
/** 某动画播放一轮的时长（秒） */
export const animDuration = (anim: CharAnim) => ANIMS[anim].n / ANIMS[anim].fps;
/** 动画在时刻 t（秒）所处的帧（列、行） */
export function frameOf(anim: CharAnim, t: number): { col: number; row: number } {
  const a = ANIMS[anim] ?? ANIMS.idle_down;
  const k = Number.isFinite(t) ? Math.floor(Math.max(0, t) * a.fps) % a.n : 0;
  return { col: a.from + k, row: a.row };
}

// ---------- 可选项 ----------
/** 服装款式：布衣 / 道袍 / 劲装 / 法衣 / 魔袍 / 僧衣 / 华服 */
export const OUTFITS = ['cloth', 'robe', 'martial', 'fayi', 'demon', 'monk', 'noble'] as const;
export const OUTFIT_NAMES: Record<string, string> = { cloth: '布衣', robe: '道袍', martial: '劲装', fayi: '法衣', demon: '魔袍', monk: '僧衣', noble: '华服' };
/** 发型：0 束发髻 1 披肩长发 2 高马尾 3 双丫髻 4 短发 5 光头 6 束发冠 7 长发簪 */
export const HAIR_COUNT = 8;
export const HAIR_NAMES = ['束发髻', '披肩长发', '高马尾', '双丫髻', '短发', '光头', '束发冠', '长发簪'];
export const HAIR_BALD = 5;
export const WEAPONS = ['sword', 'staff', 'blade', 'fan'] as const;
export const ACCS = ['hat', 'mask', 'halo'] as const;
/** 肤色色阶（暗 → 亮）：白皙 / 自然 / 小麦 / 黝黑 / 苍白 */
export const SKIN_TONES: string[][] = [
  ['#b8876a', '#e2b999', '#f3d9c4', '#fff0e2'], ['#6e4636', '#b8876a', '#e2b999', '#f3d9c4'], ['#6b4a30', '#9c6e44', '#c9a26b', '#ead2a2'],
  ['#3b2a22', '#6b4a30', '#9c6e44', '#c9a26b'], ['#8d9a96', '#b8b4a6', '#e9e4d4', '#fbf8ef'],
];
/** 发色色阶（暗 → 亮）：0 黑 1 棕 2 银白 3 藏青 4 赤褐 5 紫 6 灰 */
export const HAIR_COLORS: string[][] = [
  ['#0b1114', '#121b1f', '#24343a', '#33474e'], ['#1e140e', '#3b2a22', '#6b4a30', '#9c6e44'], ['#70787e', '#a0a8ae', '#d4dade', '#fbf8ef'],
  ['#0e1830', '#1c2f4a', '#2c4a7a', '#4a7ab8'], ['#24080c', '#4a1018', '#7a2a22', '#b3402f'], ['#1a1428', '#2a2140', '#4a3a6a', '#7d6bb3'],
  ['#2b3236', '#4a5258', '#70787e', '#a0a8ae'],
];
/** 图层里的标记色（暗 → 亮），与 scripts/generate-assets/characters.mjs 的 MARKERS 保持一致 */
export const MARKERS = {
  skin: ['#4b004b', '#870087', '#c300c3', '#ff00ff'],
  c1: ['#004b00', '#008700', '#00c300', '#00ff00'],
  c2: ['#00004b', '#000087', '#0000c3', '#0000ff'],
  hair: ['#4b4b00', '#878700', '#c3c300', '#ffff00'],
};

// ---------- 颜色工具（纯函数） ----------
const rgbOf = (h: string): [number, number, number] => {
  const n = parseInt(/^#[0-9a-fA-F]{6}$/.test(h) ? h.slice(1) : '808080', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hexOf = (v: number[]) => '#' + v.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
/** 两色混合：k=0 得 a，k=1 得 b */
export function mixHex(a: string, b: string, k: number): string {
  const x = rgbOf(a), y = rgbOf(b);
  return hexOf(x.map((v, i) => v + (y[i] - v) * k));
}
/** 由目标色推导 4 阶色阶（暗 → 亮）：暗部略偏冷，亮部偏暖白；过暗 / 过亮的颜色自动留出层次 */
export function rampOf(color: string): string[] {
  const [r, g, b] = rgbOf(color), lum = 0.3 * r + 0.59 * g + 0.11 * b;
  const lift = Math.max(0, (56 - lum) / 56) * 0.16, drop = Math.max(0, (lum - 205) / 50) * 0.14;
  const warm = [255, 250, 236];
  const mix = (k: number, w: number) => [r, g, b].map((v, i) => Math.round(Math.max(0, Math.min(255, v * k * (1 - w) + warm[i] * w))));
  const cool = (v: number[]) => [Math.round(v[0] * 0.92), Math.round(v[1] * 0.96), Math.min(255, Math.round(v[2] * 1.04 + 4))];
  return [cool(mix(0.5 - drop, lift * 0.4)), cool(mix(0.74 - drop, lift * 0.7)), mix(1 - drop, lift), mix(1 - drop * 0.3, 0.3 + lift)].map(hexOf);
}

// ---------- 外观推导（纯函数，确定性） ----------
/** 整数哈希：同一 (种子, 盐) 恒得同一结果 */
function hash(seed: number, salt: number): number {
  let h = (seed | 0) ^ Math.imul(salt + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const pickH = <T>(arr: readonly T[], seed: number, salt: number): T => arr[hash(seed, salt) % arr.length];
/** 境界 → 灵气等级 */
export function auraOfRealm(realm: number): number { return realm < 4 ? 0 : realm <= 5 ? 1 : realm <= 7 ? 2 : realm <= 12 ? 3 : 4; }
const MUTED: [string, string][] = [
  ['#6b4a30', '#c9a26b'], ['#5c6460', '#b8b4a6'], ['#4a5258', '#8d9a96'], ['#3b2a22', '#9c6e44'], ['#1f4a3c', '#b8b4a6'], ['#1c2f4a', '#a0a8ae'],
];
const KIND_STYLE: Record<string, SectTheme['style']> = {
  sword: 'sword', alchemy: 'alchemy', beast: 'beast', formation: 'formation', demon: 'demon', clan: 'clan', alliance: 'city', holy: 'holy',
  buddha: 'buddha', body: 'forge', talisman: 'formation', forge: 'forge', soul: 'demon', merchant: 'city',
};
/** 宗门主题：先查内置宗门，再按世界中的宗门状态（玩家自建 / 动态生成的宗门）推导 */
function themeOf(sectId: string | undefined, g: GameState): SectTheme | null {
  if (!sectId) return null;
  if (SECT_THEME[sectId]) return SECT_THEME[sectId];
  const st = g.world?.sects?.[sectId];
  if (!st) return null;
  if (st.def && SECT_THEME[st.def]) return SECT_THEME[st.def];
  let s = 0; for (let i = 0; i < sectId.length; i++) s = Math.imul(s ^ sectId.charCodeAt(i), 16777619);
  const [c1, c2] = pickH(MUTED, s, 1);
  return { c1: st.align === 'demonic' ? mixHex(c1, '#24080c', 0.5) : mixHex(c1, '#4a7ab8', 0.35), c2, style: KIND_STYLE[st.kind] ?? 'city' };
}
/** 制服款式：宗门风格 + 境界 / 职位 */
function uniformOf(style: SectTheme['style'], realm: number, rank: number, seed: number): string {
  const high = rank >= 6 || realm >= 8;
  switch (style) {
    case 'demon': return 'demon';
    case 'buddha': return 'monk';
    case 'sword': case 'holy': return high ? 'fayi' : 'robe';
    case 'clan': return high ? 'fayi' : realm >= 6 ? 'noble' : 'robe';
    case 'city': return high ? 'fayi' : realm >= 6 ? 'noble' : realm < 4 ? 'cloth' : hash(seed, 11) % 2 ? 'robe' : 'martial';
    case 'forge': case 'beast': return high ? 'fayi' : 'martial';
    default: return high ? 'fayi' : 'robe';          // alchemy / formation
  }
}
function weaponOfPath(path: PathId | undefined, realm: number, seed: number): NonNullable<Appearance['weapon']> {
  switch (path) {
    case 'sword': return 'sword';
    case 'demon': return 'blade';
    case 'spell': case 'soul': case 'space': case 'time': return realm >= 4 ? 'staff' : 'none';
    case 'talisman': case 'formation': case 'dual': return 'fan';
    case 'buddha': return realm >= 6 ? 'staff' : 'none';
    case 'beast': case 'poison': return hash(seed, 12) % 2 ? 'blade' : 'none';
    case 'alchemy': return hash(seed, 12) % 3 === 0 ? 'fan' : 'none';
    default: return 'none';                           // body / forge 等：赤手空拳
  }
}
function hairOf(sex: 0 | 1, realm: number, elder: boolean, seed: number): number {
  if (sex === 1) return pickH(realm < 4 ? [3, 2, 1, 7] : [7, 7, 1, 2, 3], seed, 2);
  if (elder) return pickH([6, 6, 1, 0], seed, 2);
  return pickH(realm < 4 ? [4, 4, 0, 2] : [0, 0, 6, 1, 2], seed, 2);
}
function hairColorOf(ageRatio: number, cultivator: boolean, seed: number): number {
  if (ageRatio > 0.8) return 2;
  if (ageRatio > 0.6) return hash(seed, 3) % 3 === 0 ? 6 : 2;
  const k = hash(seed, 3) % 20;
  if (cultivator && k >= 17) return [3, 4, 5][k - 17];
  return k < 12 ? 0 : 1;
}
const skinOf = (seed: number) => [0, 0, 1, 1, 1, 1, 2, 2, 3][hash(seed, 4) % 9];

export function appearanceOfNpc(npc: NPC, g: GameState): Appearance {
  const seed = hash(Math.imul(npc.id | 0, 7919) ^ Math.imul(npc.portrait | 0, 104729) ^ npc.sex, 0);
  const realm = Math.max(0, Math.min(REALMS.length - 1, npc.realm | 0));
  const life = REALMS[realm].life + (npc.lifeBonus || 0);
  const ageRatio = life > 0 ? ((g.day - npc.born) / DAYS_YEAR) / life : 0;
  const th = themeOf(npc.sect, g), elder = npc.rank >= 6 || realm >= 8;
  let outfit: string, c1: string, c2: string;
  if (th) { outfit = uniformOf(th.style, realm, npc.rank, seed); c1 = th.c1; c2 = th.c2; }
  else {
    [c1, c2] = pickH(MUTED, seed, 5);
    outfit = elder ? 'fayi' : realm < 4 ? 'cloth' : npc.path === 'demon' || npc.path === 'soul' ? 'demon' : npc.path === 'buddha' ? 'monk'
      : npc.path === 'body' || npc.path === 'sword' || npc.path === 'beast' || npc.path === 'forge' ? 'martial' : 'robe';
  }
  // 性格微调配色
  if (npc.personality === 'ruthless' || npc.personality === 'scheming') c1 = mixHex(c1, '#121b1f', 0.28);
  else if (npc.personality === 'proud') c2 = mixHex(c2, '#f3dc9a', 0.3);
  else if (npc.personality === 'kind') c1 = mixHex(c1, '#e9e4d4', 0.12);
  const monk = outfit === 'monk';
  let acc: string | undefined;
  if (monk && realm >= 8) acc = 'halo';
  else if (outfit === 'demon' && (npc.personality === 'ruthless' || npc.personality === 'scheming') && hash(seed, 6) % 2 === 0) acc = 'mask';
  else if (!th && realm < 8 && (npc.personality === 'wild' || npc.personality === 'aloof' || npc.personality === 'cautious') && hash(seed, 6) % 3 === 0) acc = 'hat';
  let skin = skinOf(seed);
  if (outfit === 'demon' && hash(seed, 7) % 3 === 0) skin = 4;
  return {
    sex: npc.sex, skin, hair: monk ? HAIR_BALD : hairOf(npc.sex, realm, elder, seed), hairColor: hairColorOf(ageRatio, realm >= 4, seed),
    outfit, c1, c2, weapon: weaponOfPath(npc.path, realm, seed), acc,
    aura: auraOfRealm(realm), auraColor: ELEM_COLORS[npc.elem as Elem] ?? '#7fe0d0',
  };
}

export function appearanceOfPlayer(g: GameState): Appearance {
  const p = g.player, seed = hash(Math.imul((p.portrait | 0) + 1, 104729) ^ p.sex, 0);
  const realm = Math.max(0, Math.min(REALMS.length - 1, p.realm | 0));
  const life = REALMS[realm].life + (p.lifeBonus || 0);
  const ageRatio = life > 0 ? ((g.day - p.born) / DAYS_YEAR) / life : 0;
  const sectId = p.sect?.id ?? p.ownSect, th = themeOf(sectId, g), rank = p.sect?.rank ?? (p.ownSect ? 8 : 0);
  // 道途：取经验最高的一条
  let path: PathId | undefined, best = 0;
  for (const k of Object.keys(p.paths ?? {}) as PathId[]) { const v = p.paths[k] ?? 0; if (v > best) { best = v; path = k; } }
  let outfit: string, c1: string, c2: string;
  if (th) { outfit = uniformOf(th.style, realm, rank, seed); c1 = th.c1; c2 = th.c2; }
  else {
    outfit = realm >= 8 ? 'fayi' : realm < 4 ? 'cloth' : path === 'demon' || path === 'soul' ? 'demon' : path === 'body' ? 'martial' : 'robe';
    [c1, c2] = realm < 4 ? MUTED[hash(seed, 5) % 2] : outfit === 'demon' ? ['#2a2140', '#7a2a22'] : realm >= 8 ? ['#e9e4d4', '#4f9a96'] : ['#2f6f72', '#e9e4d4'];
  }
  let weapon: NonNullable<Appearance['weapon']> = 'none';
  if (p.equipped?.weapon !== undefined) {
    const w = weaponOfPath(path, Math.max(realm, 6), seed);
    weapon = w === 'none' ? 'sword' : w;
  }
  const monk = outfit === 'monk';
  let aura = auraOfRealm(realm);
  if (p.physique && p.physique !== 'fan') aura = Math.min(4, aura + 1);
  return {
    sex: p.sex, skin: skinOf(seed), hair: monk ? HAIR_BALD : hairOf(p.sex, Math.max(realm, 4), false, seed), hairColor: hairColorOf(ageRatio, realm >= 4, seed),
    outfit, c1, c2, weapon, acc: monk && realm >= 8 ? 'halo' : undefined,
    aura, auraColor: ELEM_COLORS[p.roots?.[0]?.elem as Elem] ?? '#7fe0d0',
  };
}

// ---------- 图层与合成 ----------
const safeOutfit = (o: string) => ((OUTFITS as readonly string[]).includes(o) ? o : 'cloth');
const safeHair = (n: number) => ((Math.floor(Number.isFinite(n) ? n : 0) % HAIR_COUNT) + HAIR_COUNT) % HAIR_COUNT;
const safeIdx = (n: number, len: number) => ((Math.floor(Number.isFinite(n) ? n : 0) % len) + len) % len;
/** 某外观用到的图层素材 ID（自下而上的绘制顺序） */
export function layersOf(a: Appearance): string[] {
  const ids = ['char_fx_fly', a.sex === 1 ? 'char_body_f' : 'char_body_m', 'char_outfit_' + safeOutfit(a.outfit)];
  const hair = safeHair(a.hair); if (hair !== HAIR_BALD) ids.push('char_hair_' + hair);
  if (a.weapon && a.weapon !== 'none' && (WEAPONS as readonly string[]).includes(a.weapon)) ids.push('char_weapon_' + a.weapon);
  if (a.acc && (ACCS as readonly string[]).includes(a.acc)) ids.push('char_acc_' + a.acc);
  return ids;
}
/** 合成缓存键（不含灵气，灵气是运行时绘制的） */
export function sheetKey(a: Appearance): string {
  return [a.sex, safeIdx(a.skin, SKIN_TONES.length), safeHair(a.hair), safeIdx(a.hairColor, HAIR_COLORS.length), safeOutfit(a.outfit), a.c1, a.c2, a.weapon ?? 'none', a.acc ?? ''].join('|');
}
/** 标记色 → 目标色 的换色表（键、值均为 0xRRGGBB） */
export function recolorMap(a: Appearance): Map<number, number> {
  const m = new Map<number, number>();
  const put = (mk: string[], ramp: string[]) => mk.forEach((c, i) => m.set(parseInt(c.slice(1), 16), parseInt(ramp[i].slice(1), 16)));
  put(MARKERS.skin, SKIN_TONES[safeIdx(a.skin, SKIN_TONES.length)]);
  put(MARKERS.hair, HAIR_COLORS[safeIdx(a.hairColor, HAIR_COLORS.length)]);
  put(MARKERS.c1, rampOf(a.c1)); put(MARKERS.c2, rampOf(a.c2));
  return m;
}

const SHEET_CAP = 80, GLOW_CAP = 32;
const sheets = new Map<string, HTMLCanvasElement>();
const glows = new Map<string, HTMLCanvasElement>();
function lruGet<T>(m: Map<string, T>, k: string): T | undefined { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; }
function lruPut<T>(m: Map<string, T>, k: string, v: T, cap: number) { m.set(k, v); while (m.size > cap) m.delete(m.keys().next().value as string); }
/** 合成并换色后的整张精灵表（8×5 帧）；图层尚未加载完时返回 null 并触发加载 */
export function getCharSheet(a: Appearance): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = sheetKey(a), hit = lruGet(sheets, key);
  if (hit) return hit;
  const ids = layersOf(a), imgs: HTMLImageElement[] = [];
  let ready = true;
  for (const id of ids) {
    const im = Assets.get(id);
    if (im) imgs.push(im); else if (!Assets.isFailed(id) || id.startsWith('char_body_') || id.startsWith('char_outfit_')) ready = false;
  }
  if (!ready) return null;
  const cv = document.createElement('canvas'); cv.width = FRAME_W * SHEET_COLS; cv.height = FRAME_H * SHEET_ROWS;
  const c = cv.getContext('2d', { willReadFrequently: true }); if (!c) return null;
  c.imageSmoothingEnabled = false;
  for (const im of imgs) c.drawImage(im, 0, 0);
  const map = recolorMap(a), data = c.getImageData(0, 0, cv.width, cv.height), d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const v = map.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    if (v !== undefined) { d[i] = v >> 16; d[i + 1] = (v >> 8) & 255; d[i + 2] = v & 255; }
  }
  c.putImageData(data, 0, 0);
  lruPut(sheets, key, cv, SHEET_CAP);
  return cv;
}
/** 灵光用的纯色剪影表（按外观 + 颜色缓存） */
function glowSheet(a: Appearance, sheet: HTMLCanvasElement, color: string): HTMLCanvasElement | null {
  const key = sheetKey(a) + '@' + color, hit = lruGet(glows, key);
  if (hit) return hit;
  const cv = document.createElement('canvas'); cv.width = sheet.width; cv.height = sheet.height;
  const c = cv.getContext('2d'); if (!c) return null;
  c.drawImage(sheet, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, cv.width, cv.height);
  lruPut(glows, key, cv, GLOW_CAP);
  return cv;
}
/** 清空合成缓存（切换存档 / 释放内存时调用） */
export function clearCharCache() { sheets.clear(); glows.clear(); }

/** 预加载全部人物图层 */
export function preloadCharacters(): Promise<void> { return Assets.load(Assets.list('char_')); }

// ---------- 灵气 ----------
const TAU = Math.PI * 2;
const frac = (x: number) => x - Math.floor(x);
/** 灵气粒子：全部由小矩形组成，位置只取决于 t；back=true 画在人物身后的部分 */
function drawAura(ctx: CanvasRenderingContext2D, lv: number, color: string, t: number, x: number, y: number, s: number, back: boolean) {
  ctx.fillStyle = color;
  const a0 = ctx.globalAlpha;
  if (lv === 1) {
    // 微弱灵气：几粒缓缓上飘的光点
    if (!back) for (let i = 0; i < 4; i++) {
      const ph = frac(t * 0.3 + i * 0.25), px = Math.round(Math.sin(i * 2.4 + t * 0.8) * 9), py = -4 - Math.round(ph * 30);
      ctx.globalAlpha = a0 * (1 - ph) * 0.7; ctx.fillRect(x + px * s, y + py * s, s, s);
    }
    ctx.globalAlpha = a0; return;
  }
  // 3 级：脚下旋转的光环；4 级：更大的符文环 + 反向内环
  if (lv >= 3) {
    const n = lv >= 4 ? 12 : 10, rx = lv >= 4 ? 19 : 13, ry = lv >= 4 ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const an = t * (lv >= 4 ? 1.1 : 1.6) + (i * TAU) / n, sn = Math.sin(an);
      if ((sn < 0) !== back) continue;
      ctx.globalAlpha = a0 * (0.45 + 0.4 * (sn + 1) / 2) * (i % 3 === 0 ? 1 : 0.7);
      const w = lv >= 4 && i % 3 === 0 ? 3 : 2;
      ctx.fillRect(x + Math.round(Math.cos(an) * rx - w / 2) * s, y + (Math.round(sn * ry) - 1) * s, w * s, (lv >= 4 && i % 3 === 0 ? 2 : 1) * s);
    }
    if (lv >= 4) for (let i = 0; i < 4; i++) {
      const an = -t * 1.9 + (i * TAU) / 4, sn = Math.sin(an);
      if ((sn < 0) !== back) continue;
      ctx.globalAlpha = a0 * 0.85; ctx.fillRect(x + Math.round(Math.cos(an) * 10 - 1) * s, y + (Math.round(sn * 3) - 1) * s, 2 * s, 2 * s);
    }
  }
  if (!back && lv >= 3) {
    // 升腾的光点 / 光束
    for (let i = 0; i < 4; i++) {
      const ph = frac(t * (lv >= 4 ? 0.9 : 0.5) + i * 0.25 + (i & 1) * 0.11), px = Math.round(Math.sin(i * 1.9 + 0.6) * (lv >= 4 ? 13 : 10));
      ctx.globalAlpha = a0 * (1 - ph) * 0.8;
      ctx.fillRect(x + px * s, y + (-2 - Math.round(ph * 38) - (lv >= 4 ? 4 : 0)) * s, s, (lv >= 4 ? 5 : 2) * s);
    }
  }
  ctx.globalAlpha = a0;
}

/** 以脚底中心 (x,y) 为锚点绘制当前帧；side 朝向默认朝右，flip=true 朝左；素材未就绪时不画并返回 false */
export function drawChar(ctx: CanvasRenderingContext2D, a: Appearance, anim: CharAnim, t: number, x: number, y: number, opt?: { flip?: boolean; scale?: number; alpha?: number }): boolean {
  const sheet = getCharSheet(a);
  if (!sheet) return false;
  const s = Math.max(1, Math.round(opt?.scale ?? 1)), f = frameOf(anim, t);
  const X = Math.round(x), Y = Math.round(y), tt = Number.isFinite(t) ? t : 0;
  const lv = anim === 'dead' ? 0 : Math.max(0, Math.min(4, Math.floor(a.aura ?? 0))), color = a.auraColor ?? '#7fe0d0';
  const a0 = ctx.globalAlpha, alpha = opt?.alpha === undefined ? 1 : Math.max(0, Math.min(1, opt.alpha));
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = a0 * alpha;
  if (lv >= 3) drawAura(ctx, lv, color, tt, X, Y, s, true);
  const sx = f.col * FRAME_W, sy = f.row * FRAME_H, dw = FRAME_W * s, dh = FRAME_H * s, dy = Y - FOOT_Y * s;
  const flip = !!opt?.flip;
  if (flip) { ctx.save(); ctx.translate(X, 0); ctx.scale(-1, 1); ctx.translate(-X, 0); }
  const dx = X - FOOT_X * s;
  if (lv >= 2) {
    // 灵光：纯色剪影向四周偏移 1 像素，随时间明灭
    const gl = glowSheet(a, sheet, color);
    if (gl) {
      const base = ctx.globalAlpha;
      ctx.globalAlpha = base * (0.4 + 0.25 * Math.sin(tt * 3)) * (lv >= 4 ? 1.25 : 1);
      ctx.drawImage(gl, sx, sy, FRAME_W, FRAME_H, dx - s, dy, dw, dh); ctx.drawImage(gl, sx, sy, FRAME_W, FRAME_H, dx + s, dy, dw, dh);
      ctx.drawImage(gl, sx, sy, FRAME_W, FRAME_H, dx, dy - s, dw, dh); ctx.drawImage(gl, sx, sy, FRAME_W, FRAME_H, dx, dy + s, dw, dh);
      ctx.globalAlpha = base;
    }
  }
  ctx.drawImage(sheet, sx, sy, FRAME_W, FRAME_H, dx, dy, dw, dh);
  if (flip) ctx.restore();
  if (lv >= 1) drawAura(ctx, lv, color, tt, X, Y, s, false);
  ctx.globalAlpha = a0;
  return true;
}
