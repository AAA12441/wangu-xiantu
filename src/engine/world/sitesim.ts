// 地点的动态演变：聚落兴衰、店铺开张倒闭、资源枯竭与再生、秘境开闭、妖王诞生、宗门覆灭成遗迹、新灵脉与新家族。
// 分层模拟：玩家所在世界每月结算；其他世界每年结算一次（步长放大），未踏足的世界也照样演变，只是更粗。
import type { GameState } from '../../core/types';
import { chance, clamp, pick, ri, rand } from '../../core/rng';
import { REGION, regionsOf } from '../../data/regions';
import { SECT } from '../../data/sects';
import { SITE_KIND, SITE_NAME_B } from '../../data/sites';
import { WORLDS } from '../../data/realms';
import { siteWorld, regionMap, kindOf, siteName, astar, WALK_COST, ROAD_COST, type Site, type SiteState } from '../sites';
import { npcsAt } from './npc';
import { note } from './history';

const MONTH = 30;
/** 世界累计未结算天数 */
type SW = ReturnType<typeof siteWorld> & { acc?: number[] };

const growName = (name: string, to: string): string => {
  const stem = name.replace(/(村|庄|坳|镇|集|京|都)$/, '');
  return to === 'town' ? `${stem}镇` : to === 'capital' ? `${stem}城` : name;
};
function changed(st: SiteState, day: number, text: string) { st.note = text; st.at = day; }
/** 在地区地图上找一块可达的空地放置新地点 */
function freeSpot(g: GameState, region: string): { x: number; y: number } | null {
  const m = regionMap(g, region); if (!m) return null;
  const hub = m.sites.find(s => s.id === m.hub)!;
  for (let k = 0; k < 30; k++) {
    const x = ri(g, 2, m.w - 3), y = ri(g, 2, m.h - 3), t = m.terrain[y * m.w + x];
    if (!Number.isFinite(WALK_COST[t])) continue;
    if (m.sites.some(s => Math.abs(s.x - x) + Math.abs(s.y - y) < 4)) continue;
    const path = astar(m.w, m.h, i => (m.road[i] === 1 || m.road[i] === 2 ? ROAD_COST : WALK_COST[m.terrain[i]]), hub.y * m.w + hub.x, y * m.w + x, true);
    if (path) return { x, y };
  }
  return null;
}
/** 动态生成一个新地点 */
export function spawnSite(g: GameState, region: string, kind: string, name: string, x2: Partial<Site> = {}): Site | null {
  const sw = siteWorld(g), reg = REGION[region], k = SITE_KIND[kind]; if (!reg || !k) return null;
  const spot = freeSpot(g, region); if (!spot) return null;
  const list = (sw.extra[region] ??= []);
  if (list.length >= 6) { const old = list.findIndex(s => sw.dyn[s.id]?.gone); if (old >= 0) { delete sw.dyn[list[old].id]; list.splice(old, 1); } else return null; }
  const s: Site = { id: `${region}#x${sw.next++}`, region, kind, name, x: spot.x, y: spot.y, danger: Math.max(0, reg.danger + k.danger), hidden: false, detect: 0, born: g.day, ...x2 };
  list.push(s); return s;
}

function tickSite(g: GameState, s: Site, day: number, dt: number) {
  const sw = siteWorld(g), k = kindOf(g, s), months = dt / MONTH;
  const st = sw.dyn[s.id] ?? {}; const had = !!sw.dyn[s.id];
  if (st.gone) return;
  const rs = g.world.regions[s.region], chaos = rs?.chaos ?? 0;
  const p = (perMonth: number) => chance(g, 1 - Math.pow(1 - perMonth, months));
  let touched = false;
  // 宗门山门随宗门存亡
  if (s.core === 'sect' && s.sect) {
    const ss = g.world.sects[s.sect];
    if (ss && !ss.alive && st.k !== 'ruinsect') { st.k = 'ruinsect'; st.name = `${SECT[s.sect]?.name ?? ss.name}遗址`; st.res = 1; changed(st, day, '宗门覆灭，山门化为废墟'); touched = true; }
    else if (ss?.alive && st.k === 'ruinsect') { delete st.k; delete st.name; changed(st, day, '宗门重建，山门再起'); touched = true; }
  }
  switch (k.dyn) {
    case 'settle': {
      const war = rs?.owner && g.world.sects[rs.owner]?.war;
      const drift = (chaos > 40 ? -1.5 : 0.6) + (war ? -0.8 : 0) + (rand(g) - 0.5) * 2;
      st.pros = Math.round(clamp((st.pros ?? 50) + drift * months, 0, 100) * 10) / 10; touched = true;
      if (st.pros >= 92 && k.grow && p(0.02)) {
        const old = siteName(g, s); st.k = k.grow; st.name = growName(old, k.grow); st.pros = 60;
        changed(st, day, `由${k.name}发展为${SITE_KIND[k.grow].name}`);
        note(g, { kind: 'site', text: `${REGION[s.region].name}的${old}人丁兴旺，渐成${st.name}。` }, 0.5);
      } else if (st.pros <= 4 && k.fall && p(0.05)) {
        const old = siteName(g, s); st.k = k.fall; st.name = `${old}旧址`; st.res = 0.6;
        changed(st, day, chaos > 40 ? '毁于战乱与妖祸' : '人口流散，渐成废墟');
        note(g, { kind: 'site', text: `${REGION[s.region].name}的${old}${chaos > 40 ? '毁于战火，' : ''}人去楼空。` }, 0.6);
      }
      break;
    }
    case 'shop': {
      st.pros = Math.round(clamp((st.pros ?? 55) + ((rand(g) - 0.52) * 6 - (chaos > 50 ? 2 : 0)) * months, 0, 100) * 10) / 10; touched = true;
      if (st.pros < 6 && p(0.08)) {
        const old = siteName(g, s);
        if (chance(g, 0.65)) { st.name = `${pick(g, ['新', '福', '隆', '盛', '永', '万', '同'])}${pick(g, SITE_NAME_B)}${k.name.slice(-2)}`; st.pros = 50; changed(st, day, `${old}经营不善，铺面易主`); }
        else { st.gone = 1; changed(st, day, '经营不善，关门歇业'); note(g, { kind: 'site', text: `${REGION[s.region].name}的${old}关门歇业了。` }, 0.2); }
      }
      break;
    }
    case 'res': {
      const res = st.res ?? 1, miners = k.tags.includes('ore') ? npcsAt(g, s.region).length * 0.0008 : 0;
      const regen = k.tags.includes('ore') ? 0.003 : k.tags.includes('qi') ? 0.008 : 0.03;
      const nr = clamp(res + (regen - miners) * months, 0, 1);
      if (Math.abs(nr - res) > 0.001) { st.res = Math.round(nr * 1000) / 1000; touched = true; }
      if (res > 0.03 && nr <= 0.03 && k.tags.includes('ore')) { changed(st, day, '矿脉枯竭'); note(g, { kind: 'site', text: `${REGION[s.region].name}的${siteName(g, s)}已被采掘殆尽。` }, 0.6); }
      break;
    }
    case 'ruin': { if ((st.res ?? 1) < 1) { st.res = clamp((st.res ?? 1) + 0.002 * months, 0, 1); touched = true; } break; }
    case 'secret': {
      const open = st.open ?? 0;
      if (open > day) break;
      if (open && open <= day) { st.open = 0; changed(st, day, '秘境入口合拢'); touched = true; break; }
      if (p(0.035)) { st.open = day + ri(g, 60, 300); st.res = 1; changed(st, day, '秘境开启'); touched = true; note(g, { kind: 'site', text: `${REGION[s.region].name}的${siteName(g, s)}光华大作——秘境开启了。`, major: false }, 0.8); }
      break;
    }
    case 'lair': {
      const dz = st.dz ?? 0, d2 = clamp(dz + (rand(g) - 0.55) * 0.6 * months, -2, 4);
      if (Math.abs(d2 - dz) > 0.01) { const v = Math.round(d2 * 10) / 10; if (Math.abs(v) < 0.3 && !st.note) { delete st.dz; } else st.dz = v; touched = true; }
      if (dz < 4 && p(0.0025)) { st.dz = dz + 5; changed(st, day, '妖王诞生，凶威大涨'); touched = true; note(g, { kind: 'site', text: `${REGION[s.region].name}的${siteName(g, s)}有妖王出世，方圆百里妖气冲天。`, major: true }); }
      else if ((st.dz ?? 0) > 4 && p(0.01)) { st.dz = 1; changed(st, day, '妖王被斩，凶地渐平'); touched = true; }
      break;
    }
  }
  if (touched && !had) sw.dyn[s.id] = st;
}
/** 世界层级的新生事物：修仙家族、灵脉、秘境、奇物 */
function spawnNew(g: GameState, world: number, day: number, dt: number) {
  const regs = regionsOf(world).filter(r => !r.hidden || (g.player.discovered ?? []).includes(r.id));
  if (!regs.length) return;
  const years = dt / 360, p = (perYear: number) => chance(g, 1 - Math.pow(1 - perYear, years));
  if (p(0.06)) { const r = pick(g, regs); const s = spawnSite(g, r.id, 'clanland', `${pick(g, ['林', '苏', '沈', '顾', '陆', '叶', '秦', '韩', '萧', '方', '谢', '温'])}家`); if (s) note(g, { kind: 'site', text: `${r.name}有新的修仙家族崛起，在${s.name}开辟祖地。` }, 0.6); }
  if (p(0.05)) { const wild = regs.filter(x => ['mountain', 'mine', 'cave', 'forest', 'sect'].includes(x.type)), r = pick(g, wild.length ? wild : regs); const s = spawnSite(g, r.id, 'vein', `${pick(g, SITE_NAME_B)}新矿`); if (s) note(g, { kind: 'site', text: `${r.name}发现了一条新的灵石矿脉，各方势力闻风而动。`, major: false }, 0.8); }
  if (p(0.04)) { const r = pick(g, regs); const s = spawnSite(g, r.id, 'treasurebirth', `${pick(g, SITE_NAME_B)}宝光`); if (s) { siteWorld(g).dyn[s.id] = { open: day + ri(g, 30, 120), note: '异宝将出', at: day }; note(g, { kind: 'site', text: `${r.name}宝光冲天，似有天地奇物即将出世。`, major: true }); } }
  if (p(0.05)) { const r = pick(g, regs); const s = spawnSite(g, r.id, 'mijing', `${pick(g, SITE_NAME_B)}秘境`); if (s) siteWorld(g).dyn[s.id] = { open: day + ri(g, 90, 360), note: '新秘境现世', at: day }; }
  // 城镇里偶尔开出新店
  if (p(0.08)) { const civ = regs.filter(x => ['town', 'city', 'sect'].includes(x.type)); if (civ.length) { const r = pick(g, civ); spawnSite(g, r.id, pick(g, ['inn', 'tavern', 'shop', 'pharmacy', 'danfang', 'fushop']), `${pick(g, ['新', '福', '隆', '盛', '永'])}${pick(g, SITE_NAME_B)}${pick(g, ['号', '居', '坊', '斋'])}`); } }
  // 过期的奇物诞生地与秘境：关闭后一段时间消失
  const sw = siteWorld(g);
  for (const r of regs) {
    const list = sw.extra[r.id]; if (!list) continue;
    for (const s of list) { const st = sw.dyn[s.id]; if ((s.kind === 'treasurebirth' || s.kind === 'mijing') && st && !st.gone && !(st.open! > day) && (st.at ?? 0) < day - 360) { st.gone = 1; st.at = day; } }
    // 消失满一年的新生地点彻底清除，控制存档体积
    for (let i = list.length - 1; i >= 0; i--) { const st = sw.dyn[list[i].id]; if (st?.gone && (st.at ?? 0) < day - 360) { delete sw.dyn[list[i].id]; list.splice(i, 1); } }
    if (!list.length) delete sw.extra[r.id];
  }
  // 玩家或 NPC 新建的宗门：在山门所在地区补一个驻地
  for (const ss of Object.values(g.world.sects)) {
    if (!ss.alive || REGION[ss.home]?.world !== world) continue;
    const m = regionMap(g, ss.home); if (!m || m.sites.some(s => s.core === 'sect' && s.sect === ss.id)) continue;
    spawnSite(g, ss.home, 'sectpost', `${ss.name}山门`, { core: 'sect', sect: ss.id });
  }
}
/** 结算地点演变。由世界模拟每月调用 */
export function tickSites(g: GameState, day: number, dt: number) {
  const sw = siteWorld(g) as SW, here = REGION[g.player?.loc]?.world ?? 0;
  sw.acc ??= WORLDS.map(() => 0);
  for (let w = 0; w < WORLDS.length; w++) {
    sw.acc[w] += dt;
    // 玩家所在世界：每月；其他世界：每年一结
    if (w !== here && sw.acc[w] < 360) continue;
    const span = sw.acc[w]; sw.acc[w] = 0;
    for (const r of regionsOf(w)) { const m = regionMap(g, r.id); if (!m) continue; for (const s of m.sites) tickSite(g, s, day, span); }
    spawnNew(g, w, day, span);
  }
  sw.tick = day;
}
