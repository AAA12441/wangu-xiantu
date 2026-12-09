// 界面状态与游戏循环。GameState 由引擎原地修改，这里只负责触发重绘、驱动时间与自动存档。
import { create } from 'zustand';
import type { GameState } from '../core/types';
import { CFG } from '../data/config';
import { advance } from '../engine/time';
import { saveGame, settleOffline } from '../engine/save';
import { pushPrompt } from '../engine/state';
import { sfx } from '../audio/audio';

export type Tab = 'home' | 'world' | 'char' | 'sect' | 'more';
export interface PageRef { id: string; arg?: string | number }
interface FF { left: number; total: number; label: string }
interface Store {
  g: GameState | null; rev: number; screen: 'title' | 'create' | 'game'; tab: Tab; pages: PageRef[]; ff: FF | null; toast: { text: string; bad?: boolean; id: number } | null;
  /** 转世创建：死因 */ rebirth: string | null;
  setGame(g: GameState | null): void; bump(): void; setTab(t: Tab): void; open(id: string, arg?: string | number): void; back(): void; closeAll(): void;
  say(text: string, bad?: boolean): void; startFF(days: number, label: string): void; stopFF(): void; setScreen(s: Store['screen']): void; setRebirth(c: string | null): void;
}
let toastId = 1;
export const useStore = create<Store>((set, get) => ({
  g: null, rev: 0, screen: 'title', tab: 'home', pages: [], ff: null, toast: null, rebirth: null,
  setGame: g => set({ g, rev: get().rev + 1, pages: [], ff: null, tab: 'home' }),
  bump: () => set({ rev: get().rev + 1 }),
  setTab: tab => { sfx('click'); set({ tab, pages: [] }); },
  open: (id, arg) => { sfx('click'); set({ pages: [...get().pages, { id, arg }] }); },
  back: () => set({ pages: get().pages.slice(0, -1) }),
  closeAll: () => set({ pages: [] }),
  say: (text, bad) => { if (!text) return; const id = toastId++; set({ toast: { text, bad, id } }); setTimeout(() => { if (get().toast?.id === id) set({ toast: null }); }, 2600); },
  startFF: (days, label) => set({ ff: { left: days, total: days, label } }),
  stopFF: () => set({ ff: null }),
  setScreen: screen => set({ screen }),
  setRebirth: rebirth => set({ rebirth }),
}));
/** 执行一次引擎操作并刷新界面；返回值若带 msg 则自动提示 */
export function act<T>(fn: (g: GameState) => T): T | undefined {
  const st = useStore.getState(), g = st.g; if (!g) return undefined;
  const r = fn(g);
  if (r && typeof r === 'object' && 'msg' in (r as object)) { const x = r as unknown as { ok: boolean; msg: string }; if (x.msg) st.say(x.msg.split('\n')[0], !x.ok); sfx(x.ok ? 'gain' : 'deny'); }
  st.bump(); return r;
}
export const game = () => useStore.getState().g;

// ───────── 游戏循环 ─────────
let timer = 0, acc = 0, last = 0, saveAcc = 0, saving = false;
export function doSave() { const g = game(); if (!g || saving) return; saving = true; void saveGame(g).finally(() => { saving = false; }); }
function tick() {
  const st = useStore.getState(), g = st.g, now = performance.now(), dt = Math.min(0.5, (now - (last || now)) / 1000); last = now;
  if (!g || st.screen !== 'game' || g.over) return;
  g.meta.playSec += dt; saveAcc += dt;
  if (saveAcc >= CFG.save.autosaveSec && !g.prompts.length) { saveAcc = 0; doSave(); }
  if (g.prompts.length || document.hidden) { acc = 0; return; }
  let moved = 0;
  if (st.ff) {
    // 闭关/跳过：数秒内完成，遇事即停
    const chunk = Math.max(1, Math.min(st.ff.left, st.ff.total / 45));
    moved = advance(g, chunk, true); const left = st.ff.left - moved;
    if (left <= 0.001 || moved < chunk - 0.001 || g.prompts.length) useStore.setState({ ff: null }); else useStore.setState({ ff: { ...st.ff, left } });
  } else if (g.player.activity.kind === 'travel') { acc += dt * Math.max(4, g.settings.speed * 2); if (acc >= 0.5) { moved = advance(g, Math.floor(acc * 2) / 2); acc -= moved || acc; } }
  else if (g.settings.speed > 0) { acc += dt * g.settings.speed * CFG.time.daysPerSec; if (acc >= 1) { const d = Math.floor(acc); moved = advance(g, d); acc -= d; } }
  if (moved > 0) st.bump();
}
export function startLoop() {
  if (timer) return; last = 0; timer = window.setInterval(tick, 100);
  document.addEventListener('visibilitychange', () => { if (document.hidden) doSave(); else last = 0; });
  window.addEventListener('pagehide', doSave);
}
/** 载入存档后结算离线收益 */
export function enterGame(g: GameState, offline = true) {
  if (offline) { const r = settleOffline(g); if (r) pushPrompt(g, { t: 'offline', lines: r.lines, days: r.days }); }
  useStore.getState().setGame(g); useStore.getState().setScreen('game'); startLoop();
}
