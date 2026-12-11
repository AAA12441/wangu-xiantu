// GoalPlanner：根据玩家目标给出短期 / 中期 / 长期目标、完成进度、下一阶段条件与推荐顺序；
// 并支持「从当前境界到某境界」的路线规划（问答用）。
import type { GameState } from '../../core/types';
import { REGION, regionsOf } from '../../data/regions';
import { REALMS, WORLDS, MAX_REALM, realmName, lvOf, wealthAt } from '../../data/realms';
import { ITEM, EQUIP } from '../../data/items';
import { pathLv, lawTotal } from '../../data/traits';
import { equippedList } from '../player';
import { foundCost } from '../sect';
import { eta } from '../time';
import { fmt } from '../../core/fmt';
import { analyzePlayer, type PlayerView } from './analyze';
import { recommend, type SysAction } from './rank';
import { sysOf, GOAL, type SysGoal } from './state';
import { psites, regionMap, siteKnown } from '../sites';

export interface PlanStep { title: string; progress: number; detail: string; need: string[] }
export interface Plan { goal: SysGoal; goalName: string; short: PlanStep; mid: PlanStep; long: PlanStep; order: SysAction[] }

/** 估算从当前到目标大境界所需的修炼天数（按当前效率；仅作参考） */
export function daysToRealm(g: GameState, P: PlayerView, target: number): number {
  const p = g.player; let d = P.full ? 0 : P.daysToFull;
  for (let r = p.realm; r < target; r++) for (let s = r === p.realm ? p.stage + 1 : 0; s < REALMS[r].stages; s++) d += REALMS[r].needDays * (1 + 0.25 * s) / Math.max(0.05, P.rate);
  return d;
}

function majorNeeds(g: GameState, P: PlayerView, to: number): string[] {
  const p = g.player, need: string[] = [], r = REALMS[to]; if (!r) return need;
  const pill = Object.values(ITEM).find(i => i.breakRealm === to);
  if (pill) need.push(`${pill.name}（成功率 +${Math.round((pill.breakPct ?? 0) * 100)}%）${(p.inv[pill.id] ?? 0) > 0 ? '✓已备' : ''}`);
  if (to >= 4) need.push(`瓶颈感悟 ≥60%（当前 ${Math.floor(p.insight)}%）`);
  if (r.lawReq) need.push(`法则感悟 ${r.lawReq} 层（当前 ${lawTotal(p.laws)}）`);
  if (r.trib) need.push('天劫：备防御法宝、渡劫丹与疗伤丹');
  const w = WORLDS[REGION[p.loc]?.world ?? 0]; if (to > w.capRealm) need.push(`需前往更高层世界（${w.name}上限${REALMS[w.capRealm].name}）`);
  if (to === 4 && !p.mainTech) need.push('一门修仙功法');
  if (P.injury > 0) need.push(`治好伤势（${Math.round(P.injury)}）`);
  if (P.demon >= 20) need.push(`压制心魔（${Math.round(P.demon)}）`);
  return need;
}

export function makePlan(g: GameState, goal?: SysGoal): Plan {
  const s = sysOf(g), gl = goal ?? s.goal, p = g.player, P = analyzePlayer(g), w = WORLDS[REGION[p.loc]?.world ?? 0];
  const nextMajor = Math.min(MAX_REALM, p.realm + 1);
  const short: PlanStep = P.full
    ? { title: P.bi.can ? `突破至${P.bi.major ? REALMS[P.bi.toRealm].name : realmName(p.realm, p.stage + 1)}` : '扫清突破障碍', progress: 1, detail: P.bi.can ? `成功率约 ${Math.round(P.biPill.chance * 100)}%` : P.bi.blockers.join('；'), need: P.bi.can ? [] : P.bi.blockers }
    : { title: `${P.realmText} → 修为圆满`, progress: P.xpPct, detail: `按当前效率约需 ${eta(P.daysToFull)}`, need: P.injury >= 15 ? ['先治伤'] : [] };
  const midP = (p.stage + P.xpPct) / Math.max(1, REALMS[p.realm].stages);
  const mid: PlanStep = { title: `晋升${REALMS[nextMajor].name}`, progress: P.maxed ? 1 : midP, detail: P.maxed ? '已至巅峰' : `修炼约需 ${eta(daysToRealm(g, P, nextMajor))}（不含突破与历练）`, need: majorNeeds(g, P, nextMajor) };
  let long: PlanStep;
  switch (gl) {
    case 'sword': { const lv = pathLv(p.paths.sword); long = { title: '剑道大成（剑道 9 级）', progress: lv / 9, detail: `剑道 ${lv} 级；剑修需剑类功法、剑器与大量斗法`, need: ['剑道功法', '剑类武器', '斗法台 / 悬赏历练'] }; break; }
    case 'alchemy': { const lv = pathLv(p.paths.alchemy); long = { title: '炼丹宗师（丹道 9 级）', progress: lv / 9, detail: `丹道 ${lv} 级，已知丹方 ${p.recipes.length} 张`, need: ['丹方', '灵药（采集 / 灵田）', '丹炉（洞府丹房）'] }; break; }
    case 'wealth': { const goalN = wealthAt(Math.max(4, p.realm)) * 20; long = { title: `积累 ${fmt(goalN)} 灵石`, progress: Math.min(1, p.lingshi / goalN), detail: `现有 ${fmt(p.lingshi)} 灵石`, need: ['出售材料、低买高卖', '悬赏与宗门任务', '炼丹 / 炼器出售'] }; break; }
    case 'sect': { const c = foundCost(g); long = { title: '开宗立派', progress: p.ownSect ? 1 : Math.min(1, (p.realm >= 6 ? 0.5 : p.realm / 12) + Math.min(0.5, p.lingshi / c / 2)), detail: p.ownSect ? '已创立宗门' : `需金丹以上，灵石 ${fmt(c)}（现有 ${fmt(p.lingshi)}）`, need: p.ownSect ? ['扩建、招募、外交'] : ['金丹境界', `${fmt(c)} 灵石`, '一定声望'] }; break; }
    case 'explore': { const all = regionsOf(w.id).filter(r => !r.hidden || p.discovered.includes(r.id)), seen = all.filter(r => p.discovered.includes(r.id)).length; const m = regionMap(g, p.loc), ps = psites(g), here = m ? m.sites.filter(x => siteKnown(g, x)) : []; long = { title: `走遍${w.name}`, progress: all.length ? seen / all.length : 0, detail: `已到 ${seen}/${all.length} 处地区；本地区到访 ${here.filter(x => ps.visited.includes(x.id)).length}/${here.length} 个地点`, need: ['提升神识以发现隐藏地点', '御剑 / 飞舟提升行速'] }; break; }
    case 'treasure': { const eq = equippedList(p), best = Math.max(0, ...p.gear.map(e => EQUIP[e.def]?.grade ?? 0)); long = { title: '收集高阶法宝', progress: Math.min(1, best / Math.max(1, P.wantGrade + 1)), detail: `最高品阶装备 ${best} 阶，已装备 ${eq.length} 件`, need: ['秘境与首领掉落', '拍卖会', '炼器'] }; break; }
    case 'longevity': long = { title: '延年益寿', progress: P.lifeRatio, detail: `寿元上限 ${Math.round(P.lifeMax)} 年，剩余约 ${Math.floor(P.life)} 年`, need: ['突破大境界（增寿最多）', '延寿丹（每种限服 3 枚）', '寿桃等天材地宝'] }; break;
    case 'ascend': long = { title: '飞升成仙', progress: Math.min(1, p.realm / 13), detail: `需渡劫圆满，于灵界飞升台迎接仙劫；当前${P.realmText}`, need: ['法则感悟', '跨界前往灵界', '渡劫准备'] }; break;
    default: { const target = Math.max(nextMajor, Math.min(w.capRealm, MAX_REALM)); long = { title: `修至${REALMS[target].name}（${w.name}之巅）`, progress: Math.min(1, lvOf(p.realm, p.stage) / Math.max(1, lvOf(target, 0))), detail: `按当前效率修炼约需 ${eta(daysToRealm(g, P, target))}（不含历练与突破）`, need: majorNeeds(g, P, target).slice(0, 3) }; }
  }
  return { goal: gl, goalName: GOAL[gl].name, short, mid, long, order: recommend(g, 5, gl) };
}

/** 从当前境界规划到目标大境界：分段列出每个大境界的要点 */
export function routeTo(g: GameState, target: number): string[] {
  const P = analyzePlayer(g), p = g.player, out: string[] = [];
  if (target <= p.realm) return [`宿主已处于${P.realmText}，已达到或超过${REALMS[target].name}。`];
  for (let r = p.realm + 1; r <= Math.min(target, MAX_REALM); r++) {
    const need = majorNeeds(g, P, r).filter(x => !x.startsWith('治好') && !x.startsWith('压制'));
    out.push(`${REALMS[r].name}：寿元上限 ${REALMS[r].life} 年。${need.join('；')}`);
  }
  out.push(`按当前修炼效率 ×${P.rate.toFixed(2)}，单纯修炼约需 ${eta(daysToRealm(g, P, target))}；换更合适的功法、去灵气更浓之地可缩短。`);
  return out;
}
