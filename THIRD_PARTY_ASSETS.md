# 第三方素材与许可（THIRD_PARTY_ASSETS）

## 结论

**截至 1.0.0-alpha.1，游戏内的全部图片均为本项目原创（2026-12-10 起，部分素材改为项目所有者用 ChatGPT 生成的原创图，见下文「ChatGPT 生成的素材」），由仓库中的脚本逐像素程序化生成；音乐与音效由 Web Audio 实时合成。没有使用、下载或外链任何第三方图片、音频或字体文件。** 因此本表目前没有第三方素材条目。

| 素材 | 位置 | 来源 | 许可 |
|---|---|---|---|
| 全部 PNG（角色分层、人物半身像、妖兽/首领、图块集、建筑、世界地图、物品/装备/功法图标、技能特效、界面图标、场景与天劫背景） | `public/assets/**` | 本项目原创：`scripts/generate-assets/*.mjs` 与 `scripts/pixel/*.mjs` 逐像素绘制，`npm run assets:generate` 可完全重新生成（旧版素材已验证可逐字节复现） | 随本项目 |
| 应用图标 | `public/icon*.png` `public/icon.svg` | 由 `app_icon` 放大生成；SVG 为手写 | 随本项目 |
| 配乐与音效 | `src/audio/audio.ts` | Web Audio 振荡器与噪声实时合成，无音频文件 | 随本项目 |
| 字体 | — | 使用设备自带中文字体，不随项目分发 | — |

第三方**代码**依赖（不含素材）：React、React DOM、Zustand（MIT）；Vite、vite-plugin-pwa、Workbox、Vitest（MIT）；sharp（Apache-2.0，仅在构建期生成素材，不进入发布包）；TypeScript（Apache-2.0）。

## 调研记录：素材网站

开发环境的网络代理只放行少数主机，下列网站**无法访问**（HTTP 状态码 000，连接被代理拒绝），因此没有从这些网站获取任何素材：

| 网站 | 访问结果 | 若要人工获取 |
|---|---|---|
| itch.io（免费像素素材包） | 无法访问 | 在浏览器中搜索 “pixel art top down tileset CC0”，打开素材页确认 License 一栏写明 CC0 或 CC BY 并允许商用与再分发；下载后见下文「导入流程」 |
| OpenGameArt.org | 无法访问 | 每个素材页右侧有 License 列表；优先选 CC0，CC BY 需署名，CC BY-SA / GPL 会要求衍生作品同许可（见下文） |
| Kenney.nl | 无法访问 | Kenney 素材均为 CC0，但其风格为西式/卡通，与本作东方像素风不符，仅适合作为占位或界面元素参考 |
| CraftPix.net | 无法访问 | 免费区素材使用 CraftPix 自有许可（允许商用，**不允许**单独再分发素材文件），放进公开仓库前须逐一核对；付费素材不得提交 |
| Lospec.com（色板） | 无法访问 | 色板本身通常不受版权保护；本作使用自定义色板（`scripts/pixel/lib.mjs` 的 `P`/`R`） |
| Freesound.org（音效） | 无法访问 | 每个音效单独标注 CC0 / CC BY / CC BY-NC；**不要**使用 BY-NC（禁止商用）的音效 |

GitHub 项目调研（`raw.githubusercontent.com` 可访问，`api.github.com` 被拒）：

| 项目 | 结论 |
|---|---|
| Universal LPC Spritesheet Character Generator / LPC 素材 | 可访问。素材为 CC BY-SA 3.0 / GPL 3.0 / OGA-BY 等多许可混合，逐图层署名要求繁重；BY-SA/GPL 会传染到衍生图像，且风格为西式奇幻。**未采用**，改为自研同类机制：分层组合 + 标记色换色（`src/render/characters.ts`） |
| Pixelorama、LibreSprite、Piskel | 像素画编辑工具（代码许可 MIT/GPL），不附带可直接使用的游戏素材；**工具许可不等于素材许可**。推荐美术用它们编辑 `docs/ASSET_SPEC.md` 列出的 PNG |
| Tiled、LDtk | 地图编辑器。本作局部场景按地区程序生成（`src/render/local/scene.ts`），暂不需要手绘地图文件；若以后手绘城镇，可导出 JSON 再接入 |
| Phaser | 评估后未采用：完整引擎体积大（压缩后约 1MB），而本作只需瓦片绘制、精灵与粒子，自研 Canvas 2D 渲染（`src/render/`）更轻、更易与 React 界面和存档逻辑对接 |
| Data-Pixels、pixel-art-tools 类项目 | 程序化像素绘制思路与本作 `scripts/pixel/lib.mjs` 相同（逐像素数据 → PNG），未引入代码 |

## 许可兼容性说明

- 本项目代码与原创素材随仓库发布。若日后引入第三方素材：
  - **CC0**：可直接使用，建议仍在本表登记来源。
  - **CC BY**：可用，须在本表与游戏「关于」中署名（作者、标题、链接、许可）。
  - **CC BY-SA**：改编后的素材须以相同许可发布；与仓库其他内容的许可需分开说明，不得声称整体为其他许可。
  - **GPL 素材**：会对“衍生作品”提出同许可要求，建议不用。
  - **CC BY-NC / 仅限个人使用 / 付费素材**：不得提交到公开仓库。
  - 无法确认可公开分发的素材：不得提交。
- 发布版本不依赖任何外链图片：所有素材都在 `public/assets/` 中随构建产物发布并由 PWA 缓存。

## 导入流程（人工获取素材后）

1. 对照 `docs/ASSET_SPEC.md` 把文件改名为要替换的素材 ID（如 `beast_wolf.png`），尺寸与原图相同或为整数倍。
2. `npm run assets:import -- <文件夹> --source "作者 / 网址" --license "CC0"`：校验尺寸与透明通道，复制到 `assets-import/` 并登记来源。
3. 在本文件表格中新增一行：名称、作者、网址、许可、是否允许修改/商用/再分发、署名要求、用于哪些素材 ID。
4. `npm run assets:validate && npm test` 验收后提交。

## 已登记的第三方素材

（暂无）

| 名称 | 作者 | 网址 | 许可 | 可修改 | 可商用 | 可再分发 | 署名要求 | 用于 |
|---|---|---|---|---|---|---|---|---|

## ChatGPT 生成的素材

- 提示词与流程见 `docs/ART_PROMPTS_CHATGPT.md`。导入时 `scripts/art-sheets/slice.mjs` 在 `assets-import/imported.json` 记录来源：「ChatGPT 图像生成（OpenAI）」。
- 按 OpenAI 服务条款，生成内容归使用者所有。提示词只描述原创设计，不指向任何现有作品。
- 原始图集放在 `art-in/`，不提交。仓库只提交裁切后的游戏素材。
- 2026-12-10 已导入第 1–3 批（图集 S01–S14，共 143 个素材 ID）：妖兽与首领、男女半身像、地表图块、地面装饰、场景道具与建筑、战斗/场景背景、全部技能特效。图集由项目所有者用 ChatGPT 生成并提供；逐项来源见 `docs/art-import-log.json`。
- 同日导入第 4–5 批（S15–S27）：功法类型、宗门徽记、地图图标、应用图标、全部物品与装备图标、天劫与剧情插画。27 张图集全部导入完毕，共 441 个素材 ID。
- `public/icon*.png`（PWA 图标）已由 `npm run art:pwa` 用 ChatGPT 生成的 `app_icon` 重新缩放生成。
- 第二期（`docs/ART_PROMPTS_CHATGPT_UI.md`，S28–S62）已导入 85 项：界面框体与图标 `ui_*`、品阶边框 `frame_g1..10`、世界地图 `worldmap_0..7`、人物分层（身体、服装、发型、饰品、御剑特效）。人物分层只取新图的明暗与颜色，轮廓和换色标记沿用原图。
- 仍为程序生成的素材：`ui_toast`（生成图两端装饰过大，拼接后变形）、武器图层 `char_weapon_*`（剑身只有 1–2 像素宽，生成图对不齐，剑身变暗），以及 `char_hair_5`（光头，空图层）。`docs/art-prompts/ref/` 的参考图由旧的程序素材放大而成，同为本项目原创。
- 主角专属头像 `portrait_my_1..6`（少年、青年、壮年、中年、老年、仙人）：项目所有者按 `docs/ART_PROMPTS_MY_ICON.md` 用 ChatGPT 生成 3×2 年龄段立绘表，由 `scripts/art-sheets/my-portraits.mjs` 裁切为 80×96 透明像素头像。创建角色时头像选「专属头像」（portrait = 0），游戏内随年龄与境界自动切换。
