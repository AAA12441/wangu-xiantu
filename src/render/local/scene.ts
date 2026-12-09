// 可探索的本地场景：由「地点 id + 世界状态」确定性生成（纯函数，不依赖 DOM）。
// 布局分两类：街巷式（城镇/城池/宗门/魔门）与荒野式（山林矿洞遗迹等），所有可交互物件都有道路与出生点连通。
import type { GameState, RegionDef, RegionFeat, RegionType, SectBuilding } from '../../core/types';
import { REGION } from '../../data/regions';
import { SECT, SECT_THEME, SECT_BUILDINGS } from '../../data/sects';
import { hashSeed, rand } from '../../core/rng';
import { monthOf } from '../../core/time';

export type SceneTarget =
  | { kind: 'feat'; feat: RegionFeat } | { kind: 'npc'; id: number } | { kind: 'gather' } | { kind: 'explore' }
  | { kind: 'sect' } | { kind: 'cave' } | { kind: 'exit' } | { kind: 'cultivate' } | { kind: 'building'; b: SectBuilding };

export interface SceneObject {
  id: string;
  /** 占地左上角（格） */ x: number; y: number;
  /** 占地宽高（格）；精灵以占地底边中心为锚点向上绘制 */ w: number; h: number;
  /** 交互落脚点（格）：角色走到这里再触发交互；不可交互物件为占地正下方 */ ax: number; ay: number;
  /** 素材：建筑素材 id（bld_*）或 tiles_props 图集中的精灵名 */ sprite: string;
  label: string; target?: SceneTarget; solid: boolean;
  /** 平铺在地面（不参与遮挡排序） */ flat?: boolean;
  /** 换色（宗门主/辅色） */ c1?: string; c2?: string;
  /** 占地内可通行的列（山门牌坊中间） */ pass?: number[];
}
export type Ambient = 'none' | 'leaf' | 'firefly' | 'ember' | 'dust' | 'star' | 'mote';
export type Weather = 'clear' | 'rain' | 'snow' | 'mist' | 'bloodmist' | 'cloud';
export interface SceneTheme {
  /** 基底地形（用于边缘过渡图块 `${base}_e*`；空串表示不画过渡） */ base: string;
  /** 世界色调（整屏半透明覆盖），无则 null */ tint: string | null;
  ambient: Ambient;
  /** 室内/地下：无天气，自带环境暗度 0–1 */ indoor: boolean; dark: number;
  /** 灵气倍率（决定灵气光点密度） */ qi: number; world: number; type: RegionType;
  /** 是否随季节变化（凡人界/修真界的户外草地） */ seasonal: boolean;
  sect?: string; style?: string; c1: string; c2: string;
}
export interface LocalScene {
  region: string; key: string; w: number; h: number;
  /** 地面层：GROUND_TILES 的下标 */ ground: Uint16Array;
  /** 基底地形伸入本格的边缘掩码：1 北 2 南 4 西 8 东 16 西北 32 东北 64 西南 128 东南 */ edge: Uint8Array;
  /** 平铺装饰层：0 无，否则为 DECOR_TILES 下标 + 1 */ decor: Uint16Array;
  blocked: Uint8Array;
  objects: SceneObject[];
  spawn: { x: number; y: number }; npcSpots: { x: number; y: number }[];
  theme: SceneTheme;
}

/** 场景使用的地面图块名（与 tiles_ground.json 的 tiles 对应；动画图块只记首帧） */
export const GROUND_TILES = ['grass0', 'grass1', 'grass2', 'dirt', 'stone', 'stone2', 'plank', 'sand', 'snow', 'rock', 'demon', 'ruin', 'water0', 'cloud', 'void', 'star0', 'lava0', 'blood0', 'farm', 'herbfield'] as const;
export const DECOR_TILES = ['tuft', 'flowers_w', 'flowers_p', 'pebbles', 'mushroom', 'leaves', 'petals', 'bones', 'skull', 'crack', 'rune_mark', 'moss', 'shell', 'blood', 'embers', 'stardust', 'lily', 'reed', 'stepping', 'sword_broken', 'snowdrift', 'glowmoss', 'rails', 'cloudwisp'] as const;
type GName = typeof GROUND_TILES[number];
type DName = typeof DECOR_TILES[number];
const GI = Object.fromEntries(GROUND_TILES.map((n, i) => [n, i])) as Record<GName, number>;
const DI = Object.fromEntries(DECOR_TILES.map((n, i) => [n, i + 1])) as Record<DName, number>;

/** 物件尺寸：[占地宽, 占地高, 视觉高（格）]；未列出的为 1×1、视觉高 2 */
const DIMS: Record<string, [number, number, number]> = {
  bld_hut: [2, 1, 2], bld_hut2: [2, 1, 2], bld_house: [2, 1, 2], bld_house2: [2, 1, 2],
  bld_inn: [3, 2, 3], bld_market: [3, 2, 3], bld_auction: [3, 2, 3], bld_guild: [3, 2, 3],
  bld_hall_1: [4, 2, 3], bld_hall_2: [4, 2, 3], bld_hall_3: [4, 3, 4], bld_temple: [4, 2, 3], bld_demon_hall: [4, 2, 3],
  bld_pagoda: [2, 1, 4], bld_gate: [3, 1, 3], bld_cave: [2, 1, 2], bld_tomb: [3, 2, 3], bld_shrine_ruin: [2, 1, 2], bld_ascend: [4, 2, 3], bld_portal: [2, 1, 3],
  boulder: [2, 1, 2], stall: [2, 1, 2], stall_black: [2, 1, 2], board: [2, 1, 2], rune0: [2, 2, 2],
};
for (const t of [1, 2, 3]) {
  for (const k of ['library', 'alchemy', 'forge', 'vault', 'ward']) DIMS[`bld_${k}_${t}`] = [2, 1, 3];
  DIMS[`bld_dorm_${t}`] = [3, 1, 3]; DIMS[`bld_mine_${t}`] = [2, 1, 2]; DIMS[`bld_qi_${t}`] = [2, 2, 2];
  for (const k of ['arena', 'garden', 'beast']) DIMS[`bld_${k}_${t}`] = [3, 2, 2];
}
const dims = (s: string) => DIMS[s] ?? [1, 1, 2];

const FEAT_LABEL: Record<RegionFeat, string> = { market: '坊市', auction: '拍卖行', black: '黑市', inn: '客栈', portal: '传送阵', arena: '擂台', guild: '修士公会', mine: '矿洞', herb: '药田', work: '告示栏', ascend: '飞升台' };
const FEAT_ORDER: RegionFeat[] = ['ascend', 'portal', 'auction', 'guild', 'market', 'inn', 'arena', 'mine', 'herb', 'black', 'work'];
const WORLD_TINT: (string | null)[] = [null, null, 'rgba(127,224,208,0.06)', 'rgba(243,220,154,0.08)', 'rgba(181,140,255,0.08)', 'rgba(125,107,179,0.12)', 'rgba(74,122,184,0.10)', 'rgba(255,246,216,0.10)'];
const STREET: RegionType[] = ['town', 'city', 'sect', 'demon'];
const INDOOR: RegionType[] = ['mine', 'cave'];
const tierOf = (lv: number) => (lv >= 7 ? 3 : lv >= 4 ? 2 : 1);

/** 逐格稳定哈希 → [0,1)：装饰随机不受建筑增减影响 */
function th(seed: number, x: number, y: number, k: number): number {
  let h = seed ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(k + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

interface Inputs {
  reg: RegionDef; sectId?: string; sectName?: string; style?: string; c1: string; c2: string; hallTier: number;
  blds: { b: SectBuilding; tier: number }[]; cave?: string;
}
function inputsOf(g: GameState, regionId: string): Inputs {
  const reg: RegionDef = REGION[regionId] ?? { id: regionId, world: 0, name: regionId, type: 'road', x: 50, y: 50, desc: '', qi: 1, danger: 0, links: [], feats: [] };
  const sects = g.world?.sects ?? {};
  let sectId = reg.sect;
  // 玩家或其他势力把总部设在没有驻扎宗门的地点
  if (!sectId) sectId = Object.keys(sects).find(id => sects[id].home === regionId && sects[id].alive);
  const st = sectId ? sects[sectId] : undefined;
  const th0 = sectId ? SECT_THEME[st?.def ?? sectId] ?? SECT_THEME[sectId] : undefined;
  const def = sectId ? SECT[st?.def ?? sectId] ?? SECT[sectId] : undefined;
  const blds: Inputs['blds'] = [];
  let sum = 0;
  if (st && st.alive !== false) for (const d of SECT_BUILDINGS) { const lv = st.b?.[d.id] ?? 0; sum += lv; if (lv > 0) blds.push({ b: d.id, tier: tierOf(lv) }); }
  const power = def?.power ?? Math.min(99, 20 + sum * 2);
  const cave = g.player?.caves?.find(c => c.region === regionId);
  return {
    reg, sectId, sectName: st?.name ?? def?.name, style: th0?.style ?? (sectId ? 'clan' : undefined), c1: th0?.c1 ?? '#2f6f72', c2: th0?.c2 ?? '#c9a961',
    hallTier: power >= 70 ? 3 : power >= 30 ? 2 : 1, blds, cave: cave?.name,
  };
}
/** 影响场景布局的输入摘要：不变则无需重建场景 */
export function sceneKey(g: GameState, regionId: string): string {
  const i = inputsOf(g, regionId);
  return [regionId, i.sectId ?? '', i.hallTier, i.blds.map(b => b.b + b.tier).join(','), i.cave ? 1 : 0, i.reg.feats.join(',')].join('|');
}
/** 当日天气：由日期与地点确定 */
export function weatherOf(day: number, regionId: string): Weather {
  const reg = REGION[regionId]; if (!reg || INDOOR.includes(reg.type) || reg.type === 'tomb') return 'clear';
  const v = rand({ rng: hashSeed(regionId + ':' + Math.floor(day)) }), m = monthOf(day);
  if (reg.type === 'demon') return v < 0.55 ? 'bloodmist' : 'clear';
  if (reg.type === 'rift' || reg.type === 'star') return 'clear';
  if (reg.world >= 3) return v < 0.5 ? 'cloud' : v < 0.6 ? 'mist' : 'clear';
  if (m >= 10) return v < 0.35 ? 'snow' : v < 0.47 ? 'mist' : 'clear';
  return v < (m >= 4 && m <= 6 ? 0.3 : 0.2) ? 'rain' : v < 0.42 ? 'mist' : 'clear';
}

interface Lot { sprite: string; label: string; target?: SceneTarget; id: string; rc?: boolean }
type Scatter = [sprite: string, p: number];
type Flat = [tile: DName, p: number, on?: GName[]];
interface Style { base: GName; path: GName; border: 'tree' | 'cliff' | 'water' | 'cloud' | 'void' | 'star' | 'rock'; trees: string[]; solid: Scatter[]; flat: Flat[]; lamp?: string }
const GRASS: GName[] = ['grass0', 'grass1', 'grass2'];

function styleOf(i: Inputs): Style {
  const { reg } = i, w = reg.world, hi = reg.qi >= 2;
  const sky: Style['border'] = w >= 5 ? 'star' : w >= 2 ? 'cloud' : 'tree';
  const grassFlat: Flat[] = [['tuft', 0.12, GRASS], ['flowers_w', 0.04, GRASS], ['flowers_p', 0.03, GRASS], ['pebbles', 0.02]];
  switch (reg.type) {
    case 'town': return { base: 'grass0', path: 'dirt', border: sky, trees: ['broadleaf', 'broadleaf', 'pine'], solid: [['broadleaf', 0.04], ['bush', 0.03], ['haystack', 0.012], ['rock', 0.01], ['bush_flower', 0.015]], flat: grassFlat, lamp: 'lantern' };
    case 'city': return { base: 'stone', path: 'stone2', border: w >= 5 ? 'star' : w >= 2 ? 'cloud' : 'tree', trees: ['peach', 'broadleaf'], solid: [['crates', 0.02], ['peach', 0.02], ['stone_lamp', 0.012], ['bush_flower', 0.012]], flat: [['leaves', 0.02], ['petals', 0.03]], lamp: 'lantern' };
    case 'sect': case 'demon': {
      const st = reg.type === 'demon' ? 'demon' : i.style ?? 'clan';
      if (st === 'demon') return { base: 'demon', path: 'ruin', border: w >= 2 ? 'void' : 'rock', trees: ['dead_grey', 'spike', 'dead_grey'], solid: [['spike', 0.04], ['skullpile', 0.02], ['dead_grey', 0.04], ['crystal_pur', 0.012]], flat: [['bones', 0.05], ['skull', 0.03], ['blood', 0.03], ['embers', 0.03], ['crack', 0.03]], lamp: 'stone_lamp' };
      const base: GName = w >= 3 ? 'cloud' : 'grass0', fl: Flat[] = w >= 3 ? [['cloudwisp', 0.08, ['cloud']], ['stardust', 0.03]] : grassFlat;
      const S: Record<string, [string[], Scatter[]]> = {
        sword: [['pine', 'pine', 'bamboo'], [['stele', 0.02], ['sword_float', 0.018], ['pine', 0.03], ['rock', 0.012]]],
        alchemy: [['broadleaf', 'bamboo', 'peach'], [['herb', 0.03], ['herb_red', 0.015], ['furnace', 0.01], ['bush_flower', 0.03], ['peach', 0.02]]],
        beast: [['broadleaf', 'pine', 'broadleaf'], [['broadleaf', 0.05], ['bush', 0.04], ['remains', 0.006], ['rock', 0.015]]],
        formation: [['pine', 'bamboo'], [['disc', 0.02], ['crystal', 0.018], ['stone_lamp', 0.012], ['bamboo', 0.02]]],
        buddha: [['bamboo', 'pine', 'bamboo'], [['buddha', 0.012], ['stone_lamp', 0.02], ['burner', 0.012], ['peach', 0.02], ['bamboo', 0.02]]],
        forge: [['pine', 'pine'], [['crates', 0.02], ['cart', 0.012], ['rock', 0.02], ['ore', 0.012]]],
        clan: [['bamboo', 'peach', 'bamboo'], [['peach', 0.035], ['stone_lamp', 0.015], ['bamboo', 0.025], ['bush_flower', 0.02]]],
        holy: [['peach', 'pine'], [['pillar', 0.02], ['crystal_gol', 0.018], ['peach', 0.02], ['stone_lamp', 0.012]]],
        city: [['peach', 'broadleaf'], [['crates', 0.02], ['peach', 0.02]]],
      };
      const [trees, solid] = S[st] ?? S.clan;
      return { base, path: 'stone2', border: sky, trees, solid, flat: fl, lamp: 'stone_lamp' };
    }
    case 'mountain': return { base: 'grass0', path: w >= 3 ? 'stone2' : 'dirt', border: w >= 2 ? sky : 'rock', trees: ['pine', 'boulder', 'pine', 'rock'], solid: [['pine', 0.06], ['rock', 0.035], ['boulder', 0.012], ['bush', 0.02], ['herb', hi ? 0.02 : 0.008], [w >= 3 ? 'crystal_gol' : 'crystal', hi ? 0.018 : 0], ['peach', hi ? 0.025 : 0]], flat: [...grassFlat, ['cloudwisp', hi ? 0.06 : 0]] };
    case 'forest': { const dk = reg.danger >= 20; return { base: 'grass0', path: 'dirt', border: sky, trees: dk ? ['broadleaf_dark', 'pine_dark', 'broadleaf_dark'] : ['broadleaf', 'broadleaf', 'pine'], solid: [[dk ? 'broadleaf_dark' : 'broadleaf', 0.13], [dk ? 'pine_dark' : 'pine', 0.05], ['bush', 0.05], ['herb', 0.012], ['rock', 0.012], ['spirit_tree', w >= 2 ? 0.012 : 0]], flat: [['tuft', 0.16, GRASS], ['mushroom', 0.04, GRASS], ['flowers_w', 0.04, GRASS], ['flowers_p', 0.03, GRASS], ['leaves', 0.04]] }; }
    case 'mine': return { base: 'rock', path: 'plank', border: 'cliff', trees: [], solid: [['stalagmite', 0.03], [w >= 2 ? 'ore_pur' : 'ore', 0.03], ['rock', 0.04], ['cart', 0.012], ['crates', 0.012], ['ore_gol', 0.008]], flat: [['pebbles', 0.08], ['crack', 0.04], ['glowmoss', 0.03]] };
    case 'cave': return { base: 'rock', path: 'dirt', border: 'cliff', trees: [], solid: [['stalagmite', 0.06], ['rock', 0.03], ['crystal', 0.015], ['ore', 0.008], ['tombstone', reg.tags?.includes('legacy') ? 0.02 : 0]], flat: [['pebbles', 0.07], ['glowmoss', 0.05], ['bones', 0.03], ['crack', 0.04]] };
    case 'battlefield': return { base: w >= 3 ? 'demon' : w >= 2 ? 'rock' : 'sand', path: 'dirt', border: w >= 2 ? sky : 'rock', trees: ['rock', 'dead', 'boulder'], solid: [['dead', 0.03], ['pillar_broken', 0.015], ['rock', 0.02], ['grave', 0.025], ['remains', 0.012], [w >= 2 ? 'crystal_pur' : 'skullpile', 0.01]], flat: [['sword_broken', 0.07], ['bones', 0.05], ['skull', 0.02], ['crack', 0.03], ['blood', 0.012]] };
    case 'ruin': return { base: 'grass0', path: 'ruin', border: sky, trees: ['broadleaf_dark', 'rock', 'dead'], solid: [['pillar_broken', 0.04], ['pillar', 0.01], ['dead', 0.02], ['rock', 0.02], ['stele', 0.01], ['bush', 0.02]], flat: [['crack', 0.03], ['moss', 0.06], ['rune_mark', 0.03], ['tuft', 0.1, GRASS]] };
    case 'island': return { base: 'sand', path: 'plank', border: 'water', trees: [], solid: [['peach', 0.04], ['broadleaf', 0.04], ['rock', 0.02], ['herb', 0.015], ['bush_flower', 0.03]], flat: [['shell', 0.06, ['sand']], ['tuft', 0.12, GRASS], ['flowers_p', 0.05, GRASS], ['pebbles', 0.02]] };
    case 'forbidden': {
      const base: GName = w >= 7 ? 'star0' : w >= 6 ? 'void' : w >= 2 ? 'demon' : 'rock';
      return { base, path: w >= 6 ? 'cloud' : 'ruin', border: w >= 6 ? 'void' : w >= 2 ? 'void' : 'rock', trees: ['dead_grey', 'spike', 'rock'], solid: [['dead_grey', 0.05], ['tombstone', 0.03], ['spike', 0.02], ['crystal_pur', 0.02], ['skullpile', 0.012], ['pillar_broken', 0.012]], flat: [['bones', 0.05], ['skull', 0.03], ['crack', 0.03], ['stardust', w >= 6 ? 0.08 : 0]] };
    }
    case 'rift': { const base: GName = w >= 7 ? 'cloud' : w >= 6 ? 'star0' : 'void'; return { base, path: base === 'cloud' ? 'stone2' : 'cloud', border: base === 'cloud' ? 'water' : base === 'star0' ? 'void' : 'star', trees: [], solid: [['crystal_pur', 0.03], ['crystal', 0.02], ['meteor', 0.02], ['pillar_broken', 0.01]], flat: [['stardust', 0.08], ['rune_mark', 0.03]] }; }
    case 'star': return { base: 'star0', path: 'cloud', border: 'void', trees: [], solid: [['meteor', 0.05], ['crystal', 0.03], ['crystal_gol', 0.012]], flat: [['stardust', 0.12]] };
    case 'tomb': return { base: 'ruin', path: 'stone2', border: w >= 5 ? 'star' : 'rock', trees: ['rock', 'dead_grey', 'boulder'], solid: [['tombstone', 0.05], ['stone_lamp', 0.02], ['lion', 0.01], ['dead_grey', 0.03], ['pillar_broken', 0.02]], flat: [['crack', 0.04], ['moss', 0.05], ['bones', 0.02]] };
    default: { // road
      const base: GName = w >= 6 ? 'star0' : w >= 5 ? 'void' : w >= 2 ? 'cloud' : 'grass0';
      return { base, path: base === 'star0' || base === 'void' ? 'cloud' : 'stone2', border: w >= 5 ? 'void' : 'cloud', trees: [], solid: [['rock', base === 'grass0' ? 0.03 : 0], [w >= 2 ? 'crystal_gol' : 'pine', 0.025], ['pillar_broken', 0.012]], flat: base === 'grass0' ? grassFlat : [['stardust', 0.06], ['cloudwisp', 0.06, ['cloud']]], lamp: 'pillar' };
    }
  }
}

const MAXH = 40;
class Builder {
  w: number; h = MAXH; seed: number;
  ground: Uint16Array; decor: Uint16Array; solid: Uint8Array; liquid: Uint8Array; path: Uint8Array; keep: Uint8Array;
  objects: SceneObject[] = [];
  constructor(w: number, seed: number, public st: Style, public inp: Inputs) {
    this.w = w; this.seed = seed; const n = w * MAXH;
    this.ground = new Uint16Array(n); this.decor = new Uint16Array(n); this.solid = new Uint8Array(n); this.liquid = new Uint8Array(n); this.path = new Uint8Array(n); this.keep = new Uint8Array(n);
  }
  i(x: number, y: number) { return y * this.w + x; }
  inb(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  /** 铺路：该格永不被装饰/边界阻挡 */
  road(x: number, y: number, tile: GName = this.st.path) {
    if (!this.inb(x, y)) return; const k = this.i(x, y);
    this.ground[k] = this.liquid[k] ? GI.plank : GI[tile]; this.liquid[k] = 0; this.path[k] = 1; this.keep[k] = 1; this.decor[k] = 0;
  }
  free(x: number, y: number) { if (!this.inb(x, y)) return false; const k = this.i(x, y); return !this.solid[k] && !this.keep[k] && !this.liquid[k]; }
  areaFree(x: number, y: number, w: number, h: number, margin = 0) {
    for (let j = y - margin; j < y + h + margin; j++) for (let i = x - margin; i < x + w + margin; i++) if (!this.free(i, j)) return false;
    return true;
  }
  /** 放置物件并登记占地 */
  put(sprite: string, x: number, y: number, o: Partial<SceneObject> = {}): SceneObject {
    const [fw, fh] = dims(sprite), solid = o.solid ?? true;
    const ob: SceneObject = { id: o.id ?? `d:${x},${y}`, x, y, w: fw, h: fh, ax: x + (fw >> 1), ay: y + fh, sprite, label: '', solid, ...o };
    for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) if (this.inb(i, j)) {
      const k = this.i(i, j); this.keep[k] = 1;
      if (solid && !(ob.pass && ob.pass.includes(i - x))) this.solid[k] = 1;
    }
    this.objects.push(ob); return ob;
  }
  lot(l: Lot, x: number, y: number): SceneObject {
    return this.put(l.sprite, x, y, { id: l.id, label: l.label, target: l.target, ...(l.rc === false ? {} : { c1: this.inp.c1, c2: this.inp.c2 }) });
  }
  /** 从 (x,y) 铺路到最近的已有道路（广度优先，可架桥过水） */
  connect(x: number, y: number) {
    if (!this.inb(x, y) || this.solid[this.i(x, y)]) return false;
    const n = this.w * this.h, prev = new Int32Array(n).fill(-2), q = [this.i(x, y)]; prev[q[0]] = -1; let hit = -1;
    for (let qi = 0; qi < q.length && hit < 0; qi++) {
      const c = q[qi]; if (this.path[c]) { hit = c; break; }
      const cx = c % this.w, cy = (c - cx) / this.w;
      for (const [dx, dy] of [[0, 1], [0, -1], [-1, 0], [1, 0]]) {
        const nx = cx + dx, ny = cy + dy; if (nx < 1 || ny < 1 || nx >= this.w - 1 || ny >= this.h - 1) continue;
        const k = this.i(nx, ny); if (prev[k] !== -2 || this.solid[k]) continue;
        prev[k] = c; q.push(k);
      }
    }
    if (hit < 0) return false;
    for (let c = hit; c >= 0; c = prev[c]) this.road(c % this.w, Math.floor(c / this.w));
    return true;
  }
  /** 在偏好点附近找一块空地放置物件，并铺路连通其落脚点 */
  place(sprite: string, px: number, py: number, o: Partial<SceneObject> = {}, margin = 1): SceneObject | null {
    const [fw, fh, vh] = dims(sprite), bt = 2; let best = -1, bd = 1e9;
    for (let y = bt + vh - fh; y <= this.h - 3 - fh; y++) for (let x = bt; x <= this.w - bt - fw; x++) {
      if (!this.areaFree(x, y, fw, fh, margin)) continue;
      const fx = x + (fw >> 1), fy = y + fh; if (!this.inb(fx, fy) || this.solid[this.i(fx, fy)]) continue;
      const d = Math.abs(x + fw / 2 - px) + Math.abs(y + fh / 2 - py) * 1.2;
      if (d < bd) { bd = d; best = this.i(x, y); }
    }
    if (best < 0) return margin > 0 ? this.place(sprite, px, py, o, 0) : null;
    const ob = this.put(sprite, best % this.w, Math.floor(best / this.w), o);
    if (!ob.solid) { ob.ax = ob.x; ob.ay = ob.y; }
    this.connect(ob.ax, ob.ay);
    return ob;
  }
}

const GATHER_KIND: [RegExp, string, string][] = [[/^herb/, 'herb', '灵草'], [/^(ore|lingshi|xianjing)/, 'ore', '矿脉'], [/^core/, 'remains', '兽骸'], [/^shard/, 'crystal', '法则碎晶'], [/^chaos/, 'crystal_pur', '混沌精华']];
const BLD_NAME = Object.fromEntries(SECT_BUILDINGS.map(b => [b.id, b.name])) as Record<SectBuilding, string>;

export function buildScene(g: GameState, regionId: string): LocalScene {
  const inp = inputsOf(g, regionId), { reg } = inp, st = styleOf(inp), seed = hashSeed(regionId) || 1;
  const r = { rng: seed }, rp: number[] = []; for (let k = 0; k < 48; k++) rp.push(rand(r));
  const street = STREET.includes(reg.type), wide = reg.type === 'city';
  const W = wide ? 26 : street ? 25 : reg.type === 'road' || reg.type === 'rift' || reg.type === 'star' ? 21 : 23;
  const b = new Builder(W, seed, st, inp), cx = W >> 1, bt = 2;
  const spineCols = wide ? [cx - 1, cx] : [cx];

  // ── 需要安置的「地块」──
  const lots: Lot[] = [];
  if (inp.sectId) {
    const sty = reg.type === 'demon' ? 'demon' : inp.style;
    lots.push({ id: 'sect', sprite: sty === 'demon' ? 'bld_demon_hall' : sty === 'buddha' ? 'bld_temple' : `bld_hall_${inp.hallTier}`, label: inp.sectName ?? '宗门大殿', target: { kind: 'sect' } });
  }
  for (const f of FEAT_ORDER) if (reg.feats.includes(f)) {
    const sprite = f === 'market' ? 'bld_market' : f === 'auction' ? 'bld_auction' : f === 'inn' ? 'bld_inn' : f === 'guild' ? 'bld_guild' : f === 'arena' ? 'bld_arena_2' : f === 'portal' ? 'bld_portal'
      : f === 'mine' ? 'bld_mine_2' : f === 'ascend' ? 'bld_ascend' : f === 'black' ? 'stall_black' : f === 'work' ? 'board' : street ? 'bld_garden_2' : 'herb_pur';
    lots.push({ id: 'feat:' + f, sprite, label: f === 'herb' && !street ? '灵药丛' : FEAT_LABEL[f], target: { kind: 'feat', feat: f }, rc: !['bld_inn', 'bld_market', 'bld_auction', 'bld_guild'].includes(sprite) });
  }
  for (const bd of inp.blds) lots.push({ id: 'b:' + bd.b, sprite: `bld_${bd.b}_${bd.tier}`, label: BLD_NAME[bd.b], target: { kind: 'building', b: bd.b } });
  if (inp.cave) lots.push({ id: 'cave', sprite: 'bld_cave', label: inp.cave, target: { kind: 'cave' } });
  // 没有主建筑的荒野：放一个景观地标
  const landmark: Partial<Record<RegionType, string>> = { ruin: 'bld_shrine_ruin', tomb: 'bld_tomb', forbidden: 'bld_shrine_ruin' };
  const lm = reg.tags?.includes('legacy') && reg.type === 'cave' ? 'bld_tomb' : landmark[reg.type];
  if (!street && lm && !lots.some(l => dims(l.sprite)[0] >= 3 || l.sprite === 'bld_portal')) lots.unshift({ id: 'landmark', sprite: lm, label: '', rc: false });
  if (street) { // 民居填充，让聚落成形
    const fill = reg.type === 'town' ? ['bld_hut', 'bld_hut2', 'bld_hut', 'bld_house'] : reg.type === 'city' ? ['bld_house', 'bld_house2', 'bld_house', 'bld_house2'] : inp.style === 'buddha' ? ['bld_pagoda'] : [];
    const n = reg.type === 'sect' || reg.type === 'demon' ? fill.length : Math.max(2, 7 - lots.length);
    for (let k = 0; k < n && fill.length; k++) lots.push({ id: 'house:' + k, sprite: fill[k % fill.length], label: '', rc: false });
  }

  let spawn = { x: cx, y: 0 }, topY = bt, exploreRow = 0;
  const streetRows: number[] = [];
  if (street) {
    // ── 街巷式：主殿居北，沿中轴向南逐排安置 ──
    let y = bt, i = 0;
    const top = lots.length && (lots[0].id === 'sect' || dims(lots[0].sprite)[0] >= 3 || lots[0].sprite === 'bld_portal') ? lots[i++] : null;
    if (top) {
      const [fw, fh, vh] = dims(top.sprite), x = cx - (fw >> 1), baseRow = y + Math.max(vh, top.id === 'sect' ? 4 : vh) - 1;
      const ob = b.lot(top, x, baseRow - fh + 1); y = baseRow + 1;
      for (let xx = x - 1; xx <= x + fw; xx++) b.road(xx, y);
      if (top.id === 'sect' && reg.type !== 'city') { // 殿前石狮与旗幡
        b.put('lion', x - 1, baseRow, { id: 'lion:l' }); b.put('lion', x + fw, baseRow, { id: 'lion:r' });
        if (x - 2 >= bt) b.put('banner', x - 2, baseRow - 1, { id: 'banner:l', c1: inp.c1, c2: inp.c2 }); if (x + fw + 1 < W - bt) b.put('banner', x + fw + 1, baseRow - 1, { id: 'banner:r', c1: inp.c1, c2: inp.c2 });
      }
      void ob; topY = y; y += 1;
    } else { topY = y + 1; for (const c of spineCols) b.road(c, topY); y += 2; }
    const leftEdge = spineCols[0] - 2, rightStart = spineCols[spineCols.length - 1] + 2;
    while (i < lots.length) {
      let lx = leftEdge, rx = rightStart, side = streetRows.length & 1, vhMax = 2; const row: { l: Lot; x: number }[] = [];
      while (i < lots.length) {
        const [fw, , vh] = dims(lots[i].sprite); let px = -1;
        for (const s of [side, 1 - side]) {
          if (s === 0 && lx - fw + 1 >= bt) { px = lx - fw + 1; lx = px - 2; side = 1; break; }
          if (s === 1 && rx + fw - 1 <= W - 1 - bt) { px = rx; rx = px + fw + 1; side = 0; break; }
        }
        if (px < 0) break;
        row.push({ l: lots[i], x: px }); vhMax = Math.max(vhMax, vh); i++;
      }
      if (!row.length) { i++; continue; }
      if (row.some(e => e.l.id.startsWith('b:'))) vhMax = Math.max(vhMax, 3);   // 设施升级后高度不变，布局稳定
      const baseRow = y + vhMax - 1, sy = baseRow + 1; let x0 = spineCols[0], x1 = spineCols[spineCols.length - 1];
      for (const e of row) { const [fw, fh] = dims(e.l.sprite); b.lot(e.l, e.x, baseRow - fh + 1); x0 = Math.min(x0, e.x + (fw >> 1)); x1 = Math.max(x1, e.x + (fw >> 1)); }
      for (let xx = x0; xx <= x1; xx++) b.road(xx, sy);
      streetRows.push(sy); y = sy + 1;
    }
    const gate = reg.type === 'sect' || reg.type === 'demon';
    let H = y + (gate ? 4 : 3); if (H < 20) H = 20;
    b.h = Math.min(MAXH, H);
    if (gate) b.put('bld_gate', cx - 1, b.h - 5, { id: 'gate', pass: [1], c1: inp.c1, c2: inp.c2 });
    for (let yy = topY; yy < b.h; yy++) for (const c of spineCols) b.road(c, yy);
    spawn = { x: cx, y: b.h - 3 };
    exploreRow = streetRows.length ? streetRows[Math.floor(rp[5] * streetRows.length)] : topY + 3;
  } else {
    // ── 荒野式：蜿蜒小径自南向北，地标在径端，其余散布两侧 ──
    const big = lots.filter(l => dims(l.sprite)[0] >= 2).length;
    b.h = Math.min(30, 22 + Math.max(0, big - 2) * 3);
    const top = lots.length && dims(lots[0].sprite)[0] >= 2 ? lots.shift()! : null;
    topY = top ? bt + dims(top.sprite)[2] + 1 : 5;
    let x = cx;
    for (let y = b.h - 1; y >= topY; y--) {
      b.road(x, y);
      if (y % 3 === 0 && y < b.h - 4 && y > topY + 1) { const d = rp[8 + (y % 16)] < 0.4 ? -1 : rp[8 + (y % 16)] > 0.6 ? 1 : 0, nx = Math.max(7, Math.min(W - 8, x + d)); if (nx !== x) { b.road(nx, y); x = nx; } }
    }
    if (top) { const [fw, fh] = dims(top.sprite); b.lot(top, x - (fw >> 1), topY - fh); for (let xx = x - 1; xx <= x + 1; xx++) b.road(xx, topY); }
    spawn = { x: cx, y: b.h - 3 };
    exploreRow = topY + 3 + Math.floor(rp[5] * Math.max(1, b.h - topY - 9));
  }
  const H = b.h;

  // ── 基底地形 ──
  const baseFam: number[] = st.base === 'grass0' ? [GI.grass0, GI.grass1, GI.grass2] : [GI[st.base]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = b.i(x, y); if (b.path[k]) continue;
    const v = th(seed, x, y, 1);
    b.ground[k] = st.base === 'grass0' ? (v < 0.6 ? GI.grass0 : v < 0.86 ? GI.grass1 : GI.grass2) : GI[st.base];
  }

  // ── 探索小径（通向地图边缘）与出口路牌 ──
  const eSide = rp[6] < 0.5 ? 0 : 1, ex = eSide ? W - 1 : 0, ein = eSide ? W - 1 - bt : bt;
  b.connect(ein, exploreRow);
  for (let xx = Math.min(ex, ein); xx <= Math.max(ex, ein); xx++) b.road(xx, exploreRow);
  b.put('sign_trail', eSide ? W - 2 : 1, exploreRow - 1, { id: 'explore', label: '探索', target: { kind: 'explore' }, ax: eSide ? W - 2 : 1, ay: exploreRow });
  const sx = spineCols[spineCols.length - 1] + 1;
  b.put('sign_exit', sx, H - 2, { id: 'exit', label: '离开', target: { kind: 'exit' }, ax: sx - 1, ay: H - 2 });
  for (let yy = H - 3; yy < H; yy++) for (let xx = spineCols[0] - 1; xx <= sx + 1; xx++) b.keep[b.i(xx, yy)] = 1;   // 出口附近不种树，路牌可见

  // ── 荒野式的其余地块、打坐处、采集点 ──
  if (!street) lots.forEach((l, k) => {
    const sidePx = k % 2 ? cx + 6 : cx - 6, py = topY + 3 + k * 3.5;
    const ob = b.place(l.sprite, sidePx, Math.min(H - 5, py), { id: l.id, label: l.label, target: l.target, ...(l.rc === false ? {} : { c1: inp.c1, c2: inp.c2 }) });
    if (ob && l.id === 'feat:herb') for (const [dx, dy, s] of [[-1, 0, 'herb'], [1, 0, 'herb_red'], [0, -1, 'bush_flower']] as [number, number, string][]) if (b.areaFree(ob.x + dx, ob.y + dy, 1, 1)) b.put(s, ob.x + dx, ob.y + dy, { id: `herbdeco:${dx},${dy}` });
  });
  const cushion = b.place('cushion', street ? cx - 5 : cx + (rp[2] < 0.5 ? -4 : 4), topY + (street ? -1 : 2), { id: 'cultivate', label: '打坐', target: { kind: 'cultivate' }, solid: false, flat: true }, 0);
  void cushion;
  if (reg.gather?.length) {
    const n = Math.min(3, Math.max(2, reg.gather.length));
    for (let k = 0; k < n; k++) {
      const item = reg.gather[k % reg.gather.length].item, gk = GATHER_KIND.find(e => e[0].test(item)) ?? GATHER_KIND[0];
      const sprite = gk[1] === 'herb' ? ['herb', 'herb_red', 'herb_pur'][k % 3] : gk[1] === 'ore' ? (/xianjing|ore[6-8]/.test(item) ? 'ore_gol' : /lingshi|ore[4-5]/.test(item) ? 'ore_pur' : 'ore') : gk[1];
      const px = bt + 2 + rp[20 + k * 2] * (W - 2 * bt - 4), py = topY + 1 + rp[21 + k * 2] * (H - topY - 6);
      b.place(sprite, px, py, { id: 'gather:' + k, label: '采集·' + gk[2], target: { kind: 'gather' } });
    }
  }

  // ── 地形斑块：水塘 / 熔岩 / 农田 / 石板 / 云气 ──
  const blob = (tile: GName, cxp: number, cyp: number, rx: number, ry: number, liquid: boolean, salt: number) => {
    for (let y = Math.floor(cyp - ry - 1); y <= cyp + ry + 1; y++) for (let x = Math.floor(cxp - rx - 1); x <= cxp + rx + 1; x++) {
      if (x < bt || y < bt || x >= W - bt || y >= H - bt) continue; const k = b.i(x, y);
      const d = ((x - cxp) / rx) ** 2 + ((y - cyp) / ry) ** 2 + (th(seed, x, y, salt) - 0.5) * 0.5;
      if (d > 1 || b.solid[k] || b.keep[k]) continue;
      b.ground[k] = GI[tile]; if (liquid) b.liquid[k] = 1;
    }
  };
  const P = (k: number): [number, number] => [bt + 2 + rp[30 + k * 2] * (W - 2 * bt - 4), bt + 3 + rp[31 + k * 2] * (H - 2 * bt - 6)];
  const patches: Partial<Record<RegionType, [GName, number, number, boolean][]>> = {
    town: [['water0', 2.4, 1.6, true], ['farm', 2.6, 1.8, false], ['farm', 2.2, 1.6, false]], forest: [['water0', 2.6, 1.8, true], ['water0', 1.6, 1.2, true]],
    mountain: [['water0', 2, 1.4, true], ['rock', 2.6, 2, false], ['rock', 2, 1.6, false]], cave: [['water0', 2.4, 1.6, true], ['water0', 1.6, 1.2, true]],
    mine: [['water0', 1.6, 1.2, true], ['dirt', 2.4, 1.8, false]], demon: [['blood0', 2.4, 1.6, true], ['lava0', 1.8, 1.3, true], ['rock', 2.4, 1.8, false]],
    forbidden: [['blood0', 2, 1.4, true], ['ruin', 2.6, 2, false], ['ruin', 2, 1.6, false]], ruin: [['ruin', 3.2, 2.4, false], ['ruin', 2.6, 2, false], ['ruin', 2.2, 1.8, false], ['water0', 1.6, 1.2, true]],
    battlefield: [['rock', 2.6, 2, false], ['dirt', 2.4, 1.8, false], ['blood0', 1.4, 1, true]], island: [['grass0', 5.5, 5, false], ['grass1', 3.5, 3, false], ['water0', 1.6, 1.2, true]],
    tomb: [['stone', 2.6, 2, false], ['grass0', 2.4, 1.8, false]], sect: reg.world >= 3 ? [['stone2', 2.4, 1.8, false]] : [['water0', 2, 1.4, true]],
    rift: [['water0', 2, 1.4, reg.world >= 7]], road: reg.world < 2 ? [['rock', 2.6, 2, false], ['snow', 2.4, 1.8, false]] : [],
  };
  (patches[reg.type] ?? []).forEach(([tile, rx, ry, liq], k) => {
    if (reg.type === 'rift' && reg.world < 7) return;
    let [px, py] = P(k); if (reg.type === 'island' && k < 2) { px = W / 2 + (k ? 2 : -1); py = H / 2 - 1 + k * 2; }
    if ((tile === 'lava0' || tile === 'blood0') && reg.type === 'sect') return;
    blob(tile, px, py, rx, ry, liq, 40 + k);
  });
  if (reg.qi >= 2 && st.base === 'grass0') for (let k = 0; k < 3; k++) { const [px, py] = P(5 + k); blob('cloud', px, py, 2.2, 1.6, false, 60 + k); }

  // ── 边界：树墙 / 崖壁 / 水域 / 云海 / 虚空 ──
  const borderTile: Partial<Record<Style['border'], GName>> = { water: 'water0', cloud: 'cloud', void: 'void', star: 'star0' };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = b.i(x, y), d = Math.min(x, y, W - 1 - x, H - 1 - y), n = th(seed, x, y, 2);
    const inBorder = d < bt - 1 || (d === bt - 1 && (n < 0.8 || wide)) || (d === bt && n < 0.22 && !street);
    if (!inBorder || b.keep[k]) continue;
    const gt = borderTile[st.border];
    if (gt && GI[gt] !== GI[st.base]) { b.ground[k] = GI[gt]; b.liquid[k] = 1; continue; }
    if (gt) { b.liquid[k] = 1; b.ground[k] = GI.void; continue; }
    if (st.border === 'cliff') { b.put('cliff', x, y); continue; }
    if (wide && (y === 1 || y === H - 1) && x > 0 && x < W - 1) { b.put('wall', x, y); continue; }
    const list = st.trees.length ? st.trees : ['rock'];
    let s = list[Math.floor(th(seed, x, y, 3) * list.length)];
    if (st.border === 'rock' && n < 0.5) s = n < 0.2 ? 'boulder' : 'rock';
    if (dims(s)[0] > 1 && !b.areaFree(x, y, 2, 1)) s = 'rock';
    if (x + dims(s)[0] > W) s = 'rock';
    b.put(s, x, y);
  }

  // 崖壁：只有最靠内（下方不是崖）的一格露出崖面，其余画崖顶
  if (st.border === 'cliff') {
    const isCliff = new Uint8Array(W * H);
    for (const o of b.objects) if (o.sprite === 'cliff') isCliff[b.i(o.x, o.y)] = 1;
    for (const o of b.objects) if (o.sprite === 'cliff' && o.y + 1 < H && isCliff[b.i(o.x, o.y + 1)]) o.sprite = 'cliff_top';
  }
  // ── 中轴两侧的灯柱 / 石灯 / 接引石柱 ──
  if (st.lamp && (street || reg.type === 'road')) for (let y = topY + 1; y < H - 3; y++) {
    if ((y - topY) % 4 !== 1) continue;
    for (const x of [spineCols[0] - 1, spineCols[spineCols.length - 1] + 1]) if (b.free(x, y) && !b.path[b.i(x, y + 1)] ) b.put(st.lamp, x, y, { id: `lamp:${x},${y}` });
  }
  if (reg.type === 'sect' && inp.style === 'formation') for (let k = 0; k < 3; k++) { const [px, py] = P(8 + k), x = Math.round(px), y = Math.round(py); if (b.areaFree(x, y, 2, 2)) b.put('rune0', x, y, { id: 'rune:' + k, solid: false, flat: true }); }
  if (reg.type === 'rift' || reg.type === 'ruin') for (let k = 0; k < 2; k++) { const [px, py] = P(8 + k), x = Math.round(px), y = Math.round(py); if (b.areaFree(x, y, 2, 2)) b.put('rune0', x, y, { id: 'rune:' + k, solid: false, flat: true }); }

  // ── 散布装饰 ──
  const spawnK = b.i(spawn.x, spawn.y);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = b.i(x, y); if (b.keep[k] || b.solid[k] || k === spawnK) continue;
    const gt = GROUND_TILES[b.ground[k]];
    if (b.liquid[k]) { if (gt === 'water0') { const v = th(seed, x, y, 9); if (v < 0.14) b.decor[k] = DI.lily; else if (v < 0.2) b.decor[k] = DI.reed; } continue; }
    if (gt === 'farm' || gt === 'herbfield') continue;
    let v = th(seed, x, y, 4), done = false;
    // 紧邻道路的格子少放阻挡物，保持通行宽度
    const nearPath = b.path[b.i(x, y + 1)] || b.path[b.i(x, y - 1)] || b.path[b.i(x - 1, y)] || b.path[b.i(x + 1, y)];
    for (const [s, p0] of st.solid) {
      const p = nearPath ? (/leaf|peach|spirit|boulder/.test(s) ? 0 : p0 * 0.35) : p0;
      if (v < p) { const [fw, fh] = dims(s); if (fw === 1 && fh === 1) b.put(s, x, y); else if (b.areaFree(x, y, fw, fh) && x + fw < W - 1) b.put(s, x, y); done = true; break; }
      v -= p;
    }
    if (done) continue;
    let u = th(seed, x, y, 5);
    for (const [t, p, on] of st.flat) { if (on && !on.includes(gt)) continue; if (u < p) { b.decor[k] = DI[t]; break; } u -= p; }
  }
  // 矿道铁轨
  if (reg.type === 'mine') for (let y = topY + 1; y < H; y++) { const k = b.i(cx, y); if (b.path[k] && b.path[b.i(cx, y - 1)] && b.ground[k] === GI.plank) b.decor[k] = DI.rails; }

  // ── 汇总阻挡、过渡边缘 ──
  const n = W * H, blocked = new Uint8Array(n), edge = new Uint8Array(n);
  for (let k = 0; k < n; k++) blocked[k] = b.solid[k] || b.liquid[k] ? 1 : 0;
  const isBase = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && baseFam.includes(b.ground[b.i(x, y)]);
  const edgeBases = ['grass0', 'sand', 'snow', 'rock', 'demon', 'cloud', 'void', 'star0'];
  if (edgeBases.includes(st.base)) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (isBase(x, y)) continue;
    const N = isBase(x, y - 1), S = isBase(x, y + 1), Wd = isBase(x - 1, y), E = isBase(x + 1, y);
    let m = (N ? 1 : 0) | (S ? 2 : 0) | (Wd ? 4 : 0) | (E ? 8 : 0);
    if (!N && !Wd && isBase(x - 1, y - 1)) m |= 16; if (!N && !E && isBase(x + 1, y - 1)) m |= 32;
    if (!S && !Wd && isBase(x - 1, y + 1)) m |= 64; if (!S && !E && isBase(x + 1, y + 1)) m |= 128;
    edge[b.i(x, y)] = m;
  }

  // ── 连通性兜底：任何可交互物件的落脚点都必须从出生点可达 ──
  const reach = new Uint8Array(n);
  const flood = () => {
    reach.fill(0); const q = [b.i(spawn.x, spawn.y)]; reach[q[0]] = 1;
    for (let qi = 0; qi < q.length; qi++) { const c = q[qi], x = c % W, y = (c - x) / W; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const k = b.i(nx, ny); if (!reach[k] && !blocked[k]) { reach[k] = 1; q.push(k); } } }
  };
  blocked[b.i(spawn.x, spawn.y)] = 0; flood();
  const targetCell = new Uint8Array(n);
  for (const o of b.objects) if (o.target && o.solid) for (let j = o.y; j < o.y + o.h; j++) for (let i2 = o.x; i2 < o.x + o.w; i2++) if (b.inb(i2, j)) targetCell[b.i(i2, j)] = 1;
  let objects = b.objects;
  for (const o of b.objects) {
    if (!o.target || !b.inb(o.ax, o.ay) || reach[b.i(o.ax, o.ay)]) continue;
    // 从落脚点向外搜索到可达区域，沿途清障
    const prev = new Int32Array(n).fill(-2), q = [b.i(o.ax, o.ay)]; prev[q[0]] = -1; let hit = -1;
    for (let qi = 0; qi < q.length && hit < 0; qi++) {
      const c = q[qi]; if (reach[c]) { hit = c; break; } const x = c % W, y = (c - x) / W;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) continue; const k = b.i(nx, ny); if (prev[k] === -2 && !targetCell[k]) { prev[k] = c; q.push(k); } }
    }
    for (let c = hit; c >= 0; c = prev[c]) {
      if (blocked[c]) { blocked[c] = 0; const x = c % W, y = (c - x) / W; objects = objects.filter(d => d.target || !d.solid || !(x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h)); if (b.liquid[c]) b.ground[c] = GI.plank; }
    }
    flood();
  }

  // ── NPC 驻足点：道路上、可达、彼此留间距 ──
  const npcSpots: { x: number; y: number }[] = [];
  const cand: number[] = []; for (let k = 0; k < n; k++) if (b.path[k] && reach[k] && !blocked[k]) cand.push(k);
  cand.sort((a, c) => th(seed, a % W, Math.floor(a / W), 7) - th(seed, c % W, Math.floor(c / W), 7));
  for (const k of cand) {
    const x = k % W, y = Math.floor(k / W); if (y >= H - 2 || x < 2 || x > W - 3) continue;
    if (Math.abs(x - spawn.x) + Math.abs(y - spawn.y) < 2) continue;
    if (npcSpots.some(s => Math.abs(s.x - x) + Math.abs(s.y - y) < 3)) continue;
    npcSpots.push({ x, y }); if (npcSpots.length >= 18) break;
  }
  if (!npcSpots.length) npcSpots.push({ x: spawn.x, y: Math.max(1, spawn.y - 2) });

  const ambient: Ambient = reg.type === 'forest' ? 'firefly' : reg.type === 'demon' ? 'ember' : INDOOR.includes(reg.type) || reg.type === 'tomb' ? 'dust'
    : reg.type === 'rift' || reg.type === 'star' || st.base === 'star0' || st.base === 'void' ? 'star' : reg.qi >= 1.5 ? 'mote' : reg.type === 'town' || reg.type === 'mountain' ? 'leaf' : 'none';
  const theme: SceneTheme = {
    base: edgeBases.includes(st.base) ? (st.base === 'grass0' ? 'grass' : st.base === 'star0' ? 'star' : st.base) : '',
    tint: WORLD_TINT[reg.world] ?? null, ambient, indoor: INDOOR.includes(reg.type), dark: reg.type === 'cave' ? 0.34 : reg.type === 'mine' ? 0.26 : reg.type === 'tomb' ? 0.2 : 0,
    qi: reg.qi, world: reg.world, type: reg.type, seasonal: reg.world <= 1 && st.base === 'grass0' && reg.qi < 1.4,
    sect: inp.sectId, style: inp.style, c1: inp.c1, c2: inp.c2,
  };
  return {
    region: regionId, key: sceneKey(g, regionId), w: W, h: H,
    ground: b.ground.slice(0, n), edge, decor: b.decor.slice(0, n), blocked, objects, spawn, npcSpots, theme,
  };
}
