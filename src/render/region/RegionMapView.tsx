// 地区地图：地形图块 + 道路 + 地点 + 战争迷雾。可拖动、双指/滚轮缩放、点选地点；移动时角色沿路线行走。
import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../../core/types';
import { Assets } from '../assets';
import { hashSeed } from '../../core/rng';
import { regionMap, fogMask, curSite, siteKnown, kindOf, siteName, siteGone, siteDanger, siteOpen, psites, siteState, type RegionMap, type Site } from '../../engine/sites';
import { envOf } from '../../engine/env';
import { lvOf } from '../../data/realms';
import { REGION } from '../../data/regions';

const TS = 16;
const GROUND: Record<number, string[]> = { 0: ['grass0', 'grass1', 'grass2'], 1: ['grass1', 'grass2'], 2: ['grass2', 'grass0'], 3: ['rock'], 4: ['water0'], 5: ['sand'], 6: ['grass2'], 7: ['sand'], 8: ['snow'], 9: ['lava0'], 10: ['void', 'star0'] };
const FALLBACK = ['#3d7a4a', '#2f6a46', '#5b7d4a', '#585f63', '#2f5d8c', '#d9c38e', '#4c5e3f', '#e2c98c', '#eef2f5', '#b5401f', '#1a1430'];
const WORLD_TREES: string[][] = [['pine', 'broadleaf', 'peach', 'bamboo'], ['pine', 'broadleaf', 'spirit_tree', 'bamboo'], ['spirit_tree', 'peach', 'broadleaf'], ['spirit_tree', 'pine_dark'], ['spirit_tree', 'crystal'], ['dead_grey', 'crystal_pur'], ['dead', 'crystal_pur'], ['crystal_gol', 'spirit_tree']];
const CAT_COLOR: Record<string, string> = { mortal: '#e0c27a', cult: '#7fe0d0', wild: '#9bd46a', special: '#ff7a7a' };

type Props = {
  g: GameState; rev: number; selected?: string; onSelect: (id: string | null) => void;
  /** 计划路线（格子序号） */ route?: number[] | null;
  /** 刚完成的移动：角色沿路径走过去 */ walk?: { path: number[]; key: number } | null;
  showRes?: boolean; filter?: (s: Site) => boolean;
  focus?: { id: string; key: number } | null;
};
interface Cam { cx: number; cy: number; z: number }
interface St {
  map: RegionMap | null; region: string; seed: number; terrain: HTMLCanvasElement | null; fog: HTMLCanvasElement | null; fogKey: string;
  cam: Cam; vw: number; vh: number; dpr: number;
  pointers: Map<number, { x: number; y: number }>; drag: { x: number; y: number; moved: number } | null; pinch: number | null;
  walk: { path: number[]; t: number; key: number } | null; lastWalkKey: number; focusKey: number;
  props: Props; dirty: boolean; season: number;
}
function th(seed: number, x: number, y: number, k: number) { let h = seed ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(k + 1, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function propOf(name: string) { return (Assets.meta('tiles_props')?.sprites as Record<string, { x: number; y: number; w: number; h: number }> | undefined)?.[name]; }
/** 把整张地形（含树木山石与道路）预渲染到离屏画布 */
function bakeTerrain(m: RegionMap, world: number, season: number): HTMLCanvasElement | null {
  const ground = Assets.get('tiles_ground'), props = Assets.get('tiles_props'), gm = Assets.meta('tiles_ground');
  if (!ground || !props || !gm?.tiles) return null;
  const cv = document.createElement('canvas'); cv.width = m.w * TS; cv.height = m.h * TS;
  const c = cv.getContext('2d')!; c.imageSmoothingEnabled = false;
  const seed = hashSeed(m.region), tiles = gm.tiles as Record<string, number>, cols = gm.cols ?? 16;
  const tile = (name: string, x: number, y: number) => { const i = tiles[name]; if (i === undefined) return; c.drawImage(ground, (i % cols) * 32, Math.floor(i / cols) * 32, 32, 32, x * TS, y * TS, TS, TS); };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x, t = m.terrain[i], rd = m.road[i];
    c.fillStyle = FALLBACK[t]; c.fillRect(x * TS, y * TS, TS, TS);
    let names = GROUND[t] ?? ['grass0'];
    if (season === 3 && world <= 1 && (t === 0 || t === 1 || t === 2)) names = ['snow'];
    tile(names[Math.floor(th(seed, x, y, 0) * names.length)], x, y);
    if (rd === 1) tile(world === 0 ? 'dirt' : 'stone2', x, y);
    else if (rd === 2) tile('plank', x, y);
    else if (rd === 3) { c.fillStyle = 'rgba(120,90,60,0.35)'; c.fillRect(x * TS + 5, y * TS + 5, 6, 6); }
  }
  // 地物：按行绘制，后画的在前
  const trees = WORLD_TREES[Math.min(7, world)];
  const drawProp = (name: string, x: number, y: number, k = 0.5) => { const p = propOf(name); if (!p) return; const w = Math.round(p.w * k), h = Math.round(p.h * k); c.drawImage(props, p.x, p.y, p.w, p.h, Math.round(x * TS + TS / 2 - w / 2), (y + 1) * TS - h, w, h); };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x, t = m.terrain[i]; if (m.road[i]) continue;
    if (m.sites.some(s => Math.abs(s.x - x) <= 1 && Math.abs(s.y - y) <= 1)) continue;
    const v = th(seed, x, y, 1);
    if (t === 1 && v < 0.62) drawProp(season === 3 && world <= 1 ? 'pine_snow' : trees[Math.floor(th(seed, x, y, 2) * trees.length)], x, y);
    else if (t === 0 && v < 0.05) drawProp(trees[0], x, y);
    else if (t === 2 && v < 0.2) drawProp(v < 0.1 ? 'rock' : 'bush', x, y);
    else if (t === 3 && v < 0.55) drawProp(v < 0.35 ? 'cliff' : 'rock', x, y);
    else if (t === 8 && v < 0.25) drawProp('pine_snow', x, y);
    else if (t === 6 && v < 0.3) drawProp(v < 0.15 ? 'dead' : 'bush', x, y);
    else if (t === 7 && v < 0.06) drawProp('boulder', x, y);
    else if (t === 10 && v < 0.08) drawProp('crystal_pur', x, y);
  }
  return cv;
}
function bakeFog(g: GameState, m: RegionMap): HTMLCanvasElement {
  const vis = fogMask(g, m), cv = document.createElement('canvas'); cv.width = m.w; cv.height = m.h;
  const c = cv.getContext('2d')!, img = c.createImageData(m.w, m.h);
  for (let i = 0; i < vis.length; i++) { img.data[i * 4] = 8; img.data[i * 4 + 1] = 10; img.data[i * 4 + 2] = 16; img.data[i * 4 + 3] = vis[i] === 2 ? 0 : vis[i] === 1 ? 110 : 228; }
  c.putImageData(img, 0, 0); return cv;
}
const clampCam = (st: St): Cam => {
  const m = st.map; if (!m) return st.cam;
  const z = Math.max(0.5, Math.min(4, st.cam.z)), W = m.w * TS, H = m.h * TS, hw = st.vw / (2 * z), hh = st.vh / (2 * z);
  return { z, cx: W <= hw * 2 ? W / 2 : Math.max(hw, Math.min(W - hw, st.cam.cx)), cy: H <= hh * 2 ? H / 2 : Math.max(hh, Math.min(H - hh, st.cam.cy)) };
};
function center(st: St, s: Site | null) { if (s) { st.cam = clampCam({ ...st, cam: { ...st.cam, cx: (s.x + 0.5) * TS, cy: (s.y + 0.5) * TS } }); } }

function render(ctx: CanvasRenderingContext2D, st: St, t: number) {
  const { g, selected, route, showRes, filter } = st.props, m = st.map; if (!m) return;
  const { vw, vh, dpr } = st, cam = st.cam, z = cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0b0f14'; ctx.fillRect(0, 0, vw, vh);
  const ox = vw / 2 - cam.cx * z, oy = vh / 2 - cam.cy * z;
  if (st.terrain) ctx.drawImage(st.terrain, ox, oy, m.w * TS * z, m.h * TS * z);
  else { for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { ctx.fillStyle = m.road[y * m.w + x] ? '#9c7b52' : FALLBACK[m.terrain[y * m.w + x]]; ctx.fillRect(ox + x * TS * z, oy + y * TS * z, TS * z + 1, TS * z + 1); } }
  const sx = (x: number) => ox + (x + 0.5) * TS * z, sy = (y: number) => oy + (y + 0.5) * TS * z;
  // 路线
  if (route && route.length > 1) {
    ctx.strokeStyle = 'rgba(255,214,120,0.9)'; ctx.lineWidth = Math.max(2, z * 1.5); ctx.setLineDash([z * 4, z * 3]); ctx.lineDashOffset = -t * 20;
    ctx.beginPath(); route.forEach((i, k) => { const x = sx(i % m.w), y = sy(Math.floor(i / m.w)); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
  }
  // 地点
  const props = Assets.get('tiles_props'), ps = psites(g), cur = curSite(g), plv = lvOf(g.player.realm, g.player.stage);
  const vis = st.fog ? fogMask(g, m) : null;
  for (const s of m.sites) {
    if (!siteKnown(g, s) || siteGone(g, s) || (filter && !filter(s) && s.id !== selected)) continue;
    const k = kindOf(g, s), x = sx(s.x), y = sy(s.y), seen = vis ? vis[s.y * m.w + s.x] : 2;
    if (!seen && !s.core && !ps.marks.includes(s.id)) continue;
    const scale = z * 0.5;
    let drawn = false;
    if (k.sprite.startsWith('bld_')) { const img = Assets.get(k.sprite), mt = Assets.meta(k.sprite); if (img && mt) { const fw = ((mt.frames as number) > 1 ? (mt.frameW as number) : img.width), w = fw * scale * 0.6, h = img.height * scale * 0.6; ctx.drawImage(img, 0, 0, fw, img.height, Math.round(x - w / 2), Math.round(y + TS * z * 0.5 - h), w, h); drawn = true; } }
    else { const p = propOf(k.sprite); if (props && p) { const w = p.w * scale, h = p.h * scale; ctx.drawImage(props, p.x, p.y, p.w, p.h, Math.round(x - w / 2), Math.round(y + TS * z * 0.5 - h), w, h); drawn = true; } }
    // 底座标记：类别颜色；危险等级高时为红
    const d = siteDanger(g, s), col = d > plv + 6 ? '#ff4a4a' : CAT_COLOR[k.cat];
    ctx.fillStyle = '#05080a'; ctx.fillRect(Math.round(x - 3 * z / 2) - 1, Math.round(y + TS * z * 0.45) - 1, 3 * z + 2, 3 * z / 1.5 + 2);
    ctx.fillStyle = col; ctx.fillRect(Math.round(x - 3 * z / 2), Math.round(y + TS * z * 0.45), 3 * z, 3 * z / 1.5);
    if (!drawn) { ctx.fillStyle = col; ctx.fillRect(x - 3 * z, y - 3 * z, 6 * z, 6 * z); }
    if (k.dyn === 'secret' && siteOpen(g, s)) { ctx.strokeStyle = `rgba(190,140,255,${0.5 + 0.4 * Math.sin(t * 4)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, TS * z * 0.7, 0, Math.PI * 2); ctx.stroke(); }
    if (showRes && (k.svc.includes('gather') || k.svc.includes('mine'))) { const res = siteState(g, s.id).res ?? 1; ctx.fillStyle = '#05080a'; ctx.fillRect(x - 6 * z / 2, y - TS * z * 0.9, 6 * z, 3); ctx.fillStyle = res > 0.5 ? '#6fd46a' : res > 0.15 ? '#e0c27a' : '#d9534f'; ctx.fillRect(x - 6 * z / 2, y - TS * z * 0.9, 6 * z * res, 3); }
    if (ps.marks.includes(s.id)) { ctx.fillStyle = '#ffd34a'; ctx.font = `${Math.round(8 + z * 2)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(ps.visited.includes(s.id) ? '★' : '?', x + TS * z * 0.45, y - TS * z * 0.45); }
    if (s.id === selected) { ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 2; ctx.strokeRect(x - TS * z * 0.6, y - TS * z * 0.75, TS * z * 1.2, TS * z * 1.35); }
    if (z >= 1.5 || s.core || s.id === selected) {
      ctx.font = `${s.core ? 'bold ' : ''}${Math.round(Math.min(13, 9 + z))}px sans-serif`; ctx.textAlign = 'center';
      const label = siteName(g, s); ctx.lineWidth = 3; ctx.strokeStyle = '#05080a'; ctx.strokeText(label, x, y + TS * z * 0.5 + 12); ctx.fillStyle = s.core ? '#ffe7a3' : ps.visited.includes(s.id) ? '#e8eef0' : '#b9c7cc'; ctx.fillText(label, x, y + TS * z * 0.5 + 12);
    }
  }
  // 迷雾
  if (st.fog) { ctx.imageSmoothingEnabled = true; ctx.drawImage(st.fog, ox, oy, m.w * TS * z, m.h * TS * z); ctx.imageSmoothingEnabled = false; }
  // 玩家：行走动画或站在当前地点
  let px = cur ? cur.x : 0, py = cur ? cur.y : 0;
  if (st.walk) {
    const p = st.walk.path, k = Math.min(1, (t - st.walk.t) / Math.min(2.2, 0.35 + p.length * 0.04)), f = k * (p.length - 1), a = Math.floor(f), b = Math.min(p.length - 1, a + 1), r = f - a;
    px = ((p[a] % m.w) * (1 - r) + (p[b] % m.w) * r); py = (Math.floor(p[a] / m.w) * (1 - r) + Math.floor(p[b] / m.w) * r);
    if (k >= 1) st.walk = null;
  }
  const mx = sx(px), my = sy(py), bob = Math.sin(t * 5) * 1.5;
  if (!Assets.draw(ctx, 'mapicon_player', mx - 12, my - 30 + bob, { dw: 24, dh: 24 })) { ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.arc(mx, my - 8, 6, 0, Math.PI * 2); ctx.fill(); }
  // 夜色与天气
  const env = envOf(g);
  if (env.night) { ctx.fillStyle = env.bloodMoon ? 'rgba(80,0,10,0.35)' : 'rgba(10,16,40,0.32)'; ctx.fillRect(0, 0, vw, vh); }
  if (env.sky === 'fog' || env.sky === 'sandstorm') { ctx.fillStyle = env.sky === 'fog' ? 'rgba(200,210,215,0.18)' : 'rgba(210,170,100,0.2)'; ctx.fillRect(0, 0, vw, vh); }
  if (env.sky === 'rain' || env.sky === 'storm' || env.sky === 'snow' || env.sky === 'blizzard') {
    const snow = env.sky === 'snow' || env.sky === 'blizzard', n = env.sky === 'blizzard' || env.sky === 'storm' ? 90 : 50;
    ctx.fillStyle = snow ? 'rgba(255,255,255,0.8)' : 'rgba(170,200,230,0.55)';
    for (let i = 0; i < n; i++) { const fx = (th(7, i, 0, 0) * vw + t * (snow ? 12 : 40)) % vw, fy = (th(7, i, 1, 0) * vh + t * (snow ? 30 : 260)) % vh; ctx.fillRect(fx, fy, snow ? 2 : 1, snow ? 2 : 6); }
    if (env.sky === 'storm' && Math.sin(t * 1.3) > 0.995) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, 0, vw, vh); }
  }
  // 小地图
  if (st.terrain && vw > 200) {
    const mw = 64, mh = Math.round(64 * m.h / m.w), mx0 = 6, my0 = vh - mh - 6;
    ctx.globalAlpha = 0.9; ctx.fillStyle = '#05080a'; ctx.fillRect(mx0 - 2, my0 - 2, mw + 4, mh + 4);
    ctx.drawImage(st.terrain, mx0, my0, mw, mh); if (st.fog) ctx.drawImage(st.fog, mx0, my0, mw, mh); ctx.globalAlpha = 1;
    const k = mw / (m.w * TS); ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 1; ctx.strokeRect(mx0 + (cam.cx - vw / 2 / z) * k, my0 + (cam.cy - vh / 2 / z) * k, vw / z * k, vh / z * k);
    if (cur) { ctx.fillStyle = '#ff5a5a'; ctx.fillRect(mx0 + cur.x * mw / m.w - 1, my0 + cur.y * mh / m.h - 1, 3, 3); }
  }
}

export function RegionMapView(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null);
  const stRef = useRef<St>({ map: null, region: '', seed: 0, terrain: null, fog: null, fogKey: '', cam: { cx: 0, cy: 0, z: 1.5 }, vw: 0, vh: 0, dpr: 1, pointers: new Map(), drag: null, pinch: null, walk: null, lastWalkKey: -1, focusKey: -1, props, dirty: true, season: -1 });
  const st = stRef.current; st.props = props;
  const [zoom, setZoom] = useState(1.5);
  const setZ = (z: number) => { st.cam = clampCam({ ...st, cam: { ...st.cam, z } }); setZoom(st.cam.z); };
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')!;
    let raf = 0, alive = true;
    const resize = () => { const r = wrap.current!.getBoundingClientRect(); st.dpr = Math.min(2, window.devicePixelRatio || 1); st.vw = r.width; st.vh = r.height; cv.width = Math.round(r.width * st.dpr); cv.height = Math.round(r.height * st.dpr); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; st.cam = clampCam(st); };
    const ensure = () => {
      const g = st.props.g, region = g.player.loc;
      if (st.region !== region || st.seed !== g.seed) { st.map = regionMap(g, region); st.region = region; st.seed = g.seed; st.terrain = null; st.fogKey = ''; center(st, curSite(g)); }
      else st.map = regionMap(g, region);
      const env = envOf(g);
      if (st.season !== env.season) { st.season = env.season; st.terrain = null; }
      if (!st.terrain && st.map) st.terrain = bakeTerrain(st.map, REGION[region]?.world ?? 0, env.season);
      const ps = psites(g), fk = `${st.props.rev}:${ps.visited.length}:${ps.seen.length}:${ps.at}`;
      if (st.map && fk !== st.fogKey) { st.fog = bakeFog(g, st.map); st.fogKey = fk; }
      const w = st.props.walk; if (w && w.key !== st.lastWalkKey) { st.lastWalkKey = w.key; st.walk = { path: w.path, t: performance.now() / 1000, key: w.key }; }
      const f = st.props.focus; if (f && f.key !== st.focusKey && st.map) { st.focusKey = f.key; center(st, st.map.sites.find(s => s.id === f.id) ?? null); }
    };
    const frame = () => { if (!alive) return; raf = requestAnimationFrame(frame); ensure(); render(ctx, st, performance.now() / 1000); };
    resize(); ensure(); center(st, curSite(st.props.g)); raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(resize); ro.observe(wrap.current!);
    const unsub = Assets.subscribe(() => { st.terrain = null; });
    void Assets.load(['tiles_ground', 'tiles_props', 'mapicon_player']);
    const local = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e: PointerEvent) => { const p = local(e); st.pointers.set(e.pointerId, p); try { cv.setPointerCapture(e.pointerId); } catch { /* 无 */ } if (st.pointers.size === 1) st.drag = { ...p, moved: 0 }; else if (st.pointers.size === 2) { const [a, b] = [...st.pointers.values()]; st.pinch = Math.hypot(a.x - b.x, a.y - b.y); } };
    const move = (e: PointerEvent) => {
      if (!st.pointers.has(e.pointerId)) return; const p = local(e), prev = st.pointers.get(e.pointerId)!; st.pointers.set(e.pointerId, p);
      if (st.pointers.size === 1 && st.drag) { st.drag.moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y); st.cam = clampCam({ ...st, cam: { ...st.cam, cx: st.cam.cx - (p.x - prev.x) / st.cam.z, cy: st.cam.cy - (p.y - prev.y) / st.cam.z } }); }
      else if (st.pointers.size === 2 && st.pinch) { const [a, b] = [...st.pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); st.cam = clampCam({ ...st, cam: { ...st.cam, z: st.cam.z * (d / st.pinch) } }); st.pinch = d; if (st.drag) st.drag.moved = 99; setZoom(st.cam.z); }
    };
    const up = (e: PointerEvent) => {
      if (!st.pointers.has(e.pointerId)) return; st.pointers.delete(e.pointerId); if (st.pointers.size < 2) st.pinch = null;
      if (st.pointers.size === 0 && st.drag) { const moved = st.drag.moved; st.drag = null; if (moved < 8) tap(local(e)); }
    };
    const tap = (p: { x: number; y: number }) => {
      const m = st.map; if (!m) return; const g = st.props.g, z = st.cam.z;
      const mx = st.cam.cx + (p.x - st.vw / 2) / z, my = st.cam.cy + (p.y - st.vh / 2) / z;
      let best: Site | null = null, bd = 22 / z + TS * 0.6;
      const vis = fogMask(g, m), ps = psites(g);
      for (const s of m.sites) { if (!siteKnown(g, s) || siteGone(g, s)) continue; if (!vis[s.y * m.w + s.x] && !s.core && !ps.marks.includes(s.id)) continue; if (st.props.filter && !st.props.filter(s)) continue; const d = Math.hypot((s.x + 0.5) * TS - mx, (s.y + 0.3) * TS - my); if (d < bd) { bd = d; best = s; } }
      st.props.onSelect(best ? best.id : null);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); st.cam = clampCam({ ...st, cam: { ...st.cam, z: st.cam.z * (e.deltaY < 0 ? 1.15 : 0.87) } }); setZoom(st.cam.z); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', wheel, { passive: false });
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); unsub(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const btn: React.CSSProperties = { width: 34, height: 34, background: 'rgba(10,14,18,0.85)', color: '#e8eef0', border: '2px solid #05080a', boxShadow: 'inset 0 0 0 1px #33474e', fontSize: 18, lineHeight: '28px', touchAction: 'manipulation' };
  return <div ref={wrap} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none' }}>
    <canvas ref={ref} style={{ display: 'block', touchAction: 'none' }} aria-label="地区地图" />
    <div style={{ position: 'absolute', right: 6, bottom: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <button type="button" style={btn} aria-label="放大" onClick={() => setZ(zoom * 1.4)}>+</button>
      <button type="button" style={btn} aria-label="缩小" onClick={() => setZ(zoom / 1.4)}>−</button>
      <button type="button" style={{ ...btn, fontSize: 12 }} aria-label="回到所在地" onClick={() => center(st, curSite(st.props.g))}>归位</button>
    </div>
  </div>;
}
