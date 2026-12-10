// 本机偏好（不随存档）：减少动画特效、开局界面音效。
const K = 'wangu-xiantu:prefs';
export interface Prefs { reduceFx: boolean; sfx: boolean }
const sysReduce = () => { try { return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export function getPrefs(): Prefs {
  let o: Partial<Prefs> = {}; try { o = JSON.parse(localStorage.getItem(K) ?? '{}'); } catch { /* 损坏时用默认值 */ }
  return { reduceFx: o.reduceFx ?? sysReduce(), sfx: o.sfx ?? true };
}
export function setPrefs(p: Partial<Prefs>): Prefs { const n = { ...getPrefs(), ...p }; try { localStorage.setItem(K, JSON.stringify(n)); } catch { /* 无痕模式 */ } return n; }
