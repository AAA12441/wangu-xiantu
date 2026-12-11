// PlayerAnalyzer / WorldAnalyzer：把存档整理成系统可直接判断的结构。
// 信息权限：世界分析只取「玩家已知」的部分——已发现的地区、已知的地点与人物、公开的世界大事、本地坊市、自己的传闻。
import type { GameState, NPC } from '../../core/types';
import { REGION } from '../../data/regions';
import { REALMS, WORLDS, lvOf, realmName, realmGrade, wealthAt, MAX_REALM } from '../../data/realms';
import { TECH } from '../../data/techniques';
import { ITEM, EQUIP } from '../../data/items';
import { PHYSIQUE, TALENT, ROOT, ATTR_NAMES } from '../../data/traits';
import { yearsLeft, lifespanOf, calcStats, playerPower, gearOf, equippedList } from '../player';
import { breakInfo, xpFull, xpNeedOf, techFits, cultRate, daysToFull, type BreakInfo } from '../cultivate';
import { regionDanger } from '../world/events';
import { npcPower } from '../world/npc';
import { travelDays, hasMarket, sellPrice } from '../actions';
import { regionMap, siteKnown, siteDanger, siteName, kindOf, psites, curSite, planRoute, moveModes, siteGone, siteState, type Site } from '../sites';
import { rumorsOf, type Rumor } from '../rumors';
import type { Slot } from '../../core/types';

export interface PlayerView {
  lv: number; realm: number; stage: number; realmText: string; maxed: boolean;
  xp: number; need: number; xpPct: number; full: boolean; daysToFull: number; rate: number; cultivating: boolean;
  bi: BreakInfo; biPill: BreakInfo; pillFor?: string;
  life: number; lifeMax: number; lifeRatio: number; age: number;
  hpPct: number; mpPct: number; injury: number; demon: number; toxin: number; insight: number; foundation: number; mood: number;
  power: number; regionLv: number; dangerGap: number;
  tech?: { id: string; name: string; grade: number; fits: boolean; lv: number }; techBehind: boolean;
  gearGrade: number; wantGrade: number; emptySlots: Slot[]; unequipped: number;
  lingshi: number; wealthRatio: number; sellable: { id: string; n: number; value: number }[]; sellValue: number;
  rootNames: string; physique: string; talents: string[];
  strengths: string[]; weaknesses: string[]; risks: string[];
  inSect: boolean; traveling: boolean; inSecret: boolean;
}
const CORE_KEEP = new Set(['pill', 'talisman', 'array', 'seed', 'egg', 'token', 'manual', 'recipe']);

export function analyzePlayer(g: GameState): PlayerView {
  const p = g.player, lv = lvOf(p.realm, p.stage), st = calcStats(g), need = xpNeedOf(p), full = xpFull(p);
  const bi = breakInfo(g, []), biPill = bi.pills.length ? breakInfo(g, bi.pills) : bi;
  const pillFor = bi.major ? Object.values(ITEM).find(i => i.breakRealm === bi.toRealm)?.id : undefined;
  const lifeMax = lifespanOf(g), life = Math.max(0, yearsLeft(g)), age = lifeMax - life;
  const t = p.mainTech ? TECH[p.mainTech] : undefined;
  const wantGrade = realmGrade(p.realm);
  const tech = t ? { id: t.id, name: t.name, grade: t.grade, fits: techFits(p, t.id), lv: p.techs[t.id]?.lv ?? 0 } : undefined;
  const techBehind = !!t && p.realm >= 5 && t.grade < wantGrade - 1;
  const eq = equippedList(p), gearGrade = eq.length ? eq.reduce((a, e) => a + (EQUIP[e.def]?.grade ?? 1), 0) / eq.length : 0;
  const emptySlots = (['weapon', 'armor', 'robe', 'accessory'] as Slot[]).filter(s => !gearOf(p, s));
  const unequipped = p.gear.filter(e => !Object.values(p.equipped).includes(e.uid) && (EQUIP[e.def]?.reqRealm ?? 99) <= p.realm).length;
  const market = hasMarket(g);
  const sellable = Object.entries(p.inv).filter(([id, n]) => n > 0 && ITEM[id] && !CORE_KEEP.has(ITEM[id].cat) && !ITEM[id].breakRealm)
    .map(([id, n]) => ({ id, n, value: Math.round((market ? sellPrice(g, id) : ITEM[id].price * 0.5) * n) })).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
  const sellValue = sellable.reduce((a, x) => a + x.value, 0);
  const regionLv = regionDanger(g, p.loc), here = curSite(g), dangerAt = here && here.core !== 'hub' ? Math.max(regionLv, siteDanger(g, here)) : regionLv;
  const v: PlayerView = {
    lv, realm: p.realm, stage: p.stage, realmText: realmName(p.realm, p.stage), maxed: p.realm >= MAX_REALM,
    xp: p.xp, need, xpPct: need > 0 ? Math.min(1, p.xp / need) : 1, full, daysToFull: daysToFull(g), rate: cultRate(g).total, cultivating: p.activity.kind === 'cultivate',
    bi, biPill, pillFor,
    life, lifeMax, lifeRatio: lifeMax > 0 ? life / lifeMax : 1, age,
    hpPct: st.hp > 0 ? p.hp / st.hp : 1, mpPct: st.mp > 0 ? p.mp / st.mp : 1, injury: p.injury, demon: p.demon, toxin: p.toxin, insight: p.insight, foundation: p.foundation, mood: p.mood,
    power: playerPower(g), regionLv: dangerAt, dangerGap: dangerAt - lv,
    tech, techBehind, gearGrade, wantGrade, emptySlots, unequipped,
    lingshi: p.lingshi, wealthRatio: p.lingshi / Math.max(1, wealthAt(Math.max(1, p.realm))), sellable, sellValue,
    rootNames: p.roots.map(r => ROOT[r.elem]?.name ?? r.elem).join('、'), physique: PHYSIQUE[p.physique]?.name ?? '凡体', talents: p.talents.map(x => TALENT[x]?.name ?? x),
    strengths: [], weaknesses: [], risks: [],
    inSect: !!p.sect, traveling: p.activity.kind === 'travel', inSecret: !!g.secret,
  };
  // 优势 / 弱点 / 风险：全部来自实际数值
  const roots = p.roots, best = Math.max(0, ...roots.map(r => r.purity));
  if (roots.length === 1) v.strengths.push(`单一${v.rootNames}灵根，修炼专精，同属性功法效率高`);
  else if (roots.length >= 4) v.weaknesses.push(`${roots.length} 系杂灵根，灵气分散，修炼偏慢`);
  if (best >= 80) v.strengths.push(`灵根纯度高（${Math.round(best)}）`);
  const ph = PHYSIQUE[p.physique]; if (ph && ph.rarity >= 3) v.strengths.push(`${ph.name}：${ph.mech}`);
  for (const k of Object.keys(ATTR_NAMES) as (keyof typeof ATTR_NAMES)[]) { const a = p.attrs[k]; if (a >= 75) v.strengths.push(`${ATTR_NAMES[k]}出众（${a}）`); else if (a <= 30) v.weaknesses.push(`${ATTR_NAMES[k]}偏低（${a}）`); }
  for (const id of p.talents) { const d = TALENT[id]; if (d) v.strengths.push(`天赋「${d.name}」`); }
  if (v.rate >= 1.5) v.strengths.push(`修炼效率 ×${v.rate.toFixed(2)}`); else if (p.realm >= 4 && v.rate < 0.6) v.weaknesses.push(`修炼效率仅 ×${v.rate.toFixed(2)}`);
  if (p.realm >= 4 && !t) v.weaknesses.push('没有主修功法');
  if (tech && !tech.fits) v.weaknesses.push(`主修《${tech.name}》与灵根不合`);
  if (techBehind) v.weaknesses.push(`主修功法品阶落后于境界`);
  if (p.realm >= 4 && gearGrade > 0 && gearGrade < wantGrade - 1) v.weaknesses.push('装备品阶落后于境界');
  if (p.realm >= 4 && emptySlots.length >= 2) v.weaknesses.push(`装备栏空缺：${emptySlots.length} 处`);
  if (p.foundation < 50) v.weaknesses.push(`道基不稳（${Math.round(p.foundation)}）`);
  if (v.lifeRatio < 0.15 && p.mode !== 'sandbox') v.risks.push(`寿元仅剩约 ${Math.floor(life)} 年`);
  if (p.injury >= 40) v.risks.push(`伤势严重（${Math.round(p.injury)}）`);
  else if (p.injury >= 15) v.risks.push(`身负伤势（${Math.round(p.injury)}）`);
  if (v.hpPct < 0.4) v.risks.push('生命不足四成');
  if (p.demon >= 50) v.risks.push(`心魔深重（${Math.round(p.demon)}）`);
  if (p.toxin >= 50) v.risks.push(`丹毒累积（${Math.round(p.toxin)}）`);
  if (v.dangerGap >= 6) v.risks.push(`所在之处凶险，敌人约高你 ${Math.round(v.dangerGap / 4)} 个大境界`);
  if (p.realm >= 4 && v.wealthRatio < 0.3) v.risks.push('灵石储备不足');
  return v;
}

// ───────── 世界（仅已知信息） ─────────
export interface KnownSecret { id: number; name: string; region: string; regionName: string; lv: number; daysLeft: number; travel: number | null; here: boolean }
export interface NearSite { site: Site; name: string; kind: string; cat: string; danger: number; visited: boolean; shichen: number | null; res?: number; open?: number }
export interface WorldView {
  secrets: KnownSecret[];
  events: { name: string; region?: string; regionName?: string; daysLeft: number; kind: string }[];
  auction?: { region: string; regionName: string; daysLeft: number };
  wars: { a: string; b: string }[];
  sites: NearSite[];
  links: { region: string; name: string; days: number; danger: number }[];
  rumors: Rumor[];
  knownNpcs: NPC[];
}
export const knows = (g: GameState, region: string | undefined) => !!region && (!REGION[region]?.hidden || g.player.discovered.includes(region));

export function analyzeWorld(g: GameState): WorldView {
  const p = g.player, w = REGION[p.loc]?.world ?? 0;
  const secrets: KnownSecret[] = g.world.events.filter(e => e.kind === 'secret' && e.region && e.until > g.day && REGION[e.region]?.world === w && knows(g, e.region))
    .map(e => ({ id: e.id, name: String(e.data?.name ?? e.name), region: e.region!, regionName: REGION[e.region!].name, lv: Number(e.data?.lv ?? REGION[e.region!].danger), daysLeft: Math.ceil(e.until - g.day), travel: e.region === p.loc ? 0 : travelDays(g, p.loc, e.region!), here: e.region === p.loc }));
  const events = g.world.events.filter(e => e.kind !== 'secret' && e.until > g.day && (e.world === undefined || e.world === w) && (!e.region || knows(g, e.region)))
    .map(e => ({ name: e.name, region: e.region, regionName: e.region ? REGION[e.region]?.name : undefined, daysLeft: Math.ceil(e.until - g.day), kind: e.kind }));
  const a = g.world.auction, auction = a && a.day >= g.day && REGION[a.region]?.world === w && knows(g, a.region) ? { region: a.region, regionName: REGION[a.region].name, daysLeft: Math.ceil(a.day - g.day) } : undefined;
  const wars: WorldView['wars'] = []; const seen = new Set<string>();
  for (const s of Object.values(g.world.sects)) if (s.alive && s.war && s.world === w) { const o = g.world.sects[s.war.foe]; const k = [s.id, s.war.foe].sort().join('|'); if (o && !seen.has(k)) { seen.add(k); wars.push({ a: s.name, b: o.name }); } }
  const m = regionMap(g, p.loc), ps = psites(g), mode = moveModes(g).slice(-1)[0];
  const sites: NearSite[] = m ? m.sites.filter(s => siteKnown(g, s) && !siteGone(g, s)).map(s => { const k = kindOf(g, s), r = g.secret || p.activity.kind === 'travel' ? null : planRoute(g, s, mode), stt = siteState(g, s.id); return { site: s, name: siteName(g, s), kind: k.name, cat: k.cat, danger: siteDanger(g, s), visited: ps.visited.includes(s.id), shichen: r ? r.shichen : null, res: stt.res, open: stt.open }; }) : [];
  const links = (REGION[p.loc]?.links ?? []).filter(l => knows(g, l.to)).map(l => ({ region: l.to, name: REGION[l.to].name, days: l.days, danger: regionDanger(g, l.to) }));
  const rumors = rumorsOf(g).filter(r => !r.done);
  const knownNpcs = Object.values(g.world.npcs).filter(n => n.known && n.alive);
  return { secrets, events, auction, wars, sites, links, rumors, knownNpcs };
}
export const npcStrength = (g: GameState, n: NPC) => npcPower(n) / Math.max(1, playerPower(g));
export { REALMS, WORLDS };
