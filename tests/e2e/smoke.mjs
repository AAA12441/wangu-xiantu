// 端到端冒烟：390×844（iPhone 竖屏）走一遍 新游戏 → 修炼 → 各标签页 → 世界地图 → 战斗/事件弹窗处理。
// 用法：先 `npm run build && npx vite preview --port 5191`，再 `node tests/e2e/smoke.mjs [输出目录]`（可用 URL 环境变量改地址）
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL ?? 'http://localhost:5191/', OUT = process.argv[2] ?? 'e2e-shots';
import fs from 'node:fs'; fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const shot = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${n}.png` }); };
const click = async (text, opt = {}) => { const el = page.getByRole('button', { name: text, exact: opt.exact ?? false }).first(); await el.click({ timeout: 4000 }); await page.waitForTimeout(250); };
/** 处理所有弹窗：事件选第一个选项、战斗点自动、其余点主按钮 */
let battleShot = false;
async function drain(max = 12) {
  for (let i = 0; i < max; i++) {
    const mask = page.locator('.mask'); if (!(await mask.count())) return;
    const battle = page.locator('.mask canvas'); if (await battle.count()) { const start = page.locator('.bv-btn.primary').first(); if (await start.count()) await start.click().catch(() => {}); const auto = page.getByRole('button', { name: /自动/ }).first(); if (await auto.count()) await auto.click().catch(() => {}); if (!battleShot) await shot('17_battle_pre'); await page.waitForTimeout(1500); if (!battleShot) { battleShot = true; await shot('17_battle'); } await page.waitForTimeout(2500); const done = page.getByRole('button', { name: /继续|离开|确定|结束|收下/ }).first(); if (await done.count()) await done.click().catch(() => {}); continue; }
    const b = page.locator('.mask .dlg .btn:not([disabled])').first(); if (await b.count()) await b.click().catch(() => {}); await page.waitForTimeout(300);
  }
}
await page.goto(URL); await page.waitForTimeout(1500); await shot('01_title');
await click('新的旅程'); await click('开始'); await page.waitForTimeout(500); await shot('02_create');
// 天命石碑：开启 → 滚动 → 结果；重掷并跳过动画；刷新页面后结果与剩余次数不变
await click('开启天命'); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/02b_spinning.png` });
await page.getByRole('button', { name: /接受天命/ }).waitFor({ timeout: 15000 }); await shot('03_create_result');
const resA = await page.locator('.fate-text').first().innerText();
await click('重掷天命'); await page.waitForTimeout(300); await click('跳过动画'); await page.getByRole('button', { name: /接受天命/ }).waitFor({ timeout: 8000 });
const resB = await page.locator('.fate-text').first().innerText(), left = await page.getByRole('button', { name: /重掷天命/ }).innerText();
console.log('reroll changed:', resA !== resB, '|', left);
await page.reload(); await page.waitForTimeout(1500); await click('新的旅程'); await click('开始'); await page.getByRole('button', { name: /接受天命/ }).waitFor({ timeout: 8000 });
const resC = await page.locator('.fate-text').first().innerText(), left2 = await page.getByRole('button', { name: /重掷天命/ }).innerText();
if (resC !== resB || left2 !== left) errors.push(`刷新后天命改变：${left} → ${left2}`); else console.log('refresh kept fate & count:', left2);
await page.locator('.stele').scrollIntoViewIfNeeded(); await shot('03_create_stele');
await click('接受天命'); await page.waitForTimeout(1500); console.log('after start:', errors.join(' || ').slice(0, 800), (await page.locator('body').innerText()).slice(0, 120)); await drain(); await shot('04_home');
await click('打坐修炼'); await page.locator('.hud .speed button').nth(4).click(); await page.waitForTimeout(5000); await drain(); await shot('05_cultivating');
await click('世界', { exact: true }); await page.waitForTimeout(1200); await shot('06_world');
await click('角色', { exact: true }); await shot('07_char'); await click('储物袋'); await shot('08_bag'); await click('返回');
await click('功法'); await shot('09_techs'); await click('返回');
await click('宗门', { exact: true }); await shot('10_sect');
await click('更多', { exact: true }); await shot('11_more'); await click('天下榜单'); await shot('12_rank'); await click('返回');
await click('百科'); await shot('13_codex'); await click('返回'); await click('设置与存档'); await shot('14_settings'); await click('返回');
await click('修行', { exact: true }); await click('探索'); await page.waitForTimeout(800); await shot('15_explore'); await drain();
await click('突破'); await shot('16_break'); await click('返回');
for (let i = 0; i < 10 && !battleShot; i++) { await click('探索').catch(() => {}); await page.waitForTimeout(600); await drain(); }
if (!battleShot) { // 探索没碰上战斗：用调试钩子直接开一场
  await page.goto(URL + (URL.includes('?') ? '&' : '?') + 'debug'); await page.waitForTimeout(1500); await click('继续');
  await page.waitForTimeout(800); await page.evaluate(() => window.__wgxt.act(g => window.__wgxt.startBattle(g, { kind: 'wolf', lvOff: -1 }))); await page.waitForTimeout(600); await drain(3);
}
console.log('battle shot:', battleShot);
console.log(errors.length ? errors.join('\n') : '无页面错误'); await browser.close(); process.exit(errors.length ? 1 : 0);
