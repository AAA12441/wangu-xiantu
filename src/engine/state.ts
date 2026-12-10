// 游戏状态的创建与通用小工具：日志、弹窗队列。
import type { GameState, LogEntry, Prompt, Settings, Mode } from '../core/types';
import { CFG } from '../data/config';
import { createWorld } from './world';
import { createPlayer, type NewPlayerOpts } from './player';
import { applyFate } from './fate';

export const defaultSettings = (): Settings => ({ speed: 1, music: true, sfx: true, musicVol: 0.5, sfxVol: 0.7, advisor: true, autoBattle: false, battleSpeed: 1, pauseOnNews: false, tutorial: true });

export function log(g: GameState, text: string, kind?: LogEntry['kind']) {
  g.log.push({ day: g.day, text, kind });
  if (g.log.length > CFG.save.logMax) g.log.splice(0, g.log.length - CFG.save.logMax);
}
type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;
/** 推入一个需要玩家处理的弹窗（存在弹窗时时间暂停） */
export function pushPrompt(g: GameState, p: DistributiveOmit<Prompt, 'pid'>, front = false): number {
  const pid = g.nextPid++; const full = { ...p, pid } as Prompt;
  if (front) g.prompts.unshift(full); else g.prompts.push(full);
  return pid;
}
export function closePrompt(g: GameState, pid: number) { g.prompts = g.prompts.filter(p => p.pid !== pid); }
export function report(g: GameState, title: string, text: string, lines: string[] = [], tone: 'good' | 'bad' | 'info' = 'info', art?: string) { return pushPrompt(g, { t: 'result', title, text, lines, tone, art }); }

/** 新建一局：先生成世界，再生成角色 */
export function newGame(seed: number, opts: NewPlayerOpts, slot = 0): GameState {
  const g = { v: CFG.save.version, seed, rng: seed | 0 || 1, day: 0, hour: 3, player: null as never, world: {} as never, log: [], prompts: [], nextPid: 1, nextUid: 1, settings: defaultSettings(), meta: { created: Date.now(), saved: Date.now(), playSec: 0, slot, name: opts.name } } as GameState;
  createWorld(g);
  createPlayer(g, opts);
  if (opts.fate) { const got = applyFate(g, opts.fate.draw, opts.fate.draws); log(g, `天命：${g.player.fate?.grade ?? ''}。${got.length ? '随身机缘：' + got.join('、') + '。' : ''}`, 'info'); }
  log(g, `${opts.name}的修行之路，自此开始。`, 'info');
  return g;
}
export const MODES: Mode[] = ['casual', 'standard', 'hardcore', 'samsara', 'sandbox'];
