// 地区内部地图与地点：由「世界种子 + 地区 id」确定性生成（纯函数，可缓存），存档只保存动态变化与玩家的探索记录。
// 结构：地形网格 → 放置核心地点与程序化地点 → 最小生成树连路（遇水架桥） → 隐藏地点走隐秘小径。
import type { GameState, RegionDef } from '../core/types';
import { REGION } from '../data/regions';
import { SECT } from '../data/sects';
import { SITE_KIND, SITE_RECIPES, SITE_NAME_A, SITE_NAME_B, type SiteKind, type SiteSvc, type Terrain } from '../data/sites';
import { hashSeed, rand, type R } from '../core/rng';

export const TERRAINS: Terrain[] = ['plain', 'forest', 'hill', 'mount', 'water', 'shore', 'marsh', 'sand', 'snow', 'lava', 'void'];
const TI = Object.fromEntries(TERRAINS.map((t, i) => [t, i])) as Record<Terrain, number>;
export const TERRAIN_NAMES = ['平原', '林地', '丘陵', '山地', '水域', '滩涂', '沼泽', '沙地', '雪原', '熔岩', '虚空'];
/** 徒步时每格耗费（相对平原）；Infinity 为不可徒步通过 */
export const WALK_COST = [1, 1.5, 1.7, 3, Infinity, 1.2, 2.6, 1.8, 2.2, Infinity, 1.4];
/** 道路：0 无 1 大路 2 桥 3 隐秘小径 */
export const ROAD_COST = 0.55;

export interface Site {
  id: string; region: string; kind: string; name: string;
  x: number; y: number; danger: number;
  /** 需要被发现才显示 */ hidden: boolean;
  /** 发现所需的探查等级 */ detect: number;
  /** 核心地点：城镇中心（拥有地区全部设施）/ 宗门山门 / 传送阵 / 飞升台 */ core?: 'hub' | 'sect' | 'portal';
  sect?: string;
  /** 动态生成（新灵脉、新家族、新秘境等） */ born?: number;
}
export interface RegionMap {
  region: string; w: number; h: number;
  terrain: Uint8Array; road: Uint8Array;
  sites: Site[]; hub: string;
}

// ───────────── 工具 ─────────────
const ri = (r: R, a: number, b: number) => a + Math.floor(rand(r) * (b - a + 1));
const pickOf = <T>(r: R, a: readonly T[]) => a[Math.floor(rand(r) * a.length)];
function wpickKey(r: R, w: Record<string, number>): string {
  let s = 0; for (const k in w) s += Math.max(0, w[k]); let x = rand(r) * s;
  for (const k in w) { x -= Math.max(0, w[k]); if (x < 0) return k; }
  return Object.keys(w)[0];
}
/** 最小堆（按 f 值）的加权 A*：cost(i) 为进入格子 i 的代价 */
export function astar(w: number, h: number, cost: (i: number) => number, s: number, t: number, diag = false): number[] | null {
  if (s === t) return [s];
  const n = w * h, gS = new Float64Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  const heap: number[] = [], fv: number[] = [];
  const tx = t % w, ty = (t / w) | 0, hf = (i: number) => { const dx = Math.abs((i % w) - tx), dy = Math.abs(((i / w) | 0) - ty); return (diag ? Math.max(dx, dy) : dx + dy) * 0.5; };
  const push = (i: number, f: number) => { heap.push(i); fv.push(f); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (fv[p] <= fv[k]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; [fv[p], fv[k]] = [fv[k], fv[p]]; k = p; } };
  const pop = () => { const top = heap[0], li = heap.pop()!, lf = fv.pop()!; if (heap.length) { heap[0] = li; fv[0] = lf; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && fv[a] < fv[m]) m = a; if (b < heap.length && fv[b] < fv[m]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; [fv[m], fv[k]] = [fv[k], fv[m]]; k = m; } } return top; };
  gS[s] = 0; push(s, hf(s));
  const dirs = diag ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (heap.length) {
    const c = pop(); if (closed[c]) continue; closed[c] = 1;
    if (c === t) { const path: number[] = []; let k = c; while (k !== -1) { path.push(k); k = came[k]; } return path.reverse(); }
    const cx = c % w, cy = (c / w) | 0;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx; if (closed[ni]) continue;
      const k = cost(ni); if (!Number.isFinite(k)) continue;
      const ng = gS[c] + k * (dx && dy ? 1.414 : 1);
      if (ng < gS[ni]) { gS[ni] = ng; came[ni] = c; push(ni, ng + hf(ni)); }
    }
  }
  return null;
}

// ───────────── 生成 ─────────────
const CACHE = new Map<string, RegionMap>();
/** 地区的基础地图（不含动态地点），按种子缓存 */
export function baseMap(seed: number, region: string): RegionMap | null {
  const key = `${seed}:${region}`, hit = CACHE.get(key); if (hit) return hit;
  const reg = REGION[region]; if (!reg) return null;
  const m = genMap(seed, reg);
  if (CACHE.size > 90) CACHE.delete(CACHE.keys().next().value!);
  CACHE.set(key, m); return m;
}
function blob(r: R, ter: Uint8Array, w: number, h: number, t: number, size: number, avoid?: (i: number) => boolean) {
  let x = ri(r, 1, w - 2), y = ri(r, 1, h - 2);
  for (let k = 0; k < size; k++) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (Math.abs(dx) + Math.abs(dy) === 2 && rand(r) < 0.5) continue;
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const i = ny * w + nx; if (avoid?.(i)) continue; ter[i] = t;
    }
    x = Math.max(1, Math.min(w - 2, x + ri(r, -1, 1))); y = Math.max(1, Math.min(h - 2, y + ri(r, -1, 1)));
  }
}
function genMap(seed: number, reg: RegionDef): RegionMap {
  const r: R = { rng: hashSeed(`${seed}|site|${reg.id}`) || 1 };
  const rec = SITE_RECIPES[reg.type];
  const w = ri(r, rec.size[0], rec.size[1]), h = Math.round(w * (1.25 + rand(r) * 0.15)), N = w * h;
  const ter = new Uint8Array(N).fill(TI[rec.base]);
  // 地形斑块
  for (const [t, f] of Object.entries(rec.mix) as [Terrain, number][]) {
    if (t === 'water' && rec.base !== 'water') continue;
    if (t === 'snow' && reg.world === 0) continue;
    const blobs = Math.max(1, Math.round((f * N) / 24));
    for (let b = 0; b < blobs; b++) blob(r, ter, w, h, TI[t], ri(r, 12, 26));
  }
  // 雪线：凡人界之外的高山，山顶积雪
  if (reg.world >= 1 && rec.base === 'mount') for (let i = 0; i < N; i++) if (ter[i] === TI.mount && rand(r) < 0.18) ter[i] = TI.snow;
  // 河流：从一侧蜿蜒到另一侧
  if ((rec.mix.water ?? 0) > 0 && rec.base !== 'water' && rec.base !== 'void') {
    const vertical = rand(r) < 0.5; let p = ri(r, Math.floor((vertical ? w : h) * 0.25), Math.floor((vertical ? w : h) * 0.75));
    const len = vertical ? h : w;
    for (let k = 0; k < len; k++) {
      p = Math.max(2, Math.min((vertical ? w : h) - 3, p + ri(r, -1, 1)));
      for (const d of [0, 1]) { const x = vertical ? p + d : k, y = vertical ? k : p + d; ter[y * w + x] = TI.water; }
    }
    // 湖
    if (rand(r) < 0.6) blob(r, ter, w, h, TI.water, ri(r, 6, 12));
  }
  // 滩涂：水边的陆地
  for (let i = 0; i < N; i++) {
    if (ter[i] === TI.water || ter[i] === TI.mount || ter[i] === TI.lava) continue;
    const x = i % w, y = (i / w) | 0;
    if ((x > 0 && ter[i - 1] === TI.water) || (x < w - 1 && ter[i + 1] === TI.water) || (y > 0 && ter[i - w] === TI.water) || (y < h - 1 && ter[i + w] === TI.water)) if (rand(r) < 0.7) ter[i] = TI.shore;
  }
  const road = new Uint8Array(N);
  const sites: Site[] = [];
  const cx = Math.floor(w / 2), cy = Math.floor(h * 0.55);
  const occupied = (x: number, y: number, d: number) => sites.some(s => Math.abs(s.x - x) + Math.abs(s.y - y) < d);
  /** 把地点周围清成适合的地面（保证可达与观感） */
  const settle = (x: number, y: number, t: Terrain) => {
    const tt = t === 'any' ? ter[y * w + x] : TI[t];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const i = ny * w + nx;
      if (dx === 0 && dy === 0) ter[i] = tt === TI.water && t !== 'water' ? TI.plain : tt === TI.lava ? TI.hill : tt;
      else if (ter[i] === TI.water && t !== 'water' && t !== 'shore') ter[i] = TI.shore;
      else if (ter[i] === TI.lava || ter[i] === TI.mount) ter[i] = t === 'mount' ? TI.mount : TI.hill;
    }
    if (t === 'mount') ter[y * w + x] = TI.hill; // 山中地点本身在山腰平台上
  };
  const nameOf = (k: SiteKind, sect?: string) => {
    const A = SITE_NAME_A[Math.min(3, Math.floor(reg.world / 2))], tpl = pickOf(r, k.names);
    return tpl.replace('{a}', pickOf(r, A)).replace('{a}', pickOf(r, A)).replace('{b}', pickOf(r, SITE_NAME_B)).replace('{s}', sect ? SECT[sect]?.name ?? '' : pickOf(r, SITE_NAME_B));
  };
  const add = (kind: string, x: number, y: number, x2: Partial<Site> = {}) => {
    const k = SITE_KIND[kind], i = sites.length;
    const far = Math.hypot(x - cx, y - cy) / Math.max(w, h);
    const danger = Math.max(0, reg.danger + k.danger + Math.round(far * 4) + ri(r, -1, 1));
    const hidden = !x2.core && !!k.hidden && rand(r) < k.hidden;
    const s: Site = { id: `${reg.id}#${i}`, region: reg.id, kind, name: x2.name ?? nameOf(k, x2.sect), x, y, danger, hidden, detect: hidden ? reg.danger + Math.max(0, k.danger) + ri(r, 0, 6) : 0, ...x2 };
    sites.push(s); settle(x, y, k.terrain); return s;
  };
  // 核心地点
  const civic = ['town', 'city', 'sect', 'demon'].includes(reg.type);
  const hubKind = reg.type === 'city' ? (reg.world === 0 ? 'capital' : 'xiancheng') : reg.type === 'town' ? 'town' : reg.type === 'sect' ? 'sectpost' : reg.type === 'demon' ? 'demonland' : reg.type === 'island' ? 'isle' : 'inn';
  const hubName = civic ? reg.name : `${reg.name}·${reg.type === 'island' ? '码头' : '歇脚处'}`;
  add(hubKind, cx, cy, { core: 'hub', name: hubName, hidden: false, detect: 0 });
  sites[0].danger = Math.max(0, reg.danger - (civic ? 2 : 0));
  const hub = sites[0];
  if (reg.sect && SECT[reg.sect]) add('sectpost', Math.min(w - 3, cx + ri(r, 3, 6)), Math.max(2, cy - ri(r, 6, 10)), { core: 'sect', sect: reg.sect, name: `${SECT[reg.sect].name}${['clan', 'alliance', 'merchant'].includes(SECT[reg.sect].kind) ? '总舵' : '山门'}` });
  if (reg.feats.includes('portal')) add('portal', Math.max(2, cx - ri(r, 4, 8)), Math.max(2, cy - ri(r, 5, 9)), { core: 'portal', name: `${reg.name}传送阵` });
  // 程序化地点
  const n = ri(r, rec.n[0], rec.n[1]);
  const kinds = Object.fromEntries(Object.entries(rec.kinds).filter(([k]) => { const d = SITE_KIND[k]; if (!d) return false; const [a, b] = d.worlds ?? [0, 7]; return reg.world >= a && reg.world <= b; }));
  // 地区固有的设施也要有对应地点
  const need: string[] = [];
  for (const f of reg.feats) { const k = ({ inn: 'inn', market: reg.world ? 'fangshi' : 'shop', auction: 'auction', black: 'blackmarket', arena: 'leitai', guild: reg.world ? 'taskhall' : 'yamen', mine: 'vein', herb: 'herbvalley' } as Record<string, string>)[f]; if (k && SITE_KIND[k]) need.push(k); }
  for (let tries = 0; sites.length < n + 1 && tries < n * 40; tries++) {
    const fromNeed = need.length > 0, kind = fromNeed ? need.shift()! : wpickKey(r, kinds), k = SITE_KIND[kind];
    const civicK = k.cat === 'mortal' || k.cat === 'cult';
    // 城里的设施靠近中心，野外地点散布四周
    const spread = civicK && civic ? 0.36 : 0.47;
    let x = Math.round(cx + (rand(r) * 2 - 1) * w * spread), y = Math.round(cy + (rand(r) * 2 - 1) * h * spread);
    x = Math.max(2, Math.min(w - 3, x)); y = Math.max(2, Math.min(h - 3, y));
    if (occupied(x, y, civicK && civic ? 3 : 4)) { if (fromNeed) need.unshift(kind); continue; }
    const t = ter[y * w + x];
    // 地形匹配：不匹配时大概率换个位置
    if (k.terrain !== 'any' && t !== TI[k.terrain] && tries < n * 25 && rand(r) < 0.75) { if (fromNeed) need.unshift(kind); continue; }
    if (k.terrain === 'water' && t !== TI.water && tries < n * 30) { if (fromNeed) need.unshift(kind); continue; }
    add(kind, x, y);
  }
  // 连路：按到中心的距离排序，依次连到已连接的最近地点
  const visible = sites.filter(s => !s.hidden), hiddenS = sites.filter(s => s.hidden);
  const cost = (i: number) => { const t = ter[i]; if (road[i]) return 0.3; return t === TI.water ? 6 : t === TI.lava ? 9 : t === TI.mount ? 4 : WALK_COST[t] ?? 1; };
  const link = (a: Site, b: Site, mark: number) => {
    const path = astar(w, h, cost, a.y * w + a.x, b.y * w + b.x); if (!path) return;
    for (const i of path) { if (road[i] && road[i] !== 3) continue; road[i] = ter[i] === TI.water || ter[i] === TI.lava ? 2 : mark; if (ter[i] === TI.mount) ter[i] = TI.hill; }
  };
  const done: Site[] = [hub];
  for (const s of visible.filter(x => x !== hub).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))) {
    let best = done[0], bd = Infinity; for (const d of done) { const dd = Math.hypot(d.x - s.x, d.y - s.y); if (dd < bd) { bd = dd; best = d; } }
    link(best, s, 1); done.push(s);
  }
  for (const s of hiddenS) { let best = hub, bd = Infinity; for (const d of done) { const dd = Math.hypot(d.x - s.x, d.y - s.y); if (dd < bd) { bd = dd; best = d; } } link(best, s, 3); done.push(s); }
  return { region: reg.id, w, h, terrain: ter, road, sites, hub: hub.id };
}

// ───────────── 动态状态 ─────────────
/** 存档中的地点动态：只记录与基础不同的部分 */
export interface SiteState {
  /** 当前种类（聚落兴衰、宗门覆灭成废墟） */ k?: string; name?: string;
  /** 繁荣 0–100（聚落、店铺） */ pros?: number;
  /** 剩余资源 0–1（矿脉、灵田、聚灵阵、遗迹宝物） */ res?: number;
  /** 秘境：开启至某日；0 为关闭 */ open?: number;
  /** 危险度变化 */ dz?: number;
  /** 归属势力 */ owner?: string;
  /** 已毁（不再显示） */ gone?: 1;
  /** 最近一次变化的说明与日期 */ note?: string; at?: number;
}
export interface SiteWorld { dyn: Record<string, SiteState>; extra: Record<string, Site[]>; next: number; tick: number }
export function siteWorld(g: GameState): SiteWorld {
  const w = g.world as GameState['world'] & { sites?: SiteWorld };
  return (w.sites ??= { dyn: {}, extra: {}, next: 1, tick: g.day });
}
/** 地区地图（含动态地点） */
export function regionMap(g: GameState, region: string): RegionMap | null {
  const m = baseMap(g.seed, region); if (!m) return null;
  const extra = siteWorld(g).extra[region]; if (!extra?.length) return m;
  return { ...m, sites: [...m.sites, ...extra] };
}
export const siteById = (g: GameState, id: string): Site | undefined => { const region = id.split('#')[0]; return regionMap(g, region)?.sites.find(s => s.id === id); };
export const siteState = (g: GameState, id: string): SiteState => siteWorld(g).dyn[id] ?? {};
/** 地点当前的种类定义（考虑兴衰变化） */
export const kindOf = (g: GameState, s: Site): SiteKind => SITE_KIND[siteState(g, s.id).k ?? s.kind] ?? SITE_KIND[s.kind];
export const siteName = (g: GameState, s: Site) => siteState(g, s.id).name ?? s.name;
export const siteDanger = (g: GameState, s: Site) => Math.max(0, s.danger + (siteState(g, s.id).dz ?? 0));
export const siteGone = (g: GameState, s: Site) => !!siteState(g, s.id).gone;
/** 秘境类地点是否开启 */
export function siteOpen(g: GameState, s: Site): boolean {
  const k = kindOf(g, s); if (k.dyn !== 'secret') return true;
  const o = siteState(g, s.id).open; return o === undefined ? (hashSeed(s.id) & 3) !== 0 : o > g.day;
}
/** 地点提供的服务（城镇中心继承地区全部设施） */
export function siteSvcs(g: GameState, s: Site): SiteSvc[] {
  const k = kindOf(g, s), st = siteState(g, s.id), reg = REGION[s.region];
  if (st.gone) return [];
  let out = [...k.svc];
  if (s.core === 'hub') out = ['hub', ...out.filter(x => x !== 'market' && x !== 'rest')];
  if (s.core === 'sect') out = ['sect', ...out.filter(x => x !== 'sect')];
  if (k.dyn === 'secret' && !siteOpen(g, s)) out = out.filter(x => x !== 'secret');
  if ((k.dyn === 'res' || k.dyn === 'ruin') && (st.res ?? 1) <= 0.02) out = out.filter(x => x !== 'gather' && x !== 'mine' && x !== 'secret');
  // 交易类服务依赖地区坊市
  const mk = reg.feats.includes('market') || reg.feats.includes('black');
  out = out.filter(x => (x !== 'market' && x !== 'beastmarket') || mk).filter(x => x !== 'auction' || reg.feats.includes('auction')).filter(x => x !== 'black' || mk);
  if (s.core === 'portal' || (k.id === 'portal')) { if (!reg.feats.includes('portal')) out = out.filter(x => x !== 'portal'); }
  return [...new Set(out)];
}

// ───────────── 玩家探索记录 ─────────────
export interface PlayerSites { at?: string; seen: string[]; visited: string[]; marks: string[]; mode?: MoveMode; found: number }
export function psites(g: GameState): PlayerSites {
  const p = g.player as GameState['player'] & { sites?: PlayerSites };
  const ps = (p.sites ??= { seen: [], visited: [], marks: [], found: 0 });
  ps.seen ??= []; ps.visited ??= []; ps.marks ??= []; ps.found ??= 0;
  return ps;
}
/** 玩家当前所在地点（缺省为本地区的中心） */
export function curSite(g: GameState): Site | null {
  const m = regionMap(g, g.player.loc); if (!m) return null;
  const ps = psites(g), s = ps.at ? m.sites.find(x => x.id === ps.at) : undefined;
  return s ?? m.sites.find(x => x.id === m.hub) ?? null;
}
export const atHub = (g: GameState) => { const s = curSite(g); return !s || s.core === 'hub'; };
/** 玩家的探查等级：境界、神魂、神识加成、天赋 */
export function detectLv(g: GameState, senseBonus = 0): number {
  const p = g.player, lv = p.realm <= 0 ? 0 : 1 + (p.realm - 1) * 4 + p.stage;
  return lv + Math.floor((p.attrs.soul - 40) / 12) + Math.floor((p.attrs.luck - 50) / 25) + (p.talents.includes('yexing') ? 4 : 0) + senseBonus;
}
export const siteKnown = (g: GameState, s: Site) => !s.hidden || psites(g).seen.includes(s.id);
/** 战争迷雾：已到访地点周围 7 格、已知地点周围 3 格、所在位置周围 8 格可见 */
export function fogMask(g: GameState, m: RegionMap): Uint8Array {
  const vis = new Uint8Array(m.w * m.h), ps = psites(g), cur = curSite(g);
  const lit = (x: number, y: number, rad: number) => {
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dy * dy > rad * rad + 1) continue; const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < m.w && ny < m.h) vis[ny * m.w + nx] = Math.max(vis[ny * m.w + nx], dx * dx + dy * dy <= (rad - 2) * (rad - 2) ? 2 : 1);
    }
  };
  for (const s of m.sites) {
    if (s.id === cur?.id) lit(s.x, s.y, 8);
    else if (ps.visited.includes(s.id) || s.core) lit(s.x, s.y, 6);
    else if (siteKnown(g, s) && (ps.seen.includes(s.id) || s.core)) lit(s.x, s.y, 3);
  }
  // 大路两侧也能望见
  for (let i = 0; i < m.road.length; i++) if (m.road[i] === 1 || m.road[i] === 2) { if (vis[i]) continue; const x = i % m.w, y = (i / m.w) | 0; let near = false; for (const s of m.sites) if ((ps.visited.includes(s.id) || s.core) && Math.abs(s.x - x) + Math.abs(s.y - y) <= 14) { near = true; break; } if (near) vis[i] = 1; }
  return vis;
}

// ───────────── 移动 ─────────────
export type MoveMode = 'walk' | 'mount' | 'sword' | 'boat';
export const MOVE_NAMES: Record<MoveMode, string> = { walk: '徒步', mount: '骑乘灵兽', sword: '御剑飞行', boat: '乘坐飞舟' };
/** 每时辰移动的格数 */
export const MOVE_SPEED: Record<MoveMode, number> = { walk: 3, mount: 5.5, sword: 11, boat: 16 };
export function moveModes(g: GameState): MoveMode[] {
  const p = g.player, out: MoveMode[] = ['walk'];
  if (p.activePet !== undefined && p.pets.some(x => x.uid === p.activePet)) out.push('mount');
  const fl = p.equipped.flyer !== undefined ? p.gear.find(e => e.uid === p.equipped.flyer) : undefined;
  if (p.realm >= 5 || (fl && !fl.def.includes('boat'))) out.push('sword');
  if (fl && fl.def.includes('boat')) out.push('boat');
  return out;
}
const flying = (m: MoveMode) => m === 'sword' || m === 'boat';
/** 规划一条路线：返回格子序列与耗时（时辰） */
export function planRoute(g: GameState, to: Site, mode: MoveMode, weatherMul = 1): { path: number[]; shichen: number; tiles: number } | null {
  const m = regionMap(g, to.region), from = curSite(g); if (!m || !from) return null;
  const cost = (i: number) => {
    if (flying(mode)) return 1;
    const rd = m.road[i];
    if (rd === 1 || rd === 2) return ROAD_COST;
    return mode === 'mount' ? Math.min(3, WALK_COST[m.terrain[i]]) : WALK_COST[m.terrain[i]];
  };
  const path = astar(m.w, m.h, cost, from.y * m.w + from.x, to.y * m.w + to.x, true);
  if (!path) return null;
  let c = 0; for (let k = 1; k < path.length; k++) c += cost(path[k]);
  const shichen = Math.max(0.25, (c / MOVE_SPEED[mode]) * (flying(mode) ? 1 : weatherMul));
  return { path, shichen: Math.round(shichen * 100) / 100, tiles: path.length - 1 };
}

/** 地点的修炼加成 */
export function siteCultMul(g: GameState): { v: number; name: string } {
  const s = curSite(g); if (!s || s.core === 'hub') return { v: 1, name: '' };
  const k = kindOf(g, s), st = siteState(g, s.id), roots = new Set(g.player.roots.map(r => r.elem));
  if (g.player.activity.kind === 'travel') return { v: 1, name: '' };
  const name = `${siteName(g, s)}`;
  switch (k.id) {
    case 'dongfu': return { v: 1.15, name };
    case 'juling': return { v: 1 + 0.35 * (st.res ?? 1), name };
    case 'anomaly': return { v: 1.45, name };
    case 'waterfall': return { v: roots.has('water') ? 1.25 : 1.1, name };
    case 'daoguan': return { v: 1.08, name };
    case 'zuohua': return { v: 1.2, name };
    case 'volcano': return { v: roots.has('fire') ? 1.35 : 1.05, name };
    case 'snowpeak': return { v: roots.has('ice') || roots.has('water') ? 1.3 : 1.05, name };
    case 'zhenge': return { v: 1.05, name };
  }
  return { v: 1, name: '' };
}

