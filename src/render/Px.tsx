// 像素图片组件：按素材 ID 显示，整数倍放大、硬边缘。
import { Assets } from './assets';
import type { CSSProperties } from 'react';
export function Px({ id, scale = 1, frame, className, style, title }: { id: string; scale?: number; frame?: number; className?: string; style?: CSSProperties; title?: string }) {
  const m = Assets.meta(id);
  if (!m) return <span className={'px px-missing ' + (className ?? '')} style={{ width: 32 * scale, height: 32 * scale, ...style }} title={title ?? id} />;
  const fw = m.frameW ?? m.w ?? 32, fh = m.frameH ?? m.h ?? 32;
  const cols = m.frameW && m.w ? Math.floor(m.w / m.frameW) : 1;
  const f = frame ?? 0, sx = (f % cols) * fw, sy = Math.floor(f / cols) * fh;
  return <span className={'px ' + (className ?? '')} title={title} style={{ width: fw * scale, height: fh * scale, backgroundImage: `url(${Assets.url(id)})`, backgroundPosition: `-${sx * scale}px -${sy * scale}px`, backgroundSize: `${(m.w ?? fw) * scale}px ${(m.h ?? fh) * scale}px`, ...style }} />;
}
