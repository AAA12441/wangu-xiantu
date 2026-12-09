// 洞府与小世界：购置、建设、灵田种植、仓储；高阶开辟小世界。
import type { GameState, Cave, BuildingId, SmallWorld } from '../core/types';
import { clamp, ri } from '../core/rng';
import { REGION } from '../data/regions';
import { REALMS, wealthAt, realmGrade, WORLDS } from '../data/realms';
import { ITEM } from '../data/items';
import { fmt } from '../core/fmt';
import { addItem, takeItem, countItem, spend, hasPerk, hasLawPerk, bump } from './player';
import { regionQi } from './world';
import { log } from './state';
import type { Res } from './actions';
const OK = (msg: string): Res => ({ ok: true, msg }), NO = (msg: string): Res => ({ ok: false, msg });

export const CAVE_BUILDINGS: { id: BuildingId; name: string; desc: string; max: number }[] = [
  { id: 'qi', name: '聚灵阵', desc: '每级使洞府内灵气 +25%。', max: 9 },
  { id: 'field', name: '灵田', desc: '每级增加 2 块灵田，用于种植灵药。', max: 6 },
  { id: 'alchemy', name: '丹房', desc: '每级炼丹成功率 +4%，炼丹耗时 -8%。', max: 9 },
  { id: 'forge', name: '器室', desc: '每级炼器/制符/刻阵成功率 +4%。', max: 9 },
  { id: 'beast', name: '灵兽栏', desc: '每级灵兽成长 +20%，可多养一只。', max: 5 },
  { id: 'store', name: '库房', desc: '可存放物品，死亡时库房之物不会遗失。', max: 1 },
  { id: 'ward', name: '防御阵法', desc: '每级降低洞府被窃/遇袭的概率，并使在此渡劫的劫威 -3%。', max: 9 },
  { id: 'study', name: '推演室', desc: '每级参悟功法与感悟法则速度 +10%，可在此推演、融合功法。', max: 9 },
  { id: 'disciple', name: '别院', desc: '弟子可在此修行，其成长 +10%/级。', max: 5 },
];
export const caveHere = (g: GameState): Cave | undefined => g.player.caves.find(c => c.region === g.player.loc);
export const cavePrice = (g: GameState, region = g.player.loc) => Math.round(wealthAt(Math.max(4, Math.floor((REGION[region].danger - 1) / 4) + 1)) * 2 * regionQi(g, region));
export function canOpenCave(g: GameState): string | null {
  const p = g.player, r = REGION[p.loc]; if (p.realm < 4) return '炼气之后方可开辟洞府'; if (caveHere(g)) return '此地已有你的洞府';
  if (p.caves.length >= 1 + Math.floor(p.realm / 4)) return `以你如今的修为，最多维持 ${1 + Math.floor(p.realm / 4)} 处洞府`;
  if (['rift', 'road'].includes(r.type)) return '此地无处落脚'; return null;
}
export function openCave(g: GameState): Res {
  const err = canOpenCave(g); if (err) return NO(err); const p = g.player, cost = cavePrice(g); if (!spend(g, cost)) return NO(`需 ${fmt(cost)} 灵石（购置地契、布置禁制）`);
  const r = REGION[p.loc]; p.caves.push({ id: g.nextUid++, name: `${r.name}洞府`, region: r.id, b: {}, plots: [], store: {} }); bump(g, 'caves'); log(g, `在${r.name}开辟了一处洞府。`, 'good'); return OK('洞府落成。石门合拢，外界的喧嚣被隔绝在外。');
}
export const caveBuildCost = (c: Cave, b: BuildingId) => Math.round(wealthAt(4 + REGION[c.region].world * 3) * 0.5 * Math.pow(2, c.b[b] ?? 0));
export function buildCave(g: GameState, b: BuildingId): Res {
  const c = caveHere(g); if (!c) return NO('不在洞府所在地'); const d = CAVE_BUILDINGS.find(x => x.id === b)!, lv = c.b[b] ?? 0; if (lv >= d.max) return NO('已至最高等级');
  const cost = caveBuildCost(c, b); if (!spend(g, cost)) return NO(`需 ${fmt(cost)} 灵石`); c.b[b] = lv + 1; if (b === 'field') c.plots.push({}, {}); return OK(`${d.name}升至 ${lv + 1} 级`);
}
export function plant(g: GameState, idx: number, seed: string): Res { const c = caveHere(g), d = ITEM[seed]; if (!c || !c.plots[idx]) return NO('没有这块灵田'); if (c.plots[idx].seed) return NO('这块田已有作物'); if (!d?.grow) return NO('这不是种子'); if (!takeItem(g, seed, 1)) return NO('没有种子'); const k = g.player.talents.includes('lingzhi') ? 0.85 : 1; c.plots[idx] = { seed, planted: g.day, ready: g.day + Math.round(d.grow.days * k / Math.pow(regionQi(g, c.region), 0.3)) }; return OK(`种下了${d.name}`); }
export function harvest(g: GameState, idx: number): Res {
  const c = caveHere(g), pl = c?.plots[idx]; if (!c || !pl?.seed) return NO('这里什么也没种'); if ((pl.ready ?? 1e18) > g.day) return NO(`还需 ${Math.ceil(pl.ready! - g.day)} 天成熟`);
  const d = ITEM[pl.seed].grow!; let n = ri(g, d.n[0], d.n[1]); if (g.player.talents.includes('lingzhi')) n = Math.ceil(n * 1.3); if (g.player.physique === 'yaoling') n += 1;
  addItem(g, d.out, n); c.plots[idx] = {}; bump(g, 'harvests'); return OK(`收获 ${ITEM[d.out]?.name} ×${n}`);
}
export function harvestAll(g: GameState): Res { const c = caveHere(g); if (!c) return NO('不在洞府'); const out: string[] = []; c.plots.forEach((pl, i) => { if (pl.seed && (pl.ready ?? 1e18) <= g.day) { const r = harvest(g, i); if (r.ok) out.push(r.msg); } }); return out.length ? OK(out.join('；')) : NO('没有成熟的灵药'); }
export function storeItem(g: GameState, item: string, n: number, take = false): Res { const c = caveHere(g); if (!c || !c.b.store) return NO('需要先建造库房'); if (take) { if ((c.store[item] ?? 0) < n) return NO('库存不足'); c.store[item] -= n; if (c.store[item] <= 0) delete c.store[item]; addItem(g, item, n); return OK('已取出'); } if (!takeItem(g, item, n)) return NO('数量不足'); c.store[item] = (c.store[item] ?? 0) + n; return OK('已存入'); }
export function tickCaves(_g: GameState, _dt: number) { /* 灵田以成熟日判定，无需逐日结算 */ }

// ───────── 小世界 ─────────
export function canCreateWorld(g: GameState): string | null { const p = g.player; if (p.smallWorld) return '你已拥有小世界'; if (p.realm < 9) return '炼虚之后方能于体内开辟洞天'; if (!hasLawPerk(p, 'space', 3) && !hasLawPerk(p, 'chaos', 1) && !hasLawPerk(p, 'creation', 1)) return '需空间法则七层，或创造/混沌法则三层'; return null; }
export const worldCost = (g: GameState) => ({ shard: hasPerk(g.player, 'space', 4) ? 10 : 20, lingshi: Math.round(wealthAt(9) * 5 * (hasPerk(g.player, 'space', 4) ? 0.5 : 1)) });
export function createSmallWorld(g: GameState, name: string): Res { const err = canCreateWorld(g); if (err) return NO(err); const c = worldCost(g); if (countItem(g, 'shard') < c.shard) return NO(`需法则碎片 ×${c.shard}`); if (!spend(g, c.lingshi)) return NO(`需 ${fmt(c.lingshi)} 灵石`); takeItem(g, 'shard', c.shard); g.player.smallWorld = { name: (name || '无名洞天').slice(0, 8), created: g.day, vein: 1, life: 0, law: 0, acc: g.day, size: 1 }; log(g, `于体内开辟小世界「${g.player.smallWorld.name}」。`, 'good'); return OK('混沌初开，清浊自分。一方小天地在你体内诞生。'); }
export function upgradeWorld(g: GameState, k: 'vein' | 'life' | 'law'): Res { const w = g.player.smallWorld; if (!w) return NO('没有小世界'); if (w[k] >= 9) return NO('已至极限'); const need = k === 'law' ? { item: 'shard', n: 5 * (w.law + 1) } : k === 'vein' ? { item: 'lingshi_ore', n: 30 * (w.vein + 1) } : { item: 'chaos', n: 2 * (w.life + 1) }; const alt = k === 'life' && countItem(g, 'chaos') < need.n ? { item: 'herb5', n: 10 * (w.life + 1) } : need; if (!takeItem(g, alt.item, alt.n)) return NO(`需 ${ITEM[alt.item]?.name ?? alt.item} ×${alt.n}`); w[k]++; w.size = 1 + w.vein + w.life + w.law; return OK(`小世界的${{ vein: '灵脉', life: '生灵', law: '法则' }[k]}提升至 ${w[k]}`); }
/** 小世界每年产出（收取时结算） */
export function worldYield(g: GameState): { years: number; lingshi: number; items: Record<string, number>; law: number } { const w = g.player.smallWorld!, years = Math.min(500, (g.day - w.acc) / 360), k = hasLawPerk(g.player, 'creation', 3) ? 2 : 1, gr = clamp(realmGrade(g.player.realm), 4, 9); const items: Record<string, number> = {}; if (w.life) items['herb' + Math.min(9, gr)] = Math.floor(w.life * years * 0.5 * k); if (w.vein >= 3) items['lingshi_ore'] = Math.floor(w.vein * years * k); return { years, lingshi: Math.round(wealthAt(8) * 0.05 * w.vein * years * k), items, law: Math.floor(w.law * years * 2 * k) }; }
export function collectWorld(g: GameState): Res { const w = g.player.smallWorld; if (!w) return NO('没有小世界'); const y = worldYield(g); if (y.years < 1) return NO('不足一年，尚无产出'); w.acc = g.day; g.player.lingshi += y.lingshi; const lines = [`灵石 +${fmt(y.lingshi)}`]; for (const id in y.items) if (y.items[id] > 0 && addItem(g, id, y.items[id])) lines.push(`${ITEM[id].name} ×${y.items[id]}`); if (y.law > 0) { g.player.insight = clamp(g.player.insight + y.law * 0.05, 0, 100); lines.push('观小世界法则演化，有所感悟'); } return OK(lines.join('，')); }
export type { SmallWorld }; export { REALMS, WORLDS };
