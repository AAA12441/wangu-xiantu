// 纯色背景转透明：取四角颜色作为背景色，按色差抠除并羽化边缘。用于生图工具无法直接输出透明背景时。
// 用法：node scripts/keyout.mjs assets-src/beast_wolf.png [更多文件...]   （原地覆盖）
// 生成时请让背景为单一纯色（推荐纯品红 #FF00FF，与本作配色不冲突）。
import sharp from 'sharp';
for (const f of process.argv.slice(2)) {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height;
  const px = (x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const cs = [px(2, 2), px(W - 3, 2), px(2, H - 3), px(W - 3, H - 3)], bg = [0, 1, 2].map(k => cs.reduce((s, c) => s + c[k], 0) / 4);
  const LO = 40, HI = 110; // 色差低于 LO 全透明，高于 HI 不透明，中间羽化
  for (let i = 0; i < data.length; i += 4) {
    const d = Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);
    const a = d <= LO ? 0 : d >= HI ? 1 : (d - LO) / (HI - LO); data[i + 3] = Math.round(data[i + 3] * a);
    if (a > 0 && a < 1) for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, Math.round((data[i + k] - bg[k] * (1 - a)) / a))); // 去除背景色溢出
  }
  await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toFile(f + '.tmp.png');
  const fs = await import('node:fs'); fs.renameSync(f + '.tmp.png', f); console.log('已去底', f, '背景色', bg.map(Math.round).join(','));
}
