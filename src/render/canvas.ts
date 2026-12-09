// 像素画布公共工具：创建硬边缘画布、按容器尺寸自适应整数缩放、动画循环、画质档位。
export type Quality = 'low' | 'mid' | 'high';
export const QUALITY = { low: { particles: 0.3, fps: 24, weather: false, light: false }, mid: { particles: 0.65, fps: 30, weather: true, light: true }, high: { particles: 1, fps: 60, weather: true, light: true } } as const;
// 画质为设备级设置，保存在 localStorage，不进存档
const saved = (() => { try { return localStorage.getItem('wgxt_quality'); } catch { return null; } })();
let quality: Quality = saved === 'low' || saved === 'high' || saved === 'mid' ? saved : 'mid';
export const getQuality = () => quality;
export const setQuality = (q: Quality) => { quality = q; try { localStorage.setItem('wgxt_quality', q); } catch { /* 隐私模式 */ } };
/** 让 canvas 的内部分辨率为「逻辑像素」，再由 CSS 放大（image-rendering: pixelated）。返回逻辑宽高与缩放。 */
export function fitCanvas(cv: HTMLCanvasElement, cssW: number, cssH: number, targetLogicalW: number): { w: number; h: number; scale: number } {
  const scale = Math.max(1, Math.round(cssW / targetLogicalW));
  const w = Math.ceil(cssW / scale), h = Math.ceil(cssH / scale);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  cv.style.width = w * scale + 'px'; cv.style.height = h * scale + 'px';
  const ctx = cv.getContext('2d'); if (ctx) ctx.imageSmoothingEnabled = false;
  return { w, h, scale };
}
/** 受画质帧率限制的动画循环；页面隐藏时自动停。返回停止函数。 */
export function loop(fn: (dt: number, t: number) => void): () => void {
  let raf = 0, last = 0, acc = 0, stopped = false;
  const tick = (now: number) => {
    if (stopped) return; raf = requestAnimationFrame(tick);
    if (!last) last = now; const d = Math.min(0.1, (now - last) / 1000); last = now; acc += d;
    const step = 1 / QUALITY[quality].fps; if (acc + 0.001 < step) return;
    const dt = acc; acc = 0; fn(dt, now / 1000);
  };
  raf = requestAnimationFrame(tick);
  return () => { stopped = true; cancelAnimationFrame(raf); };
}
/** 网格 A* 寻路（四方向）。blocked(x,y) 为真表示不可走。返回不含起点的路径，找不到返回 null。 */
export function findPath(w: number, h: number, blocked: (x: number, y: number) => boolean, sx: number, sy: number, tx: number, ty: number, maxNodes = 4000): { x: number; y: number }[] | null {
  if (tx < 0 || ty < 0 || tx >= w || ty >= h || blocked(tx, ty)) return null;
  const key = (x: number, y: number) => y * w + x, open: number[] = [key(sx, sy)], came = new Map<number, number>(), gs = new Map<number, number>([[key(sx, sy), 0]]);
  const hf = (x: number, y: number) => Math.abs(x - tx) + Math.abs(y - ty); let n = 0;
  while (open.length && n++ < maxNodes) {
    let bi = 0, bf = Infinity; for (let i = 0; i < open.length; i++) { const k = open[i], f = gs.get(k)! + hf(k % w, Math.floor(k / w)); if (f < bf) { bf = f; bi = i; } }
    const cur = open.splice(bi, 1)[0], cx = cur % w, cy = Math.floor(cur / w);
    if (cx === tx && cy === ty) { const path: { x: number; y: number }[] = []; let k = cur; while (k !== key(sx, sy)) { path.unshift({ x: k % w, y: Math.floor(k / w) }); k = came.get(k)!; } return path; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h || blocked(nx, ny)) continue; const nk = key(nx, ny), ng = gs.get(cur)! + 1; if (ng < (gs.get(nk) ?? Infinity)) { gs.set(nk, ng); came.set(nk, cur); if (!open.includes(nk)) open.push(nk); } }
  }
  return null;
}
