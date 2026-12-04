// 素材验收：对照 assets-src/manifest.json 检查文件是否齐全、尺寸、透明背景、是否空白图。用法：npm run assets:check
import sharp from 'sharp';
import fs from 'node:fs';
const DIR = 'assets-src', man = JSON.parse(fs.readFileSync(`${DIR}/manifest.json`, 'utf8')).assets;
const want = new Map(man.map(a => [a.file.replace(/\.png$/, ''), a]));
const files = fs.readdirSync(DIR).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
const have = new Map(files.map(f => [f.replace(/\.[^.]+$/, '').toLowerCase(), f]));
const missing = [], bad = [], ok = [], extra = [...have.keys()].filter(k => !want.has(k));
for (const [k, a] of want) {
  const f = have.get(k); if (!f) { if (!a.optional) missing.push(a.file); continue; }
  const img = sharp(`${DIR}/${f}`), meta = await img.metadata(), [w, h] = a.size.split('x').map(Number), errs = [];
  if (f !== a.file) errs.push(`文件名应为 ${a.file}`);
  const native = a.grid && `${meta.width}x${meta.height}` === a.grid; // 已是原生像素尺寸（手绘像素图）
  if (!native) {
    if (Math.min(meta.width, meta.height) < 1000) errs.push(`分辨率过低 ${meta.width}x${meta.height}（应为 ${a.grid} 原生像素图，或短边≥1000的大图）`);
    const want_r = w / h, got_r = meta.width / meta.height; if (Math.abs(got_r - want_r) / want_r > 0.12) errs.push(`比例应接近 ${a.size}，实际 ${meta.width}x${meta.height}`);
  }
  const st = await img.stats(); if (st.channels.slice(0, 3).every(c => c.stdev < 6)) errs.push('疑似纯色或空白图');
  if (a.background === 'transparent') {
    if (!meta.hasAlpha) errs.push('需要透明背景（无 Alpha 通道）');
    else { const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const A = (x, y) => data[(y * info.width + x) * 4 + 3]; const e = native ? 0 : 4, W = info.width - 1 - e, H = info.height - 1 - e;
      const corners = [A(e, e), A(W, e), A(e, H), A(W, H)]; if (corners.some(v => v > 40)) errs.push('四角不透明，背景可能没有抠干净');
      const st2 = native ? 4 : 16; let solid = 0; for (let i = 3; i < data.length; i += st2) if (data[i] > 200) solid++; const frac = solid / (data.length / st2); if (frac < 0.05) errs.push('主体几乎不可见'); if (frac > 0.97) errs.push('整张图不透明'); }
  }
  (errs.length ? bad : ok).push(errs.length ? `${f}：${errs.join('；')}` : f);
}
console.log(`合格 ${ok.length} / 必需 ${man.filter(a => !a.optional).length}（另有可选 ${man.filter(a => a.optional).length}）`);
if (missing.length) console.log(`\n缺失 ${missing.length}：\n  ` + missing.join('\n  '));
if (bad.length) console.log(`\n不合格 ${bad.length}：\n  ` + bad.join('\n  '));
if (extra.length) console.log(`\n不在清单中、会被忽略：${extra.map(k => have.get(k)).join(', ')}`);
process.exit(missing.length || bad.length ? 1 : 0);
