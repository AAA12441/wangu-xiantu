// v0.2 沿用的像素素材：人物半身像、妖兽/首领、场景与全屏背景、旧大地图、功法类别图标、宗门徽记、应用图标。
// 绘制代码在 scripts/pixel/（逐像素原创绘制）。本脚本把它们写入 public/assets 对应目录。
// 用法：node scripts/generate-assets/legacy.mjs
import fs from 'node:fs';
import { ICONS, SECTS, appIcon } from '../pixel/items.mjs';
import { ASSETS as CHARS } from '../pixel/chars.mjs';
import { ASSETS as SCENES } from '../pixel/scenes.mjs';
const out = [];
const put = (dir, id, fn) => out.push([`public/assets/${dir}/${id}.png`, fn]);
for (const [k, f] of Object.entries(CHARS)) put(k.startsWith('portrait_') ? 'portraits' : k.startsWith('boss_') ? 'bosses' : 'monsters', k, f);
for (const [k, f] of Object.entries(SCENES)) put('maps', k, f);
for (const k in ICONS) put('skills', 'icon_' + k, ICONS[k]);
SECTS.forEach((f, i) => put('ui', 'sect_' + i, f));
put('ui', 'app_icon', appIcon);
for (const [file, f] of out) { fs.mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true }); await f().save(file); }
console.log(`沿用像素素材 ${out.length} 项`);
