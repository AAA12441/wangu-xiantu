# 给编码代理的仓库说明

- 这是纯前端网页游戏，`npm ci` 安装，`npm test` 测试，`npm run build` 构建。
- 美术风格为像素画。当前全部图片素材由 `scripts/pixel/` 中的代码逐像素绘制，运行 `npm run assets:pixel` 重新生成到 `assets-src/`。
- 想用其他来源的图片替换某一项：按 `docs/ASSET_SPEC.md` 的文件名覆盖 `assets-src/` 中对应的 PNG，用 `npm run assets:check` 验收。注意之后运行 `assets:pixel` 会覆盖它，需加 `--only` 只重绘指定前缀。
- 不得把任何 API 密钥写入文件或提交。
- `public/assets/` 和 `src/assets.gen.json` 由构建生成，`public/assets/` 不提交。
- 改动游戏数据（`src/data.ts` 中的物品、势力等）后：
  - 运行 `npm run assets:spec` 重新生成素材清单与 `docs/ASSET_SPEC.md`。
  - 在 `scripts/pixel/items.mjs` 与 `scripts/item-visuals.mjs` 中为新物品补上绘制与描述。
