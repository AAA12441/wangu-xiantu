// 物品 / 装备 / 配方 / 妖兽 / 掉落 数据一致性测试
import { describe, expect, it } from 'vitest';
import { BEAST, BEASTS, EQUIP, EQUIPS, ITEM, ITEMS, RECIPE, RECIPES, beastName, equipPrice, equipStats, itemName, itemsByCat, pillForBreak, randomAffixes } from '../src/data/items';
import { LOOT_TABLES, rollLoot } from '../src/data/loot';
import { gradeRealm } from '../src/data/realms';
import { REGIONS } from '../src/data/regions';
import { SECT } from '../src/data/sects';
import { BACKGROUNDS } from '../src/data/traits';
import type { Slot } from '../src/core/types';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const fam = (prefix: string, a: number, b: number) => range(a, b).map(i => prefix + i);
// 用 Vite 的 glob 列出素材文件（不依赖 node 类型）
const FILES = Object.keys(import.meta.glob('../public/assets/{items,equipment,ui}/*.png'));
const has = (dir: string, name: string) => FILES.includes(`../public/assets/${dir}/${name}.png`);
const fileOf = (icon: string) => ['items', 'equipment'].find(d => has(d, icon));

describe('物品库', () => {
  it('规范 id 全部存在且不重复', () => {
    const need = [
      ...fam('herb', 1, 9), ...fam('ore', 1, 8), ...fam('core', 1, 9), 'lingshi_ore', 'xianjing_ore', 'shard', 'chaos',
      ...fam('pill_qi', 1, 9), ...fam('pill_heal', 1, 6), ...fam('pill_mp', 1, 6), ...fam('pill_break', 4, 13), ...fam('pill_life', 1, 4),
      'pill_detox', 'pill_heart', 'pill_found', 'pill_trib', 'pill_insight', 'tali_escape', 'token_shengxian', 'token_shenyu', ...fam('seed', 1, 6),
    ];
    for (const id of need) expect(ITEM[id], id).toBeTruthy();
    expect(new Set(ITEMS.map(i => i.id)).size).toBe(ITEMS.length);
    expect(new Set(EQUIPS.map(i => i.id)).size).toBe(EQUIPS.length);
    expect(new Set(RECIPES.map(i => i.id)).size).toBe(RECIPES.length);
    for (const e of EQUIPS) expect(ITEM[e.id], `装备与物品 id 冲突 ${e.id}`).toBeUndefined();
  });
  it('字段完整：价格为正整数、有说明与来源、图标文件存在', () => {
    for (const i of ITEMS) {
      expect(Number.isInteger(i.price) && i.price > 0, i.id).toBe(true);
      expect(i.grade >= 1 && i.grade <= 10, i.id).toBe(true);
      expect(i.desc.length > 4 && (i.from ?? '').length > 2, i.id).toBe(true);
      expect(fileOf(i.icon), `缺图标 ${i.icon}`).toBeTruthy();
    }
    for (const e of EQUIPS) expect(fileOf(e.icon), `缺图标 ${e.icon}`).toBeTruthy();
    for (let k = 1; k <= 10; k++) expect(has('ui', `frame_g${k}`)).toBe(true);
  });
  it('没有多余或过期的图标文件', () => {
    const icons = new Set([...ITEMS.map(i => i.icon), ...EQUIPS.map(e => e.icon)]);
    const mine = FILES.filter(f => /\/(items|equipment)\//.test(f));
    expect(mine.length).toBe(icons.size);
    for (const f of mine) expect(icons.has(f.split('/').pop()!.slice(0, -4)), f).toBe(true);
  });
  it('同族价格随品阶单调不减', () => {
    const fams = [fam('herb', 1, 9), fam('ore', 1, 8), fam('core', 1, 9), fam('pill_qi', 1, 9), fam('pill_heal', 1, 6), fam('pill_mp', 1, 6),
      fam('pill_break', 4, 13), fam('pill_life', 1, 4), fam('seed', 1, 6), fam('tali_fire', 1, 4), fam('array_qi', 1, 4)];
    for (const f of fams) for (let i = 1; i < f.length; i++) {
      expect(ITEM[f[i]].price, f[i]).toBeGreaterThan(ITEM[f[i - 1]].price);
      expect(ITEM[f[i]].grade, f[i]).toBeGreaterThanOrEqual(ITEM[f[i - 1]].grade);
    }
    for (const cat of ['herb', 'ore', 'core', 'pill', 'talisman', 'array', 'treasure'] as const) {
      const byG = new Map<number, number[]>();
      for (const it of itemsByCat(cat)) byG.set(it.grade, [...(byG.get(it.grade) ?? []), it.price]);
      expect(byG.size).toBeGreaterThan(0);
    }
  });
  it('特殊字段合理', () => {
    for (let n = 4; n <= 13; n++) {
      const p = pillForBreak(n)!;
      expect(p.id).toBe(`pill_break${n}`);
      expect(p.breakPct! >= 0.12 && p.breakPct! <= 0.3).toBe(true);
    }
    expect(pillForBreak(3)).toBeUndefined();
    for (let k = 1; k <= 9; k++) { const u = ITEM[`pill_qi${k}`].use!; expect(u.t === 'xp' && u.days > 0 && u.maxRealm >= gradeRealm(k)).toBe(true); }
    for (const i of ITEMS) {
      if (i.cat === 'talisman') expect(i.battle, i.id).toBeTruthy();
      if (i.cat === 'array') expect(i.array, i.id).toBeTruthy();
      if (i.cat === 'seed') { expect(ITEM[i.grow!.out], i.id).toBeTruthy(); expect(i.grow!.n[0] <= i.grow!.n[1] && i.grow!.days > 0).toBe(true); }
      if (i.cat === 'egg') expect(BEAST[i.id.slice(4)], i.id).toBeTruthy();
      if (/^pill_(heal|mp)/.test(i.id)) expect(i.battle, i.id).toBeTruthy();
    }
    expect(itemName('herb1')).toBe(ITEM.herb1.name);
    expect(itemName('sword1')).toBe(EQUIP.sword1.name);
    expect(itemName('nope')).toBe('nope');
  });
  it('地图采集表与出身物品引用的 id 存在', () => {
    for (const reg of REGIONS) {
      for (const gth of reg.gather ?? []) expect(ITEM[gth.item], `${reg.id}:${gth.item}`).toBeTruthy();
      for (const b of reg.beasts ?? []) expect(BEAST[b], `${reg.id}:${b}`).toBeTruthy();
    }
    for (const b of BACKGROUNDS) for (const id of Object.keys(b.items)) expect(ITEM[id], id).toBeTruthy();
  });
});

describe('装备', () => {
  it('每个部位 1–8 阶都有可选装备', () => {
    const slots: Slot[] = ['weapon', 'armor', 'robe', 'accessory', 'flyer', 'storage', 'treasure'];
    for (const s of slots) {
      const gs = new Set(EQUIPS.filter(e => e.slot === s).map(e => e.grade));
      expect(gs.has(1), s).toBe(true);
      expect(Math.max(...gs), s).toBeGreaterThanOrEqual(8);
      // 允许空档，但不得连续缺两阶
      for (let g = 1; g <= 7; g++) expect(gs.has(g) || gs.has(g + 1), `${s} g${g}`).toBe(true);
    }
  });
  it('属性比例与来源标签合法，equipStats / equipPrice 有限且单调', () => {
    for (const e of EQUIPS) {
      expect(e.reqRealm <= gradeRealm(e.grade), e.id).toBe(true);
      if (e.slot === 'weapon') expect(e.atk! >= 0.15 && e.atk! <= 0.35, e.id).toBe(true);
      if (e.slot === 'armor') expect(e.def! >= 0.1 && e.def! <= 0.25 && e.hp! >= 0.5 && e.hp! <= 1.5, e.id).toBe(true);
      expect(e.src.length, e.id).toBeGreaterThan(0);
      for (const s of e.src) {
        if (s.startsWith('sect:')) expect(SECT[s.slice(5)], `${e.id} ${s}`).toBeTruthy();
        else expect(['shop', 'drop', 'forge', 'secret', 'boss', 'auction'], `${e.id} ${s}`).toContain(s);
      }
      if (e.skill) expect(e.skillName, e.id).toBeTruthy();
      let prev = 0;
      for (let q = 0; q <= 4; q++) {
        const st = equipStats(e, q, q * 3, q);
        for (const v of [st.atk, st.def, st.hp, st.spd]) expect(Number.isFinite(v) && v >= 0, e.id).toBe(true);
        for (const v of Object.values(st.mods)) if (typeof v === 'number') expect(Number.isFinite(v), e.id).toBe(true);
        const price = equipPrice(e, q);
        expect(Number.isFinite(price) && price > prev, e.id).toBe(true);
        prev = price;
      }
      expect(equipStats(e, 4, 10, 5).atk).toBeGreaterThanOrEqual(equipStats(e, 0, 0, 0).atk);
    }
    const n = EQUIPS.filter(e => e.natal).length;
    expect(n >= 12 && n <= 24).toBe(true);
  });
  it('randomAffixes 数量 = 品质，属性不重复，数值有限为正', () => {
    for (let g = 1; g <= 10; g++) for (let q = 0; q <= 4; q++) for (let seed = 1; seed <= 20; seed++) {
      const a = randomAffixes({ rng: seed * 7919 + g }, g, q);
      expect(a.length).toBe(q);
      expect(new Set(a.map(x => x.k)).size).toBe(a.length);
      for (const x of a) expect(Number.isFinite(x.v) && x.v > 0).toBe(true);
    }
  });
});

describe('配方', () => {
  it('材料与产物存在，成本低于产物价值', () => {
    for (const rc of RECIPES) {
      const outPrice = rc.isEquip ? equipPrice(EQUIP[rc.out], 0) : ITEM[rc.out]?.price;
      expect(outPrice, `${rc.id} 产物`).toBeTruthy();
      expect(!!rc.isEquip, rc.id).toBe(rc.kind === 'forge');
      expect(rc.lv >= 0 && rc.lv <= 9 && rc.days >= 1 && rc.n >= 1, rc.id).toBe(true);
      let cost = 0;
      for (const [id, n] of Object.entries(rc.mats)) { expect(ITEM[id], `${rc.id} 材料 ${id}`).toBeTruthy(); expect(n > 0).toBe(true); cost += ITEM[id].price * n; }
      expect(cost, rc.id).toBeLessThan(outPrice! * rc.n);
      // 材料品阶不得高于产物（道器所需的鸿蒙紫气除外）
      for (const id of Object.keys(rc.mats)) expect(ITEM[id].grade <= Math.max(rc.grade, 5) || rc.grade >= 9, `${rc.id} ${id}`).toBe(true);
    }
    const basics = RECIPES.filter(x => x.basic).length;
    expect(basics >= 3 && basics <= 5).toBe(true);
    expect(RECIPE.r_pill_qi1.basic).toBe(true);
    for (const e of EQUIPS) expect(!!RECIPE['r_' + e.id], e.id).toBe(e.src.includes('forge'));
    for (const i of itemsByCat('pill')) expect(RECIPE['r_' + i.id], i.id).toBeTruthy();
  });
});

describe('妖兽', () => {
  it('八种基础妖兽与名号', () => {
    expect(BEASTS.map(b => b.id)).toEqual(['wolf', 'snake', 'ape', 'bird', 'turtle', 'golem', 'ghost', 'dragon']);
    const fx = ['slash', 'bolt', 'flame', 'frost', 'thunder', 'wave', 'orb', 'beam', 'quake', 'void', 'heal', 'shield', 'dark', 'light', 'poison', 'wind', 'soul'];
    for (const b of BEASTS) {
      expect(b.art).toBe('beast_' + b.id); expect(b.bossArt).toBe('boss_' + b.id);
      expect(b.skills.length >= 2 && b.skills.length <= 3).toBe(true);
      for (const s of b.skills) expect(fx, `${b.id} ${s.name}`).toContain(s.skill.fx);
      expect(LOOT_TABLES.some(t => t.id === b.loot)).toBe(true);
      expect(b.lvMin >= 0 && b.lvMax <= 110 && b.lvMin < b.lvMax).toBe(true);
      const names = new Set<string>();
      for (const lv of [0, 14, 22, 30, 42, 50, 66, 90]) for (const rank of ['normal', 'elite', 'boss'] as const) { const n = beastName(b.id, lv, rank); expect(n.length).toBeGreaterThan(1); names.add(n); }
      expect(names.size).toBe(24);
    }
    expect(beastName('unknown', 5, 'normal').length).toBeGreaterThan(0);
  });
});

describe('掉落', () => {
  it('所有掉落表 × 等级 0–105 × 200 个种子：id 合法、数量为正整数、无 NaN', () => {
    const seen = new Set<string>();
    for (const t of LOOT_TABLES) for (let lv = 0; lv <= 105; lv++) for (let seed = 1; seed <= 200; seed++) {
      const r = { rng: seed * 2654435761 + lv * 97 };
      const res = rollLoot(r, t.id, lv, (seed * 37) % 101);
      expect(Number.isFinite(res.lingshi) && res.lingshi >= 0 && Number.isInteger(res.lingshi)).toBe(true);
      for (const [id, n] of Object.entries(res.items)) {
        if (!ITEM[id] || !Number.isInteger(n) || n <= 0) throw new Error(`${t.id} lv${lv}: ${id}×${n}`);
        seen.add(id);
      }
      for (const e of res.equips) if (!EQUIP[e.def] || !Number.isInteger(e.q) || e.q < 0 || e.q > 4) throw new Error(`${t.id} lv${lv}: 装备 ${e.def} q${e.q}`);
      if (t.id !== 'manual' && !Object.keys(res.items).length && !res.equips.length && res.lingshi <= 0) throw new Error(`${t.id} lv${lv} 空掉落`);
    }
    // 规范材料都能从掉落中获得
    for (const id of [...fam('herb', 1, 9), ...fam('ore', 1, 8), ...fam('core', 1, 9), 'shard', 'chaos', 'lingshi_ore', 'xianjing_ore']) expect(seen.has(id), id).toBe(true);
  }, 60000);
  it('确定性、气运有利、未知表与异常参数不崩', () => {
    expect(rollLoot({ rng: 42 }, 'boss', 40, 50)).toEqual(rollLoot({ rng: 42 }, 'boss', 40, 50));
    const count = (luck: number) => { let n = 0; for (let s = 1; s <= 3000; s++) n += rollLoot({ rng: s * 7919 }, 'boss', 40, luck).equips.length; return n; };
    expect(count(100)).toBeGreaterThan(count(0));
    for (const [lv, luck] of [[NaN, NaN], [-5, -100], [999, 999]] as const) {
      const res = rollLoot({ rng: 1 }, 'no_such_table', lv, luck);
      expect(Number.isFinite(res.lingshi)).toBe(true);
    }
  });
});
