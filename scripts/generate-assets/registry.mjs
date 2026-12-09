// 扫描 public/assets/** 生成素材注册表 src/assets/registry.gen.json。
// 素材 ID = 文件名（不含扩展名），全项目唯一。同名 .json 为该素材的元数据（帧尺寸、动画、图块索引等）。
// 用法：node scripts/generate-assets/registry.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const ROOT = 'public/assets', OUT = 'src/assets/registry.gen.json';
const reg = {}, dup = [];
async function walk(dir) {
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f), st = fs.statSync(p);
    if (st.isDirectory()) { await walk(p); continue; }
    const ext = path.extname(f).toLowerCase();
    if (!['.png', '.webp', '.ogg', '.mp3', '.wav'].includes(ext)) continue;
    const id = path.basename(f, ext), rel = path.relative('public', p).split(path.sep).join('/'), cat = path.relative(ROOT, dir).split(path.sep)[0];
    if (reg[id]) { dup.push(`${id}: ${reg[id].path} / ${rel}`); continue; }
    const e = { path: rel, cat };
    if (ext === '.png' || ext === '.webp') { const m = await sharp(p).metadata(); e.w = m.width; e.h = m.height; }
    const side = p.slice(0, -ext.length) + '.json';
    if (fs.existsSync(side)) Object.assign(e, JSON.parse(fs.readFileSync(side, 'utf8')));
    reg[id] = e;
  }
}
await walk(ROOT);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(reg, null, 0).replace(/},"/g, '},\n"'));
console.log(`素材注册表：${Object.keys(reg).length} 项`);
if (dup.length) { console.error('素材 ID 重复：\n' + dup.join('\n')); process.exit(1); }
