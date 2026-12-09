// 本地场景视图：在像素画布上绘制 buildScene 生成的地图，角色点按寻路、与建筑/NPC 交互，带昼夜、四季、天气与灵气粒子。
import { useEffect, useRef } from 'react';
import type { GameState, NPC } from '../../core/types';
import { monthOf } from '../../core/time';
import { hashSeed } from '../../core/rng';
import { Assets } from '../assets';
import { fitCanvas, loop, findPath, getQuality, QUALITY } from '../canvas';
import { drawChar, appearanceOfPlayer, appearanceOfNpc, preloadCharacters, type Appearance, type CharAnim } from '../characters';
import { buildScene, sceneKey, weatherOf, GROUND_TILES, DECOR_TILES, type LocalScene, type SceneObject, type SceneTarget, type Weather } from './scene';

const TS = 32, LOGICAL_W = 260;
const M1 = [0x3a003a, 0x6a006a, 0xa000a0, 0xd800d8, 0xff5cff], M2 = [0x003a3a, 0x006a6a, 0x00a0a0, 0x00d8d8, 0x5cffff];
const SHADE = [-0.55, -0.3, 0, 0.25, 0.5];
const EDGE_DIRS = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];
/** 图块未加载时的纯色兜底 */
const FALLBACK: Record<string, string> = { grass0: '#2f6a46', grass1: '#2f6a46', grass2: '#2f6a46', dirt: '#9c6e44', stone: '#70787e', stone2: '#8d9a96', plank: '#9c6e44', sand: '#ead2a2', snow: '#fbf8ef', rock: '#2b3236', demon: '#4a1018', ruin: '#4a5258', water0: '#2c4a7a', cloud: '#fbf8ef', void: '#2a2140', star0: '#0b1114', lava0: '#b3402f', blood0: '#4a1018', farm: '#6b4a30', herbfield: '#3b2a22' };

/** 各地点的角色位置记忆：重新挂载后回到原处 */
const posMemory = new Map<string, { x: number; y: number }>();

interface Sprite { img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number; frames: number; sway: boolean; bob: boolean; fx: [string, number, number][] | null }
interface Actor {
  id: number; name: string; look: Appearance; x: number; y: number; tx: number; ty: number;
  path: { x: number; y: number }[] | null; pi: number; dir: 0 | 1 | 2 | 3; moving: boolean; wait: number; hold: boolean; phase: number;
}
interface Light { x: number; y: number; r: number }
type Sel = { kind: 'obj'; o: SceneObject } | { kind: 'npc'; a: Actor } | null;

interface PropMeta { x: number; y: number; w: number; h: number; top?: number; rc?: number; light?: [number, number]; fx?: [string, number, number][]; sway?: number; bob?: number }
const propMeta = (name: string): PropMeta | undefined => (Assets.meta('tiles_props')?.sprites as Record<string, PropMeta> | undefined)?.[name];

const recolorCache = new Map<string, HTMLCanvasElement | null>();
function shadeOf(hex: string, f: number): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return f < 0 ? [r * (1 + f), g * (1 + f), b * (1 + f)] : [r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f];
}
/** 把标记色阶替换为指定主/辅色，结果缓存 */
function recolor(key: string, img: HTMLImageElement, sx: number, sy: number, sw: number, sh: number, c1: string, c2: string): HTMLCanvasElement | null {
  const hit = recolorCache.get(key); if (hit !== undefined) return hit;
  let out: HTMLCanvasElement | null = null;
  try {
    const cv = document.createElement('canvas'); cv.width = sw; cv.height = sh;
    const c = cv.getContext('2d', { willReadFrequently: true })!; c.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const d = c.getImageData(0, 0, sw, sh), p = d.data, map = new Map<number, [number, number, number]>();
    M1.forEach((m, i) => map.set(m, shadeOf(c1, SHADE[i]))); M2.forEach((m, i) => map.set(m, shadeOf(c2, SHADE[i])));
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] !== 255) continue; const t = map.get((p[i] << 16) | (p[i + 1] << 8) | p[i + 2]);
      if (t) { p[i] = t[0]; p[i + 1] = t[1]; p[i + 2] = t[2]; }
    }
    c.putImageData(d, 0, 0); out = cv;
  } catch { out = null; }
  recolorCache.set(key, out); return out;
}
/** 解析物件精灵；素材未加载返回 null（稍后重试） */
function resolveSprite(name: string, c1?: string, c2?: string): Sprite | null {
  if (name.startsWith('bld_')) {
    const m = Assets.meta(name), img = Assets.get(name); if (!m || !img) return null;
    const def = m.def as [string, string] | undefined, frames = (m.frames as number | undefined) ?? 1;
    let src: CanvasImageSource = img;
    if (m.rc) src = recolor(`${name}|${c1}|${c2}`, img, 0, 0, img.width, img.height, c1 ?? def?.[0] ?? '#2f6f72', c2 ?? def?.[1] ?? '#c9a961') ?? img;
    return { img: src, sx: 0, sy: 0, sw: frames > 1 ? (m.frameW ?? img.width) : img.width, sh: img.height, frames, sway: false, bob: false, fx: (m.fx as Sprite['fx']) ?? null };
  }
  const pm = propMeta(name), img = Assets.get('tiles_props'); if (!pm || !img) return null;
  if (pm.rc) { const cv = recolor(`${name}|${c1}|${c2}`, img, pm.x, pm.y, pm.w, pm.h, c1 ?? '#b3402f', c2 ?? '#c9a961'); if (cv) return { img: cv, sx: 0, sy: 0, sw: pm.w, sh: pm.h, frames: 1, sway: false, bob: false, fx: null }; }
  return { img, sx: pm.x, sy: pm.y, sw: pm.w, sh: pm.h, frames: 1, sway: !!pm.sway, bob: !!pm.bob, fx: pm.fx ?? null };
}
/** 物件的像素尺寸（来自注册表，不需要图片已加载） */
function spriteSize(name: string): [number, number] {
  if (name.startsWith('bld_')) { const m = Assets.meta(name); return [((m?.frames as number) > 1 ? m?.frameW : m?.w) ?? TS * 2, m?.h ?? TS * 2]; }
  const pm = propMeta(name); return [pm?.w ?? TS, pm?.h ?? TS];
}
/** 精灵顶部的透明留白（像素） */
const spriteTop = (name: string): number => ((name.startsWith('bld_') ? Assets.meta(name)?.top : propMeta(name)?.top) as number | undefined) ?? 0;
let glowSprite: HTMLCanvasElement | null = null;
/** 硬边缘的阶梯光晕 */
function getGlow(): HTMLCanvasElement {
  if (glowSprite) return glowSprite;
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d')!;
  for (const [r, a] of [[16, 0.1], [12, 0.14], [8, 0.2], [4, 0.26]] as [number, number][]) {
    c.fillStyle = `rgba(255,214,140,${a})`;
    for (let y = -r; y < r; y++) { const hw = Math.floor(Math.sqrt(r * r - (y + 0.5) * (y + 0.5))); c.fillRect(16 - hw, 16 + y, hw * 2, 1); }
  }
  return (glowSprite = cv);
}
const seasonOf = (day: number) => { const m = monthOf(day); return m <= 3 ? 0 : m <= 6 ? 1 : m <= 9 ? 2 : 3; };
/** 夜色深度 0–1：子丑寅亥戌为夜，卯酉为晨昏 */
const nightOf = (hour: number) => [0.55, 0.55, 0.45, 0.2, 0, 0, 0, 0, 0, 0.22, 0.42, 0.52][((hour % 12) + 12) % 12];
const ANIM_WALK: CharAnim[] = ['walk_down', 'walk_up', 'walk_side', 'walk_side'], ANIM_IDLE: CharAnim[] = ['idle_down', 'idle_up', 'idle_side', 'idle_side'];

const NP = 150, MP = 20;
class Runtime {
  scene: LocalScene | null = null; region = ''; key = ''; rev = -1;
  player: Actor = { id: 0, name: '', look: null as unknown as Appearance, x: 0, y: 0, tx: 0, ty: 0, path: null, pi: 0, dir: 0, moving: false, wait: 0, hold: false, phase: 0 };
  pending: Sel = null; sel: Sel = null; retries = 0;
  actors: Actor[] = []; order: Actor[] = [];
  statics: SceneObject[] = []; flats: SceneObject[] = []; sprites = new Map<SceneObject, Sprite | null>(); dirty = true;
  lights: Light[] = []; season = -1; weather: Weather = 'clear'; wDay = -1;
  gsrc = new Int16Array(0); esrc = new Int16Array(16); dsrc = new Int16Array(0); gframes = 1;
  camX = 0; camY = 0; vw = LOGICAL_W; vh = 200; scale = 1; cssW = 0; cssH = 0;
  // 粒子池（屏幕空间）：位置、速度、种类、相位
  px = new Float32Array(NP); py = new Float32Array(NP); pvx = new Float32Array(NP); pvy = new Float32Array(NP); pph = new Float32Array(NP);
  // 打坐灵气（世界空间）
  mx = new Float32Array(MP); my = new Float32Array(MP); ml = new Float32Array(MP);
  cultivating = false;

  /** 载入/重建场景 */
  load(g: GameState) {
    const region = g.player.loc, sc = buildScene(g, region), same = this.region === region;
    this.scene = sc; this.region = region; this.key = sc.key; this.sprites.clear(); this.dirty = true; this.season = -1; this.wDay = -1;
    this.statics = sc.objects.filter(o => !o.flat).sort((a, b) => (a.y + a.h) - (b.y + b.h) || a.x - b.x);
    this.flats = sc.objects.filter(o => o.flat);
    // 光源
    this.lights = [];
    for (const o of sc.objects) {
      const [sw, sh] = spriteSize(o.sprite), ox = o.x * TS + ((o.w * TS - sw) >> 1), oy = (o.y + o.h) * TS - sh;
      if (o.sprite.startsWith('bld_')) for (const l of (Assets.meta(o.sprite)?.lights as [number, number, number][] | undefined) ?? []) this.lights.push({ x: ox + l[0], y: oy + l[1], r: l[2] });
      else { const l = propMeta(o.sprite)?.light; if (l) this.lights.push({ x: ox + l[0], y: oy + l[1], r: 26 }); }
    }
    // 玩家位置：同一地点重建时保持原位，否则取记忆或出生点
    const p = this.player, mem = same ? { x: p.tx, y: p.ty } : posMemory.get(region);
    const ok = mem && mem.x >= 0 && mem.y >= 0 && mem.x < sc.w && mem.y < sc.h && !sc.blocked[mem.y * sc.w + mem.x];
    const at = ok ? mem! : sc.spawn;
    p.tx = at.x; p.ty = at.y; p.x = at.x * TS + 16; p.y = at.y * TS + 26; p.path = null; p.moving = false; if (!same) p.dir = 1;
    this.pending = null; this.sel = null; this.actors = [];
    for (let i = 0; i < NP; i++) { this.px[i] = Math.random() * 400; this.py[i] = Math.random() * 400; this.pph[i] = Math.random() * 6.28; this.pvx[i] = 0; this.pvy[i] = 0; }
  }
  /** 同步在场 NPC（境界高者优先，数量受画质限制）与无名路人 */
  syncActors(g: GameState) {
    const sc = this.scene!, q = getQuality(), cap = q === 'low' ? 5 : q === 'high' ? 14 : 10;
    const list: NPC[] = [];
    for (const id in g.world.npcs) { const n = g.world.npcs[id]; if (n.alive && n.loc === this.region) list.push(n); }
    list.sort((a, b) => b.realm - a.realm || b.stage - a.stage || a.id - b.id); list.length = Math.min(list.length, cap);
    const keep = new Map<number, Actor>(); for (const a of this.actors) keep.set(a.id, a);
    const next: Actor[] = [];
    const spot = (k: number) => sc.npcSpots[k % sc.npcSpots.length];
    list.forEach((n, k) => {
      let a = keep.get(n.id);
      if (!a) { const s = spot(k * 2 + (hashSeed(this.region) & 7)); a = this.mkActor(n.id, n.name, appearanceOfNpc(n, g), s.x, s.y); }
      else { a.name = n.name; a.look = appearanceOfNpc(n, g); }
      next.push(a);
    });
    // 无名路人 / 弟子：宗门按弟子规模增减
    const st = sc.theme.sect ? g.world.sects[sc.theme.sect] : undefined, t = sc.theme.type;
    let amb = t === 'city' ? 4 : t === 'town' ? 3 : st ? Math.min(6, 2 + Math.floor((st.mass ?? 0) / 150)) : 0;
    if (q === 'low') amb = Math.min(amb, 2); amb = Math.max(0, Math.min(amb, sc.npcSpots.length - list.length));
    for (let k = 0; k < amb; k++) {
      const id = -1 - k; let a = keep.get(id);
      if (!a) {
        const h = hashSeed(this.region + ':amb' + k) >>> 0, s = spot(k * 3 + 1 + list.length);
        const outfit = sc.theme.style === 'demon' || t === 'demon' ? 'demon' : sc.theme.style === 'buddha' ? 'monk' : t === 'town' || !st ? 'cloth' : 'robe';
        const look: Appearance = { sex: (h & 1) as 0 | 1, skin: (h >> 1) % 3, hair: outfit === 'monk' ? 5 : (h >> 3) % 5, hairColor: (h >> 6) % 2, outfit, c1: st ? sc.theme.c1 : ['#6b4a30', '#4a5258', '#2f6a46', '#8a7340'][(h >> 8) % 4], c2: st ? sc.theme.c2 : '#c9a26b', weapon: 'none', aura: 0 };
        a = this.mkActor(id, '', look, s.x, s.y);
      }
      next.push(a);
    }
    this.actors = next;
  }
  mkActor(id: number, name: string, look: Appearance, tx: number, ty: number): Actor {
    return { id, name, look, x: tx * TS + 16, y: ty * TS + 26, tx, ty, path: null, pi: 0, dir: 0, moving: false, wait: 1 + Math.random() * 5, hold: false, phase: Math.random() * 10 };
  }
  blockedAt = (x: number, y: number) => { const s = this.scene!; return x < 0 || y < 0 || x >= s.w || y >= s.h || s.blocked[y * s.w + x] === 1; };
  /** 沿路径移动；到达终点返回 true */
  step(a: Actor, dt: number, speed: number): boolean {
    if (!a.path) { a.moving = false; return false; }
    let left = speed * dt;
    while (left > 0 && a.path && a.pi < a.path.length) {
      const n = a.path[a.pi], gx = n.x * TS + 16, gy = n.y * TS + 26, dx = gx - a.x, dy = gy - a.y, d = Math.abs(dx) + Math.abs(dy);
      if (Math.abs(dx) > Math.abs(dy)) a.dir = dx < 0 ? 2 : 3; else if (dy !== 0) a.dir = dy < 0 ? 1 : 0;
      if (d <= left) { a.x = gx; a.y = gy; a.tx = n.x; a.ty = n.y; a.pi++; left -= d; }
      else { a.x += Math.sign(dx) * Math.min(Math.abs(dx), left); if (dx === 0) a.y += Math.sign(dy) * left; left = 0; }
    }
    a.moving = true;
    if (a.path && a.pi >= a.path.length) { a.path = null; a.moving = false; return true; }
    return false;
  }
  walkTo(tx: number, ty: number): boolean {
    const p = this.player, s = this.scene!;
    if (p.tx === tx && p.ty === ty) { p.path = null; return true; }
    const path = findPath(s.w, s.h, this.blockedAt, p.tx, p.ty, tx, ty, 3000); if (!path) return false;
    // 行走中改道：先走完当前这一格
    if (p.moving && (p.x !== p.tx * TS + 16 || p.y !== p.ty * TS + 26)) path.unshift({ x: p.tx, y: p.ty });
    p.path = path; p.pi = 0; return true;
  }
  /** 走到物件旁：优先落脚点，其次占地四周最近的可达格 */
  approach(o: SceneObject): boolean {
    const p = this.player;
    if (!o.solid) return this.walkTo(o.ax, o.ay);
    const near = (x: number, y: number) => x >= o.x - 1 && x <= o.x + o.w && y >= o.y - 1 && y <= o.y + o.h && (x >= o.x && x < o.x + o.w || y >= o.y && y < o.y + o.h);
    if (near(p.tx, p.ty) && !p.moving) return true;
    if (!this.blockedAt(o.ax, o.ay) && this.walkTo(o.ax, o.ay)) return true;
    const c: { x: number; y: number }[] = [];
    for (let x = o.x - 1; x <= o.x + o.w; x++) for (let y = o.y - 1; y <= o.y + o.h; y++) if (near(x, y) && !this.blockedAt(x, y)) c.push({ x, y });
    c.sort((a, b) => Math.abs(a.x - p.tx) + Math.abs(a.y - p.ty) - Math.abs(b.x - p.tx) - Math.abs(b.y - p.ty));
    for (let i = 0; i < c.length && i < 6; i++) if (this.walkTo(c[i].x, c[i].y)) return true;
    return false;
  }
  approachNpc(a: Actor): boolean {
    const p = this.player; if (Math.abs(a.tx - p.tx) + Math.abs(a.ty - p.ty) <= 1 && !p.moving) return true;
    for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) if (!this.blockedAt(a.tx + dx, a.ty + dy) && this.walkTo(a.tx + dx, a.ty + dy)) return true;
    return false;
  }
  face(x: number, y: number) { const p = this.player, dx = x - p.x, dy = y - p.y; p.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 1 : 0; }
  /** 点按：世界像素坐标 */
  tap(wx: number, wy: number, onInteract: (t: SceneTarget) => void) {
    const s = this.scene; if (!s) return;
    for (const a of this.actors) a.hold = false;
    // NPC 优先
    let hitA: Actor | null = null;
    for (const a of this.actors) if (a.id > 0 && wx >= a.x - 12 && wx <= a.x + 12 && wy >= a.y - 42 && wy <= a.y + 4 && (!hitA || a.y > hitA.y)) hitA = a;
    if (hitA) {
      hitA.hold = true; this.sel = { kind: 'npc', a: hitA }; this.retries = 0;
      if (this.approachNpc(hitA)) { if (!this.player.path) { this.finish(onInteract, this.sel); } else this.pending = this.sel; }
      return;
    }
    let hitO: SceneObject | null = null;
    for (const o of s.objects) {
      if (!o.target) continue; const [sw, sh] = spriteSize(o.sprite), ox = o.x * TS + ((o.w * TS - sw) >> 1), top = (o.y + o.h) * TS - sh;
      if (wx >= Math.min(ox, o.x * TS) - 2 && wx <= Math.max(ox + sw, (o.x + o.w) * TS) + 2 && wy >= top - 12 && wy <= (o.y + o.h) * TS + 2 && (!hitO || o.y + o.h > hitO.y + hitO.h)) hitO = o;
    }
    if (hitO) {
      this.sel = { kind: 'obj', o: hitO };
      if (this.approach(hitO)) { if (!this.player.path) this.finish(onInteract, this.sel); else this.pending = this.sel; }
      return;
    }
    this.sel = null; this.pending = null;
    const tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
    if (!this.blockedAt(tx, ty)) this.walkTo(tx, ty);
  }
  finish(onInteract: (t: SceneTarget) => void, sel: Sel) {
    this.pending = null; if (!sel) return;
    if (sel.kind === 'npc') { this.face(sel.a.x, sel.a.y); sel.a.wait = 4; onInteract({ kind: 'npc', id: sel.a.id }); }
    else { const o = sel.o; if (o.solid) this.face((o.x + o.w / 2) * TS, (o.y + o.h / 2) * TS + 10); else this.player.dir = 0; if (o.target) onInteract(o.target); }
  }
  update(dt: number, g: GameState, onInteract: (t: SceneTarget) => void) {
    const s = this.scene!, p = this.player;
    this.cultivating = g.player.activity.kind === 'cultivate';
    if (this.step(p, dt, 76)) {
      posMemory.set(this.region, { x: p.tx, y: p.ty });
      const pend = this.pending;
      if (pend) {
        if (pend.kind === 'npc' && Math.abs(pend.a.tx - p.tx) + Math.abs(pend.a.ty - p.ty) > 1 && this.retries++ < 3 && this.approachNpc(pend.a) && p.path) { /* 对方走开了，再追几步 */ }
        else this.finish(onInteract, pend);
      }
    } else if (!p.moving) posMemory.set(this.region, { x: p.tx, y: p.ty });
    // NPC 闲逛
    for (const a of this.actors) {
      if (a.hold) { a.moving = false; continue; }
      if (a.path) { this.step(a, dt, 24); continue; }
      a.wait -= dt; if (a.wait > 0) continue;
      a.wait = 3 + Math.random() * 7;
      const t = s.npcSpots[Math.floor(Math.random() * s.npcSpots.length)];
      if (Math.abs(t.x - a.tx) + Math.abs(t.y - a.ty) > 9) continue;
      const path = findPath(s.w, s.h, this.blockedAt, a.tx, a.ty, t.x, t.y, 500); if (path && path.length) { a.path = path; a.pi = 0; }
    }
  }

  /** 季节/素材变化后重建图块查找表 */
  buildTables(season: number) {
    const s = this.scene!, gm = Assets.meta('tiles_ground'), dm = Assets.meta('tiles_decor');
    const gt = gm?.tiles ?? {}, cols = (gm?.cols as number) ?? 16, anims = (gm?.anims2 as Record<string, string[]> | undefined) ?? {};
    const snowy = s.theme.seasonal && season === 3 && monthOf(this.lastDay) >= 11;
    const remap = (n: string) => (snowy && n.startsWith('grass') ? 'snow' : n);
    this.gframes = 6; this.gsrc = new Int16Array(GROUND_TILES.length * this.gframes * 2).fill(-1);
    GROUND_TILES.forEach((n0, i) => {
      const n = remap(n0), fr = anims[n] ?? [n];
      for (let f = 0; f < this.gframes; f++) { const t = gt[fr[f % fr.length]]; if (t === undefined) continue; this.gsrc[(i * this.gframes + f) * 2] = (t % cols) * TS; this.gsrc[(i * this.gframes + f) * 2 + 1] = Math.floor(t / cols) * TS; }
    });
    const base = snowy && s.theme.base === 'grass' ? 'snow' : s.theme.base;
    this.esrc.fill(-1);
    if (base) EDGE_DIRS.forEach((d, i) => { const t = gt[`${base}_e${d}`]; if (t !== undefined) { this.esrc[i * 2] = (t % cols) * TS; this.esrc[i * 2 + 1] = Math.floor(t / cols) * TS; } });
    const dt = dm?.tiles ?? {}, dc = (dm?.cols as number) ?? 8;
    this.dsrc = new Int16Array((DECOR_TILES.length + 1) * 2).fill(-1);
    DECOR_TILES.forEach((n, i) => { const t = dt[n]; if (t !== undefined) { this.dsrc[(i + 1) * 2] = (t % dc) * TS; this.dsrc[(i + 1) * 2 + 1] = Math.floor(t / dc) * TS; } });
  }
  lastDay = 0;
  /** 季节换装：阔叶树秋红冬枯，松树覆雪 */
  seasonSprite(name: string): string {
    const s = this.scene!; if (!s.theme.seasonal) return name;
    if (this.season === 2 && name === 'broadleaf') return 'broadleaf_autumn';
    if (this.season === 3) { if (name === 'broadleaf') return 'broadleaf_winter'; if (name === 'pine') return 'pine_snow'; }
    return name;
  }
  spriteOf(o: SceneObject): Sprite | null {
    let sp = this.sprites.get(o);
    if (sp === undefined || (sp === null && this.dirty)) { sp = resolveSprite(this.seasonSprite(o.sprite), o.c1, o.c2); this.sprites.set(o, sp); }
    return sp;
  }
  drawObject(ctx: CanvasRenderingContext2D, o: SceneObject, t: number, fxOn: boolean) {
    const sp = this.spriteOf(o), bx = o.x * TS - this.camX, by = (o.y + o.h) * TS - this.camY;
    if (!sp) { // 素材未就绪：画简单占位，保证不崩
      if (o.sprite === 'cliff' || o.sprite === 'cliff_top') { ctx.fillStyle = '#2b3236'; ctx.fillRect(bx, by - TS, TS, TS); return; }
      ctx.fillStyle = o.target ? '#8a7340' : '#33474e'; ctx.fillRect(bx + 4, by - o.h * TS - 8, o.w * TS - 8, o.h * TS + 6); return;
    }
    const dx = bx + ((o.w * TS - sp.sw) >> 1); let dy = by - sp.sh;
    const frame = sp.frames > 1 ? Math.floor(t * 5) % sp.frames : 0;
    if (sp.bob) dy += Math.round(Math.sin(t * 2 + o.x * 1.7) * 2) - 2;
    if (sp.sway && fxOn) { // 树冠随风偏移 1px
      const off = Math.sin(t * 1.3 + o.x * 0.9 + o.y * 0.5) > 0.55 ? 1 : 0, cut = Math.floor(sp.sh * 0.6);
      ctx.drawImage(sp.img, sp.sx, sp.sy + cut, sp.sw, sp.sh - cut, dx, dy + cut, sp.sw, sp.sh - cut);
      ctx.drawImage(sp.img, sp.sx, sp.sy, sp.sw, cut, dx + off, dy, sp.sw, cut);
    } else ctx.drawImage(sp.img, sp.sx + frame * sp.sw, sp.sy, sp.sw, sp.sh, dx, dy, sp.sw, sp.sh);
    if (sp.fx && fxOn) for (const f of sp.fx) {
      const fx = dx + f[1], fy = dy + f[2], k = Math.floor(t * 9 + o.x * 3);
      if (f[0] === 'fire') { ctx.fillStyle = k % 3 === 0 ? '#fff6d8' : '#f3dc9a'; ctx.fillRect(fx - 1 + (k % 2), fy - 3 - (k % 3), 2, 2); ctx.fillStyle = '#e0624f'; ctx.fillRect(fx - 2 + (k % 3), fy - 1, 1, 1); ctx.fillRect(fx + 1 - (k % 2), fy - 5 - (k % 2), 1, 1); }
      else if (f[0] === 'smoke') { ctx.fillStyle = 'rgba(184,180,166,0.55)'; for (let j = 0; j < 3; j++) { const ph = (t * 0.5 + j / 3 + o.x * 0.37) % 1; ctx.fillRect(Math.round(fx + Math.sin(ph * 5 + j) * 2), Math.round(fy - ph * 14), 2, 2); } }
      else if (f[0] === 'beam') { ctx.fillStyle = 'rgba(255,246,216,0.5)'; for (let j = 0; j < 5; j++) { const ph = (t * 0.6 + j / 5) % 1; ctx.fillRect(fx - 8 + ((j * 7) % 16), Math.round(fy - ph * 54), 1, 3); } }
    }
  }
  drawActor(ctx: CanvasRenderingContext2D, a: Actor, t: number, isPlayer: boolean) {
    const x = Math.round(a.x - this.camX), y = Math.round(a.y - this.camY);
    if (x < -24 || y < -8 || x > this.vw + 24 || y > this.vh + 56) return;
    ctx.fillStyle = 'rgba(5,8,10,0.3)'; ctx.fillRect(x - 6, y - 2, 12, 3); ctx.fillRect(x - 4, y - 3, 8, 5);
    const med = isPlayer && this.cultivating && !a.moving;
    const anim: CharAnim = med ? 'meditate' : (a.moving ? ANIM_WALK : ANIM_IDLE)[a.dir];
    let ok = false;
    try { ok = drawChar(ctx, a.look, anim, t + a.phase, x, y, { flip: !med && a.dir === 2 }); } catch { ok = false; }
    if (!ok) { ctx.fillStyle = isPlayer ? '#7fe0d0' : '#c9a961'; ctx.fillRect(x - 5, y - 26, 10, 24); ctx.fillStyle = '#e2b999'; ctx.fillRect(x - 4, y - 34, 8, 8); }
  }
  draw(ctx: CanvasRenderingContext2D, t: number, dt: number, g: GameState) {
    const s = this.scene!, q = QUALITY[getQuality()], vw = this.vw, vh = this.vh, p = this.player;
    this.lastDay = g.day;
    const season = seasonOf(g.day);
    if (season !== this.season || this.dirty) { if (season !== this.season) this.sprites.clear(); this.season = season; this.buildTables(season); }
    if (this.wDay !== Math.floor(g.day)) { this.wDay = Math.floor(g.day); this.weather = weatherOf(g.day, this.region); }
    // 镜头跟随并夹在地图范围内（地图比视口小时居中）
    const mw = s.w * TS, mh = s.h * TS;
    this.camX = mw <= vw ? -((vw - mw) >> 1) : Math.max(0, Math.min(mw - vw, Math.round(p.x - vw / 2)));
    this.camY = mh <= vh ? -((vh - mh) >> 1) : Math.max(0, Math.min(mh - vh, Math.round(p.y - 14 - vh / 2)));
    const camX = this.camX, camY = this.camY;
    ctx.fillStyle = '#05080a'; ctx.fillRect(0, 0, vw, vh);

    // ── 地面（只画可见图块）──
    const gi = Assets.get('tiles_ground'), di = Assets.get('tiles_decor');
    const x0 = Math.max(0, Math.floor(camX / TS)), x1 = Math.min(s.w - 1, Math.floor((camX + vw) / TS)), y0 = Math.max(0, Math.floor(camY / TS)), y1 = Math.min(s.h - 1, Math.floor((camY + vh) / TS));
    const af = Math.floor(t * 2.2);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const k = ty * s.w + tx, gidx = s.ground[k], dx = tx * TS - camX, dy = ty * TS - camY;
      const o = (gidx * this.gframes + ((af + tx + ty) % this.gframes)) * 2, sx = this.gsrc[o];
      if (gi && sx >= 0) ctx.drawImage(gi, sx, this.gsrc[o + 1], TS, TS, dx, dy, TS, TS);
      else { ctx.fillStyle = FALLBACK[GROUND_TILES[gidx]] ?? '#2b3236'; ctx.fillRect(dx, dy, TS, TS); }
      const e = s.edge[k];
      if (e && gi) for (let b = 0; b < 8; b++) if (e & (1 << b) && this.esrc[b * 2] >= 0) ctx.drawImage(gi, this.esrc[b * 2], this.esrc[b * 2 + 1], TS, TS, dx, dy, TS, TS);
      const d = s.decor[k];
      if (d && di && this.dsrc[d * 2] >= 0) ctx.drawImage(di, this.dsrc[d * 2], this.dsrc[d * 2 + 1], TS, TS, dx, dy, TS, TS);
    }
    // ── 平铺物件（阵纹、蒲团）──
    for (const o of this.flats) if ((o.x + o.w) * TS > camX - 16 && o.x * TS < camX + vw + 16 && (o.y + o.h) * TS > camY - 16 && o.y * TS < camY + vh + 16) this.drawObject(ctx, o, t, q.light);
    // 选中环
    const sel = this.sel;
    if (sel) {
      const pulse = Math.floor(t * 3) % 2;
      ctx.fillStyle = '#f3dc9a';
      if (sel.kind === 'npc') { const ax = Math.round(sel.a.x - camX), ay = Math.round(sel.a.y - camY); this.ring(ctx, ax - 9 - pulse, ay - 4, 18 + pulse * 2, 7); }
      else { const o = sel.o; this.ring(ctx, o.x * TS - camX - 1 - pulse, o.y * TS - camY - 1 - pulse, o.w * TS + 2 + pulse * 2, o.h * TS + 2 + pulse * 2); }
    }
    // ── 物件与角色按 y 排序合并绘制 ──
    const ord = this.order; ord.length = 0; for (const a of this.actors) ord.push(a); ord.push(p);
    for (let i = 1; i < ord.length; i++) { const a = ord[i]; let j = i - 1; while (j >= 0 && ord[j].y > a.y) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = a; }
    let ai = 0;
    for (const o of this.statics) {
      const base = (o.y + o.h) * TS;
      while (ai < ord.length && ord[ai].y < base - 4) { this.drawActor(ctx, ord[ai], t, ord[ai] === p); ai++; }
      if (base < camY - 4 || o.y * TS > camY + vh + 140 || (o.x + o.w) * TS < camX - 48 || o.x * TS > camX + vw + 48) continue;
      this.drawObject(ctx, o, t, q.light);
    }
    while (ai < ord.length) { this.drawActor(ctx, ord[ai], t, ord[ai] === p); ai++; }
    this.dirty = false;

    // ── 打坐灵气 ──
    if (this.cultivating && !p.moving) for (let i = 0; i < MP; i++) {
      this.ml[i] -= dt;
      if (this.ml[i] <= 0) { this.ml[i] = 0.8 + Math.random() * 1.2; this.mx[i] = p.x - 14 + Math.random() * 28; this.my[i] = p.y - Math.random() * 10; }
      this.my[i] -= dt * 16; this.mx[i] += (p.x - this.mx[i]) * dt * 0.8;
      ctx.fillStyle = i % 3 ? '#7fe0d0' : '#c4f4ea'; ctx.fillRect(Math.round(this.mx[i] - camX), Math.round(this.my[i] - camY), i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
    // 点按目标的跳动箭头
    if (sel) {
      let ax: number, top: number;
      if (sel.kind === 'npc') { ax = sel.a.x; top = sel.a.y - 50; } else { const [, sh] = spriteSize(sel.o.sprite); ax = (sel.o.x + sel.o.w / 2) * TS; top = (sel.o.y + sel.o.h) * TS - sh + spriteTop(sel.o.sprite) - 8; }
      const bx = Math.round(ax - camX), byy = Math.round(Math.max(camY + 2, top) - camY + Math.abs(Math.sin(t * 5)) * 4);
      ctx.fillStyle = '#05080a'; ctx.fillRect(bx - 4, byy - 1, 9, 3); ctx.fillRect(bx - 3, byy + 2, 7, 2); ctx.fillRect(bx - 1, byy + 4, 3, 2);
      ctx.fillStyle = '#f3dc9a'; ctx.fillRect(bx - 3, byy, 7, 2); ctx.fillRect(bx - 2, byy + 2, 5, 1); ctx.fillRect(bx - 1, byy + 3, 3, 1); ctx.fillRect(bx, byy + 4, 1, 1);
    }

    // ── 氛围：世界色调、季节、昼夜、灯火、天气 ──
    if (s.theme.tint) { ctx.fillStyle = s.theme.tint; ctx.fillRect(0, 0, vw, vh); }
    if (s.theme.seasonal && season === 2) { ctx.fillStyle = 'rgba(201,130,60,0.08)'; ctx.fillRect(0, 0, vw, vh); }
    const night = s.theme.indoor ? 0 : nightOf(g.hour), dark = Math.max(night, s.theme.dark);
    if (q.light && dark > 0) {
      ctx.globalCompositeOperation = 'multiply';
      const k = 1 - dark; ctx.fillStyle = `rgb(${Math.round(255 * (0.25 + 0.75 * k))},${Math.round(255 * (0.3 + 0.7 * k))},${Math.round(255 * (0.5 + 0.5 * k))})`; ctx.fillRect(0, 0, vw, vh);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, dark * 1.6);
      const gl = getGlow();
      for (const l of this.lights) { const lx = l.x - camX, ly = l.y - camY; if (lx < -l.r || ly < -l.r || lx > vw + l.r || ly > vh + l.r) continue; ctx.drawImage(gl, Math.round(lx - l.r), Math.round(ly - l.r), l.r * 2, l.r * 2); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    } else if (!q.light && dark > 0.3) { ctx.fillStyle = 'rgba(11,17,40,0.28)'; ctx.fillRect(0, 0, vw, vh); }
    if (q.weather) this.particles(ctx, t, dt, season, night);
  }
  /** 像素方框（四角） */
  ring(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    const L = 5; ctx.fillRect(x, y, L, 1); ctx.fillRect(x, y, 1, L); ctx.fillRect(x + w - L, y, L, 1); ctx.fillRect(x + w - 1, y, 1, L);
    ctx.fillRect(x, y + h - 1, L, 1); ctx.fillRect(x, y + h - L, 1, L); ctx.fillRect(x + w - L, y + h - 1, L, 1); ctx.fillRect(x + w - 1, y + h - L, 1, L);
  }
  /** 天气与环境粒子：固定对象池，屏幕空间循环 */
  particles(ctx: CanvasRenderingContext2D, t: number, dt: number, season: number, night: number) {
    const s = this.scene!, th = s.theme, vw = this.vw, vh = this.vh, mul = QUALITY[getQuality()].particles, w = this.weather;
    // 大块雾/云/血雾：几条缓慢漂移的半透明色带
    if (w === 'mist' || w === 'bloodmist' || w === 'cloud') {
      ctx.fillStyle = w === 'bloodmist' ? 'rgba(179,64,47,0.10)' : w === 'cloud' ? 'rgba(251,248,239,0.14)' : 'rgba(184,180,166,0.11)';
      for (let i = 0; i < 6; i++) {
        const bw = 70 + (i * 37) % 60, bh = 10 + (i * 13) % 12, x = ((t * (4 + i * 1.7) + i * 97) % (vw + bw * 2)) - bw, y = (i * 61 + Math.sin(t * 0.2 + i) * 6) % vh;
        ctx.fillRect(Math.round(x), Math.round(y), bw, bh); ctx.fillRect(Math.round(x + 12), Math.round(y - 4), bw - 30, bh + 8);
      }
    }
    // 第一段：天气/季节飘落物
    let kind = 0, n = 0; // 1 雨 2 雪 3 花瓣 4 落叶
    if (w === 'rain') { kind = 1; n = 70; } else if (w === 'snow') { kind = 2; n = 60; }
    else if (th.seasonal && season === 0) { kind = 3; n = 14; } else if (th.seasonal && season === 2) { kind = 4; n = 14; }
    n = Math.min(100, Math.round(n * mul));
    for (let i = 0; i < n; i++) {
      if (kind === 1) { this.py[i] += dt * 260; this.px[i] -= dt * 40; } else if (kind === 2) { this.py[i] += dt * (18 + (i % 5) * 5); this.px[i] += Math.sin(t + this.pph[i]) * dt * 10; }
      else { this.py[i] += dt * (14 + (i % 4) * 4); this.px[i] += (Math.sin(t * 0.8 + this.pph[i]) * 12 + 8) * dt; }
      if (this.py[i] > vh) { this.py[i] = -4; this.px[i] = Math.random() * (vw + 40); } if (this.px[i] < -4) this.px[i] += vw + 8; if (this.px[i] > vw + 4) this.px[i] -= vw + 8;
      const x = Math.round(this.px[i]), y = Math.round(this.py[i]);
      if (kind === 1) { ctx.fillStyle = 'rgba(207,230,255,0.55)'; ctx.fillRect(x, y, 1, 5); }
      else if (kind === 2) { ctx.fillStyle = '#fbf8ef'; ctx.fillRect(x, y, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1); }
      else { ctx.fillStyle = kind === 3 ? (i % 2 ? '#ff9a6a' : '#f3d9c4') : (i % 2 ? '#e0624f' : '#c9a961'); ctx.fillRect(x, y, 2, 1); ctx.fillRect(x + (Math.sin(t * 3 + i) > 0 ? 1 : 0), y + 1, 1, 1); }
    }
    // 第二段：环境光点（灵气、萤火、余烬、浮尘、星屑）
    let amb = th.ambient, m = 0;
    if (amb === 'firefly' && night < 0.3) amb = 'leaf';
    if (amb === 'mote') m = Math.round(8 + th.qi * 6); else if (amb === 'firefly') m = 16; else if (amb === 'ember') m = 18; else if (amb === 'dust') m = 12; else if (amb === 'star') m = 22; else if (amb === 'leaf') m = th.seasonal && season === 1 ? 4 : 0;
    if (amb !== 'mote' && th.qi >= 2) { m = Math.max(m, 10); }
    m = Math.min(NP - 100, Math.round(m * mul));
    for (let j = 0; j < m; j++) {
      const i = 100 + j, up = amb === 'mote' || amb === 'ember' || (amb !== 'firefly' && amb !== 'dust' && amb !== 'star' && amb !== 'leaf');
      if (up) { this.py[i] -= dt * (6 + (j % 4) * 3); this.px[i] += Math.sin(t * 0.9 + this.pph[i]) * dt * 6; }
      else { this.px[i] += Math.sin(t * 0.5 + this.pph[i]) * dt * 7; this.py[i] += Math.cos(t * 0.4 + this.pph[i] * 1.3) * dt * 5; }
      if (this.py[i] < -3) { this.py[i] = vh + 2; this.px[i] = Math.random() * vw; } if (this.py[i] > vh + 3) this.py[i] = -2;
      if (this.px[i] < -3) this.px[i] = vw + 2; if (this.px[i] > vw + 3) this.px[i] = -2;
      const tw = Math.sin(t * 2.2 + this.pph[i] * 3); if (tw < -0.35) continue;
      ctx.fillStyle = amb === 'ember' ? (j % 3 ? '#e0624f' : '#f3dc9a') : amb === 'firefly' ? '#d2f5b0' : amb === 'dust' ? 'rgba(160,168,174,0.5)' : amb === 'star' ? (j % 3 ? '#cfe6ff' : '#e2d2ff') : j % 4 === 0 ? '#c4f4ea' : '#7fe0d0';
      ctx.fillRect(Math.round(this.px[i]), Math.round(this.py[i]), 1, 1); if (tw > 0.7 && amb !== 'dust') ctx.fillRect(Math.round(this.px[i]) - 1, Math.round(this.py[i]), 3, 1);
    }
  }
  /** 高清叠层：名称标签（文字不走像素缩放，保持清晰） */
  drawHud(ctx: CanvasRenderingContext2D, dpr: number) {
    const s = this.scene!, sc = this.scale;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.font = '600 11px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.lineJoin = 'round'; ctx.lineWidth = 3;
    const label = (text: string, wx: number, wy: number, col: string) => {
      const x = Math.round((wx - this.camX) * sc), y = Math.round((wy - this.camY) * sc);
      if (x < -40 || x > this.cssW + 40 || y < 4 || y > this.cssH + 8) return;
      ctx.strokeStyle = 'rgba(5,8,10,0.85)'; ctx.strokeText(text, x, Math.max(13, y)); ctx.fillStyle = col; ctx.fillText(text, x, Math.max(13, y));
    };
    for (const o of s.objects) {
      if (!o.target || !o.label) continue; const [, sh] = spriteSize(o.sprite), sel = this.sel?.kind === 'obj' && this.sel.o === o;
      label(o.label, (o.x + o.w / 2) * TS, (o.y + o.h) * TS - sh + spriteTop(o.sprite) - 1 - (sel ? 12 : 0), sel ? '#fff6d8' : o.target.kind === 'exit' || o.target.kind === 'explore' ? '#c4f4ea' : '#f3dc9a');
    }
    for (const a of this.actors) if (a.name) label(a.name, a.x, a.y - 44 - (this.sel?.kind === 'npc' && this.sel.a === a ? 12 : 0), '#fbf8ef');
  }
}

export function LocalSceneView(props: { g: GameState; rev: number; onInteract: (t: SceneTarget) => void; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null), cvRef = useRef<HTMLCanvasElement>(null), hudRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props); propsRef.current = props;
  const rtRef = useRef<Runtime | null>(null);

  useEffect(() => {
    const box = boxRef.current, cv = cvRef.current, hud = hudRef.current; if (!box || !cv || !hud) return;
    const rt = (rtRef.current ??= new Runtime());
    const ctx = cv.getContext('2d'), hctx = hud.getContext('2d'); if (!ctx || !hctx) return;
    let dpr = 1;
    const resize = () => {
      const w = Math.max(1, box.clientWidth), h = Math.max(1, box.clientHeight), f = fitCanvas(cv, w, h, LOGICAL_W);
      rt.vw = f.w; rt.vh = f.h; rt.scale = f.scale; rt.cssW = w; rt.cssH = h;
      dpr = Math.min(3, window.devicePixelRatio || 1); hud.width = Math.round(w * dpr); hud.height = Math.round(h * dpr); hud.style.width = w + 'px'; hud.style.height = h + 'px';
      ctx.imageSmoothingEnabled = false;
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null; ro?.observe(box);
    // 预加载：图块、当前场景建筑、人物
    const preload = () => { const sc = rt.scene; void Assets.load(['tiles_ground', 'tiles_decor', 'tiles_props', ...(sc ? [...new Set(sc.objects.filter(o => o.sprite.startsWith('bld_')).map(o => o.sprite))] : [])]); };
    void preloadCharacters().catch(() => undefined);
    const unsub = Assets.subscribe(() => { rt.dirty = true; });
    const sync = () => {
      const { g, rev } = propsRef.current;
      if (rt.rev === rev && rt.scene && rt.region === g.player.loc) return;
      rt.rev = rev;
      // 只有地点或布局相关输入变化时才重建场景
      if (!rt.scene || rt.region !== g.player.loc || rt.key !== sceneKey(g, g.player.loc)) { rt.load(g); preload(); }
      rt.player.look = appearanceOfPlayer(g); rt.player.name = g.player.name; rt.syncActors(g);
    };
    const stop = loop((dt, t) => {
      try {
        sync(); if (!rt.scene) return;
        const { g, onInteract } = propsRef.current;
        rt.update(dt, g, onInteract); rt.draw(ctx, t, dt, g); rt.drawHud(hctx, dpr);
      } catch (e) { console.warn('[local-scene]', e); }
    });
    // 点按（移动超过阈值视为拖动，不触发）
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 12) { down = null; return; }
      down = null; const r = cv.getBoundingClientRect();
      rt.tap((e.clientX - r.left) / rt.scale + rt.camX, (e.clientY - r.top) / rt.scale + rt.camY, t => propsRef.current.onInteract(t));
    };
    box.addEventListener('pointerdown', onDown); box.addEventListener('pointerup', onUp);
    return () => { stop(); ro?.disconnect(); unsub(); box.removeEventListener('pointerdown', onDown); box.removeEventListener('pointerup', onUp); };
  }, []);

  return (
    <div ref={boxRef} className={props.className} style={{ position: 'relative', overflow: 'hidden', width: '100%', height: '100%', touchAction: 'manipulation', background: '#05080a' }}>
      <canvas ref={cvRef} style={{ position: 'absolute', left: 0, top: 0, imageRendering: 'pixelated' }} />
      <canvas ref={hudRef} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} />
    </div>
  );
}
