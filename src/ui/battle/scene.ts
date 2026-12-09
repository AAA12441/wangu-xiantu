// 战斗场景（Canvas 部分）：背景、角色、特效、粒子、震屏与闪光。
// 文字类元素（伤害数字、血条、横幅）由 BattleView 用 DOM 叠加，保证中文清晰。
// 场景时间 time 按战斗倍速推进，所有动画时长都以「场景毫秒」计，天然随倍速缩放。
import type { BattleSetup, DmgElem, FighterSpec, SkillDef, StatusId } from '../../core/types';
import type { BattleEvent, BattleState } from '../../engine/combat';
import { statusName } from '../../engine/combat';
import { Assets } from '../../render/assets';
import { getQuality, QUALITY } from '../../render/canvas';
import { drawChar, type Appearance, type CharAnim } from '../../render/characters';
import { ELEM_COLORS } from '../../data/traits';

/** 需要先从施法者飞向目标的特效 */
const PROJECTILES = new Set(['bolt', 'flame', 'frost', 'sword', 'orb', 'beam', 'swordqi', 'wind']);
/** 近身类：冲上前攻击再返回 */
const MELEE = new Set(['slash', 'hit', 'dark']);
/** 特效本身自带的属性色（相同属性不再染色） */
const NATIVE: Record<string, DmgElem | 'any'> = {
  flame: 'fire', frost: 'ice', thunder: 'thunder', wave: 'water', quake: 'earth', void: 'space', dark: 'dark', light: 'light',
  poison: 'wood', wind: 'wind', soul: 'soul', time: 'time', chaos: 'chaos', heal: 'any', sword: 'metal', swordqi: 'metal',
  slash: 'phys', hit: 'phys', crit: 'any', levelup: 'any', treasure: 'any', beam: 'light', orb: 'dark', bolt: 'water', shield: 'any', array: 'any',
};
const DOT_COLORS: Partial<Record<StatusId, string>> = { burn: '#ff9a6a', poison: '#8fd68a', bleed: '#e0624f' };

export interface Disp { hp: number; maxHp: number; mp: number; maxMp: number; sh: number; alive: boolean; gauge: number; statuses: Partial<Record<StatusId, number>>; defending: boolean }
export interface Floater { id: number; who: number; text: string; cls: string; dx: number }
export interface SceneHooks {
  /** 显示状态有变化，需要刷新 DOM */ changed(): void;
  floater(f: Omit<Floater, 'id' | 'dx'>): void;
  caption(text: string, color?: string): void;
  banner(kind: 'telegraph' | 'cancel' | 'phase' | 'talk' | 'info', text: string, who?: number): void;
  clearTelegraph(who: number): void;
}
interface Motion { kind: 'dash' | 'lunge' | 'knock' | 'dodge' | 'flee' | 'hop'; t0: number; dur: number; dx: number; dy: number }
export interface FighterView {
  i: number; spec: FighterSpec; side: 0 | 1; x: number; y: number;
  /** 人形缩放 / 妖兽缩放 */ scale: number; humanoid: boolean;
  /** 立绘可见高度（逻辑像素），用于摆放血条与特效 */ bodyH: number; bodyW: number;
  anim: CharAnim; animT0: number; animUntil: number;
  mot?: Motion; flashUntil: number; alpha: number; deadAt: number; gone: boolean; charging: boolean; cheer: boolean; phase: number;
}
interface FxInst {
  key: string; tint?: string; x: number; y: number; scale: number; t0: number; from: number; n: number; fps: number; flip: boolean;
  anchor: 'center' | 'ground'; loop?: boolean;
  /** 飞行段：到达后播放命中段 */ fly?: { x0: number; y0: number; x1: number; y1: number; dur: number };
  color: string;
}
interface Particle { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; color: string; size: number }

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class BattleScene {
  w = 195; h = 290;
  /** 场景时间（毫秒，已乘倍速） */ time = 0;
  views: FighterView[] = [];
  disp: Disp[] = [];
  private fx: FxInst[] = [];
  private parts: Particle[] = [];
  private shakeAmp = 0; private shakeUntil = 0;
  private flashUntil = 0; private lastFlashReal = -1e9;
  private dim = 0;
  private tintCache = new Map<string, HTMLCanvasElement | null>();
  private bboxCache = new Map<string, { top: number; bottom: number; left: number; right: number } | null>();
  private scratch: HTMLCanvasElement | null = null;
  /** 当前行动者（头顶箭头） */ actor = -1;
  /** 可选目标高亮 */ targetable: number[] = []; picked = -1;

  constructor(public setup: BattleSetup, b: BattleState, private hooks: SceneHooks) {
    this.disp = b.fighters.map(f => ({ hp: f.hp, maxHp: f.maxHp, mp: f.mp, maxMp: f.maxMp, sh: f.shield, alive: f.alive, gauge: Math.min(100, f.gauge), statuses: {}, defending: false }));
    const count = [setup.allies.length, setup.enemies.length];
    this.views = b.fighters.map(f => {
      // 非妖兽一律按人形处理：有外观数据用 drawChar，没有则画人形剪影
      const humanoid = !f.spec.isBeast;
      return {
        i: f.i, spec: f.spec, side: f.side, x: 0, y: 0, scale: humanoid ? (count[f.side] <= 2 ? 2 : 1) : 1, humanoid,
        bodyH: 60, bodyW: 40, anim: 'idle_side' as CharAnim, animT0: 0, animUntil: 0, flashUntil: 0, alpha: 1, deadAt: -1, gone: false, charging: false, cheer: false, phase: 1,
      };
    });
    this.layout(this.w, this.h);
  }

  // ───────────── 布局 ─────────────
  get horizon() { return Math.round(this.h * 0.52); }
  layout(w: number, h: number) {
    this.w = w; this.h = h;
    const top = this.horizon + 34, bottom = h - 10;
    for (const side of [0, 1] as const) {
      const vs = this.views.filter(v => v.side === side), n = vs.length;
      vs.forEach((v, k) => {
        const t = n === 1 ? 0.55 : k / (n - 1);
        const edge = side === 0 ? 1 : -1;
        // 后排（靠上）更靠边，前排（靠下）更靠中间，形成斜向阵型
        const zig = (k % 2 ? 1 : -1) * (n > 2 ? w * 0.07 : n === 2 ? w * 0.05 : 0);
        const base = side === 0 ? w * 0.25 : w * 0.74;
        v.x = Math.round(base + edge * zig);
        v.y = Math.round(top + (bottom - top) * t);
        this.measure(v);
        // 大体型立绘不越过中线、不出画面
        const half = Math.round(v.bodyW / 2);
        if (side === 0) v.x = Math.max(half + 2, Math.min(v.x, Math.round(w / 2) - half + 8));
        else v.x = Math.min(w - half - 2, Math.max(v.x, Math.round(w / 2) + half - 8));
      });
    }
  }
  /** 估算立绘尺寸；妖兽素材加载后按不透明区域精确计算 */
  private measure(v: FighterView) {
    if (v.humanoid) { v.bodyH = 44 * v.scale; v.bodyW = 22 * v.scale; return; }
    const m = Assets.meta(v.spec.art);
    const s = this.beastScale(v);
    const bb = this.bbox(v.spec.art);
    if (bb && m) { v.bodyH = Math.round((bb.bottom - bb.top) * s); v.bodyW = Math.round((bb.right - bb.left) * s); }
    else { v.bodyH = m?.h ? Math.round(m.h * s * 0.75) : 52; v.bodyW = m?.w ? Math.round(m.w * s * 0.7) : 40; }
  }
  private beastScale(v: FighterView): number {
    const m = Assets.meta(v.spec.art), size = m?.w ?? 96;
    const crowded = this.views.filter(x => x.side === v.side).length >= 3;
    if (size <= 32) return v.spec.boss ? 3 : 2;
    if (size <= 64) return v.spec.boss ? 2 : 1;
    if (v.spec.boss && this.w >= 320) return 2;
    return crowded && !v.spec.boss ? 0.5 : 1;
  }
  private bbox(id: string) {
    if (this.bboxCache.has(id)) return this.bboxCache.get(id)!;
    const img = Assets.get(id);
    if (!img) return null;
    let res: { top: number; bottom: number; left: number; right: number } | null = null;
    try {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let top = c.height, bottom = 0, left = c.width, right = 0;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 20) {
        if (y < top) top = y; if (y > bottom) bottom = y; if (x < left) left = x; if (x > right) right = x;
      }
      if (bottom > top) res = { top, bottom: bottom + 1, left, right: right + 1 };
    } catch { res = null; }
    this.bboxCache.set(id, res);
    if (res) this.layout(this.w, this.h);
    this.hooks.changed();
    return res;
  }
  /** 角色身体中心（特效、数字的锚点） */
  center(i: number) { const v = this.views[i]; return { x: v.x, y: v.y - Math.round(v.bodyH / 2) }; }
  /** 头顶位置（血条锚点） */
  head(i: number) { const v = this.views[i]; return { x: v.x, y: v.y - v.bodyH - 4 }; }
  /** 点选：返回离 (x,y) 最近的可选目标 */
  pick(x: number, y: number): number {
    let best = -1, bd = 1e9;
    for (const i of this.targetable) {
      const c = this.center(i), v = this.views[i];
      const d = Math.hypot((x - c.x) / Math.max(20, v.bodyW * 0.7), (y - c.y) / Math.max(24, v.bodyH * 0.7));
      if (d < bd) { bd = d; best = i; }
    }
    return bd < 1.6 ? best : -1;
  }

  // ───────────── 粒子 / 特效 ─────────────
  private cap() { return Math.floor(140 * QUALITY[getQuality()].particles); }
  private spark(x: number, y: number, color: string, n: number, spread = 1, up = 0) {
    const cap = this.cap();
    for (let k = 0; k < n && this.parts.length < cap; k++) {
      const a = Math.random() * Math.PI * 2, sp = (0.02 + Math.random() * 0.06) * spread;
      const life = 260 + Math.random() * 320;
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - up, g: up ? 0 : 0.00012, life, max: life, color, size: Math.random() < 0.3 ? 2 : 1 });
    }
  }
  private shake(amp: number, ms: number) {
    this.shakeAmp = Math.min(6, Math.max(this.shakeAmp, amp));
    this.shakeUntil = this.time + Math.min(250, ms);
  }
  /** 全屏闪光：仅暴击 / Boss 阶段使用，按真实时间限制每秒最多两次 */
  private flash() {
    const t = now();
    if (t - this.lastFlashReal < 520) return;
    this.lastFlashReal = t; this.flashUntil = this.time + 110;
  }
  private fxScale(lv: number) { return lv >= 33 ? 2 : 1; }
  private spawnFx(key: string, elem: DmgElem, at: { x: number; y: number }, feetY: number, lv: number, opt: { from?: { x: number; y: number }; delay?: number; seg?: 'play' | 'hit' } = {}) {
    const id = 'fx_' + key, meta = Assets.meta(id);
    const color = ELEM_COLORS[elem] ?? '#d4dade';
    const native = NATIVE[key];
    const tint = native === 'any' || native === elem || elem === 'phys' ? undefined : color;
    const scale = this.fxScale(lv);
    const anchor = ((meta as { anchor?: string } | undefined)?.anchor === 'ground' ? 'ground' : 'center') as 'center' | 'ground';
    const anims = meta?.anims ?? {};
    const t0 = this.time + (opt.delay ?? 0);
    const base = { key, tint, scale, anchor, color, flip: false };
    const y = anchor === 'ground' ? feetY : at.y;
    if (opt.from && anims.fly && anims.hit) {
      const dur = 260;
      this.fx.push({ ...base, x: opt.from.x, y: opt.from.y, t0, from: anims.fly.from, n: anims.fly.n, fps: anims.fly.fps, loop: true, anchor: 'center', flip: at.x < opt.from.x, fly: { x0: opt.from.x, y0: opt.from.y, x1: at.x, y1: at.y, dur } });
      this.fx.push({ ...base, x: at.x, y, t0: t0 + dur, from: anims.hit.from, n: anims.hit.n, fps: anims.hit.fps, flip: at.x < opt.from.x });
      return dur;
    }
    const a = (opt.seg === 'hit' && anims.hit) || anims.play || { from: 0, n: 6, fps: 12 };
    this.fx.push({ ...base, x: at.x, y, t0, from: a.from, n: a.n, fps: a.fps });
    return 0;
  }
  private tinted(key: string, tint?: string): HTMLImageElement | HTMLCanvasElement | null {
    const img = Assets.get('fx_' + key);
    if (!img || !tint) return img;
    const ck = key + '|' + tint;
    if (this.tintCache.has(ck)) return this.tintCache.get(ck) ?? img;
    let out: HTMLCanvasElement | null = null;
    try {
      out = document.createElement('canvas'); out.width = img.width; out.height = img.height;
      const g = out.getContext('2d')!; g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.5; g.fillStyle = tint; g.fillRect(0, 0, out.width, out.height);
    } catch { out = null; }
    this.tintCache.set(ck, out);
    return out ?? img;
  }

  // ───────────── 事件回放 ─────────────
  private setAnim(v: FighterView, anim: CharAnim, ms: number) { v.anim = anim; v.animT0 = this.time; v.animUntil = ms > 0 ? this.time + ms : 0; }
  private move(v: FighterView, kind: Motion['kind'], dur: number, dx: number, dy = 0) { v.mot = { kind, t0: this.time, dur, dx, dy }; }
  private float(who: number, text: string, cls: string) { this.hooks.floater({ who, text, cls }); }

  /** 播放一个事件：更新显示状态并启动动画；返回该事件占用的场景毫秒数。next 用于把群体命中合并到同一拍 */
  play(e: BattleEvent, next?: BattleEvent): number {
    const V = this.views, D = this.disp;
    switch (e.t) {
      case 'turn': {
        e.gauges.forEach((g, i) => { if (D[i]) D[i].gauge = g < 0 ? 0 : g; });
        this.actor = e.who; D[e.who].defending = false;
        // 状态回合数递减（与引擎一致：轮到自己时计时）
        const s = D[e.who].statuses;
        for (const k of Object.keys(s) as StatusId[]) if (s[k] !== undefined) s[k] = Math.max(0, s[k]! - 1);
        this.hooks.changed();
        return 110;
      }
      case 'act': {
        const v = V[e.who], sk = e.skill;
        D[e.who].mp = e.mp; D[e.who].gauge = 0;
        if (e.heavy) { v.charging = false; this.hooks.clearTelegraph(e.who); }
        const elem = sk?.elem ?? 'phys';
        this.hooks.caption(`${v.spec.name} · ${e.name}`, ELEM_COLORS[elem]);
        this.hooks.changed();
        if (!sk) return 300;
        return this.actVisual(v, sk, e.targets, !!e.basic, !!e.heavy);
      }
      case 'hit': {
        const v = V[e.target], d = D[e.target];
        d.hp = e.hp; d.sh = e.sh;
        if (e.sh <= 0) delete d.statuses.shield;
        const c = this.center(e.target), dir = v.side === 0 ? -1 : 1;
        v.flashUntil = this.time + 110;
        this.move(v, 'knock', 220, dir * (e.crit ? 7 : 4));
        if (v.humanoid && !e.killed) this.setAnim(v, 'hurt', 260);
        this.spark(c.x, c.y, ELEM_COLORS[e.elem] ?? '#fff', e.crit ? 14 : 7, e.crit ? 1.6 : 1);
        if (e.crit) { this.spawnFx('crit', 'phys', c, v.y, 0); this.flash(); this.shake(4, 220); } else this.shake(e.reflect ? 1 : 2, 140);
        const tags = (e.crit ? '暴击 ' : '') + (e.adv > 0 ? '克制 ' : e.adv < 0 ? '被克 ' : '') + (e.blocked ? '格挡 ' : '') + (e.reflect ? '反震 ' : '');
        const body = e.dmg - (e.shield ?? 0);
        this.float(e.target, `${tags}${body > 0 || !e.shield ? '-' + (body > 0 ? body : e.dmg) : ''}${e.shield ? ` (盾${e.shield})` : ''}`, e.crit ? 'crit' : e.adv > 0 ? 'adv' : e.adv < 0 ? 'dis' : 'dmg');
        if (e.killed) this.die(e.target);
        this.hooks.changed();
        // 同一招命中多个目标时并到一拍里
        const same = next && (next.t === 'hit' || next.t === 'miss') && next.who === e.who && next.target !== e.target && !e.reflect;
        return same ? 50 : 300;
      }
      case 'miss': {
        const v = V[e.target];
        this.move(v, 'dodge', 260, v.side === 0 ? -8 : 8);
        this.float(e.target, '闪避', 'miss');
        const same = next && (next.t === 'hit' || next.t === 'miss') && next.who === e.who && next.target !== e.target;
        return same ? 50 : 260;
      }
      case 'heal': {
        D[e.target].hp = e.hp;
        const c = this.center(e.target);
        this.spark(c.x, c.y + 6, '#8fd68a', 8, 0.6, 0.03);
        this.float(e.target, `+${e.n}`, 'heal');
        this.hooks.changed();
        return 240;
      }
      case 'mp': {
        D[e.target].mp = e.mp;
        if (e.n > 0) this.float(e.target, `灵力 +${e.n}`, 'mp');
        this.hooks.changed();
        return e.n > 0 ? 160 : 0;
      }
      case 'shield': {
        D[e.target].sh = e.sh;
        this.float(e.target, `护盾 +${e.n}`, 'shield');
        this.hooks.changed();
        return 200;
      }
      case 'status': {
        const d = D[e.target];
        if (e.on) {
          const fresh = d.statuses[e.id] === undefined;
          d.statuses[e.id] = e.turns ?? 1;
          if (fresh && e.id !== 'shield') this.float(e.target, statusName(e.id), 'status');
        } else { delete d.statuses[e.id]; if (e.id === 'shield') d.sh = 0; }
        this.hooks.changed();
        return e.on ? 120 : 0;
      }
      case 'dot': {
        const v = V[e.target], c = this.center(e.target), col = DOT_COLORS[e.id] ?? '#fff';
        D[e.target].hp = e.hp;
        v.flashUntil = this.time + 70;
        this.spark(c.x, c.y, col, 6, 0.7);
        this.float(e.target, `${statusName(e.id)} -${e.dmg}`, 'dot-' + e.id);
        if (e.killed) this.die(e.target);
        this.hooks.changed();
        return 230;
      }
      case 'skip': {
        this.float(e.who, `${statusName(e.id)}·无法行动`, 'status');
        D[e.who].gauge = 0; this.hooks.changed();
        return 380;
      }
      case 'defend': {
        const v = V[e.who], c = this.center(e.who);
        D[e.who].defending = true; D[e.who].gauge = 0;
        this.spawnFx('shield', 'phys', c, v.y, 0);
        this.float(e.who, '防御', 'shield');
        this.hooks.caption(`${v.spec.name} · 防御`);
        this.hooks.changed();
        return 380;
      }
      case 'cost': {
        D[e.who].hp = e.hp;
        if (e.hpCost > 0) this.float(e.who, `燃血 -${e.hpCost}`, 'dot-bleed');
        if (e.life > 0) this.float(e.who, `寿元 -${e.life}年`, 'life');
        const c = this.center(e.who); this.spark(c.x, c.y, '#e0624f', 10, 1, 0.02);
        this.hooks.changed();
        return 260;
      }
      case 'telegraph': {
        const v = V[e.who];
        v.charging = true; D[e.who].gauge = 0;
        this.setAnim(v, 'cast', 600);
        this.hooks.banner('telegraph', e.name, e.who);
        this.hooks.changed();
        return 900;
      }
      case 'cancel': {
        V[e.who].charging = false;
        this.hooks.clearTelegraph(e.who);
        this.hooks.banner('cancel', `「${e.name}」被打断！`, e.who);
        return 700;
      }
      case 'phase': {
        const v = V[e.who], c = this.center(e.who);
        v.phase = e.phase;
        this.flash(); this.shake(5, 250);
        this.spark(c.x, c.y, ELEM_COLORS[v.spec.elem ?? 'phys'] ?? '#ff9a6a', 30, 2.2);
        this.hooks.banner('phase', e.text, e.who);
        return 1150;
      }
      case 'trait': {
        this.float(e.who, e.text.replace(V[e.who].spec.name, ''), 'trait');
        return 420;
      }
      case 'flee': {
        if (e.ok) { for (const v of V) if (v.side === 0 && !v.gone) { this.move(v, 'flee', 700, -this.w * 0.6); if (v.humanoid) this.setAnim(v, 'walk_side', 0); } this.hooks.caption('脱身而去'); return 750; }
        this.hooks.caption('逃跑失败！', '#e0624f');
        const me = V.find(v => v.spec.isPlayer) ?? V[0]; this.float(me.i, '逃跑失败', 'miss');
        return 600;
      }
      case 'talk': {
        this.hooks.banner('talk', e.text);
        return 1700;
      }
      case 'end': {
        this.actor = -1;
        if (e.outcome === 'win') for (const v of V) if (v.side === 0 && D[v.i].alive) {
          v.cheer = true; if (v.humanoid) this.setAnim(v, 'breakthrough', 0); else this.move(v, 'hop', 900, 0, -8);
          this.spawnFx('levelup', 'phys', this.center(v.i), v.y, 0);
        }
        return e.outcome === 'win' ? 1300 : e.outcome === 'lose' ? 1000 : 500;
      }
    }
    return 0;
  }
  private die(i: number) {
    const v = this.views[i], d = this.disp[i];
    d.alive = false; d.hp = 0; d.sh = 0; d.statuses = {}; d.gauge = 0;
    v.deadAt = this.time; v.charging = false;
    this.hooks.clearTelegraph(i);
    if (v.humanoid) this.setAnim(v, 'dead', 0);
    const c = this.center(i); this.spark(c.x, c.y, '#d4dade', 12, 1.2);
  }
  private actVisual(v: FighterView, sk: SkillDef, targets: number[], basic: boolean, heavy: boolean): number {
    const lv = v.spec.lv, from = this.center(v.i), dir = v.side === 0 ? 1 : -1;
    const key = Assets.has('fx_' + sk.fx) ? sk.fx : sk.kind === 'heal' ? 'heal' : sk.kind === 'shield' ? 'shield' : 'bolt';
    const melee = basic || MELEE.has(key);
    const ts = targets.map(i => this.views[i]).filter(Boolean);
    // 高境界：额外粒子
    const extra = Math.min(40, Math.floor(lv / 3)) + (heavy ? 16 : 0);
    if (extra > 4) this.spark(from.x, from.y, ELEM_COLORS[sk.elem] ?? '#fff', extra, 1.4 + lv / 60, 0.02);
    if (heavy) this.shake(6, 250);
    if (melee && ts.length) {
      // 冲到目标面前（群体则冲到中线）
      const tx = ts.length === 1 ? ts[0].x - dir * (ts[0].bodyW / 2 + 14) : this.w / 2 - dir * 6;
      const ty = ts.length === 1 ? ts[0].y : v.y;
      this.move(v, v.humanoid ? 'dash' : 'lunge', 520, tx - v.x, ty - v.y);
      if (v.humanoid) this.setAnim(v, 'attack', 520);
      for (const t of ts) this.spawnFx(key, sk.elem, this.center(t.i), t.y, lv, { delay: 190 });
      return 300;
    }
    if (v.humanoid) this.setAnim(v, 'cast', 520); else this.move(v, 'hop', 360, dir * 3, -5);
    if (!ts.length) return 300;
    const own = sk.kind !== 'dmg' && sk.kind !== 'debuff';
    let wait = 200;
    for (const t of ts) {
      const proj = PROJECTILES.has(key) && !own && t.i !== v.i;
      const fly = this.spawnFx(key, sk.elem, this.center(t.i), t.y, lv, { from: proj ? { x: from.x + dir * 10, y: from.y } : undefined, delay: 180 });
      wait = Math.max(wait, 180 + fly + 60);
    }
    return wait;
  }
  /** 特效是否已全部播完（结束前等待用） */
  get busy() { return this.fx.length > 0; }

  // ───────────── 绘制 ─────────────
  update(dtMs: number) {
    this.time += dtMs;
    const ps = this.parts;
    for (let k = ps.length - 1; k >= 0; k--) {
      const p = ps[k]; p.life -= dtMs;
      if (p.life <= 0) { ps[k] = ps[ps.length - 1]; ps.pop(); continue; }
      p.vy += p.g * dtMs; p.x += p.vx * dtMs; p.y += p.vy * dtMs;
    }
    this.fx = this.fx.filter(f => {
      const el = this.time - f.t0;
      if (f.fly) return el < f.fly.dur;
      return f.loop || el < (f.n / f.fps) * 1000;
    });
    // Boss 光环与蓄力粒子
    for (const v of this.views) {
      const d = this.disp[v.i];
      if (!d.alive) continue;
      if (v.anim !== 'idle_side' && v.animUntil && this.time >= v.animUntil) { v.anim = 'idle_side'; v.animT0 = this.time; v.animUntil = 0; }
      const col = ELEM_COLORS[v.spec.elem ?? 'phys'] ?? '#ff9a6a';
      if (v.spec.boss && Math.random() < dtMs * 0.004 * v.phase) this.spark(v.x + (Math.random() - 0.5) * v.bodyW, v.y - Math.random() * 6, col, 1, 0.2, 0.025);
      if (v.charging && Math.random() < dtMs * 0.02) {
        const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 14, c = this.center(v.i);
        if (this.parts.length < this.cap()) this.parts.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, vx: -Math.cos(a) * 0.07, vy: -Math.sin(a) * 0.07, g: 0, life: 420, max: 420, color: '#ffd75a', size: 1 });
      }
    }
  }
  private offset(v: FighterView): { dx: number; dy: number } {
    const m = v.mot;
    if (!m) return { dx: 0, dy: 0 };
    const p = (this.time - m.t0) / m.dur;
    if (p >= 1) { if (m.kind === 'flee') { v.gone = true; return { dx: m.dx, dy: 0 }; } v.mot = undefined; return { dx: 0, dy: 0 }; }
    let k: number;
    switch (m.kind) {
      case 'dash': case 'lunge': k = p < 0.3 ? p / 0.3 : p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4; return { dx: m.dx * k, dy: m.dy * k - (m.kind === 'lunge' ? Math.sin(Math.min(1, p / 0.3) * Math.PI) * 6 : 0) };
      case 'knock': k = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75; return { dx: m.dx * k, dy: 0 };
      case 'dodge': k = Math.sin(p * Math.PI); return { dx: m.dx * k, dy: -3 * k };
      case 'hop': k = Math.abs(Math.sin(p * Math.PI * (m.dur > 600 ? 2 : 1))); return { dx: m.dx * k, dy: m.dy * k };
      case 'flee': return { dx: m.dx * p * p, dy: 0 };
    }
    return { dx: 0, dy: 0 };
  }

  draw(ctx: CanvasRenderingContext2D) {
    const { w, h } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0b1114'; ctx.fillRect(0, 0, w, h);
    let sx = 0, sy = 0;
    if (this.time < this.shakeUntil) {
      const k = (this.shakeUntil - this.time) / 250, a = this.shakeAmp * Math.min(1, k * 1.5);
      sx = Math.round(Math.sin(this.time / 23) * a); sy = Math.round(Math.cos(this.time / 31) * a * 0.6);
    } else this.shakeAmp = 0;
    ctx.translate(sx, sy);
    this.drawBg(ctx);
    // 按 y 排序绘制角色
    const order = this.views.slice().sort((a, b) => a.y - b.y || a.i - b.i);
    for (const v of order) this.drawShadow(ctx, v);
    for (const v of order) this.drawFighter(ctx, v);
    this.drawFx(ctx);
    for (const p of this.parts) {
      ctx.globalAlpha = p.life / p.max < 0.3 ? 0.5 : 1;
      ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
    this.drawMarkers(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.time < this.flashUntil) { ctx.globalAlpha = 0.32 * ((this.flashUntil - this.time) / 110); ctx.fillStyle = '#fff6d8'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  }
  private drawBg(ctx: CanvasRenderingContext2D) {
    const { w, h } = this, hy = this.horizon;
    const img = Assets.get(this.setup.bg);
    if (img) {
      // 整数倍缩放铺满宽度；场景图自身的地平线约在 75% 高度处，对齐到画面地平线
      const s = Math.max(1, Math.ceil(w / img.width), Math.ceil((hy + 8) / (img.height * 0.75)));
      const dw = img.width * s, dh = img.height * s, dx = Math.round((w - dw) / 2), dy = Math.round(hy - dh * 0.75);
      ctx.drawImage(img, dx, dy, dw, dh);
      if (dy > -4) ctx.drawImage(img, 0, 0, img.width, 1, dx, -4, dw, Math.max(0, dy) + 4);
      if (dy + dh < h + 4) ctx.drawImage(img, 0, img.height - 1, img.width, 1, dx, dy + dh, dw, h + 4 - dy - dh);
    } else {
      // 素材缺失：纯色天幕与地面
      ctx.fillStyle = '#153236'; ctx.fillRect(-8, -8, w + 16, hy + 8);
      ctx.fillStyle = '#1a262b'; ctx.fillRect(-8, hy, w + 16, h - hy + 8);
    }
    // 压暗的地面带：分三级硬边阶梯
    ctx.fillStyle = '#05080a';
    ctx.globalAlpha = 0.22; ctx.fillRect(-8, hy, w + 16, h - hy + 8);
    ctx.globalAlpha = 0.2; ctx.fillRect(-8, hy + 14, w + 16, h - hy);
    ctx.globalAlpha = 0.18; ctx.fillRect(-8, hy + 40, w + 16, h - hy);
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#7fe0d0';
    for (let x = -8; x < w + 8; x += 6) ctx.fillRect(x, hy, 3, 1);
    ctx.globalAlpha = 1;
  }
  private drawShadow(ctx: CanvasRenderingContext2D, v: FighterView) {
    if (v.gone || v.alpha <= 0.05) return;
    const o = this.offset(v), rx = Math.round(Math.max(10, v.bodyW * 0.42)), x = Math.round(v.x + o.dx), y = v.y + Math.round(Math.min(0, o.dy) * 0);
    ctx.fillStyle = '#05080a'; ctx.globalAlpha = 0.45 * v.alpha;
    ctx.fillRect(x - rx, y - 1, rx * 2, 3); ctx.fillRect(x - rx + 3, y - 2, rx * 2 - 6, 5);
    ctx.globalAlpha = 1;
  }
  private drawFighter(ctx: CanvasRenderingContext2D, v: FighterView) {
    const d = this.disp[v.i];
    if (v.gone) return;
    const o = this.offset(v);
    let alpha = 1;
    if (v.deadAt >= 0 && !v.humanoid) alpha = Math.max(0, 1 - (this.time - v.deadAt) / 650);
    v.alpha = alpha;
    if (alpha <= 0) return;
    const col = ELEM_COLORS[v.spec.elem ?? 'phys'] ?? '#d4dade';
    const t = this.time / 1000;
    // 妖兽待机起伏；Boss 更慢更沉
    const bob = !v.humanoid && d.alive ? Math.round(Math.sin(t * (v.spec.boss ? 1.6 : 2.6) + v.i) * (v.spec.boss ? 2 : 1)) : 0;
    const x = Math.round(v.x + o.dx), y = Math.round(v.y + o.dy) + bob;
    // Boss 光环
    if (v.spec.boss && d.alive) this.drawAura(ctx, v, x, v.y, col);
    if (d.defending) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#f3dc9a'; this.ellipseRing(ctx, x, v.y - 1, Math.round(v.bodyW * 0.55) + 4, 4); ctx.globalAlpha = 1; }
    const flashing = this.time < v.flashUntil;
    if (!flashing) { this.drawSprite(ctx, v, x, y, alpha); return; }
    // 受击白闪：先画到离屏画布，再整体染白
    const pad = 8, sw = 160, sh = 160;
    if (!this.scratch) { this.scratch = document.createElement('canvas'); this.scratch.width = sw; this.scratch.height = sh; }
    const g = this.scratch.getContext('2d');
    if (!g) { this.drawSprite(ctx, v, x, y, alpha); return; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, sw, sh);
    this.drawSprite(g, v, sw / 2, sh - pad, 1);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fbf8ef'; g.fillRect(0, 0, sw, sh);
    g.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha; ctx.drawImage(this.scratch, x - sw / 2, y - (sh - pad)); ctx.globalAlpha = 1;
  }
  /** 以脚底中心 (x,y) 绘制角色本体；素材缺失时画剪影 */
  private drawSprite(ctx: CanvasRenderingContext2D, v: FighterView, x: number, y: number, alpha: number) {
    const col = ELEM_COLORS[v.spec.elem ?? 'phys'] ?? '#d4dade';
    if (v.humanoid) {
      let ok = false;
      try { ok = !!v.spec.look && drawChar(ctx, v.spec.look as Appearance, v.anim, (this.time - v.animT0) / 1000, x, y, { flip: v.side === 1, scale: v.scale, alpha }); } catch { ok = false; }
      if (!ok) this.silhouette(ctx, x, y, 11 * v.scale, 40 * v.scale, col, alpha, true);
      return;
    }
    const img = Assets.get(v.spec.art), m = Assets.meta(v.spec.art);
    if (!img || !m) { this.silhouette(ctx, x, y, Math.round(v.bodyW / 2), v.bodyH, col, alpha, !v.spec.isBeast); return; }
    const bb = this.bbox(v.spec.art) ?? { top: 0, bottom: img.height, left: 0, right: img.width };
    const s = this.beastScale(v);
    const sw = bb.right - bb.left, sh = bb.bottom - bb.top, dw = Math.round(sw * s), dh = Math.round(sh * s);
    // 原画朝左：敌方保持，我方（灵宠）翻转朝右
    const flip = v.side === 0;
    ctx.globalAlpha = alpha;
    if (flip) { ctx.save(); ctx.translate(x + Math.round(dw / 2), y - dh); ctx.scale(-1, 1); ctx.drawImage(img, bb.left, bb.top, sw, sh, 0, 0, dw, dh); ctx.restore(); }
    else ctx.drawImage(img, bb.left, bb.top, sw, sh, x - Math.round(dw / 2), y - dh, dw, dh);
    ctx.globalAlpha = 1;
  }
  private silhouette(ctx: CanvasRenderingContext2D, x: number, y: number, hw: number, hh: number, col: string, alpha: number, human: boolean) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#05080a';
    if (human) {
      const head = Math.round(hw * 0.9);
      ctx.fillRect(x - hw - 1, y - Math.round(hh * 0.68) - 1, hw * 2 + 2, Math.round(hh * 0.68) + 1); ctx.fillRect(x - head - 1, y - hh - 1, head * 2 + 2, head * 2 + 2);
      ctx.fillStyle = col; ctx.fillRect(x - hw, y - Math.round(hh * 0.68), hw * 2, Math.round(hh * 0.68)); ctx.fillRect(x - head, y - hh, head * 2, head * 2);
      ctx.fillStyle = '#05080a'; ctx.globalAlpha = alpha * 0.35; ctx.fillRect(x, y - Math.round(hh * 0.68), hw, Math.round(hh * 0.68));
    } else {
      ctx.fillRect(x - hw - 1, y - Math.round(hh * 0.7) - 1, hw * 2 + 2, Math.round(hh * 0.7) + 1); ctx.fillRect(x - hw - 5, y - hh, Math.round(hw * 0.9), Math.round(hh * 0.5));
      ctx.fillStyle = col; ctx.fillRect(x - hw, y - Math.round(hh * 0.7), hw * 2, Math.round(hh * 0.7) - 1); ctx.fillRect(x - hw - 4, y - hh + 1, Math.round(hw * 0.9) - 2, Math.round(hh * 0.5) - 2);
    }
    ctx.globalAlpha = 1;
  }
  private ellipseRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, gap = 0) {
    const steps = Math.ceil((rx + ry) * 3);
    for (let k = 0; k < steps; k++) {
      if (gap && Math.floor(k / gap) % 2) continue;
      const a = (k / steps) * Math.PI * 2;
      ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
    }
  }
  private drawAura(ctx: CanvasRenderingContext2D, v: FighterView, x: number, y: number, col: string) {
    const t = this.time / 1000, base = Math.round(v.bodyW * 0.5) + 6;
    ctx.fillStyle = col;
    for (let k = 0; k < v.phase + 1; k++) {
      const pulse = ((t * 0.5 + k / (v.phase + 1)) % 1);
      const rx = Math.round(base + pulse * 14), ry = Math.round(rx * 0.26);
      ctx.globalAlpha = 0.75 * (1 - pulse);
      this.ellipseRing(ctx, x, y, rx, ry, k % 2 ? 2 : 0);
    }
    ctx.globalAlpha = 1;
  }
  private drawFx(ctx: CanvasRenderingContext2D) {
    for (const f of this.fx) {
      const el = this.time - f.t0;
      if (el < 0) continue;
      let x = f.x, y = f.y, frame = Math.floor((el / 1000) * f.fps);
      if (f.fly) {
        const p = Math.min(1, el / f.fly.dur);
        x = f.fly.x0 + (f.fly.x1 - f.fly.x0) * p; y = f.fly.y0 + (f.fly.y1 - f.fly.y0) * p - Math.sin(p * Math.PI) * 6;
      }
      frame = f.loop ? frame % f.n : Math.min(f.n - 1, frame);
      const img = this.tinted(f.key, f.tint), S = 64, size = S * f.scale;
      const dx = Math.round(x - size / 2), dy = Math.round(f.anchor === 'ground' ? y - 58 * f.scale : y - size / 2);
      if (!img) {
        // 特效素材缺失：画一个扩散的像素环
        const p = f.fly ? 0.3 : Math.min(1, el / ((f.n / f.fps) * 1000));
        ctx.fillStyle = f.color; ctx.globalAlpha = 1 - p * 0.7;
        this.ellipseRing(ctx, Math.round(x), Math.round(f.anchor === 'ground' ? y - 20 : y), Math.round(6 + p * 18 * f.scale), Math.round(6 + p * 18 * f.scale));
        ctx.fillRect(Math.round(x) - 2, Math.round(f.anchor === 'ground' ? y - 20 : y) - 2, 4, 4);
        ctx.globalAlpha = 1; continue;
      }
      const sxp = (f.from + frame) * S;
      if (f.flip) { ctx.save(); ctx.translate(dx + size, dy); ctx.scale(-1, 1); ctx.drawImage(img, sxp, 0, S, S, 0, 0, size, size); ctx.restore(); }
      else ctx.drawImage(img, sxp, 0, S, S, dx, dy, size, size);
    }
  }
  private drawMarkers(ctx: CanvasRenderingContext2D) {
    const t = this.time / 1000;
    // 当前行动者：头顶小箭头
    if (this.actor >= 0 && this.disp[this.actor]?.alive && !this.views[this.actor].gone) {
      const hd = this.head(this.actor), y = hd.y - 22 + Math.round(Math.sin(t * 5) * 1.5);
      this.arrow(ctx, hd.x, y, '#f3dc9a');
    }
    // 可选目标：脚下光圈；已选中的更亮
    for (const i of this.targetable) {
      const v = this.views[i], on = i === this.picked;
      ctx.fillStyle = on ? '#fff6d8' : '#7fe0d0'; ctx.globalAlpha = on ? 1 : 0.7;
      const rx = Math.round(v.bodyW * 0.5) + 5 + (on ? Math.round(Math.sin(t * 4)) : 0);
      this.ellipseRing(ctx, v.x, v.y, rx, Math.round(rx * 0.28), on ? 0 : 2);
      if (on) this.ellipseRing(ctx, v.x, v.y, rx + 2, Math.round(rx * 0.28) + 1);
      ctx.globalAlpha = 1;
      if (on) { const hd = this.head(i); this.arrow(ctx, hd.x, hd.y - 22, '#e0624f'); }
    }
    // 蓄力中的 Boss：像素感叹号（缓慢起伏，不闪烁）
    for (const v of this.views) if (v.charging && this.disp[v.i].alive) {
      const hd = this.head(v.i), x = hd.x + Math.round(v.bodyW * 0.3), y = hd.y - 34 + Math.round(Math.sin(t * 3) * 2);
      ctx.fillStyle = '#05080a'; ctx.fillRect(x - 3, y - 1, 7, 15);
      ctx.fillStyle = '#ffd75a'; ctx.fillRect(x - 2, y, 5, 8); ctx.fillRect(x - 1, y + 8, 3, 1); ctx.fillRect(x - 1, y + 10, 3, 3);
      ctx.fillStyle = '#fff6d8'; ctx.fillRect(x - 2, y, 1, 7);
    }
  }
  private arrow(ctx: CanvasRenderingContext2D, x: number, y: number, col: string) {
    ctx.fillStyle = '#05080a'; ctx.fillRect(x - 4, y - 1, 9, 3); ctx.fillRect(x - 3, y + 2, 7, 1); ctx.fillRect(x - 2, y + 3, 5, 1); ctx.fillRect(x - 1, y + 4, 3, 1); ctx.fillRect(x, y + 5, 1, 1);
    ctx.fillStyle = col; ctx.fillRect(x - 3, y, 7, 1); ctx.fillRect(x - 2, y + 1, 5, 1); ctx.fillRect(x - 1, y + 2, 3, 1); ctx.fillRect(x, y + 3, 1, 1);
  }
}
