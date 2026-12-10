// 地点玩法：在地区地图上移动、发现隐藏地点、在地点里行动（采集、探索、狩猎、探秘、打听消息……）。
import type { GameState } from '../core/types';
import { chance, clamp, pick, ri } from '../core/rng';
import { REGION } from '../data/regions';
import { wealthAt, lvOf, realmGrade } from '../data/realms';
import { SITE_KIND, type SiteSvc } from '../data/sites';
import { fmt } from '../core/fmt';
import { spend, bump, calcStats, addLingshi } from './player';
import { log, report } from './state';
import { spendDays } from './time';
import { triggerEvent } from './events';
import { startBattle } from './encounter';
import { grantLoot, applyEffects } from './effects';
import { enterSecret } from './secret';
import { restAtInn, arenaFight, bounty, setActivity } from './actions';
import { envMoveMul, envOf } from './env';
import {
  regionMap, curSite, psites, planRoute, siteById, kindOf, siteName, siteDanger, siteSvcs, siteKnown, detectLv, siteState, siteWorld,
  type MoveMode, type Site, MOVE_NAMES, moveModes,
} from './sites';
import { gainRumor, resolveTreasure } from './rumors';

export type Res = { ok: boolean; msg: string };
const OK = (msg: string): Res => ({ ok: true, msg }), NO = (msg: string): Res => ({ ok: false, msg });

/** 耗费若干时辰（地区内移动与小行动） */
export function spendShichen(g: GameState, sh: number) {
  if (sh <= 0) return;
  const h0 = g.hour; spendDays(g, sh / 12);
  g.hour = Math.round(h0 + sh) % 12;
}
/** 标记到访：到访即知晓 */
export function markVisited(g: GameState, s: Site) {
  const ps = psites(g); if (!ps.visited.includes(s.id)) ps.visited.push(s.id); if (!ps.seen.includes(s.id)) ps.seen.push(s.id);
}
/** 在某点附近搜寻隐藏地点；返回新发现的地点 */
export function sense(g: GameState, x: number, y: number, radius: number, bonus = 0, region = g.player.loc): Site[] {
  const m = regionMap(g, region); if (!m) return [];
  const ps = psites(g), lv = detectLv(g, bonus), found: Site[] = [];
  for (const s of m.sites) {
    if (!s.hidden || ps.seen.includes(s.id)) continue;
    const d = Math.hypot(s.x - x, s.y - y); if (d > radius) continue;
    // 探查等级越高越容易；等级不足时只有极小的运气成分
    const p = lv >= s.detect ? 0.35 + (lv - s.detect) * 0.06 : Math.max(0, 0.04 + (g.player.attrs.luck - 60) / 800);
    if (chance(g, clamp(p, 0, 0.95))) { ps.seen.push(s.id); ps.found++; found.push(s); }
  }
  if (found.length) bump(g, 'sitesFound', found.length);
  return found;
}

/** 在地区地图上前往某地点 */
export function moveToSite(g: GameState, id: string, mode?: MoveMode): Res {
  const p = g.player, to = siteById(g, id), from = curSite(g);
  if (!to || !from) return NO('找不到这个地方');
  if (p.activity.kind === 'travel') return NO('正在赶路');
  if (to.region !== p.loc) return NO('不在同一地区');
  if (to.id === from.id) return NO('已在此处');
  if (!siteKnown(g, to)) return NO('你还不知道这个地方');
  if (siteState(g, to.id).gone) return NO('那里已经不复存在');
  const modes = moveModes(g), md = mode && modes.includes(mode) ? mode : modes[modes.length - 1];
  const route = planRoute(g, to, md, envMoveMul(g));
  if (!route) return NO('无路可通');
  const ps = psites(g); ps.mode = md;
  spendShichen(g, route.shichen);
  if (g.prompts.length) return OK('');
  ps.at = to.id; markVisited(g, to); bump(g, 'siteMoves');
  const m = regionMap(g, p.loc)!;
  // 沿途感知：每走 6 格探查一次
  const found: Site[] = [];
  for (let k = 0; k < route.path.length; k += 6) { const i = route.path[k]; found.push(...sense(g, i % m.w, Math.floor(i / m.w), md === 'sword' || md === 'boat' ? 3 : 4)); }
  found.push(...sense(g, to.x, to.y, 5));
  const lines = found.map(s => `发现隐藏之地：${siteName(g, s)}（${kindOf(g, s).name}）`);
  log(g, `${MOVE_NAMES[md]}前往${siteName(g, to)}，用时 ${route.shichen < 1 ? '不到一个时辰' : `${Math.round(route.shichen)} 个时辰`}。`, 'info');
  if (found.length) report(g, '意外发现', '一路走来，你的神识捕捉到几处异样。', lines, 'good');
  // 途中遭遇：危险越高、路越长越容易遇事；御剑飞过可避开大半
  const d = siteDanger(g, to), plv = lvOf(p.realm, p.stage), k = (route.tiles / 30) * (md === 'sword' || md === 'boat' ? 0.4 : 1);
  if (!g.prompts.length && chance(g, clamp(k * (0.05 + Math.max(0, d - plv + 4) * 0.015), 0, 0.4))) {
    const reg = REGION[p.loc];
    if (reg.beasts?.length && chance(g, 0.5)) startBattle(g, { kind: pick(g, reg.beasts), lv: Math.max(0, d + ri(g, -2, 1)) }, { title: '途中遇袭' });
    else triggerEvent(g, 'travel');
  }
  return OK('');
}

const lvAt = (g: GameState, s: Site) => Math.max(0, Math.round((siteDanger(g, s) + lvOf(g.player.realm, g.player.stage)) / 2));
const needHere = (g: GameState, id: string): Site | null => { const s = curSite(g); return s && s.id === id ? s : null; };
const cdOk = (g: GameState, key: string, days: number) => (g.player.flags[key] ?? -1e9) <= g.day - days;

/** 在当前地点执行一项服务。返回 null 表示由界面处理（打开坊市等）。 */
export function siteAction(g: GameState, id: string, svc: SiteSvc): Res {
  const p = g.player, s = needHere(g, id); if (!s) return NO('需要先到那里');
  if (p.activity.kind === 'travel') return NO('正在赶路');
  if (!siteSvcs(g, s).includes(svc)) return NO('这里做不了这件事');
  const k = kindOf(g, s), st = (siteWorld(g).dyn[s.id] ??= {}), lv = lvAt(g, s), name = siteName(g, s);
  bump(g, 'siteActs');
  switch (svc) {
    case 'rest': return restAtInn(g, true);
    case 'arena': return arenaFight(g, true);
    case 'guild': return bounty(g, true);
    case 'work': { if (!REGION[p.loc].feats.includes('work')) { spendDays(g, 3); const w = Math.round(wealthAt(Math.max(1, p.realm)) * 0.03 * (0.8 + ri(g, 0, 40) / 100)); addLingshi(g, w); return OK(`在${name}做了三天活，得 ${fmt(w)} 灵石`); } return setActivity(g, { kind: 'work' }); }
    case 'cultivate': { const r = setActivity(g, { kind: 'cultivate' }); return r.ok ? OK(`你在${name}盘膝坐下，开始修炼`) : r; }
    case 'heal': {
      const cost = Math.max(2, Math.round(wealthAt(Math.max(1, p.realm)) * 0.04)); if (p.injury < 1 && p.hp >= calcStats(g).hp) return NO('你并无伤势');
      if (!spend(g, cost)) return NO(`诊金 ${fmt(cost)} 灵石，囊中羞涩`);
      spendDays(g, 1); p.injury = Math.max(0, p.injury - 35); p.hp = calcStats(g).hp; return OK(`花费 ${fmt(cost)} 灵石疗伤，伤势大为好转`);
    }
    case 'pray': {
      if (!cdOk(g, 'pray_' + s.id, 30)) return NO('香火之事，心诚则灵，不必日日来拜');
      const cost = Math.max(1, Math.round(wealthAt(Math.max(1, p.realm)) * 0.005)); if (!spend(g, cost)) return NO('连一炷香钱都拿不出');
      p.flags['pray_' + s.id] = g.day; spendShichen(g, 2);
      p.mood = clamp(p.mood + 8, 0, 100); p.demon = Math.max(0, p.demon - 6);
      if (chance(g, 0.12) && triggerEvent(g, 'explore', p.loc, s.id)) return OK('');
      return OK('焚香静坐片刻，心境澄明了些（心境 +8，心魔 −6）');
    }
    case 'train': {
      spendDays(g, 5); if (g.prompts.length) return OK('');
      const lines = applyEffects(g, p.realm < 4 ? [{ t: 'xp', days: 10 }, ...(chance(g, 0.25) ? [{ t: 'attr' as const, k: 'bone' as const, n: 1 }] : [])] : [{ t: 'path', id: 'body', n: 6 }], { region: p.loc });
      return OK(`在${name}苦练五日。${lines.join('，')}`);
    }
    case 'escort': {
      if (!cdOk(g, 'escortDay', 20)) return NO('最近没有需要护送的货');
      p.flags.escortDay = g.day; const days = ri(g, 3, 8); spendDays(g, days); if (g.prompts.length) return OK('');
      const pay = 0.12 + days * 0.02;
      if (chance(g, 0.45)) { startBattle(g, { kind: 'human', lvOff: ri(g, -2, 1), n: chance(g, 0.3) ? 2 : 1 }, { title: '劫道', win: [{ t: 'lingshi', n: pay + 0.1, scale: true }, { t: 'rep', k: 'fame', n: 2 }] }); return OK(''); }
      applyEffects(g, [{ t: 'lingshi', n: pay, scale: true }], { region: p.loc }); return OK(`护送商队走了 ${days} 天，一路平安，拿到了酬劳`);
    }
    case 'gather': case 'mine': {
      const res = st.res ?? 1; if (res <= 0.02) return NO('这里已经被采空了');
      spendShichen(g, 4); if (g.prompts.length) return OK('');
      const tbl = svc === 'mine' || k.tags.includes('ore') ? 'ore' : k.tags.includes('treasure') ? 'treasure' : 'herb';
      const times = Math.max(1, Math.round((1 + (chance(g, p.attrs.luck / 150) ? 1 : 0)) * (0.4 + res)));
      const lines = grantLoot(g, tbl, lv, times);
      st.res = Math.max(0, res - (k.dyn === 'res' ? 0.05 : 0.02)); bump(g, 'gathers');
      if (k.tags.includes('beast') || chance(g, 0.08)) { const reg = REGION[p.loc]; if (reg.beasts?.length && chance(g, 0.15)) startBattle(g, { kind: pick(g, reg.beasts), lv: siteDanger(g, s) + ri(g, -1, 1) }, { title: '守护灵兽' }); }
      if (!lines.length) return OK('一无所获');
      report(g, svc === 'mine' ? '采矿' : '采集', `你在${name}${svc === 'mine' ? '挥镐凿石' : '细心搜寻'}${res < 0.4 ? '，此地的出产已大不如前' : ''}。`, lines, 'good'); return OK('');
    }
    case 'hunt': {
      const reg = REGION[p.loc], pool = reg.beasts?.length ? reg.beasts : ['wolf', 'snake', 'ape'];
      if (p.injury >= 70) return NO('伤势过重'); spendShichen(g, 3); if (g.prompts.length) return OK('');
      const night = envOf(g).night, elite = chance(g, night ? 0.25 : 0.12);
      startBattle(g, { kind: pick(g, pool), lv: siteDanger(g, s) + ri(g, -2, 1), rank: elite ? 'elite' : 'normal' }, { title: `${name}${elite ? (night ? ' · 夜行凶兽' : ' · 兽王') : ' · 狩猎'}` });
      bump(g, 'hunts'); return OK('');
    }
    case 'secret': {
      const res = st.res ?? 1; if (res <= 0.05) return NO('这里已被搜刮一空，暂时探不出什么了');
      const err = enterSecret(g, p.loc, Math.max(siteDanger(g, s), lv), name); if (err) return NO(err);
      st.res = Math.max(0, res - (k.dyn === 'secret' ? 0.2 : 0.34)); st.note = '有人进去探过'; st.at = g.day; bump(g, 'siteSecrets'); return OK('');
    }
    case 'rumor': {
      const cost = Math.max(1, Math.round(wealthAt(Math.max(1, p.realm)) * (k.tags.includes('intel') ? 0.03 : 0.008)));
      if (!cdOk(g, 'rumor_' + s.id, 5)) return NO('该听的都听过了，过几天再来');
      if (!spend(g, cost)) return NO(`打点需要 ${fmt(cost)} 灵石`);
      p.flags['rumor_' + s.id] = g.day; spendShichen(g, 2);
      const r = gainRumor(g, s, k.tags.includes('intel') ? 0.85 : k.tags.includes('tavern') ? 0.62 : 0.55);
      if (!r) return OK('今天没听到什么新鲜事');
      report(g, '听闻', `你花了 ${fmt(cost)} 灵石请人喝酒打点，听到一则消息：`, [r.text, `可信程度：${['极低', '较低', '一般', '较高', '极高'][r.cred - 1]}`], 'info'); return OK('');
    }
    case 'explore': return exploreSite(g, s);
    default: return NO('');
  }
}

/** 探索一个地点：按地点标签抽事件；遗迹类会被逐渐搜刮 */
export function exploreSite(g: GameState, s: Site): Res {
  const p = g.player; if (p.injury >= 70) return NO('伤势过重，先养伤吧');
  const k = kindOf(g, s), st = (siteWorld(g).dyn[s.id] ??= {}), lv = lvAt(g, s), name = siteName(g, s);
  spendShichen(g, 6); bump(g, 'explores'); if (g.prompts.length) return OK('');
  const rum = resolveTreasure(g, s.id);
  if (rum) {
    if (rum.done === 'true') { const lines = grantLoot(g, chance(g, 0.3) ? 'rare' : 'treasure', lv + 3, 2); report(g, '传闻属实', `你按传闻在${name}一番搜寻，果然找到了东西！`, lines, 'good'); return OK(''); }
    if (rum.done === 'false') { startBattle(g, { kind: 'human', lvOff: ri(g, 0, 2), rank: 'elite', n: chance(g, 0.4) ? 2 : 1 }, { title: '请君入瓮', win: [{ t: 'loot', table: 'human', lvOff: 1 }] }); log(g, `${name}的藏宝传闻是有人故意放出来的——埋伏的劫修已经围了上来。`, 'bad'); return OK(''); }
    report(g, '人去楼空', `传闻里的东西确实来过${name}，只是早被人捷足先登，只剩翻得乱七八糟的痕迹。`, [], 'info'); return OK('');
  }
  const x = ri(g, 1, 100);
  if (x <= 45 && triggerEvent(g, 'explore', p.loc, s.id)) return OK('');
  const res = st.res ?? 1, ruin = k.dyn === 'ruin';
  if (x <= 62 && (ruin ? res > 0.05 : true)) {
    const tbl = k.tags.includes('legacy') ? (chance(g, 0.2) ? 'legacy' : 'treasure') : k.tags.includes('ore') ? 'ore' : k.tags.includes('herb') ? 'herb' : k.tags.includes('human') || k.tags.includes('bandit') ? 'human' : 'chest';
    const lines = grantLoot(g, tbl, lv, 1);
    if (ruin) st.res = Math.max(0, res - 0.12);
    if (lines.length) { report(g, '有所收获', `你在${name}仔细搜寻${ruin && res < 0.3 ? '，能找的地方几乎都被翻遍了' : ''}。`, lines, 'good'); return OK(''); }
  }
  if (x <= 78 && (k.tags.includes('beast') || k.tags.includes('haunted') || k.tags.includes('bandit') || k.tags.includes('demon'))) {
    const reg = REGION[p.loc], kind = k.tags.includes('bandit') || k.tags.includes('demon') ? 'human' : k.tags.includes('haunted') ? 'ghost' : pick(g, reg.beasts?.length ? reg.beasts : ['wolf']);
    startBattle(g, { kind, lv: siteDanger(g, s) + ri(g, -1, 2), rank: chance(g, 0.15) ? 'elite' : 'normal' }, { title: `${name}遇敌` }); return OK('');
  }
  const found = sense(g, s.x, s.y, 9, 2);
  if (found.length) { report(g, '发现', `你在${name}四下查探，循着蛛丝马迹找到了别处：`, found.map(f => `${siteName(g, f)}（${kindOf(g, f).name}）`), 'good'); return OK(''); }
  if (p.realm >= 3) applyEffects(g, [{ t: 'insight', n: 0.5 }], { region: p.loc });
  const flavor = [`你在${name}转了几个时辰，记下了几处地形。`, `${name}一切如常，没什么特别的。`, `风过${name}，只余虫鸣。`];
  const t = pick(g, flavor); log(g, t, 'info'); return OK(t);
}
/** 进入新地区时落脚在中心 */
export function arriveRegion(g: GameState) {
  const ps = psites(g); ps.at = undefined; const s = curSite(g); if (s) markVisited(g, s);
}
export const siteKindName = (id: string) => SITE_KIND[id]?.name ?? id;
export { realmGrade };
