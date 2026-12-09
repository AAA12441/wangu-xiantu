// 秘境（Roguelike）：每层程序生成房间与通道，迷雾随神识揭开；遭遇妖兽、宝箱、灵药、陷阱、祭坛、传承与对手修士。
// 纯逻辑，可序列化；界面只负责绘制与把点击转成逐格移动。
import type { GameState, SecretRun, SecretObj, SecretObjKind } from '../core/types';
import { rand, ri, pick, chance, clamp, wpick, hashSeed } from '../core/rng';
import { REGION } from '../data/regions';
import { lvOf, fromLv } from '../data/realms';
import { ITEM, EQUIP } from '../data/items';
import { rollLoot } from '../data/loot';
import { calcStats, addItem, addLingshi, makeEquip, giveEquip, addBuff, collectMods, bump, clampVitals } from './player';
import { startBattle } from './encounter';
import { report, log } from './state';
import { spendDays } from './time';
import { randomTech } from './effects';
import { learnTech, addInsight } from './cultivate';
import { triggerEvent } from './events';
import { fmt } from '../core/fmt';

export const SECRET_W = 28, SECRET_H = 36;
const THEMES: Record<string, SecretRun['theme']> = { ruin: 'ruin', tomb: 'ruin', forbidden: 'demon', demon: 'demon', star: 'star', rift: 'star', forest: 'forest', mountain: 'cave', mine: 'cave', cave: 'cave', island: 'forest', battlefield: 'ruin' };
export const THEME_NAMES: Record<SecretRun['theme'], string> = { ruin: '上古遗迹', cave: '幽深洞窟', forest: '秘林', demon: '魔窟', star: '星墟' };
export const OBJ_NAMES: Record<SecretObjKind, string> = { enemy: '妖物', elite: '强敌', boss: '镇守者', chest: '宝箱', herb: '灵药', ore: '灵矿', trap: '禁制', altar: '祭坛', spring: '灵泉', legacy: '传承石碑', stairs: '下层入口', exit: '出口', rival: '修士' };
/** 秘境祭坛增益：仅在本次秘境内生效 */
export const BOONS: Record<string, { name: string; mods: import('../core/types').Mods }> = {
  b_atk: { name: '战意', mods: { atkPct: 0.2 } }, b_def: { name: '石肤', mods: { defPct: 0.25 } }, b_hp: { name: '血气', mods: { hpPct: 0.2 } },
  b_spd: { name: '疾风', mods: { spdPct: 0.2 } }, b_crit: { name: '锐眼', mods: { crit: 0.08 } }, b_loot: { name: '寻宝', mods: { lootPct: 0.3 } }, b_sense: { name: '灵觉', mods: { sensePct: 0.4 } },
};

const idx = (r: SecretRun, x: number, y: number) => y * r.w + x;
export const walkable = (r: SecretRun, x: number, y: number) => x >= 0 && y >= 0 && x < r.w && y < r.h && r.tiles[idx(r, x, y)] === 1;
export const objAt = (r: SecretRun, x: number, y: number) => r.objs.find(o => o.x === x && o.y === y && !o.done);
/** 神识决定迷雾视野半径（格） */
export function sightOf(g: GameState): number { const m = collectMods(g); return clamp(3 + Math.floor(g.player.attrs.soul / 30) + Math.round((m.sensePct ?? 0) * 5) + (g.secret?.boons.includes('b_sense') ? 2 : 0), 3, 9); }

/** 进入秘境。region 为秘境所在地；lv 为强度（总等级）。 */
export function enterSecret(g: GameState, region: string, lv: number, name: string, eventId?: number): string | null {
  const p = g.player; if (g.secret) return '已在秘境中'; if (p.activity.kind === 'travel') return '正在赶路'; if (p.injury >= 60) return '伤势太重，进去就是送死';
  const reg = REGION[region]; const seed = (hashSeed(region + name) ^ g.day) >>> 0 || 1;
  const run: SecretRun = { name, region, lv, theme: THEMES[reg?.type ?? ''] ?? 'ruin', seed, floor: 0, floors: lv >= 40 ? 4 : lv >= 13 ? 3 : 2, w: SECRET_W, h: SECRET_H, tiles: [], seen: [], px: 0, py: 0, objs: [], nextObj: 1, loot: { items: {}, lingshi: 0, equips: [] }, boons: [], steps: 0, entered: g.day, eventId };
  genFloor(run, 1); g.secret = run; p.activity = { kind: 'idle' }; reveal(g); bump(g, 'secrets');
  log(g, `你踏入秘境「${name}」。`, 'info');
  return null;
}
/** 生成一层：随机房间 + L 形通道；对象按层数与强度布置。确定性：只依赖 seed 与层数。 */
export function genFloor(run: SecretRun, floor: number) {
  const r = { rng: (run.seed + floor * 7919) | 0 || 1 }, W = run.w, H = run.h;
  run.floor = floor; run.tiles = new Array(W * H).fill(0); run.seen = new Array(W * H).fill(0); run.objs = [];
  const rooms: { x: number; y: number; w: number; h: number }[] = [];
  for (let tries = 0; tries < 120 && rooms.length < 10; tries++) {
    const w = ri(r, 4, 8), h = ri(r, 4, 7), x = ri(r, 1, W - w - 2), y = ri(r, 1, H - h - 2);
    if (rooms.some(o => x < o.x + o.w + 1 && x + w + 1 > o.x && y < o.y + o.h + 1 && y + h + 1 > o.y)) continue;
    rooms.push({ x, y, w, h });
  }
  rooms.sort((a, b) => a.y - b.y || a.x - b.x);
  const carve = (x: number, y: number) => { if (x > 0 && y > 0 && x < W - 1 && y < H - 1) run.tiles[y * W + x] = 1; };
  for (const o of rooms) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) carve(x, y);
  const c = (o: typeof rooms[0]) => ({ x: o.x + (o.w >> 1), y: o.y + (o.h >> 1) });
  for (let i = 1; i < rooms.length; i++) { const a = c(rooms[i - 1]), b = c(rooms[i]); if (rand(r) < 0.5) { for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) carve(x, a.y); for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) carve(b.x, y); } else { for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) carve(a.x, y); for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) carve(x, b.y); } }
  // 额外的环路，避免一条道走到黑
  for (let k = 0; k < 2 && rooms.length > 3; k++) { const a = c(pick(r, rooms)), b = c(pick(r, rooms)); for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) carve(x, a.y); for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) carve(b.x, y); }
  // 房间内零星的水洼/石柱（障碍），不堵死通道：只放在房间内部非中心行列
  for (const o of rooms.slice(1)) if (o.w >= 6 && o.h >= 5 && rand(r) < 0.4) run.tiles[(o.y + 1) * W + o.x + 1] = 2;
  const start = c(rooms[0]); run.px = start.x; run.py = start.y;
  const last = rooms[rooms.length - 1], end = c(last), final = floor >= run.floors;
  const add = (kind: SecretObjKind, x: number, y: number, extra: Partial<SecretObj> = {}) => { if (run.tiles[y * W + x] !== 1 || run.objs.some(o => o.x === x && o.y === y) || (x === run.px && y === run.py)) return false; run.objs.push({ id: run.nextObj++, x, y, kind, ...extra }); return true; };
  const reg = REGION[run.region], beasts = reg?.beasts?.length ? reg.beasts : ['wolf', 'snake', 'ghost'];
  add(final ? 'boss' : 'stairs', end.x, end.y, final ? { beast: pick(r, beasts) } : {});
  if (final) { add('exit', end.x + 1, end.y) || add('exit', end.x - 1, end.y) || add('exit', end.x, end.y + 1); }
  // 每层都有一个回头的出口（第一层入口处），允许中途撤离
  if (floor === 1) add('exit', start.x - 1, start.y) || add('exit', start.x + 1, start.y) || add('exit', start.x, start.y - 1);
  const kinds: [SecretObjKind, number][] = [['enemy', 30], ['chest', 14], ['herb', 12], ['ore', 8], ['trap', 10], ['altar', 6], ['spring', 5], ['elite', 6], ['legacy', 2], ['rival', 5]];
  for (const o of rooms.slice(1, -1).concat(rooms.length > 2 ? [] : [])) {
    const n = ri(r, 1, 3);
    for (let i = 0; i < n; i++) { const k = wpick(r, kinds, x => x[1])[0]; add(k, ri(r, o.x, o.x + o.w - 1), ri(r, o.y, o.y + o.h - 1), { beast: k === 'enemy' || k === 'elite' ? pick(r, beasts) : undefined, hidden: k === 'trap' }); }
  }
}
/** 根据视野揭开迷雾 */
export function reveal(g: GameState) {
  const run = g.secret; if (!run) return; const R = sightOf(g);
  for (let y = run.py - R; y <= run.py + R; y++) for (let x = run.px - R; x <= run.px + R; x++) {
    if (x < 0 || y < 0 || x >= run.w || y >= run.h) continue; if ((x - run.px) ** 2 + (y - run.py) ** 2 > R * R) continue;
    if (losClear(run, run.px, run.py, x, y)) run.seen[idx(run, x, y)] = 1;
  }
}
function losClear(run: SecretRun, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 1; i < n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); if (run.tiles[idx(run, x, y)] === 0) return false; } return true;
}
export type StepResult = { moved: boolean; stop: boolean; msg?: string };
/** 向相邻格移动一步；踏上/撞上对象时触发交互并停下。 */
export function stepTo(g: GameState, x: number, y: number): StepResult {
  const run = g.secret; if (!run || g.prompts.length || run.fighting) return { moved: false, stop: true };
  if (Math.abs(x - run.px) + Math.abs(y - run.py) !== 1) return { moved: false, stop: true };
  const o = objAt(run, x, y);
  if (o && blocking(o.kind)) { interact(g, o); return { moved: false, stop: true }; }
  if (!walkable(run, x, y)) return { moved: false, stop: true };
  run.px = x; run.py = y; run.steps++; reveal(g);
  if (o) { interact(g, o); return { moved: true, stop: true }; }
  // 遍历中的随机奇遇（低概率），触发秘境事件
  if (run.steps % 40 === 0 && chance(g, 0.35) && triggerEvent(g, 'secret', run.region)) return { moved: true, stop: true };
  return { moved: true, stop: false };
}
const blocking = (k: SecretObjKind) => k === 'enemy' || k === 'elite' || k === 'boss' || k === 'rival' || k === 'chest' || k === 'altar' || k === 'legacy' || k === 'spring' || k === 'stairs' || k === 'exit' || k === 'ore' || k === 'herb';
function addLoot(run: SecretRun, l: { items: Record<string, number>; lingshi: number; equips: { def: string; q: number }[] }) {
  for (const id in l.items) run.loot.items[id] = (run.loot.items[id] ?? 0) + l.items[id]; run.loot.lingshi += l.lingshi; run.loot.equips.push(...l.equips);
}
const lootStr = (l: { items: Record<string, number>; lingshi: number; equips: { def: string; q: number }[] }) => [...Object.entries(l.items).map(([id, n]) => `${ITEM[id]?.name ?? id} ×${n}`), ...(l.lingshi ? [`灵石 ${fmt(l.lingshi)}`] : []), ...l.equips.map(e => `【${EQUIP[e.def]?.name ?? e.def}】`)];
function interact(g: GameState, o: SecretObj) {
  const run = g.secret!, p = g.player, luck = p.attrs.luck + (collectMods(g).lootPct ?? 0) * 60 + (run.boons.includes('b_loot') ? 20 : 0), lv = run.lv + (run.floor - 1) * 2;
  switch (o.kind) {
    case 'enemy': case 'elite': case 'boss': case 'rival': {
      const rank = o.kind === 'enemy' ? 'normal' : o.kind === 'rival' ? 'elite' : o.kind;
      run.fighting = o.id;
      startBattle(g, o.kind === 'rival' ? { kind: 'human', lv: lv + 1, rank: 'elite' } : { kind: o.beast ?? 'wolf', lv: lv + (o.kind === 'boss' ? 3 : o.kind === 'elite' ? 1 : 0), rank: rank as 'normal' | 'elite' | 'boss', n: o.kind === 'enemy' && chance(g, 0.3) ? 2 : 1 },
        { title: `${run.name} · ${OBJ_NAMES[o.kind]}`, kind: o.kind === 'boss' ? 'boss' : o.kind === 'rival' ? 'duel' : 'beast', region: run.region, win: [{ t: 'flag', k: 'secret_win', v: o.id }], lose: [{ t: 'flag', k: 'secret_lose', v: 1 }], flee: [{ t: 'flag', k: 'secret_flee', v: o.id }] });
      return;
    }
    case 'chest': { o.done = true; const l = rollLoot(g, run.floor >= run.floors ? 'rare' : 'chest', lv, luck); addLoot(run, l); report(g, '宝箱', '尘封的宝箱应手而开。', lootStr(l), 'good'); return; }
    case 'herb': case 'ore': { o.done = true; const l = rollLoot(g, o.kind === 'herb' ? 'herb' : 'ore', lv, luck); addLoot(run, l); report(g, o.kind === 'herb' ? '灵药' : '灵矿', o.kind === 'herb' ? '一株沐浴着秘境灵气的灵药。' : '岩壁中嵌着闪光的矿脉。', lootStr(l), 'good'); return; }
    case 'trap': {
      o.done = true; const s = calcStats(g), dodge = clamp(0.25 + p.attrs.soul / 250 + (run.boons.includes('b_sense') ? 0.2 : 0), 0, 0.85);
      if (chance(g, dodge)) { report(g, '禁制', '神识一扫，你察觉到脚下的禁制，及时避开。', [], 'info'); return; }
      const dmg = Math.round(s.hp * (0.12 + rand(g) * 0.12)); p.hp = Math.max(1, p.hp - dmg); report(g, '禁制', '脚下阵纹骤亮，残存的上古禁制将你击中！', [`气血 -${fmt(dmg)}`], 'bad'); return;
    }
    case 'altar': { o.done = true; const left = Object.keys(BOONS).filter(b => !run.boons.includes(b)); if (!left.length) return; const b = pick(g, left); run.boons.push(b); addBuff(g, { id: 'secret_' + b, name: '秘境·' + BOONS[b].name, mods: BOONS[b].mods, days: 9999 }); report(g, '祭坛', `你向古老的祭坛行礼，一缕力量涌入体内。`, [`获得「${BOONS[b].name}」（离开秘境后消散）`], 'good'); return; }
    case 'spring': { o.done = true; const s = calcStats(g); p.hp = s.hp; p.mp = s.mp; p.injury = Math.max(0, p.injury - 20); report(g, '灵泉', '泉水清冽，灵气氤氲。你在泉边调息片刻，伤势与灵力尽复。', [], 'good'); return; }
    case 'legacy': {
      o.done = true; const t = randomTech(g, undefined, undefined); const lines: string[] = [];
      if (t && !p.techs[t]) { const err = learnTech(g, t); if (!err) lines.push(`习得功法（详见功法页）`); }
      if (p.realm >= 3) { addInsight(g, 10); lines.push('瓶颈感悟 +10%'); }
      report(g, '传承石碑', '石碑上残留着前人的道痕。你静坐参悟，若有所得。', lines, 'good'); return;
    }
    case 'stairs': { genFloor(run, run.floor + 1); reveal(g); report(g, `第 ${run.floor} 层`, `你踏入更深处。灵气愈发浓郁，危险也愈发浓重。`, [], 'info'); return; }
    case 'exit': leaveSecret(g, true); return;
  }
}
/** 战斗结束后由界面调用：根据战斗结果标记对象或结束秘境 */
export function syncSecret(g: GameState) {
  const run = g.secret, f = g.player.flags; if (!run) return;
  if (f.secret_lose) { delete f.secret_lose; delete f.secret_win; delete f.secret_flee; run.fighting = undefined; if (g.secret) leaveSecret(g, false); return; }
  if (f.secret_win) { const o = run.objs.find(x => x.id === f.secret_win); delete f.secret_win; run.fighting = undefined; if (o) { o.done = true; const l = rollLoot(g, o.kind === 'boss' ? 'boss' : o.kind === 'rival' ? 'human' : 'beast', run.lv + (run.floor - 1) * 2, g.player.attrs.luck); addLoot(run, l); if (o.kind === 'boss') { const e = rollLoot(g, 'legacy', run.lv + 4, g.player.attrs.luck); addLoot(run, e); } } }
  if (f.secret_flee) { const o = run.objs.find(x => x.id === f.secret_flee); delete f.secret_flee; run.fighting = undefined; if (o) { const back = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => [run.px - dx, run.py - dy]).find(([x, y]) => walkable(run, x, y) && !objAt(run, x, y)); if (back) { run.px = back[0]; run.py = back[1]; } } }
  if (!g.prompts.some(x => x.t === 'battle')) run.fighting = undefined;
}
/** 离开秘境：成功则带出全部收获，战败被逐出则失去一半 */
export function leaveSecret(g: GameState, ok: boolean) {
  const run = g.secret; if (!run) return; const p = g.player; g.secret = undefined;
  p.buffs = p.buffs.filter(b => !b.id.startsWith('secret_'));
  const keep = ok ? 1 : 0.5, lines: string[] = [];
  for (const id in run.loot.items) { const n = Math.floor(run.loot.items[id] * keep); if (n > 0 && addItem(g, id, n)) lines.push(`${ITEM[id]?.name ?? id} ×${n}`); }
  const ls = Math.floor(run.loot.lingshi * keep); if (ls) { addLingshi(g, ls); lines.push(`灵石 ${fmt(ls)}`); }
  for (const e of run.loot.equips.slice(0, ok ? 99 : Math.floor(run.loot.equips.length / 2))) { const x = giveEquip(g, makeEquip(g, e.def, e.q, false)); if (x) lines.push(`【${EQUIP[e.def]?.name}】（未鉴定）`); }
  spendDays(g, Math.max(1, Math.round(run.steps / 25)) + run.floor * 2);
  p.loc = run.region; clampVitals(g);
  if (run.eventId) { const ev = g.world.events.find(e => e.id === run.eventId); if (ev && ok && run.floor >= run.floors) ev.until = Math.min(ev.until, g.day); }
  report(g, ok ? `离开${run.name}` : '被逐出秘境', ok ? `你带着收获离开了「${run.name}」。` : `你重伤遁出「${run.name}」，慌乱中遗落了一半的收获。`, lines.length ? lines : ['一无所获'], ok ? 'good' : 'bad');
  if (!ok) p.injury = clamp(p.injury + 30, 0, 100);
  void lvOf; void fromLv;
}
/** 当前所在地可进入的秘境（世界事件「秘境开启」） */
export function secretsHere(g: GameState) { return g.world.events.filter(e => e.kind === 'secret' && e.region === g.player.loc && e.until > g.day); }
