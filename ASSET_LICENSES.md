# 素材来源与授权

| 素材 | 位置 | 来源 | 授权 |
|---|---|---|---|
| 应用图标（SVG 及 192/512/180 PNG） | `public/` | 本项目原创，手写 SVG，由 `scripts/icons.mjs` 转 PNG | 随项目 |
| 人物立绘、NPC 头像 | `src/art.tsx` `Portrait` | 本项目原创，代码按种子实时绘制 | 随项目 |
| 妖兽与首领形象（8 种） | `src/art.tsx` `Beast` | 同上 | 随项目 |
| 物品/功法/法宝图标（28 种图形） | `src/art.tsx` `Icon` | 同上 | 随项目 |
| 场景背景（11 类 × 4 层世界）、封面 | `src/art.tsx` `Scene` `Cover` | 同上 | 随项目 |
| 世界地图 | `src/ui/World.tsx` | 同上 | 随项目 |
| 天劫画面、赌石原石 | `src/ui/Battle.tsx` `src/ui/World.tsx` | 同上（Canvas / SVG） | 随项目 |
| 音效与配乐 | `src/audio.ts` | Web Audio 实时合成，无音频文件 | 随项目 |
| 字体 | — | 使用设备自带的中文衬线/黑体，不随项目分发 | — |

没有使用任何 AI 生成图片、第三方图片或音频素材，也没有使用《遮天》动画、漫画或其他游戏的素材。

第三方代码依赖：React、Zustand（MIT），Vite、vite-plugin-pwa、Workbox（MIT），sharp（Apache-2.0，仅构建图标时使用）。

## 外部导入的图片

`assets-src/` 中的图片由项目所有者自行生成并放入，来源与授权请在此处逐批登记（日期、生成工具、文件范围）。
