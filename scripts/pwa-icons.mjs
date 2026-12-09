// 由像素应用图标 app_icon 生成 PWA 图标（最近邻整数放大 + 深色底）。用法：node scripts/pwa-icons.mjs
import sharp from 'sharp';
const src = 'public/assets/ui/app_icon.png', m = await sharp(src).metadata();
for (const [size, file] of [[192, 'public/icon-192.png'], [512, 'public/icon-512.png'], [180, 'public/apple-touch-icon.png']]) {
  const k = Math.floor(size * 0.8 / m.width), w = m.width * k, img = await sharp(src).resize(w, w, { kernel: 'nearest' }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: '#0b1114' } }).composite([{ input: img, left: (size - w) >> 1, top: (size - w) >> 1 }]).png().toFile(file);
}
console.log('PWA 图标已生成');
