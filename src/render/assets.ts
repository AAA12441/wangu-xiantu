// AssetManager：全部图片/音频素材通过「素材 ID」引用，路径集中在注册表中（由 scripts/generate-assets/registry.mjs 生成）。
// 支持预加载、按需加载、缓存与加载失败占位。
import registry from '../assets/registry.gen.json';

export interface AssetMeta {
  path: string; cat: string; w?: number; h?: number;
  /** 精灵表：单帧尺寸 */ frameW?: number; frameH?: number; cols?: number;
  /** 动画表：行、起始列、帧数、帧率 */ anims?: Record<string, { row: number; from: number; n: number; fps: number }>;
  /** 图块集：名称 → 图块序号（从左到右、从上到下） */ tiles?: Record<string, number>;
  [k: string]: unknown;
}
const REG = registry as unknown as Record<string, AssetMeta>;
const BASE = (import.meta as any).env?.BASE_URL ?? './';
const cache = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<HTMLImageElement | null>>();
const failed = new Set<string>();
const listeners = new Set<() => void>();
let placeholder: HTMLCanvasElement | null = null;

function notify() { listeners.forEach(f => f()); }
function loadOne(id: string): Promise<HTMLImageElement | null> {
  const hit = cache.get(id); if (hit) return Promise.resolve(hit);
  const p0 = pending.get(id); if (p0) return p0;
  const meta = REG[id];
  if (!meta || failed.has(id) || typeof Image === 'undefined') { failed.add(id); return Promise.resolve(null); }
  const p = new Promise<HTMLImageElement | null>(res => {
    const img = new Image();
    img.onload = () => { cache.set(id, img); pending.delete(id); res(img); notify(); };
    img.onerror = () => { failed.add(id); pending.delete(id); console.warn('[assets] 加载失败：' + id); res(null); notify(); };
    img.src = BASE + meta.path;
  });
  pending.set(id, p); return p;
}
export const Assets = {
  /** 素材是否存在于注册表 */
  has: (id: string) => !!REG[id],
  meta: (id: string): AssetMeta | undefined => REG[id],
  /** 实际 URL（用于 <img>/CSS）；不存在时返回空串 */
  url: (id: string) => (REG[id] ? BASE + REG[id].path : ''),
  /** 取已加载的图片；未加载则触发按需加载并返回 null（加载完成后通过 subscribe 通知重绘） */
  get(id: string): HTMLImageElement | null { const c = cache.get(id); if (c) return c; if (!failed.has(id)) void loadOne(id); return null; },
  /** 预加载一组素材 */
  load: (ids: string[]) => Promise.all(ids.map(loadOne)).then(() => undefined),
  /** 预加载某些分类下的全部素材 */
  loadCats: (cats: string[]) => Assets.load(Object.keys(REG).filter(id => cats.includes(REG[id].cat))),
  /** 按前缀列出素材 ID */
  list: (prefix: string) => Object.keys(REG).filter(id => id.startsWith(prefix)),
  ids: () => Object.keys(REG),
  isFailed: (id: string) => failed.has(id) || !REG[id],
  /** 订阅素材加载完成事件，返回取消函数 */
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  /** 缺失素材的占位图（暗色棋盘格），保证加载失败时画面不崩 */
  placeholder(): HTMLCanvasElement {
    if (!placeholder) { placeholder = document.createElement('canvas'); placeholder.width = placeholder.height = 16; const c = placeholder.getContext('2d')!; c.fillStyle = '#2b3236'; c.fillRect(0, 0, 16, 16); c.fillStyle = '#4a3a6a'; c.fillRect(0, 0, 8, 8); c.fillRect(8, 8, 8, 8); }
    return placeholder;
  },
  /** 绘制整图或其中一帧；素材未就绪时画占位或跳过 */
  draw(ctx: CanvasRenderingContext2D, id: string, dx: number, dy: number, opt: { frame?: number; sx?: number; sy?: number; sw?: number; sh?: number; dw?: number; dh?: number; flip?: boolean; alpha?: number } = {}) {
    const img = Assets.get(id), m = REG[id];
    let sx = opt.sx ?? 0, sy = opt.sy ?? 0, sw = opt.sw ?? m?.frameW ?? m?.w ?? 16, sh = opt.sh ?? m?.frameH ?? m?.h ?? 16;
    if (opt.frame !== undefined && m?.frameW && m.w) { const cols = Math.floor(m.w / m.frameW); sx = (opt.frame % cols) * m.frameW; sy = Math.floor(opt.frame / cols) * (m.frameH ?? m.frameW); }
    const dw = opt.dw ?? sw, dh = opt.dh ?? sh;
    if (!img) { if (Assets.isFailed(id)) ctx.drawImage(Assets.placeholder(), dx, dy, dw, dh); return false; }
    const a0 = ctx.globalAlpha; if (opt.alpha !== undefined) ctx.globalAlpha = a0 * opt.alpha;
    if (opt.flip) { ctx.save(); ctx.translate(Math.round(dx + dw), Math.round(dy)); ctx.scale(-1, 1); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh); ctx.restore(); }
    else ctx.drawImage(img, sx, sy, sw, sh, Math.round(dx), Math.round(dy), dw, dh);
    ctx.globalAlpha = a0; return true;
  },
};
