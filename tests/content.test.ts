// 内容数据校验：功法、事件、名称生成器。
import { describe, expect, it } from 'vitest';
import type { DmgElem, Effect, EventWhen, PathId, StatusId, TechKind } from '../src/core/types';
import { TECHS, TECH, TECH_SPECIALS } from '../src/data/techniques';
import { EVENTS, EVENT } from '../src/data/events';
import { LOOT_TABLES } from '../src/data/events/dsl';
import { genName, genSecretName, genSectName, genTitle, genTreasureName, NAME_POOL_SIZE } from '../src/data/names';
import { SECTS } from '../src/data/sects';
import { PATHS } from '../src/data/traits';
import { gradeRealm } from '../src/data/realms';

const KINDS: TechKind[] = ['main', 'attack', 'defense', 'move', 'soul', 'forbidden', 'divine', 'aux', 'legacy'];
const ELEMS: DmgElem[] = ['metal', 'wood', 'water', 'fire', 'earth', 'wind', 'thunder', 'ice', 'light', 'dark', 'space', 'time', 'phys', 'soul', 'chaos'];
const STATUSES: StatusId[] = ['burn', 'poison', 'bleed', 'freeze', 'stun', 'slow', 'haste', 'shield', 'weak', 'vuln', 'seal', 'regen', 'fury', 'evade', 'reflect', 'fear', 'mark'];
const FX = ['slash', 'sword', 'swordqi', 'bolt', 'flame', 'frost', 'thunder', 'wave', 'orb', 'beam', 'quake', 'void', 'heal', 'shield', 'dark', 'light', 'poison', 'wind', 'soul', 'array', 'treasure', 'time', 'chaos'];
const PATH_IDS = PATHS.map(p => p.id) as PathId[];
const SECT_WORLD_GRADES: Record<number, [number, number]> = { 0: [1, 3], 1: [2, 5], 2: [4, 7], 3: [6, 8] };

describe('功法', () => {
  it('id 与名称唯一，TECH 索引完整', () => {
    expect(new Set(TECHS.map(t => t.id)).size).toBe(TECHS.length);
    expect(new Set(TECHS.map(t => t.name)).size).toBe(TECHS.length);
    for (const t of TECHS) expect(TECH[t.id]).toBe(t);
    expect(TECHS.length).toBeGreaterThanOrEqual(140);
  });
  it('初始功法存在并带 start 标签', () => {
    expect(TECH.tunaju.kind).toBe('main');
    expect(TECH.changquan.kind).toBe('attack');
    for (const id of ['tunaju', 'changquan']) expect(TECH[id].src).toContain('start');
  });
  it('每个品阶、每种类别都有功法；帝阶道阶稀少；神通不低于天阶', () => {
    for (let g = 1; g <= 10; g++) expect(TECHS.filter(t => t.grade === g).length, `grade ${g}`).toBeGreaterThan(0);
    for (const k of KINDS) expect(TECHS.filter(t => t.kind === k).length, k).toBeGreaterThanOrEqual(5);
    expect(TECHS.filter(t => t.grade >= 9).length).toBeLessThanOrEqual(10);
    for (const t of TECHS) if (t.kind === 'divine') expect(t.grade, t.id).toBeGreaterThanOrEqual(5);
  });
  it('基本字段合法', () => {
    for (const t of TECHS) {
      expect(t.grade >= 1 && t.grade <= 10 && Number.isInteger(t.grade), t.id).toBe(true);
      expect(t.desc.length, t.id).toBeGreaterThanOrEqual(12);
      expect(t.src.length, t.id).toBeGreaterThan(0);
      expect(t.reqRealm, t.id).toBeLessThanOrEqual(gradeRealm(t.grade));
      expect(t.reqRealm, t.id).toBeGreaterThanOrEqual(Math.max(0, gradeRealm(t.grade) - 1));
      if (t.kind === 'main') { expect(t.cult, t.id).toBeGreaterThanOrEqual(0.9); expect(t.cult, t.id).toBeLessThanOrEqual(1.4); }
      if (t.kind === 'aux') { expect(t.skill, t.id).toBeUndefined(); expect(t.mods || t.special, t.id).toBeTruthy(); }
      if (t.kind === 'soul') expect(t.skill?.elem, t.id).toBe('soul');
      if (t.kind === 'forbidden') expect((t.skill?.hpCost ?? 0) > 0 || (t.skill?.lifeCost ?? 0) > 0, t.id).toBe(true);
      if (t.path) expect(PATH_IDS, t.id).toContain(t.path);
      for (const s of t.src) expect(/^(shop|drop|event|legacy|secret|auction|start|sect:[a-z]+)$/.test(s), `${t.id}:${s}`).toBe(true);
    }
  });
  it('坊市功法限于凡阶—地阶', () => {
    for (const t of TECHS) if (t.src.includes('shop')) expect(t.grade, t.id).toBeLessThanOrEqual(4);
  });
  it('主修功法被动加成总量适度', () => {
    for (const t of TECHS) {
      if (t.kind !== 'main') continue;
      let sum = 0;
      for (const [k, v] of Object.entries(t.mods ?? {})) {
        if (k === 'lifespan') continue;
        if (typeof v === 'number') sum += v; else for (const x of Object.values(v as Record<string, number>)) sum += x;
      }
      expect(sum, t.id).toBeLessThanOrEqual(0.04 + 0.03 * t.grade + 1e-9);
    }
  });
  it('技能数值在约定范围内', () => {
    for (const t of TECHS) {
      const s = t.skill; if (!s) continue;
      expect(s.mp >= 0.04 && s.mp <= 0.25, `${t.id} mp`).toBe(true);
      expect(Number.isInteger(s.cd) && s.cd >= 0 && s.cd <= 6, `${t.id} cd`).toBe(true);
      expect(FX, `${t.id} fx`).toContain(s.fx);
      expect(ELEMS, t.id).toContain(s.elem);
      const total = s.power * (s.hits ?? 1);
      if (s.kind === 'dmg') {
        // 禁术以气血 / 寿元为代价，上限放宽
        const cap = (s.target === 'all' ? 1.0 + 0.14 * t.grade : 1.5 + 0.22 * t.grade) + (t.kind === 'forbidden' ? 0.6 : 0);
        expect(total, `${t.id} power`).toBeGreaterThanOrEqual(s.target === 'all' ? 0.6 : 1.0);
        expect(total, `${t.id} power`).toBeLessThanOrEqual(Math.min(3.6, cap) + 1e-9);
      } else if (s.kind === 'heal' || s.kind === 'shield') {
        expect(total > 0 && total <= 3.6, `${t.id} power`).toBe(true);
      } else {
        expect(s.power, t.id).toBe(0); expect(s.status, t.id).toBeTruthy();
      }
      if (s.pierce !== undefined) expect(s.pierce > 0 && s.pierce <= 1, t.id).toBe(true);
      if (s.hpCost !== undefined) expect(s.hpCost > 0 && s.hpCost <= 0.5, t.id).toBe(true);
      if (s.status) {
        expect(STATUSES, t.id).toContain(s.status.id);
        expect(s.status.chance > 0 && s.status.chance <= 1 && s.status.turns >= 1 && s.status.turns <= 5, t.id).toBe(true);
      }
    }
  });
  it('十五种伤害属性都有从低阶到高阶的攻击手段', () => {
    for (const e of ELEMS) {
      const l = TECHS.filter(t => t.skill?.kind === 'dmg' && t.skill.elem === e).map(t => t.grade);
      expect(l.length, e).toBeGreaterThanOrEqual(3);
      expect(Math.min(...l), `${e} low`).toBeLessThanOrEqual(4);
      expect(Math.max(...l), `${e} high`).toBeGreaterThanOrEqual(6);
    }
  });
  it('十七种状态、全部特效 key、各类目标与技能类型都被用到', () => {
    const sk = TECHS.map(t => t.skill).filter(Boolean).map(s => s!);
    for (const id of STATUSES) expect(sk.some(s => s.status?.id === id), id).toBe(true);
    for (const f of FX) expect(sk.some(s => s.fx === f), f).toBe(true);
    for (const tg of ['one', 'all', 'self', 'ally']) expect(sk.some(s => s.target === tg), tg).toBe(true);
    for (const k of ['dmg', 'heal', 'shield', 'buff', 'debuff']) expect(sk.some(s => s.kind === k), k).toBe(true);
    expect(sk.some(s => (s.hits ?? 1) >= 3)).toBe(true);
    expect(sk.some(s => s.cd === 0)).toBe(true);
    expect(sk.some(s => s.cd >= 5)).toBe(true);
    expect(sk.some(s => s.lifeCost)).toBe(true);
  });
  it('十五条道路各有成体系的功法阶梯', () => {
    for (const p of PATH_IDS) {
      const l = TECHS.filter(t => t.path === p);
      expect(l.length, p).toBeGreaterThanOrEqual(5);
      const gs = l.map(t => t.grade);
      expect(Math.max(...gs) - Math.min(...gs), p).toBeGreaterThanOrEqual(3);
    }
    const body = TECHS.filter(t => t.path === 'body' && t.kind === 'main');
    expect(body.length).toBeGreaterThanOrEqual(4);
    for (const t of body) expect((t.mods?.hpPct ?? 0) > 0 && (t.mods?.defPct ?? 0) > 0, t.id).toBe(true);
    expect(TECHS.filter(t => t.path === 'poison' && t.skill?.status?.id === 'poison').length).toBeGreaterThanOrEqual(3);
    for (const p of ['alchemy', 'forge', 'formation', 'talisman'] as PathId[])
      expect(TECHS.some(t => t.path === p && t.kind === 'aux' && (t.mods?.craftPct ?? 0) > 0), p).toBe(true);
  });
  it('每个宗门有 5–9 门功法，品阶符合其所在世界', () => {
    const sectIds = new Set(SECTS.map(s => s.id));
    for (const t of TECHS) for (const s of t.src) if (s.startsWith('sect:')) expect(sectIds.has(s.slice(5)), `${t.id}:${s}`).toBe(true);
    for (const s of SECTS) {
      const l = TECHS.filter(t => t.src.includes('sect:' + s.id));
      expect(l.length, s.id).toBeGreaterThanOrEqual(5);
      expect(l.length, s.id).toBeLessThanOrEqual(9);
      const [lo, hi] = SECT_WORLD_GRADES[s.world];
      for (const t of l) expect(t.grade >= lo && t.grade <= hi, `${s.id}/${t.id}`).toBe(true);
      expect(l.some(t => t.kind === 'main'), `${s.id} main`).toBe(true);
      expect(l.some(t => t.path === s.path), `${s.id} path`).toBe(true);
      if (s.elem) expect(l.some(t => t.elem === s.elem || t.skill?.elem === s.elem), `${s.id} elem`).toBe(true);
    }
  });
  it('special 标识均有说明且都被使用，总数不超过 25', () => {
    const keys = Object.keys(TECH_SPECIALS);
    expect(keys.length).toBeLessThanOrEqual(25);
    for (const t of TECHS) if (t.special) expect(keys, t.id).toContain(t.special);
    for (const k of keys) { expect(TECHS.some(t => t.special === k), k).toBe(true); expect(TECH_SPECIALS[k].length).toBeGreaterThan(5); }
  });
});

// ───────────────────────── 事件 ─────────────────────────
const ITEM_RE = /^(herb[1-9]|ore[1-8]|core[1-9]|lingshi_ore|xianjing_ore|shard|chaos|token_shengxian|pill_qi[1-9]|pill_heal[1-6]|pill_mp[1-6]|pill_break([4-9]|1[0-3])|pill_life[1-4]|pill_detox|pill_heart|pill_found|pill_trib|pill_insight)$/;
const BEASTS = ['wolf', 'snake', 'ape', 'bird', 'turtle', 'golem', 'ghost', 'dragon'];
const ARTS = /^(cover|bg_break|bg_death|map_[0-3]|scene_(village|city|market|sect|mount|forest|mine|cave|ruin|forbidden|star|t2|t3)|trib_(thunder|heart|five|nine|immortal|dao|chaos|emperor|ancient))$/;
/** 展开所有效果（含战斗胜负分支） */
function flat(effects: Effect[], out: Effect[] = []): Effect[] {
  for (const e of effects) { out.push(e); if (e.t === 'battle') { flat(e.win ?? [], out); flat(e.lose ?? [], out); } }
  return out;
}
const allEffects = (id?: string) => EVENTS.filter(e => !id || e.id === id).flatMap(e => e.choices.flatMap(c => c.outcomes.flatMap(o => flat(o.effects))));

describe('事件', () => {
  it('id 唯一，EVENT 索引完整，总数达标', () => {
    expect(new Set(EVENTS.map(e => e.id)).size).toBe(EVENTS.length);
    for (const e of EVENTS) expect(EVENT[e.id]).toBe(e);
    expect(EVENTS.length).toBeGreaterThanOrEqual(110);
  });
  it('各场合数量达标', () => {
    const min: Record<EventWhen, number> = { explore: 35, travel: 12, cultivate: 12, city: 14, sect: 12, karma: 14, world: 6, secret: 8, cave: 5 };
    for (const [w, n] of Object.entries(min)) expect(EVENTS.filter(e => e.when.includes(w as EventWhen)).length, w).toBeGreaterThanOrEqual(n);
  });
  it('探索事件覆盖所有野外地貌', () => {
    for (const rt of ['forest', 'mountain', 'mine', 'battlefield', 'cave', 'ruin', 'demon', 'island', 'forbidden', 'rift', 'star', 'tomb', 'road'])
      expect(EVENTS.filter(e => e.when.includes('explore') && e.cond?.regionTypes?.includes(rt as never)).length, rt).toBeGreaterThanOrEqual(2);
  });
  it('结构合法：2–5 个选项，每个选项 1–4 个正权重结果，文本非空', () => {
    for (const e of EVENTS) {
      expect(e.title.length > 0 && e.text.length >= 30, e.id).toBe(true);
      expect(e.when.length, e.id).toBeGreaterThan(0);
      expect(e.w, e.id).toBeGreaterThan(0);
      expect(e.choices.length >= 2 && e.choices.length <= 5, `${e.id} choices`).toBe(true);
      if (e.art) expect(ARTS.test(e.art), `${e.id} art`).toBe(true);
      if (e.cond?.realmMin !== undefined && e.cond.realmMax !== undefined) expect(e.cond.realmMin, e.id).toBeLessThanOrEqual(e.cond.realmMax);
      for (const c of e.choices) {
        expect(c.text.length, e.id).toBeGreaterThan(0);
        expect(c.outcomes.length >= 1 && c.outcomes.length <= 4, `${e.id}/${c.text}`).toBe(true);
        for (const o of c.outcomes) {
          expect(o.w, `${e.id}/${c.text}`).toBeGreaterThan(0);
          expect(o.text.length, `${e.id}/${c.text}`).toBeGreaterThan(5);
        }
      }
      // 至少有一个不带条件的选项，保证事件总能被应对
      expect(e.choices.some(c => !c.req), `${e.id} free choice`).toBe(true);
    }
  });
  it('{npc} 占位符只出现在带 NPC 上下文的事件里', () => {
    for (const e of EVENTS) {
      const texts = [e.text, ...e.choices.flatMap(c => [c.text, ...c.outcomes.map(o => o.text)])];
      if (texts.some(t => t.includes('{npc}'))) expect(e.npc !== undefined || e.cond?.needNpc === true, e.id).toBe(true);
      for (const t of texts) for (const m of t.match(/\{[a-z]+\}/g) ?? []) expect(['{npc}', '{region}', '{sect}', '{name}'], `${e.id} ${m}`).toContain(m);
    }
  });
  it('karma 事件只挂在 karma 场合；所有 later / event 目标存在且为 karma 事件', () => {
    for (const e of EVENTS) if (e.when.includes('karma')) expect(e.when, e.id).toEqual(['karma']);
    const targets = new Set<string>();
    for (const ef of allEffects()) {
      if (ef.t === 'later') {
        targets.add(ef.event);
        expect(EVENT[ef.event], ef.event).toBeTruthy();
        expect(EVENT[ef.event].when, ef.event).toEqual(['karma']);
        expect(ef.days[0] > 0 && ef.days[0] <= ef.days[1], ef.event).toBe(true);
      }
      if (ef.t === 'event') expect(EVENT[ef.id], ef.id).toBeTruthy();
    }
    // 每个 karma 事件都有来路（引擎直接触发的三个除外）
    const engineFired = ['karma_revenge', 'karma_past_foe', 'karma_past_friend'];
    for (const id of engineFired) expect(EVENT[id]?.when, id).toEqual(['karma']);
    for (const e of EVENTS) if (e.when.includes('karma') && !engineFired.includes(e.id)) expect(targets.has(e.id), `${e.id} unreachable`).toBe(true);
  });
  it('效果引用的物品、掉落表、妖兽、功法均合法，数值不离谱', () => {
    for (const e of EVENTS) for (const ef of allEffects(e.id)) {
      const tag = `${e.id}:${ef.t}`;
      switch (ef.t) {
        case 'item': expect(ITEM_RE.test(ef.id), `${tag} ${ef.id}`).toBe(true); expect(ef.n !== 0 && Number.isInteger(ef.n), tag).toBe(true); break;
        case 'loot': expect(LOOT_TABLES as string[], `${tag} ${ef.table}`).toContain(ef.table); break;
        case 'lingshi': expect(ef.scale === true && Math.abs(ef.n) <= 1.5 && ef.n !== 0, `${tag} ${ef.n}`).toBe(true); break;
        case 'xp': expect(Math.abs(ef.days) <= 400 && ef.days !== 0, tag).toBe(true); break;
        case 'insight': expect(ef.n >= -5 && ef.n <= 30, tag).toBe(true); break;
        case 'injury': expect(ef.n >= -40 && ef.n <= 60, tag).toBe(true); break;
        case 'hp': expect(Math.abs(ef.pct) <= 0.8, tag).toBe(true); break;
        case 'time': expect(ef.days > 0 && ef.days <= 180, tag).toBe(true); break;
        case 'attr': expect(Math.abs(ef.n) <= 3, tag).toBe(true); break;
        case 'tech': if (ef.id) expect(TECH[ef.id], `${tag} ${ef.id}`).toBeTruthy(); if (ef.grade) expect(ef.grade >= 1 && ef.grade <= 10, tag).toBe(true); break;
        case 'battle': {
          const k = ef.enemy.kind;
          expect(k === 'npc' || k === 'human' || BEASTS.includes(k), `${tag} ${k}`).toBe(true);
          if (k === 'npc') expect(e.npc !== undefined || e.cond?.needNpc === true, `${tag} npc ctx`).toBe(true);
          expect(Math.abs(ef.enemy.lvOff ?? 0) <= 4, tag).toBe(true);
          expect((ef.win?.length ?? 0) + (ef.lose?.length ?? 0), tag).toBeGreaterThan(0);
          break;
        }
        case 'rel': case 'npc': if (ef.t === 'npc' && ef.op === 'spawn') break; expect(e.npc !== undefined || e.cond?.needNpc === true, `${tag} needs npc`).toBe(true); break;
        default: break;
      }
    }
  });
  it('choice.req 中的物品与道路合法；消耗物品的选项以 hasItem 把关', () => {
    for (const e of EVENTS) for (const c of e.choices) {
      if (c.req?.hasItem) expect(ITEM_RE.test(c.req.hasItem), `${e.id} ${c.req.hasItem}`).toBe(true);
      if (c.req?.path) expect(PATH_IDS, e.id).toContain(c.req.path);
      for (const o of c.outcomes) for (const ef of flat(o.effects))
        if (ef.t === 'item' && ef.n < 0) expect(c.req?.hasItem, `${e.id}/${c.text} consumes ${ef.id}`).toBe(ef.id);
    }
  });
  it('死亡只出现在有风险提示的选项里，且不是该选项的唯一结果', () => {
    for (const e of EVENTS) for (const c of e.choices) {
      const deadly = c.outcomes.filter(o => o.effects.some(x => x.t === 'death'));
      if (!deadly.length) continue;
      expect(c.hint, `${e.id}/${c.text}`).toBeTruthy();
      const total = c.outcomes.reduce((s, o) => s + o.w, 0);
      expect(deadly.reduce((s, o) => s + o.w, 0) / total, `${e.id}/${c.text}`).toBeLessThanOrEqual(0.2);
    }
  });
  it('凡人阶段（先天及以下）有足够的专属内容：发现修行、首部功法、升仙令', () => {
    const open = EVENTS.filter(e => !e.when.includes('karma') && (e.cond?.realmMin ?? 0) <= 3);
    expect(open.length).toBeGreaterThanOrEqual(15);
    const mortal = EVENTS.filter(e => e.cond?.realmMax !== undefined && e.cond.realmMax <= 4 && (e.cond.realmMin ?? 0) <= 3);
    expect(mortal.length).toBeGreaterThanOrEqual(10);
    const eff = mortal.flatMap(e => allEffects(e.id));
    expect(eff.filter(x => x.t === 'item' && x.id === 'token_shengxian').length).toBeGreaterThanOrEqual(4);
    expect(eff.filter(x => x.t === 'tech' && x.kind === 'main').length).toBeGreaterThanOrEqual(4);
    expect(eff.some(x => x.t === 'flag' && x.k === 'knows_qi')).toBe(true);
  });
  it('没有「无脑最优」：多数事件同时存在带风险 / 代价的选项', () => {
    const risky = (e: Effect) => e.t === 'battle' || e.t === 'death' || (e.t === 'injury' && e.n > 0) || (e.t === 'lingshi' && e.n < 0)
      || (e.t === 'demon' && e.n > 0) || (e.t === 'karma' && e.n < 0) || (e.t === 'life' && e.years < 0) || (e.t === 'mood' && e.n < 0)
      || e.t === 'time' || (e.t === 'item' && e.n < 0) || (e.t === 'xp' && e.days < 0) || (e.t === 'hp' && e.pct < 0) || (e.t === 'rel' && ((e.favor ?? 0) < 0 || (e.grudge ?? 0) > 0));
    let withCost = 0;
    for (const e of EVENTS) if (e.choices.filter(c => c.outcomes.some(o => flat(o.effects).some(risky))).length >= 2) withCost++;
    expect(withCost / EVENTS.length).toBeGreaterThan(0.8);
  });
});

// ───────────────────────── 名称 ─────────────────────────
describe('名称生成', () => {
  it('字库规模达标', () => {
    expect(NAME_POOL_SIZE.surnames).toBeGreaterThanOrEqual(120);
    expect(NAME_POOL_SIZE.compound).toBeGreaterThanOrEqual(20);
    expect(NAME_POOL_SIZE.given).toBeGreaterThanOrEqual(200);
    expect(NAME_POOL_SIZE.male).toBeGreaterThanOrEqual(60);
    expect(NAME_POOL_SIZE.female).toBeGreaterThanOrEqual(60);
  });
  it('genName 同种子结果一致，2000 次重复率低于 8%', () => {
    const draw = (seed: number) => { const r = { rng: seed }; return Array.from({ length: 2000 }, (_, i) => genName(r, (i % 2) as 0 | 1)); };
    const a = draw(20240607), b = draw(20240607);
    expect(a).toEqual(b);
    expect(draw(7)).not.toEqual(a);
    for (const seed of [1, 42, 20240607]) {
      const l = draw(seed);
      expect(1 - new Set(l).size / l.length, `seed ${seed}`).toBeLessThan(0.08);
      for (const n of l) expect(n.length >= 2 && n.length <= 4 && /^[一-鿿]+$/.test(n), n).toBe(true);
    }
  });
  it('500 个 NPC 的姓名极少撞名', () => {
    const r = { rng: 99 }; const l = Array.from({ length: 500 }, (_, i) => genName(r, (i % 2) as 0 | 1));
    expect(l.length - new Set(l).size).toBeLessThanOrEqual(10);
  });
  it('法宝、宗门、秘境、称号生成器可用且确定', () => {
    const run = () => {
      const r = { rng: 1234 }; const out: string[] = [];
      for (let g = 1; g <= 10; g++) out.push(genTreasureName(r, g));
      for (let i = 0; i < 20; i++) out.push(genSectName(r), genSecretName(r));
      for (const p of PATH_IDS) out.push(genTitle(r, p));
      return out;
    };
    const a = run();
    expect(run()).toEqual(a);
    for (const s of a) expect(s.length >= 2 && s.length <= 8 && /^[一-鿿]+$/.test(s), s).toBe(true);
    const r = { rng: 5 };
    const sects = new Set(Array.from({ length: 200 }, () => genSectName(r)));
    expect(sects.size).toBeGreaterThan(170);
    expect(genTreasureName({ rng: 3 }, 0).length).toBeGreaterThan(0);
    expect(genTreasureName({ rng: 3 }, 99).length).toBeGreaterThan(0);
  });
});
