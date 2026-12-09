// 遭遇战：把玩家、NPC、妖兽转成战斗单位；发起战斗与战后结算。
import type { GameState, FighterSpec, BattleSetup, BattleResult, EnemySpec, Effect, NPC, Stats, SkillDef, DmgElem } from '../core/types';
import { rand, ri, pick, clamp, chance, hashSeed } from '../core/rng';
import { REALMS, powerAt, powerAtLv, lvOf, fromLv, realmGrade, lvName, wealthAt, MAX_LV } from '../data/realms';
import { REGION } from '../data/regions';
import { TECH, TECHS } from '../data/techniques';
import { ITEM, EQUIP, BEAST, BEASTS, beastName } from '../data/items';
import { genName } from '../data/names';
import { lawLv, pathLv } from '../data/traits';
import { CFG } from '../data/config';
import { calcStats, hasPerk, hasLawPerk, bump, addPath, gearOf, playerPower, addLingshi, clampVitals, takeItem, equippedList } from './player';
import { addInsight, gainProf } from './cultivate';
import { pushPrompt, log, report } from './state';
import { applyEffects, grantLoot } from './effects';
import { killNpc, npcPower, npcBio, addHistory } from './world';
import { relOf, willHelp } from './relations';
import { fmt } from '../core/fmt';

const BASIC: SkillDef = { power: 1, mp: 0, cd: 0, target: 'one', kind: 'dmg', elem: 'phys', fx: 'slash' };
/** 玩家的战斗特性 */
export function playerTraits(g: GameState): string[] {
  const p = g.player, t: string[] = [];
  if (p.physique === 'bumie') t.push('undying', 'fury_low');
  if (p.physique === 'taiyang') t.push('burn_aura');
  if (p.physique === 'xukong') t.push('flee_sure');
  if (hasPerk(p, 'sword', 2)) t.push('crit_pierce'); if (hasPerk(p, 'sword', 3)) t.push('first_strike');
  if (hasPerk(p, 'spell', 3)) t.push('double_cast');
  if (hasPerk(p, 'body', 2)) t.push('regen3'); if (hasPerk(p, 'body', 3) && !t.includes('undying')) t.push('undying');
  if (hasPerk(p, 'soul', 2)) t.push('leech_soul');
  if (hasPerk(p, 'poison', 0)) t.push('poison_hit'); if (hasPerk(p, 'poison', 1)) t.push('poison_immune');
  if (hasPerk(p, 'formation', 4)) t.push('stun_open');
  if (hasPerk(p, 'time', 1)) t.push('extra_turn');
  if (hasLawPerk(p, 'five', 0)) t.push('no_disadv');
  if (hasLawPerk(p, 'sword', 0)) t.push('aoe_basic');
  if (hasLawPerk(p, 'time', 1)) t.push('cd_minus');
  if (hasLawPerk(p, 'life', 1)) t.push('regen4');
  if (hasLawPerk(p, 'karma', 3)) t.push('reflect15');
  if (hasLawPerk(p, 'ruin', 3)) t.push('pierce40'); else if (hasLawPerk(p, 'ruin', 0)) t.push('pierce15');
  if (hasLawPerk(p, 'ruin', 2)) t.push('execute20');
  if (hasLawPerk(p, 'chaos', 0)) t.push('adv_all'); if (hasLawPerk(p, 'chaos', 4)) t.push('realm_immune');
  return t;
}
export function playerFighter(g: GameState): FighterSpec {
  const p = g.player, s = calcStats(g);
  const skills: FighterSpec['skills'] = [];
  for (const id of p.skillBar) { const d = TECH[id]; if (d?.skill && p.techs[id]) { const k = [0.9, 1, 1.1, 1.22, 1.35][p.techs[id].lv]; skills.push({ id, name: d.name, skill: { ...d.skill, power: d.skill.power * k } }); } }
  for (const e of equippedList(p)) { const d = EQUIP[e.def]; if (d?.skill) skills.push({ id: 'eq_' + d.id, name: d.skillName ?? d.name, skill: d.skill }); }
  const w = gearOf(p, 'weapon'), elem: DmgElem | undefined = (w && EQUIP[w.def]?.elem) || p.roots[0]?.elem;
  return { name: p.name, side: 0, art: `portrait_${p.sex ? 'f' : 'm'}_${String(p.portrait).padStart(2, '0')}`, lv: lvOf(p.realm, p.stage), realm: p.realm, stats: s, hpNow: Math.max(1, p.hp), mpNow: p.mp, skills, elem, isPlayer: true, traits: playerTraits(g) };
}
function statsFromPower(P: number, k: { hp?: number; atk?: number; def?: number; spd?: number } = {}, lv = 0): Stats {
  return { hp: Math.max(1, Math.round(P * 10 * (k.hp ?? 1))), mp: Math.round(P * 6), sense: Math.round(P), atk: Math.max(1, Math.round(P * (k.atk ?? 1))), def: Math.max(1, Math.round(P * 0.6 * (k.def ?? 1))), spd: Math.round((100 + lv) * (k.spd ?? 1)), crit: 0.06, dodge: 0.05, hit: 0.95, critDmg: CFG.combat.critDmg, res: {}, elemDmg: {}, lawPower: 0, leech: 0 };
}
/** 为人形敌人挑选技能 */
function pickSkills(seed: number, realm: number, elem: DmgElem | undefined, path: string | undefined, n = 3): FighterSpec['skills'] {
  const gr = realmGrade(realm), r = { rng: seed | 0 || 7 };
  const pool = TECHS.filter(t => t.skill && t.grade <= gr && t.grade >= gr - 2 && t.kind !== 'forbidden' && (t.elem === elem || t.path === path || !t.elem || t.elem === 'phys'));
  const out: FighterSpec['skills'] = [];
  for (let i = 0; i < 20 && out.length < n && pool.length; i++) { const t = pick(r, pool); if (!out.some(o => o.id === t.id)) out.push({ id: t.id, name: t.name, skill: t.skill! }); }
  return out;
}
export function npcFighter(g: GameState, n: NPC, side: 0 | 1): FighterSpec {
  const P = npcPower(n), lv = lvOf(n.realm, n.stage);
  const s = statsFromPower(P, { hp: 1, atk: 1, def: 1, spd: 1 + (n.path === 'sword' ? 0.08 : 0) }, lv);
  s.lawPower = n.realm >= 8 ? (n.realm - 7) * 2 : 0; s.crit = 0.05 + n.talent / 800;
  const traits: string[] = []; if (n.path === 'body') traits.push('regen3'); if (n.path === 'poison') traits.push('poison_hit'); if (n.physique === 'bumie') traits.push('undying', 'fury_low');
  return { name: n.name, side, art: `portrait_${n.sex ? 'f' : 'm'}_${String(n.portrait).padStart(2, '0')}`, lv, realm: n.realm, stats: s, skills: pickSkills(n.id * 7919, n.realm, n.elem, n.path), elem: n.elem, npc: n.id, traits };
}
export function beastFighter(g: GameState, id: string, lv: number, rank: 'normal' | 'elite' | 'boss' = 'normal'): FighterSpec {
  const b = BEAST[id] ?? BEASTS[0]; lv = clamp(Math.round(lv), 0, MAX_LV);
  const k = rank === 'boss' ? { p: 1.25, hp: 3 } : rank === 'elite' ? { p: 1.0, hp: 1.4 } : { p: 0.8, hp: 0.9 };
  const P = powerAtLv(lv) * k.p, s = statsFromPower(P, { hp: b.hp * k.hp, atk: b.atk, def: b.def, spd: b.spd }, lv);
  const { realm } = fromLv(lv);
  return { name: beastName(b.id, lv, rank), side: 1, art: rank === 'boss' && b.bossArt ? b.bossArt : b.art, isBeast: true, lv, realm, stats: s, skills: b.skills.map((x, i) => ({ id: b.id + i, name: x.name, skill: x.skill })), elem: b.elem, boss: rank === 'boss' };
}
export function humanFighter(g: GameState, lv: number, rank: 'normal' | 'elite' | 'boss' = 'normal', name?: string): FighterSpec {
  lv = clamp(Math.round(lv), 0, MAX_LV); const { realm } = fromLv(lv), sex = chance(g, 0.5) ? 1 : 0;
  const k = rank === 'boss' ? 1.3 : rank === 'elite' ? 1.0 : 0.85, s = statsFromPower(powerAtLv(lv) * k, { hp: rank === 'boss' ? 2.2 : rank === 'elite' ? 1.25 : 1 }, lv);
  const elem = pick(g, ['metal', 'wood', 'water', 'fire', 'earth', 'dark', 'thunder', 'wind'] as DmgElem[]);
  return { name: name ?? genName(g, sex as 0 | 1), side: 1, art: `portrait_${sex ? 'f' : 'm'}_${String(ri(g, 1, 16)).padStart(2, '0')}`, lv, realm, stats: s, skills: pickSkills(ri(g, 1, 1e9), realm, elem, undefined), elem, boss: rank === 'boss' };
}

export interface BattleOpts { win?: Effect[]; lose?: Effect[]; flee?: Effect[]; lethal?: boolean; title?: string; npc?: number; region?: string; kind?: BattleSetup['kind']; canFlee?: boolean; canTalk?: boolean; allies?: boolean; front?: boolean }
/** 发起一场战斗（进入弹窗队列） */
export function startBattle(g: GameState, spec: EnemySpec, o: BattleOpts = {}): number {
  const p = g.player, region = o.region ?? p.loc, reg = REGION[region], plv = lvOf(p.realm, p.stage);
  const lv = clamp(spec.lv ?? plv + (spec.lvOff ?? 0), 0, MAX_LV), n = clamp(spec.n ?? 1, 1, 4), rank = spec.rank ?? 'normal';
  const enemies: FighterSpec[] = []; let npcId = spec.npc ?? (spec.kind === 'npc' ? o.npc : undefined), isBeast = false;
  if (spec.kind === 'npc' && npcId !== undefined && g.world.npcs[npcId]?.alive) enemies.push(npcFighter(g, g.world.npcs[npcId], 1));
  else if (spec.kind === 'human' || spec.kind === 'npc') { npcId = undefined; for (let i = 0; i < n; i++) enemies.push(humanFighter(g, lv - (i ? 2 : 0), i ? 'normal' : rank, i ? undefined : spec.name)); }
  else { isBeast = true; const id = BEAST[spec.kind] ? spec.kind : reg?.beasts?.length ? pick(g, reg.beasts) : pick(g, BEASTS).id; for (let i = 0; i < n; i++) { const f = beastFighter(g, id, lv - (i ? 1 : 0), i ? 'normal' : rank); if (spec.name && !i) f.name = spec.name; enemies.push(f); } }
  const allies: FighterSpec[] = [playerFighter(g)];
  // 灵兽与同在此地的至交助战
  const pet = p.pets.find(x => x.uid === p.activePet); if (pet && BEAST[pet.beast]) { const f = beastFighter(g, pet.beast, Math.min(plv, pet.lv), 'normal'); f.side = 0; f.pet = true; f.name = pet.name; allies.push(f); }
  if (o.allies !== false && o.kind !== 'spar' && o.kind !== 'arena') { const helper = Object.keys(p.rel).map(id => g.world.npcs[+id]).find(x => x && x.alive && x.loc === region && x.id !== npcId && willHelp(g, x)); if (helper && allies.length < 3) allies.push(npcFighter(g, helper, 0)); }
  const lethal = o.lethal ?? (o.kind !== 'spar' && o.kind !== 'arena');
  const setup: BattleSetup = {
    id: g.nextUid++, title: o.title ?? (isBeast ? `遭遇${enemies[0].name}` : `与${enemies[0].name}交手`), kind: o.kind ?? (rank === 'boss' ? 'boss' : isBeast ? 'beast' : 'duel'),
    allies, enemies, bg: reg?.scene ?? 'scene_forest', canFlee: o.canFlee ?? rank !== 'boss', canTalk: o.canTalk ?? !isBeast, lethal,
    terrain: terrainOf(region), win: o.win ?? [], lose: o.lose ?? [], flee: o.flee, npc: npcId, region,
  };
  (setup as BattleSetup & { loot?: string; rank?: string }).loot = isBeast ? (BEAST[spec.kind]?.loot ?? 'beast') : 'human';
  (setup as BattleSetup & { rank?: string }).rank = rank;
  return pushPrompt(g, { t: 'battle', setup }, o.front);
}
function terrainOf(region: string): BattleSetup['terrain'] {
  const r = REGION[region]; if (!r) return undefined;
  const m: Partial<Record<string, [string, DmgElem]>> = { forest: ['林深叶茂', 'wood'], mine: ['金石之地', 'metal'], demon: ['阴煞弥漫', 'dark'], battlefield: ['凶煞战场', 'dark'], island: ['四面环海', 'water'], mountain: ['灵山清气', 'wind'], cave: ['地脉厚土', 'earth'], rift: ['空间乱流', 'space'], star: ['星辉遍洒', 'light'], forbidden: ['死寂禁区', 'dark'], tomb: ['陵寝阴气', 'dark'] };
  const t = m[r.type]; return t ? { name: t[0], elem: t[1], pct: 0.15 } : undefined;
}
/** 玩家可在战斗中使用的道具 */
export function battleItems(g: GameState) {
  return Object.keys(g.player.inv).filter(id => ITEM[id]?.battle).map(id => ({ id, name: ITEM[id].name, icon: ITEM[id].icon, n: g.player.inv[id], skill: ITEM[id].battle! })).sort((a, b) => ITEM[b.id].grade - ITEM[a.id].grade);
}
export type BattleEnd = BattleResult & { used?: Record<string, number>; lifeCost?: number };
/** 战斗结束结算 */
export function finishBattle(g: GameState, pid: number, res: BattleEnd) {
  const pr = g.prompts.find(x => x.pid === pid); if (!pr || pr.t !== 'battle') return;
  const setup = pr.setup as BattleSetup & { loot?: string; rank?: string }, p = g.player; g.prompts = g.prompts.filter(x => x.pid !== pid);
  const s = calcStats(g), plv = lvOf(p.realm, p.stage), foe = setup.enemies[0], lines: string[] = [];
  p.hp = clamp(res.hpLeft, setup.lethal ? 0 : 1, s.hp); p.mp = clamp(res.mpLeft, 0, s.mp);
  for (const id in res.used ?? {}) { takeItem(g, id, Math.min(res.used![id], p.inv[id] ?? 0)); p.toxin = clamp(p.toxin + (ITEM[id]?.toxin ?? 0) * res.used![id], 0, 100); }
  if (res.lifeCost) { p.lifeBonus -= res.lifeCost; lines.push(`禁术反噬：寿元 -${res.lifeCost} 年`); }
  // 历练所得：熟练度、道路、感悟；装备磨损
  const diff = foe.lv - plv, k = clamp(1 + diff * 0.2, 0.2, 3);
  for (const id of p.skillBar) { gainProf(g, id, 6 * k); const d = TECH[id]; if (d?.path) addPath(g, d.path, 2 * k); }
  for (const e of equippedList(p)) if (e.dur > 0 && chance(g, 0.5)) e.dur = Math.max(0, e.dur - 1);
  g.hour = (g.hour + 1) % 12; bump(g, 'battles');
  const ctx = { npc: setup.npc, region: setup.region };
  const npc = setup.npc !== undefined ? g.world.npcs[setup.npc] : undefined;
  if (res.outcome === 'win') {
    bump(g, 'wins');
    if (p.realm >= 3) { const v = addInsight(g, clamp(3 * k, 0.5, 12) * (p.physique === 'bumie' ? 2 : 1)); lines.push(`实战感悟 +${v.toFixed(1)}%`); }
    if (setup.kind !== 'spar' && setup.kind !== 'arena') {
      const times = setup.rank === 'boss' ? 3 : setup.rank === 'elite' ? 2 : 1;
      lines.push(...grantLoot(g, setup.rank === 'boss' ? 'boss' : setup.loot ?? 'beast', foe.lv, times));
      if (foe.isBeast) bump(g, 'beastKills');
    }
    if (npc && npc.alive && setup.lethal && res.killed.includes(npc.id)) {
      // 杀人：夺其财物，结下因果
      const take = Math.round(npc.wealth * 0.6); npc.wealth -= take; addLingshi(g, take); lines.push(`夺得灵石 ${fmt(take)}`);
      const evilTarget = npc.evil > 30 || g.world.sects[npc.sect ?? '']?.align === 'demonic';
      p.karma += evilTarget ? 3 : -12; if (!evilTarget) { p.demon = clamp(p.demon + 4, 0, 100); p.rep.demonic += 5; } else p.rep.righteous += 5;
      if (p.physique === 'tunling') { const gain = Math.round(wealthAt(npc.realm) * 0); void gain; const days = 60 * (1 + Math.max(0, npc.realm - p.realm)); applyEffects(g, [{ t: 'xp', days }], ctx); p.demon = clamp(p.demon + 5, 0, 100); lines.push(`吞灵魔体：吞噬其修为（相当于 ${days} 日苦修），心魔滋长`); }
      if (hasPerk(p, 'demon', 0)) applyEffects(g, [{ t: 'xp', days: 15 }], ctx);
      killNpc(g, npc, `死于${p.name}之手`, 'player'); bump(g, 'kills');
      if (npc.realm >= 6) addHistory(g, { kind: 'death', text: `${p.name}于${REGION[setup.region]?.name ?? ''}斩杀${REALMS[npc.realm].name}修士${npc.name}。`, npc: npc.id, major: npc.realm >= 8 });
      p.rep.fame += npc.realm * 3;
    } else if (npc && npc.alive) { const r = relOf(g, npc.id); if (setup.kind === 'spar' || setup.kind === 'arena') { r.favor = clamp(r.favor + 3, -100, 100); npcBio(npc, g.day, `与${p.name}切磋，落败。`); } else { r.grudge = clamp(r.grudge + 25, 0, 100); npc.hurtUntil = g.day + 120; } }
    lines.push(...applyEffects(g, setup.win, ctx));
    log(g, `战胜了${foe.name}。`, 'battle');
    report(g, '战斗胜利', `${foe.name}倒下了。`, lines, 'good');
  } else if (res.outcome === 'lose') {
    bump(g, 'losses');
    lines.push(...applyEffects(g, setup.lose, ctx));
    if (setup.lethal) {
      // 人形对手未必下杀手：看性格与恩怨
      const mercy = npc && npc.alive && !['ruthless', 'scheming', 'wild'].includes(npc.personality) && (p.rel[npc.id]?.grudge ?? 0) < 40;
      if (mercy || (!foe.isBeast && !npc && chance(g, 0.35))) { const lost = Math.round(p.lingshi * 0.5); addLingshi(g, -lost); p.hp = 1; p.injury = clamp(p.injury + 40, 0, 100); if (npc) npc.wealth += lost; lines.push(`对方收走了你的储物袋：灵石 -${fmt(lost)}`, '重伤'); report(g, '落败', `${foe.name}没有取你性命。`, lines, 'bad'); }
      else pushPrompt(g, { t: 'death', cause: foe.isBeast ? `葬身${foe.name}之口` : `被${foe.name}所杀` });
    } else { p.hp = Math.max(1, Math.round(s.hp * 0.1)); p.injury = clamp(p.injury + 8, 0, 100); if (npc) { relOf(g, npc.id).favor += 1; npcBio(npc, g.day, `与${p.name}切磋，胜。`); } report(g, '落败', `你败给了${foe.name}。`, lines, 'bad'); }
    log(g, `败给了${foe.name}。`, 'bad');
  } else if (res.outcome === 'flee') {
    lines.push(...applyEffects(g, setup.flee ?? [], ctx)); if (chance(g, 0.3)) { p.injury = clamp(p.injury + 6, 0, 100); lines.push('逃遁时受了些伤'); }
    report(g, '脱身', `你甩开了${foe.name}。`, lines, 'info');
  } else if (res.outcome === 'talk') {
    if (npc) relOf(g, npc.id).favor += 2; report(g, '化干戈为玉帛', `一番交涉后，${foe.name}收起了兵刃。`, lines, 'info');
  } else {
    const lost = Math.round(p.lingshi * 0.3); addLingshi(g, -lost); if (npc) npc.wealth += lost; p.mood = clamp(p.mood - 8, 0, 100);
    report(g, '求饶', `你献上灵石，${foe.name}冷哼一声放你离去。`, [`灵石 -${fmt(lost)}`, '心境 -8'], 'bad');
  }
  clampVitals(g);
  void rand; void hashSeed; void powerAt; void lvName; void lawLv; void pathLv; void playerPower;
}
