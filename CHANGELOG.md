# 更新日志

## v0.1.2 — 2026-12-04
- 新增 `assets-src/manifest.json`（含每张图的完整提示词）、`docs/CODEX_PROMPT.md`、`AGENTS.md`
- 新增脚本：`assets:gen` 批量生成、`assets:check` 验收、`assets:keyout` 纯色去底、`assets:spec` 重建清单

## v0.1.1 — 2026-12-04
- 新增图片素材导入：把图片按 docs/ASSET_SPEC.md 命名放入 assets-src/，构建时自动转 WebP 并替换程序绘制
- 修正野外敌人过强的问题：v0.1.0 中属性中性的同阶自动战斗胜率只有约 2%，现调整为约 66%；属性克制由 ×1.3/×0.8 改为 ×1.25/×0.85
- 战斗数值测试改为固定属性，不再随机失败

## v0.1.0 — 2026-12-03
首个可玩版本。内容见 README，未完成项见 TASKS.md。
