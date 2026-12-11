// 时间推进：玩家每日结算（当前行动、恢复、寿元、因果）+ 世界模拟。长时间快进时自动加大步长。
import type { GameState, Activity } from '../core/types';
import { chance, clamp } from '../core/rng';
import { DAYS_YEAR, durStr } from '../core/time';
import { REGION } from '../data/regions';
import { REALMS, wealthAt, WORLDS } from '../data/realms';
import { CFG } from '../data/config';
import { tickWorld } from './world';
import { calcStats, clampVitals, yearsLeft, hasPerk, hasLawPerk, addLingshi, bump } from './player';
import { doCultivate, doComprehendLaw, doComprehendTech, doTrainPath, xpFull } from './cultivate';
import { log, pushPrompt } from './state';
import { triggerEvent, fireEvent } from './events';
import { tickRelations } from './relations';
import { tickSect } from './sect';
import { tickCaves } from './cave';
import { startBattle } from './encounter';
import { psites, curSite } from './sites';
/** 抵达新地区：落脚在中心地点 */
function arriveAt(g: GameState) { const ps = psites(g); ps.at = undefined; const s = curSite(g); if (s) { if (!ps.visited.includes(s.id)) ps.visited.push(s.id); if (!ps.seen.includes(s.id)) ps.seen.push(s.id); } }

export const ACTIVITY_NAMES: Record<Activity['kind'], string> = { idle: '闲逛', cultivate: '打坐修炼', heal: '静养疗伤', work: '劳作谋生', comprehend: '参悟功法', law: '感悟法则', train: '研习技艺', travel: '赶路' };
/** 一步玩家结算 */
function tickPlayer(g: GameState, dt: number) {
  const p = g.player, a = p.activity, s = calcStats(g);
  let regen = 0.05, heal = 0.12;
  switch (a.kind) {
    case 'cultivate': doCultivate(g, dt); regen = 0.2; break;
    case 'heal': heal = 1.2; regen = 0.4; break;
    case 'work': { const wage = Math.max(1, wealthAt(Math.max(1, p.realm)) * 0.012) * (p.flags.haggle ? 1.2 : 1); addLingshi(g, wage * dt); p.mood = clamp(p.mood - 0.01 * dt, 0, 100); bump(g, 'workDays', dt); break; }
    case 'comprehend': doComprehendTech(g, a.tech, dt); if ((p.techs[a.tech]?.lv ?? 4) >= 4) p.activity = { kind: 'cultivate' }; break;
    case 'law': doComprehendLaw(g, a.law, dt); break;
    case 'train': doTrainPath(g, a.path, dt); break;
    case 'travel': {
      a.left -= dt;
      if (a.left <= 0) { p.loc = a.to; p.activity = { kind: 'idle' }; arriveAt(g); const r = REGION[a.to]; if (!p.discovered.includes(a.to)) { p.discovered.push(a.to); log(g, `初次抵达${r.name}。${r.desc}`, 'info'); } else log(g, `抵达${r.name}。`, 'info'); for (const l of r.links) { const o = REGION[l.to]; if (o && !o.hidden && !p.flags['seen_' + o.id]) p.flags['seen_' + o.id] = 1; } bump(g, 'travels'); }
      break;
    }
  }
  if (p.physique === 'jianti') heal *= 1.5; if (hasPerk(p, 'body', 0)) heal *= 1.5; if (hasLawPerk(p, 'life', 0)) heal *= 2;
  p.injury = Math.max(0, p.injury - heal * dt);
  p.hp = Math.min(s.hp, p.hp + s.hp * regen * dt * (1 - p.injury / 150)); p.mp = Math.min(s.mp, p.mp + s.mp * regen * 1.5 * dt);
  p.toxin = Math.max(0, p.toxin - 0.04 * dt);
  p.demon = Math.max(0, p.demon - 0.006 * dt * (hasPerk(p, 'buddha', 0) ? 1.5 : 1) * (p.mood > 60 ? 1.3 : 1));
  p.mood += (55 - p.mood) * Math.min(1, 0.002 * dt);
  if (p.buffs.length) p.buffs = p.buffs.filter(b => b.until > g.day);
  // 心魔失控（吞灵魔体更甚）
  if (p.demon >= 80 && chance(g, Math.min(0.5, 0.002 * dt))) { p.injury = clamp(p.injury + 15, 0, 100); p.xp = Math.round(p.xp * 0.95); p.mood = clamp(p.mood - 10, 0, 100); log(g, '心魔反噬，你险些走火入魔。', 'bad'); }
}
/** 寿元检查与预警 */
function checkLife(g: GameState): boolean {
  const p = g.player; if (p.mode === 'sandbox' && yearsLeft(g) > 0) return false;
  const left = yearsLeft(g);
  if (left <= 0) { if (p.mode === 'sandbox') { p.lifeBonus += 50; return false; } pushPrompt(g, { t: 'death', cause: '寿元耗尽，坐化于' + (REGION[p.loc]?.name ?? '天地之间') }); return true; }
  for (const y of [1, 3, CFG.life.warnYears]) if (left <= y && (p.flags.lifeWarn ?? 99) > y) { p.flags.lifeWarn = y; pushPrompt(g, { t: 'result', title: '大限将至', text: `你感到生机正在流逝——寿元只剩不到 ${y} 年。突破境界、延寿丹药或特殊传承，是仅有的出路。`, lines: [], tone: 'bad' }); return true; }
  if (left > CFG.life.warnYears * 1.5 && p.flags.lifeWarn) delete p.flags.lifeWarn;
  return false;
}
/** 因果到期 */
function checkKarma(g: GameState): boolean {
  const p = g.player; if (!p.later.length) return false;
  const due = p.later.filter(x => x.day <= g.day); if (!due.length) return false;
  p.later = p.later.filter(x => x.day > g.day);
  let fired = false;
  for (const d of due) { if (fired) { d.day = g.day + 30; p.later.push(d); continue; } fired = fireEvent(g, d.event, { region: p.loc, npc: d.npc }); }
  return fired;
}
/** 按当前行动抽取随机事件 */
const WE_KINDS = ['beast_tide', 'demon_invasion', 'world_war', 'secret', 'qi_revive', 'qi_drought'];
function rollEvents(g: GameState, dt: number): boolean {
  const p = g.player, reg = REGION[p.loc], fq = [0.5, 1, 1.7][g.settings.eventFreq ?? 1], k = (rate: number) => chance(g, 1 - Math.pow(1 - rate * fq, dt));
  if (p.activity.kind === 'travel') {
    const dest = REGION[p.activity.to], danger = Math.max(reg?.danger ?? 0, dest?.danger ?? 0);
    if (k(0.035)) { if (chance(g, 0.35) && danger > 0) { startBattle(g, { kind: 'beast', lv: danger + (chance(g, 0.3) ? 1 : -1) }, { title: '路遇妖兽', region: dest?.beasts?.length ? dest.id : p.loc }); return true; } return triggerEvent(g, 'travel'); }
    return false;
  }
  // 世界事件波及：给事件条件用的标记（we_*），并有小概率卷入其中
  const w = reg?.world ?? 0; let wf = false;
  for (const kind of WE_KINDS) { const on = g.world.events.some(e => e.kind === kind && e.until > g.day && (e.region ? REGION[e.region]?.world === w : (e.world ?? w) === w)); if (on) { p.flags['we_' + kind] = 1; wf = true; } else delete p.flags['we_' + kind]; }
  if (wf && k(0.0015) && triggerEvent(g, 'world')) return true;
  if (p.activity.kind === 'cultivate' || p.activity.kind === 'comprehend' || p.activity.kind === 'law') { if (k(0.0028)) return triggerEvent(g, p.caves.some(c => c.region === p.loc) && chance(g, 0.35) ? 'cave' : 'cultivate'); return false; }
  if (p.sect && reg?.sect === p.sect.id && k(0.003)) return triggerEvent(g, 'sect');
  if (reg && (reg.type === 'city' || reg.type === 'town') && k(0.003)) return triggerEvent(g, 'city');
  return false;
}
/** 推进时间，遇到需要玩家处理的事项即停。返回实际推进的天数。fast=true 时使用更大步长（闭关/跳过）。 */
/** 推进时间后的钩子（「系统」主动提醒等独立模块在此注册，避免循环依赖） */
export const afterAdvance: ((g: GameState) => void)[] = [];
export function advance(g: GameState, days: number, fast = false): number {
  if (g.over || g.prompts.length) return 0;
  let done = 0; const p = g.player;
  // 步长：普通 1 天；快进时让总步数不超过约 240 步，但不超过 30 天（赶路不放大，以免错过抵达）
  const big = fast && p.activity.kind !== 'travel' ? clamp(Math.floor(days / 240), 1, 3600) : 1;
  while (done < days) {
    let dt = Math.min(big, days - done);
    if (p.activity.kind === 'travel') dt = Math.min(dt, Math.max(0.01, p.activity.left));
    const wasFull = xpFull(p), news0 = g.world.news.length;
    g.day += dt; done += dt; g.hour = (g.hour + 5) % 12;
    tickPlayer(g, dt);
    tickRelations(g, dt); tickSect(g, dt); tickCaves(g, dt);
    tickWorld(g, dt);
    clampVitals(g);
    if (p.flags._pendingDays) delete p.flags._pendingDays;
    if (checkLife(g) || checkKarma(g) || rollEvents(g, dt)) break;
    if (g.prompts.length) break;
    // 闭关时修为圆满即出关；设置了「重大事件暂停」时遇到大事暂停
    if (!wasFull && xpFull(p) && p.activity.kind === 'cultivate') { log(g, '修为已至圆满，可以尝试突破。', 'good'); if (fast) break; }
    if (g.settings.pauseOnNews && g.world.news.slice(news0).some(n => n.major)) { g.settings.speed = 0; break; }
  }
  g.day = Math.round(g.day * 100) / 100;
  if (done > 0) for (const h of afterAdvance) h(g);
  return done;
}
/** 进行一个耗时若干天的行动（探索、炼丹等）：直接推进，不被随机事件打断的部分由调用方处理 */
export function spendDays(g: GameState, days: number) { if (days <= 0) return; const keep = g.player.activity; if (keep.kind !== 'travel') g.player.activity = { kind: 'idle' }; const p0 = g.prompts; g.prompts = []; advanceQuiet(g, days); g.prompts = [...p0, ...g.prompts]; if (g.player.activity.kind === 'idle') g.player.activity = keep; }
function advanceQuiet(g: GameState, days: number) { const p = g.player; g.day += days; g.hour = (g.hour + 3) % 12; tickPlayer(g, days); tickRelations(g, days); tickSect(g, days); tickCaves(g, days); tickWorld(g, days); clampVitals(g); checkLife(g); void p; }
/** 距离某件事还要多久的文字 */
export const eta = (days: number) => (Number.isFinite(days) ? durStr(Math.ceil(days)) : '遥遥无期');
export { DAYS_YEAR, REALMS, WORLDS };
