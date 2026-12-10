// 各类素材的规格（尺寸、透明、朝向、帧布局、用途、生成提示词）。清单生成与验收共用。
// 尺寸单位为像素；整数倍放大显示，禁止平滑缩放。
export const STYLE = '2D 像素画，东方玄幻修仙，俯视 3/4 视角，硬边缘，有限色板，1px 深色描边，无抗锯齿';
export const STYLE_EN = '2D pixel art, eastern xianxia fantasy, top-down 3/4 view, crisp edges, limited palette, 1px dark outline, no anti-aliasing';
/** 按 ID 前缀匹配规格；越靠前越优先 */
export const SPECS = [
  { re: /^char_/, cat: 'characters', cn: '角色分层图', en: 'modular character layer sheet', size: [256, 240], frame: [32, 48], alpha: true, facing: '下/右/上（左向由右向镜像）', layout: '8 列 × 5 行：行0 下(走4+站2) 行1 右 行2 上 行3 攻3/施法3/受击/倒地 行4 打坐2/御剑2/突破2', usage: '玩家与 NPC 的组合式外观；颜色用标记色在运行时替换', prompt: '像素人物分层精灵图，32×48 帧', promptEn: 'pixel art character layer sprite sheet, 32x48 frames', palette: '标记色：肤 #ff00ff 系、主色 #00ff00 系、辅色 #0000ff 系、发 #ffff00 系' },
  { re: /^portrait_/, cat: 'portraits', cn: '人物半身像', en: 'character bust portrait', size: [80, 96], alpha: true, facing: '正面略侧', layout: '单帧', usage: '人物卡、对话、榜单', prompt: '修仙者像素半身像，古风发髻与衣袍', promptEn: 'pixel art bust portrait of a xianxia cultivator, hair bun and robes' },
  { re: /^beast_/, cat: 'monsters', cn: '妖兽', en: 'monster', size: [96, 96], alpha: true, facing: '朝左', layout: '单帧（战斗中以呼吸、位移表现动作）', usage: '战斗、秘境', prompt: '像素妖兽，朝左', promptEn: 'pixel art spirit beast facing left' },
  { re: /^boss_/, cat: 'bosses', cn: '首领妖兽', en: 'boss monster', size: [96, 96], alpha: true, facing: '朝左', layout: '单帧', usage: '首领战（目标尺寸 128+，现为 96）', prompt: '像素首领妖兽，威压感，朝左', promptEn: 'pixel art boss monster, imposing, facing left' },
  { re: /^worldmap_/, cat: 'maps', cn: '世界地图', en: 'world map', size: [480, 624], alpha: false, facing: '俯视', layout: '单图 + 侧车 json（地点像素坐标）', usage: '世界页可缩放地图', prompt: '像素风世界地图，山川河流海岛', promptEn: 'pixel art overworld map, mountains rivers islands' },
  { re: /^(scene_|bg_|cover)/, cat: 'maps', cn: '场景插画', en: 'scene illustration', alpha: false, facing: '—', layout: '单图', usage: '事件与结果弹窗插图、封面', prompt: '像素风修仙场景插画', promptEn: 'pixel art xianxia scene illustration' },
  { re: /^trib_/, cat: 'maps', cn: '天劫背景', en: 'tribulation backdrop', size: [240, 360], alpha: false, facing: '—', layout: '单图（竖屏）', usage: '渡劫界面', prompt: '像素风天劫雷云', promptEn: 'pixel art heavenly tribulation storm clouds' },
  { re: /^tiles_/, cat: 'tilesets', cn: '图块集', en: 'tileset', alpha: true, facing: '俯视 3/4', layout: '32×32 网格，侧车 json 给出名称→索引或精灵矩形', usage: '局部场景、秘境', prompt: '像素图块集 32×32', promptEn: 'pixel art 32x32 tileset' },
  { re: /^bld_/, cat: 'buildings', cn: '建筑', en: 'building', alpha: true, facing: '俯视 3/4', layout: '单图（部分含动画帧），侧车 json 给出占地、灯光', usage: '城镇、宗门（随等级变化）', prompt: '东方古建筑像素图', promptEn: 'pixel art east asian building, top-down 3/4' },
  { re: /^mapicon_/, cat: 'ui', cn: '地图图标', en: 'map node icon', size: [24, 24], alpha: true, facing: '—', layout: '单帧', usage: '世界地图地点标记', prompt: '像素地图图标', promptEn: 'pixel art map icon' },
  { re: /^ui_(nav_(home|world|char|sect|more)|ic_)/, cat: 'ui', cn: '界面图标', en: 'ui icon', size: [48, 48], alpha: true, facing: '—', layout: '单帧（2 倍像素，CSS 显示 24×24）', usage: '底部导航、顶栏、按钮', prompt: '像素界面图标', promptEn: 'pixel art ui icon' },
  { re: /^ui_/, cat: 'ui', cn: '界面框体', en: 'ui frame', alpha: true, facing: '—', layout: '九宫格（侧车 json 的 slice 为切边像素；2 倍像素绘制）', usage: '面板、按钮、页签、对话框等界面皮肤', prompt: '像素界面框体', promptEn: 'pixel art ui frame' },
  { re: /^frame_g/, cat: 'ui', cn: '品阶边框', en: 'grade frame', size: [36, 36], alpha: true, facing: '—', layout: '单帧', usage: '物品格品阶边框（同时显示品阶文字）', prompt: '像素物品框', promptEn: 'pixel art item slot frame' },
  { re: /^sect_/, cat: 'ui', cn: '宗门徽记', en: 'sect emblem', size: [32, 32], alpha: true, facing: '—', layout: '单帧', usage: '宗门列表', prompt: '像素宗门徽记', promptEn: 'pixel art sect emblem' },
  { re: /^app_icon/, cat: 'ui', cn: '应用图标', en: 'app icon', alpha: true, facing: '—', layout: '单帧', usage: 'PWA 图标源', prompt: '像素应用图标', promptEn: 'pixel art app icon' },
  { re: /^it_/, cat: 'items', cn: '物品图标', en: 'item icon', size: [32, 32], alpha: true, facing: '—', layout: '单帧', usage: '背包、商店、掉落', prompt: '像素物品图标 32×32', promptEn: 'pixel art item icon 32x32' },
  { re: /^eq_/, cat: 'equipment', cn: '装备图标', en: 'equipment icon', size: [32, 32], alpha: true, facing: '斜 45°', layout: '单帧', usage: '装备栏、背包', prompt: '像素法器图标 32×32', promptEn: 'pixel art magic equipment icon 32x32' },
  { re: /^icon_/, cat: 'skills', cn: '功法类别图标', en: 'technique category icon', size: [32, 32], alpha: true, facing: '—', layout: '单帧', usage: '功法列表', prompt: '像素功法图标', promptEn: 'pixel art skill icon' },
  { re: /^fx_/, cat: 'effects', cn: '技能特效', en: 'skill effect', frame: [64, 64], alpha: true, facing: '朝右（投射物）', layout: '横排帧，侧车 json 给出 anims', usage: '战斗', prompt: '像素技能特效帧动画 64×64', promptEn: 'pixel art spell effect animation 64x64 frames' },
];
export const specOf = id => SPECS.find(s => s.re.test(id));
/** 尚未制作、希望补充的素材（不会被游戏加载，仅列入清单供美术参考） */
export const WISHLIST = [
  { id: 'bgm_title', cat: 'music', cn: '标题曲', en: 'title theme', usage: '标题画面（现为实时合成五声音阶）', prompt: '古琴与箫，空灵悠远，可循环', promptEn: 'guqin and xiao flute, ethereal, loopable', priority: 2 },
  { id: 'bgm_battle', cat: 'music', cn: '战斗曲', en: 'battle theme', usage: '战斗（现为实时合成）', prompt: '琵琶与鼓，急促，可循环', promptEn: 'pipa and drums, urgent, loopable', priority: 2 },
  { id: 'sfx_thunder', cat: 'audio', cn: '天雷', en: 'thunder strike', usage: '渡劫（现为合成噪声）', prompt: '近距离雷击', promptEn: 'close thunder strike', priority: 3 },
  { id: 'boss_dragon_128', cat: 'bosses', cn: '真龙首领（128px）', en: 'dragon boss 128px', usage: '高境界首领战', prompt: '像素真龙，盘旋，128×128', promptEn: 'pixel art coiling dragon boss 128x128', priority: 2 },
  { id: 'npc_elite_48x64', cat: 'npcs', cn: '精英人物 48×64', en: 'elite character 48x64', usage: '宗主、老祖等精英 NPC（现用 32×48 组合角色）', prompt: '像素精英修士 48×64，八方向', promptEn: 'pixel art elite cultivator 48x64', priority: 3 },
];
