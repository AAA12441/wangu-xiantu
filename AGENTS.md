# 给编码代理的仓库说明

- 纯前端网页游戏（React 19 + TypeScript + Vite + Zustand + Canvas 2D）。`npm ci` 安装，`npm test` 测试，`npm run build` 构建（含 `tsc --noEmit`）。
- 架构、分层与模块接口约定见 `docs/DEV_CONTRACT.md`。`src/engine` 必须保持纯逻辑，不依赖 DOM 或 React，以便在 vitest 和 node 下运行。
- 数值都在 `src/data/config.ts`。改动平衡后运行 `npx vitest run tests/sim.test.ts`，查看自动游玩的统计输出（加 `--silent=false`）。
- 美术为原创像素画，全部由 `scripts/generate-assets/` 生成到 `public/assets/<类别>/`（已提交），并生成 `src/assets/registry.gen.json`、`public/assets/asset-manifest.json`、`docs/ASSET_SPEC.md`。
  - 重新生成：`npm run assets:generate`；校验：`npm run assets:validate`。
  - 规范见 `ART_STYLE_GUIDE.md`：尺寸、调色板、最近邻缩放、整数倍放大。
  - 素材 ID 即文件名（不含扩展名）。代码通过 `src/render/assets.ts` 按 ID 取图，不直接写路径。
- 导入外部素材：`npm run assets:import -- --source <目录> --license <许可证>`。必须先按 `THIRD_PARTY_ASSETS.md` 核实许可证，无法确认可公开分发的素材不得提交；不得使用第三方图片外链。
- ChatGPT 生成素材的流程在 `scripts/art-sheets/`：`layout.mjs` 是图集布局的唯一来源，`catalog.mjs` 存放画面描述。`prompts.mjs` 生成 `docs/ART_PROMPTS_CHATGPT.md`，`slice.mjs` 负责裁切导入。新增素材后要在 `catalog.mjs` 补描述，再运行 `npm run art:prompts` 和 `npm run art:selftest`。第 6–8 批（界面 `ui_*`、`frame_g*`、`worldmap_*`、`char_*`）由 `prompts-ui.mjs` 生成中文提示词与 `docs/art-prompts/ref/` 参考图；界面皮肤由 `src/ui/skin.ts` 把 `ui_*` 设为 CSS 变量并给 `<html>` 加 `.skin`，样式在 `style.css` 末尾，缺图时不加 `.skin`，界面退回纯 CSS。
- 浏览器测试：开发服务器的 HMR 会在文件改动时整页刷新，回到标题画面。做 e2e 请用 `npm run build && npx vite preview --port 5191`，再运行 `npm run e2e`。
- 不得把任何 API 密钥写入文件或提交。
- 不要使用其他作品（小说、商业游戏）中的角色、情节或专有名词。
