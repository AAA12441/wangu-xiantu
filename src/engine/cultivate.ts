// 修炼与突破：修为获取、功法参悟、瓶颈感悟、小境界/大境界突破及失败后果。
import type { GameState, Player, LawId, PathId } from '../core/types';
import { envCultMul } from './env';
import { siteCultMul } from './sites';
import { rand, chance, wpick, clamp, ri } from '../core/rng';
import { REALMS, STAGES, MAX_REALM, xpNeed, baseXpRate, realmName, WORLDS, PROF_NAMES, gradeRealm } from '../data/realms';
import { REGION } from '../data/regions';
import { PHYSIQUE, ROOT, lawTotal, lawLv, pathLv, LAW, PATH, TRIB } from '../data/traits';
import { TECH } from '../data/techniques';
import { ITEM } from '../data/items';
import { CFG } from '../data/config';
import { eraCultMul, regionQi } from './world';
import { collectMods, calcStats, clampVitals, hasPerk, hasLawPerk, takeItem, addPath, addLaw, bump, lifespanOf } from './player';
import { log, pushPrompt } from './state';
import { DAYS_YEAR, monthOf, dayOf } from '../core/time';

// ───────── 修炼倍率 ─────────
export interface RateInfo { total: number; parts: { name: string; v: number }[] }
/** 灵根倍率 */
export function rootMul(p: Player): number {
  if (!p.roots.length) return CFG.cult.noRoot;
  const n = Math.min(5, p.roots.length), top = p.roots[0];
  let m = CFG.cult.rootCount[n - 1] * (0.7 + top.purity / 200);
  const rare = ROOT[top.elem].rare; if (rare === 3) m *= CFG.cult.supremeRoot; else if (rare >= 1) m *= CFG.cult.rareRoot;
  return m;
}
/** 功法与灵根是否相合 */
export function techFits(p: Player, techId: string | undefined): boolean {
  const d = techId ? TECH[techId] : undefined; if (!d) return true;
  if (p.physique === 'wanfa') return true;
  const need = d.reqRoots; if (!need || !need.length) return true;
  return p.roots.some(r => need.includes(r.elem));
}
/** 当前地点的有效灵气（含洞府聚灵阵） */
export function localQi(g: GameState): number {
  const p = g.player; let qi = regionQi(g, p.loc);
  const cave = p.caves.find(c => c.region === p.loc); if (cave) qi *= 1 + 0.25 * (cave.b.qi ?? 0);
  if (p.sect && REGION[p.loc]?.sect === p.sect.id) qi *= 1.15 + 0.03 * p.sect.rank;
  if (p.physique === 'daoti') qi = Math.max(qi, 1.5);
  return qi;
}
export function cultRate(g: GameState): RateInfo {
  const p = g.player, m = collectMods(g), parts: RateInfo['parts'] = [];
  const add = (name: string, v: number) => { if (Math.abs(v - 1) > 0.004) parts.push({ name, v }); return v; };
  let t = 1;
  const main = p.mainTech ? TECH[p.mainTech] : undefined;
  if (p.realm < 4) {
    // 凡人阶段：练武打熬筋骨，看根骨
    t *= add('根骨', 0.6 + p.attrs.bone / 110);
    if (main) t *= add(main.name, 1.15);
  } else {
    t *= add('灵根', rootMul(p));
    if (main) {
      const lv = p.techs[main.id]?.lv ?? 0;
      t *= add(`${main.name}（${PROF_NAMES[lv]}）`, CFG.cult.techGrade[main.grade] * (main.cult ?? 1) * CFG.cult.prof[lv] * (p.physique === 'wanfa' ? 0.9 : 1));
      if (!techFits(p, main.id)) t *= add('功法与灵根不合', CFG.cult.mismatch);
    } else t *= add('无主修功法', 0.35);
    t *= add('灵气浓度', Math.pow(localQi(g), 0.85));
  }
  t *= add('悟性', 1 + (p.attrs.wu - 50) * CFG.cult.wuPer);
  { const e = envCultMul(g); if (e.v !== 1) t *= add(`天时（${e.why.join('、')}）`, e.v); }
  { const s = siteCultMul(g); if (s.v !== 1) t *= add(`地利（${s.name}）`, s.v); }
  if (m.cultPct) t *= add('体质/功法/增益', Math.max(0.1, 1 + m.cultPct));
  t *= add('道基', 1 + (p.foundation - 60) / 300);
  if (p.toxin > 0) t *= add('丹毒', 1 - p.toxin * CFG.cult.toxinPer);
  if (p.injury > 0) t *= add('伤势', 1 - p.injury * CFG.cult.injuryPer);
  t *= add('心境', 1 + (p.mood - 50) * CFG.cult.moodPer);
  t *= add('天地大势', eraCultMul(g));
  // 体质的时辰/地点机制
  const reg = REGION[p.loc];
  if (p.physique === 'jiuyou') { if (reg && ['demon', 'battlefield', 'tomb', 'forbidden'].includes(reg.type)) t *= add('九幽冥体·阴煞之地', 2); else if (reg?.sect && ['jinchan', 'luoxia', 'tianjian', 'taichu', 'zixiao'].includes(reg.sect)) t *= add('九幽冥体·阳气压制', 0.5); }
  if (p.physique === 'taiyin' && dayOf(g.day) === 15) t *= add('太阴灵体·望日', 3);
  if (main?.special === 'night_cult' && (g.hour >= 10 || g.hour <= 1)) t *= add('夜间修炼', 1.5);
  if (hasPerk(p, 'demon', 2) && main?.path === 'demon') t *= add('魔功', 1.2);
  if (hasPerk(p, 'dual', 0) && Object.entries(p.rel).some(([id, r]) => r.tags.includes('daolv') && g.world.npcs[+id]?.alive && g.world.npcs[+id].loc === p.loc)) t *= add('道侣同修', 1.2);
  if (hasLawPerk(p, 'time', 2) && p.caves.some(c => c.region === p.loc)) t *= add('时光洞府', 1.5);
  const mode = CFG.mode[p.mode].cult * (p.mode === 'sandbox' ? p.sandMul : 1); t *= add('模式', mode);
  return { total: Math.max(0.01, t), parts };
}
/** 距离当前小境界圆满还需多少天（按当前倍率） */
export function daysToFull(g: GameState): number { const p = g.player; const need = xpNeed(p.realm, p.stage) * xpMul(p); return Math.max(0, (need - p.xp) / (baseXpRate(p.realm) * cultRate(g).total)); }
/** 体质对所需修为的修正 */
export const xpMul = (p: Player) => (p.physique === 'hundun' ? 1.6 : 1);
export const xpNeedOf = (p: Player) => Math.round(xpNeed(p.realm, p.stage) * xpMul(p));
export const xpFull = (p: Player) => p.xp >= xpNeedOf(p);

/** 修炼 dt 天 */
export function doCultivate(g: GameState, dt: number) {
  const p = g.player; if (p.realm >= MAX_REALM) return;
  const need = xpNeedOf(p);
  if (p.xp < need) p.xp = Math.min(need, p.xp + baseXpRate(p.realm) * cultRate(g).total * dt);
  // 主修功法熟练度
  if (p.mainTech) gainProf(g, p.mainTech, dt * 0.25);
  // 圆满后继续打坐只能缓慢积累感悟
  if (p.xp >= need && p.realm >= 4) addInsight(g, 0.01 * dt);
  if (p.mainTech && TECH[p.mainTech]?.path === 'demon') p.demon = Math.min(100, p.demon + 0.004 * dt * (hasPerk(p, 'demon', 2) ? 1.5 : 1));
}
/** 增加瓶颈感悟（会按境界难度折算） */
export function addInsight(g: GameState, n: number): number {
  const p = g.player, m = collectMods(g);
  let v = n * (1 + (m.insightPct ?? 0)) / REALMS[Math.min(MAX_REALM, p.realm + 1)].insightReq * (1 + (p.attrs.wu - 50) / 150);
  if (p.physique === 'daoti') v /= 0.7;
  v = Math.max(0, v); p.insight = clamp(p.insight + v, 0, 100); return v;
}
/** 功法熟练度 */
export const profNeed = (grade: number, lv: number) => Math.round(60 * Math.pow(2.6, lv) * (1 + grade * 0.6));
export function gainProf(g: GameState, techId: string, n: number): boolean {
  const p = g.player, t = p.techs[techId], d = TECH[techId]; if (!t || !d || t.lv >= 4) return false;
  let k = 1 + (p.attrs.wu - 50) / 100; if (p.physique === 'wanfa') k *= 1.6; if (p.talents.includes('guomu')) k *= 1.25; if (p.physique === 'lingmin') k *= 1.3;
  if (p.physique === 'jianxin' && d.path === 'sword') k *= 1.5;
  if (!techFits(p, techId)) k *= 0.5;
  // 太阴/太阳灵体的相克功法无法修至大成
  const blocked = (p.physique === 'taiyin' && d.elem === 'fire') || (p.physique === 'taiyang' && (d.elem === 'water' || d.elem === 'ice'));
  if (blocked && t.lv >= 1) return false;
  t.exp += n * Math.max(0.1, k);
  const need = profNeed(d.grade, t.lv);
  if (t.exp >= need) { t.exp -= need; t.lv++; log(g, `《${d.name}》修至${PROF_NAMES[t.lv]}。`, 'good'); if (d.path) addPath(g, d.path, 20 * d.grade); return true; }
  return false;
}
/** 学会功法 */
export function learnTech(g: GameState, id: string): string | null {
  const p = g.player, d = TECH[id]; if (!d) return '未知功法';
  if (p.techs[id]) return '已经学过';
  if (p.realm < d.reqRealm - (d.kind === 'main' ? 1 : 0)) return `境界不足，需${REALMS[d.reqRealm].name}`;
  if (d.path === 'body' && p.physique === 'xukong') return '虚空神体肉身孱弱，无法修习体修功法';
  p.techs[id] = { lv: p.legacy?.techMemory.includes(id) ? 1 : 0, exp: 0 };
  if (d.kind === 'main' && (!p.mainTech || (TECH[p.mainTech]?.grade ?? 0) < d.grade) && techFits(p, id)) p.mainTech = id;
  if (d.skill && p.skillBar.length < skillSlots(p) && !p.skillBar.includes(id)) p.skillBar.push(id);
  if (d.path) addPath(g, d.path, 10 * d.grade);
  if (!p.codex.includes(id)) p.codex.push(id);
  return null;
}
export const skillSlots = (p: Player) => 4 + (p.realm >= 6 ? 1 : 0) + (p.realm >= 10 ? 1 : 0) + (p.physique === 'wanfa' ? 1 : 0);

// ───────── 突破 ─────────
export interface BreakInfo { can: boolean; major: boolean; chance: number; parts: { name: string; v: number }[]; blockers: string[]; toRealm: number; toStage: number; trib?: string; pills: string[]; ascend?: boolean }
/** 可用的突破辅助丹药 */
export function breakPills(g: GameState, toRealm: number): string[] { return Object.keys(g.player.inv).filter(id => ITEM[id]?.breakRealm === toRealm && (ITEM[id].breakPct ?? 0) > 0); }
export function breakInfo(g: GameState, usePills: string[] = []): BreakInfo {
  const p = g.player, r = REALMS[p.realm], blockers: string[] = [], parts: BreakInfo['parts'] = [];
  const lastStage = p.stage >= r.stages - 1, major = lastStage;
  const toRealm = major ? p.realm + 1 : p.realm, toStage = major ? 0 : p.stage + 1;
  if (p.realm >= MAX_REALM) return { can: false, major: false, chance: 0, parts, blockers: ['已至超脱，前方再无境界'], toRealm: p.realm, toStage: 0, pills: [] };
  if (!xpFull(p)) blockers.push('修为尚未圆满');
  const m = collectMods(g), C = CFG.breakthrough;
  let c: number;
  const world = WORLDS[REGION[p.loc]?.world ?? 0];
  let ascend = false;
  if (!major) { c = Math.max(C.minorMin, C.minorBase - C.minorPerRealm * p.realm); parts.push({ name: '小境界基础', v: c }); }
  else {
    const nr = REALMS[toRealm];
    c = nr.breakBase; parts.push({ name: `冲击${nr.name}`, v: c });
    if (toRealm > world.capRealm) {
      // 超出本界上限：渡劫圆满 → 人仙为飞升；其余需前往上界
      if (toRealm === 13 && REGION[p.loc]?.feats.includes('ascend')) ascend = true;
      else blockers.push(toRealm === 13 ? '需前往灵界「飞升台」迎接仙劫' : `${world.name}的天地法则容不下${nr.name}，需前往更高层的世界`);
    }
    if (toRealm === 4) {
      if (!p.mainTech) blockers.push('需要先学会一门修仙功法（坊市、宗门或奇遇可得）');
    }
    if (nr.lawReq && lawTotal(p.laws) < nr.lawReq) blockers.push(`法则感悟不足：需累计 ${nr.lawReq} 层（当前 ${lawTotal(p.laws)} 层）`);
    if (toRealm >= 4) { const k = C.insightFloor + (1 - C.insightFloor) * p.insight / 100; parts.push({ name: `瓶颈感悟 ${Math.floor(p.insight)}%`, v: k - 1 }); c *= k; }
    for (const id of usePills) { const d = ITEM[id]; if (d?.breakRealm === toRealm && (g.player.inv[id] ?? 0) > 0 && p.physique !== 'hundun') { const v = (d.breakPct ?? 0) * (p.physique === 'taiyang' ? 0.8 : 1); c += v; parts.push({ name: d.name, v }); } }
  }
  const add = (name: string, v: number) => { if (Math.abs(v) >= 0.001) { parts.push({ name, v }); c += v; } };
  add('道基', (p.foundation - 60) * C.foundationPer);
  add('心境', (p.mood - 50) * C.moodPer);
  add('悟性', (p.attrs.wu - 50) * C.wuPer);
  add('气运', (p.attrs.luck - 50) * C.luckPer);
  if (p.demon > 0) add('心魔', -p.demon * C.demonPer);
  if (p.injury > 0) add('伤势', -p.injury * C.injuryPer);
  if (m.breakPct) add('功法/体质/增益', m.breakPct);
  if (major && p.realm >= 4) { const qi = localQi(g); add('灵气环境', clamp((qi - 1) * 0.03, -0.05, 0.08)); }
  const pity = (p.flags.breakFail ?? 0) * C.pity; if (pity) add('前次失败的经验', Math.min(0.2, pity));
  if (p.talents.includes('niming') && p.flags.niming_stack) add('逆命', 0.08 * Math.min(3, p.flags.niming_stack));
  c = clamp(c, C.minChance, C.maxChance);
  const trib = major ? REALMS[toRealm].trib : undefined;
  return { can: blockers.length === 0, major, chance: c, parts, blockers, toRealm, toStage, trib, pills: major ? breakPills(g, toRealm) : [], ascend };
}

/** 突破成功后的结算 */
export function applyBreakSuccess(g: GameState, toRealm: number, toStage: number, viaTrib = false): string[] {
  const p = g.player, major = toRealm > p.realm, lines: string[] = [], lifeBefore = lifespanOf(g);
  const sBefore = calcStats(g);
  p.realm = toRealm; p.stage = toStage; p.xp = 0; p.flags.breakFail = 0; delete p.flags.niming_stack;
  if (major) {
    p.insight = Math.min(20, p.insight * 0.2);
    p.mood = clamp(p.mood + 8, 0, 100);
    // 道基：筑基时奠定，其后每次大突破依据状态微调
    if (toRealm === 5) { p.foundation = clamp(p.foundation + (p.toxin < 20 ? 8 : -6) + (p.attrs.bone - 50) / 10, 0, 120); lines.push(`道基铸成，品质 ${Math.round(p.foundation)}`); }
    if (p.physique === 'hundun') { p.flags.hundunGrow = (p.flags.hundunGrow ?? 0) + 1; lines.push('混沌灵体：全属性永久 +6%'); }
    if (p.physique === 'feiti') { p.flags.feitiRelief = (p.flags.feitiRelief ?? 0) + 1; p.attrs.heart = Math.min(100, p.attrs.heart + 3); lines.push('经脉拓宽，绝脉之苦稍减'); if (toRealm === 6 && !p.flags.niming) { p.flags.niming = 1; lines.push('绝脉尽通——蜕变为「逆命之体」！'); } }
    if (p.physique === 'leiling' && viaTrib) { p.attrs.bone = Math.min(100, p.attrs.bone + 2); lines.push('雷劫淬体：根骨 +2'); }
    if (hasLawPerk(p, 'thunder', 2) && viaTrib) { p.attrs.bone = Math.min(100, p.attrs.bone + 1); p.attrs.soul = Math.min(100, p.attrs.soul + 1); }
    p.rep.fame += toRealm * toRealm;
    bump(g, 'majorBreaks');
  }
  const s = calcStats(g); p.hp = s.hp; p.mp = s.mp; if (major) p.injury = Math.max(0, p.injury - 30);
  const life = lifespanOf(g);
  lines.unshift(`生命 ${sBefore.hp} → ${s.hp}`, `攻击 ${sBefore.atk} → ${s.atk}`, `防御 ${sBefore.def} → ${s.def}`);
  if (life !== lifeBefore) lines.push(`寿元上限 ${lifeBefore} → ${life} 岁`);
  if (major && REALMS[toRealm].sense) lines.push(`神识可及 ${REALMS[toRealm].sense} 里`);
  log(g, `突破至${realmName(toRealm, toStage)}。`, 'good');
  if (major && toRealm >= 4) g.world.history.push({ day: g.day, kind: 'player', text: `${p.name}突破至${REALMS[toRealm].name}境。`, major: toRealm >= 6 });
  clampVitals(g);
  return lines;
}
/** 突破失败的后果 */
export function applyBreakFail(g: GameState, major: boolean, severe = 1): { text: string; lines: string[]; dead: boolean } {
  const p = g.player, C = CFG.breakthrough, lines: string[] = [];
  p.flags.breakFail = (p.flags.breakFail ?? 0) + 1;
  if (p.talents.includes('niming')) p.flags.niming_stack = Math.min(3, (p.flags.niming_stack ?? 0) + 1);
  const half = p.talents.includes('jianren') ? 0.5 : 1;
  const w = { ...C.failW } as Record<string, number>;
  if (!major) { w.death = 0; w.drop = 0; w.life = 2; w.foundation = 4; }
  else { w.death *= C.deathMode[p.mode] * Math.max(0.3, (p.realm - 3) / 6) * severe; w.drop *= severe; }
  const kind = wpick(g, Object.keys(w), k => w[k]);
  let text = '', dead = false;
  const loseXp = (f: number) => { const v = Math.round(p.xp * f * half); p.xp -= v; lines.push(`修为损失 ${Math.round(f * half * 100)}%`); };
  switch (kind) {
    case 'hurt': p.injury = clamp(p.injury + ri(g, 12, 30) * half * severe, 0, 100); loseXp(0.08); text = '灵力在经脉中失控冲撞，你喷出一口鲜血，功亏一篑。'; lines.push(`伤势加重至 ${Math.round(p.injury)}`); break;
    case 'xp': loseXp(major ? 0.3 : 0.18); p.mood = clamp(p.mood - 6, 0, 100); text = '眼看那层屏障就要破开，灵力却后继无力，如潮水般退去。'; break;
    case 'foundation': { const v = Math.round(ri(g, 3, 8) * half); p.foundation = clamp(p.foundation - v, 0, 120); loseXp(0.15); p.injury = clamp(p.injury + 10, 0, 100); text = '强行冲关震伤了根基，丹田隐隐作痛。'; lines.push(`道基 -${v}`); break; }
    case 'life': { const y = Math.max(1, Math.round(REALMS[p.realm].life * 0.02 * half)); p.lifeBonus -= y; loseXp(0.15); text = '冲关时生机大量流逝，鬓角平添几缕白发。'; lines.push(`寿元 -${y} 年`); break; }
    case 'drop': if (p.stage > 0) { p.stage--; p.xp = xpNeedOf(p) * 0.5; text = '境界不稳，竟跌落了一个小境界。'; lines.push(`跌落至${realmName(p.realm, p.stage)}`); } else { loseXp(0.4); text = '境界剧烈震荡，险些跌落。'; } p.injury = clamp(p.injury + 20, 0, 100); break;
    case 'death': dead = true; text = '灵力彻底暴走，经脉寸断，走火入魔——'; break;
  }
  p.demon = clamp(p.demon + (major ? 4 : 1) * (p.talents.includes('jinghai') ? 0.6 : 1), 0, 100);
  log(g, `突破失败：${text}`, 'bad'); bump(g, 'breakFails'); clampVitals(g);
  return { text, lines, dead };
}

/** 尝试突破。大境界若有天劫则转入渡劫流程（弹窗）。 */
export function attemptBreakthrough(g: GameState, usePills: string[] = []): boolean {
  const p = g.player, info = breakInfo(g, usePills);
  if (!info.can) return false;
  if (info.major) for (const id of usePills) { const d = ITEM[id]; if (d?.breakRealm === info.toRealm && takeItem(g, id, 1)) p.toxin = clamp(p.toxin + (d.toxin ?? 0) * (p.physique === 'yaoling' ? 0.5 : 1), 0, 100); }
  g.hour = 0; bump(g, 'breakTries');
  const ok = chance(g, info.chance);
  if (!ok) {
    const f = applyBreakFail(g, info.major);
    if (f.dead) { pushPrompt(g, { t: 'breakthrough', ok: false, title: '走火入魔', text: f.text, lines: f.lines, major: info.major }); pushPrompt(g, { t: 'death', cause: `冲击${REALMS[info.toRealm].name}失败，走火入魔` }); }
    else pushPrompt(g, { t: 'breakthrough', ok: false, title: '突破失败', text: f.text, lines: f.lines, major: info.major });
    return false;
  }
  if (info.major && info.trib) { pushPrompt(g, { t: 'trib', trib: info.trib, toRealm: info.toRealm }); return true; }
  finishBreak(g, info.toRealm, info.toStage, false);
  return true;
}
const BREAK_TEXT: Record<number, string> = { 1: '筋骨齐鸣，气血如汞——你踏入了炼体之境。', 2: '一缕内劲自丹田而生，游走周身。', 3: '后天返先天，你第一次「看见」了天地间游离的灵气。', 4: '第一缕灵气沉入丹田，气海初开。从今日起，你是修士了。', 5: '灵气化液，滴落成基。百日筑基，一朝功成。', 6: '灵液旋转凝缩，一粒金丹在丹田中熠熠生辉。', 7: '金丹碎裂，一个与你面容相同的小小婴孩睁开了眼。', 8: '元婴化神，神游太虚。天地法则第一次向你显露真容。', 13: '仙光接引，凡胎褪尽。你回望了一眼这片天地，踏入天门。' };
export function finishBreak(g: GameState, toRealm: number, toStage: number, viaTrib: boolean) {
  const p = g.player, major = toRealm > p.realm, from = p.realm;
  const lines = applyBreakSuccess(g, toRealm, toStage, viaTrib);
  const text = major ? (BREAK_TEXT[toRealm] ?? `瓶颈轰然破碎，${REALMS[toRealm].name}境的天地在你面前展开。${REALMS[toRealm].desc}`) : `水到渠成，你的修为更进一步。`;
  pushPrompt(g, { t: 'breakthrough', ok: true, title: `突破 · ${realmName(toRealm, toStage)}`, text, lines, major });
  if (major && toRealm === 13 && from === 12) pushPrompt(g, { t: 'ascend', toWorld: 3 });
}

// ───────── 参悟法则 / 修习道路 ─────────
export function doComprehendLaw(g: GameState, law: LawId, dt: number) {
  const p = g.player; if (p.realm < 8 && !(p.physique === 'hundun' && law === 'chaos')) return;
  const reg = REGION[p.loc]; let k = 0.25 * (1 + (p.attrs.wu - 50) / 80);
  if (reg?.tags?.includes('law')) k *= 2.5;
  if (law === 'space' && p.roots.some(r => r.elem === 'space')) k *= 2; if (law === 'time' && p.roots.some(r => r.elem === 'time')) k *= 2;
  if (lawLv(p.laws[law]) >= 9) return;
  const msg = addLaw(g, law, k * dt); if (msg) log(g, msg + '：' + LAW[law].perks[Math.min(4, Math.floor((lawLv(p.laws[law]) - 1) / 2))], 'good');
}
export function doTrainPath(g: GameState, path: PathId, dt: number) {
  const msg = addPath(g, path, 0.6 * dt * (1 + (g.player.attrs.wu - 50) / 120));
  if (msg) { const lv = pathLv(g.player.paths[path]); log(g, msg + (lv % 2 === 1 ? '：' + PATH[path].perks[(lv - 1) / 2] : ''), 'good'); }
}
export function doComprehendTech(g: GameState, tech: string, dt: number) { gainProf(g, tech, dt * 1.2); const d = TECH[tech]; if (d && g.player.realm >= 4) addInsight(g, 0.02 * dt * d.grade / Math.max(1, gradeRealm(d.grade) - g.player.realm + 3)); }

// ───────── 天劫（引擎侧：逐重结算，由界面驱动） ─────────
export interface TribRun { trib: string; toRealm: number; wave: number; waves: number; hp: number; hpMax: number; mp: number; mpMax: number; base: number; log: string[]; over?: 'ok' | 'fail'; arrayUsed?: string; shield: number }
export type TribChoice = 'endure' | 'treasure' | 'array' | 'pill' | 'art' | 'heart';
export function tribInit(g: GameState, tribId: string, toRealm: number): TribRun {
  const p = g.player, d = TRIB[tribId], s = calcStats(g), m = collectMods(g);
  let power = d.power * (p.physique === 'daoti' ? 1.25 : 1) * (d.heart && p.physique === 'leiling' ? 1.2 : 1);
  if (!d.heart && d.elem === 'thunder' && p.physique === 'leiling') power *= 0.7;
  power *= 1 - clamp(m.tribPct ?? 0, 0, 0.7);
  const reg = REGION[p.loc]; if (reg?.tags?.includes('trib')) power *= 0.9;
  const cave = p.caves.find(c => c.region === p.loc); if (cave?.b.ward) power *= 1 - Math.min(0.2, 0.03 * cave.b.ward);
  if (p.demon > 30 && d.heart) power *= 1 + (p.demon - 30) / 100;
  const waves = hasLawPerk(p, 'thunder', 4) ? d.waves - 1 : d.waves;
  return { trib: tribId, toRealm, wave: 0, waves, hp: Math.max(1, p.hp), hpMax: s.hp, mp: p.mp, mpMax: s.mp, base: s.hp * power / d.waves, log: [`${d.name}降临。${d.desc}`], shield: 0 };
}
/** 各应对方式是否可用及说明 */
export function tribOptions(g: GameState, run: TribRun): { id: TribChoice; name: string; desc: string; ok: boolean }[] {
  const p = g.player, d = TRIB[run.trib];
  const arr = Object.keys(p.inv).find(id => ITEM[id]?.array?.kind === 'trib');
  const pill = (p.inv.pill_trib ?? 0) > 0 ? 'pill_trib' : Object.keys(p.inv).filter(id => ITEM[id]?.use?.t === 'heal').sort((a, b) => ITEM[b].grade - ITEM[a].grade)[0];
  const tr = p.gear.find(e => e.uid === p.equipped.treasure || e.uid === p.equipped.armor);
  return [
    { id: 'endure', name: '肉身硬抗', desc: '以肉身承受全部劫威，无消耗。', ok: true },
    { id: 'art', name: '神通相抗', desc: `消耗 25% 灵力，减伤 35%。`, ok: run.mp >= run.mpMax * 0.25 },
    { id: 'treasure', name: '祭出法宝', desc: tr ? '以法宝/护甲抵挡，减伤 45%，法宝耐久受损。' : '没有装备法宝或护甲。', ok: !!tr && tr.dur > 0 },
    { id: 'array', name: '启动阵法', desc: arr ? `消耗「${ITEM[arr].name}」，本重及下一重减伤。` : '没有渡劫阵盘。', ok: !!arr },
    { id: 'pill', name: '服用丹药', desc: pill ? `服下「${ITEM[pill].name}」再硬抗。` : '没有可用丹药。', ok: !!pill },
    ...(d.heart ? [{ id: 'heart' as TribChoice, name: '坚守道心', desc: `以心性（${p.attrs.heart}）与心境直面心魔。心魔越重越危险。`, ok: true }] : []),
  ];
}
export function tribWave(g: GameState, run: TribRun, choice: TribChoice): string {
  const p = g.player, d = TRIB[run.trib]; if (run.over) return '';
  let dmg = run.base * (0.75 + 0.5 * run.wave / Math.max(1, run.waves - 1 || 1)) * (0.9 + rand(g) * 0.2), text = '';
  const n = run.wave + 1;
  if (run.shield > 0) { dmg *= 1 - run.shield; run.shield = 0; }
  switch (choice) {
    case 'endure': text = `第 ${n} 重：你昂首迎向劫威。`; if (hasPerk(p, 'body', 0)) dmg *= 0.9; break;
    case 'art': run.mp -= run.mpMax * 0.25; dmg *= 0.65; text = `第 ${n} 重：你催动神通，与劫威正面相撞。`; break;
    case 'treasure': { const tr = p.gear.find(e => e.uid === p.equipped.treasure) ?? p.gear.find(e => e.uid === p.equipped.armor); if (tr) { tr.dur = Math.max(0, tr.dur - ri(g, 8, 20)); dmg *= 0.55; text = `第 ${n} 重：法宝迎空而起，灵光黯淡了几分。${tr.dur <= 0 ? '——它碎了。' : ''}`; } break; }
    case 'array': { const arr = Object.keys(p.inv).find(id => ITEM[id]?.array?.kind === 'trib'); if (arr && takeItem(g, arr, 1)) { const v = clamp(ITEM[arr].array?.mods.tribPct ?? 0.3, 0.1, 0.7) * (hasPerk(p, 'formation', 3) ? 1.3 : 1); dmg *= 1 - v; run.shield = v * 0.5; text = `第 ${n} 重：阵盘光幕撑起，替你挡下大半劫威。`; } break; }
    case 'pill': { const id = (p.inv.pill_trib ?? 0) > 0 ? 'pill_trib' : Object.keys(p.inv).filter(k => ITEM[k]?.use?.t === 'heal').sort((a, b) => ITEM[b].grade - ITEM[a].grade)[0]; if (id && takeItem(g, id, 1)) { const it = ITEM[id]; if (it.tribPct) dmg *= 1 - it.tribPct; if (it.use?.t === 'heal') run.hp = Math.min(run.hpMax, run.hp + run.hpMax * it.use.pct); p.toxin = clamp(p.toxin + (it.toxin ?? 0), 0, 100); text = `第 ${n} 重：你吞下${it.name}，药力化开。`; } break; }
    case 'heart': { const will = p.attrs.heart * 0.9 + p.mood * 0.3 - p.demon * 0.9 + (hasPerk(p, 'buddha', 0) ? 15 : 0) + (p.talents.includes('shenhun') ? 8 : 0); const k = clamp(1.25 - will / 110, 0.2, 1.6); dmg *= k; text = k < 0.7 ? `第 ${n} 重：幻象万千，你只是静静看着，心如止水。` : k < 1.1 ? `第 ${n} 重：往事如刀，你咬牙守住灵台一点清明。` : `第 ${n} 重：心魔的低语越来越像你自己的声音……`; if (k > 1.1) p.demon = clamp(p.demon + 3, 0, 100); else p.demon = clamp(p.demon - 2, 0, 100); break; }
  }
  if (d.heart && choice !== 'heart') dmg *= 1.15; // 心魔劫靠外物难挡
  dmg = Math.round(Math.max(1, dmg)); run.hp -= dmg; run.wave++;
  text += ` 受到 ${dmg} 点伤害。`; run.log.push(text);
  if (run.hp <= 0) {
    if (hasPerk(p, 'body', 3) && !p.flags.tribGolden) { p.flags.tribGolden = 1; run.hp = Math.round(run.hpMax * 0.15); run.log.push('金身不坏，你在灰烬中重新站起。'); }
    else { run.over = 'fail'; run.log.push('劫威之下，你的身躯与意识一同崩散……'); }
  }
  if (!run.over && run.wave >= run.waves) { run.over = 'ok'; run.log.push('劫云散去，天光垂落。'); }
  return text;
}
/** 天劫结束结算 */
export function tribFinish(g: GameState, run: TribRun) {
  const p = g.player; delete p.flags.tribGolden;
  p.hp = Math.max(1, run.hp); p.mp = Math.max(0, run.mp);
  if (run.over === 'ok') { bump(g, 'tribs'); finishBreak(g, run.toRealm, 0, true); return; }
  // 渡劫失败：大概率重伤并损失修为，硬核/轮回下可能陨落
  const dieP = { casual: 0, standard: 0.12, hardcore: 0.5, samsara: 0.4, sandbox: 0 }[p.mode];
  if (chance(g, dieP)) { pushPrompt(g, { t: 'breakthrough', ok: false, title: '渡劫失败', text: `${TRIB[run.trib].name}之下，形神俱灭。`, lines: [], major: true }); pushPrompt(g, { t: 'death', cause: `陨落于${TRIB[run.trib].name}` }); return; }
  p.hp = 1; p.injury = clamp(p.injury + 60, 0, 100); p.xp = Math.round(p.xp * 0.5); p.foundation = clamp(p.foundation - 5, 0, 120); p.flags.breakFail = (p.flags.breakFail ?? 0) + 1;
  const y = Math.round(REALMS[p.realm].life * 0.03); p.lifeBonus -= y;
  log(g, `渡劫失败，侥幸保住性命。`, 'bad');
  pushPrompt(g, { t: 'breakthrough', ok: false, title: '渡劫失败', text: '最后一刻，你拼着根基受损遁出劫云，捡回一条命。', lines: ['重伤', '修为损失 50%', '道基 -5', `寿元 -${y} 年`], major: true });
  clampVitals(g);
}
export { STAGES, DAYS_YEAR, monthOf, PHYSIQUE };
