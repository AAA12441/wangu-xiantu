// 主角自定义头像：把 3×2 年龄段立绘表切成 portrait_my_1..6（80×96，透明背景）。
// 用法：node scripts/art-sheets/my-portraits.mjs [art-in/MY_portrait_ages.webp]
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const src = process.argv[2] || 'art-in/MY_portrait_ages.webp';
const OUT = 'public/assets/portraits';
const W = 80, H = 96;
mkdirSync(OUT, { recursive: true });

const img = sharp(src).ensureAlpha();
const { width, height } = await img.metadata();
const cw = Math.round(width / 3), ch = Math.round(height / 2);
const { data } = await img.raw().toBuffer({ resolveWithObject: true });

for (let k = 0; k < 6; k++) {
  const c = k % 3, r = Math.floor(k / 3);
  let x0 = 1e9, x1 = -1, y1 = -1;
  for (let y = r * ch; y < (r + 1) * ch; y++) for (let x = c * cw; x < (c + 1) * cw; x++) {
    if (data[(y * width + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  // 统一取景：同样高度（以胸口底边对齐），按 80:96 取宽，水平居中于人物。
  const fh = Math.min(ch - 8, y1 - r * ch + 1), fw = Math.round(fh * W / H);
  const top = y1 + 1 - fh, left = Math.round((x0 + x1) / 2 - fw / 2);
  const ext = { left: Math.max(c * cw, Math.min((c + 1) * cw - fw, left)), top, width: fw, height: fh };
  const small = await sharp(src).ensureAlpha().extract(ext).resize(W, H, { kernel: 'lanczos3' }).raw().toBuffer();
  // 像素化：alpha 二值化，去掉缩放产生的半透明白边。
  for (let i = 0; i < small.length; i += 4) {
    const a = small[i + 3];
    if (a < 128) { small[i] = small[i + 1] = small[i + 2] = small[i + 3] = 0; continue; }
    const un = (v) => Math.min(255, Math.round(v * 255 / a)); // 反预乘边缘
    if (a < 255) { small[i] = un(small[i]); small[i + 1] = un(small[i + 1]); small[i + 2] = un(small[i + 2]); }
    small[i + 3] = 255;
  }
  await sharp(small, { raw: { width: W, height: H, channels: 4 } }).png({ palette: false }).toFile(`${OUT}/portrait_my_${k + 1}.png`);
  console.log(`portrait_my_${k + 1}`, ext);
}
