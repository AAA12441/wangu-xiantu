// 死亡、复生与轮回转世：按游戏模式分别处理。
import type { GameState, Legacy, LawId } from '../core/types';
import { chance, clamp, ri, shuffle } from '../core/rng';
import { REALMS, realmName, WORLDS } from '../data/realms';
import { REGION, WORLD_HUB } from '../data/regions';
import { TALENTS } from '../data/traits';
import { TECH } from '../data/techniques';
import { calcStats, clampVitals, hasPerk, hasLawPerk, createPlayer, type NewPlayerOpts, ageOfPlayer } from './player';
import { log, report } from './state';
import { addHistory, tickWorld } from './world';
import { DAYS_YEAR } from '../core/time';
import { fmt } from '../core/fmt';
import { applyFate } from './fate';

/** 免死机制（体质/道路/法则）。返回描述文字，表示已化解。 */
function cheatDeath(g: GameState, cause: string): string | null {
  const p = g.player, old = cause.includes('寿元');
  if (old) return null;
  const cdOk = (k: string, years: number) => (p.flags[k] ?? -1e12) + years * DAYS_YEAR <= g.day;
  if (hasLawPerk(p, 'samsara', 4) && cdOk('cd_nirvana', 1000)) { p.flags.cd_nirvana = g.day; return '轮回法则运转，你于灰烬中涅槃重生。'; }
  if (hasLawPerk(p, 'life', 2) && cdOk('cd_lifesave', 100)) { p.flags.cd_lifesave = g.day; return '生死法则逆转，死气化为一线生机。'; }
  if (hasPerk(p, 'soul', 3) && cdOk('cd_splitsoul', 10)) { p.flags.cd_splitsoul = g.day; p.lifeBonus -= 5; return '千钧一发之际，你舍弃一缕分魂遁走（寿元 -5 年）。'; }
  return null;
}
export type DeathPlan = { kind: 'saved'; text: string } | { kind: 'revive'; text: string; lines: string[] } | { kind: 'reincarnate'; text: string } | { kind: 'over'; text: string };
/** 处理死亡弹窗：返回接下来该怎么走，由界面展示并（轮回时）进入转世创建。 */
export function resolveDeath(g: GameState, cause: string): DeathPlan {
  const p = g.player, old = cause.includes('寿元'), hub = WORLD_HUB[REGION[p.loc]?.world ?? 0];
  const saved = cheatDeath(g, cause);
  const wake = (injury: number) => { const s = calcStats(g); p.hp = Math.round(s.hp * 0.3); p.mp = Math.round(s.mp * 0.3); p.injury = clamp(injury, 0, 100); p.loc = hub; p.activity = { kind: 'idle' }; if (!p.discovered.includes(hub)) p.discovered.push(hub); g.secret = undefined; clampVitals(g); };
  if (saved) { wake(60); log(g, saved, 'good'); return { kind: 'saved', text: saved }; }
  if (p.mode === 'sandbox') { wake(0); if (old) p.lifeBonus += 100; return { kind: 'revive', text: '沙盒规则：你安然无恙。', lines: old ? ['寿元 +100 年'] : [] }; }
  const lunhui = p.physique === 'lunhui' && !p.flags.lunhuiUsed;
  if (!old && p.mode === 'casual') { wake(45); p.xp = Math.round(p.xp * 0.9); return { kind: 'revive', text: `你在${REGION[hub].name}的医馆中醒来，有人把你从鬼门关拉了回来。`, lines: ['重伤', '修为损失 10%'] }; }
  if (!old && p.mode === 'standard') {
    const lost = Math.round(p.lingshi * 0.3); p.lingshi -= lost; p.xp = Math.round(p.xp * 0.7); p.foundation = clamp(p.foundation - 5, 0, 120); const lines = [`灵石 -${fmt(lost)}`, '修为损失 30%', '道基 -5', '重伤'];
    const ids = shuffle(g, Object.keys(p.inv)).slice(0, Math.ceil(Object.keys(p.inv).length * 0.25)); for (const id of ids) { const n = Math.ceil(p.inv[id] * 0.5); p.inv[id] -= n; if (p.inv[id] <= 0) delete p.inv[id]; } if (ids.length) lines.push(`遗失了 ${ids.length} 种物品的一部分`);
    wake(70); return { kind: 'revive', text: `不知过了多久，你在${REGION[hub].name}醒来。储物袋轻了许多，丹田隐隐作痛。`, lines };
  }
  // 寿尽（休闲/标准也入轮回）、轮回模式、轮回道体 → 转世
  if (old ? p.mode !== 'hardcore' : p.mode === 'samsara' || lunhui) return { kind: 'reincarnate', text: old ? '大限已至。你盘膝而坐，气息渐渐散入天地。魂归何处？——一点真灵不昧，投向轮回。' : '身死道消。然而一点真灵不灭，坠入轮回……' };
  g.over = { cause, day: g.day };
  addHistory(g, { kind: 'death', text: `${p.name}${cause}，享年 ${ageOfPlayer(g)} 岁，终于${realmName(p.realm, p.stage)}。`, major: p.realm >= 4 });
  return { kind: 'over', text: `${p.name}，${cause}。享年 ${ageOfPlayer(g)} 岁，修为止于${realmName(p.realm, p.stage)}。` };
}
/** 计算可带入来世的遗泽 */
export function buildLegacy(g: GameState, cause: string): Legacy {
  const p = g.player, prev = p.legacy;
  const keep = 0.25 + (hasLawPerk(p, 'samsara', 0) ? 0.25 : 0) + (p.physique === 'lunhui' ? 0.25 : 0) + (hasPerk(p, 'buddha', 4) ? 0.15 : 0);
  const laws: Partial<Record<LawId, number>> = {}; for (const k in p.laws) laws[k as LawId] = Math.round((p.laws[k as LawId] ?? 0) * keep);
  const techMemory = Object.keys(p.techs).filter(id => p.techs[id].lv >= 2 && TECH[id]).sort((a, b) => TECH[b].grade - TECH[a].grade).slice(0, 3 + (hasLawPerk(p, 'samsara', 2) ? 3 : 0));
  const talents = [...new Set([...(prev?.talents ?? []), ...p.talents.filter(t => TALENTS.find(x => x.id === t && x.rarity >= 2 && x.rarity <= 4)).slice(0, 1)])].slice(0, 3);
  return { life: (prev?.life ?? 1) + 1, past: [...(prev?.past ?? []), { name: p.name, realm: p.realm, stage: p.stage, died: g.day, cause }], insight: Math.round(Math.min(60, p.realm * 4 * keep / 0.25)), talents, techMemory, laws };
}
/** 转世：世界继续运转若干年后，新角色降生。前世留名于史，旧识仍在。 */
export function reincarnate(g: GameState, opts: NewPlayerOpts, cause: string) {
  const old = g.player, legacy = buildLegacy(g, cause), keepRel = old.rel, oldName = old.name;
  addHistory(g, { kind: 'death', text: `${oldName}${cause}，终于${realmName(old.realm, old.stage)}。传闻其真灵未散，已入轮回。`, major: old.realm >= 4 });
  const years = ri(g, 3, 18); tickWorld(g, years * DAYS_YEAR); g.day += years * DAYS_YEAR;
  g.prompts = []; g.secret = undefined; g.over = undefined;
  const p = createPlayer(g, opts);
  if (opts.fate) applyFate(g, opts.fate.draw, opts.fate.draws);
  p.legacy = legacy; p.mode = old.mode; p.sandMul = old.sandMul; if (old.physique === 'lunhui') p.flags.lunhuiUsed = 1;
  for (const t of legacy.talents) if (!p.talents.includes(t)) p.talents.push(t);
  p.laws = { ...legacy.laws }; p.insight = 0; p.flags.pastInsight = legacy.insight; p.attrs.wu = clamp(p.attrs.wu + Math.min(15, legacy.life * 3), 1, 100); p.attrs.soul = clamp(p.attrs.soul + Math.min(15, legacy.life * 3), 1, 100);
  // 因果延续：前世的至交与仇家仍记得那个名字
  for (const id in keepRel) { const r = keepRel[id], n = g.world.npcs[+id]; if (!n?.alive) continue; if (r.favor >= 60 || r.grudge >= 40 || r.tags.length) p.later.push({ day: g.day + ri(g, 16, 40) * DAYS_YEAR, event: r.grudge >= 40 ? 'karma_past_foe' : 'karma_past_friend', npc: +id }); }
  g.meta.name = opts.name;
  log(g, `第 ${legacy.life} 世。${opts.name}降生于${REGION[p.loc].name}，距前世${oldName}身故已 ${years} 年。`, 'info');
  report(g, `第 ${legacy.life} 世`, `又一次睁开眼，是陌生的屋顶。前世种种如隔雾看花，唯有几缕感悟刻在真灵深处。`, [`悟性、神魂 +${Math.min(15, legacy.life * 3)}`, ...(legacy.techMemory.length ? [`功法记忆：${legacy.techMemory.map(t => '《' + TECH[t].name + '》').join('')}（重学时直接小成）`] : []), ...(legacy.talents.length ? ['天赋传承'] : []), '法则感悟部分保留'], 'info', 'bg_break');
  void chance; void REALMS; void WORLDS;
}
