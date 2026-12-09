import { describe, it, expect } from 'vitest';
import registry from '../src/assets/registry.gen.json';
import type { GameState, NPC } from '../src/core/types';
import {
  ANIMS, FRAME_W, FRAME_H, SHEET_COLS, SHEET_ROWS, OUTFITS, HAIR_COUNT, HAIR_BALD, SKIN_TONES, HAIR_COLORS, MARKERS,
  frameOf, animDuration, rampOf, mixHex, auraOfRealm, appearanceOfNpc, appearanceOfPlayer, layersOf, sheetKey, recolorMap, getCharSheet,
  type CharAnim,
} from '../src/render/characters';
import { SECT_THEME } from '../src/data/sects';
import { ELEM_COLORS } from '../src/data/traits';
import { REALMS } from '../src/data/realms';

const HEX = /^#[0-9a-f]{6}$/;
const npcOf = (over: Partial<NPC> = {}): NPC => ({
  id: 7, name: '甲', sex: 0, portrait: 3, born: -20 * 360, realm: 4, stage: 0, prog: 0, lifeBonus: 0, talent: 50,
  attrs: {} as NPC['attrs'], elem: 'fire', personality: 'righteous', goal: 'dao', path: 'sword', rank: 1, loc: 'x', wealth: 0, gear: 1, craft: 0,
  rel: {}, disciples: [], alive: true, bio: [], kills: 0, fame: 0, evil: 0, hurtUntil: 0, next: 0, ...over,
});
const gameOf = (player: Record<string, unknown> = {}): GameState => ({
  day: 0, world: { sects: {} },
  player: { sex: 0, portrait: 2, born: -18 * 360, lifeBonus: 0, realm: 0, roots: [{ elem: 'wood', purity: 50 }], physique: 'fan', equipped: {}, paths: {}, ...player },
} as unknown as GameState);

describe('人物帧表', () => {
  it('所有动画都落在 8×5 的表内且互不重叠', () => {
    const used = new Set<string>();
    for (const [name, a] of Object.entries(ANIMS)) {
      expect(a.row).toBeGreaterThanOrEqual(0); expect(a.row).toBeLessThan(SHEET_ROWS);
      expect(a.from + a.n).toBeLessThanOrEqual(SHEET_COLS); expect(a.fps).toBeGreaterThan(0);
      for (let i = 0; i < a.n; i++) { const k = a.row + ':' + (a.from + i); expect(used.has(k), name).toBe(false); used.add(k); }
    }
    expect(FRAME_W).toBe(32); expect(FRAME_H).toBe(48);
  });
  it('frameOf 按帧率循环，对异常时间有兜底', () => {
    expect(frameOf('walk_down', 0)).toEqual({ col: 0, row: 0 });
    expect(frameOf('walk_down', 1 / 8 + 0.001)).toEqual({ col: 1, row: 0 });
    expect(frameOf('walk_down', 4 / 8 + 0.001)).toEqual({ col: 0, row: 0 });
    expect(frameOf('idle_side', 0.6)).toEqual({ col: 5, row: 1 });
    expect(frameOf('attack', 0.25)).toEqual({ col: 2, row: 3 });
    expect(frameOf('cast', 0)).toEqual({ col: 3, row: 3 });
    expect(frameOf('hurt', 99)).toEqual({ col: 6, row: 3 });
    expect(frameOf('dead', 5)).toEqual({ col: 7, row: 3 });
    expect(frameOf('meditate', 0)).toEqual({ col: 0, row: 4 });
    expect(frameOf('fly', 0.2)).toEqual({ col: 3, row: 4 });
    expect(frameOf('breakthrough', 0)).toEqual({ col: 4, row: 4 });
    expect(frameOf('walk_up', NaN)).toEqual({ col: 0, row: 2 });
    expect(frameOf('walk_up', -3)).toEqual({ col: 0, row: 2 });
    for (const anim of Object.keys(ANIMS) as CharAnim[]) for (let t = 0; t < 3; t += 0.037) {
      const f = frameOf(anim, t), a = ANIMS[anim];
      expect(f.row).toBe(a.row); expect(f.col).toBeGreaterThanOrEqual(a.from); expect(f.col).toBeLessThan(a.from + a.n);
    }
    expect(animDuration('attack')).toBeCloseTo(0.3);
  });
});

describe('换色', () => {
  it('rampOf 生成由暗到亮的 4 阶合法颜色', () => {
    const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); };
    const all = Object.values(SECT_THEME).flatMap(t => [t.c1, t.c2]).concat(['#000000', '#ffffff', '#05080a', 'bad']);
    for (const c of all) {
      const r = rampOf(c); expect(r).toHaveLength(4);
      for (const h of r) expect(h).toMatch(HEX);
      for (let i = 1; i < 4; i++) expect(lum(r[i]), c).toBeGreaterThan(lum(r[i - 1]));
    }
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
  it('标记色互不重复，换色表覆盖全部 16 个标记色', () => {
    const all = Object.values(MARKERS).flat();
    expect(new Set(all).size).toBe(16);
    const m = recolorMap({ sex: 0, skin: 0, hair: 0, hairColor: 0, outfit: 'robe', c1: '#4a7ab8', c2: '#e9e4d4' });
    expect(m.size).toBe(16);
    for (const c of all) expect(m.has(parseInt(c.slice(1), 16))).toBe(true);
    expect(SKIN_TONES.length).toBeGreaterThanOrEqual(4); expect(HAIR_COLORS.length).toBeGreaterThanOrEqual(6);
    expect(OUTFITS.length).toBeGreaterThanOrEqual(7); expect(HAIR_COUNT).toBeGreaterThanOrEqual(8);
  });
});

describe('外观推导', () => {
  it('同一 NPC 的外观是确定的，且字段合法', () => {
    const g = gameOf();
    for (let id = 1; id <= 300; id++) {
      const n = npcOf({ id, sex: (id % 2) as 0 | 1, portrait: id % 16, realm: id % 20, rank: id % 9, sect: id % 3 ? Object.keys(SECT_THEME)[id % 17] : undefined,
        path: (['sword', 'spell', 'body', 'soul', 'demon', 'alchemy', 'talisman', 'formation', 'buddha', 'beast'] as const)[id % 10],
        personality: (['righteous', 'ruthless', 'cautious', 'proud', 'wild'] as const)[id % 5] });
      const a = appearanceOfNpc(n, g), b = appearanceOfNpc({ ...n }, g);
      expect(a).toEqual(b);
      expect(a.sex).toBe(n.sex); expect(OUTFITS as readonly string[]).toContain(a.outfit);
      expect(a.c1).toMatch(HEX); expect(a.c2).toMatch(HEX); expect(a.auraColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(a.hair).toBeGreaterThanOrEqual(0); expect(a.hair).toBeLessThan(HAIR_COUNT);
      expect(a.skin).toBeLessThan(SKIN_TONES.length); expect(a.hairColor).toBeLessThan(HAIR_COLORS.length);
      expect(a.aura).toBe(auraOfRealm(n.realm));
      expect(sheetKey(a)).toBe(sheetKey(b));
    }
  });
  it('宗门制服、道途武器、境界灵气', () => {
    const g = gameOf();
    const sw = appearanceOfNpc(npcOf({ sect: 'luoxia', realm: 4 }), g);
    expect(sw.outfit).toBe('robe'); expect(sw.c1).toBe(SECT_THEME.luoxia.c1); expect(sw.c2).toBe(SECT_THEME.luoxia.c2);
    expect(sw.weapon).toBe('sword'); expect(sw.aura).toBe(1); expect(sw.auraColor).toBe(ELEM_COLORS.fire);
    expect(appearanceOfNpc(npcOf({ sect: 'tianjian', realm: 6, rank: 6 }), g).outfit).toBe('fayi');
    expect(appearanceOfNpc(npcOf({ sect: 'tianjian', realm: 9, rank: 2 }), g).outfit).toBe('fayi');
    expect(appearanceOfNpc(npcOf({ sect: 'xuesha', path: 'demon' }), g)).toMatchObject({ outfit: 'demon', weapon: 'blade' });
    const monk = appearanceOfNpc(npcOf({ sect: 'jinchan', path: 'buddha', realm: 9 }), g);
    expect(monk).toMatchObject({ outfit: 'monk', hair: HAIR_BALD, acc: 'halo', aura: 3 });
    expect(appearanceOfNpc(npcOf({ sect: 'jinchan', path: 'buddha', realm: 4 }), g).acc).toBeUndefined();
    expect(appearanceOfNpc(npcOf({ realm: 2, path: 'body' }), g)).toMatchObject({ outfit: 'cloth', weapon: 'none', aura: 0 });
    expect(appearanceOfNpc(npcOf({ realm: 9, path: 'spell' }), g)).toMatchObject({ outfit: 'fayi', weapon: 'staff' });
    expect([0, 3, 4, 5, 6, 7, 8, 12, 13, 27].map(auraOfRealm)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    // 性格让主色变暗
    const dark = appearanceOfNpc(npcOf({ sect: 'luoxia', personality: 'ruthless' }), g);
    expect(dark.c1).not.toBe(SECT_THEME.luoxia.c1);
  });
  it('年迈者白发', () => {
    const g = gameOf(), life = REALMS[4].life;
    expect(appearanceOfNpc(npcOf({ born: -Math.round(life * 0.9) * 360 }), g).hairColor).toBe(2);
    expect([2, 6]).toContain(appearanceOfNpc(npcOf({ born: -Math.round(life * 0.7) * 360 }), g).hairColor);
    expect([0, 1, 3, 4, 5]).toContain(appearanceOfNpc(npcOf({ born: -20 * 360 }), g).hairColor);
  });
  it('玩家外观：凡人布衣、入宗换制服、持兵器、特殊体质灵气 +1', () => {
    const a = appearanceOfPlayer(gameOf());
    expect(a).toEqual(appearanceOfPlayer(gameOf()));
    expect(a).toMatchObject({ sex: 0, outfit: 'cloth', weapon: 'none', aura: 0, auraColor: ELEM_COLORS.wood });
    const b = appearanceOfPlayer(gameOf({ realm: 5, sect: { id: 'tianjian', rank: 2 }, equipped: { weapon: 12 }, physique: 'sword_body' }));
    expect(b).toMatchObject({ outfit: 'robe', c1: SECT_THEME.tianjian.c1, weapon: 'sword', aura: 2 });
    expect(appearanceOfPlayer(gameOf({ realm: 5, equipped: { weapon: 1 }, paths: { demon: 30, sword: 5 } })).weapon).toBe('blade');
    expect(appearanceOfPlayer(gameOf({ realm: 20, physique: 'x' })).aura).toBe(4);
    expect(appearanceOfPlayer(gameOf({ sex: 1 })).sex).toBe(1);
  });
});

describe('图层', () => {
  it('layersOf 顺序固定，未知款式回退为布衣；无 DOM 时 getCharSheet 返回 null', () => {
    const a = { sex: 1 as const, skin: 0, hair: 7, hairColor: 0, outfit: 'fayi', c1: '#7d6bb3', c2: '#f3dc9a', weapon: 'fan' as const, acc: 'halo' };
    expect(layersOf(a)).toEqual(['char_fx_fly', 'char_body_f', 'char_outfit_fayi', 'char_hair_7', 'char_weapon_fan', 'char_acc_halo']);
    expect(layersOf({ ...a, outfit: '???', hair: HAIR_BALD, weapon: 'none', acc: undefined })).toEqual(['char_fx_fly', 'char_body_f', 'char_outfit_cloth']);
    expect(getCharSheet(a)).toBeNull();
  });
  it('生成的图层素材已登记在注册表中且尺寸正确', () => {
    const reg = registry as unknown as Record<string, { cat: string; w: number; h: number; frameW: number; frameH: number; cols: number; anims: unknown }>;
    const ids = ['char_fx_fly', 'char_body_m', 'char_body_f', ...OUTFITS.map(o => 'char_outfit_' + o), ...Array.from({ length: HAIR_COUNT }, (_, i) => 'char_hair_' + i),
      'char_weapon_sword', 'char_weapon_staff', 'char_weapon_blade', 'char_weapon_fan', 'char_acc_hat', 'char_acc_mask', 'char_acc_halo'];
    for (const id of ids) {
      const m = reg[id];
      expect(m, id).toBeTruthy(); expect(m.cat).toBe('characters');
      expect(m.frameW).toBe(FRAME_W); expect(m.frameH).toBe(FRAME_H); expect(m.cols).toBe(SHEET_COLS);
      expect(m.w).toBe(FRAME_W * SHEET_COLS); expect(m.h).toBe(FRAME_H * SHEET_ROWS);
      expect(m.anims).toEqual(ANIMS);
    }
  });
});
