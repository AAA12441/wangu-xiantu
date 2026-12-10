// 玩家的日常行动：设定当前行动、赶路、探索、采集、使用物品、坊市交易、客栈、擂台、拍卖。
import type { GameState, Activity, RegionDef, Equip } from '../core/types';
import { chance, clamp, pick, ri, wpick } from '../core/rng';
import { REGION, WORLD_HUB } from '../data/regions';
import { REALMS, WORLDS, lvOf, wealthAt, gradeRealm, GRADE_NAMES, realmGrade } from '../data/realms';
import { ITEM, EQUIP, equipPrice } from '../data/items';
import { TECH, TECHS } from '../data/techniques';
import { LAWS, PHYSIQUE, ATTR_NAMES } from '../data/traits';
import { CFG } from '../data/config';
import { fmt } from '../core/fmt';
import { addItem, takeItem, countItem, spend, addLingshi, hasPerk, hasLawPerk, calcStats, clampVitals, addBuff, addLaw, bump, gearOf, removeEquip, collectMods, playerPower } from './player';
import { addInsight, learnTech, cultRate } from './cultivate';
import { baseXpRate } from '../data/realms';
import { log, report } from './state';
import { spendDays } from './time';
import { triggerEvent } from './events';
import { startBattle } from './encounter';
import { priceOf, sellPriceOf, marketBuy, marketSell, marketStock, npcsAt, addHistory } from './world';
import { grantLoot } from './effects';

export type Res = { ok: boolean; msg: string };
const OK = (msg: string): Res => ({ ok: true, msg }), NO = (msg: string): Res => ({ ok: false, msg });

export function setActivity(g: GameState, a: Activity): Res {
  const p = g.player; if (p.activity.kind === 'travel') return NO('正在赶路');
  if (a.kind === 'law' && p.realm < 8 && !(p.physique === 'hundun' && a.law === 'chaos')) return NO('化神之后方能感悟天地法则');
  if (a.kind === 'comprehend' && !p.techs[a.tech]) return NO('尚未学会这门功法');
  if (a.kind === 'work' && !REGION[p.loc]?.feats.includes('work')) return NO('此地没有可做的活计');
  p.activity = a; return OK('');
}
// ───────── 赶路 ─────────
export function travelDays(g: GameState, from: string, to: string): number | null {
  const p = g.player, a = REGION[from], b = REGION[to]; if (!a || !b) return null;
  let days: number | null = a.links.find(l => l.to === to)?.days ?? null;
  if (days === null && a.portalTo === to) days = 1;
  if (days === null && a.world === b.world && p.discovered.includes(to) && (hasLawPerk(p, 'space', 2) || hasPerk(p, 'space', 3))) return 0.1; // 瞬移
  if (days === null) return null;
  let k = 1; if (p.physique === 'xukong') k *= 0.5; if (hasPerk(p, 'sword', 1)) k *= 0.8; if (hasPerk(p, 'space', 0)) k *= 0.7; if (hasLawPerk(p, 'space', 0)) k *= 0.7;
  const fly = gearOf(p, 'flyer'); if (fly) k *= Math.max(0.4, 1 - 0.06 * (EQUIP[fly.def]?.grade ?? 1));
  if (p.realm >= 6) k *= 0.8; // 金丹御空
  return Math.max(0.5, Math.round(days * k * 10) / 10);
}
/** 跨界传送的条件 */
export function portalBlock(g: GameState, from: RegionDef, to: RegionDef): string | null {
  if (from.world === to.world) return null; const p = g.player, w = WORLDS[to.world];
  if (to.world < from.world) return null;
  if (to.world === 1) { if (p.realm > 4 || (p.realm === 4 && p.stage >= 2) || (p.realm === 4 && countItem(g, 'token_shengxian') > 0)) return null; return '需炼气后期以上（或持有升仙令的炼气修士）方可启动渡仙台'; }
  if (hasLawPerk(p, 'space', 4) && p.realm >= w.enterRealm - 1) return null;
  return p.realm >= w.enterRealm ? null : `需${REALMS[w.enterRealm].name}以上：${w.enterDesc}`;
}
export function travelTo(g: GameState, to: string): Res {
  const p = g.player, a = REGION[p.loc], b = REGION[to]; if (!b) return NO('未知地点');
  if (p.activity.kind === 'travel') return NO('已在路上'); if (to === p.loc) return NO('你就在这里');
  if (g.secret) return NO('身在秘境之中');
  const days = travelDays(g, p.loc, to); if (days === null) return NO('没有直达的道路，需经相邻地点中转');
  const blk = portalBlock(g, a, b); if (blk) return NO(blk);
  if (p.injury >= 80) return NO('伤势过重，无法远行');
  p.activity = { kind: 'travel', to, left: days, total: days, from: p.loc };
  log(g, `启程前往${b.name}，约需${days >= 1 ? Math.ceil(days) + '天' : '片刻'}。`, 'info');
  return OK('');
}
// ───────── 探索与采集 ─────────
export function explore(g: GameState): Res {
  const p = g.player, reg = REGION[p.loc]; if (p.activity.kind === 'travel') return NO('正在赶路'); if (p.injury >= 70) return NO('伤势过重，先养伤吧');
  spendDays(g, 1); bump(g, 'explores'); if (g.prompts.length) return OK('');
  const m = collectMods(g), luck = p.attrs.luck + (m.lootPct ?? 0) * 60, wild = !['town', 'city', 'sect'].includes(reg.type);
  // 发现隐藏地点
  const hidden = reg.links.map(l => REGION[l.to]).filter(r => r?.hidden && !p.discovered.includes(r.id));
  if (hidden.length && chance(g, 0.06 + luck / 900 + (p.talents.includes('yexing') ? 0.06 : 0))) { const h = hidden[0]; p.discovered.push(h.id); report(g, '发现', `拨开藤蔓，一条不起眼的小径通向未知之处——你发现了「${h.name}」。`, [h.desc], 'good', h.scene); return OK(''); }
  const x = ri(g, 1, 100);
  if (x <= (wild ? 48 : 62)) { if (triggerEvent(g, 'explore')) return OK(''); }
  if (wild && reg.beasts?.length && x <= 80) { const elite = chance(g, 0.15), boss = !elite && chance(g, 0.04 + (p.stat.explores ?? 0) % 25 === 0 ? 0.1 : 0); const yao = p.physique === 'yaoling' ? 1 : 0; startBattle(g, { kind: pick(g, reg.beasts), lv: reg.danger + ri(g, -2, 2 + yao), rank: boss ? 'boss' : elite ? 'elite' : 'normal', n: !boss && chance(g, 0.25) ? 2 : 1 }); return OK(''); }
  if (reg.gather?.length) { const it = wpick(g, reg.gather, o => o.w), n = ri(g, 1, 2); if (addItem(g, it.item, n)) { report(g, '有所收获', `你在${reg.name}四处查探，有些收获。`, [`${ITEM[it.item].name} ×${n}`], 'good'); return OK(''); } }
  if (p.realm >= 3) addInsight(g, 0.6);
  const flavor = ['走了一整天，除了脚底的泥什么也没带回来。', '你在此地转了转，记下了几处地形。', '风平浪静的一天。有时候，无事便是好事。'];
  log(g, pick(g, flavor), 'info'); return OK(pick(g, flavor));
}
export function gather(g: GameState, mining = false): Res {
  const p = g.player, reg = REGION[p.loc]; if (!reg.gather?.length) return NO('这里没有可采集的资源'); if (p.activity.kind === 'travel') return NO('正在赶路');
  spendDays(g, 1); if (g.prompts.length) return OK('');
  const pool = reg.gather.filter(o => { const c = ITEM[o.item]?.cat; return mining ? c === 'ore' || o.item.includes('ore') : true; });
  const lines: string[] = [], got: Record<string, number> = {}; const times = 2 + (chance(g, p.attrs.luck / 150) ? 1 : 0);
  for (let i = 0; i < times; i++) { const it = wpick(g, pool.length ? pool : reg.gather, o => o.w), d = ITEM[it.item]; if (!d) continue; let n = ri(g, 1, 2); if (d.cat === 'herb' && p.physique === 'yaoling') n = Math.ceil(n * 1.5); if (d.grade > realmGrade(p.realm) + 1 && chance(g, 0.6)) continue; got[it.item] = (got[it.item] ?? 0) + n; }
  for (const id in got) { addItem(g, id, got[id]); lines.push(`${ITEM[id].name} ×${got[id]}`); }
  bump(g, 'gathers');
  // 资源点常有守护妖兽
  if (reg.beasts?.length && chance(g, 0.12 + (p.physique === 'yaoling' ? 0.1 : 0))) startBattle(g, { kind: pick(g, reg.beasts), lv: reg.danger + ri(g, -1, 1) }, { title: '守护妖兽' });
  if (!lines.length) return OK('一无所获');
  report(g, mining ? '采矿' : '采集', mining ? '一镐一镐凿下去，碎石间露出点点灵光。' : '你俯身辨认草木，小心地连根取出。', lines, 'good'); return OK('');
}
// ───────── 使用物品 ─────────
export function useItem(g: GameState, id: string): Res {
  const p = g.player, d = ITEM[id]; if (!d || countItem(g, id) <= 0) return NO('没有这件物品');
  const u = d.use; if (!u) return NO(d.breakRealm ? '突破丹药会在冲击瓶颈时选用' : d.array ? '阵盘在洞府、战斗或渡劫时使用' : d.battle ? '只能在战斗中使用' : '无法直接使用');
  let msg = '';
  const dan = d.cat === 'pill' ? (p.physique === 'taiyang' ? 0.8 : 1) : 1;
  switch (u.t) {
    case 'xp': { if (p.realm > u.maxRealm) return NO(`药力对${REALMS[p.realm].name}修士已无效用`); if (p.realm < 4) return NO('尚未引气入体，无法炼化药力'); if (p.toxin >= 90) return NO('丹毒已深，再服恐伤根基');
      const v = Math.round(baseXpRate(p.realm) * Math.max(0.6, Math.min(3, cultRate(g).total)) * u.days * dan * (1 - p.toxin / 200)); p.xp += v; msg = `炼化药力，修为 +${fmt(v)}`; break; }
    case 'heal': { const s = calcStats(g); p.hp = Math.min(s.hp, p.hp + s.hp * u.pct * dan); p.injury = Math.max(0, p.injury - u.pct * 20); msg = '伤势好转'; break; }
    case 'mp': { const s = calcStats(g); p.mp = Math.min(s.mp, p.mp + s.mp * u.pct); msg = '灵力恢复'; break; }
    case 'injury': p.injury = Math.max(0, p.injury - u.n); msg = `伤势 -${u.n}`; break;
    case 'life': { if ((p.used[id] ?? 0) >= u.limit) return NO(`${d.name}最多服用 ${u.limit} 次，再服无效`); p.used[id] = (p.used[id] ?? 0) + 1; p.lifeBonus += u.years; delete p.flags.lifeWarn; msg = `寿元 +${u.years} 年`; break; }
    case 'detox': p.toxin = Math.max(0, p.toxin - u.n); msg = `丹毒 -${u.n}`; break;
    case 'buff': addBuff(g, { id: u.id, name: d.name, mods: u.mods, days: u.days }); msg = `${d.name}生效，持续 ${u.days} 天`; break;
    case 'attr': { if ((p.used[id] ?? 0) >= u.limit) return NO(`${d.name}最多服用 ${u.limit} 次`); p.used[id] = (p.used[id] ?? 0) + 1; p.attrs[u.k] = clamp(p.attrs[u.k] + u.n, 1, 100); msg = `${ATTR_NAMES[u.k]} +${u.n}`; break; }
    case 'insight': { if (p.realm < 3) return NO('境界太低，无从感悟'); const v = addInsight(g, u.n); msg = `瓶颈感悟 +${v.toFixed(1)}%`; break; }
    case 'demon': p.demon = clamp(p.demon + u.n, 0, 100); msg = `心魔 ${u.n}`; break;
    case 'foundation': { if ((p.used[id] ?? 0) >= 5) return NO('根基已无法再靠药力稳固'); p.used[id] = (p.used[id] ?? 0) + 1; p.foundation = clamp(p.foundation + u.n, 0, 120); msg = `道基 +${u.n}`; break; }
    case 'learn': { const err = learnTech(g, u.tech); if (err) return NO(err); msg = `习得《${TECH[u.tech]?.name}》`; break; }
    case 'recipe': if (p.recipes.includes(u.id)) return NO('已掌握此方'); p.recipes.push(u.id); msg = '掌握了新的配方'; break;
    case 'law': { if (p.realm < 8 && p.physique !== 'hundun') return NO('化神之前无法炼化法则碎片'); const law = u.law === 'random' ? pick(g, LAWS).id : u.law; const m2 = addLaw(g, law, u.n); msg = `${LAWS.find(l => l.id === law)!.name}感悟 +${u.n}${m2 ? '，' + m2 : ''}`; break; }
    case 'physique': { const cur = PHYSIQUE[p.physique]; if (cur.rarity >= 3) return NO('你的体质已非凡品，此物无用'); const pool = Object.values(PHYSIQUE).filter(x => x.rarity >= 3); p.physique = wpick(g, pool, x => [0, 0, 0, 6, 3, 1][x.rarity]).id; msg = `体质蜕变为「${PHYSIQUE[p.physique].name}」`; break; }
    case 'root': { if (!p.roots.length) { p.roots.push({ elem: pick(g, ['metal', 'wood', 'water', 'fire', 'earth'] as const), purity: ri(g, 40, 70) }); msg = '洗髓伐毛，生出一条灵根'; } else if (p.roots.length > 1) { const r = p.roots.pop()!; p.roots[0].purity = Math.min(100, p.roots[0].purity + 5); msg = `洗去${r.elem === p.roots[0].elem ? '' : '驳杂的'}一条灵根，主灵根更加纯粹`; } else { if (p.roots[0].purity >= 100) return NO('灵根已纯粹无瑕'); p.roots[0].purity = Math.min(100, p.roots[0].purity + 10); msg = '灵根纯度 +10'; } break; }
  }
  takeItem(g, id, 1);
  if (d.toxin) p.toxin = clamp(p.toxin + d.toxin * (p.physique === 'yaoling' ? 0.5 : 1) * (hasPerk(p, 'alchemy', 1) ? 0.75 : 1), 0, 100);
  clampVitals(g); log(g, `使用${d.name}：${msg}`, 'gain'); return OK(msg);
}
// ───────── 坊市 ─────────
const tradeMul = (g: GameState, buy: boolean) => { const p = g.player; let k = 1; if (p.talents.includes('shangdao')) k *= buy ? 0.9 : 1.1; if (p.flags.haggle) k *= buy ? 0.95 : 1.05; if (p.sect?.id === 'wanbao') k *= buy ? 0.92 : 1.05; return k; };
export const buyPrice = (g: GameState, item: string, region = g.player.loc) => Math.max(1, Math.ceil(priceOf(g, region, item) * tradeMul(g, true)));
export const sellPrice = (g: GameState, item: string, region = g.player.loc) => Math.max(0, Math.floor(sellPriceOf(g, region, item) * tradeMul(g, false)));
export const hasMarket = (g: GameState) => { const f = REGION[g.player.loc]?.feats ?? []; return f.includes('market') || f.includes('black'); };
export function buy(g: GameState, item: string, n: number): Res {
  if (!hasMarket(g) || n <= 0) return NO('这里没有坊市'); const p = g.player, st = marketStock(g, p.loc).find(s => s.item === item); if (!st || st.n < n) return NO('库存不足');
  const before = { stock: JSON.stringify(g.world.markets[p.loc]) };
  const cost = Math.ceil(marketBuy(g, p.loc, item, n) * tradeMul(g, true));
  if (p.lingshi < cost) { g.world.markets[p.loc] = JSON.parse(before.stock); return NO(`灵石不足（需 ${fmt(cost)}）`); }
  spend(g, cost); addItem(g, item, n); bump(g, 'spent', cost); return OK(`购入 ${ITEM[item].name} ×${n}，花费 ${fmt(cost)} 灵石`);
}
export function sell(g: GameState, item: string, n: number): Res {
  if (!hasMarket(g) || n <= 0) return NO('这里没有坊市'); if (countItem(g, item) < n) return NO('数量不足');
  const gain = Math.floor(marketSell(g, g.player.loc, item, n) * tradeMul(g, false)); takeItem(g, item, n); addLingshi(g, gain); bump(g, 'earned', gain);
  return OK(`售出 ${ITEM[item].name} ×${n}，得 ${fmt(gain)} 灵石`);
}
export const equipSellPrice = (g: GameState, e: Equip) => { const d = EQUIP[e.def]; return d ? Math.floor(equipPrice(d, e.q) * CFG.econ.sellRate * (0.5 + 0.5 * e.dur / e.maxDur) * (1 + e.lv * 0.08) * tradeMul(g, false)) : 0; };
export function sellEquip(g: GameState, uid: number): Res {
  const p = g.player, e = p.gear.find(x => x.uid === uid); if (!e) return NO('没有这件装备'); if (!hasMarket(g)) return NO('这里没有坊市'); if (e.natal) return NO('本命法宝无法出售');
  const gain = equipSellPrice(g, e); removeEquip(g, uid); addLingshi(g, gain); return OK(`售出${EQUIP[e.def].name}，得 ${fmt(gain)} 灵石`);
}
/** 坊市出售的装备（按地区与日期稳定生成，每月更换） */
export function shopEquips(g: GameState): { def: string; q: number; price: number; key: string }[] {
  const reg = REGION[g.player.loc]; if (!hasMarket(g)) return [];
  const month = Math.floor(g.day / 30), r = { rng: (month * 7919 + reg.x * 131 + reg.y * 17 + reg.world * 977) | 0 }, gr = realmGrade(WORLDS[reg.world].capRealm), lo = Math.max(1, realmGrade(Math.max(0, Math.floor((reg.danger - 1) / 4) + 1)) - 1);
  const pool = Object.values(EQUIP).filter(e => e.grade >= lo && e.grade <= Math.min(gr, lo + 2) && (e.src.includes('shop') || e.src.includes('forge') || (reg.feats.includes('black') && e.src.includes('drop'))));
  const out: ReturnType<typeof shopEquips> = [];
  for (let i = 0; i < 6 && pool.length; i++) { const d = pick(r, pool), q = wpick(r, [0, 1, 2], k => [60, 30, 10][k]), key = `${month}_${reg.id}_${i}`; if (g.player.flags['bought_' + key]) continue; out.push({ def: d.id, q, price: Math.ceil(equipPrice(d, q) * tradeMul(g, true) * (reg.feats.includes('market') ? 1 : CFG.econ.blackMarkup)), key }); }
  return out;
}
/** 坊市出售的功法 */
export function shopTechs(g: GameState): { id: string; price: number }[] {
  const reg = REGION[g.player.loc]; if (!hasMarket(g)) return [];
  const maxG = Math.min(4, realmGrade(WORLDS[reg.world].capRealm) - (reg.world === 0 ? 0 : 1)) + (reg.feats.includes('black') ? 1 : 0);
  return TECHS.filter(t => t.grade <= maxG && (t.src.includes('shop') || (reg.feats.includes('black') && t.src.includes('drop') && t.grade <= maxG)) && !g.player.techs[t.id]).map(t => ({ id: t.id, price: Math.ceil(techPrice(t.grade) * tradeMul(g, true)) }));
}
export const techPrice = (grade: number) => Math.round(wealthAt(Math.max(1, gradeRealm(grade))) * 1.5 * (grade === 1 ? 1 : 1) + 15);
export function buyTech(g: GameState, id: string): Res { const it = shopTechs(g).find(x => x.id === id); if (!it) return NO('此处不售'); if (g.player.lingshi < it.price) return NO('灵石不足'); const err = learnTech(g, id); if (err) return NO(err); spend(g, it.price); return OK(`购得${GRADE_NAMES[TECH[id].grade]}功法《${TECH[id].name}》`); }
export function buyEquip(g: GameState, key: string): Res {
  const it = shopEquips(g).find(x => x.key === key); if (!it) return NO('已售出'); if (!spend(g, it.price)) return NO('灵石不足');
  g.player.flags['bought_' + key] = 1; const e = { uid: g.nextUid++, def: it.def, q: it.q, lv: 0, refine: 0, dur: 60 + EQUIP[it.def].grade * 20, maxDur: 60 + EQUIP[it.def].grade * 20, affixes: [], identified: true, bound: false } as Equip; g.player.gear.push(e);
  return OK(`购得【${EQUIP[it.def].name}】`);
}
// ───────── 客栈 / 擂台 / 悬赏 ─────────
export const innCost = (g: GameState) => Math.max(1, Math.round(wealthAt(Math.max(1, g.player.realm)) * 0.02));
export function restAtInn(g: GameState, force = false): Res { const p = g.player; if (!force && !REGION[p.loc]?.feats.includes('inn')) return NO('此地没有客栈'); if (!spend(g, innCost(g))) return NO('囊中羞涩'); spendDays(g, 1); const s = calcStats(g); p.hp = s.hp; p.mp = s.mp; p.injury = Math.max(0, p.injury - 12); p.mood = clamp(p.mood + 3, 0, 100); return OK('好生歇息了一日，气血充盈。'); }
export function arenaFight(g: GameState, force = false): Res {
  const p = g.player, reg = REGION[p.loc]; if (!force && !reg?.feats.includes('arena')) return NO('此地没有擂台'); if ((p.flags.arenaDay ?? -99) > g.day - 10) return NO('擂台每十日才开一场'); if (p.injury > 40) return NO('带伤不宜登台');
  p.flags.arenaDay = g.day; const streak = p.flags.arenaStreak ?? 0, prize = Math.round(wealthAt(Math.max(1, p.realm)) * (0.15 + 0.05 * streak));
  const rival = npcsAt(g, p.loc).filter(n => Math.abs(lvOf(n.realm, n.stage) - lvOf(p.realm, p.stage)) <= 3)[0];
  startBattle(g, rival ? { kind: 'npc', npc: rival.id } : { kind: 'human', lvOff: Math.min(3, Math.floor(streak / 2)), rank: streak >= 4 ? 'elite' : 'normal' }, { kind: 'arena', lethal: false, canFlee: false, canTalk: false, title: `擂台 · 第 ${streak + 1} 场`, npc: rival?.id, win: [{ t: 'lingshi', n: prize }, { t: 'rep', k: 'fame', n: 5 + streak * 2 }, { t: 'flag', k: 'arenaStreak', v: streak + 1 }], lose: [{ t: 'flag', k: 'arenaStreak', v: 0 }] });
  return OK('');
}
/** 散修盟悬赏：讨伐附近的妖兽 */
export function bounty(g: GameState, force = false): Res {
  const p = g.player, reg = REGION[p.loc]; if (!force && !reg?.feats.includes('guild')) return NO('此地没有悬赏榜'); if ((p.flags.bountyDay ?? -99) > g.day - 15) return NO('榜上暂时没有新的悬赏');
  const targets = reg.links.map(l => REGION[l.to]).filter(r => r?.beasts?.length); if (!targets.length) return NO('附近太平无事');
  const t = pick(g, targets), lv = Math.max(t.danger, lvOf(p.realm, p.stage) - 1); p.flags.bountyDay = g.day; spendDays(g, 2);
  startBattle(g, { kind: pick(g, t.beasts!), lv, rank: 'elite' }, { title: `悬赏 · ${t.name}的祸患`, region: t.id, win: [{ t: 'lingshi', n: 0.25, scale: true }, { t: 'rep', k: 'fame', n: 6 }, { t: 'karma', n: 2 }] });
  return OK('');
}
// ───────── 拍卖 ─────────
export function auctionBid(g: GameState, lotId: number): Res {
  const a = g.world.auction, p = g.player; if (!a || a.region !== p.loc) return NO('此地没有正在进行的拍卖'); const lot = a.lots.find(l => l.id === lotId); if (!lot || lot.sold) return NO('已落槌');
  // 与在场 NPC 竞价：对方出价上限取决于其身家
  const rivals = npcsAt(g, p.loc).filter(n => n.wealth > lot.base); const top = rivals.reduce((m, n) => Math.max(m, Math.min(n.wealth * 0.5, lot.base * (1.1 + (n.id % 7) * 0.15))), lot.base);
  const price = Math.ceil(Math.max(lot.bid, top) * 1.05); if (p.lingshi < price) return NO(`竞价已到 ${fmt(price)} 灵石，你的身家跟不上了`);
  spend(g, price); lot.sold = true; lot.bid = price; lot.bidder = 'player';
  if (lot.equip) g.player.gear.push({ ...lot.equip, uid: g.nextUid++ }); else if (lot.item) addItem(g, lot.item, lot.n);
  const name = lot.equip ? EQUIP[lot.equip.def]?.name : ITEM[lot.item ?? '']?.name; p.rep.fame += 3;
  if (price > wealthAt(p.realm) * 3) addHistory(g, { kind: 'market', text: `${REGION[p.loc].name}拍卖会上，${p.name}以 ${fmt(price)} 灵石拍下${name}。` });
  return OK(`一锤定音！你以 ${fmt(price)} 灵石拍得${name}。`);
}
/** 是否正处于可安全修炼之地等辅助判断 */
export const inCity = (g: GameState) => ['town', 'city', 'sect'].includes(REGION[g.player.loc]?.type ?? '');
export const hubOf = (g: GameState) => WORLD_HUB[REGION[g.player.loc]?.world ?? 0];
export { playerPower, grantLoot };

/** 飞升：前往上界的落脚点 */
export function ascendTo(g: GameState, world: number): Res {
  const p = g.player, hub = WORLD_HUB[world]; if (!hub) return NO('前路未开');
  p.loc = hub; p.activity = { kind: 'idle' }; if (!p.discovered.includes(hub)) p.discovered.push(hub);
  p.flags['ascended' + world] = g.day; p.rep.fame += 50 * world;
  addHistory(g, { kind: 'ascend', text: `${p.name}破界飞升，抵达${WORLDS[world].name}。`, major: true });
  log(g, `你飞升至${WORLDS[world].name}·${REGION[hub].name}。`, 'good');
  return OK(`抵达${REGION[hub].name}`);
}
