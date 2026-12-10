// 可探索的像素世界地图：整张世界绘卷 + 镜头拖拽/缩放 + 路线、地点节点、玩家行走、世界事件与环境动画。
// 纯函数（坐标换算、路线查询、命中测试）一并导出，供测试与其它界面使用。
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GameState, RegionDef } from '../../core/types';
import { REGION, regionsOf } from '../../data/regions';
import { lvOf } from '../../data/realms';
import { SECT_THEME } from '../../data/sects';
import { Assets } from '../assets';
import { QUALITY, getQuality, loop } from '../canvas';
import { appearanceOfPlayer, drawChar } from '../characters';
import type { CharAnim } from '../characters';

// ───────────────────────── 纯函数：坐标与路线 ─────────────────────────
/** 世界绘卷的原生像素尺寸与边距（与 scripts/generate-assets/worldmap.mjs 保持一致） */
export const MAP_W = 480, MAP_H = 624, MAP_MX = 20, MAP_MY = 24;
export const ZOOM_MIN = 1, ZOOM_MAX = 3;

export interface Pt { px: number; py: number }
export interface Camera { /** 视口中心对应的地图像素 */ cx: number; cy: number; zoom: number }
export type NodeState = 'known' | 'unknown';

/** 地点在世界绘卷上的像素坐标（由 0–100 的百分比坐标换算）；地点不存在时返回 null */
export function regionPx(regionId: string): Pt | null {
  const r = REGION[regionId];
  if (!r) return null;
  return {
    px: Math.round(MAP_MX + (r.x / 100) * (MAP_W - 2 * MAP_MX)),
    py: Math.round(MAP_MY + (r.y / 100) * (MAP_H - 2 * MAP_MY)),
  };
}

/** 两地之间的直达路程（天）；不相邻返回 null */
export function routeDays(from: string, to: string): number | null {
  const a = REGION[from], b = REGION[to];
  if (!a || !b) return null;
  const l = a.links.find(k => k.to === to) ?? b.links.find(k => k.to === from);
  return l ? l.days : null;
}

function hash3(x: number, y: number, s: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** 路线上的一点（t∈[0,1]，从 from 到 to）。路线是与绘卷上道路一致的二次贝塞尔弧线。 */
export function routePoint(from: string, to: string, t: number): Pt | null {
  const pf = regionPx(from), pt = regionPx(to);
  if (!pf || !pt) return null;
  // 绘卷生成时以 id 较小的一端为起点计算弯曲方向，这里保持同样的顺序
  const swap = from > to, a = swap ? pt : pf, b = swap ? pf : pt, tt = swap ? 1 - t : t;
  const len = Math.hypot(b.px - a.px, b.py - a.py) || 1;
  const bend = (hash3(a.px, b.py, 77) - 0.5) * len * 0.3;
  const mx = (a.px + b.px) / 2 - ((b.py - a.py) / len) * bend, my = (a.py + b.py) / 2 + ((b.px - a.px) / len) * bend;
  const u = 1 - tt;
  return { px: u * u * a.px + 2 * u * tt * mx + tt * tt * b.px, py: u * u * a.py + 2 * u * tt * my + tt * tt * b.py };
}

/** 某层世界当前可见的节点：已发现的为 known；与已发现地点相邻、且非隐藏的未发现地点为 unknown（显示为「?」） */
export function visibleNodes(world: number, discovered: readonly string[]): Map<string, NodeState> {
  const known = new Set(discovered), out = new Map<string, NodeState>();
  for (const r of regionsOf(world)) {
    if (known.has(r.id)) out.set(r.id, 'known');
    else if (!r.hidden && r.links.some(l => known.has(l.to))) out.set(r.id, 'unknown');
  }
  return out;
}

/** 两端都已发现的路线（每条只出现一次） */
export function visibleRoutes(world: number, discovered: readonly string[]): { from: string; to: string; days: number }[] {
  const known = new Set(discovered), out: { from: string; to: string; days: number }[] = [];
  for (const r of regionsOf(world)) {
    if (!known.has(r.id)) continue;
    for (const l of r.links) {
      const o = REGION[l.to];
      if (o && o.world === world && known.has(o.id) && r.id < o.id) out.push({ from: r.id, to: o.id, days: l.days });
    }
  }
  return out;
}

/** 距离地图像素 (px,py) 最近的可见节点；超出 maxDist（地图像素）返回 null */
export function nearestRegion(world: number, px: number, py: number, discovered: readonly string[], maxDist = 28): string | null {
  let best: string | null = null, bd = maxDist;
  for (const id of visibleNodes(world, discovered).keys()) {
    const p = regionPx(id)!;
    const d = Math.hypot(p.px - px, p.py - py);
    if (d <= bd) { bd = d; best = id; }
  }
  return best;
}

/** 危险提示：地点建议等级与玩家总等级之差 → 绿/黄/红 */
export function dangerLevel(danger: number, playerLv: number): 0 | 1 | 2 {
  const d = danger - playerLv;
  return d <= 0 ? 0 : d <= 4 ? 1 : 2;
}

/** 把镜头限制在地图范围内；视口比地图大时居中 */
export function clampCamera(cam: Camera, vw: number, vh: number): Camera {
  const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(cam.zoom)));
  const hw = vw / (2 * zoom), hh = vh / (2 * zoom);
  const cx = hw * 2 >= MAP_W ? MAP_W / 2 : Math.max(hw, Math.min(MAP_W - hw, cam.cx));
  const cy = hh * 2 >= MAP_H ? MAP_H / 2 : Math.max(hh, Math.min(MAP_H - hh, cam.cy));
  return { cx, cy, zoom };
}
/** 屏幕（视口内 CSS 像素）→ 地图像素 */
export function screenToMap(cam: Camera, vw: number, vh: number, sx: number, sy: number): Pt {
  return { px: cam.cx + (sx - vw / 2) / cam.zoom, py: cam.cy + (sy - vh / 2) / cam.zoom };
}
/** 地图像素 → 屏幕（视口内 CSS 像素） */
export function mapToScreen(cam: Camera, vw: number, vh: number, px: number, py: number): { x: number; y: number } {
  return { x: (px - cam.cx) * cam.zoom + vw / 2, y: (py - cam.cy) * cam.zoom + vh / 2 };
}
/** 以屏幕点 (sx,sy) 为锚点改变缩放，锚点下的地图位置保持不动 */
export function zoomAt(cam: Camera, vw: number, vh: number, zoom: number, sx: number, sy: number): Camera {
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(zoom)));
  const m = screenToMap(cam, vw, vh, sx, sy);
  return clampCamera({ cx: m.px - (sx - vw / 2) / z, cy: m.py - (sy - vh / 2) / z, zoom: z }, vw, vh);
}

// ───────────────────────── 绘制辅助 ─────────────────────────
const DANGER_COLORS = ['#8fd68a', '#f3dc9a', '#e0624f'];
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
/** 5×7 的像素问号 */
const QMARK = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];

let cloudSprite: HTMLCanvasElement | null = null;
/** 云朵精灵（硬边缘像素团），只生成一次 */
function getCloud(): HTMLCanvasElement | null {
  if (cloudSprite || typeof document === 'undefined') return cloudSprite;
  const c = document.createElement('canvas'); c.width = 64; c.height = 24;
  const x = c.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#fff';
  const blobs = [[14, 15, 12, 6], [28, 11, 14, 9], [44, 14, 15, 7], [34, 17, 22, 5], [20, 9, 8, 5]];
  for (let py = 0; py < 24; py++) for (let px = 0; px < 64; px++) {
    if (blobs.some(([bx, by, rx, ry]) => ((px - bx) / rx) ** 2 + ((py - by) / ry) ** 2 <= 1)) x.fillRect(px, py, 1, 1);
  }
  cloudSprite = c;
  return c;
}

interface ViewState {
  cam: Camera; vw: number; vh: number; dpr: number;
  /** 镜头是否已按当前世界初始化 */ camWorld: number;
  follow: boolean; wasTravel: boolean; travelP: number;
  pointers: Map<number, { x: number; y: number }>;
  drag: { x: number; y: number; moved: number; t: number; multi: boolean } | null;
  pinch: { d: number } | null;
  wheelAt: number; dirty: boolean;
}
type Props = { g: GameState; rev: number; world: number; selected?: string; onSelect: (regionId: string) => void; className?: string; /** 显示势力范围 */ overlay?: boolean };

/** 玩家在地图上的位置与朝向（赶路中沿路线插值） */
function playerOnMap(g: GameState, world: number, p: number): { pos: Pt; moving: boolean; dx: number; dy: number } | null {
  const a = g.player.activity;
  if (a.kind === 'travel') {
    const rf = REGION[a.from], rt = REGION[a.to];
    if (rf && rt && rf.world === world && rt.world === world) {
      const pos = routePoint(a.from, a.to, p), nxt = routePoint(a.from, a.to, Math.min(1, p + 0.02));
      if (pos && nxt) return { pos, moving: true, dx: nxt.px - pos.px, dy: nxt.py - pos.py };
    }
    const at = rf && rf.world === world ? regionPx(a.from) : null;
    return at ? { pos: at, moving: false, dx: 0, dy: 0 } : null;
  }
  const r = REGION[g.player.loc];
  if (!r || r.world !== world) return null;
  return { pos: regionPx(r.id)!, moving: false, dx: 0, dy: 0 };
}

function initialCamera(g: GameState, world: number, vw: number, vh: number, zoom: number): Camera {
  const me = playerOnMap(g, world, 0);
  let cx = MAP_W / 2, cy = MAP_H / 2;
  if (me) { cx = me.pos.px; cy = me.pos.py; }
  else {
    const ids = [...visibleNodes(world, g.player.discovered).keys()];
    const pts = (ids.length ? ids : regionsOf(world).filter(r => !r.hidden).map(r => r.id)).map(id => regionPx(id)!);
    if (pts.length) { cx = pts.reduce((s, p) => s + p.px, 0) / pts.length; cy = pts.reduce((s, p) => s + p.py, 0) / pts.length; }
  }
  return clampCamera({ cx, cy, zoom }, vw, vh);
}

// ───────────────────────── 主绘制 ─────────────────────────
function render(ctx: CanvasRenderingContext2D, st: ViewState, props: Props, t: number) {
  const { g, world, selected } = props;
  const { vw, vh, dpr } = st, cam = st.cam, z = cam.zoom;
  const q = QUALITY[getQuality()];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#05080a';
  ctx.fillRect(0, 0, vw, vh);
  // 对齐到设备像素，避免缩放后的像素格出现缝隙
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  const ox = snap(vw / 2 - cam.cx * z), oy = snap(vh / 2 - cam.cy * z);
  const SX = (px: number) => ox + px * z, SY = (py: number) => oy + py * z;
  const onScreen = (x: number, y: number, m: number) => x > -m && y > -m && x < vw + m && y < vh + m;

  // 1) 世界绘卷（只画视口内的部分）
  const mapId = 'worldmap_' + world, mapImg = Assets.get(mapId);
  const sx0 = Math.max(0, Math.floor(-ox / z)), sy0 = Math.max(0, Math.floor(-oy / z));
  const sx1 = Math.min(MAP_W, Math.ceil((vw - ox) / z)), sy1 = Math.min(MAP_H, Math.ceil((vh - oy) / z));
  if (mapImg && sx1 > sx0 && sy1 > sy0) {
    ctx.drawImage(mapImg, sx0, sy0, sx1 - sx0, sy1 - sy0, SX(sx0), SY(sy0), (sx1 - sx0) * z, (sy1 - sy0) * z);
  } else {
    ctx.fillStyle = '#121b1f';
    ctx.fillRect(SX(0), SY(0), MAP_W * z, MAP_H * z);
    ctx.fillStyle = '#70787e'; ctx.font = `12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(Assets.isFailed(mapId) ? '地图素材缺失' : '地图绘卷展开中…', vw / 2, vh / 2);
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(SX(0), SY(0), MAP_W * z, MAP_H * z); ctx.clip();

  // 2) 水面波光：少量闪烁的小亮点
  const meta = Assets.meta(mapId);
  if (mapImg && q.weather && meta && Array.isArray(meta.shimmer)) {
    const pts = meta.shimmer as [number, number][];
    ctx.fillStyle = typeof meta.shimmerColor === 'string' ? meta.shimmerColor : '#cfe6ff';
    for (let i = 0; i < pts.length; i++) {
      const ph = Math.sin(t * 1.3 + i * 2.39);
      if (ph < 0.55) continue;
      const x = SX(pts[i][0] + Math.round(Math.sin(t * 0.4 + i) * 2)), y = SY(pts[i][1]);
      if (!onScreen(x, y, 8)) continue;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x - z, y, z * 3, z);
      if (ph > 0.85) ctx.fillRect(x, y - z, z, z * 3);
    }
    ctx.globalAlpha = 1;
  }

  // 3) 缓慢飘移的云影
  const cloud = q.weather ? getCloud() : null;
  const clouds: { x: number; y: number; s: number }[] = [];
  if (cloud) {
    const n = getQuality() === 'high' ? 7 : 4, span = MAP_W + 260;
    for (let i = 0; i < n; i++) {
      const s = 2 + (i % 2);
      const x = ((i * 173 + t * (3 + (i % 3))) % span) - 130, y = ((i * 211) % (MAP_H + 60)) - 30 + Math.sin(t * 0.05 + i) * 6;
      clouds.push({ x, y, s });
      const dx = SX(Math.round(x)), dy = SY(Math.round(y)), w = 64 * s * z, h = 24 * s * z;
      if (dx > vw || dy > vh || dx + w < 0 || dy + h < 0) continue;
      ctx.globalAlpha = world >= 5 ? 0.08 : 0.16;
      ctx.globalCompositeOperation = world >= 5 ? 'lighter' : 'multiply';
      ctx.drawImage(cloud, dx, dy, w, h);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  // 4) 昼夜色调（g.hour 为时辰 0–11：0 子时深夜，6 午时正午）
  if (q.light && mapImg) {
    const light = Math.cos(((g.hour - 6) / 12) * Math.PI * 2);
    if (light < -0.2) { ctx.fillStyle = `rgba(12,22,64,${(0.12 + (-light - 0.2) * 0.3).toFixed(3)})`; ctx.fillRect(SX(0), SY(0), MAP_W * z, MAP_H * z); }
    else if (light < 0.3) { ctx.fillStyle = g.hour < 6 ? 'rgba(255,190,120,0.08)' : 'rgba(255,130,70,0.11)'; ctx.fillRect(SX(0), SY(0), MAP_W * z, MAP_H * z); }
  }
  ctx.restore();

  // 5) 路线：像素虚线
  const disc = g.player.discovered, nodes = visibleNodes(world, disc);
  const iz = Math.min(2, z);
  const dots = (from: string, to: string, step: number, size: number, color: string, march: number) => {
    const a = regionPx(from), b = regionPx(to);
    if (!a || !b) return;
    const n = Math.max(2, Math.round(Math.hypot(b.px - a.px, b.py - a.py) / step));
    for (let i = 1; i < n; i++) {
      const p = routePoint(from, to, (i + march) / n)!;
      const x = SX(Math.round(p.px)), y = SY(Math.round(p.py));
      if (!onScreen(x, y, 8)) continue;
      ctx.fillStyle = '#05080a'; ctx.fillRect(x - 1, y - 1, size + 2, size + 2);
      ctx.fillStyle = color; ctx.fillRect(x, y, size, size);
    }
  };
  for (const r of visibleRoutes(world, disc)) dots(r.from, r.to, 6, iz, '#e9e4d4', 0);
  const meRegion = g.player.activity.kind === 'travel' ? g.player.activity.from : g.player.loc;
  if (selected && nodes.has(selected) && selected !== meRegion && routeDays(meRegion, selected) !== null && REGION[meRegion]?.world === world) {
    dots(meRegion, selected, 5, iz * 2, '#f3dc9a', (t * 1.5) % 1);
  }
  if (g.player.activity.kind === 'travel') dots(g.player.activity.from, g.player.activity.to, 5, iz * 2, '#7fe0d0', (t * 1.5) % 1);

  // 6) 节点
  const lv = lvOf(g.player.realm, g.player.stage);
  const ring = (cx: number, cy: number, rx: number, ry: number, n: number, size: number, color: string, rot: number) => {
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rot;
      ctx.fillRect(Math.round(cx + Math.cos(a) * rx - size / 2), Math.round(cy + Math.sin(a) * ry - size / 2), size, size);
    }
  };
  const banners = new Map<string, string[]>();
  for (const s of Object.values(g.world.sects ?? {})) {
    const color = (SECT_THEME[s.def ?? s.id] ?? SECT_THEME[s.id])?.c1 ?? '#c9a961';
    for (const id of new Set([s.home, ...(s.territory ?? [])])) {
      if (nodes.get(id) !== 'known') continue;
      const list = banners.get(id) ?? [];
      if (!list.includes(color)) list.push(color);
      banners.set(id, list);
    }
  }
  const sorted = [...nodes.entries()].map(([id, state]) => ({ id, state, r: REGION[id] as RegionDef, p: regionPx(id)! })).sort((a, b) => a.p.py - b.p.py);
  const labels: { text: string; x: number; y: number; color: string }[] = [];
  // 势力范围：按地区归属的宗门着色
  if (props.overlay) for (const nd of sorted) {
    const own = g.world.regions[nd.id]?.owner, s = own ? g.world.sects[own] : undefined; if (!s?.alive) continue;
    let h = 0; for (let i = 0; i < own!.length; i++) h = (h * 31 + own!.charCodeAt(i)) % 360;
    const x = Math.round(SX(nd.p.px)), y = Math.round(SY(nd.p.py)); if (!onScreen(x, y, 80)) continue;
    ctx.fillStyle = s.align === 'demonic' ? 'rgba(200,40,60,0.28)' : `hsla(${h},70%,55%,0.26)`; ctx.beginPath(); ctx.arc(x, y, 34 * z / 2, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${Math.max(9, Math.round(5 * z))}px sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#05080a'; ctx.strokeText(s.name, x, y - 18 * z / 2); ctx.fillStyle = '#ffe7a3'; ctx.fillText(s.name, x, y - 18 * z / 2);
  }
  for (const nd of sorted) {
    const x = Math.round(SX(nd.p.px)), y = Math.round(SY(nd.p.py));
    if (!onScreen(x, y, 60)) continue;
    const sel = nd.id === selected;
    if (sel) {
      ring(x, y + 4 * iz, 17 * iz, 9 * iz, 16, iz * 2, '#05080a', t * 0.8);
      ring(x, y + 4 * iz, 17 * iz, 9 * iz, 16, iz, '#fff6d8', t * 0.8);
      // 四角取景框，随时间轻微开合
      const k = (15 + Math.round((Math.sin(t * 4) + 1) * 1)) * iz, L = 5 * iz, cyy = y - 2 * iz;
      for (const [sxn, syn] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx0 = x + sxn * k, cy0 = cyy + syn * k;
        ctx.fillStyle = '#05080a';
        ctx.fillRect(Math.min(cx0, cx0 - sxn * L) - 1, cy0 - 1, L + iz + 2, iz + 2);
        ctx.fillRect(cx0 - 1, Math.min(cy0, cy0 - syn * L) - 1, iz + 2, L + iz + 2);
        ctx.fillStyle = '#f3dc9a';
        ctx.fillRect(Math.min(cx0, cx0 - sxn * L), cy0, L + iz, iz);
        ctx.fillRect(cx0, Math.min(cy0, cy0 - syn * L), iz, L + iz);
      }
    }
    if (nd.state === 'unknown') {
      // 未探明之地：暗色圆盘上的问号
      ctx.globalAlpha = sel ? 1 : 0.85;
      ctx.fillStyle = '#05080a'; ctx.fillRect(x - 6 * iz, y - 7 * iz, 12 * iz, 14 * iz); ctx.fillRect(x - 7 * iz, y - 6 * iz, 14 * iz, 12 * iz);
      ctx.fillStyle = '#2a2140'; ctx.fillRect(x - 5 * iz, y - 6 * iz, 10 * iz, 12 * iz); ctx.fillRect(x - 6 * iz, y - 5 * iz, 12 * iz, 10 * iz);
      ctx.fillStyle = '#4a3a6a'; ctx.fillRect(x - 5 * iz, y - 5 * iz, 10 * iz, iz);
      ctx.fillStyle = '#e2d2ff';
      for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if (QMARK[j][i] === '#') ctx.fillRect(x + (i - 2.5) * iz, y + (j - 3.5) * iz, iz, iz);
      ctx.globalAlpha = 1;
      continue;
    }
    // 图标下的暗色底盘（让图标从同类地形里跳出来）+ 危险提示环
    const dc = DANGER_COLORS[dangerLevel(nd.r.danger, lv)];
    ctx.fillStyle = 'rgba(5,8,10,0.4)';
    for (let j = -5; j <= 5; j++) {
      const hw = Math.round(Math.sqrt(1 - (j * j) / 30.25) * 12);
      ctx.fillRect(x - hw * iz, y + (4 + j) * iz, hw * 2 * iz, iz);
    }
    ring(x, y + 4 * iz, 13 * iz, 6 * iz, 14, iz + 1, '#05080a', 0.2);
    ring(x, y + 4 * iz, 13 * iz, 6 * iz, 14, iz, dc, 0.2);
    // 图标
    const icon = Assets.get('mapicon_' + nd.r.type);
    if (icon) ctx.drawImage(icon, x - 12 * iz, y - 14 * iz, 24 * iz, 24 * iz);
    else { ctx.fillStyle = '#05080a'; ctx.fillRect(x - 4 * iz, y - 4 * iz, 8 * iz, 8 * iz); ctx.fillStyle = dc; ctx.fillRect(x - 3 * iz, y - 3 * iz, 6 * iz, 6 * iz); }
    // 宗门势力小旗
    const flags = banners.get(nd.id);
    if (flags) flags.slice(0, 3).forEach((c, k) => {
      const fx = x + (8 + k * 5) * iz, fy = y - 15 * iz - (k % 2) * 2 * iz;
      ctx.fillStyle = '#05080a'; ctx.fillRect(fx - iz, fy - iz, 6 * iz, 5 * iz); ctx.fillRect(fx - iz, fy, 3 * iz, 10 * iz);
      ctx.fillStyle = '#d4dade'; ctx.fillRect(fx, fy, iz, 9 * iz);
      const wave = Math.sin(t * 3 + k + nd.p.px) > 0 ? iz : 0;
      ctx.fillStyle = c; ctx.fillRect(fx + iz, fy, 3 * iz, 3 * iz - wave); ctx.fillRect(fx + iz, fy, 3 * iz + wave, 2 * iz);
    });
    labels.push({ text: nd.r.name, x, y: y + 12 * iz + 2, color: sel ? '#f3dc9a' : nd.id === g.player.loc ? '#c4f4ea' : '#fbf8ef' });
  }

  // 7) 世界事件
  for (const ev of g.world.events ?? []) {
    if (!ev.region || !nodes.has(ev.region)) continue;
    const p = regionPx(ev.region)!;
    const x = Math.round(SX(p.px)), y = Math.round(SY(p.py));
    if (!onScreen(x, y, 60)) continue;
    const secret = ev.kind.includes('secret');
    const pulse = (Math.sin(t * 4 + ev.id) + 1) / 2, bob = Math.round(Math.sin(t * 3 + ev.id) * 2);
    ring(x, y + 4 * iz, (15 + pulse * 5) * iz, (7 + pulse * 3) * iz, 12, iz, secret ? '#7fe0d0' : '#f3dc9a', -t);
    const img = Assets.get(secret ? 'mapicon_secret' : 'mapicon_event');
    const ex = x - 12 - 10 * iz, ey = y - 14 * iz - 20 + bob;
    ctx.globalAlpha = 0.7 + pulse * 0.3;
    if (img) ctx.drawImage(img, ex, ey, 24, 24);
    else { ctx.fillStyle = secret ? '#7fe0d0' : '#f3dc9a'; ctx.fillRect(ex + 8, ey + 8, 8, 8); }
    ctx.globalAlpha = 1;
  }

  // 8) 地名（清晰的小字 + 深色描边）
  const fs = z >= 2 ? 12 : 11;
  ctx.font = `bold ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = '#05080a';
  for (const l of labels) { ctx.strokeText(l.text, l.x, l.y); ctx.fillStyle = l.color; ctx.fillText(l.text, l.x, l.y); }

  // 9) 玩家
  const me = playerOnMap(g, world, st.travelP);
  if (me) {
    const off = me.moving ? 0 : 9 * iz;
    const x = Math.round(SX(me.pos.px)) + off, y = Math.round(SY(me.pos.py)) + (me.moving ? 4 : 7 * iz);
    let anim: CharAnim = 'idle_down', flip = false;
    if (me.moving) {
      if (g.player.realm >= 6) { anim = 'fly'; flip = me.dx < 0; }
      else if (Math.abs(me.dx) >= Math.abs(me.dy) * 0.7) { anim = 'walk_side'; flip = me.dx < 0; }
      else anim = me.dy < 0 ? 'walk_up' : 'walk_down';
    }
    let drawn = false;
    try { drawn = drawChar(ctx, appearanceOfPlayer(g), anim, t, x, y, { flip, scale: 1 }); } catch { drawn = false; }
    let top = y - 50;
    if (!drawn) {
      const pin = Assets.get('mapicon_player');
      if (pin) ctx.drawImage(pin, x - 12, y - 24, 24, 24);
      else { ctx.fillStyle = '#05080a'; ctx.fillRect(x - 5, y - 13, 10, 12); ctx.fillStyle = '#f3dc9a'; ctx.fillRect(x - 4, y - 12, 8, 10); }
      top = y - 28;
    }
    // 头顶跳动的小箭头，标明「你在这里」
    const by = top - 5 + Math.round(Math.sin(t * 5) * 2);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = '#05080a'; ctx.fillRect(x - 4 + k - 1, by + k - 1, 8 - k * 2 + 2, 3);
    }
    for (let k = 0; k < 4; k++) { ctx.fillStyle = k === 0 ? '#fff6d8' : '#f3dc9a'; ctx.fillRect(x - 4 + k, by + k, 8 - k * 2, 1); }
  }

  // 10) 高空薄云（位于节点之上，极淡）
  if (cloud && world < 5 && getQuality() === 'high') {
    ctx.globalAlpha = 0.1;
    for (const c of clouds) ctx.drawImage(cloud, SX(Math.round(c.x) - 14), SY(Math.round(c.y) - 18), 64 * c.s * z, 24 * c.s * z);
    ctx.globalAlpha = 1;
  }
}

// ───────────────────────── 组件 ─────────────────────────
const BTN: CSSProperties = {
  width: 36, height: 36, padding: 0, font: 'bold 20px/1 monospace', color: '#f3dc9a', background: '#121b1f',
  border: '2px solid #05080a', boxShadow: 'inset 0 0 0 1px #33474e', borderRadius: 0, cursor: 'pointer', touchAction: 'manipulation',
};

export function WorldMapView(props: Props) {
  const wrapRef = useRef<HTMLDivElement>(null), cvRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props); propsRef.current = props;
  const stRef = useRef<ViewState>({
    cam: { cx: MAP_W / 2, cy: MAP_H / 2, zoom: 2 }, vw: 0, vh: 0, dpr: 1, camWorld: -1, follow: false, wasTravel: false, travelP: 0,
    pointers: new Map(), drag: null, pinch: null, wheelAt: 0, dirty: true,
  });
  const [zoom, setZoomUi] = useState(2);

  const setCam = (cam: Camera) => {
    const st = stRef.current;
    st.cam = clampCamera(cam, st.vw, st.vh);
    if (st.cam.zoom !== zoom) setZoomUi(st.cam.zoom);
  };
  const stepZoom = (d: number, sx?: number, sy?: number) => {
    const st = stRef.current;
    setCam(zoomAt(st.cam, st.vw, st.vh, st.cam.zoom + d, sx ?? st.vw / 2, sy ?? st.vh / 2));
  };
  const recenter = () => {
    const st = stRef.current, p = propsRef.current;
    st.follow = p.g.player.activity.kind === 'travel';
    setCam(initialCamera(p.g, p.world, st.vw, st.vh, st.cam.zoom));
  };

  useEffect(() => {
    const wrap = wrapRef.current, cv = cvRef.current;
    if (!wrap || !cv) return;
    const st = stRef.current;
    const ctx = cv.getContext('2d');
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const vw = Math.max(1, Math.floor(r.width)), vh = Math.max(1, Math.floor(r.height));
      const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const dpr = getQuality() === 'low' ? 1 : Math.max(1, Math.min(3, Math.round(raw)));
      st.vw = vw; st.vh = vh; st.dpr = dpr;
      if (cv.width !== vw * dpr || cv.height !== vh * dpr) { cv.width = vw * dpr; cv.height = vh * dpr; }
      cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
      const p = propsRef.current;
      if (st.camWorld !== p.world) { st.cam = initialCamera(p.g, p.world, vw, vh, st.cam.zoom); st.camWorld = p.world; }
      else st.cam = clampCamera(st.cam, vw, vh);
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(wrap);
    void Assets.load(['mapicon_player', 'mapicon_event', 'mapicon_secret']);

    const stop = loop((dt, t) => {
      if (!ctx || st.vw < 2) return;
      const p = propsRef.current, a = p.g.player.activity;
      if (st.camWorld !== p.world) { st.cam = initialCamera(p.g, p.world, st.vw, st.vh, st.cam.zoom); st.camWorld = p.world; }
      // 赶路进度平滑过渡；开始赶路时镜头自动跟随
      if (a.kind === 'travel') {
        const target = a.total > 0 ? Math.max(0, Math.min(1, 1 - a.left / a.total)) : 1;
        if (!st.wasTravel) { st.travelP = target; st.follow = true; }
        else st.travelP += (target - st.travelP) * Math.min(1, dt * 4);
        st.wasTravel = true;
        if (st.follow && !st.drag) {
          const me = playerOnMap(p.g, p.world, st.travelP);
          if (me) {
            const k = Math.min(1, dt * 3);
            st.cam = clampCamera({ cx: st.cam.cx + (me.pos.px - st.cam.cx) * k, cy: st.cam.cy + (me.pos.py - st.cam.cy) * k, zoom: st.cam.zoom }, st.vw, st.vh);
          }
        }
      } else { st.wasTravel = false; st.travelP = 0; }
      try { render(ctx, st, p, t); } catch (e) { console.warn('[worldmap] 绘制失败', e); }
    });

    // 指针：单指拖拽、双指捏合、轻点选择
    const local = (e: PointerEvent | WheelEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pinchDist = () => { const [a, b] = [...st.pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      const p = local(e);
      st.pointers.set(e.pointerId, p);
      try { cv.setPointerCapture(e.pointerId); } catch { /* 忽略不支持的环境 */ }
      if (st.pointers.size === 1) st.drag = { x: p.x, y: p.y, moved: 0, t: performance.now(), multi: false };
      else if (st.pointers.size === 2) { st.pinch = { d: pinchDist() }; if (st.drag) st.drag.multi = true; }
    };
    const move = (e: PointerEvent) => {
      if (!st.pointers.has(e.pointerId)) return;
      const p = local(e), prev = st.pointers.get(e.pointerId)!;
      st.pointers.set(e.pointerId, p);
      if (st.pointers.size === 1 && st.drag) {
        st.drag.moved += Math.hypot(p.x - prev.x, p.y - prev.y);
        if (st.drag.moved > 6) {
          st.follow = false;
          st.cam = clampCamera({ cx: st.cam.cx - (p.x - prev.x) / st.cam.zoom, cy: st.cam.cy - (p.y - prev.y) / st.cam.zoom, zoom: st.cam.zoom }, st.vw, st.vh);
        }
      } else if (st.pointers.size === 2 && st.pinch) {
        const d = pinchDist(), ratio = d / (st.pinch.d || 1);
        if (ratio > 1.35 || ratio < 0.74) {
          const [a, b] = [...st.pointers.values()];
          const dz = ratio > 1 ? 1 : -1;
          st.cam = zoomAt(st.cam, st.vw, st.vh, st.cam.zoom + dz, (a.x + b.x) / 2, (a.y + b.y) / 2);
          setZoomUi(st.cam.zoom);
          st.pinch.d = d;
        }
      }
    };
    const up = (e: PointerEvent) => {
      if (!st.pointers.has(e.pointerId)) return;
      const p = local(e);
      st.pointers.delete(e.pointerId);
      if (st.pointers.size < 2) st.pinch = null;
      if (st.pointers.size === 0 && st.drag) {
        const d = st.drag; st.drag = null;
        if (e.type === 'pointerup' && !d.multi && d.moved <= 6 && performance.now() - d.t < 700) {
          const pr = propsRef.current, m = screenToMap(st.cam, st.vw, st.vh, p.x, p.y);
          // 图标中心略高于地点坐标，命中点相应上移；命中半径约 28 CSS 像素
          const id = nearestRegion(pr.world, m.px, m.py + 2, pr.g.player.discovered, Math.max(28, 15 * st.cam.zoom) / st.cam.zoom);
          if (id) pr.onSelect(id);
        }
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      if (now - st.wheelAt < 160 || e.deltaY === 0) return;
      st.wheelAt = now;
      const p = local(e);
      st.cam = zoomAt(st.cam, st.vw, st.vh, st.cam.zoom + (e.deltaY < 0 ? 1 : -1), p.x, p.y);
      setZoomUi(st.cam.zoom);
    };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', wheel, { passive: false });
    return () => {
      stop(); ro?.disconnect();
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up);
      cv.removeEventListener('wheel', wheel);
    };
  }, []);

  const wrapStyle: CSSProperties = { position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#05080a', touchAction: 'none', userSelect: 'none' };
  return (
    <div ref={wrapRef} className={props.className} style={wrapStyle}>
      <canvas ref={cvRef} style={{ display: 'block', imageRendering: 'pixelated', touchAction: 'none', cursor: 'grab' }} />
      <div style={{ position: 'absolute', right: 8, bottom: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <button type="button" style={{ ...BTN, opacity: zoom >= ZOOM_MAX ? 0.45 : 1 }} disabled={zoom >= ZOOM_MAX} aria-label="放大地图" onClick={() => stepZoom(1)}>+</button>
        <button type="button" style={{ ...BTN, opacity: zoom <= ZOOM_MIN ? 0.45 : 1 }} disabled={zoom <= ZOOM_MIN} aria-label="缩小地图" onClick={() => stepZoom(-1)}>−</button>
        <button type="button" style={{ ...BTN, fontSize: 13 }} aria-label="回到当前位置" onClick={recenter}>归位</button>
      </div>
    </div>
  );
}
