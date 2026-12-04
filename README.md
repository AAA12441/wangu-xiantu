# 万古仙途

原创东方玄幻修仙 RPG（网页版 / PWA）。纯前端、离线可玩、无需注册，进度保存在本机浏览器。

在线游玩：https://aaa12441.github.io/wangu-xiantu/ （需仓库已开启 GitHub Pages）

## 当前版本（v0.1）已实现

- 40 个小境界（凡人 → 轮海 → 道宫 → 四极 → 化龙 → 仙台 → 斩道 → 圣人 → 圣人王 → 大圣 → 准帝九重 → 大帝 → 红尘仙），不同大境界有专属玩法（开辟苦海、自选神藏、斩道择道等）
- 31 种原创体质、70 部功法秘术（含原创「九曜真诀」）、10 条大道、45 种物品
- 可交互世界地图：4 层世界 36 个地点，探索迷雾、势力领地、NPC 标记、隐藏地点
- 动态世界模拟：约 110 名 NPC 自主修炼、突破、探险、争斗、结道侣、收徒、生子、开宗立派、证道；势力兴衰与战争；8 种时代更替；修仙大事记
- 回合制策略战斗：技能冷却、神力、五行与特殊属性克制、境界压制、护盾/身法/异象/阵法/法宝、自动与 1/2/4 倍速
- 9 种天劫的专属渡劫场景，可准备丹药、阵盘、法宝与渡劫地点，7 种结局
- 100 个奇遇事件（40 个手写 + 60 个参数化事件族），选择影响因果、关系与后续
- 坊市与黑市（价格随供需、战争、时代波动，高阶物品限量）、赌石、炼丹、祭炼、铭纹
- 宗门：加入、任务、藏经阁、晋升、大比、挑战宗主、开宗立派、设施建设、外交与宣战
- 人物关系：论道、赠礼、切磋、拜师、收徒、结盟、道侣、仇杀，关系图谱
- 闭关与离线结算报告、寿元、因果、轮回转世继承
- 5 种模式：普通、休闲、硬核、沙盒、观察者
- 3 个存档位、自动存档、导出/导入、备份恢复；PWA 可安装、离线可玩
- 美术全部为程序化 SVG/Canvas 原创绘制，音效与配乐由 Web Audio 实时生成

未完成的部分见 [TASKS.md](TASKS.md)。

## 开发

```bash
npm install
npm run dev        # 本地开发
npm test           # 数值模拟与存档测试（vitest）
npm run build      # 正式构建到 dist/
npm run preview -- --port 4173
python3 tests/e2e.py http://localhost:4173/ ./shots   # 浏览器端到端测试（需 playwright + chrome）
```

推送到 `main` 后，GitHub Actions 会自动测试、构建并发布到 `gh-pages` 分支。
首次需在仓库 Settings → Pages 中把 Source 设为 “Deploy from a branch”，分支选 `gh-pages`。

## 文档

- [GAME_DESIGN.md](GAME_DESIGN.md) 设计与数值、原著参考与原创设定的区分
- [TASKS.md](TASKS.md) 进度与后续计划
- [CHANGELOG.md](CHANGELOG.md)
- [ASSET_LICENSES.md](ASSET_LICENSES.md) 素材来源与授权
- [docs/ASSET_SPEC.md](docs/ASSET_SPEC.md) 图片素材生成规格与导入方法（把图片放进 `assets-src/` 即可替换程序绘制）
- [docs/CODEX_PROMPT.md](docs/CODEX_PROMPT.md) 交给 Codex 批量生成全部素材的任务说明
