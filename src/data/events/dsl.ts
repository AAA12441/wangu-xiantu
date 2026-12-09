// 事件 DSL 的简写构造器：只是为了让事件文本集中、易读，产出的仍是 core/types 中的原始结构。
// bias 约定（与 engine/events.ts 一致）：luck / heart / wu / soul / bone 为「属性每高出 50 一点」的权重修正（常用 ±0.01–0.04）；
// power 乘以「玩家战力 / 当地参考战力 − 1」（常用 ±0.3–0.6）；karma、favor 乘以「业力 / 50」「好感 / 50」（常用 ±0.2–0.4）。
// lingshi：ls(n) 的 n 是「同阶典型身家」的倍数（scale: true），负数为花费。
import type {
  AttrKey, Effect, EnemySpec, EventChoice, EventCond, EventOutcome, LawId, PathId, Slot, TechKind,
} from '../../core/types';

export type Bias = NonNullable<EventOutcome['bias']>;
export type LootTable =
  | 'herb' | 'ore' | 'core' | 'pill' | 'treasure' | 'manual' | 'equip'
  | 'rare' | 'legacy' | 'beast' | 'human' | 'boss' | 'chest';
export const LOOT_TABLES: LootTable[] = [
  'herb', 'ore', 'core', 'pill', 'treasure', 'manual', 'equip', 'rare', 'legacy', 'beast', 'human', 'boss', 'chest',
];

/** 结局 */
export const o = (w: number, text: string, effects: Effect[] = [], bias?: Bias): EventOutcome =>
  bias ? { w, bias, text, effects } : { w, text, effects };
/** 选项 */
export const c = (text: string, outcomes: EventOutcome[], x: { hint?: string; req?: EventCond } = {}): EventChoice =>
  ({ text, ...x, outcomes });

export const item = (id: string, n = 1): Effect => ({ t: 'item', id, n });
export const loot = (table: LootTable, n?: number, lvOff?: number): Effect => {
  const e: Effect = { t: 'loot', table };
  if (n !== undefined) e.n = n;
  if (lvOff !== undefined) e.lvOff = lvOff;
  return e;
};
/** 灵石（按境界身家缩放） */
export const ls = (n: number): Effect => ({ t: 'lingshi', n, scale: true });
export const xp = (days: number): Effect => ({ t: 'xp', days });
export const ins = (n: number): Effect => ({ t: 'insight', n });
export const hp = (pct: number): Effect => ({ t: 'hp', pct });
export const inj = (n: number): Effect => ({ t: 'injury', n });
export const life = (years: number): Effect => ({ t: 'life', years });
export const attr = (k: AttrKey, n: number): Effect => ({ t: 'attr', k, n });
export const mood = (n: number): Effect => ({ t: 'mood', n });
export const demon = (n: number): Effect => ({ t: 'demon', n });
export const found = (n: number): Effect => ({ t: 'foundation', n });
export const karma = (n: number): Effect => ({ t: 'karma', n });
export const rep = (k: 'righteous' | 'demonic' | 'fame', n: number): Effect => ({ t: 'rep', k, n });
export const rel = (r: { favor?: number; trust?: number; grudge?: number; debt?: number }): Effect => ({ t: 'rel', ...r });
export const tech = (x: { id?: string; grade?: number; kind?: TechKind } = {}): Effect => ({ t: 'tech', ...x });
export const equip = (x: { def?: string; grade?: number; slot?: Slot } = {}): Effect => ({ t: 'equip', ...x });
/** 战斗：kind 为妖兽 id / 'npc'（上下文 NPC）/ 'human'（随机修士） */
export const fight = (
  kind: string, lvOff: number, rank: EnemySpec['rank'], win: Effect[], lose: Effect[],
  x: { lethal?: boolean; title?: string; n?: number; name?: string } = {},
): Effect => {
  const enemy: EnemySpec = { kind, lvOff, rank };
  if (x.n !== undefined) enemy.n = x.n;
  if (x.name !== undefined) enemy.name = x.name;
  const e: Effect = { t: 'battle', enemy, win, lose };
  if (x.lethal) e.lethal = true;
  if (x.title) e.title = x.title;
  return e;
};
export const flag = (k: string, v = 1): Effect => ({ t: 'flag', k, v });
/** 因果：y0–y1 年后触发指定 karma 事件（默认保留当前 NPC） */
export const later = (event: string, y0: number, y1: number, keepNpc = true): Effect =>
  ({ t: 'later', days: [Math.round(y0 * 360), Math.round(y1 * 360)], event, keepNpc });
export const log = (text: string): Effect => ({ t: 'log', text });
export const hist = (text: string): Effect => ({ t: 'history', text });
export const law = (l: LawId | 'random', n: number): Effect => ({ t: 'law', law: l, n });
export const path = (id: PathId, n: number): Effect => ({ t: 'path', id, n });
export const days = (n: number): Effect => ({ t: 'time', days: n });
export const death = (cause: string): Effect => ({ t: 'death', cause });
export const contrib = (n: number): Effect => ({ t: 'contrib', n });
export const npc = (op: 'kill' | 'heal' | 'boost' | 'meet' | 'spawn', realm?: number): Effect =>
  realm === undefined ? { t: 'npc', op } : { t: 'npc', op, realm };
export const sectRel = (n: number, sect?: string): Effect => (sect ? { t: 'sectRel', sect, n } : { t: 'sectRel', n });
