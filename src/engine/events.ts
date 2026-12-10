// 随机事件：按场合与条件抽取、选项结算。事件内容在 data/events。
import type { GameState, EventDef, EventCond, EventWhen, EventCtx, EventChoice, EventOutcome, NPC } from '../core/types';
import { wpick, pick, clamp, chance } from '../core/rng';
import { EVENTS, EVENT } from '../data/events';
import { REGION } from '../data/regions';
import { powerAtLv, lvOf } from '../data/realms';
import { lawTotal, pathLv } from '../data/traits';
import { playerPower, ageOfPlayer, hasLawPerk, bump } from './player';
import { pushPrompt, closePrompt, report, log } from './state';
import { siteById, kindOf } from './sites';
import { envOf } from './env';

/** 记录已触发过的事件（百科 / 探索进度） */
export function seenEvent(g: GameState, id: string) { const p = g.player as GameState['player'] & { evSeen?: string[] }; p.evSeen ??= []; if (!p.evSeen.includes(id)) p.evSeen.push(id); }
import { applyEffects, fill } from './effects';
import { npcsAt, spawnNpc } from './world';
import { relOf } from './relations';

export function condOk(g: GameState, c: EventCond | undefined, ctx: EventCtx): boolean {
  if (!c) return true;
  const p = g.player, reg = REGION[ctx.region];
  if (c.realmMin !== undefined && p.realm < c.realmMin) return false;
  if (c.realmMax !== undefined && p.realm > c.realmMax) return false;
  if (c.regionTypes && (!reg || !c.regionTypes.includes(reg.type))) return false;
  if (c.worlds && (!reg || !c.worlds.includes(reg.world))) return false;
  if (c.flag && !p.flags[c.flag]) return false;
  if (c.noFlag && p.flags[c.noFlag]) return false;
  if (c.inSect && !p.sect) return false;
  if (c.noSect && p.sect) return false;
  if (c.align) { const a = p.sect ? g.world.sects[p.sect.id]?.align : p.karma < -30 ? 'demonic' : p.karma > 30 ? 'righteous' : 'neutral'; if (a !== c.align) return false; }
  if (c.karmaMin !== undefined && p.karma < c.karmaMin) return false;
  if (c.karmaMax !== undefined && p.karma > c.karmaMax) return false;
  if (c.luckMin !== undefined && p.attrs.luck < c.luckMin) return false;
  if (c.lingshiMin !== undefined && p.lingshi < c.lingshiMin) return false;
  if (c.hasItem && !(p.inv[c.hasItem] > 0)) return false;
  if (c.path && pathLv(p.paths[c.path]) < 1) return false;
  if (c.ageMin !== undefined && ageOfPlayer(g) < c.ageMin) return false;
  if (c.lawMin !== undefined && lawTotal(p.laws) < c.lawMin) return false;
  if (c.mode && !c.mode.includes(p.mode)) return false;
  if (c.demonMin !== undefined && p.demon < c.demonMin) return false;
  if (c.needNpc && ctx.npc === undefined) return false;
  if (c.siteTags) { const s = ctx.site ? siteById(g, ctx.site) : undefined; if (!s) return false; const tags = kindOf(g, s).tags; if (!c.siteTags.some(t => tags.includes(t))) return false; }
  if (c.seasons || c.sky || c.night !== undefined || c.bloodMoon || c.qiTide) {
    const e = envOf(g, ctx.region);
    if (c.seasons && !c.seasons.includes(e.season)) return false;
    if (c.sky && !c.sky.includes(e.sky)) return false;
    if (c.night !== undefined && e.night !== c.night) return false;
    if (c.bloodMoon && !e.bloodMoon) return false;
    if (c.qiTide && !e.qiTide) return false;
  }
  if (c.fameMin !== undefined && p.rep.fame < c.fameMin) return false;
  if (c.demonicMin !== undefined && p.rep.demonic < c.demonicMin) return false;
  if (c.roots && !p.roots.some(r => c.roots!.includes(r.elem))) return false;
  if (c.favorMin !== undefined || c.favorMax !== undefined) { const f = ctx.npc !== undefined ? p.rel[ctx.npc]?.favor ?? 0 : 0; if (c.favorMin !== undefined && f < c.favorMin) return false; if (c.favorMax !== undefined && f > c.favorMax) return false; }
  return true;
}
function chooseNpc(g: GameState, e: EventDef, region: string): number | undefined {
  const p = g.player, here = npcsAt(g, region);
  const fresh = () => spawnNpc(g, { region, realm: clamp(p.realm + (e.npcRealmOff ?? 0), 0, 27) }).id;
  switch (e.npc) {
    case 'new': return fresh();
    case 'local': { const pool = here.filter(n => Math.abs(n.realm - p.realm - (e.npcRealmOff ?? 0)) <= 2); return pool.length ? pick(g, pool).id : fresh(); }
    case 'enemy': { const pool = Object.keys(p.rel).map(Number).filter(id => g.world.npcs[id]?.alive && p.rel[id].grudge >= 20); return pool.length ? pick(g, pool) : undefined; }
    case 'friend': { const pool = Object.keys(p.rel).map(Number).filter(id => g.world.npcs[id]?.alive && p.rel[id].favor >= 30); return pool.length ? pick(g, pool) : undefined; }
  }
  return undefined;
}
/** 尝试在某场合触发一个随机事件；成功则进入弹窗队列 */
export function triggerEvent(g: GameState, when: EventWhen, region = g.player.loc, site?: string): boolean {
  const p = g.player, base: EventCtx = site ? { region, site } : { region };
  const pool = EVENTS.filter(e => e.when.includes(when) && when !== 'karma' && !(e.once && p.flags['ev_' + e.id]) && (p.eventCd[e.id] ?? -1e9) <= g.day && condOk(g, e.cond, base));
  if (!pool.length) return false;
  for (let tries = 0; tries < 4; tries++) {
    // 与所在地点相符的事件更常见
    const e = wpick(g, pool, x => x.w * (x.cond?.siteTags ? 3 : 1));
    const ctx: EventCtx = site ? { region, site } : { region }; if (e.npc) { ctx.npc = chooseNpc(g, e, region); if (ctx.npc === undefined) continue; relOf(g, ctx.npc); }
    return fireEvent(g, e.id, ctx);
  }
  return false;
}
/** 直接触发指定事件（因果、连锁） */
export function fireEvent(g: GameState, id: string, ctx: EventCtx): boolean {
  const e = EVENT[id], p = g.player; if (!e) return false;
  if (e.npc && ctx.npc === undefined) { ctx.npc = chooseNpc(g, e, ctx.region); if (ctx.npc === undefined) return false; }
  if (ctx.npc !== undefined && !g.world.npcs[ctx.npc]?.alive && e.when.includes('karma')) return false;
  p.eventCd[id] = g.day + (e.cd ?? 720); if (e.once) p.flags['ev_' + id] = 1;
  bump(g, 'events'); seenEvent(g, id);
  // 普通见闻：不打断，自动按第一个可选项结算并记入见闻
  if (e.tier === 'log') {
    const c = e.choices.find(x => condOk(g, x.req, ctx)); if (!c) return false;
    const o = wpick(g, c.outcomes, x => outcomeWeight(g, x, ctx));
    const lines = applyEffects(g, o.effects, ctx);
    log(g, `【${e.title}】${fill(g, o.text, ctx)}${lines.length ? `（${lines.join('，')}）` : ''}`, 'info');
    return !!g.prompts.length;
  }
  pushPrompt(g, { t: 'event', id, ctx });
  return true;
}
/** 某选项各结果的实际权重 */
function outcomeWeight(g: GameState, o: EventOutcome, ctx: EventCtx): number {
  const p = g.player, b = o.bias; if (!b) return o.w;
  let k = 1;
  for (const a of ['luck', 'heart', 'wu', 'soul', 'bone'] as const) if (b[a]) k += b[a]! * (p.attrs[a] - 50);
  if (b.power) { const ref = powerAtLv(Math.max(lvOf(p.realm, p.stage), REGION[ctx.region]?.danger ?? 0)); k += b.power * clamp(playerPower(g) / Math.max(1, ref) - 1, -1, 2); }
  if (b.karma) k += b.karma * clamp(p.karma, -100, 100) / 50;
  if (b.favor && ctx.npc !== undefined) k += b.favor * (p.rel[ctx.npc]?.favor ?? 0) / 50;
  return Math.max(o.w * 0.05, o.w * k);
}
/** 选项成功率提示（因果法则第一层可见） */
export function choiceOdds(g: GameState, c: EventChoice, ctx: EventCtx): number | null {
  if (!hasLawPerk(g.player, 'karma', 0)) return null;
  let good = 0, all = 0;
  for (const o of c.outcomes) { const w = outcomeWeight(g, o, ctx); all += w; if (!o.effects.some(e => (e.t === 'injury' && e.n > 0) || e.t === 'death' || (e.t === 'life' && e.years < 0) || (e.t === 'hp' && e.pct < 0) || (e.t === 'battle'))) good += w; }
  return all ? good / all : null;
}
export const choiceVisible = (g: GameState, c: EventChoice, ctx: EventCtx) => condOk(g, c.req, ctx);
/** 玩家做出选择 */
export function chooseEvent(g: GameState, pid: number, idx: number) {
  const pr = g.prompts.find(x => x.pid === pid); if (!pr || pr.t !== 'event') return;
  const e = EVENT[pr.id], c = e?.choices[idx]; if (!e || !c || !condOk(g, c.req, pr.ctx)) return;
  closePrompt(g, pid);
  const o = wpick(g, c.outcomes, x => outcomeWeight(g, x, pr.ctx));
  const before = g.prompts.length;
  const lines = applyEffects(g, o.effects, pr.ctx);
  const bad = o.effects.some(x => (x.t === 'injury' && x.n > 0) || (x.t === 'life' && x.years < 0) || x.t === 'death'), good = o.effects.some(x => ['loot', 'tech', 'equip', 'insight', 'xp'].includes(x.t) || (x.t === 'lingshi' && x.n > 0));
  // 结果说明排在本次效果产生的新弹窗（如战斗）之前
  const added = g.prompts.splice(before);
  report(g, e.title, fill(g, o.text, pr.ctx), lines, bad ? 'bad' : good ? 'good' : 'info', e.art);
  g.prompts.push(...added);
  void chance;
}
export function eventView(g: GameState, id: string, ctx: EventCtx): { def: EventDef; text: string; npc?: NPC; choices: { idx: number; text: string; hint?: string; odds: number | null }[] } | null {
  const def = EVENT[id]; if (!def) return null;
  return { def, text: fill(g, def.text, ctx), npc: ctx.npc !== undefined ? g.world.npcs[ctx.npc] : undefined, choices: def.choices.map((c, idx) => ({ c, idx })).filter(x => choiceVisible(g, x.c, ctx)).map(x => ({ idx: x.idx, text: fill(g, x.c.text, ctx), hint: x.c.hint, odds: choiceOdds(g, x.c, ctx) })) };
}
