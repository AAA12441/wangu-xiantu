// 世界大事与时代：秘境、传承、兽潮、魔道入侵、灵气潮汐、拍卖会、跨界战争……
// 每类事件都有真实的机制影响（地区灵气/混乱/危险度、物价、NPC 生死、宗门关系）。
import type { ActiveWorldEvent, AuctionLot, Elem, Equip, GameState, NPC } from '../../core/types';
import { CFG } from '../../data/config';
import { REGION, REGIONS, WORLD_HUB } from '../../data/regions';
import { WORLDS, realmGrade, wealthAt, realmName } from '../../data/realms';
import { ROOTS, ELEM_NAMES, PHYSIQUE } from '../../data/traits';
import { ITEM, ITEMS, EQUIP, EQUIPS, equipPrice, randomAffixes } from '../../data/items';
import { genSecretName, genTreasureName } from '../../data/names';
import { ri, rf, chance, pick, wpick, clamp } from '../../core/rng';
import { DAYS_YEAR } from '../../core/time';
import { fmt } from '../../core/fmt';
import { simOf, stat, curDay, aliveNpcs, localNpcs, worldPop, note, addHistory, npcBio, quietLevel } from './history';
import { pressCat } from './economy';
import { killNpc, npcPower, spawnGenius, spawnHiddenMaster, worldOfNpc } from './npc';
import { canFoundSect, foundSect } from './sects';

export const WORLD_EVENT_KINDS: Record<string, { name: string; desc: string }> = {
  secret: { name: '新秘境开启', desc: '一处秘境的入口显现，可入内探索；疗伤、回灵丹药随之走俏。' },
  legacy: { name: '上古传承现世', desc: '上古大能的传承重见天日，有缘者得之，资质大进。' },
  genius: { name: '天才修士诞生', desc: '一位身怀特殊体质的天骄横空出世。' },
  breakthrough: { name: '强者突破', desc: '有强者破境，天地异象引动四方灵气汇聚。' },
  sect_fall: { name: '宗门覆灭', desc: '一方势力烟消云散，故地陷入混乱。' },
  demon_invasion: { name: '魔道入侵', desc: '魔道大举进犯，当地混乱与危险剧增，正道各宗同仇敌忾。' },
  beast_tide: { name: '妖兽暴动', desc: '妖兽成群冲出巢穴，当地危险大增，妖丹却也大量流入市面。' },
  qi_revive: { name: '天地灵气复苏', desc: '一界灵气上涨，修炼事半功倍，灵草生长繁茂。' },
  qi_drought: { name: '灵气枯竭', desc: '一界灵气衰退，修炼艰难，修炼丹药与灵草紧俏。' },
  price_surge: { name: '灵石价格暴涨', desc: '灵石矿脉减产、囤积居奇，百物腾贵。' },
  auction: { name: '拍卖会召开', desc: '大城举办拍卖会，珍稀丹药法宝价高者得。' },
  ruin: { name: '仙人遗迹出世', desc: '仙人遗府现世，凶险与机缘并存，必有至宝出世。' },
  new_power: { name: '新势力崛起', desc: '一个新的宗门开宗立派，一界格局悄然改变。' },
  law_shift: { name: '天地法则变化', desc: '天地法则偏向某一属性，该属性修士修炼加快。' },
  world_war: { name: '大规模跨界战争', desc: '两界开战，修士成批陨落，丹药法器供不应求。' },
  master: { name: '隐世高人出山', desc: '隐居多年的强者重新现身世间。' },
};
export const ERAS: Record<string, { name: string; desc: string; cult: number; price: number }> = {
  calm: { name: '平稳之世', desc: '灵气潮汐平缓，天下承平。', cult: 1, price: 1 },
  revive: { name: '灵气复苏', desc: '灵潮涌动，万物竞发，天才辈出。', cult: 1.3, price: 0.9 },
  drought: { name: '灵气枯竭', desc: '灵脉衰退，修行艰难，资源日益紧俏。', cult: 0.75, price: 1.25 },
  strife: { name: '大争之世', desc: '群雄并起，征伐不休，强者踏着尸骨登顶。', cult: 1.15, price: 1.2 },
  decline: { name: '末法时代', desc: '天地灵机几近断绝，仙路渺茫。', cult: 0.55, price: 1.5 },
  golden: { name: '黄金盛世', desc: '大道显化，机缘遍地，是千载难逢的好时代。', cult: 1.2, price: 0.95 },
};
const ERA_W: Record<string, number> = { calm: 40, revive: 18, drought: 14, strife: 14, decline: 6, golden: 8 };
const ERA_YEARS: Record<string, [number, number]> = {
  calm: [150, 400], revive: [80, 250], drought: [80, 200], strife: [100, 300], decline: [60, 150], golden: [60, 160],
};
/** 每年发生率（全部世界合计） */
const RATES: Record<string, number> = {
  secret: 0.35, legacy: 0.06, genius: 0.08, beast_tide: 0.12, demon_invasion: 0.03, qi_revive: 0.012, qi_drought: 0.012,
  price_surge: 0.03, auction: 0.2, ruin: 0.03, new_power: 0.012, law_shift: 0.006, world_war: 0.004, master: 0.03,
};
const MAX_ACTIVE = 12;

// ───────────────────────── 查询 ─────────────────────────
/** 当前时代的修炼倍率（对玩家同样生效） */
export function eraCultMul(g: GameState): number { return ERAS[g.world?.era?.id]?.cult ?? 1; }
/** 地区灵气：地区基础 × 世界灵气 × 动态修正 */
export function regionQi(g: GameState, region: string): number {
  const r = REGION[region];
  if (!r) return 1;
  const mod = g.world?.regions?.[region]?.qiMod ?? 1;
  return r.qi * WORLDS[r.world].qi * (mod > 0 ? mod : 1);
}
/** 地区当前危险等级（含兽潮、魔道入侵与混乱的加成） */
export function regionDanger(g: GameState, region: string): number {
  const r = REGION[region];
  if (!r) return 0;
  let d = r.danger + Math.floor((g.world.regions?.[region]?.chaos ?? 0) / 25);
  for (const ev of g.world.events) if (ev.region === region && ev.data?.dd) d += Number(ev.data.dd) || 0;
  return d;
}
/** 某界当前受天地法则眷顾的属性 */
export function favoredElem(g: GameState, world?: number): Elem | undefined {
  for (const ev of g.world.events) {
    if (ev.kind === 'law_shift' && (world === undefined || ev.world === undefined || ev.world === world)) return ev.data?.elem as Elem | undefined;
  }
  return undefined;
}
/** 某界（或某地）正在进行的某类事件 */
export function eventAt(g: GameState, kinds: string[], world: number, region?: string): ActiveWorldEvent | undefined {
  const day = curDay(g);
  for (const ev of g.world.events) {
    if (ev.until <= day || !kinds.includes(ev.kind)) continue;
    if (region !== undefined && ev.region !== region) continue;
    if (ev.world === world || ev.data?.w2 === world) return ev;
  }
  return undefined;
}

/** 按当前生效的事件重算各地区的灵气修正与混乱下限 */
function refreshRegions(g: GameState): void {
  const w = g.world;
  const dq: Record<string, number> = {}, dqWorld: number[] = WORLDS.map(() => 0), dc: Record<string, number> = {};
  for (const ev of w.events) {
    const q = Number(ev.data?.dq) || 0, c = Number(ev.data?.dc) || 0;
    if (q) { if (ev.region) dq[ev.region] = (dq[ev.region] ?? 0) + q; else if (ev.world !== undefined) dqWorld[ev.world] += q; }
    if (c && ev.region) dc[ev.region] = (dc[ev.region] ?? 0) + c;
  }
  for (const r of REGIONS) {
    const st = w.regions[r.id] ?? (w.regions[r.id] = { chaos: 0, qiMod: 1 });
    st.qiMod = Math.round(clamp(1 + (dq[r.id] ?? 0) + dqWorld[r.world], 0.3, 2.5) * 100) / 100;
    st.chaos = Math.max(st.chaos, Math.min(100, dc[r.id] ?? 0));
  }
}

// ───────────────────────── 时代 ─────────────────────────
export function initEra(g: GameState): void {
  g.world.era = { id: 'calm', until: g.day + ri(g, 80, 220) * DAYS_YEAR };
}
function tickEra(g: GameState, day: number): void {
  const w = g.world;
  for (let i = 0; i < 30 && day >= w.era.until; i++) {
    const ids = Object.keys(ERAS).filter(k => k !== w.era.id);
    const id = wpick(g, ids, k => ERA_W[k] ?? 1);
    const [a, b] = ERA_YEARS[id];
    const at = w.era.until;
    w.era = { id, until: at + ri(g, a, b) * DAYS_YEAR };
    stat(g, 'era');
    addHistory(g, { day: Math.min(day, at), kind: 'era', major: true, text: `天地大势更易，进入「${ERAS[id].name}」：${ERAS[id].desc}` });
  }
}

// ───────────────────────── 事件的开始 ─────────────────────────
export interface EventOpt { world?: number; region?: string; npc?: number; sect?: string; quiet?: boolean; name?: string }
const WILD = ['forest', 'mountain', 'cave', 'ruin', 'battlefield', 'island', 'forbidden', 'tomb', 'star', 'rift', 'mine', 'road'];
function pickRegion(g: GameState, world: number, f: (r: (typeof REGIONS)[number]) => boolean): string | undefined {
  const list = REGIONS.filter(r => r.world === world && f(r));
  return list.length ? pick(g, list).id : undefined;
}
const inPlayerWorld = (g: GameState, world: number) => {
  const loc = g.player?.loc;
  return !!loc && REGION[loc]?.world === world;
};

/** 触发一件世界大事。条件不满足时返回 undefined。 */
export function startEvent(g: GameState, kind: string, opt: EventOpt = {}): ActiveWorldEvent | undefined {
  const w = g.world, day = curDay(g), K = WORLD_EVENT_KINDS[kind];
  if (!K) return undefined;
  let world = opt.region && REGION[opt.region] ? REGION[opt.region].world : opt.world;
  if (world === undefined) world = wpick(g, WORLDS, x => CFG.world.pop[x.id] ?? 1).id;
  let region = opt.region;
  // 会凭空添人的事件只发生在尚有余地的世界
  if ((kind === 'genius' || kind === 'master' || (kind === 'new_power' && !opt.sect)) && worldPop(g, world) >= CFG.world.pop[world]) return undefined;
  const ev: ActiveWorldEvent = { id: w.nextEventId++, kind, name: K.name, world, start: day, until: day + 360, data: {} };
  const data = ev.data!;
  const wn = WORLDS[world].name;
  let text = '', major = false;
  switch (kind) {
    case 'secret': {
      region = region ?? pickRegion(g, world, r => WILD.includes(r.type));
      if (!region) return undefined;
      const nm = opt.name ?? genSecretName(g);
      data.lv = REGION[region].danger + ri(g, 0, 4); data.name = nm;
      ev.name = `${nm}开启`; ev.until = day + ri(g, 90, 240);
      pressCat(g, world, 'pill', 0.12, d => d.use?.t === 'heal' || d.use?.t === 'mp');
      text = `${wn}${REGION[region].name}有秘境「${nm}」开启，各方修士闻风而动。`;
      break;
    }
    case 'legacy': {
      region = region ?? pickRegion(g, world, r => !!r.tags?.includes('legacy')) ?? pickRegion(g, world, r => WILD.includes(r.type));
      if (!region) return undefined;
      ev.until = day + ri(g, 120, 360);
      text = `${wn}${REGION[region].name}霞光冲霄，疑有上古传承现世。`; major = world >= 1;
      break;
    }
    case 'genius': {
      const n = spawnGenius(g, world);
      region = n.loc; data.npc = n.id;
      text = `${wn}${REGION[region].name}有天骄出世：${n.name}，身具${n.physique ? PHYSIQUE[n.physique].name : '绝世之资'}。`;
      major = true;
      break;
    }
    case 'breakthrough': {
      if (!region) return undefined;
      data.dq = 0.2; if (opt.npc !== undefined) data.npc = opt.npc;
      ev.until = day + 90;
      break;
    }
    case 'sect_fall': {
      if (!region) return undefined;
      data.dc = 40; if (opt.sect) data.sect = opt.sect;
      ev.until = day + 720;
      break;
    }
    case 'demon_invasion': {
      region = region ?? pickRegion(g, world, r => r.type !== 'demon' && !r.hidden && (!r.sect || w.sects[r.sect]?.align !== 'demonic'));
      if (!region) return undefined;
      data.dc = 55; data.dd = ri(g, 3, 6);
      ev.until = day + ri(g, 360, 1080);
      // 正道同仇敌忾，正魔交恶
      const ss = Object.values(w.sects).filter(s => s.alive && s.world === world);
      for (const a of ss) for (const b of ss) {
        if (a === b) continue;
        if (a.align === 'righteous' && b.align === 'righteous') a.rel[b.id] = clamp((a.rel[b.id] ?? 0) + 15, -100, 100);
        else if ((a.align === 'righteous' && b.align === 'demonic') || (a.align === 'demonic' && b.align === 'righteous')) a.rel[b.id] = clamp((a.rel[b.id] ?? 0) - 20, -100, 100);
      }
      pressCat(g, world, 'pill', 0.1); pressCat(g, world, 'talisman', 0.1);
      text = `魔道大举入侵${wn}${REGION[region].name}，生灵涂炭，正道各宗紧急驰援。`; major = true;
      break;
    }
    case 'beast_tide': {
      region = region ?? pickRegion(g, world, r => !!r.beasts?.length);
      if (!region) return undefined;
      data.dd = ri(g, 4, 8); data.dc = 25;
      ev.until = day + ri(g, 60, 240);
      pressCat(g, world, 'core', -0.15);
      text = `${wn}${REGION[region].name}妖兽暴动，兽潮席卷四野。`;
      break;
    }
    case 'qi_revive': case 'qi_drought': {
      if (w.events.some(e => (e.kind === 'qi_revive' || e.kind === 'qi_drought') && e.world === world)) return undefined;
      region = undefined;
      data.dq = kind === 'qi_revive' ? 0.25 : -0.2;
      ev.until = day + ri(g, 720, 3600);
      text = kind === 'qi_revive' ? `${wn}灵气复苏，灵脉重焕生机，修士修行一日千里。` : `${wn}灵气日渐枯竭，灵脉衰退，修行愈发艰难。`;
      major = true;
      break;
    }
    case 'price_surge': {
      if (w.events.some(e => e.kind === 'price_surge')) return undefined;
      region = undefined;
      data.mul = Math.round(rf(g, 1.3, 1.9) * 100) / 100;
      ev.until = day + ri(g, 180, 720);
      for (let i = 0; i < WORLDS.length; i++) pressCat(g, i, 'ore', 0.3, d => d.id === 'lingshi_ore' || d.id === 'xianjing_ore');
      text = '灵石矿脉接连减产，各地商会囤积居奇，百物价格暴涨。'; major = true;
      break;
    }
    case 'auction': {
      if (w.auction && w.auction.day >= day) return undefined;
      region = region && REGION[region].feats.includes('auction') ? region : pickRegion(g, world, r => r.feats.includes('auction'));
      if (!region) {
        const cities = REGIONS.filter(r => r.feats.includes('auction'));
        if (!cities.length) return undefined;
        region = pick(g, cities).id;
      }
      world = ev.world = REGION[region].world;
      const at = day + ri(g, 20, 60);
      const lots = makeLots(g, world);
      if (!lots.length) return undefined;
      w.auction = { region, day: at, lots };
      data.day = at; ev.until = at + 1;
      text = `${REGION[region].name}将举办拍卖会，届时有${lots.length}件珍品竞拍。`;
      break;
    }
    case 'ruin': {
      region = region ?? pickRegion(g, world, r => ['ruin', 'tomb', 'forbidden', 'battlefield', 'cave'].includes(r.type));
      if (!region) return undefined;
      const nm = opt.name ?? genSecretName(g);
      data.lv = REGION[region].danger + ri(g, 4, 8); data.name = nm; data.dd = 2;
      ev.name = `仙人遗迹「${nm}」出世`; ev.until = day + ri(g, 180, 540);
      pressCat(g, world, 'pill', 0.1, d => d.use?.t === 'heal');
      text = `${wn}${REGION[region].name}地动山摇，仙人遗迹「${nm}」破土而出。`; major = true;
      break;
    }
    case 'new_power': {
      let sid = opt.sect;
      if (!sid) {
        // 自发：一位隐世强者出山开宗
        const n = spawnHiddenMaster(g, world);
        n.wealth = Math.max(n.wealth, wealthAt(n.realm) * 3);
        if (!canFoundSect(g, n)) return undefined;
        const s = foundSect(g, n, day, true);
        if (!s) return undefined;
        sid = s.id;
      }
      const s = w.sects[sid];
      if (!s) return undefined;
      region = s.home; world = ev.world = s.world; data.sect = sid;
      ev.name = `${s.name}崛起`; ev.until = day + 360;
      break;
    }
    case 'law_shift': {
      if (w.events.some(e => e.kind === 'law_shift' && e.world === world)) return undefined;
      region = undefined;
      const el = pick(g, ROOTS).id;
      data.elem = el;
      ev.name = `天地法则偏向${ELEM_NAMES[el]}`; ev.until = day + ri(g, 1800, 7200);
      text = `${wn}天地法则生变，${ELEM_NAMES[el]}之道大兴，修此道者如有神助。`; major = true;
      break;
    }
    case 'world_war': {
      if (w.events.some(e => e.kind === 'world_war')) return undefined;
      if (world >= WORLDS.length - 1) world = WORLDS.length - 2;
      ev.world = world; data.w2 = world + 1; data.dead = 0; data.dc = 30;
      region = WORLD_HUB[world];
      const w2 = WORLDS[world + 1].name;
      ev.name = `${wn}与${w2}的跨界大战`; ev.until = day + ri(g, 1800, 7200);
      pressCat(g, world, 'pill', 0.2); pressCat(g, world + 1, 'pill', 0.2);
      text = `${wn}与${w2}之间的界壁被强行打通，一场席卷两界的大战就此爆发。`; major = true;
      break;
    }
    case 'master': {
      const n = spawnHiddenMaster(g, world);
      region = n.loc; data.npc = n.id;
      text = `隐世多年的${realmName(n.realm, n.stage)}强者${n.name}现身${wn}${REGION[region].name}。`; major = world >= 1;
      break;
    }
    default: return undefined;
  }
  if (region) ev.region = region;
  w.events.push(ev);
  stat(g, 'ev_' + kind);
  refreshRegions(g);
  const sim = simOf(g);
  if (ev.until < sim.due) sim.due = ev.until;
  if (text && !opt.quiet) {
    const e = { kind: 'event_' + kind, text, major: major || (quietLevel() === 0 && inPlayerWorld(g, world)) };
    if (e.major) addHistory(g, e); else note(g, e, 0.35);
  }
  return ev;
}

// ───────────────────────── 拍卖会 ─────────────────────────
function makeLots(g: GameState, world: number): AuctionLot[] {
  const gMax = realmGrade(WORLDS[world].capRealm);
  const idx = g.world.priceIndex > 0 ? g.world.priceIndex : 1;
  const items = ITEMS.filter(d => d.price > 0 && d.grade >= gMax - 2 && d.grade <= gMax
    && ['pill', 'treasure', 'manual', 'shard', 'egg', 'array', 'talisman', 'recipe'].includes(d.cat));
  const equips = EQUIPS.filter(e => e.grade >= gMax - 1 && e.grade <= gMax);
  const lots: AuctionLot[] = [];
  const count = ri(g, 5, 8);
  for (let i = 0; i < count; i++) {
    if (equips.length && (chance(g, 0.35) || !items.length)) {
      const def = pick(g, equips), q = ri(g, 1, 4);
      g.nextUid = g.nextUid || 1;
      const dur = 60 + def.grade * 20;
      const equip: Equip = {
        uid: g.nextUid++, def: def.id, q, lv: 0, refine: 0, dur, maxDur: dur,
        affixes: randomAffixes(g, def.grade, q), identified: true, bound: false,
      };
      lots.push({ id: i + 1, equip, n: 1, base: Math.max(1, Math.round(equipPrice(def, q) * idx)), bid: 0, bidder: null });
    } else if (items.length) {
      const d = pick(g, items);
      const n = d.cat === 'pill' || d.cat === 'talisman' ? ri(g, 1, 3) : 1;
      lots.push({ id: i + 1, item: d.id, n, base: Math.max(1, Math.round(d.price * n * idx * 1.1)), bid: 0, bidder: null });
    }
  }
  return lots;
}
const lotName = (l: AuctionLot) => (l.equip ? EQUIP[l.equip.def]?.name : l.item ? ITEM[l.item]?.name : undefined) ?? '无名珍品';
/** 拍卖日已过：玩家未出价（或出价不够）的拍品由 NPC 竞得，灵石易手 */
function resolveAuction(g: GameState, day: number): void {
  const a = g.world.auction;
  if (!a) return;
  const world = REGION[a.region]?.world ?? 0;
  const buyers = aliveNpcs(g).filter(n => worldOfNpc(n) === world).sort((x, y) => y.wealth - x.wealth || x.id - y.id).slice(0, 14);
  let top: AuctionLot | undefined, playerWon = false;
  for (const lot of a.lots) {
    if (lot.sold) { if (lot.bidder === 'player') playerWon = true; continue; }
    const v = lot.base * rf(g, 0.9, 1.8);
    if (lot.bidder === 'player' && lot.bid >= v) { lot.sold = true; playerWon = true; continue; }
    const cands = buyers.filter(n => n.wealth * 0.6 >= lot.base * 0.8);
    if (!cands.length) { if (lot.bidder === 'player' && lot.bid >= lot.base) { lot.sold = true; playerWon = true; } continue; }
    const b = pick(g, cands);
    const price = Math.round(Math.max(lot.bid + 1, Math.min(v, b.wealth * 0.6)));
    b.wealth = Math.max(0, b.wealth - price);
    lot.bid = price; lot.bidder = b.id; lot.sold = true;
    if (lot.equip || (lot.item && ITEM[lot.item]?.cat === 'treasure')) b.gear = Math.min(2.5, Math.round((b.gear + 0.1) * 100) / 100);
    npcBio(b, day, `在${REGION[a.region].name}拍卖会上以${fmt(price)}灵石拍得${lotName(lot)}。`);
    const owner = g.world.regions[a.region]?.owner, os = owner ? g.world.sects[owner] : undefined;
    if (os && os.alive && !os.isPlayer) os.wealth += Math.round(price * 0.05);
    if (!top || lot.bid > top.bid) top = lot;
  }
  stat(g, 'auction');
  if (top && typeof top.bidder === 'number') {
    const b = g.world.npcs[top.bidder];
    note(g, {
      kind: 'auction', npc: b?.id,
      text: `${REGION[a.region].name}拍卖会落幕，压轴的${lotName(top)}被${b?.name ?? '神秘买家'}以${fmt(top.bid)}灵石拍得。`,
    }, 0.4);
  }
  // 玩家拍得的东西留给游戏主流程交付；否则清场
  if (!playerWon) delete g.world.auction;
  else a.day = Math.min(a.day, day);
}

// ───────────────────────── 事件的进行与结束 ─────────────────────────
function localRisk(g: GameState, ev: ActiveWorldEvent, months: number, rate: number, cause: string): void {
  if (!ev.region) return;
  const p = 1 - Math.exp(-Math.min(months, 24) * rate);
  for (const n of localNpcs(g, ev.region).slice()) {
    if (!n.alive) continue;
    if (chance(g, p / (1 + n.realm / 4))) { ev.data!.dead = (Number(ev.data!.dead) || 0) + 1; killNpc(g, n, cause); }
    else if (chance(g, p * 2)) n.fame += 2;
  }
}
function luckyOne(g: GameState, world: number, region: string | undefined, lv: number): NPC | undefined {
  let list = region ? localNpcs(g, region).filter(n => n.alive) : [];
  if (!list.length) list = aliveNpcs(g).filter(n => worldOfNpc(n) === world);
  if (!list.length) return undefined;
  return wpick(g, list, n => (n.attrs.luck + 20) * (Math.abs(n.realm * 4 - lv) < 10 ? 2 : 1));
}
function endEvent(g: GameState, ev: ActiveWorldEvent, day: number): void {
  const world = ev.world ?? 0, wn = WORLDS[world].name;
  const at = Math.min(day, ev.until);
  const rn = ev.region ? REGION[ev.region]?.name ?? '' : '';
  switch (ev.kind) {
    case 'legacy': {
      if (ev.data?.claimed) break;
      const n = luckyOne(g, world, ev.region, 0);
      if (!n) break;
      n.talent = Math.min(100, n.talent + ri(g, 6, 15)); n.fame += 8;
      npcBio(n, at, `在${rn}得到上古传承，脱胎换骨。`);
      note(g, { day: at, kind: 'legacy', npc: n.id, text: `${rn}的上古传承终为${n.name}所得。`, major: world >= 1 && n.fame >= 40 }, 0.5);
      break;
    }
    case 'ruin': {
      const n = luckyOne(g, world, ev.region, Number(ev.data?.lv) || 0);
      if (!n) break;
      n.treasure = genTreasureName(g, clamp(realmGrade(n.realm) + 1, 1, 10));
      n.gear = Math.min(2.5, Math.round((n.gear + 0.35) * 100) / 100); n.fame += 10;
      stat(g, 'treasure');
      npcBio(n, at, `闯入仙人遗迹，夺得至宝「${n.treasure}」。`);
      note(g, { day: at, kind: 'treasure', npc: n.id, text: `${wn}仙人遗迹「${ev.data?.name ?? ''}」中，${n.name}夺得至宝「${n.treasure}」。`, major: true }, 1);
      break;
    }
    case 'demon_invasion': {
      const st = g.world.regions[ev.region ?? ''];
      if (st) st.chaos = Math.max(0, st.chaos - 30);
      note(g, { day: at, kind: 'event_demon_invasion', text: `${wn}${rn}的魔道之乱终被平定，此役陨落修士${Number(ev.data?.dead) || 0}人。`, major: true }, 1);
      break;
    }
    case 'beast_tide':
      note(g, { day: at, kind: 'event_beast_tide', text: `${wn}${rn}的兽潮退去，满地妖尸引来无数拾荒者。` }, 0.2);
      break;
    case 'world_war': {
      const w2 = Number(ev.data?.w2) || world + 1;
      let pa = 0, pb = 0;
      for (const n of aliveNpcs(g)) { const x = worldOfNpc(n); if (x === world) pa += Math.sqrt(npcPower(n)); else if (x === w2) pb += Math.sqrt(npcPower(n)); }
      const win = chance(g, pb / Math.max(1, pa + pb) * 0.8 + 0.2) ? w2 : world;
      note(g, {
        day: at, kind: 'event_world_war', major: true,
        text: `${wn}与${WORLDS[w2].name}的跨界大战落幕，${WORLDS[win].name}一方惨胜，两界共陨落修士${Number(ev.data?.dead) || 0}人。`,
      }, 1);
      break;
    }
    case 'qi_revive': note(g, { day: at, kind: 'event_qi_revive', text: `${wn}的灵气潮汐渐渐回落。` }, 0.3); break;
    case 'qi_drought': note(g, { day: at, kind: 'event_qi_drought', text: `${wn}的灵脉缓缓复苏，枯竭之势终止。` }, 0.3); break;
    case 'price_surge': note(g, { day: at, kind: 'event_price_surge', text: '灵石风波平息，各地物价逐步回落。' }, 0.3); break;
    case 'law_shift': note(g, { day: at, kind: 'event_law_shift', text: `${wn}的天地法则复归平衡。` }, 0.3); break;
    default: break;
  }
}

/** 世界大事结算：时代更替、事件进行/结束、按经过的时间随机触发新事件 */
export function tickEvents(g: GameState, day: number, elapsed: number): void {
  const w = g.world;
  tickEra(g, day);
  const months = elapsed / 30;
  // 进行中的事件
  for (const ev of w.events) {
    if (ev.kind === 'demon_invasion') localRisk(g, ev, months, 0.012, `死于${REGION[ev.region ?? '']?.name ?? ''}的魔道入侵`);
    else if (ev.kind === 'beast_tide') localRisk(g, ev, months, 0.02, `葬身${REGION[ev.region ?? '']?.name ?? ''}兽潮`);
    else if (ev.kind === 'ruin') localRisk(g, ev, months, 0.008, `陨落于仙人遗迹「${ev.data?.name ?? ''}」`);
  }
  if (w.auction && day >= w.auction.day && w.auction.lots.some(l => !l.sold)) resolveAuction(g, day);
  // 结束到期的事件
  let ended = false;
  for (let i = w.events.length - 1; i >= 0; i--) {
    const ev = w.events[i];
    if (ev.until > day) continue;
    w.events.splice(i, 1); ended = true;
    endEvent(g, ev, day);
  }
  // 混乱自然平息
  for (const id in w.regions) { const st = w.regions[id]; if (st.chaos > 0) st.chaos = Math.max(0, Math.round(st.chaos - months * 2)); }
  if (ended) refreshRegions(g);
  // 新事件
  const era = w.era.id;
  const years = elapsed / DAYS_YEAR;
  for (const kind in RATES) {
    if (w.events.length >= MAX_ACTIVE) break;
    let rate = RATES[kind];
    if (era === 'strife') rate *= kind === 'world_war' || kind === 'demon_invasion' ? 3 : kind === 'genius' || kind === 'new_power' ? 2 : 1;
    else if (era === 'revive' || era === 'golden') rate *= kind === 'genius' || kind === 'secret' || kind === 'legacy' ? 1.6 : kind === 'qi_drought' ? 0.2 : 1;
    else if (era === 'decline' || era === 'drought') rate *= kind === 'qi_drought' || kind === 'price_surge' ? 2 : kind === 'qi_revive' ? 0.2 : 0.7;
    if (chance(g, 1 - Math.exp(-rate * years))) startEvent(g, kind);
  }
  refreshRegions(g);
}

/** 最早的事件到期日（供调度） */
export function nextEventDue(g: GameState): number {
  let d = g.world.era?.until ?? Infinity;
  for (const ev of g.world.events) if (ev.until < d) d = ev.until;
  if (g.world.auction && g.world.auction.lots.some(l => !l.sold) && g.world.auction.day < d) d = g.world.auction.day;
  return d;
}
