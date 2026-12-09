// 可复现随机数：状态保存在任意带 rng 字段的对象上（GameState 或局部 { rng: seed }）。
export interface R { rng: number }
/** mulberry32：返回 [0,1) */
export function rand(r: R): number {
  let t = (r.rng = (r.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** 闭区间整数 */
export const ri = (r: R, a: number, b: number) => a + Math.floor(rand(r) * (b - a + 1));
export const rf = (r: R, a: number, b: number) => a + rand(r) * (b - a);
export const chance = (r: R, p: number) => rand(r) < p;
export function pick<T>(r: R, arr: readonly T[]): T { return arr[Math.floor(rand(r) * arr.length)]; }
export function wpick<T>(r: R, arr: readonly T[], w: (x: T) => number): T {
  let sum = 0; const ws = arr.map(x => { const v = Math.max(0, w(x)); sum += v; return v; });
  if (sum <= 0) return arr[Math.floor(rand(r) * arr.length)];
  let x = rand(r) * sum;
  for (let i = 0; i < arr.length; i++) { x -= ws[i]; if (x < 0) return arr[i]; }
  return arr[arr.length - 1];
}
export function shuffle<T>(r: R, arr: T[]): T[] { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand(r) * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
/** 近似正态（均值 m，标准差 sd） */
export const gauss = (r: R, m: number, sd: number) => m + sd * ((rand(r) + rand(r) + rand(r) + rand(r) - 2) / 0.5774);
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** 字符串哈希为种子 */
export function hashSeed(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }
