// 按 assets-src/manifest.json 调用 OpenAI 图像接口批量生成素材。已存在的文件会跳过，可反复运行补齐。
// 用法：OPENAI_API_KEY=... node scripts/gen-images.mjs [--only 前缀] [--force] [--include-optional]
// 可选环境变量：IMAGE_MODEL（默认 gpt-image-1）、IMAGE_QUALITY（默认 high）、CONCURRENCY（默认 3）
// 密钥只从环境变量读取，切勿写入仓库。
import fs from 'node:fs';
const KEY = process.env.OPENAI_API_KEY; if (!KEY) { console.error('缺少环境变量 OPENAI_API_KEY'); process.exit(1); }
const MODEL = process.env.IMAGE_MODEL || 'gpt-image-1', QUALITY = process.env.IMAGE_QUALITY || 'high', CONC = +(process.env.CONCURRENCY || 3);
const args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '', force = args.includes('--force'), opt = args.includes('--include-optional');
const DIR = 'assets-src', man = JSON.parse(fs.readFileSync(`${DIR}/manifest.json`, 'utf8')).assets;
const todo = man.filter(a => (opt || !a.optional) && a.file.startsWith(only) && (force || !fs.existsSync(`${DIR}/${a.file}`)));
console.log(`待生成 ${todo.length} 张（模型 ${MODEL}）`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function gen(a) {
  for (let t = 1; t <= 4; t++) {
    try {
      const r = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODEL, prompt: a.prompt, size: a.size, background: a.background, output_format: 'png', quality: QUALITY, n: 1 }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
      fs.writeFileSync(`${DIR}/${a.file}`, Buffer.from(j.data[0].b64_json, 'base64')); console.log('✓', a.file); return;
    } catch (e) { console.warn(`✗ ${a.file} 第${t}次失败：${e.message}`); if (/safety|policy|content/i.test(e.message)) return; await sleep(4000 * t); }
  }
}
let i = 0; await Promise.all(Array.from({ length: CONC }, async () => { while (i < todo.length) await gen(todo[i++]); }));
console.log('完成。运行 npm run assets:check 验收。');
