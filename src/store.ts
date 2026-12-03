import { create } from 'zustand';
import type { Game, FightReq } from './types';
import { Battle, newBattle } from './combat';
import { playerFighter, enemyFighter, finishBattle, save } from './game';
import { vol, applyVol, sfx } from './audio';

interface S {
  g: Game | null; v: number; screen: 'title' | 'create' | 'game'; tab: string; modal: string | null; md: any; battle: { B: Battle; req: FightReq } | null; toasts: { id: number; s: string }[]; legacy: any;
  act: <T>(fn: (g: Game) => T) => T; setGame: (g: Game | null) => void; go: (p: Partial<S>) => void; toast: (s: string) => void; open: (m: string | null, md?: any) => void; endBattle: () => void; bump: () => void;
}
let tid = 1;
export const useS = create<S>((set, get) => ({
  g: null, v: 0, screen: 'title', tab: 'cult', modal: null, md: null, battle: null, toasts: [], legacy: null,
  act: fn => {
    const g = get().g!; const r = fn(g);
    if (typeof r === 'string' && r && !['ok', 'fail', 'trib', 'blocked', 'no'].includes(r)) get().toast(r);
    if (g.fight && !get().battle) { set({ battle: { B: newBattle(playerFighter(g), enemyFighter(g, g.fight.e)), req: g.fight }, tab: 'battle' }); }
    if (g.report && get().modal !== 'report') set({ modal: 'report' });
    vol.music = g.set.music; vol.sfx = g.set.sfx; vol.mute = g.set.mute; applyVol();
    save(g); set({ v: get().v + 1 }); return r;
  },
  setGame: g => set({ g, v: get().v + 1, battle: null, modal: null }),
  go: p => set(p as any),
  bump: () => set({ v: get().v + 1 }),
  toast: s => { const id = tid++; set({ toasts: [...get().toasts.slice(-3), { id, s }] }); setTimeout(() => set({ toasts: get().toasts.filter(t => t.id !== id) }), 2600); },
  open: (modal, md) => set({ modal, md }),
  endBattle: () => {
    const { g, battle } = get(); if (!g || !battle) return;
    const req = battle.req; const chain = battle.B.win && req.chain && req.chain.length ? req.chain : null;
    const out = finishBattle(g, battle.B, chain ? { ...req, win: undefined } : { ...req, chain: [] });
    g.fight = undefined; sfx(battle.B.win ? 'gain' : 'fail');
    if (chain && !g.dead) { g.fight = { ...req, e: chain[0], chain: chain.slice(1) }; set({ battle: { B: newBattle(playerFighter(g), enemyFighter(g, g.fight.e)), req: g.fight } }); get().toast('下一位对手登场！'); }
    else set({ battle: null, modal: 'result', md: { win: battle.B.win, fled: battle.B.fled, out, name: req.e.n } });
    save(g); set({ v: get().v + 1 });
  },
}));
