// 「系统」的存档状态与公共类型。系统只读游戏状态、只给建议；唯一写入的是自身的 g.sys。
import type { GameState } from '../../core/types';

/** 成长目标（玩家在「成长计划」里选择） */
export type SysGoal = 'realm' | 'sword' | 'alchemy' | 'wealth' | 'sect' | 'rogue' | 'explore' | 'treasure' | 'longevity' | 'steady' | 'gamble' | 'ascend';
export const GOALS: { id: SysGoal; name: string; desc: string }[] = [
  { id: 'realm', name: '尽快提升境界', desc: '修为与突破优先，其余为其服务。' },
  { id: 'sword', name: '成为最强剑修', desc: '剑道功法、剑器、斗法磨砺。' },
  { id: 'alchemy', name: '成为炼丹宗师', desc: '炼丹技艺、丹方、灵药来源。' },
  { id: 'wealth', name: '积累大量财富', desc: '灵石收入、低买高卖、经营。' },
  { id: 'sect', name: '创建自己的宗门', desc: '积累声望与灵石，开宗立派。' },
  { id: 'rogue', name: '成为散修强者', desc: '不入宗门，靠奇遇与坊市自立。' },
  { id: 'explore', name: '探索全部地图', desc: '走遍各地，发现隐藏地点与秘境。' },
  { id: 'treasure', name: '收集稀有法宝', desc: '装备、拍卖、秘境与首领掉落。' },
  { id: 'longevity', name: '延长寿元', desc: '延寿丹药、突破增寿、规避风险。' },
  { id: 'steady', name: '稳健修炼，避免危险', desc: '低风险行动优先，远离险地。' },
  { id: 'gamble', name: '高风险高收益', desc: '秘境、险地、首领、拍卖，敢赌机缘。' },
  { id: 'ascend', name: '最终飞升成仙', desc: '着眼长远：法则、跨界、渡劫准备。' },
];
export const GOAL: Record<SysGoal, (typeof GOALS)[number]> = Object.fromEntries(GOALS.map(x => [x.id, x])) as never;

/** 系统给出的「前往」目标：界面据此跳转；重大操作只跳到对应页面，由玩家自己确认 */
export type SysNav =
  | { t: 'tab'; tab: 'home' | 'world' | 'char' | 'sect' | 'more' }
  | { t: 'page'; page: string; arg?: string | number }
  | { t: 'act'; act: 'cultivate' | 'heal' | 'work' | 'retreat' | 'explore' | 'gather' | 'inn' | 'bounty' | 'arena' }
  | { t: 'site'; site: string }
  | { t: 'region'; region: string }
  | { t: 'rumor'; id: number };
export interface SysLink { label: string; nav: SysNav; /** 需要二次确认的说明（重大操作） */ confirm?: string }

export interface ChatLine { who: 'me' | 'sys'; text: string; links?: SysLink[]; day: number; sug?: string[] }
export interface SysMsg { id: number; day: number; lv: 'warn' | 'tip' | 'info'; key: string; text: string; links?: SysLink[]; read?: boolean }
/** 对话上下文：最近提到的实体 */
export interface SysCtx { region?: string; site?: string; item?: string; tech?: string; npc?: number; sect?: string; secret?: number; realm?: number; intent?: string; last?: string }
export interface SysState {
  goal: SysGoal; chat: ChatLine[]; msgs: SysMsg[]; nextMsg: number;
  /** 提醒冷却：key → 可再次提醒的日子 */ cd: Record<string, number>;
  ctx: SysCtx;
  /** 已知人物上次记录的境界（用于「你帮过的人突破了」） */ npcR: Record<number, number>;
  /** 上次检查的日子 */ checked: number;
}
export function sysOf(g: GameState): SysState {
  const x = g as GameState & { sys?: SysState };
  const s = (x.sys ??= { goal: 'realm', chat: [], msgs: [], nextMsg: 1, cd: {}, ctx: {}, npcR: {}, checked: -1 });
  s.goal ??= 'realm'; s.chat ??= []; s.msgs ??= []; s.nextMsg ??= 1; s.cd ??= {}; s.ctx ??= {}; s.npcR ??= {}; s.checked ??= -1;
  return s;
}
/** 系统设置（旧存档缺省全开） */
export function sysSettings(g: GameState) {
  const s = g.settings;
  return { on: s.sysOn !== false, notify: s.sysNotify !== false, sound: s.sysSound !== false, freq: (s.sysFreq ?? 1) as 0 | 1 | 2 };
}
export const CHAT_CAP = 80, MSG_CAP = 60;
