// 导入外部 PNG 替换程序化素材（按文件名=素材 ID 匹配）。
//   node scripts/generate-assets/import.mjs <文件夹> --source "作者 / 网址" --license "CC0"
//     校验尺寸（允许整数倍，按最近邻缩回）、透明通道，复制到 assets-import/<id>.png 并登记来源。
//   node scripts/generate-assets/import.mjs --apply
//     把 assets-import/ 中的全部替换图覆盖到 public/assets 对应位置（素材总流程会自动执行）。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const REG = 'src/assets/registry.gen.json', DIR = 'assets-import', LOG = path.join(DIR, 'imported.json');
const args = process.argv.slice(2), opt = k => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const reg = JSON.parse(fs.readFileSync(REG, 'utf8')), log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, 'utf8')) : {};
if (args[0] === '--apply') {
  let n = 0; for (const id of Object.keys(log)) { const src = path.join(DIR, id + '.png'), e = reg[id]; if (!fs.existsSync(src) || !e) continue; fs.copyFileSync(src, path.join('public', e.path)); n++; }
  console.log(`应用导入素材 ${n} 项`); process.exit(0);
}
const from = args[0]; if (!from || !fs.existsSync(from)) { console.error('用法：node scripts/generate-assets/import.mjs <文件夹> --source "来源" --license "许可"'); process.exit(1); }
const source = opt('--source'), license = opt('--license');
if (!source || !license) { console.error('必须用 --source 与 --license 注明来源和许可证（无法确认可公开分发的素材不得导入）'); process.exit(1); }
fs.mkdirSync(DIR, { recursive: true }); let ok = 0, bad = 0;
for (const f of fs.readdirSync(from).filter(f => f.toLowerCase().endsWith('.png'))) {
  const id = path.basename(f, path.extname(f)), e = reg[id], file = path.join(from, f);
  if (!e) { console.warn(`✗ ${f}：没有 ID 为「${id}」的素材（见 docs/ASSET_SPEC.md）`); bad++; continue; }
  const m = await sharp(file).metadata(); const kx = m.width / e.w, ky = m.height / e.h;
  if (kx !== ky || !Number.isInteger(kx) || kx < 1) { console.warn(`✗ ${f}：尺寸 ${m.width}×${m.height}，应为 ${e.w}×${e.h} 或其整数倍`); bad++; continue; }
  if (!m.hasAlpha && e.cat !== 'maps') { console.warn(`✗ ${f}：缺少透明通道`); bad++; continue; }
  await sharp(file).resize(e.w, e.h, { kernel: 'nearest' }).png().toFile(path.join(DIR, id + '.png'));
  fs.copyFileSync(path.join(DIR, id + '.png'), path.join('public', e.path));
  log[id] = { source, license, file: f, date: new Date().toISOString().slice(0, 10) }; ok++; console.log(`✓ ${id}`);
}
fs.writeFileSync(LOG, JSON.stringify(log, null, 1));
console.log(`导入 ${ok} 项，失败 ${bad} 项。请在 THIRD_PARTY_ASSETS.md 中登记作者、网址、许可与署名要求。`);
