// 数值显示：大数用 万/亿/兆/京/垓 等单位，超出后用科学计数，避免高境界溢出与过长数字。
const UNITS: [number, string][] = [[1e32, '沟'], [1e28, '穰'], [1e24, '秭'], [1e20, '垓'], [1e16, '京'], [1e12, '兆'], [1e8, '亿'], [1e4, '万']];
export function fmt(n: number): string {
  if (!isFinite(n)) return n > 0 ? '无量' : '0';
  const neg = n < 0; let a = Math.abs(n);
  if (a >= 1e36) return (neg ? '-' : '') + a.toExponential(2).replace('e+', '×10^');
  for (const [v, u] of UNITS) if (a >= v) { const x = a / v; return (neg ? '-' : '') + (x >= 100 ? Math.round(x).toString() : x >= 10 ? x.toFixed(1) : x.toFixed(2)).replace(/\.0+$/, '') + u; }
  a = a >= 100 ? Math.round(a) : Math.round(a * 10) / 10;
  return (neg ? '-' : '') + a.toString();
}
export const pct = (x: number, d = 0) => (x * 100).toFixed(d) + '%';
export const signed = (x: number) => (x >= 0 ? '+' : '') + fmt(x);
export const signedPct = (x: number) => (x >= 0 ? '+' : '') + Math.round(x * 100) + '%';
/** 安全数值：防止 NaN/Infinity 写入存档 */
export const safe = (x: number, d = 0) => (Number.isFinite(x) ? x : d);
