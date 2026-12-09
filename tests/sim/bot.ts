// 无界面自动玩家：用于长时间模拟、数值验证与回归测试。策略尽量像一个普通玩家：
// 修炼 → 圆满就突破（带丹药）→ 缺功法就去坊市买 → 能拜宗门就拜 → 感悟不足去探索 → 受伤静养 → 弹窗按「稳妥」处理。
import type { GameState } from '../../src/core/types';
import { newGame } from '../../src/engine/state';
import { rollCharacter } from '../../src/engine/player';
import { advance } from '../../src/engine/time';
import { closePrompt } from '../../src/engine/state';
import { chooseEvent, eventView } from '../../src/engine/events';
import { finishBattle } from '../../src/engine/encounter';
import { simulateBattle, estimateWinRate, createBattle, battleStep } from '../../src/engine/combat';
import { tribInit, tribOptions, tribWave, tribFinish, attemptBreakthrough, breakInfo, xpFull } from '../../src/engine/cultivate';
import { resolveDeath, reincarnate } from '../../src/engine/death';
import { setActivity, explore, shopTechs, buyTech, hasMarket, travelTo, ascendTo, shopEquips, buyEquip } from '../../src/engine/actions';
import { equip } from '../../src/engine/player';
import { EQUIP } from '../../src/data/items';
import { skillSlots } from '../../src/engine/cultivate';
import { canJoin, joinSect } from '../../src/engine/sect';
import { calcStats } from '../../src/engine/player';
import { REGION } from '../../src/data/regions';
import { SECT } from '../../src/data/sects';
import { TECH } from '../../src/data/techniques';
import type { Mode } from '../../src/core/types';

export let DEBUG = false; export const setDebug = (v: boolean) => { DEBUG = v; };
export interface BotStats { deaths: number; lives: number; battles: number; wins: number; tribs: number; tribOk: number; breaks: number; breakOk: number; events: number; maxRealm: number; fled?: number; over?: string; causes?: string[]; realmAt: Record<number, number> }
export function makeGame(seed: number, mode: Mode = 'standard', background = 'farmer'): GameState {
  const r = { rng: seed }; const rolled = rollCharacter(r, (seed % 2) as 0 | 1);
  return newGame(seed, { name: '测试' + seed, sex: (seed % 2) as 0 | 1, background, mode, rolled });
}
export function resolvePrompts(g: GameState, st: BotStats, rebirth = true): boolean {
  for (let guard = 0; guard < 40 && g.prompts.length; guard++) {
    const p = g.prompts[0];
    switch (p.t) {
      case 'event': { st.events++; const v = eventView(g, p.id, p.ctx); if (!v || !v.choices.length) { closePrompt(g, p.pid); break; } const best = v.choices.slice().sort((a, b) => (b.odds ?? 0.7) - (a.odds ?? 0.7))[0]; chooseEvent(g, p.pid, best.idx); break; }
      case 'battle': { st.battles++; const seed = (g.rng ^ p.pid) >>> 0; let r;
        // 像玩家一样先看胜率：胜算太低就逃
        if (p.setup.canFlee && p.setup.lethal && estimateWinRate(p.setup, seed, 10) < 0.35) { const b = createBattle(p.setup, seed); for (let i = 0; i < 400 && !b.over; i++) battleStep(b, { type: 'flee' } as never); r = b.over ?? simulateBattle(p.setup, seed); if (r.outcome === 'flee') st.fled = (st.fled ?? 0) + 1; }
        else r = simulateBattle(p.setup, seed); if (r.outcome === 'win') st.wins++; if (DEBUG) { const pl = g.player, f = p.setup.enemies[0]; console.log('battle', p.setup.title, 'plv', pl.realm, pl.stage, 'foe lv', f.lv, (p.setup as any).rank, 'n', p.setup.enemies.length, 'hp', Math.round(pl.hp), '/', calcStats(g).hp, 'inj', pl.injury, '=>', r.outcome, r.turns); } finishBattle(g, p.pid, r); break; }
      case 'trib': { st.tribs++; const run = tribInit(g, p.trib, p.toRealm); closePrompt(g, p.pid); for (let i = 0; i < 20 && !run.over; i++) { const o = tribOptions(g, run).filter(x => x.ok); const pick = o.find(x => x.id === 'heart') ?? o.find(x => x.id === 'treasure') ?? o.find(x => x.id === 'art') ?? o.find(x => x.id === 'pill') ?? o[0]; tribWave(g, run, pick.id); } if (run.over === 'ok') st.tribOk++; tribFinish(g, run); break; }
      case 'breakthrough': if (p.ok) st.breakOk++; closePrompt(g, p.pid); break;
      case 'death': { st.deaths++; (st.causes ??= []).push(p.cause + '@' + Math.floor(g.day / 360) + 'y/r' + g.player.realm); const plan = resolveDeath(g, p.cause); closePrompt(g, p.pid); if (plan.kind === 'reincarnate') { if (!rebirth) { st.over = p.cause; return false; } g.prompts = []; reincarnate(g, { name: '转世' + st.lives, sex: 0, background: 'farmer', mode: g.player.mode, rolled: rollCharacter(g, 0) }, p.cause); st.lives++; } if (plan.kind === 'over') { st.over = p.cause; return false; } break; }
      case 'ascend': ascendTo(g, p.toWorld); closePrompt(g, p.pid); break;
      default: closePrompt(g, p.pid);
    }
  }
  return !g.over;
}
/** 广度优先寻路（含传送门），返回下一跳 */
function nextHop(from: string, goal: (id: string) => boolean): string | null {
  const prev: Record<string, string> = { [from]: '' }, q = [from];
  while (q.length) { const c = q.shift()!; if (goal(c) && c !== from) { let x = c; while (prev[x] !== from) x = prev[x]; return x; }
    const r = REGION[c]; for (const n of [...r.links.map(l => l.to), ...(r.portalTo ? [r.portalTo] : [])]) if (REGION[n] && !(n in prev)) { prev[n] = c; q.push(n); } }
  return null;
}
/** 逛坊市：每月一次，买得起就换更好的装备与攻击功法（留三成灵石备用） */
function shop(g: GameState) {
  const p = g.player, month = Math.floor(g.day / 30); if (!hasMarket(g) || p.flags.bot_shop === month) return; p.flags.bot_shop = month;
  const budget = () => p.lingshi * 0.7;
  if (p.skillBar.length < skillSlots(p)) { const t = shopTechs(g).filter(x => TECH[x.id].skill && x.price <= budget() && p.realm >= TECH[x.id].reqRealm).sort((a, b) => TECH[b.id].grade - TECH[a.id].grade)[0]; if (t) buyTech(g, t.id); }
  for (const it of shopEquips(g).sort((a, b) => EQUIP[b.def].grade - EQUIP[a.def].grade)) {
    const d = EQUIP[it.def]; if (p.realm < d.reqRealm || it.price > budget()) continue;
    const cur = p.gear.find(e => e.uid === p.equipped[d.slot]); if (cur && EQUIP[cur.def].grade * 3 + cur.q >= d.grade * 3 + it.q) continue;
    if (buyEquip(g, it.key).ok) equip(g, p.gear[p.gear.length - 1].uid);
  }
}
/** 让机器人玩 years 年 */
export function play(g: GameState, years: number, rebirth = true): BotStats {
  const st: BotStats = { deaths: 0, lives: 1, battles: 0, wins: 0, tribs: 0, tribOk: 0, breaks: 0, breakOk: 0, events: 0, maxRealm: 0, realmAt: {} };
  const end = g.day + years * 360;
  while (g.day < end && !g.over) {
    if (!resolvePrompts(g, st, rebirth)) break;
    const p = g.player, s = calcStats(g);
    st.maxRealm = Math.max(st.maxRealm, p.realm); const yr = Math.floor((g.day) / 360); if (!(p.realm in st.realmAt)) st.realmAt[p.realm] = yr;
    if (p.activity.kind === 'travel') { advance(g, 5); continue; }
    // 受伤：静养
    if (p.injury >= 40 || p.hp < s.hp * 0.35) { setActivity(g, { kind: 'heal' }); advance(g, 15, true); continue; }
    shop(g);
    // 功法：炼体后需要主修功法
    if (p.realm >= 3 && !p.mainTech) {
      if (hasMarket(g)) { const t = shopTechs(g).filter(x => TECH[x.id].kind === 'main' && x.price <= p.lingshi).sort((a, b) => TECH[b.id].grade - TECH[a.id].grade)[0]; if (t) { buyTech(g, t.id); continue; } }
      if (!hasMarket(g)) { const hop = nextHop(p.loc, id => !!REGION[id].feats.includes('market') && REGION[id].world === REGION[p.loc].world); if (hop && travelTo(g, hop).ok) continue; }
      setActivity(g, { kind: 'work' }); advance(g, 30, true); continue;
    }
    // 宗门：能拜就拜（需到山门）
    if (!p.sect && !p.ownSect && p.realm >= 3 && p.realm <= 6 && !p.flags.bot_nosect) {
      const s0 = Object.values(SECT).find(x => REGION[x.home]?.world === REGION[p.loc]?.world && !canJoin(g, x.id));
      if (s0) { if (p.loc === s0.home) { joinSect(g, s0.id); } else if (!travelTo(g, s0.home).ok) p.flags.bot_nosect = 1; continue; } else p.flags.bot_nosect = 1;
    }
    if (xpFull(p)) {
      const bi = breakInfo(g, []);
      if (bi.can && (!bi.major || p.realm < 3 || p.insight >= 50 || bi.chance >= 0.5)) { st.breaks++; attemptBreakthrough(g, bi.pills); continue; }
      if (bi.can) { explore(g); continue; }
      // 被世界上限挡住：前往通往上一界的传送门
      if (bi.blockers.some(b => b.includes('世界'))) { const w = REGION[p.loc].world, hop = nextHop(p.loc, id => REGION[id].world === w + 1); if (hop && travelTo(g, hop).ok) continue; }
      setActivity(g, { kind: 'cultivate' }); advance(g, 90, true); continue;
    }
    setActivity(g, { kind: 'cultivate' }); advance(g, 60, true);
  }
  return st;
}
