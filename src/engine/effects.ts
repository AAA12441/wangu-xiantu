// 效果执行器：事件、战斗、任务等共用的 Effect DSL 的唯一解释处。返回给玩家看的结算文字。
import type { GameState, Effect, EventCtx, LawId, Slot } from '../core/types';
import { pick, ri, clamp, wpick, chance } from '../core/rng';
import { REALMS, wealthAt, lvOf, realmGrade, baseXpRate, GRADE_NAMES, QUALITY_NAMES } from '../data/realms';
import { REGION } from '../data/regions';
import { ATTR_NAMES, LAW, LAWS, PATH, PHYSIQUE, PHYSIQUES } from '../data/traits';
import { TECH, TECHS } from '../data/techniques';
import { ITEM, EQUIP, EQUIPS, randomAffixes } from '../data/items';
import { rollLoot } from '../data/loot';
import { fmt } from '../core/fmt';
import { addItem, addLingshi, makeEquip, giveEquip, addLaw, addPath, clampVitals, calcStats, modeCfg, collectMods } from './player';
import { addInsight, learnTech, cultRate } from './cultivate';
import { log, pushPrompt } from './state';
import { addHistory, killNpc, spawnNpc, npcBio } from './world';
import { startBattle } from './encounter';
import { relOf } from './relations';

/** 随机一门玩家未学、可用的功法 */
export function randomTech(g: GameState, grade?: number, kind?: string): string | null {
  const p = g.player, gr = grade ?? realmGrade(p.realm) + (chance(g, 0.15 + p.attrs.luck / 400) ? 1 : 0);
  let pool = TECHS.filter(t => !p.techs[t.id] && !t.src.includes('start') && (!kind || t.kind === kind) && Math.abs(t.grade - gr) <= 1 && !t.src.some(s => s.startsWith('sect:')));
  if (!pool.length) pool = TECHS.filter(t => !p.techs[t.id] && (!kind || t.kind === kind) && t.grade <= gr + 1);
  if (!pool.length) return null;
  return wpick(g, pool, t => (t.grade === gr ? 5 : t.grade < gr ? 3 : 1) * (p.roots.some(r => t.reqRoots?.includes(r.elem)) ? 2.5 : 1)).id;
}
/** 随机一件装备定义 */
export function randomEquipDef(g: GameState, grade?: number, slot?: Slot): string | null {
  const gr = clamp(grade ?? realmGrade(g.player.realm), 1, 10);
  let pool = EQUIPS.filter(e => (!slot || e.slot === slot) && e.grade === gr);
  if (!pool.length) pool = EQUIPS.filter(e => (!slot || e.slot === slot) && Math.abs(e.grade - gr) <= 1);
  return pool.length ? pick(g, pool).id : null;
}
export function grantEquip(g: GameState, def: string, q?: number): string {
  const d = EQUIP[def]; if (!d) return '';
  const quality = q ?? wpick(g, [0, 1, 2, 3, 4], k => [50, 28, 14, 6, 2][k] * (k >= 2 ? 1 + g.player.attrs.luck / 100 : 1));
  const e = makeEquip(g, def, quality, d.grade < 4 || chance(g, 0.6)); if (!e) return '';
  e.affixes = randomAffixes(g, d.grade, quality) as typeof e.affixes;
  giveEquip(g, e);
  return `获得${e.identified ? QUALITY_NAMES[quality] : '未鉴定的'}【${d.name}】`;
}
/** 发放掉落表 */
export function grantLoot(g: GameState, table: string, lv: number, times = 1): string[] {
  const p = g.player, lines: string[] = [], m = collectMods(g), items: Record<string, number> = {}; let ls = 0;
  for (let i = 0; i < times; i++) {
    const r = rollLoot(g, table, lv, clamp(p.attrs.luck + (m.lootPct ?? 0) * 50, 0, 100));
    for (const id in r.items) items[id] = (items[id] ?? 0) + r.items[id];
    ls += r.lingshi; for (const e of r.equips) { const s = grantEquip(g, e.def, e.q); if (s) lines.push(s); }
  }
  const k = modeCfg(g).loot * (1 + (m.lootPct ?? 0));
  if (ls > 0) { ls = Math.round(ls * k); addLingshi(g, ls); lines.unshift(`灵石 +${fmt(ls)}`); }
  for (const id in items) if (addItem(g, id, items[id])) lines.push(`${ITEM[id].name} ×${items[id]}`);
  return lines;
}
export function applyEffects(g: GameState, effects: Effect[], ctx: EventCtx): string[] {
  const p = g.player, out: string[] = [], lv = lvOf(p.realm, p.stage);
  const npc = (id?: number) => { const n = g.world.npcs[id ?? ctx.npc ?? -1]; return n; };
  for (const e of effects) {
    switch (e.t) {
      case 'item': if (addItem(g, e.id, e.n)) out.push(`${ITEM[e.id].name} ${e.n > 0 ? '×' + e.n : '-' + -e.n}`); break;
      case 'loot': out.push(...grantLoot(g, e.table, Math.max(0, lv + (e.lvOff ?? 0)), e.n ?? 1)); break;
      case 'lingshi': { let n = e.scale ? e.n * wealthAt(Math.max(1, p.realm)) : e.n; if (n < 0) n = -Math.min(p.lingshi, -n); n = Math.round(n); addLingshi(g, n); if (n) out.push(`灵石 ${n > 0 ? '+' : ''}${fmt(n)}`); break; }
      case 'xp': { const v = Math.round(baseXpRate(p.realm) * Math.max(0.5, cultRate(g).total) * e.days); p.xp = Math.max(0, p.xp + v); out.push(`修为 ${v >= 0 ? '+' : ''}${fmt(v)}`); break; }
      case 'insight': { const v = addInsight(g, e.n); if (p.realm >= 3) out.push(`瓶颈感悟 +${v.toFixed(1)}%`); break; }
      case 'hp': { const s = calcStats(g); p.hp = clamp(p.hp + s.hp * e.pct, 1, s.hp); out.push(e.pct < 0 ? `生命 -${Math.round(-e.pct * 100)}%` : `生命恢复 ${Math.round(e.pct * 100)}%`); break; }
      case 'injury': p.injury = clamp(p.injury + e.n, 0, 100); out.push(e.n > 0 ? `受伤（伤势 +${e.n}）` : `伤势 ${e.n}`); break;
      case 'life': p.lifeBonus += e.years; out.push(`寿元 ${e.years > 0 ? '+' : ''}${e.years} 年`); break;
      case 'attr': p.attrs[e.k] = clamp(p.attrs[e.k] + e.n, 1, 100); out.push(`${ATTR_NAMES[e.k]} ${e.n > 0 ? '+' : ''}${e.n}`); break;
      case 'mood': p.mood = clamp(p.mood + e.n, 0, 100); out.push(`心境 ${e.n > 0 ? '+' : ''}${e.n}`); break;
      case 'demon': { const n = e.n > 0 && p.talents.includes('jinghai') ? e.n * 0.6 : e.n; p.demon = clamp(p.demon + n, 0, 100); out.push(`心魔 ${n > 0 ? '+' : ''}${Math.round(n)}`); break; }
      case 'foundation': p.foundation = clamp(p.foundation + e.n, 0, 120); out.push(`道基 ${e.n > 0 ? '+' : ''}${e.n}`); break;
      case 'karma': p.karma += e.n; out.push(e.n > 0 ? `善业 +${e.n}` : `恶业 +${-e.n}`); break;
      case 'rep': p.rep[e.k] += e.n; out.push(`${{ righteous: '正道声望', demonic: '魔道声望', fame: '名望' }[e.k]} ${e.n > 0 ? '+' : ''}${e.n}`); break;
      case 'rel': { const n = npc(e.npc); if (!n) break; const r = relOf(g, n.id); const k = p.talents.includes('qinhe') ? 1.3 : 1;
        if (e.favor) { r.favor = clamp(r.favor + e.favor * (e.favor > 0 ? k : 1), -100, 100); out.push(`${n.name} 好感 ${e.favor > 0 ? '+' : ''}${Math.round(e.favor)}`); }
        if (e.trust) r.trust = clamp(r.trust + e.trust, -100, 100);
        if (e.grudge) { r.grudge = clamp(r.grudge + e.grudge, 0, 100); if (e.grudge > 0) out.push(`${n.name} 对你怀恨在心`); }
        if (e.debt) { r.debt = clamp(r.debt + e.debt, -100, 100); out.push(e.debt > 0 ? `${n.name} 欠你一份恩情` : `你欠 ${n.name} 一份恩情`); }
        break; }
      case 'tech': { const id = e.id && TECH[e.id] ? e.id : randomTech(g, e.grade, e.kind); if (!id) { addInsight(g, 5); out.push('所得功法你早已通晓，只多了几分印证'); break; } const err = learnTech(g, id); const d = TECH[id]; if (!err) out.push(`习得${GRADE_NAMES[d.grade]}功法《${d.name}》`); else { p.flags['pendingTech_' + id] = 1; out.push(`得到《${d.name}》玉简（${err}，暂存）`); } break; }
      case 'equip': { const def = e.def && EQUIP[e.def] ? e.def : randomEquipDef(g, e.grade, e.slot); if (def) { const s = grantEquip(g, def); if (s) out.push(s); } break; }
      case 'battle': startBattle(g, e.enemy, { win: e.win, lose: e.lose, lethal: e.lethal, title: e.title, npc: ctx.npc, region: ctx.region }); break;
      case 'flag': p.flags[e.k] = e.v; break;
      case 'later': p.later.push({ day: g.day + ri(g, e.days[0], e.days[1]), event: e.event, npc: e.keepNpc ? ctx.npc : undefined }); break;
      case 'log': log(g, e.text, 'info'); break;
      case 'history': addHistory(g, { kind: 'player', text: fill(g, e.text, ctx), major: true }); break;
      case 'law': { const id: LawId = e.law === 'random' ? pick(g, LAWS).id : e.law; const msg = addLaw(g, id, e.n); out.push(`${LAW[id].name}感悟 +${e.n}`); if (msg) out.push(msg); break; }
      case 'path': { const msg = addPath(g, e.id, e.n); out.push(`${PATH[e.id].name}之道 +${e.n}`); if (msg) out.push(msg); break; }
      case 'time': p.flags._pendingDays = (p.flags._pendingDays ?? 0) + e.days; break;
      case 'death': pushPrompt(g, { t: 'death', cause: e.cause }); break;
      case 'discover': if (REGION[e.region] && !p.discovered.includes(e.region)) { p.discovered.push(e.region); out.push(`发现新地点：${REGION[e.region].name}`); } break;
      case 'contrib': if (p.sect) { p.sect.contrib = Math.max(0, p.sect.contrib + e.n); out.push(`宗门贡献 ${e.n > 0 ? '+' : ''}${e.n}`); } break;
      case 'event': pushPrompt(g, { t: 'event', id: e.id, ctx }); break;
      case 'npc': { const n = npc(); if (e.op === 'spawn') { const s = spawnNpc(g, { region: ctx.region, realm: e.realm }); ctx.npc = s.id; relOf(g, s.id); break; } if (!n) break;
        if (e.op === 'kill') { killNpc(g, n, `死于${p.name}之手`, 'player'); }
        else if (e.op === 'heal') { n.hurtUntil = 0; npcBio(n, g.day, `为${p.name}所救。`); }
        else if (e.op === 'boost') { n.talent = clamp(n.talent + 8, 1, 100); n.prog = Math.min(1, n.prog + 0.3); }
        else if (e.op === 'meet') { n.known = true; relOf(g, n.id); }
        break; }
      case 'physique': { const cur = PHYSIQUE[p.physique]; const pool = PHYSIQUES.filter(x => x.rarity >= 3 && x.id !== p.physique); if (e.id && PHYSIQUE[e.id]) p.physique = e.id; else if (cur.rarity <= 2 && pool.length) p.physique = wpick(g, pool, x => [0, 0, 0, 6, 3, 1][x.rarity]).id; else { p.attrs.bone = clamp(p.attrs.bone + 3, 1, 100); out.push('体质已非凡品，仅根骨 +3'); break; } out.push(`体质觉醒：${PHYSIQUE[p.physique].name}`); break; }
      case 'sectRel': { const sid = e.sect ?? p.sect?.id; const s = sid ? g.world.sects[sid] : undefined; if (s) { p.flags['sectRel_' + s.id] = clamp((p.flags['sectRel_' + s.id] ?? 0) + e.n, -100, 100); out.push(`${s.name} 对你的态度 ${e.n > 0 ? '+' : ''}${e.n}`); } break; }
    }
  }
  clampVitals(g);
  return out;
}
/** 文本占位符替换 */
export function fill(g: GameState, text: string, ctx: EventCtx): string {
  const n = ctx.npc !== undefined ? g.world.npcs[ctx.npc] : undefined, reg = REGION[ctx.region];
  const sect = n?.sect ? g.world.sects[n.sect]?.name : reg?.sect ? g.world.sects[reg.sect]?.name : g.player.sect ? g.world.sects[g.player.sect.id]?.name : undefined;
  return text.replace(/\{npc\}/g, n?.name ?? '那名修士').replace(/\{region\}/g, reg?.name ?? '此地').replace(/\{sect\}/g, sect ?? '附近的宗门').replace(/\{name\}/g, g.player.name)
    .replace(/\{realm\}/g, n ? REALMS[n.realm].name : '').replace(/\{(\w+)\}/g, (m, k) => (ctx.vars && k in ctx.vars ? String(ctx.vars[k]) : m));
}
