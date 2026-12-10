// 素材总流程：生成全部程序化像素素材 → 应用人工导入的替换素材 → 生成注册表 → 生成清单与 ASSET_SPEC.md。
// 用法：node scripts/generate-assets/index.mjs [--only=characters,tiles,...]
import { execFileSync } from 'node:child_process';
const STEPS = ['legacy', 'characters', 'tiles', 'worldmap', 'effects', 'icons', 'ui'];
const only = (process.argv.find(a => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const run = (f, args = []) => { console.log(`▶ ${f}`); execFileSync(process.execPath, [`scripts/generate-assets/${f}.mjs`, ...args], { stdio: 'inherit' }); };
for (const s of STEPS) if (!only.length || only.includes(s)) run(s);
run('import', ['--apply']);
run('registry');
run('manifest');
