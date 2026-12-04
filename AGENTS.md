# 给编码代理的仓库说明

- 这是纯前端网页游戏，`npm ci` 安装，`npm test` 测试，`npm run build` 构建。
- 美术风格为像素画；图片素材任务见 `docs/CODEX_PROMPT.md`；任务清单是 `assets-src/manifest.json`，验收用 `npm run assets:check`。
- 不得用程序绘图或下载网图冒充生成的素材。
- 不得把任何 API 密钥写入文件或提交。
- `public/assets/` 和 `src/assets.gen.json` 由构建生成，`public/assets/` 不提交。
- 改动游戏数据（`src/data.ts` 中的物品、势力等）后，运行 `npm run assets:spec`，重新生成素材清单与 `docs/ASSET_SPEC.md`。
- 素材任务的交付物是 zip（见 docs/CODEX_PROMPT.md 第 6 节），zip 不提交到仓库，`deliverables/` 目录除外。
