// 存档：IndexedDB 为主（localStorage 兜底），多槽位 + 自动存档 + 备份 + 导入导出 + 校验 + 版本迁移 + 离线收益。
import type { GameState } from '../core/types';
import { CFG } from '../data/config';
import { REALMS, MAX_REALM, baseXpRate, realmName } from '../data/realms';
import { REGION } from '../data/regions';
import { hashSeed } from '../core/rng';
import { defaultSettings, log } from './state';
import { cultRate, xpNeedOf } from './cultivate';
import { clampVitals, yearsLeft, ageOfPlayer } from './player';
import { tickWorld } from './world';
import { durStr } from '../core/time';
import { fmt } from '../core/fmt';

const DB = 'wangu-xiantu', STORE = 'saves';
export interface SaveMeta { slot: number; name: string; realm: string; age: number; day: number; saved: number; mode: string; over?: boolean; loc: string; playSec: number }
interface SaveRec { key: string; data: string; sum: number; meta: SaveMeta; v: number }

function openDb(): Promise<IDBDatabase | null> {
  return new Promise(res => {
    try { if (typeof indexedDB === 'undefined') return res(null); const rq = indexedDB.open(DB, 1); rq.onupgradeneeded = () => rq.result.createObjectStore(STORE, { keyPath: 'key' }); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null); rq.onblocked = () => res(null); } catch { res(null); }
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await openDb(); if (!db) return undefined;
  return new Promise(res => { try { const tx = db.transaction(STORE, mode), rq = fn(tx.objectStore(STORE)); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(undefined); tx.oncomplete = () => db.close(); } catch { res(undefined); } });
}
const lsKey = (k: string) => `${DB}:${k}`;
async function put(rec: SaveRec) { const ok = await idb('readwrite', s => s.put(rec)); if (ok === undefined) { try { localStorage.setItem(lsKey(rec.key), JSON.stringify(rec)); } catch { /* 空间不足时放弃兜底 */ } } }
async function get(key: string): Promise<SaveRec | undefined> { const r = await idb<SaveRec>('readonly', s => s.get(key)); if (r) return r; try { const t = localStorage.getItem(lsKey(key)); return t ? JSON.parse(t) : undefined; } catch { return undefined; } }
async function del(key: string) { await idb('readwrite', s => s.delete(key)); try { localStorage.removeItem(lsKey(key)); } catch { /* ignore */ } }

export const checksum = (s: string) => hashSeed(s) >>> 0;
export function metaOf(g: GameState): SaveMeta { const p = g.player; return { slot: g.meta.slot, name: p.name, realm: realmName(p.realm, p.stage), age: ageOfPlayer(g), day: g.day, saved: Date.now(), mode: p.mode, over: !!g.over, loc: REGION[p.loc]?.name ?? '', playSec: Math.round(g.meta.playSec) }; }
export function serialize(g: GameState): string { g.meta.saved = Date.now(); return JSON.stringify(g); }
/** 保存到槽位；写入前把旧档转存为备份 */
export async function saveGame(g: GameState, slot = g.meta.slot): Promise<void> {
  g.meta.slot = slot; const data = serialize(g), key = 'slot' + slot;
  const old = await get(key); if (old && Date.now() - (old.meta?.saved ?? 0) > 5 * 60 * 1000) await put({ ...old, key: key + '_bak' });
  await put({ key, data, sum: checksum(data), meta: metaOf(g), v: g.v });
}
export async function listSaves(): Promise<(SaveMeta | null)[]> { const out: (SaveMeta | null)[] = []; for (let i = 0; i < CFG.save.slots; i++) { const r = await get('slot' + i); out.push(r?.meta ?? null); } return out; }
export async function deleteSave(slot: number) { await del('slot' + slot); await del('slot' + slot + '_bak'); }
export type LoadResult = { ok: true; g: GameState; fromBackup?: boolean } | { ok: false; error: string };
/** 解析并校验存档文本 */
export function parseSave(data: string, sum?: number): LoadResult {
  if (sum !== undefined && checksum(data) !== sum) return { ok: false, error: '存档校验失败（数据已损坏）' };
  let g: GameState; try { g = JSON.parse(data); } catch { return { ok: false, error: '存档不是有效的 JSON' }; }
  const bad = validate(g); if (bad) return { ok: false, error: bad };
  return { ok: true, g: migrate(g) };
}
/** 结构检查：发现关键字段缺失或数值异常即判定损坏 */
export function validate(g: GameState): string | null {
  if (!g || typeof g !== 'object') return '存档为空'; if (typeof g.v !== 'number') return '缺少版本号'; if (g.v > CFG.save.version) return '存档来自更新的游戏版本';
  const p = g.player; if (!p || !g.world || !g.world.npcs || !g.world.sects) return '存档缺少角色或世界数据';
  if (!Number.isFinite(g.day) || !Number.isFinite(p.xp) || !Number.isFinite(p.lingshi)) return '存档数值异常';
  if (!(p.realm >= 0 && p.realm <= MAX_REALM) || !REALMS[p.realm]) return '境界数据异常'; if (!REGION[p.loc]) return '所在地点不存在';
  if (typeof p.inv !== 'object' || !Array.isArray(p.gear)) return '背包数据异常';
  return null;
}
/** 版本迁移与缺省字段补全（旧存档在新版本下继续可用） */
export function migrate(g: GameState): GameState {
  g.settings = { ...defaultSettings(), ...(g.settings ?? {}) }; g.prompts ??= []; g.log ??= []; g.nextPid ??= 1; g.nextUid ??= 1; g.meta ??= { created: Date.now(), saved: Date.now(), playSec: 0, slot: 0, name: g.player.name };
  const p = g.player; p.flags ??= {}; p.eventCd ??= {}; p.later ??= []; p.pets ??= []; p.buffs ??= []; p.used ??= {}; p.stat ??= {}; p.caves ??= []; p.recipes ??= []; p.discovered ??= [p.loc]; p.codex ??= []; p.unlocked ??= []; p.titles ??= []; p.rel ??= {}; p.paths ??= {}; p.laws ??= {}; p.skillBar ??= []; p.equipped ??= {}; p.rep ??= { righteous: 0, demonic: 0, fame: 0 }; p.sandMul ??= 1;
  for (const id of Object.keys(p.inv)) if (!(p.inv[id] > 0) || !Number.isFinite(p.inv[id])) delete p.inv[id];
  g.world.history ??= []; g.world.news ??= []; g.world.events ??= []; g.world.regions ??= {}; g.world.markets ??= {};
  // 战斗弹窗不跨存档保留进行中的状态；其余弹窗保留
  g.v = CFG.save.version; clampVitals(g); return g;
}
export async function loadGame(slot: number): Promise<LoadResult> {
  const r = await get('slot' + slot); if (!r) return { ok: false, error: '该槽位没有存档' };
  const a = parseSave(r.data, r.sum); if (a.ok) return a;
  const b = await get('slot' + slot + '_bak'); if (b) { const x = parseSave(b.data, b.sum); if (x.ok) return { ...x, fromBackup: true }; }
  return a;
}
export async function hasBackup(slot: number) { return !!(await get('slot' + slot + '_bak')); }
export async function loadBackup(slot: number): Promise<LoadResult> { const b = await get('slot' + slot + '_bak'); return b ? parseSave(b.data, b.sum) : { ok: false, error: '没有备份' }; }
/** 导出为带校验的 JSON 文本 */
export function exportSave(g: GameState): string { const data = serialize(g); return JSON.stringify({ game: 'wangu-xiantu', v: g.v, sum: checksum(data), exported: new Date().toISOString(), data }); }
export function importSave(text: string): LoadResult {
  let o: { game?: string; sum?: number; data?: string }; try { o = JSON.parse(text); } catch { return { ok: false, error: '导入内容不是有效的 JSON' }; }
  if (o?.game !== 'wangu-xiantu' || typeof o.data !== 'string') return { ok: false, error: '这不是《万古仙途》的存档文件' };
  return parseSave(o.data, o.sum);
}
/** 离线收益：只结算安全的修炼与世界演化，有上限，不触发随机事件，不会因寿元耗尽而死 */
export function settleOffline(g: GameState, now = Date.now()): { days: number; lines: string[] } | null {
  const p = g.player; if (g.over || g.prompts.length || g.secret) return null;
  const hours = Math.min(CFG.offline.maxHours, (now - (g.meta.saved || now)) / 3.6e6); if (hours < 0.1) return null;
  if (p.activity.kind !== 'cultivate' && p.activity.kind !== 'heal' && p.activity.kind !== 'work') return null;
  let days = Math.floor(hours * CFG.offline.daysPerHour); const safeDays = Math.floor((yearsLeft(g) - 1) * 360); days = Math.min(days, Math.max(0, safeDays)); if (days < 1) return null;
  const lines: string[] = [`离线 ${hours >= 1 ? hours.toFixed(1) + ' 小时' : Math.round(hours * 60) + ' 分钟'}，游戏内流逝 ${durStr(days)}（上限 ${CFG.offline.maxHours} 小时）`];
  if (p.activity.kind === 'cultivate') { const need = xpNeedOf(p), gain = Math.min(Math.max(0, need - p.xp), baseXpRate(p.realm) * cultRate(g).total * days * CFG.offline.efficiency); p.xp += gain; lines.push(`打坐修炼（效率 ${CFG.offline.efficiency * 100}%）：修为 +${fmt(gain)}`); }
  else if (p.activity.kind === 'heal') { p.injury = Math.max(0, p.injury - days); lines.push('静养疗伤：伤势好转'); }
  else lines.push('劳作所得已计入');
  g.day += days; tickWorld(g, days); clampVitals(g); log(g, `离线期间流逝了 ${durStr(days)}。`, 'info');
  const news = g.world.news.filter(n => n.day > g.day - days).slice(-3).map(n => '· ' + n.text); if (news.length) lines.push('期间天下大事：', ...news);
  return { days, lines };
}
