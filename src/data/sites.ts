// 地区内部的可交互地点（地点 = site）。每个地区按地形与人口程序化生成 15–60 个地点，
// 固定的核心地点（城镇中心、宗门山门、传送阵）由 regions.ts 的设施推导而来。
// 新增地点种类只需在 SITE_KINDS 中加一行，引擎与界面都按数据驱动。
import type { RegionType } from '../core/types';

export type SiteCat = 'mortal' | 'cult' | 'wild' | 'special';
/** 地点提供的服务：决定地点详情页里的行动按钮 */
export type SiteSvc =
  | 'rest' | 'market' | 'auction' | 'black' | 'guild' | 'arena' | 'portal' | 'rumor' | 'heal' | 'train' | 'escort' | 'work'
  | 'gather' | 'mine' | 'hunt' | 'explore' | 'secret' | 'cultivate' | 'pray' | 'library' | 'beastmarket' | 'sect' | 'ascend' | 'hub';
/** 地图地形：生成地块时决定地点放在哪种地面上 */
export type Terrain = 'plain' | 'forest' | 'hill' | 'mount' | 'water' | 'shore' | 'marsh' | 'sand' | 'snow' | 'lava' | 'void' | 'any';
/** 动态类型：settle 聚落会兴衰 / shop 店铺会开张倒闭 / res 资源会枯竭再生 / ruin 遗迹被搜刮 / secret 秘境定期开闭 / lair 妖兽巢穴会成长 */
export type SiteDyn = 'settle' | 'shop' | 'res' | 'ruin' | 'secret' | 'lair' | 'static';

export interface SiteKind {
  id: string; name: string; cat: SiteCat;
  /** 地图上的精灵：建筑素材（bld_*）或 tiles_props 精灵名 */ sprite: string;
  terrain: Terrain; svc: SiteSvc[];
  /** 危险度相对地区危险的偏移（总等级） */ danger: number;
  /** 隐藏概率（0–1）；隐藏地点需要神识/气运/传闻才能发现 */ hidden?: number;
  /** 事件标签：事件条件 siteTags 用它筛选 */ tags: string[];
  dyn: SiteDyn;
  /** 允许出现的世界层（缺省 0–7） */ worlds?: [number, number];
  /** 名称模板：{a} 取前缀，{b} 取地名 */ names: string[];
  desc: string;
  /** 动态变化后的称呼：如聚落升级、遗迹废弃 */ grow?: string; fall?: string;
}

const K = (id: string, name: string, cat: SiteCat, sprite: string, terrain: Terrain, svc: SiteSvc[], danger: number, tags: string[], dyn: SiteDyn, names: string[], desc: string, x: Partial<SiteKind> = {}): SiteKind =>
  ({ id, name, cat, sprite, terrain, svc, danger, tags, dyn, names, desc, ...x });

export const SITE_KINDS: SiteKind[] = [
  // ── 凡人生活区域 ──
  K('village', '村庄', 'mortal', 'bld_hut', 'plain', ['rest', 'work', 'rumor'], -4, ['mortal', 'village'], 'settle', ['{b}村', '{a}家庄', '{b}坳'], '炊烟袅袅的小村落，村民以耕猎为生。', { grow: 'town', fall: 'ruinvillage', worlds: [0, 1] }),
  K('town', '集镇', 'mortal', 'bld_house', 'plain', ['rest', 'market', 'work', 'rumor'], -4, ['mortal', 'town', 'trade'], 'settle', ['{b}镇', '{a}集'], '往来商旅汇聚的集镇，逢五逢十有集市。', { grow: 'capital', fall: 'ruinvillage', worlds: [0, 1] }),
  K('capital', '皇城', 'mortal', 'bld_hall_2', 'plain', ['rest', 'market', 'rumor', 'work', 'guild'], -3, ['mortal', 'court', 'trade'], 'settle', ['{b}京', '{a}都'], '凡俗王朝的皇城，宫阙巍峨，禁军林立。供奉在皇家的修士偶尔会露面。', { fall: 'ruinvillage', worlds: [0, 0] }),
  K('inn', '客栈', 'mortal', 'bld_inn', 'plain', ['rest', 'rumor'], -4, ['inn', 'tavern'], 'shop', ['{a}来客栈', '{b}客栈', '悦{a}客栈'], '南来北往的落脚之处，二楼雅间常有修士密谈。'),
  K('tavern', '酒楼', 'mortal', 'bld_inn', 'plain', ['rest', 'rumor'], -4, ['tavern', 'mortal'], 'shop', ['{a}楼', '醉{a}楼', '{b}酒肆'], '觥筹交错，消息最灵通的地方。'),
  K('teahouse', '茶馆', 'mortal', 'bld_house2', 'plain', ['rumor'], -4, ['tavern', 'mortal'], 'shop', ['{a}茶馆', '听{a}轩'], '说书人一拍醒木，讲的是百年前的仙门旧事。'),
  K('pharmacy', '药铺', 'mortal', 'bld_house', 'plain', ['heal', 'market'], -4, ['herbshop', 'mortal'], 'shop', ['{a}堂', '回春{a}堂', '{a}药铺'], '坐堂郎中兼收山野药材，偶尔收到一两株灵草。'),
  K('smithy', '铁匠铺', 'mortal', 'furnace', 'plain', ['market', 'work'], -4, ['smith', 'mortal'], 'shop', ['{a}铁铺', '{a}记铁坊'], '炉火日夜不熄，凡兵利器皆出于此。'),
  K('wuguan', '武馆', 'mortal', 'bld_hall_1', 'plain', ['train', 'arena'], -3, ['martial', 'mortal'], 'shop', ['{a}武馆', '{a}拳院'], '习武强身之所，馆主据说年轻时得过仙缘。', { worlds: [0, 1] }),
  K('biaoju', '镖局', 'mortal', 'bld_house2', 'plain', ['escort', 'work'], -3, ['escort', 'mortal'], 'shop', ['{a}镖局', '{a}威镖局'], '押运货物走南闯北，常需要能打的帮手。', { worlds: [0, 1] }),
  K('shop', '商铺', 'mortal', 'stall', 'plain', ['market'], -4, ['trade', 'mortal'], 'shop', ['{a}记杂货', '{b}杂货铺', '{a}{a}号'], '寻常杂货铺，掌柜精明，什么都收。'),
  K('temple', '寺庙', 'mortal', 'bld_temple', 'hill', ['pray', 'heal', 'rumor'], -3, ['temple', 'buddha'], 'static', ['{a}寺', '{b}禅院'], '晨钟暮鼓，香火不绝。老僧似乎看得出你的来历。'),
  K('daoguan', '道观', 'mortal', 'bld_temple', 'hill', ['pray', 'cultivate', 'rumor'], -3, ['temple', 'dao'], 'static', ['{a}观', '{b}道院'], '青瓦小观，观主擅长卜卦，也收留落难修士。'),
  K('yamen', '官府', 'mortal', 'bld_hall_1', 'plain', ['guild', 'rumor'], -3, ['court', 'mortal'], 'static', ['{b}县衙', '{b}府衙'], '张贴告示与悬赏的地方，捕快们为妖物伤人之事焦头烂额。', { worlds: [0, 0] }),
  K('blackmarket', '地下黑市', 'mortal', 'stall_black', 'any', ['black', 'rumor'], 0, ['black', 'underworld'], 'shop', ['{a}鬼市', '{b}暗巷'], '只在子夜开张的地下集市，不问来路，只认灵石。', { hidden: 0.6 }),
  K('ruinvillage', '废弃村庄', 'mortal', 'bld_shrine_ruin', 'plain', ['explore'], 2, ['ruin', 'haunted', 'mortal'], 'ruin', ['荒{b}村', '{b}废村'], '人去屋空，只剩断壁残垣。夜里偶有鬼火。'),
  K('oldtomb', '古墓', 'mortal', 'bld_tomb', 'hill', ['explore', 'secret'], 5, ['tomb', 'legacy', 'haunted'], 'ruin', ['{b}王墓', '{b}古冢'], '封土高大的古墓，盗洞一个接一个，却从没人带出过东西。', { hidden: 0.3 }),
  K('bandit', '山贼营地', 'mortal', 'banner', 'hill', ['hunt', 'explore'], 2, ['bandit', 'human'], 'lair', ['{b}寨', '{a}风寨', '{b}山寨'], '占山为王的匪寨，寨中似乎有懂法术的军师。', { worlds: [0, 1] }),
  // ── 修仙活动区域 ──
  K('fangshi', '修仙坊市', 'cult', 'bld_market', 'plain', ['market', 'rumor'], -2, ['trade', 'cult'], 'settle', ['{b}坊市', '{a}仙坊'], '修士交易之所，摊位上的东西真假难辨。', { grow: 'xiancheng', fall: 'ruinvillage' }),
  K('xiancheng', '修仙城池', 'cult', 'bld_hall_2', 'plain', ['market', 'rest', 'rumor', 'guild'], -2, ['trade', 'cult', 'city'], 'settle', ['{b}仙城', '{a}城'], '由修士建立的城池，城墙上刻满禁制。', { fall: 'ruinsect', worlds: [1, 7] }),
  K('auction', '拍卖行', 'cult', 'bld_auction', 'plain', ['auction', 'market'], -2, ['trade', 'auction'], 'shop', ['{a}拍卖行', '{a}宝会'], '三月一大拍，压轴之物常引来高阶修士。'),
  K('wanbao', '万宝阁', 'cult', 'bld_pagoda', 'plain', ['market', 'library'], -2, ['trade', 'cult'], 'shop', ['万宝阁{b}分号', '{a}宝阁'], '分号遍布诸界的商号，货品齐全，价钱公道却从不打折。'),
  K('cangjing', '藏经阁', 'cult', 'bld_library_2', 'plain', ['library'], -2, ['library', 'cult'], 'static', ['{a}藏经阁', '{b}书阁'], '可以花灵石借阅功法抄本。'),
  K('danfang', '炼丹阁', 'cult', 'bld_alchemy_2', 'plain', ['market', 'heal', 'work'], -2, ['alchemy', 'cult'], 'shop', ['{a}丹阁', '{b}丹房'], '丹香扑鼻，也常因炸炉而烟火四起。'),
  K('qifang', '炼器阁', 'cult', 'bld_forge_2', 'plain', ['market', 'work'], -2, ['forge', 'cult'], 'shop', ['{a}器阁', '{b}器坊'], '锻打法器的叮当声昼夜不停。'),
  K('zhenge', '阵法阁', 'cult', 'bld_ward_2', 'plain', ['market', 'cultivate'], -2, ['formation', 'cult'], 'shop', ['{a}阵阁', '{b}阵堂'], '出售阵盘，也接布阵的活计。'),
  K('fushop', '符箓商店', 'cult', 'stall', 'plain', ['market'], -2, ['talisman', 'cult'], 'shop', ['{a}符铺', '{b}符斋'], '一张张黄纸朱砂，各有妙用。'),
  K('sanxiu', '散修联盟', 'cult', 'bld_guild', 'plain', ['guild', 'rumor', 'escort'], -2, ['guild', 'sanxiu'], 'static', ['散修盟{b}分舵', '{a}散修会'], '散修互助之所，任务榜上满是悬赏。'),
  K('taskhall', '任务大厅', 'cult', 'board', 'plain', ['guild', 'work'], -2, ['guild'], 'static', ['{b}任务堂', '{a}悬赏殿'], '悬赏、护送、采药、斩妖，什么活都有。'),
  K('dongfu', '修炼洞府', 'cult', 'bld_cave', 'mount', ['cultivate'], 0, ['cave', 'qi'], 'static', ['{b}洞府', '{a}仙府'], '前人开辟的洞府，灵气比外面浓郁些，可以借住修炼。'),
  K('juling', '聚灵阵', 'cult', 'rune0', 'plain', ['cultivate'], 0, ['qi', 'formation'], 'res', ['{b}聚灵台', '{b}灵眼'], '前人布下的聚灵阵，阵眼尚有余力。'),
  K('clanland', '修仙家族领地', 'cult', 'bld_hall_1', 'hill', ['market', 'rumor', 'train'], 0, ['clan', 'cult'], 'settle', ['{a}家', '{a}氏祖地'], '修仙家族的祖地，族中子弟靠灵田与灵矿供养修行。', { fall: 'ruinsect' }),
  K('sectpost', '宗门驻地', 'cult', 'bld_gate', 'hill', ['sect', 'guild', 'rumor'], -1, ['sect', 'cult'], 'static', ['{s}驻地', '{s}外务堂'], '宗门派驻在此的据点，招收弟子、收购物资。'),
  K('portal', '传送阵', 'cult', 'bld_portal', 'plain', ['portal'], -1, ['portal'], 'static', ['{b}传送阵', '{a}挪移台'], '刻满符文的石台，缴纳灵石即可传送到本界其他传送阵。'),
  K('leitai', '比武擂台', 'cult', 'bld_arena_1', 'plain', ['arena'], 0, ['arena'], 'static', ['{b}擂台', '{a}斗法台'], '胜者扬名，败者丢人；偶尔也会闹出人命。'),
  K('intel', '情报交易所', 'cult', 'board', 'plain', ['rumor'], -1, ['intel', 'underworld'], 'shop', ['{a}听风楼', '{b}消息铺'], '只要灵石够，什么消息都买得到——真假另算。', { hidden: 0.3 }),
  K('beastmart', '灵兽交易市场', 'cult', 'bld_beast_1', 'plain', ['beastmarket', 'market'], -1, ['beast', 'trade'], 'shop', ['{b}兽市', '{a}灵兽坊'], '笼中的妖兽目光不善，卖家拍胸脯保证都已驯服。'),
  // ── 野外探索区域 ──
  K('beastwood', '灵兽森林', 'wild', 'pine', 'forest', ['hunt', 'gather', 'explore'], 1, ['forest', 'beast', 'herb'], 'lair', ['{b}林', '{b}灵林'], '林木参天，灵兽出没，猎户们都绕着走。'),
  K('beastmount', '妖兽山脉', 'wild', 'cliff', 'mount', ['hunt', 'explore'], 3, ['mountain', 'beast'], 'lair', ['{b}山', '{b}岭'], '妖兽盘踞的群山，深处据说有妖王。'),
  K('herbvalley', '灵药山谷', 'wild', 'herb', 'forest', ['gather', 'explore'], 1, ['herb', 'valley'], 'res', ['{b}药谷', '{b}香谷'], '谷中灵草丛生，常有守护灵兽。'),
  K('vein', '灵石矿脉', 'wild', 'ore', 'mount', ['mine', 'work', 'explore'], 1, ['ore', 'mine'], 'res', ['{b}矿', '{b}灵矿'], '灵石矿脉，矿工与矿妖争夺每一寸矿洞。'),
  K('waterfall', '瀑布', 'wild', 'rock', 'mount', ['cultivate', 'explore'], 0, ['water', 'scenic'], 'static', ['{b}飞瀑', '{b}帘瀑'], '飞流直下，瀑布后似乎另有洞天。'),
  K('lake', '湖泊', 'wild', 'rock', 'shore', ['gather', 'explore'], 0, ['water', 'scenic'], 'static', ['{b}湖', '{b}潭'], '湖水清澈见底，水下偶有灵光一闪。'),
  K('river', '河流渡口', 'wild', 'sign_trail', 'shore', ['explore', 'escort'], 0, ['water', 'ferry'], 'static', ['{b}渡', '{b}津'], '渡船往来，船夫讲着河里水妖的故事。'),
  K('marsh', '沼泽', 'wild', 'dead', 'marsh', ['gather', 'hunt', 'explore'], 2, ['marsh', 'poison', 'beast'], 'lair', ['{b}泽', '{b}瘴沼'], '瘴气弥漫，毒虫遍地，却也盛产奇毒灵草。'),
  K('desert', '沙漠', 'wild', 'boulder', 'sand', ['explore', 'hunt'], 2, ['desert', 'beast'], 'static', ['{b}沙海', '{b}大漠'], '黄沙漫天，沙下埋着不知多少年的古城。'),
  K('snowpeak', '雪山', 'wild', 'pine_snow', 'snow', ['gather', 'explore', 'cultivate'], 2, ['snow', 'ice', 'herb'], 'static', ['{b}雪峰', '{b}寒山'], '终年积雪，冰魄寒玉藏在冰川深处。'),
  K('volcano', '火山', 'wild', 'meteor', 'lava', ['mine', 'explore', 'cultivate'], 3, ['fire', 'ore'], 'static', ['{b}火山', '{b}炎峰'], '地火翻涌，火属性灵矿与火灵在岩浆旁滋生。'),
  K('cavern', '地下洞穴', 'wild', 'bld_cave', 'mount', ['explore', 'mine', 'secret'], 2, ['cave', 'ore', 'beast'], 'lair', ['{b}洞', '{b}窟'], '幽深曲折的洞穴，越往下越冷。'),
  K('darkwood', '幽暗森林', 'wild', 'pine_dark', 'forest', ['hunt', 'explore', 'gather'], 4, ['forest', 'haunted', 'beast'], 'lair', ['{b}幽林', '{b}阴林'], '日光照不进的密林，林中常有人失踪。'),
  K('wasteland', '无人荒原', 'wild', 'dead_grey', 'plain', ['explore', 'hunt'], 3, ['waste', 'beast'], 'static', ['{b}荒原', '{b}野'], '寸草不生的荒原，风里夹着沙砾。'),
  K('seacave', '海底洞府', 'wild', 'crystal', 'water', ['explore', 'secret'], 4, ['water', 'legacy', 'sea'], 'ruin', ['{b}水府', '{b}水宫遗址'], '潜入海底才能找到的洞府，入口被珊瑚掩住。', { hidden: 0.5, worlds: [1, 7] }),
  K('isle', '海外岛屿', 'wild', 'peach', 'shore', ['gather', 'explore', 'hunt'], 2, ['island', 'sea', 'herb'], 'static', ['{b}岛', '{b}屿'], '海中孤岛，岛上的灵果只在此地生长。'),
  K('oldfield', '废弃战场', 'wild', 'remains', 'plain', ['explore', 'hunt'], 4, ['war', 'haunted', 'legacy'], 'ruin', ['{b}古战场', '{b}血原'], '断兵残甲半埋土中，偶尔能拾到旧日法器。'),
  K('anomaly', '灵气异常区域', 'wild', 'crystal', 'any', ['cultivate', 'explore'], 2, ['qi', 'anomaly'], 'res', ['{b}灵涡', '{b}异域'], '灵气紊乱翻涌，修炼事半功倍，也容易走火入魔。', { hidden: 0.5 }),
  K('herbfield', '灵田', 'wild', 'herb_red', 'plain', ['gather', 'work'], -1, ['herb', 'farm'], 'res', ['{a}家灵田', '{b}药圃'], '修士开垦的灵田，主人不在时总有人顺手牵羊。'),
  // ── 高风险与特殊区域 ──
  K('relic', '上古遗迹', 'special', 'pillar_broken', 'any', ['explore', 'secret'], 6, ['ruin', 'legacy', 'ancient'], 'ruin', ['{b}古迹', '{b}遗址'], '上古文明的残骸，石柱上的文字无人能识。', { hidden: 0.35 }),
  K('ruinsect', '古代宗门废墟', 'special', 'bld_shrine_ruin', 'mount', ['explore', 'secret'], 5, ['ruin', 'legacy', 'sect'], 'ruin', ['{b}宗遗址', '{b}废山门'], '曾经辉煌的宗门，护山大阵残缺，藏经阁塌了一半。', { hidden: 0.25 }),
  K('zuohua', '强者坐化之地', 'special', 'cushion', 'mount', ['explore', 'cultivate'], 4, ['legacy', 'tomb'], 'ruin', ['{b}坐化崖', '{b}遗蜕洞'], '一具盘坐的遗蜕，周身法力不散。', { hidden: 0.6 }),
  K('demonland', '魔道禁地', 'special', 'skullpile', 'any', ['explore', 'hunt', 'black'], 7, ['demon', 'forbidden'], 'lair', ['{b}魔窟', '血{b}渊'], '魔修聚集之地，正道修士进去就很难出来。'),
  K('lifeban', '生命禁区', 'special', 'dead', 'any', ['explore'], 12, ['forbidden', 'ancient'], 'static', ['{b}禁区', '{b}死域'], '连神识都会被吞噬的禁地，传说里面沉睡着古老存在。', { worlds: [1, 7] }),
  K('ancienttomb', '远古陵墓', 'special', 'bld_tomb', 'hill', ['explore', 'secret'], 8, ['tomb', 'legacy', 'ancient', 'haunted'], 'ruin', ['{b}古陵', '{b}王陵'], '远古王侯的陵寝，机关、尸傀与诅咒层层守护。', { hidden: 0.4 }),
  K('seal', '封印之地', 'special', 'stele', 'any', ['explore'], 9, ['seal', 'ancient', 'demon'], 'static', ['{b}镇魔碑', '{b}封印'], '一块残破的石碑镇压着什么，裂纹一年比一年多。', { hidden: 0.5 }),
  K('hiddenclan', '隐世家族', 'special', 'bld_hall_3', 'mount', ['train', 'library', 'rumor'], 4, ['clan', 'hidden'], 'static', ['{a}家隐庐', '{b}隐谷'], '世外桃源般的山谷，族人修为深不可测，不喜外人打扰。', { hidden: 0.8 }),
  K('treasurebirth', '天地奇物诞生地', 'special', 'crystal_gol', 'any', ['gather', 'explore'], 5, ['treasure', 'qi'], 'secret', ['{b}宝光', '{b}异象'], '宝光冲天，奇物即将出世，各方修士闻风而来。', { hidden: 0.3 }),
  K('voidrift', '虚空裂缝', 'special', 'crystal_pur', 'void', ['explore', 'secret'], 8, ['void', 'space'], 'secret', ['{b}裂隙', '{b}空痕'], '空间撕开的口子，另一边是什么没人说得清。', { worlds: [1, 7], hidden: 0.3 }),
  K('mijing', '随机秘境', 'special', 'rune1', 'any', ['secret', 'explore'], 4, ['secret', 'legacy'], 'secret', ['{b}秘境', '{b}小洞天'], '定期开启的小秘境，开启时周围修士云集。'),
  K('oldportal', '上古传送阵', 'special', 'rune0', 'any', ['explore', 'portal'], 6, ['portal', 'ancient'], 'static', ['{b}古阵', '{b}古传送台'], '早已失效的上古传送阵，修复后或可通往未知之地。', { hidden: 0.6 }),
  K('altar', '神秘祭坛', 'special', 'burner', 'any', ['explore', 'pray'], 5, ['altar', 'ancient', 'demon'], 'static', ['{b}祭坛', '{b}古祭台'], '祭坛上残留着暗红的痕迹，供奉的是什么已无人知晓。', { hidden: 0.4 }),
  K('emperorlegacy', '帝者传承之地', 'special', 'sword_float', 'mount', ['explore', 'secret'], 10, ['legacy', 'emperor', 'ancient'], 'ruin', ['{b}帝阙', '{b}传承台'], '一位古之大帝留下的传承之地，只有天骄能通过考验。', { hidden: 0.7, worlds: [2, 7] }),
  K('crossworld', '跨界通道', 'special', 'bld_portal', 'void', ['explore'], 9, ['void', 'cross'], 'secret', ['{b}界门', '{b}界隙'], '连接另一个世界的通道，偶尔有异界生灵钻出来。', { hidden: 0.5, worlds: [1, 7] }),
];
export const SITE_KIND: Record<string, SiteKind> = Object.fromEntries(SITE_KINDS.map(k => [k.id, k]));
export const SITE_CAT_NAMES: Record<SiteCat, string> = { mortal: '凡俗', cult: '修仙', wild: '野外', special: '险地' };
export const SVC_NAMES: Record<SiteSvc, string> = {
  rest: '歇脚', market: '交易', auction: '拍卖', black: '黑市', guild: '悬赏', arena: '斗法', portal: '传送', rumor: '打听消息', heal: '疗伤',
  train: '习武', escort: '护送', work: '做工', gather: '采集', mine: '采矿', hunt: '狩猎', explore: '探索', secret: '探秘', cultivate: '借地修炼',
  pray: '参拜', library: '借阅功法', beastmarket: '灵兽', sect: '宗门', ascend: '飞升', hub: '城中',
};

/** 各地区类型的地点配方：数量范围与各类地点权重 */
export interface SiteRecipe { n: [number, number]; size: [number, number]; base: Terrain; mix: Partial<Record<Terrain, number>>; kinds: Record<string, number> }
const CIV = { inn: 3, tavern: 2, teahouse: 2, pharmacy: 2, smithy: 2, shop: 3, temple: 1, daoguan: 1, blackmarket: 1 };
const WILD = { beastwood: 3, herbvalley: 3, vein: 2, waterfall: 1, lake: 1, river: 1, cavern: 2, darkwood: 1, anomaly: 1, ruinvillage: 1, oldtomb: 1, zuohua: 0.6, relic: 0.6, mijing: 0.6, treasurebirth: 0.4, altar: 0.4, seal: 0.3, oldportal: 0.3 };
export const SITE_RECIPES: Record<RegionType, SiteRecipe> = {
  town: { n: [18, 26], size: [36, 44], base: 'plain', mix: { forest: 0.25, hill: 0.12, water: 0.06 }, kinds: { ...CIV, village: 5, biaoju: 2, wuguan: 2, yamen: 1, herbfield: 2, beastwood: 2, herbvalley: 1, bandit: 1.5, ruinvillage: 1, oldtomb: 1, river: 1, lake: 1, cavern: 1, fangshi: 0.6, zuohua: 0.3, relic: 0.2 } },
  city: { n: [34, 52], size: [46, 58], base: 'plain', mix: { forest: 0.18, hill: 0.1, water: 0.06 }, kinds: { ...CIV, inn: 4, shop: 5, village: 4, town: 2, capital: 0.8, fangshi: 2, auction: 1, wanbao: 1, cangjing: 1, danfang: 1.5, qifang: 1.5, zhenge: 1, fushop: 1.5, sanxiu: 1, taskhall: 1, leitai: 1, intel: 1, beastmart: 1, wuguan: 2, biaoju: 2, yamen: 1, herbfield: 2, clanland: 1.2, juling: 0.6, dongfu: 1, beastwood: 1, river: 1, lake: 1, oldtomb: 0.6, ruinvillage: 0.6, bandit: 0.8 } },
  sect: { n: [20, 32], size: [40, 50], base: 'hill', mix: { forest: 0.28, mount: 0.18, water: 0.05 }, kinds: { inn: 1, fangshi: 1.5, danfang: 1, qifang: 1, cangjing: 0.7, taskhall: 1, leitai: 1, dongfu: 3, juling: 2, herbfield: 2, village: 2, waterfall: 1.5, herbvalley: 2, beastwood: 1.5, vein: 1, cavern: 1, anomaly: 0.8, zuohua: 0.5, relic: 0.4, mijing: 0.6, clanland: 0.8, temple: 0.5, daoguan: 0.8 } },
  mountain: { n: [16, 26], size: [38, 46], base: 'mount', mix: { forest: 0.3, hill: 0.25, snow: 0.08, water: 0.04 }, kinds: { ...WILD, beastmount: 3, snowpeak: 1, dongfu: 2, juling: 0.8, village: 1, bandit: 1, daoguan: 0.6, emperorlegacy: 0.15 } },
  forest: { n: [16, 26], size: [38, 46], base: 'forest', mix: { plain: 0.2, marsh: 0.1, water: 0.05, hill: 0.1 }, kinds: { ...WILD, beastwood: 5, darkwood: 2.5, herbvalley: 4, marsh: 1.5, village: 1, herbfield: 1 } },
  mine: { n: [14, 22], size: [34, 42], base: 'mount', mix: { hill: 0.3, plain: 0.1, lava: 0.04 }, kinds: { vein: 5, cavern: 4, village: 1, smithy: 1, qifang: 0.8, taskhall: 0.8, bandit: 1, volcano: 1, relic: 0.5, oldtomb: 0.5, anomaly: 0.6, beastmount: 1.5 } },
  battlefield: { n: [16, 26], size: [38, 46], base: 'plain', mix: { sand: 0.2, hill: 0.15, forest: 0.08 }, kinds: { oldfield: 6, ruinvillage: 2, relic: 1.5, zuohua: 1, oldtomb: 1, ancienttomb: 0.8, altar: 1, seal: 0.6, wasteland: 2, beastmount: 1, mijing: 0.8, emperorlegacy: 0.2 } },
  cave: { n: [14, 22], size: [32, 40], base: 'mount', mix: { hill: 0.2, water: 0.06 }, kinds: { cavern: 6, oldtomb: 2, ancienttomb: 1, zuohua: 1, relic: 1, vein: 1.5, seal: 0.6, altar: 0.6, anomaly: 0.8, mijing: 0.8 } },
  ruin: { n: [16, 26], size: [38, 46], base: 'plain', mix: { forest: 0.25, hill: 0.15, sand: 0.08 }, kinds: { relic: 5, ruinsect: 2, ruinvillage: 2, oldtomb: 1.5, ancienttomb: 1, altar: 1, seal: 0.8, zuohua: 1, mijing: 1, oldportal: 0.8, beastwood: 1.5, emperorlegacy: 0.25 } },
  demon: { n: [18, 28], size: [38, 46], base: 'plain', mix: { lava: 0.08, marsh: 0.12, forest: 0.15, hill: 0.12 }, kinds: { demonland: 4, blackmarket: 2, inn: 1, tavern: 1, intel: 1, altar: 2, seal: 1, darkwood: 2, marsh: 1.5, ruinvillage: 2, bandit: 1.5, oldtomb: 1, leitai: 0.8 } },
  island: { n: [16, 26], size: [38, 46], base: 'water', mix: { shore: 0.3, forest: 0.2, plain: 0.15 }, kinds: { isle: 6, seacave: 2, river: 1, lake: 1, herbvalley: 2, beastwood: 1.5, fangshi: 1, inn: 1, dongfu: 1, juling: 0.6, relic: 0.6, mijing: 0.6, treasurebirth: 0.4 } },
  forbidden: { n: [14, 22], size: [36, 44], base: 'plain', mix: { sand: 0.15, lava: 0.06, hill: 0.15 }, kinds: { lifeban: 3, seal: 2, altar: 1.5, relic: 2, ancienttomb: 1.5, wasteland: 2, voidrift: 1, zuohua: 1, emperorlegacy: 0.3, crossworld: 0.4 } },
  rift: { n: [14, 22], size: [36, 44], base: 'void', mix: { plain: 0.15, lava: 0.05 }, kinds: { voidrift: 4, crossworld: 1.5, anomaly: 2, relic: 1.5, oldportal: 1, treasurebirth: 1, mijing: 1, seal: 0.8, zuohua: 0.6 } },
  star: { n: [14, 22], size: [36, 44], base: 'void', mix: { sand: 0.1 }, kinds: { voidrift: 3, anomaly: 2, relic: 2, treasurebirth: 1.5, crossworld: 1, zuohua: 1, mijing: 1 } },
  tomb: { n: [14, 22], size: [34, 42], base: 'hill', mix: { plain: 0.2, forest: 0.1 }, kinds: { ancienttomb: 4, oldtomb: 3, zuohua: 1.5, altar: 1, seal: 1, relic: 1, emperorlegacy: 0.4, mijing: 0.8 } },
  road: { n: [14, 22], size: [36, 44], base: 'plain', mix: { hill: 0.2, forest: 0.15, mount: 0.12 }, kinds: { inn: 2, tavern: 1, village: 2, biaoju: 1, river: 1, beastwood: 1.5, bandit: 1.2, relic: 1, oldportal: 1, zuohua: 0.5, mijing: 0.5, herbvalley: 1, cavern: 1 } },
};

/** 地点名用的字（按世界层次区分风味） */
export const SITE_NAME_A: string[][] = [
  ['青', '柳', '桃', '石', '李', '王', '张', '赵', '陈', '周', '林', '杨', '吴', '高', '福', '平', '安', '同', '仁', '和', '兴', '顺', '云', '风', '松', '竹', '梅', '黄', '白', '黑'],
  ['玄', '紫', '金', '碧', '赤', '灵', '清', '丹', '天', '玉', '宝', '霞', '星', '月', '琅', '琉', '瑶', '鹤', '凤', '龙', '云', '虹', '雷', '霜', '霄', '岚', '烟', '璃', '翠', '幽'],
  ['仙', '瑶', '琼', '蓬', '瀛', '玉', '霄', '紫', '鸾', '鹤', '祥', '瑞', '丹', '昆', '虚', '灵', '太', '清', '元', '真'],
  ['帝', '皇', '神', '圣', '天', '太', '元', '始', '玄', '昊', '曜', '辰', '极', '穹', '渊'],
];
export const SITE_NAME_B: string[] = ['青石', '落雁', '白鹿', '鸣凤', '卧龙', '栖霞', '流云', '听雨', '望月', '飞鹤', '寒潭', '苍松', '翠竹', '紫烟', '赤霞', '碧波', '幽兰', '孤峰', '断崖', '九曲', '三叠', '七星', '双龙', '五老', '万松', '千叶', '百花', '十里', '无忧', '长生', '回龙', '归雁', '黑水', '白沙', '金鳞', '玉泉', '铁壁', '雾隐', '藏锋', '枯荣', '浮光', '鹿鸣', '残阳', '霜叶', '石门', '桃源', '月牙', '凌云', '玄冰', '赤焰'];
