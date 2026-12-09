// 世界地图：八层世界的全部地点。坐标为 0–100 的地图百分比。
// danger 为建议总等级：炼体1 后天5 先天9 炼气13 筑基17 金丹21 元婴25 化神29 炼虚33 合体37 大乘41 渡劫45 人仙49 金仙69 大罗77 仙君81 准帝89 仙帝93 道祖97
import type { RegionDef, RegionType } from '../core/types';

type L = [to: string, days: number];
function r(id: string, world: number, name: string, type: RegionType, x: number, y: number, qi: number, danger: number, feats: RegionDef['feats'], links: L[], desc: string, extra: Partial<RegionDef> = {}): RegionDef {
  return { id, world, name, type, x, y, qi, danger, feats, links: links.map(([to, days]) => ({ to, days })), desc, scene: SCENE[type], ...extra };
}
const SCENE: Record<RegionType, string> = { town: 'scene_village', city: 'scene_city', sect: 'scene_sect', mountain: 'scene_mount', forest: 'scene_forest', mine: 'scene_mine', battlefield: 'scene_ruin', cave: 'scene_cave', ruin: 'scene_ruin', demon: 'scene_forbidden', island: 'scene_t2', forbidden: 'scene_forbidden', rift: 'scene_star', star: 'scene_star', tomb: 'scene_cave', road: 'scene_t3' };
export const REGION_TYPE_NAMES: Record<RegionType, string> = { town: '凡人城镇', city: '修仙城池', sect: '宗门领地', mountain: '灵山福地', forest: '妖兽森林', mine: '灵石矿脉', battlefield: '上古战场', cave: '地下洞窟', ruin: '远古遗迹', demon: '魔道领地', island: '海外仙岛', forbidden: '生命禁区', rift: '虚空裂缝', star: '域外星空', tomb: '帝者陵墓', road: '诸天古路' };

const RAW: RegionDef[] = [
  // ── 凡人界 · 青岚域 ──
  r('qingshi', 0, '青石村', 'town', 22, 74, 0.7, 0, ['inn', 'work'], [['yunlan', 3], ['cangwu', 2]], '群山脚下的小村落，村民世代耕猎。村口老槐树下常有行脚商歇脚。', { gather: [{ item: 'herb1', w: 3 }], tags: ['mortal'] }),
  r('yunlan', 0, '云岚城', 'city', 46, 60, 0.9, 0, ['market', 'inn', 'work', 'guild', 'arena'], [['qingshi', 3], ['luoxia', 4], ['baicao', 5], ['heifeng', 3], ['duxian', 8]], '青岚域第一大城，凡俗王朝的都城。城西有修士坊市，散修盟分舵设在此处。', { sect: 'sanxiu', tags: ['mortal', 'trade'] }),
  r('luoxia', 0, '落霞山', 'sect', 62, 38, 1.3, 2, ['inn'], [['yunlan', 4], ['luori', 6]], '落霞剑派山门所在。每逢黄昏，晚霞映剑池，万剑齐鸣。', { sect: 'luoxia' }),
  r('baicao', 0, '百草谷', 'sect', 28, 40, 1.4, 2, ['inn', 'herb'], [['yunlan', 5], ['cangwu', 3]], '四季如春的药谷，谷中药田连绵，丹香十里可闻。', { sect: 'baicao', gather: [{ item: 'herb1', w: 5 }, { item: 'herb2', w: 2 }] }),
  r('cangwu', 0, '苍梧林', 'forest', 12, 52, 1, 4, ['herb'], [['qingshi', 2], ['baicao', 3], ['gumu', 4]], '古木参天的原始森林，低阶妖兽出没，也是采药人的宝地。', { gather: [{ item: 'herb1', w: 6 }, { item: 'herb2', w: 2 }, { item: 'core1', w: 1 }], beasts: ['wolf', 'snake', 'ape'] }),
  r('heifeng', 0, '黑风岭', 'mountain', 60, 74, 0.9, 8, [], [['yunlan', 3], ['tiekuang', 2], ['xuesha', 5]], '山势险恶，匪寇与妖兽盘踞。过往商队常在此失踪。', { beasts: ['wolf', 'ape', 'bird'], gather: [{ item: 'ore1', w: 3 }, { item: 'herb1', w: 2 }], tags: ['bandit'] }),
  r('tiekuang', 0, '赤铁矿洞', 'mine', 74, 82, 0.8, 10, ['mine', 'work'], [['heifeng', 2]], '废弃多年的铁矿，深处伴生少量灵石矿脉，被妖兽占为巢穴。', { gather: [{ item: 'ore1', w: 6 }, { item: 'ore2', w: 2 }, { item: 'lingshi_ore', w: 2 }], beasts: ['golem', 'snake'] }),
  r('xuesha', 0, '血煞谷', 'demon', 84, 62, 1.2, 14, ['black'], [['heifeng', 5], ['luori', 4]], '终年笼罩血雾的山谷，血煞门盘踞于此。凡人误入者有去无回。', { sect: 'xuesha', beasts: ['ghost'] }),
  r('gumu', 0, '无名古墓', 'cave', 8, 28, 1.1, 16, [], [['cangwu', 4]], '苍梧林深处的一座古墓，墓道机关重重，据说葬着一位上古修士。', { hidden: true, beasts: ['ghost', 'golem'], tags: ['legacy'] }),
  r('luori', 0, '落日古战场', 'battlefield', 82, 30, 1.1, 18, [], [['luoxia', 6], ['xuesha', 4], ['duxian', 5]], '千年前正魔大战的遗址，残兵断戟半埋黄沙，入夜后阴魂游荡。', { beasts: ['ghost', 'golem', 'bird'], gather: [{ item: 'ore2', w: 3 }, { item: 'core2', w: 1 }], tags: ['war'] }),
  r('duxian', 0, '渡仙台', 'road', 52, 12, 1.6, 14, ['portal'], [['yunlan', 8], ['luori', 5]], '绝顶之上的上古传送阵，通往修真界。每十年开启一次的说法早已作古，如今只认修为。', { portalTo: 'tianshu' }),
  // ── 修真界 · 玄黄大陆 ──
  r('tianshu', 1, '天枢城', 'city', 48, 58, 1.1, 13, ['market', 'auction', 'black', 'inn', 'portal', 'arena', 'guild', 'work'], [['tianjian', 6], ['danding', 5], ['tiangong', 4], ['wanyao', 6], ['yunmeng', 7], ['jinchan', 8]], '玄黄大陆中枢，万宝商会总号所在。城中禁止私斗，是修士交易与打探消息的首选之地。', { sect: 'wanbao', portalTo: 'duxian', tags: ['trade'] }),
  r('tianjian', 1, '天衍剑宗', 'sect', 60, 30, 1.6, 15, ['inn', 'arena'], [['tianshu', 6], ['yunmeng', 5], ['yunxing', 8]], '九座剑峰直插云霄，正道魁首。山门前的试剑石上留有历代剑修的剑痕。', { sect: 'tianjian' }),
  r('danding', 1, '丹鼎阁', 'sect', 28, 50, 1.5, 15, ['inn', 'market', 'herb'], [['tianshu', 5], ['wanshou', 5], ['lingkuang', 6]], '地火之上建起的丹道圣地，阁中地火千年不熄。', { sect: 'danding', gather: [{ item: 'herb2', w: 4 }, { item: 'herb3', w: 2 }] }),
  r('wanshou', 1, '万兽山庄', 'sect', 16, 34, 1.4, 17, ['inn'], [['danding', 5], ['wanyao', 4]], '依万妖森林而建，庄中弟子与灵兽同吃同住。', { sect: 'wanshou', beasts: ['wolf', 'bird'] }),
  r('xuanji', 1, '玄机阵宗', 'sect', 74, 50, 1.5, 17, ['inn'], [['tiangong', 4], ['yunxing', 6], ['diku', 5]], '整座山门就是一座大阵，外人入内寸步难行。', { sect: 'xuanji' }),
  r('jinchan', 1, '金蝉寺', 'sect', 40, 82, 1.5, 17, ['inn'], [['tianshu', 8], ['penglai', 12]], '钟声可涤心魔的古寺，不问正魔，只渡有缘。', { sect: 'jinchan' }),
  r('tiangong', 1, '天工坊', 'city', 62, 64, 1.2, 15, ['market', 'inn', 'work', 'mine'], [['tianshu', 4], ['xuanji', 4], ['lingkuang', 7]], '炉火映红半边天的匠城，大陆七成法器出自此处。', { sect: 'tiangong', gather: [{ item: 'ore2', w: 3 }, { item: 'ore3', w: 2 }] }),
  r('youming', 1, '幽冥殿', 'demon', 88, 78, 1.5, 23, ['black', 'inn'], [['diku', 5], ['yunxing', 7]], '建在阴脉之上的魔道巨擘，殿前白骨铺路。', { sect: 'youming', beasts: ['ghost'] }),
  r('luoshi', 1, '洛氏祖地', 'sect', 12, 70, 1.8, 21, ['inn'], [['danding', 7]], '隐世古族的祖地，外有迷阵遮掩。族中藏有上古传承。', { sect: 'luoshi', hidden: true }),
  r('wanyao', 1, '万妖森林', 'forest', 26, 20, 1.3, 20, ['herb'], [['tianshu', 6], ['wanshou', 4], ['taigu', 7]], '横亘大陆西北的无边林海，深处有化形大妖称王。', { beasts: ['wolf', 'snake', 'ape', 'bird', 'turtle'], gather: [{ item: 'herb2', w: 4 }, { item: 'herb3', w: 3 }, { item: 'core2', w: 2 }, { item: 'core3', w: 1 }] }),
  r('lingkuang', 1, '青冥灵矿', 'mine', 38, 68, 1.2, 19, ['mine', 'work'], [['danding', 6], ['tiangong', 7]], '大陆最大的灵石矿脉，各大宗门轮流开采，矿权之争从未停歇。', { gather: [{ item: 'lingshi_ore', w: 6 }, { item: 'ore2', w: 3 }, { item: 'ore3', w: 2 }], beasts: ['golem'], tags: ['contest'] }),
  r('yunmeng', 1, '云梦福地', 'mountain', 50, 36, 2.4, 21, ['herb'], [['tianshu', 7], ['tianjian', 5]], '灵气凝成云海的福地，在此修炼事半功倍，洞府一位难求。', { gather: [{ item: 'herb3', w: 4 }, { item: 'herb4', w: 1 }], tags: ['cave'] }),
  r('yunxing', 1, '陨星古战场', 'battlefield', 84, 34, 1.4, 25, [], [['tianjian', 8], ['xuanji', 6], ['youming', 7], ['guixu', 8]], '上古大能斗法击落星辰之地，法则碎片与凶煞残魂并存。', { beasts: ['ghost', 'golem', 'dragon'], gather: [{ item: 'ore3', w: 3 }, { item: 'ore4', w: 1 }, { item: 'shard', w: 1 }], tags: ['war'] }),
  r('diku', 1, '九曲地窟', 'cave', 82, 60, 1.3, 23, [], [['xuanji', 5], ['youming', 5]], '九层相连的地下洞窟，越往下阴气越重，传说底层连通幽冥。', { beasts: ['snake', 'ghost', 'turtle'], gather: [{ item: 'ore3', w: 4 }, { item: 'core3', w: 2 }] }),
  r('taigu', 1, '太古遗迹', 'ruin', 10, 10, 1.6, 27, [], [['wanyao', 7]], '太古修士的宗门废墟，残阵仍在运转，偶有传承现世。', { hidden: true, beasts: ['golem', 'ghost'], tags: ['legacy'], gather: [{ item: 'shard', w: 2 }, { item: 'herb4', w: 2 }] }),
  r('penglai', 1, '沧溟仙岛', 'island', 30, 94, 2, 25, ['herb', 'market'], [['jinchan', 12]], '远在沧溟海外的群岛，岛上灵药年份久远，海中有蛟龙出没。', { beasts: ['dragon', 'turtle', 'snake'], gather: [{ item: 'herb3', w: 3 }, { item: 'herb4', w: 3 }, { item: 'core4', w: 1 }] }),
  r('guixu', 1, '归墟禁区', 'forbidden', 94, 12, 2.2, 31, [], [['yunxing', 8], ['xukong', 6]], '万物归寂之地，踏入者寿元会被缓缓吞噬。禁区深处有长生药的传说。', { beasts: ['ghost', 'dragon'], gather: [{ item: 'herb5', w: 1 }, { item: 'shard', w: 2 }], tags: ['forbidden'] }),
  r('xukong', 1, '虚空裂缝', 'rift', 96, 44, 1.8, 29, ['portal'], [['guixu', 6]], '天穹上一道永不愈合的伤口，空间乱流的彼端是灵界。', { portalTo: 'lingdu', gather: [{ item: 'shard', w: 3 }] }),
  // ── 灵界 ──
  r('lingdu', 2, '灵都', 'city', 46, 60, 1.2, 29, ['market', 'auction', 'black', 'inn', 'portal', 'arena', 'guild'], [['taichu', 8], ['kunwu', 6], ['huanggu', 9], ['xingsui', 7]], '悬浮于云海之上的巨城，灵界各族通商之所。', { portalTo: 'xukong', tags: ['trade'] }),
  r('taichu', 2, '太初圣地', 'sect', 60, 28, 2, 33, ['inn', 'arena'], [['lingdu', 8], ['kunwu', 6], ['shenyun', 10]], '传承自开天之初的圣地，门前道碑记载着大道三千。', { sect: 'taichu' }),
  r('wanmo', 2, '万魔渊', 'demon', 86, 72, 1.9, 37, ['black', 'inn'], [['shenyun', 9], ['xingsui', 8]], '深不见底的魔渊，万魔在此朝拜魔主。', { sect: 'wanmo', beasts: ['ghost', 'dragon'] }),
  r('kunwu', 2, '昆吾灵山', 'mountain', 40, 34, 3, 35, ['herb'], [['lingdu', 6], ['taichu', 6]], '灵脉汇聚的祖山，山巅灵泉可洗练道基。', { gather: [{ item: 'herb4', w: 4 }, { item: 'herb5', w: 2 }], tags: ['cave'] }),
  r('huanggu', 2, '荒古妖域', 'forest', 16, 50, 1.8, 37, ['herb'], [['lingdu', 9]], '妖族的疆域，妖王各据一方，人族修士在此需敛息而行。', { beasts: ['ape', 'dragon', 'bird', 'turtle', 'wolf'], gather: [{ item: 'core4', w: 3 }, { item: 'core5', w: 1 }, { item: 'herb5', w: 2 }] }),
  r('xingsui', 2, '星髓矿脉', 'mine', 62, 78, 1.5, 35, ['mine'], [['lingdu', 7], ['wanmo', 8]], '天外陨星坠地而成的矿脉，出产炼制古宝的星髓。', { gather: [{ item: 'ore4', w: 4 }, { item: 'ore5', w: 2 }, { item: 'lingshi_ore', w: 3 }], beasts: ['golem'], tags: ['contest'] }),
  r('shenyun', 2, '神陨战场', 'battlefield', 84, 36, 1.9, 41, [], [['taichu', 10], ['wanmo', 9], ['zangxian', 10]], '神魔陨落之地，法则在此破碎又重组。', { beasts: ['ghost', 'golem', 'dragon'], gather: [{ item: 'shard', w: 4 }, { item: 'ore5', w: 2 }], tags: ['war', 'legacy'] }),
  r('zangxian', 2, '葬仙禁区', 'forbidden', 92, 12, 2.6, 45, [], [['shenyun', 10], ['feisheng', 8]], '连仙人都曾葬身于此的禁地，禁区之主沉睡万古。', { beasts: ['ghost', 'dragon'], gather: [{ item: 'herb6', w: 1 }, { item: 'shard', w: 3 }], tags: ['forbidden'] }),
  r('feisheng', 2, '飞升台', 'road', 70, 8, 3, 45, ['ascend'], [['zangxian', 8]], '灵界之巅，接引仙光垂落之处。渡劫修士在此迎接九重仙劫。', { tags: ['trib'] }),
  // ── 仙界 ──
  r('nantian', 3, '南天仙城', 'city', 46, 62, 1.2, 49, ['market', 'auction', 'black', 'inn', 'arena', 'guild'], [['zixiao', 12], ['xianyuan', 10], ['gulin', 14], ['xianzhan', 15]], '飞升者的第一站，仙晶在此才是硬通货。', { tags: ['trade'] }),
  r('zixiao', 3, '紫霄仙宫', 'sect', 60, 28, 2, 57, ['inn', 'arena'], [['nantian', 12], ['xianyuan', 9]], '紫气三万里，仙宫镇守仙界正统。', { sect: 'zixiao' }),
  r('jiuyou', 3, '九幽魔庭', 'demon', 86, 70, 2, 61, ['black', 'inn'], [['xianzhan', 12]], '魔道在仙界的王庭，与仙宫征战不休。', { sect: 'jiuyou', beasts: ['ghost', 'dragon'] }),
  r('xianyuan', 3, '仙源福地', 'mountain', 36, 36, 3.2, 53, ['herb', 'mine'], [['nantian', 10], ['zixiao', 9]], '仙晶矿脉与仙药园所在，是仙界争夺最激烈的资源地。', { gather: [{ item: 'herb6', w: 3 }, { item: 'herb7', w: 1 }, { item: 'xianjing_ore', w: 2 }], tags: ['cave', 'contest'] }),
  r('gulin', 3, '古仙陵', 'tomb', 14, 56, 2, 61, [], [['nantian', 14]], '上古仙人的陵寝群，陵中禁制只认气运。', { beasts: ['ghost', 'golem'], gather: [{ item: 'shard', w: 3 }], tags: ['legacy'] }),
  r('xinghai', 3, '无垠星海', 'star', 20, 14, 1.8, 65, [], [['gulin', 16], ['shenmen', 18]], '仙界之外的域外星空，星兽吞吐星辰。', { beasts: ['dragon', 'bird', 'turtle'], gather: [{ item: 'ore6', w: 3 }, { item: 'ore7', w: 1 }, { item: 'core6', w: 2 }] }),
  r('xianzhan', 3, '仙古战场', 'battlefield', 80, 40, 2, 65, [], [['nantian', 15], ['jiuyou', 12], ['shenmen', 16]], '仙古纪元终结于此，帝血染红的土地至今不生寸草。', { beasts: ['ghost', 'golem', 'dragon'], gather: [{ item: 'shard', w: 4 }, { item: 'ore7', w: 2 }], tags: ['war'] }),
  r('shenmen', 3, '神域之门', 'road', 60, 8, 2.5, 69, ['portal'], [['xinghai', 18], ['xianzhan', 16]], '两根撑天神柱之间的光门，金仙之下触之即化。', { portalTo: 'shenting' }),
  // ── 神域 ──
  r('shenting', 4, '神庭遗都', 'city', 46, 62, 1.2, 69, ['market', 'auction', 'inn', 'portal', 'arena'], [['shenshan', 20], ['shenmu', 24]], '远古神庭的都城，神祇陨落后由其后裔与外来金仙共治。', { portalTo: 'shenmen', tags: ['trade'] }),
  r('shenshan', 4, '法则神山', 'mountain', 34, 30, 3, 73, ['herb'], [['shenting', 20], ['hundunmen', 26]], '法则显化为山石草木，每一步都是一次悟道。', { gather: [{ item: 'shard', w: 5 }, { item: 'herb7', w: 3 }], tags: ['cave', 'law'] }),
  r('shenmu', 4, '诸神墓场', 'tomb', 78, 44, 2, 77, [], [['shenting', 24], ['hundunmen', 22]], '万神长眠之所，神性不灭，仍在梦中争斗。', { beasts: ['ghost', 'golem', 'dragon'], gather: [{ item: 'ore7', w: 3 }, { item: 'core7', w: 2 }], tags: ['legacy', 'war'] }),
  r('hundunmen', 4, '混沌之门', 'rift', 58, 10, 2.4, 81, ['portal'], [['shenshan', 26], ['shenmu', 22]], '神域尽头，秩序止步之处。', { portalTo: 'hongmeng' }),
  // ── 混沌界 ──
  r('hongmeng', 5, '鸿蒙城', 'city', 46, 64, 1.2, 81, ['market', 'auction', 'inn', 'portal'], [['hundunhai', 30], ['diling', 36]], '漂浮在混沌海上的孤城，由历代仙王以法则加固。', { portalTo: 'hundunmen', tags: ['trade'] }),
  r('hundunhai', 5, '混沌海', 'rift', 28, 34, 2.6, 85, ['herb'], [['hongmeng', 30], ['gulukou', 40]], '混沌之气翻涌成海，孕育混沌精华，也吞没失足者。', { beasts: ['dragon', 'turtle'], gather: [{ item: 'chaos', w: 3 }, { item: 'herb8', w: 1 }], tags: ['law'] }),
  r('diling', 5, '帝陵', 'tomb', 80, 40, 2.2, 89, [], [['hongmeng', 36], ['gulukou', 34]], '一位仙帝为自己修筑的陵墓，帝威万古不散。', { beasts: ['ghost', 'golem'], gather: [{ item: 'shard', w: 4 }, { item: 'ore8', w: 2 }], tags: ['legacy', 'forbidden'] }),
  r('gulukou', 5, '古路起点', 'road', 56, 8, 2.4, 89, ['portal'], [['hundunhai', 40], ['diling', 34]], '诸天古路的第一块界碑，碑上刻满了前行者的名字。', { portalTo: 'wanjie' }),
  // ── 诸天万界 ──
  r('wanjie', 6, '万界城', 'city', 46, 64, 1.2, 89, ['market', 'auction', 'inn', 'portal', 'arena'], [['gulu', 50], ['heian', 60]], '诸天强者的歇脚处，一界之主在此也只是寻常过客。', { portalTo: 'gulukou', tags: ['trade'] }),
  r('gulu', 6, '诸天古路', 'road', 30, 34, 2.4, 93, [], [['wanjie', 50], ['yuanchumen', 70]], '贯穿万界的帝路，每一段都有同代天骄拦路。', { beasts: ['dragon', 'ghost'], gather: [{ item: 'shard', w: 4 }, { item: 'chaos', w: 2 }], tags: ['war', 'emperor'] }),
  r('heian', 6, '黑暗禁区', 'forbidden', 80, 38, 2.8, 97, [], [['wanjie', 60], ['yuanchumen', 66]], '吞噬过整个纪元的黑暗源头，禁区至尊以众生为食。', { beasts: ['ghost', 'dragon'], gather: [{ item: 'herb9', w: 1 }, { item: 'chaos', w: 3 }], tags: ['forbidden'] }),
  r('yuanchumen', 6, '原初之门', 'rift', 56, 8, 2.6, 97, ['portal'], [['gulu', 70], ['heian', 66]], '门后是一切的起点。', { portalTo: 'yuanchuhai' }),
  // ── 原初之地 ──
  r('yuanchuhai', 7, '原初之海', 'rift', 44, 62, 1.5, 97, ['portal', 'herb'], [['daoyuan', 100]], '大道如水，在此汇流成海。', { portalTo: 'yuanchumen', gather: [{ item: 'chaos', w: 4 }, { item: 'herb9', w: 1 }], beasts: ['dragon'], tags: ['law'] }),
  r('daoyuan', 7, '大道本源', 'forbidden', 56, 22, 3, 103, [], [['yuanchuhai', 100]], '一切法则诞生与归寂之处。超脱者由此离去，再未归来。', { beasts: ['dragon', 'ghost'], gather: [{ item: 'chaos', w: 5 }], tags: ['law', 'final'] }),
];
// 补全双向连接
const MAP: Record<string, RegionDef> = {};
for (const x of RAW) MAP[x.id] = x;
for (const x of RAW) for (const l of x.links) { const o = MAP[l.to]; if (o && !o.links.some(k => k.to === x.id)) o.links.push({ to: x.id, days: l.days }); }
export const REGIONS: RegionDef[] = RAW;
export const REGION: Record<string, RegionDef> = MAP;
export const regionsOf = (world: number) => REGIONS.filter(x => x.world === world);
/** 各层世界的安全落脚点（死亡复活、飞升抵达） */
export const WORLD_HUB = ['yunlan', 'tianshu', 'lingdu', 'nantian', 'shenting', 'hongmeng', 'wanjie', 'yuanchuhai'];
