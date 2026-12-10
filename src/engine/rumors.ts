// 传闻与情报：客栈、酒楼、情报交易所、NPC 交谈都能听到消息。
// 消息有真有假：真消息（2）、过时消息（1）、假消息（0，可能是有人故意散布）。玩家只能看到「可信程度」，它与真假相关但并不可靠。
import type { GameState } from '../core/types';
import { chance, clamp, pick, ri, rand } from '../core/rng';
import { REGION } from '../data/regions';
import { ITEM } from '../data/items';
import { regionMap, psites, siteName, kindOf, siteState, type Site } from './sites';
import { npcPower } from './world';
import { shadowNoise } from './world/polity';

export interface Rumor {
  id: number; day: number; text: string;
  kind: 'site' | 'treasure' | 'npc' | 'market' | 'sect' | 'secret';
  /** 目标地点 id（site / treasure） */ site?: string; region?: string; npc?: number; item?: string;
  /** 0 假 1 过时 2 真 */ truth: 0 | 1 | 2;
  /** 显示的可信程度 1–5 */ cred: number;
  until: number; done?: 'true' | 'false' | 'stale'; track?: boolean;
}
type P = GameState['player'] & { rumors?: Rumor[]; rumorId?: number };
export function rumorsOf(g: GameState): Rumor[] { const p = g.player as P; return (p.rumors ??= []); }
const dirOf = (s: Site, w: number, h: number) => (s.y < h / 3 ? '北' : s.y > (h * 2) / 3 ? '南' : '') + (s.x < w / 3 ? '西' : s.x > (w * 2) / 3 ? '东' : '') || '中';

/** 听到一则消息。acc 为消息源的准确度 0–1 */
export function gainRumor(g: GameState, at: Site, acc: number): Rumor | null {
  expireRumors(g);
  const p = g.player as P, list = rumorsOf(g), ps = psites(g), reg = REGION[at.region];
  const near = [at.region, ...reg.links.map(l => l.to)].filter(id => REGION[id] && REGION[id].world === reg.world);
  acc = Math.max(0.2, acc - shadowNoise(g, reg.world));
  const roll = rand(g), truth: 0 | 1 | 2 = roll < acc ? 2 : roll < acc + (1 - acc) / 2 ? 1 : 0;
  const cred = clamp(Math.round(truth === 2 ? 2.6 + rand(g) * 2.6 : 1 + rand(g) * 3), 1, 5);
  const base = { id: (p.rumorId = (p.rumorId ?? 0) + 1), day: g.day, truth, cred, until: g.day + ri(g, 90, 540) };
  const topics: (() => Rumor | null)[] = [
    // 隐藏地点：真消息指向真实的隐藏地点；过时消息指向已毁或被搜空之地
    () => {
      const cands: Site[] = [];
      for (const rid of near) { const m = regionMap(g, rid); if (m) for (const s of m.sites) if (s.hidden && !ps.seen.includes(s.id)) cands.push(s); }
      if (!cands.length) return null;
      const s = pick(g, cands), m = regionMap(g, s.region)!, k = kindOf(g, s);
      return { ...base, truth: truth === 0 ? 2 : truth, kind: 'site', site: s.id, region: s.region, text: `${REGION[s.region].name}${dirOf(s, m.w, m.h)}边似乎有一处${k.name}，叫「${siteName(g, s)}」。${truth === 1 ? '不过这是好些年前的说法了。' : ''}` };
    },
    // 某地藏宝：真假难辨
    () => {
      const rid = pick(g, near), m = regionMap(g, rid); if (!m) return null;
      const pool = m.sites.filter(s => !s.core && !s.hidden); if (!pool.length) return null;
      const s = pick(g, pool), lure = ['一位前辈的储物袋', '一株即将成熟的灵药', '一件被遗落的法器', '一张残缺的藏宝图所指之物', '一窝无主的灵兽蛋'];
      return { ...base, kind: 'treasure', site: s.id, region: rid, text: `有人说在${REGION[rid].name}的「${siteName(g, s)}」藏着${pick(g, lure)}。` };
    },
    // 强者行踪
    () => {
      const ns = Object.values(g.world.npcs).filter(n => n.alive && near.includes(n.loc) && n.realm >= g.player.realm);
      if (!ns.length) return null; const n = ns.sort((a, b) => npcPower(b) - npcPower(a))[ri(g, 0, Math.min(4, ns.length - 1))];
      const what = n.personality === 'greedy' ? '正在四处搜罗宝物' : n.personality === 'cautious' ? '在闭关冲击瓶颈' : n.foe !== undefined ? '在追杀仇家' : '最近在此地走动';
      return { ...base, truth: truth === 0 ? 1 : truth, kind: 'npc', npc: n.id, region: n.loc, text: `${n.name}${what}，人就在${REGION[truth === 2 ? n.loc : pick(g, near)].name}。` };
    },
    // 行情
    () => {
      const mk = Object.entries(g.world.markets).filter(([rid]) => REGION[rid]?.world === reg.world); if (!mk.length) return null;
      const [rid, m] = pick(g, mk), hot = Object.entries(m.press ?? {}).filter(([, v]) => v > 0.35); if (!hot.length) return null;
      const [it] = pick(g, hot); if (!ITEM[it]) return null;
      return { ...base, truth: truth === 0 ? 1 : truth, kind: 'market', item: it, region: rid, until: g.day + 60, text: `${REGION[rid].name}的${ITEM[it].name}紧缺，价钱涨了不少。` };
    },
    // 秘境
    () => {
      const ev = g.world.events.filter(e => e.kind === 'secret' && e.until > g.day && REGION[e.region ?? '']?.world === reg.world);
      if (!ev.length) return null; const e = pick(g, ev);
      return { ...base, truth: 2, kind: 'secret', region: e.region, until: e.until, text: `${REGION[e.region!].name}附近有秘境「${String(e.data?.name ?? e.name)}」开启，各路修士正赶过去。` };
    },
    // 宗门
    () => {
      const ss = Object.values(g.world.sects).filter(s => s.alive && s.world === reg.world); if (!ss.length) return null; const s = pick(g, ss);
      const t = s.war ? `${s.name}正与${g.world.sects[s.war.foe]?.name ?? '强敌'}交战，四处招揽人手。` : s.wealth > 5000 ? `${s.name}近来财大气粗，在高价收购灵材。` : `${s.name}门中似乎出了内乱。`;
      return { ...base, truth: s.war ? 2 : truth, kind: 'sect', region: s.home, text: t };
    },
  ];
  const order = [0, 1, 2, 3, 4, 5].sort(() => rand(g) - 0.5);
  // 情报交易所更容易拿到隐藏地点的消息
  if (at && kindOf(g, at).tags.includes('intel') && chance(g, 0.5)) order.unshift(0);
  for (const i of order) { const r = topics[i](); if (r) { list.push(r); if (list.length > 60) list.splice(0, list.length - 60); return r; } }
  return null;
}
/** 追踪一则隐藏地点的消息：真消息会让地图上出现该地点 */
export function followRumor(g: GameState, id: number): string {
  const r = rumorsOf(g).find(x => x.id === id); if (!r) return '';
  r.track = true;
  if (r.kind === 'site' && r.site) {
    const ps = psites(g), st = siteState(g, r.site);
    if (r.truth === 2 && !st.gone) { if (!ps.seen.includes(r.site)) ps.seen.push(r.site); if (!ps.marks.includes(r.site)) ps.marks.push(r.site); return '你按传闻在地图上标出了大概的位置。'; }
    r.done = 'stale'; return '你多方打听，那地方早已不是传闻中的样子了。';
  }
  if (r.site) { const ps = psites(g); if (!ps.marks.includes(r.site)) ps.marks.push(r.site); }
  return '已在地图上标记。';
}
/** 在某地点探索时，结算指向该地点的藏宝传闻。返回结算结果 */
export function resolveTreasure(g: GameState, siteId: string): Rumor | null {
  const r = rumorsOf(g).find(x => x.kind === 'treasure' && x.site === siteId && !x.done && x.until > g.day);
  if (!r) return null;
  r.done = r.truth === 2 ? 'true' : r.truth === 1 ? 'stale' : 'false';
  return r;
}
export function expireRumors(g: GameState) { const list = rumorsOf(g); for (const r of list) if (!r.done && r.until < g.day) r.done = 'stale'; }
export const RUMOR_KIND_NAMES: Record<Rumor['kind'], string> = { site: '秘地', treasure: '藏宝', npc: '人物', market: '行情', sect: '宗门', secret: '秘境' };
