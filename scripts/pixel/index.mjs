// 生成全部像素素材到 assets-src/。用法：node scripts/pixel/index.mjs [--sheet 目录] [--only 前缀]
import fs from 'node:fs';
import sharp from 'sharp';
import { ITEMS } from '../../src/data.ts';
import { ITEM_DRAW, ICONS, SECTS, stone, appIcon } from './items.mjs';
const args = process.argv.slice(2), sheetDir = args.includes('--sheet') ? args[args.indexOf('--sheet') + 1] : '', only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const out = {};
const add = (name, fn) => { if (!name.startsWith(only)) return; out[name] = fn; };
for (const it of ITEMS) { if (!ITEM_DRAW[it.id]) throw new Error('缺少物品绘制：' + it.id); add('item_' + it.id, ITEM_DRAW[it.id]); }
for (const k in ICONS) add('icon_' + k, ICONS[k]);
SECTS.forEach((f, i) => add('sect_' + i, f));
for (let i = 0; i < 4; i++) add('stone_' + i, () => stone(i));
add('app_icon', appIcon);
let mods = [];
try { mods.push(await import('./chars.mjs')); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
try { mods.push(await import('./scenes.mjs')); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
for (const m of mods) for (const [k, f] of Object.entries(m.ASSETS)) add(k, f);
const imgs = {};
for (const [k, f] of Object.entries(out)) { const g = f(); imgs[k] = g; await g.save(`assets-src/${k}.png`); }
console.log(`像素素材 ${Object.keys(imgs).length} 项已写入 assets-src/`);
if (sheetDir) { // 按尺寸分组拼成预览图
  fs.mkdirSync(sheetDir, { recursive: true }); const groups = {};
  for (const [k, g] of Object.entries(imgs)) (groups[`${g.w}x${g.h}`] ||= []).push([k, g]);
  for (const [sz, list] of Object.entries(groups)) {
    const [w, h] = sz.split('x').map(Number), sc = w <= 32 ? 4 : w <= 64 ? 3 : 2, cols = Math.max(1, Math.min(w <= 48 ? 10 : 4, Math.floor(1400 / (w * sc + 8)))), cw = w * sc + 8, ch = h * sc + 22;
    const W = cols * cw, H = Math.ceil(list.length / cols) * ch, comps = [];
    for (let i = 0; i < list.length; i++) { const [k, g] = list[i]; const buf = await sharp(Buffer.from(g.d.buffer), { raw: { width: g.w, height: g.h, channels: 4 } }).resize(g.w * sc, g.h * sc, { kernel: 'nearest' }).png().toBuffer();
      const x = (i % cols) * cw + 4, y = Math.floor(i / cols) * ch + 4; comps.push({ input: buf, left: x, top: y }, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="16"><text x="0" y="12" font-size="11" fill="#c9a961" font-family="monospace">${k}</text></svg>`), left: x, top: y + h * sc + 2 }); }
    await sharp({ create: { width: W, height: H, channels: 4, background: '#3a4246' } }).composite(comps).png().toFile(`${sheetDir}/sheet_${sz}.png`);
  }
  console.log('预览图：', fs.readdirSync(sheetDir).filter(f => f.startsWith('sheet_')).join(', '));
}
