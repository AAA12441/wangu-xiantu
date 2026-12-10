// 多阶段连续事件与长期因果：开端事件由探索 / 行路 / 城镇 / 宗门 / 闭关触发，
// 其后各阶段只经 later() 进入因果队列（when: ['karma']），间隔数年乃至数百年。
// 注意：karma 事件由 id 直接触发，事件级 cond 不参与判断，分支一律靠「排入哪个后续事件」与选项 req（flag / favorMin）实现。
// 当事 NPC 若已身死，后续阶段会被引擎自动跳过——故事在那里戛然而止，这也是修行世界的常态。
import type { EventDef } from '../../core/types';
import {
  c, o, loot, ls, xp, ins, inj, life, attr, mood, demon, karma, rep, rel, tech, equip,
  fight, flag, later, days, npc, hist, found, hp, sectRel, law,
} from './dsl';

// ───────────────────────── 一、山涧少年 ─────────────────────────
const YOUTH: EventDef[] = [
  {
    id: 'ch_youth_1', title: '山涧少年',
    text: '山涧边的乱石里蜷着一个浑身是血的少年，看衣着是附近山村的猎户。一头妖狼刚被你的气息惊退，正在林边逡巡。少年怀里死死护着一块温润的玉佩，见你走近，眼里满是戒备，却连爬起来的力气都没有了。',
    when: ['explore', 'travel'], cond: { realmMin: 4, regionTypes: ['forest', 'mountain', 'road'] }, w: 2, once: true,
    npc: 'new', npcRealmOff: -3, art: 'scene_forest',
    choices: [
      c('赶走妖狼，替他疗伤，再传他一段粗浅的吐纳法门', [
        o(4, '你守了他一夜。天亮时少年已能坐起，跪在地上磕了三个响头，问你的名字。你只说了一句「好好活着」。他把那段吐纳口诀念了一遍又一遍，像是要刻进骨头里。',
          [days(2), npc('heal'), npc('boost'), rel({ favor: 50, trust: 30, debt: 40 }), karma(4), flag('ch_youth_saved'), later('ch_youth_2', 8, 15)]),
        o(2, '妖狼不肯走，你只得出手。斩了狼，你也挂了点彩，少年却看呆了，从此心里种下了一颗求仙的种子。',
          [fight('wolf', 0, 'elite', [npc('heal'), npc('boost'), rel({ favor: 60, trust: 30, debt: 40 }), karma(4), flag('ch_youth_saved'), later('ch_youth_2', 8, 15), loot('beast')], [inj(15), rel({ favor: 30 }), later('ch_youth_2', 8, 15)], { title: '林边妖狼' })]),
      ]),
      c('救下他，留些盘缠便走', [
        o(1, '你把他背到山外的路口，塞给他几块碎灵石。少年在身后追着喊你，你没有回头。',
          [ls(-0.05), npc('heal'), rel({ favor: 30, debt: 20 }), karma(2), flag('ch_youth_saved'), later('ch_youth_2', 8, 15)]),
      ]),
      c('那玉佩灵光内敛，绝非凡物——拿走它', [
        o(3, '少年哭喊着去抓你的衣角，被你轻轻一拂便滚到了一边。玉佩入手微温，竟是一枚品相不俗的护身灵玉。你走出很远，还能听见身后的哭声。',
          [loot('treasure', 1, 1), karma(-8), demon(4), rel({ favor: -60, grudge: 70 }), flag('ch_youth_robbed'), later('ch_youth_r2', 20, 40)]),
        o(2, '你伸手的那一刻，少年忽然发狠咬了你一口。你甩开他，拿着玉佩扬长而去。那双眼睛，像极了刚才那头狼。',
          [loot('treasure', 1, 1), hp(-0.05), karma(-8), demon(5), rel({ favor: -70, grudge: 80 }), flag('ch_youth_robbed'), later('ch_youth_r2', 20, 40)]),
      ], { hint: '恶业' }),
      c('修行之人不沾凡尘因果，转身离开', [
        o(1, '你走远了。至于那少年后来如何，你没有再想过。',
          [mood(-2), karma(-1)]),
      ]),
    ],
  },
  {
    id: 'ch_youth_2', title: '山门新秀',
    text: '你路过一处宗门辖地，被一名年轻弟子拦住。对方衣着整洁，腰悬{sect}的令牌，眉眼却依稀有当年山涧里那个少年的影子。{npc}激动得声音发颤：「恩公！那年您传我的口诀，我练了整整三年，才被{sect}的长老看中收入门下！」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: -1, art: 'scene_sect',
    choices: [
      c('留下数日，细细指点他的修行', [
        o(4, '你看出他根基里的几处虚浮，一一替他补上。他学得极快，临别时眼眶发红：「弟子不敢称您师父，但这辈子，您就是我的师父。」',
          [days(5), npc('boost'), ins(6), rel({ favor: 25, trust: 30 }), flag('ch_youth_taught'), later('ch_youth_3', 30, 60)]),
        o(2, '他的资质比你想象的更好。指点到第三天，你自己也从他的疑问里悟出了些东西。',
          [days(3), npc('boost'), ins(10), xp(60), rel({ favor: 20, trust: 25 }), flag('ch_youth_taught'), later('ch_youth_3', 30, 60)], { wu: 0.02 }),
      ]),
      c('收下他攒了几年的谢礼', [
        o(1, '他捧出一只小布包，里面是几株灵草和一小袋灵石——对一个外门弟子来说，几乎是全部身家。你收下了，他反倒松了一口气，像是卸下了一块石头。',
          [loot('herb', 1), ls(0.1), rel({ favor: 5, debt: -20 }), later('ch_youth_3', 30, 60)]),
      ]),
      c('淡淡应付：「我不记得了。」', [
        o(3, '{npc}愣了愣，笑容一点点收了回去，躬身告退。你看见他走出很远，又回头望了一眼。',
          [rel({ favor: -15 }), mood(-2), later('ch_youth_3c', 40, 80)]),
        o(2, '「恩公不记得，弟子记得就行。」他执拗地行了一礼。这份执拗，你后来才明白有多难得。',
          [rel({ favor: 5 }), later('ch_youth_3', 30, 60)]),
      ]),
    ],
  },
  {
    id: 'ch_youth_3', title: '长老之请',
    text: '一枚传讯玉符穿过重重山水落在你手中。当年的少年{npc}如今已是{sect}的一峰长老，玉符里的声音却不复从容：「恩公，宗门遭强敌围山，护山大阵撑不了几日。弟子本不该开口……可除了您，我想不出还能求谁。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0, art: 'scene_sect',
    choices: [
      c('星夜赶去，替他守山', [
        o(3, '你赶到时山门已破了一角。你与{npc}背靠背守了三天三夜，来敌终于退去。他浑身浴血地笑：「当年您替我挡狼，如今又替我挡人。」',
          [days(20), fight('human', 2, 'elite', [npc('boost'), loot('human', 2), rep('fame', 8), rep('righteous', 4), rel({ favor: 30, trust: 30, debt: 40 }), sectRel(15), flag('ch_youth_defended'), hist('{name}千里驰援，助故人守山三日。'), later('ch_youth_4', 120, 250)],
            [inj(40), npc('boost'), rel({ favor: 25, trust: 30, debt: 30 }), flag('ch_youth_defended'), later('ch_youth_4', 120, 250)], { n: 2, title: '围山之敌' })]),
      ], { hint: '强敌环伺' }),
      c('不亲自出手，送去一批疗伤丹药与阵旗', [
        o(1, '你的物资解了燃眉之急。山门守住了，{npc}的回信里只有八个字：「大恩不言，来日必报。」',
          [ls(-0.4), npc('boost'), rel({ favor: 15, trust: 10, debt: 20 }), later('ch_youth_4', 120, 250)]),
      ]),
      c('「各人因果各人担。」回绝了他', [
        o(1, '玉符那头沉默了很久，然后碎了。后来你听说那一战{sect}折了三位长老，{npc}自己也重伤闭关。',
          [mood(-6), rel({ favor: -30, trust: -20 }), later('ch_youth_3c', 60, 120)]),
      ]),
    ],
  },
  {
    id: 'ch_youth_3c', title: '渐行渐远',
    text: '你在一场法会上远远见到了{npc}。他已是一方有名有姓的人物，身边簇拥着弟子。四目相对时，他朝你颔首致意，礼数周全，却再不像当年那样快步迎上来。有些东西，大约是在哪一年悄悄断掉了。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1,
    choices: [
      c('主动上前，叙一叙旧', [
        o(3, '寒暄几句，他忽然叹了口气：「恩公，我欠您一条命。今日还您一份机缘，从此两清，可好？」他递来一枚玉简，你接了，也就明白了。',
          [tech(), rel({ favor: 5, debt: -40 }), mood(-3)]),
        o(2, '说着说着，倒也说开了。他陪你喝了半夜的茶，临别时神色松快许多。',
          [mood(6), rel({ favor: 25, trust: 15 }), later('ch_youth_4', 150, 300)], { heart: 0.03 }),
      ]),
      c('颔首回礼，各自散去', [
        o(1, '人这一生遇见的人多了，能走到最后的没有几个。你这么想着，心里还是空了一块。',
          [mood(-5), ins(4)]),
      ]),
    ],
  },
  {
    id: 'ch_youth_4', title: '一诺千年',
    text: '天边垂下一道威压浩荡的遁光，惊得满城修士纷纷伏地。光中走出的人须发皆白，气息深不可测——当年山涧里那个连站都站不起来的少年{npc}，如今已是名震一界的大能。他越过众人，走到你面前，像很多年前那样郑重地磕了一个头。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 3, tier: 'major',
    choices: [
      c('扶起他：「你如今的成就，是你自己的。」', [
        o(3, '「没有那一夜，就没有今日的我。」他取出一物放在你掌心——是他早年所用、如今已用不上的本命至宝，还有一枚可召他一次的血誓令。',
          [loot('rare', 2, 3), equip(), rel({ favor: 30, trust: 30, debt: 60 }), rep('fame', 10), flag('ch_youth_token'), hist('{name}昔年山涧救下的少年，已成一界大能，当众叩谢旧恩。')]),
        o(2, '他执意要为你推演一次前路。三日后，他留下一卷手书的修行札记，每一页都对着你的瓶颈。',
          [days(3), tech(), ins(25), xp(300), rel({ favor: 30, trust: 30 })], { wu: 0.02 }),
      ]),
      c('「我只想求一样东西：延寿之法。」', [
        o(1, '他沉吟片刻，以自身精元为你炼了一炉丹。丹成时他鬓边又白了几分，却笑得很开心。',
          [life(120), loot('pill', 2, 2), rel({ favor: 10, debt: -30 })]),
      ]),
      c('（曾为其守山）「那三日，我们扯平了。」', [
        o(1, '他放声大笑，像回到了当年守山时的样子。「扯平？那我便与你做个平辈之交！」此后你的名字，在他的势力里比令牌还好用。',
          [loot('rare', 1, 3), rep('fame', 15), rep('righteous', 6), rel({ favor: 40, trust: 50 }), sectRel(20), flag('ch_youth_token')]),
      ], { req: { flag: 'ch_youth_defended' } }),
      c('他的威势令你心生妒意', [
        o(1, '同样是修行，凭什么他走得比你远？念头一起，便如野草。他察觉到了，眼神黯了一瞬，留下谢礼，悄然离去。',
          [loot('rare', 1, 2), demon(10), mood(-8), rel({ favor: -20 })], { heart: -0.02 }),
      ]),
    ],
  },
  {
    id: 'ch_youth_r2', title: '玉佩的主人',
    text: '你在一处坊市被人叫住了名字。转身看去，是个面色冷硬的青年修士，修为已然不弱。{npc}盯着你腰间，一字一句道：「那块玉佩，是我娘留给我唯一的东西。我找了你很多年。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0, art: 'scene_market',
    choices: [
      c('取出玉佩归还，再赔上一份重礼', [
        o(3, '他接过玉佩，手抖得厉害，半晌才开口：「我原本发誓要杀你。」他把你的赔礼推了回来，只收下了玉佩，「东西我收了。账，我还记着。」',
          [ls(-0.3), karma(5), rel({ favor: 20, grudge: -40 }), flag('ch_youth_apology'), later('ch_youth_r3', 100, 220)]),
        o(2, '「你以为还回来就完了？」他摔碎了你的赔礼，却把玉佩贴身收好，转身而去。',
          [ls(-0.3), karma(3), rel({ grudge: -10 }), mood(-4), later('ch_youth_r3', 100, 220)]),
      ]),
      c('「东西早卖了。你待如何？」', [
        o(1, '他拔剑了。这些年他为这一剑练了多久，你很快就知道了。',
          [fight('npc', 1, 'elite', [rel({ grudge: 20 }), rep('fame', 3), later('ch_youth_r3', 100, 220)], [inj(35), ls(-0.4), later('ch_youth_r3', 100, 220)], { title: '旧怨' })]),
      ], { hint: '对方准备已久' }),
      c('斩草除根', [
        o(1, '既然结了仇，就不该留着仇人长大。你出手时没有半分犹豫。',
          [fight('npc', 1, 'elite', [npc('kill'), karma(-12), demon(8), rep('demonic', 4), loot('human')], [inj(45), ls(-0.4), rel({ grudge: 30 }), later('ch_youth_r3', 100, 220)], { title: '斩草除根', lethal: true })]),
      ], { hint: '恶业，生死相搏' }),
    ],
  },
  {
    id: 'ch_youth_r3', title: '百年一剑',
    text: '你的洞府外不知何时站了一个人，气息之强，让你的护山大阵像纸糊的一般。{npc}已是一界之中数得着的强者，他没有破阵，只是隔着阵光看着你：「百年了。当年山涧里那一下，我还没想好该怎么还给你。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 3, tier: 'major',
    choices: [
      c('（曾归还玉佩）撤去阵法，请他进来喝茶', [
        o(3, '他坐了很久，茶凉了又续。「我娘说，人要记恩，也要记仇。可她没教我两样都有的时候该怎么办。」他起身时留下了一样东西：「这是还你当年那段吐纳口诀的——我后来才知道，是你救我之前，有人先教了我该恨谁。」',
          [tech(), ins(15), demon(-8), rel({ favor: 30, grudge: -60 }), karma(6), hist('{name}与昔年结怨之人一笑泯恩仇。')]),
        o(1, '他只喝了一口茶，便放下了杯子：「罢了。」从此再无音讯，可你知道，那柄悬了百年的剑终于收回去了。',
          [mood(10), demon(-6), rel({ grudge: -50 })]),
      ], { req: { flag: 'ch_youth_apology' } }),
      c('全力一战', [
        o(1, '百年的恨意凝成一剑。你接住了，或者没接住，都要看你这些年走得有多远。',
          [fight('npc', 3, 'boss', [npc('kill'), loot('rare', 2, 2), rep('fame', 15), karma(-4), demon(6)], [inj(60), ls(-0.6), found(-4), rel({ grudge: -30 })], { title: '百年一剑', lethal: true })]),
      ], { hint: '对方远强于你' }),
      c('跪地请罪，任凭处置', [
        o(2, '他沉默了很久，最后抬手在你眉心一点，取走了你三成修为。「这是利息。本金，留给你自己的良心。」',
          [xp(-300), found(-2), karma(8), demon(-5), mood(-10), rel({ grudge: -80 })]),
        o(1, '「跪？当年我也跪过。」他一掌落下，你重伤吐血，他却转身走了，没再出第二掌。',
          [inj(50), hp(-0.5), karma(6), rel({ grudge: -60 })]),
      ]),
      c('弃了洞府，远遁他乡', [
        o(2, '你跑了。他没有追，只是那一夜之后，你所有的洞府都在同一时刻化为了齑粉。',
          [ls(-0.8), mood(-12), rep('fame', -6), days(60)]),
        o(1, '他追上了你。', [fight('npc', 3, 'boss', [npc('kill'), rep('fame', 10)], [inj(60), ls(-0.5), found(-3)], { lethal: true, title: '百年一剑' })]),
      ], { hint: '未必逃得掉' }),
    ],
  },
];

// ───────────────────────── 二、赠药之缘 ─────────────────────────
const LADY: EventDef[] = [
  {
    id: 'ch_lady_1', title: '雨夜残灯',
    text: '暴雨里，你在一座破庙中撞见一名女修倚着神像昏迷，唇色乌紫，显然中了极烈的毒。她身边散落着几具追兵的尸首，手里却还死死攥着一柄断剑。你搭了搭她的脉——若无对症的丹药，撑不过今夜。',
    when: ['travel', 'explore'], cond: { realmMin: 5 }, w: 2, once: true,
    npc: 'new', npcRealmOff: 0, art: 'scene_ruin',
    choices: [
      c('取出珍藏的解毒灵丹给她服下', [
        o(4, '你守着火堆到天明。她醒来时第一句话是「你图什么」，第二句话是「多谢」。她报了名字{npc}，说日后必还。雨停后，她一瘸一拐地走了，背影倔强得很。',
          [ls(-0.4), npc('heal'), karma(5), rel({ favor: 40, trust: 20, debt: 50 }), flag('ch_lady_saved'), later('ch_lady_2', 5, 15)]),
        o(1, '药力太猛，她在昏迷中吐了一口黑血，又一掌拍在你胸口——那是本能。醒来后她看着你嘴角的血，难得地红了脸。',
          [ls(-0.4), inj(10), npc('heal'), karma(5), rel({ favor: 50, trust: 25, debt: 50 }), flag('ch_lady_saved'), later('ch_lady_2', 5, 15)]),
      ]),
      c('救她，但要她以断剑上的剑诀相换', [
        o(1, '她醒来听完你的条件，冷笑一声，咬破指尖在你掌心写下一段剑诀。「两清了。」她这么说，可你分明看见她眼里有些失望。',
          [ls(-0.4), tech({ kind: 'attack' }), npc('heal'), rel({ favor: 10, trust: -5 }), flag('ch_lady_traded'), later('ch_lady_2', 5, 15)]),
      ]),
      c('追兵还会再来，不惹这个麻烦', [
        o(3, '你在庙外的雨里站了一会儿，还是走了。几年后有人说起，那夜破庙里死了一个女剑修，你心里莫名地堵了一下。',
          [npc('kill'), mood(-8), karma(-3)]),
        o(1, '你刚走出庙门，追兵便到了，把你当成了她的同党。', [fight('human', 1, 'elite', [loot('human'), rep('fame', 2)], [inj(30), ls(-0.2)], { n: 2, title: '追兵' })]),
      ]),
    ],
  },
  {
    id: 'ch_lady_2', title: '秘境重逢',
    text: '秘境深处，一株百年才结一次果的灵树下，你与另一人同时停住了脚步。{npc}收剑而立，剑意比当年凌厉了不止一筹。她看了看你，又看了看树上那枚唯一的灵果，忽然笑了：「这可真是……巧啊。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0, art: 'scene_forest',
    choices: [
      c('「你先请。」', [
        o(3, '她怔了一下，收起剑，摘下灵果，却掰成了两半。「我不欠人情。」她说着，耳根却有点红。',
          [loot('herb', 1, 2), rel({ favor: 30, trust: 20 }), flag('ch_lady_close'), later('ch_lady_3a', 10, 30)]),
        o(1, '她毫不客气地摘了果子，扔给你一只储物袋：「上次的药钱。」袋子里的东西比那颗果子值钱多了。',
          [loot('treasure', 1, 1), rel({ favor: 20, debt: -20 }), flag('ch_lady_close'), later('ch_lady_3a', 10, 30)]),
      ]),
      c('「各凭本事。」', [
        o(1, '她眼睛一亮：「好！」剑光与你的法术撞在一处，灵树簌簌落叶。',
          [fight('npc', 0, 'elite', [loot('herb', 1, 2), rel({ favor: 5, trust: 15 }), flag('ch_lady_rival'), later('ch_lady_3b', 20, 50)], [inj(20), rel({ favor: 10, trust: 15 }), flag('ch_lady_rival'), later('ch_lady_3b', 20, 50)], { title: '灵树之争' })]),
      ], { hint: '一场切磋' }),
      c('提议联手探索秘境更深处', [
        o(3, '你们一路并肩，她出剑，你掠阵，配合得出奇地好。出秘境时你们分了收获，她第一次叫了你的名字。',
          [days(10), loot('treasure', 2, 1), hp(-0.2), rel({ favor: 25, trust: 30 }), flag('ch_lady_close'), later('ch_lady_3a', 10, 30)]),
        o(2, '秘境深处有守护兽。你们赢了，但她为你挡了一爪，伤得不轻。',
          [days(10), fight('ape', 1, 'boss', [loot('beast', 2), rel({ favor: 35, trust: 35 }), flag('ch_lady_close'), later('ch_lady_3a', 10, 30)], [inj(30), rel({ favor: 20 }), later('ch_lady_3b', 20, 50)], { title: '秘境守护兽' })]),
      ]),
      c('（曾以药换剑诀）趁她不备，先下手摘果', [
        o(1, '你得手了。她没追，只是看你的目光彻底冷了下来：「我早该知道你是这样的人。」',
          [loot('herb', 1, 2), rel({ favor: -30, grudge: 30 }), flag('ch_lady_rival'), later('ch_lady_3b', 20, 50)]),
      ], { req: { flag: 'ch_lady_traded' } }),
    ],
  },
  {
    id: 'ch_lady_3a', title: '剑下桃花',
    text: '{npc}约你去看一处她新寻到的山谷，谷里开满了不知名的花。她难得没有带剑，沉默地走了很久，才开口道：「我这人不会说话。这些年我一直在想，那夜破庙里的人，为什么偏偏是你。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0, art: 'scene_forest',
    choices: [
      c('「或许是天意。」握住她的手', [
        o(3, '她的手很凉，指腹上全是剑茧。她没有抽回去。那一年，你们在山谷里结庐而居，许下了道侣之约。',
          [days(30), mood(20), demon(-10), rel({ favor: 40, trust: 40 }), flag('ch_lady_daolv'), hist('{name}与剑修{npc}结为道侣。'), later('ch_lady_4', 80, 200)]),
        o(1, '她靠在你肩上，轻声说：「那就说定了。」可修行路长，你隐隐觉得，这一诺未来要付出的，会比想象中多。',
          [days(30), mood(15), rel({ favor: 40, trust: 35 }), flag('ch_lady_daolv'), hist('{name}与剑修{npc}结为道侣。'), later('ch_lady_4', 80, 200)]),
      ]),
      c('「大道在前，我不敢分心。」', [
        o(2, '她点点头，像是早就猜到了：「也好。那我便做你的剑友，你若有难，我必到。」',
          [mood(-6), ins(8), rel({ favor: 10, trust: 30 }), flag('ch_lady_friend'), later('ch_lady_4', 80, 200)]),
        o(1, '她什么也没说，转身走出了山谷。很多年后你才从别人口中听说，那天她在谷外站了一整夜。',
          [mood(-10), demon(5), rel({ favor: -10 }), later('ch_lady_4', 80, 200)]),
      ]),
      c('「你欠我的早还清了，不必如此。」', [
        o(1, '「你以为我是在还债？」她气笑了，拂袖而去。你在花海里站了很久，想不通自己说错了什么。',
          [mood(-8), rel({ favor: -20, trust: -10 }), flag('ch_lady_rival'), later('ch_lady_3b', 20, 50)]),
      ]),
    ],
  },
  {
    id: 'ch_lady_3b', title: '论剑台',
    text: '一界论道大会上，主持者念出了下一场的名字，你抬头看见对面走上台的正是{npc}。她如今已是声名鹊起的剑道新锐，人称「断剑」。她遥遥朝你一抱拳：「这一场，我等了很多年。别让我失望。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1, art: 'scene_city',
    choices: [
      c('全力应战', [
        o(1, '台下万众屏息。剑光与法光交错了整整一炷香。',
          [fight('npc', 1, 'boss', [rep('fame', 12), ins(10), rel({ favor: 10, trust: 20 }), flag('ch_lady_rival_won'), later('ch_lady_4', 80, 200)], [inj(30), rep('fame', 4), ins(12), rel({ favor: 15, trust: 20 }), later('ch_lady_4', 80, 200)], { title: '断剑' })]),
      ], { hint: '对方剑道精进' }),
      c('故意输给她', [
        o(2, '你输得很漂亮，台下没人看得出来。可她看出来了。下台时她冷冷地说：「你看不起我。」',
          [rep('fame', -3), rel({ favor: -20, grudge: 20 }), mood(-5), later('ch_lady_4', 80, 200)]),
        o(1, '她看出来了，却什么也没说。散会后，她托人送来一壶酒，壶底压着一张字条：「下次，别让。」',
          [rep('fame', -2), rel({ favor: 15, trust: 10 }), mood(5), later('ch_lady_4', 80, 200)]),
      ]),
      c('弃权离场', [
        o(1, '你没有上台。她在台上站了很久，最后把剑插进了论剑台的石缝里，转身走了。那柄剑在台上插了很多年，成了一桩奇谈。',
          [rep('fame', -6), mood(-4), rel({ favor: -30, grudge: 15 }), later('ch_lady_4', 80, 200)]),
      ]),
    ],
  },
  {
    id: 'ch_lady_4', title: '剑来',
    text: '你被困在一处绝地之中，四面皆敌，护体灵光已薄如蝉翼。就在你以为这一劫过不去的时候，天边亮起一道熟悉的剑光，劈开重围，直落你身前。{npc}背对着你，剑尖滴着血：「我说过的。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1, tier: 'major',
    choices: [
      c('（道侣）与她背靠背，杀出去', [
        o(3, '百年默契，无需言语。你们杀出重围后，在一处山洞里相互包扎伤口。她忽然说：「下次换你来救我。」你答应了。那一夜你们双修，两人的瓶颈竟同时松动。',
          [fight('human', 2, 'elite', [loot('human', 2), xp(300), ins(20), found(3), mood(20), rel({ favor: 20, trust: 20 }), npc('boost')], [inj(30), xp(200), mood(10), rel({ favor: 20 })], { n: 3, title: '重围' })]),
      ], { req: { flag: 'ch_lady_daolv' } }),
      c('（宿敌）「你来做什么？看我笑话？」', [
        o(2, '「你这条命是我的，」她头也不回，「轮不到别人来取。」杀退强敌后，她收剑便走，只留下一句：「下次论剑，别死在别人手里。」',
          [fight('human', 2, 'elite', [loot('human', 2), rep('fame', 6), rel({ favor: 25, grudge: -30 }), ins(10)], [inj(35), rel({ favor: 15 })], { n: 3, title: '重围' })]),
        o(1, '她救了你，然后在你面前拔剑：「现在，你我之间那一战，可以了结了。」',
          [fight('npc', 1, 'boss', [rep('fame', 10), ins(15), rel({ favor: 20, trust: 20, grudge: -40 })], [inj(40), rel({ grudge: -20 })], { title: '了结' })]),
      ], { req: { flag: 'ch_lady_rival' } }),
      c('「快走！这是我的劫，不该拖累你。」', [
        o(2, '「闭嘴。」她只回了两个字。你们一起杀出去，她伤得比你重。养伤时她说：「那夜破庙里你也没走。」',
          [fight('human', 2, 'elite', [loot('human', 2), rel({ favor: 30, trust: 30 }), mood(10)], [inj(35), rel({ favor: 25 })], { n: 3, title: '重围' })]),
        o(1, '她把你推出了阵眼，自己留在了里面。等你带人回来时，只找到了那柄当年的断剑。',
          [npc('kill'), mood(-25), demon(12), rel({ favor: 30 }), hist('剑修{npc}为救{name}，战死绝地。')]),
      ]),
      c('趁她吸引敌人，独自脱身', [
        o(1, '你逃出来了。她也活着出来了，只是从此再也没有和你说过一句话。你夜里打坐时，总会听见一声剑鸣。',
          [hp(0.2), demon(15), mood(-15), karma(-6), rel({ favor: -60, trust: -60, grudge: 40 })]),
      ]),
    ],
  },
];

// ───────────────────────── 三、血债三代 ─────────────────────────
const BLOOD: EventDef[] = [
  {
    id: 'ch_blood_1', title: '怀璧',
    text: '你在荒野中撞见一名独行的中年修士刚从一处地缝里出来，手中托着一件流光溢彩的宝物，正喜不自胜地端详。四下无人，他的修为与你相仿，却已灵力耗尽、气息虚浮。他也发现了你，下意识把宝物往身后藏了藏。',
    when: ['explore'], cond: { realmMin: 5, regionTypes: ['mountain', 'cave', 'ruin', 'forbidden', 'mine'] }, w: 2, once: true,
    npc: 'new', npcRealmOff: 0, art: 'scene_cave',
    choices: [
      c('杀人夺宝', [
        o(1, '他求饶时说家里还有妻儿。你没有听完。',
          [fight('npc', -1, 'elite', [npc('kill'), loot('rare', 1, 2), loot('treasure'), karma(-15), demon(8), rep('demonic', 4), flag('ch_blood_killed'), later('ch_blood_2', 15, 40, false)],
            [inj(25), rel({ grudge: 60 }), rep('fame', -2)], { title: '怀璧其罪', lethal: true })]),
      ], { hint: '恶业，必有因果' }),
      c('出高价向他收购', [
        o(3, '他犹豫再三，还是卖了：「家里等着用灵石。」成交后他千恩万谢，你也觉得这笔买卖不亏。',
          [ls(-0.8), loot('treasure', 1, 1), rel({ favor: 20 })]),
        o(1, '他摇头：「这是给我儿子筑基用的，多少灵石都不卖。」你没有勉强。他走远后，你发觉自己竟松了口气。',
          [mood(4), karma(2), rel({ favor: 10 })]),
      ]),
      c('打晕他，抢了宝物就走，不伤性命', [
        o(1, '你下手很有分寸，没伤他性命。只是荒郊野外，妖兽出没，一个昏迷不醒的人会怎样……你没有多想。',
          [loot('rare', 1, 2), karma(-8), npc('kill'), flag('ch_blood_robbed'), later('ch_blood_2', 10, 25, false)]),
      ]),
      c('提醒他灵力耗尽，速速离开此地', [
        o(1, '他愣了愣，郑重地朝你拱手，收起宝物遁走了。你不知道自己错过了什么，但心里很踏实。',
          [karma(3), mood(5), rel({ favor: 25 })]),
      ]),
    ],
  },
  {
    id: 'ch_blood_2', title: '孝衣',
    text: '一个身穿孝衣的年轻人拦在你面前，眉眼和多年前荒野里那个中年修士一模一样。{npc}的手按在剑柄上，指节发白：「我爹出门时说，等他回来就给我筑基。我等了十年，等来的是一具被野兽啃过的尸骨。我查了很多年——是你。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0,
    choices: [
      c('拔剑：「那便来吧。」', [
        o(1, '他的剑法里有他父亲的影子，也有十年恨意的狠。',
          [fight('npc', 1, 'elite', [npc('kill'), karma(-10), demon(8), loot('human'), rep('demonic', 3), flag('ch_blood_heir_dead'), later('ch_blood_3', 60, 150, false)],
            [inj(45), ls(-0.4), found(-2), rel({ grudge: 20 }), later('ch_blood_3', 60, 150, false)], { title: '父仇', lethal: true })]),
      ], { hint: '生死相搏' }),
      c('击败他，但留他一命', [
        o(1, '你卸了他的剑，没有下杀手。他躺在地上笑出了眼泪：「你会后悔的。我不行，还有我的儿子。」',
          [fight('npc', 1, 'elite', [rel({ grudge: 30 }), karma(1), mood(-4), later('ch_blood_3', 60, 150, false)], [inj(40), ls(-0.3), later('ch_blood_3', 60, 150, false)], { title: '父仇' })]),
      ], { hint: '对方准备已久' }),
      c('认下罪责，倾囊赔偿', [
        o(2, '你把那件宝物和大半身家摆在他面前。他看了很久，一脚踢翻了：「我要的是我爹。」可他终究没有拔剑。',
          [ls(-1), karma(8), mood(-8), rel({ grudge: -30 }), flag('ch_blood_paid'), later('ch_blood_3', 60, 150, false)]),
        o(1, '他收下了。不是原谅，是家里实在太穷。他走时说：「这笔账，我不让我儿子再记。」',
          [ls(-1), karma(10), mood(-5), rel({ grudge: -50 }), flag('ch_blood_paid'), flag('ch_blood_ended')]),
      ]),
      c('矢口否认，转身离开', [
        o(2, '「不是我。」你说得很平静。他死死盯着你，最后让开了路。可你知道，他不信。',
          [demon(5), rel({ grudge: 20 }), later('ch_blood_3', 60, 150, false)]),
        o(1, '他拿出一枚留影石，里面是你那天离开地缝时的背影。',
          [fight('npc', 1, 'elite', [npc('kill'), karma(-10), demon(8), later('ch_blood_3', 60, 150, false)], [inj(40), ls(-0.3), later('ch_blood_3', 60, 150, false)], { title: '父仇', lethal: true })]),
      ]),
    ],
  },
  {
    id: 'ch_blood_3', title: '少年天骄',
    text: '各地都在传一个名字——某个没落小族出了一位百年不遇的天骄，年纪轻轻便压得同辈抬不起头。你第一次见到{npc}，是在一场盛会上。少年人举杯朝你遥遥一敬，笑容干净：「祖父和父亲的事，族里讲了我一辈子。前辈，我们迟早要了结。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1, tier: 'major',
    choices: [
      c('「何必等迟早？就现在。」', [
        o(1, '你想赶在他长成之前了结此事。可这孩子，已经长成了。',
          [fight('npc', 2, 'boss', [npc('kill'), karma(-12), demon(10), rep('fame', 6), rep('demonic', 5), loot('rare', 1, 2)],
            [inj(55), ls(-0.5), found(-3), rep('fame', -5), later('ch_blood_4', 100, 250)], { title: '三代之仇', lethal: true })]),
      ], { hint: '天骄之名不虚' }),
      c('「我等你。」', [
        o(2, '少年眼里闪过一丝意外，随即郑重抱拳。从那天起，你知道世上有一双眼睛始终盯着你，这让你的修行再不敢有半分懈怠。',
          [xp(150), demon(4), rel({ grudge: 10 }), later('ch_blood_4', 100, 250)]),
        o(1, '他笑了：「前辈倒是坦荡。」那一杯酒，你们隔着人群一起喝了。',
          [mood(3), rel({ favor: 10 }), later('ch_blood_4', 100, 250)]),
      ]),
      c('（曾倾囊赔偿）找到他，一起去祭拜他的祖父', [
        o(1, '你在那座简陋的坟前站了一整天。少年一直没说话，临走时才开口：「父亲说，你那年赔的灵石，让族里撑过了最难的十年。」他朝你作了一揖，「这笔账，到我为止。」',
          [karma(10), demon(-10), mood(8), rel({ favor: 30, grudge: -60 }), hist('{name}与三代仇家在祖坟前了结宿怨。')]),
      ], { req: { flag: 'ch_blood_paid' } }),
      c('暗中派人去他族中，许以重利，让他们劝他放下', [
        o(2, '族老们收了你的灵石，少年却当众烧了那些礼单：「我族的仇，不卖。」',
          [ls(-0.6), rel({ grudge: 20 }), rep('fame', -3), later('ch_blood_4', 100, 250)]),
        o(1, '族中有人心动了。少年在族里孤立无援，最终愤而出走，不知所踪。',
          [ls(-0.6), karma(-4), rel({ grudge: 40 }), later('ch_blood_4', 150, 300)]),
      ]),
    ],
  },
  {
    id: 'ch_blood_4', title: '了结',
    text: '那个少年回来了，已不再年少。{npc}的修为已在你之上，周身没有一丝杀气，只有一种沉静到可怕的从容。他找到你的时候，你正在闭关。他没有破关，而是在洞府外坐了七天，等你出来：「三代人的事，今天该有个结果了。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 2, tier: 'major',
    choices: [
      c('出关，接他这一战', [
        o(1, '这是你此生打过最难的一场。',
          [fight('npc', 3, 'boss', [npc('kill'), rep('fame', 20), ins(15), demon(6), loot('rare', 2, 2), hist('{name}斩落三代仇家的天骄，一段血债至此方休。')],
            [inj(60), ls(-0.6), found(-4), demon(10)], { title: '了结', lethal: true })]),
      ], { hint: '生死之战' }),
      c('出关，跪在他面前', [
        o(2, '他看着你跪下，看了很久。「我练了两百年剑，就为了这一刻。可这一刻来了，我才发现我不想要。」他收剑而去，背影里竟有几分萧索。',
          [karma(12), demon(-12), mood(-6), rep('fame', -8), rel({ grudge: -80 })]),
        o(1, '「起来。你跪的不是我。」他取出一块灵牌放在你面前，「跪他。」你对着那块灵牌磕了三个头，三代的仇，就这样散了。',
          [karma(15), demon(-15), mood(5), rel({ grudge: -100, favor: 10 }), hist('{name}于仇家灵前叩首，三代宿怨一笔勾销。')]),
      ]),
      c('不出关，以大阵困住他', [
        o(2, '大阵困了他三年。三年后阵破，他却没有动手：「你宁可躲三年，也不肯出来见我。」他摇摇头，「这样的人，不配我拔剑。」',
          [days(180), ls(-0.8), mood(-10), rep('fame', -10), rel({ grudge: -40 })]),
        o(1, '他只用了七天就破了阵。', [fight('npc', 3, 'boss', [npc('kill'), rep('fame', 10)], [inj(60), ls(-0.6), found(-4)], { lethal: true, title: '了结' })]),
      ], { hint: '未必困得住' }),
    ],
  },
];

// ───────────────────────── 四、收留魔修 ─────────────────────────
const DEMON: EventDef[] = [
  {
    id: 'ch_demon_1', title: '黑衣客',
    text: '夜深时有人叩响了你的门。门外是个黑衣男子，肩头插着一支刻满符文的正道法箭，身上的魔气浓得化不开，眼神却意外地清醒：「他们追了我三千里。我没杀过无辜之人——你信也好不信也罢，求你让我躲一夜。」远处已能看见搜山的灵光。',
    when: ['travel', 'explore', 'city'], cond: { realmMin: 5 }, w: 2, once: true,
    npc: 'new', npcRealmOff: 0,
    choices: [
      c('让他进来，替他遮掩气息', [
        o(3, '搜山的正道弟子在门外盘问了你一炷香，终究没看出破绽。天亮时，{npc}已为你劈好了柴、挑满了水，才拱手告辞：「这份情，我记着。」',
          [rep('demonic', 3), rep('righteous', -2), rel({ favor: 40, trust: 30, debt: 40 }), flag('ch_demon_hid'), later('ch_demon_2', 3, 8)]),
        o(1, '他伤得太重，走不了了。你只得留他养伤，整整一个月，心里一直悬着。',
          [days(30), rep('demonic', 3), rep('righteous', -2), rel({ favor: 50, trust: 40, debt: 50 }), flag('ch_demon_hid'), later('ch_demon_2', 3, 8)]),
      ]),
      c('把他交给追兵', [
        o(2, '正道弟子对你连声称谢，押着他走了。他回头看你的那一眼，没有恨，只有疲倦。',
          [rep('righteous', 6), loot('pill'), rel({ grudge: 30 }), mood(-3)]),
        o(1, '追兵首领当场斩了他，又赏了你一袋灵石。你看着地上那滩血，不知该不该收。',
          [npc('kill'), rep('righteous', 6), ls(0.3), mood(-5)]),
      ]),
      c('「魔修的话不可信。」亲手拿下他', [
        o(1, '他苦笑一声，拼着最后的力气出手。',
          [fight('npc', -1, 'elite', [npc('kill'), rep('righteous', 8), loot('human'), karma(1)], [inj(25), rep('righteous', 2)], { title: '魔修' })]),
      ]),
      c('关门，当作没看见', [
        o(1, '门外的脚步声远了，又近了，又远了。后半夜，你听见山里传来一声闷响，之后便再无声息。',
          [mood(-4)]),
      ]),
    ],
  },
  {
    id: 'ch_demon_2', title: '心魔难驯',
    text: '{npc}在你附近的山里搭了个草庐，说要做个寻常散修，从头再来。这几年他种药、打猎，偶尔给你送些山货。可最近你察觉到不对：他眼底的血色越来越深，山里的野兽少了很多。他来找你时，双手在发抖：「我压不住了。功法反噬，要么吸人精血，要么死。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0,
    choices: [
      c('耗费修为，助他逆转功法', [
        o(3, '你陪他闭关了半年，以自身灵力一遍遍冲刷他的经脉。出关那天他吐出一口黑血，眼底的红终于褪了。他跪下给你磕头，你扶住了他。',
          [days(150), xp(-200), npc('boost'), karma(8), rel({ favor: 30, trust: 40 }), flag('ch_demon_reformed'), later('ch_demon_3a', 10, 30)]),
        o(1, '逆转功法是逆天之事。你们都差点走火入魔，最后总算稳住了，只是你的道基也被魔气侵蚀了些许。',
          [days(150), xp(-200), found(-3), demon(10), karma(8), rel({ favor: 40, trust: 40 }), flag('ch_demon_reformed'), later('ch_demon_3a', 10, 30)]),
      ]),
      c('给他一些丹药，让他自己挺过去', [
        o(2, '他接过丹药，勉强笑了笑：「够了，谢谢你。」你目送他回了山里，心里却没有底。',
          [ls(-0.2), rel({ favor: 10 }), later('ch_demon_3b', 5, 15)]),
        o(1, '丹药压住了反噬。他说他找到了一门佛门心法，要去西边的寺里试试。',
          [ls(-0.2), rel({ favor: 15 }), later('ch_demon_3a', 10, 30)]),
      ]),
      c('「既然如此，我送你一程。」', [
        o(1, '他没有反抗，只是闭上了眼睛：「也好。死在你手里，总比变成那种东西强。」',
          [npc('kill'), rep('righteous', 5), mood(-15), demon(6), karma(2)]),
      ]),
    ],
  },
  {
    id: 'ch_demon_3a', title: '执法堂来人',
    text: '三名正道执法使找上门来，为首者冷声道：「我们查到，当年那名魔修曾藏身于此，如今就在附近隐居。窝藏魔修，按律同罪。」你知道{npc}这些年再没害过人，可执法使不会听这些。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0,
    choices: [
      c('以名誉担保：他已改过自新', [
        o(2, '你拿出这些年他行医救人的证据。执法使将信将疑，最终留下一句「若他再犯，你同罪」便走了。{npc}知道后，在你门前站了很久。',
          [rep('righteous', -3), sectRel(-10), rel({ favor: 30, trust: 40 }), flag('ch_demon_vouched'), later('ch_demon_4', 50, 150)]),
        o(1, '执法使不信，你只得出手把人赶走。从此你在正道的名声，打了个折扣。',
          [fight('human', 1, 'elite', [rep('righteous', -8), rep('demonic', 4), sectRel(-20), rel({ favor: 40, trust: 40 }), flag('ch_demon_vouched'), later('ch_demon_4', 50, 150)], [inj(30), rep('righteous', -5), later('ch_demon_4', 50, 150)], { n: 3, title: '执法使' })]),
      ], { hint: '正道声望受损' }),
      c('说出他的下落', [
        o(1, '执法使走了。第二天，山里升起了一道黑烟。几个月后你收到一封没有署名的信，只有一句：「我不怪你。」',
          [rep('righteous', 8), sectRel(5), mood(-12), demon(6), rel({ favor: -20, trust: -60, grudge: 20 }), later('ch_demon_4', 50, 150)]),
      ]),
      c('连夜送他远走他乡', [
        o(1, '你替他引开追兵，他往西逃去，消失在茫茫大漠里。执法使在你这儿扑了个空，记了你一笔。',
          [days(20), rep('righteous', -4), sectRel(-8), rel({ favor: 30, trust: 30 }), later('ch_demon_4', 50, 150)]),
      ]),
    ],
  },
  {
    id: 'ch_demon_3b', title: '血洗村落',
    text: '消息传来时你正在打坐：山下一个村子一夜之间死了十几口人，个个精血被吸干。现场残留的魔气，你再熟悉不过——是{npc}。正道各宗已经放出话来，要追查当年是谁收留了这个魔头。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1,
    choices: [
      c('亲手清理门户', [
        o(1, '你在血泊里找到了他。他已经认不出你了。',
          [fight('npc', 1, 'elite', [npc('kill'), rep('righteous', 6), karma(3), mood(-10), hist('{name}亲手诛杀昔年收留的魔修，以谢天下。')], [inj(40), rep('righteous', -5), later('ch_demon_4', 50, 150)], { title: '入魔者', lethal: true })]),
      ], { hint: '他已彻底入魔' }),
      c('替他遮掩，嫁祸给山中妖兽', [
        o(2, '你布置得天衣无缝。可你知道，村里那十几座新坟，有一半算在你头上。',
          [karma(-12), demon(10), rep('demonic', 6), rel({ favor: 20 }), flag('ch_demon_covered'), later('ch_demon_4', 50, 150)]),
        o(1, '你的伪装被正道识破了。', [karma(-12), rep('righteous', -15), rep('demonic', 8), sectRel(-25), flag('ch_demon_covered'), later('ch_demon_4', 50, 150)]),
      ]),
      c('向正道坦白，并协助追捕', [
        o(1, '你主动认了收留之过。正道诸宗念你坦诚，罚你赔偿死者家属、出力追捕。数月后他被围杀，临死前喊的是你的名字。',
          [ls(-0.5), rep('righteous', 3), sectRel(5), npc('kill'), mood(-15), demon(5), karma(4)]),
      ]),
    ],
  },
  {
    id: 'ch_demon_4', title: '魔劫',
    text: '有消息说西边出了一位奇人：魔功盖世，却只杀恶人，正魔两道都拿他没办法。也有消息说，西边出了一位魔头，一夜屠尽三座城。不管哪个是真的，那人都托人给你带了一句话：「{npc}，求见故人。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 3, tier: 'major',
    choices: [
      c('（曾为他担保或助他逆转功法）赴约', [
        o(3, '他已是一方宗师，身边跟着一群被正道唾弃、却被他收留的弃徒。「你当年救我的法子，我用来救了他们。」他送你一卷自己写的功法，「这是魔功，也不是魔功。看你怎么用。」',
          [tech(), ins(20), rep('righteous', 4), rep('demonic', 4), karma(10), rel({ favor: 30, trust: 30 }), hist('昔年被{name}收留的魔修，开宗立派，以魔功度人。')]),
        o(1, '他请你做他新立宗门的客卿。正道那边，你的名字会多一层阴影；可这边，你多了一座靠山。',
          [loot('rare', 2, 2), rep('demonic', 10), rep('righteous', -6), sectRel(-10), rel({ favor: 30, trust: 40 })]),
      ], { req: { flag: 'ch_demon_vouched' } }),
      c('（曾助他逆转功法）赴约，看看他这些年过得如何', [
        o(1, '他的魔气淡得几乎察觉不到，眉宇间满是平和。「我出家了。」他笑道，递给你一串念珠，「每一颗，都是我这些年救下的一条命。有一半，算你的。」',
          [karma(12), demon(-15), mood(15), life(30), ins(10)]),
      ], { req: { flag: 'ch_demon_reformed' } }),
      c('赴约，但暗中通知正道埋伏', [
        o(2, '他早就料到了。正道的伏兵还没合围，他已在你面前现身：「我以为至少你不会。」',
          [fight('npc', 3, 'boss', [npc('kill'), rep('righteous', 15), loot('rare', 2, 3), mood(-10), hist('{name}设伏诛杀西域魔头。')], [inj(60), found(-3), rep('righteous', 5), rel({ grudge: 50 })], { title: '魔头', lethal: true })]),
        o(1, '他死了，死在正道的围杀里。你拿到了赏赐，也背上了一个出卖故人的名声。',
          [npc('kill'), rep('righteous', 12), rep('fame', -6), ls(1), demon(12), karma(-6)]),
      ], { hint: '正魔之间' }),
      c('（曾替他遮掩血案）你知道他是什么，赴约', [
        o(1, '他已是真正的魔头。他请你做他的左膀右臂：「我们手上沾的是同一种血。」',
          [rep('demonic', 15), rep('righteous', -15), karma(-10), demon(10), loot('rare', 2, 3), flag('ch_demon_ally')]),
        o(1, '你拒绝了他。他笑了：「你以为你还能回头？」', [fight('npc', 3, 'boss', [npc('kill'), rep('righteous', 10), karma(5)], [inj(60), found(-4), demon(10)], { lethal: true, title: '魔头' })]),
      ], { req: { flag: 'ch_demon_covered' } }),
      c('不赴约', [
        o(1, '你烧了那封信。故人也好，魔头也罢，都与你无关了。只是那一夜，你梦见了当年那个肩插法箭、叩门求救的人。',
          [mood(-5), demon(3)]),
      ]),
    ],
  },
];

// ───────────────────────── 五、古墓封印 ─────────────────────────
const SEAL: EventDef[] = [
  {
    id: 'ch_seal_1', title: '九链棺',
    text: '古墓最深处，一口黑石棺被九条刻满符文的铁链悬在半空，棺下堆着厚厚一层前人的骸骨。你走近时，棺中竟传来一个温和的声音：「后生，这些链子锁了我三千年。帮我斩断一根，棺中陪葬任你取用。」石棺缝隙里，隐隐透出珠光宝气。',
    when: ['explore'], cond: { realmMin: 5, regionTypes: ['tomb', 'ruin', 'forbidden'] }, w: 2, once: true, art: 'scene_ruin',
    choices: [
      c('斩断铁链，打开石棺', [
        o(3, '铁链应声而断，石棺里滚出成堆的古宝。一缕黑烟从你身边掠过，消失在墓道深处，留下一声满足的叹息：「多谢了。」',
          [loot('legacy'), loot('rare', 1, 2), karma(-5), flag('ch_seal_broken'), later('ch_seal_2', 3, 10)]),
        o(1, '链断的一刻，一股阴寒之气钻入你的经脉。你拼命逼出了大半，却总觉得有什么东西留下了。',
          [loot('legacy'), demon(10), inj(15), karma(-5), flag('ch_seal_broken'), flag('ch_seal_marked'), later('ch_seal_2', 3, 10)]),
      ], { hint: '棺中之物来历不明' }),
      c('取出阵旗，加固封印', [
        o(3, '你花了七天七夜修补残阵。棺中的声音从温和变成哀求，又从哀求变成咒骂，最后归于沉寂。前人骸骨里，你找到了一卷记载封印之法的残简。',
          [days(7), ls(-0.2), karma(6), ins(10), tech({ kind: 'aux' })]),
        o(1, '封印加固到一半，石棺剧烈震动，一道黑气冲你而来。', [fight('ghost', 1, 'elite', [karma(6), loot('core'), ins(8)], [inj(30), demon(8)], { title: '棺中怨念' })]),
      ]),
      c('只取骸骨堆中的遗物，不碰石棺', [
        o(1, '前人留下的东西不多，但都是实打实的。你离开时，棺中的声音轻笑：「你会回来的。」',
          [loot('human', 2), mood(-2)]),
      ]),
    ],
  },
  {
    id: 'ch_seal_2', title: '黑疫',
    text: '你听到了一个让人脊背发凉的消息：当年那座古墓周围的几座城镇，近年来暴发了一种怪疫。患者先是皮肤出现锁链状的黑纹，继而神智癫狂、精血枯竭。当地人说，夜里能听见地底有人在笑。',
    when: ['karma'], w: 1,
    choices: [
      c('回去查看，设法根治', [
        o(2, '你在疫区奔走数月，以灵力配合丹药，救下了不少人。病根却在地底深处，你隐约感到它在等你。',
          [days(90), ls(-0.4), karma(8), rep('fame', 5), rep('righteous', 4), flag('ch_seal_healer'), later('ch_seal_3', 2, 6)]),
        o(1, '你刚踏进疫区，黑纹便爬上了你的手腕。你强行压住，仍坚持救人。',
          [days(90), inj(20), demon(6), karma(8), rep('fame', 5), flag('ch_seal_healer'), later('ch_seal_3', 2, 6)]),
      ]),
      c('炼制压制疫病的丹药，高价出售', [
        o(1, '你的丹药治标不治本，却卖得极好。灵石滚滚而来，疫区的哭声也越来越响。',
          [ls(1.2), karma(-10), rep('fame', -3), demon(5), flag('ch_seal_profit'), later('ch_seal_3', 8, 20)]),
      ]),
      c('与我无关，置之不理', [
        o(1, '你没有回去。之后几年，那几座城镇陆续成了死城。',
          [karma(-6), mood(-6), later('ch_seal_3', 15, 40)]),
      ]),
    ],
  },
  {
    id: 'ch_seal_3', title: '锁链之主',
    text: '它终于来了。一个身形模糊的黑影立在你面前，身上缠着九条断裂的锁链虚影，声音还是那样温和：「多亏你，我吃饱了。现在，我们来谈谈报酬——或者你也可以试试，把我重新关回去。」它的气息，比当年在棺中强了不知多少倍。',
    when: ['karma'], w: 1, tier: 'major',
    choices: [
      c('拼死一战，了结此祸', [
        o(1, '这是你亲手放出来的东西，也该由你亲手收回去。',
          [fight('ghost', 3, 'boss', [loot('boss'), karma(15), rep('fame', 15), rep('righteous', 8), demon(-8), hist('{name}斩灭古墓中走出的锁链之主，黑疫自此平息。')],
            [inj(60), found(-4), demon(12), life(-20)], { title: '锁链之主', lethal: true })]),
      ], { hint: '它已非昔日可比' }),
      c('（曾救治疫区）以疫区百姓的愿力为引，重铸封印', [
        o(2, '那些被你救下的人，在城中点起了万盏灯火。愿力汇成锁链，将它一寸寸拖回地底。它最后看你的眼神，第一次有了恐惧。',
          [days(30), karma(20), rep('fame', 12), rep('righteous', 8), law('karma', 3), hist('{name}借万民愿力，重封古墓邪物。')]),
        o(1, '封印成了，你却被反噬，折了数十年寿元。', [days(30), karma(20), rep('fame', 12), life(-40), inj(30)]),
      ], { req: { flag: 'ch_seal_healer' } }),
      c('与它做个交易', [
        o(2, '「聪明。」它递给你一枚漆黑的珠子，「拿着它，我替你挡一次死劫。作为交换——让我在你的影子里住一阵。」',
          [loot('rare', 2, 3), demon(15), karma(-12), rep('demonic', 6), flag('ch_seal_pact'), later('ch_seal_4', 80, 200)]),
        o(1, '它给了你一卷禁术，然后大笑着离去，去往了更远的地方。之后数年，各地都在传某处又起了黑疫。',
          [tech({ kind: 'forbidden' }), karma(-15), demon(10), flag('ch_seal_pact'), later('ch_seal_4', 80, 200)]),
      ], { hint: '与邪物交易' }),
      c('布阵自保，等它离去', [
        o(1, '它在你阵外绕了三圈，嗤笑一声走了。从那以后，各地陆续传来怪疫的消息，你知道它去了哪里。',
          [ls(-0.3), karma(-8), mood(-10), later('ch_seal_4', 80, 200)]),
      ]),
    ],
  },
  {
    id: 'ch_seal_4', title: '影中客',
    text: '一个寻常的夜晚，你的影子忽然自己动了一下。那个温和的声音在你识海里响起：「好久不见。这些年我走了很多地方，也吃了很多东西。现在我饿得够了，想换一副更好的躯壳——你的就很好。」',
    when: ['karma'], w: 1, tier: 'major',
    choices: [
      c('斩己身之影', [
        o(2, '你以剑割开了自己的影子。剧痛之下，一道黑影惨叫着被你从神魂里剥离、斩碎。',
          [inj(50), demon(-15), found(-2), karma(10), hist('{name}斩影灭魔，锁链之主就此形神俱灭。')], { heart: 0.03 }),
        o(1, '你斩得不够彻底，它带着你的一缕神魂逃走了。你的修行之路，从此多了一道看不见的缺口。',
          [inj(40), found(-5), attr('soul', -3), demon(5)]),
      ], { hint: '剥离神魂，痛彻骨髓' }),
      c('以心魔之誓压制它', [
        o(2, '你守住了本心。它在你的识海里挣扎了七七四十九天，最终被你炼化成了一缕精纯的魂力。',
          [days(49), attr('soul', 3), demon(-10), ins(15)], { heart: 0.04 }),
        o(1, '你没守住。有那么几天，你看着镜子里的自己，分不清那是谁在笑。',
          [days(49), demon(25), mood(-20), karma(-10)], { heart: -0.03 }),
      ]),
      c('（立过契约）「你答应过替我挡一次死劫。」', [
        o(1, '它沉默了。契约是天道见证的，它违背不了。「……算你狠。」它从你的影子里离去，留下了它这些年吞噬所得的一部分精华。',
          [xp(400), loot('rare', 1, 3), demon(8), rep('demonic', 4)]),
      ], { req: { flag: 'ch_seal_pact' } }),
    ],
  },
];

// ───────────────────────── 六、八拜之交 ─────────────────────────
const SWORN: EventDef[] = [
  {
    id: 'ch_bro_1', title: '萍水兄弟',
    text: '一场混战之后，你和一个素不相识的散修靠在同一块石头上喘气。他叫{npc}，刚才为你挡了一刀，你也替他挡了一掌。他擦了擦嘴角的血，掏出一只酒葫芦递给你，咧嘴一笑：「打得痛快！你我这般投缘，不如就地结拜，以后有福同享、有难同当，如何？」',
    when: ['travel', 'city'], cond: { realmMin: 4 }, w: 2, once: true,
    npc: 'new', npcRealmOff: 0,
    choices: [
      c('撮土为香，结为异姓兄弟', [
        o(4, '你们朝着天地磕了八个头，喝光了那一葫芦酒。他拍着你的肩：「从今往后，你的事就是我的事！」',
          [mood(12), rel({ favor: 50, trust: 40 }), flag('ch_bro_sworn'), hist('{name}与散修{npc}撮土为香，结为异姓兄弟。'), later('ch_bro_2', 2, 6)]),
      ]),
      c('「结拜就不必了，交个朋友。」', [
        o(3, '他有些失望，但还是大笑着和你碰了碰葫芦：「行！朋友也是缘分。」',
          [mood(6), rel({ favor: 25, trust: 15 }), later('ch_bro_2', 3, 8)]),
        o(1, '他嘟囔了一句「不爽快」，却还是把葫芦塞给了你。',
          [rel({ favor: 15 }), mood(-2), later('ch_bro_2', 3, 8)]),
      ]),
      c('婉拒，各走各路', [
        o(1, '萍水相逢，何必多结因果。你道了声谢，起身走了。他在身后喊：「下回见了，记得请我喝酒！」',
          [mood(-2), rel({ favor: 5 })]),
      ]),
    ],
  },
  {
    id: 'ch_bro_2', title: '藏宝图',
    text: '{npc}风尘仆仆地找到你，神秘兮兮地展开一张兽皮：「好兄弟，我从一个将死的老修士那儿弄来一张图，标的是一处上古洞府。我一个人啃不下来——你我二人联手，所得五五分账！」图上的灵脉走向，看着倒不像假的。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0, art: 'scene_cave',
    choices: [
      c('同去探宝', [
        o(3, '洞府的守护傀儡比想象中难缠，你们配合着拆了它。分宝时他把最好的那件推给了你：「你出力多。」',
          [days(15), fight('golem', 1, 'elite', [loot('treasure', 2, 1), loot('manual'), rel({ favor: 20, trust: 20 }), later('ch_bro_3', 10, 30)], [inj(25), loot('treasure'), rel({ favor: 15, trust: 15 }), later('ch_bro_3', 10, 30)], { title: '洞府傀儡' })]),
        o(1, '洞府早被人搬空了，只剩一些边角料。他懊恼地挠头，你倒觉得这一趟走得挺开心。',
          [days(15), loot('ore', 2), mood(6), rel({ favor: 15, trust: 15 }), later('ch_bro_3', 10, 30)]),
      ]),
      c('同去，但分宝时偷偷多拿一份', [
        o(2, '他好像没发现。可之后几次见面，他话少了很多。',
          [days(15), loot('treasure', 2, 1), loot('rare'), karma(-4), rel({ trust: -25 }), flag('ch_bro_greedy'), later('ch_bro_3', 10, 30)]),
        o(1, '他发现了，却什么都没说，只是把自己那份也推给了你：「兄弟要，拿去便是。」你脸上火辣辣的。',
          [days(15), loot('treasure', 2, 1), loot('rare'), mood(-8), rel({ favor: -10, trust: -30 }), flag('ch_bro_greedy'), later('ch_bro_3', 10, 30)]),
      ]),
      c('「我出灵石，你出力，收获归你。」', [
        o(1, '他感动得眼圈发红：「你这是变着法子接济我。」后来他得了些好东西，送来最好的一样，你推不掉。',
          [ls(-0.4), loot('treasure', 1, 1), karma(3), rel({ favor: 30, trust: 25, debt: 30 }), later('ch_bro_3', 10, 30)]),
      ]),
    ],
  },
  {
    id: 'ch_bro_3', title: '断后',
    text: '你与{npc}一同被困在一头远古凶兽的巢穴里。出口只有一条窄道，凶兽已经醒了。{npc}看了看你，又看了看那条窄道，喉结滚动了一下：「得有一个人留下来拖住它。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0, art: 'scene_cave',
    choices: [
      c('「你走。」留下断后', [
        o(1, '你推了他一把，转身迎上那头凶兽。',
          [fight('dragon', 2, 'boss', [loot('beast', 2, 2), rep('fame', 8), rel({ favor: 40, trust: 50, debt: 60 }), flag('ch_bro_lifedebt'), later('ch_bro_4', 50, 150)],
            [inj(55), found(-2), rel({ favor: 40, trust: 50, debt: 60 }), flag('ch_bro_lifedebt'), later('ch_bro_4', 50, 150)], { title: '远古凶兽', lethal: true })]),
      ], { hint: '九死一生' }),
      c('「你修为比我高，你断后。」', [
        o(2, '他二话不说，把你推进了窄道。你逃出去后在洞口等了三天三夜，他终于爬了出来，浑身是血，还冲你笑。',
          [days(3), mood(-5), rel({ favor: 10, debt: -50 }), later('ch_bro_4', 50, 150)]),
        o(1, '他转身迎向凶兽。你逃出去，等了七天七夜，等来的只有一声震彻山谷的哀鸣。',
          [days(7), npc('kill'), mood(-25), demon(12), hist('散修{npc}为义弟{name}断后，殁于凶兽巢穴。')]),
        o(1, '他点头说好，可你一转身，他已经抢先钻进了窄道，还顺手触发了洞口的落石。',
          [fight('dragon', 2, 'boss', [loot('beast', 2, 2), rel({ favor: -80, trust: -100, grudge: 80 }), flag('ch_bro_betrayed'), later('ch_bro_4', 50, 150)], [inj(55), found(-3), rel({ favor: -80, grudge: 80 }), flag('ch_bro_betrayed'), later('ch_bro_4', 50, 150)], { title: '远古凶兽', lethal: true })]),
      ], { hint: '把命交给别人' }),
      c('「一起拼！」', [
        o(1, '两人背靠着背，一个攻上，一个攻下。',
          [fight('dragon', 1, 'boss', [loot('beast', 2, 2), rep('fame', 6), rel({ favor: 25, trust: 30 }), later('ch_bro_4', 50, 150)], [inj(45), rel({ favor: 20, trust: 20 }), later('ch_bro_4', 50, 150)], { title: '远古凶兽', lethal: true })]),
      ], { hint: '凶兽强横' }),
    ],
  },
  {
    id: 'ch_bro_4', title: '鸿门宴',
    text: '多年未见的{npc}忽然来信，说他在一处城里置了宅子，备好了酒菜，请你务必赏光。你赴约时发现宅中空无一人，只有他独自坐在主位上，酒已经倒好了。他举杯的手很稳，眼睛却始终没有看你。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1, art: 'scene_city',
    choices: [
      c('坐下，举杯', [
        o(2, '酒到唇边，他忽然打翻了你的杯子：「有毒！」屏风后杀出数名黑衣人。他拔刀挡在你身前：「他们拿我的妻儿逼我……可你当年替我断后，我做不到！」',
          [fight('human', 2, 'elite', [loot('human', 2), rel({ favor: 30, trust: 30 }), mood(5), hist('{npc}临阵反水，与义兄{name}共抗强敌。')], [inj(40), rel({ favor: 30 })], { n: 3, title: '伏兵' })], { favor: 0.4 }),
        o(2, '你喝下了那杯酒，经脉立刻像被冻住一般。他终于抬起头：「对不住。他们给的太多了。」',
          [inj(30), fight('npc', 1, 'boss', [npc('kill'), demon(10), mood(-20), loot('rare', 1, 2)], [inj(50), ls(-0.8), found(-3)], { title: '背信', lethal: true })], { favor: -0.3 }),
      ], { hint: '人心难测' }),
      c('（他曾背弃你）掀了桌子：「这一次，你骗不了我。」', [
        o(1, '他脸色一白，随即狞笑：「那就别怪我了。」屏风后伏兵尽出。',
          [fight('npc', 2, 'boss', [npc('kill'), loot('rare', 1, 2), rep('fame', 8), demon(-5), hist('{name}手刃昔日背弃自己的结义兄弟。')], [inj(50), ls(-0.6)], { title: '旧账', lethal: true })]),
      ], { req: { flag: 'ch_bro_betrayed' } }),
      c('（你曾为他断后）直接问他：「是谁逼你？」', [
        o(1, '他手里的杯子碎了。沉默许久，他跪了下来，说出了一切。你们一起杀进了那个逼他就范的魔门分舵，救出了他的家人。',
          [fight('human', 2, 'elite', [loot('human', 3), rep('righteous', 6), rep('fame', 6), karma(6), rel({ favor: 40, trust: 50 }), hist('{name}与结义兄弟{npc}联手踏平魔门分舵。')], [inj(45), rel({ favor: 30, trust: 40 })], { n: 3, title: '魔门分舵' })]),
      ], { req: { flag: 'ch_bro_lifedebt' } }),
      c('察觉不对，转身离去', [
        o(2, '你走出宅门时，听见身后传来一声长叹。后来你听说，他因为没能把你留下，被人灭了满门。',
          [npc('kill'), mood(-15), demon(6), karma(-2)]),
        o(1, '他没有拦你。你走出很远，回头看了一眼，那座宅子已经燃起了大火。',
          [mood(-10), rel({ favor: -10 })]),
      ]),
    ],
  },
];

// ───────────────────────── 七、驱妖之村 ─────────────────────────
const VILLAGE: EventDef[] = [
  {
    id: 'ch_village_1', title: '狼灾',
    text: '山脚下的小村子已经被一头成了气候的狼妖祸害了大半年，牲口死尽，又开始叼走孩子。村长领着全村老小跪在路边拦住了你，捧着一只粗瓷碗，碗里是全村凑出来的碎银和几块成色很差的灵石：「仙长，求您救救我们……」',
    when: ['travel', 'explore'], cond: { realmMin: 4, realmMax: 8 }, w: 2, once: true, art: 'scene_village',
    choices: [
      c('分文不取，替他们斩妖', [
        o(1, '狼妖藏在后山的乱坟岗里。',
          [fight('wolf', 1, 'boss', [karma(8), rep('fame', 3), mood(10), loot('beast'), flag('ch_village_free'), hist('{name}为山下小村斩杀狼妖，分文未取。'), later('ch_village_2', 20, 40)],
            [inj(25), flag('ch_village_free'), later('ch_village_2', 20, 40)], { title: '狼妖' })]),
      ]),
      c('收下供奉，替他们斩妖', [
        o(1, '收钱办事，天经地义。村民们反倒更安心了些。',
          [fight('wolf', 1, 'boss', [ls(0.05), karma(4), rep('fame', 2), loot('beast'), flag('ch_village_paid'), later('ch_village_2', 20, 40)],
            [inj(25), later('ch_village_2', 20, 40)], { title: '狼妖' })]),
      ]),
      c('斩妖可以——此后全村年年向我进贡', [
        o(1, '村长的脸白了，可他没得选。你斩了狼妖，也在村口立了一块碑，写明了每年的贡额。',
          [fight('wolf', 1, 'boss', [ls(0.2), karma(-4), rep('demonic', 2), loot('beast'), flag('ch_village_tyrant'), later('ch_village_2t', 10, 20)],
            [inj(25), rep('fame', -3)], { title: '狼妖' })]),
      ]),
      c('凡人的事，与修士无关', [
        o(1, '你绕开了跪着的人群。几年后路过时，那个村子已经没有人烟了。',
          [karma(-4), mood(-6)]),
      ]),
    ],
  },
  {
    id: 'ch_village_2', title: '仙长祠',
    text: '多年后你故地重游，几乎认不出来了：当年那个破败的小村子已经变成了一座热闹的镇子，镇口立着一座小祠，祠里供着一尊泥塑，眉眼粗糙，倒有几分像你。香火很旺，供桌上摆满了瓜果。几个孩童在祠前玩耍，嘴里唱着一首关于「仙长斩狼」的童谣。',
    when: ['karma'], w: 1, art: 'scene_village',
    choices: [
      c('在祠前站一会儿，悄悄离开', [
        o(3, '没有人认出你。你看着那些红扑扑的脸，觉得这些年修行路上的苦，好像也没那么苦了。',
          [mood(15), demon(-8), karma(3), later('ch_village_3', 80, 160)]),
        o(1, '离开时，一个卖糖人的老者忽然拉住你：「仙长，是您吧？我就是当年那个差点被叼走的娃。」他硬塞给你一包家传的药草。',
          [mood(15), loot('herb', 2), karma(3), later('ch_village_3', 80, 160)]),
      ]),
      c('在镇外布下护镇大阵', [
        o(1, '你花了一个月，在镇子四周埋下阵基。镇民们不知道，只是从那以后，再也没有妖兽敢靠近这里。',
          [days(30), ls(-0.3), karma(8), flag('ch_village_ward'), later('ch_village_3', 80, 160)]),
      ]),
      c('寻访镇中有灵根的孩子，传他们入门之法', [
        o(2, '你找到了三个灵根不错的孩子，教了他们一套入门心法。其中一个眼睛特别亮，让你想起了自己小时候。',
          [days(20), karma(5), rep('fame', 3), flag('ch_village_teach'), later('ch_village_3', 80, 160)]),
        o(1, '孩子们资质平平，你教了半个月，心里有些失望。可镇民们感激涕零，又为你多立了一块碑。',
          [days(15), mood(-3), rep('fame', 4), later('ch_village_3', 80, 160)]),
      ]),
      c('现身受拜，索取香火愿力', [
        o(1, '镇民们惊喜地跪了一地。香火愿力缠上了你的道心——舒服，却也沉。',
          [attr('luck', 1), rep('fame', 5), demon(4), flag('ch_village_god'), later('ch_village_3', 80, 160)]),
      ]),
    ],
  },
  {
    id: 'ch_village_2t', title: '贡碑',
    text: '你派去收贡的人回来说，那个村子今年交不上了。村里的壮丁这些年为了凑贡，大多去了矿上，死了不少。新任村长托人带来一封信，字写得歪歪扭扭：「仙长，求您减一减。」',
    when: ['karma'], w: 1, art: 'scene_village',
    choices: [
      c('砸了那块贡碑，从此免贡', [
        o(1, '你亲自去砸了碑。村民们不知道该恨你还是谢你，只是默默地看着。那天之后，村口多了一块新碑，上面什么字都没写。',
          [karma(6), mood(-4), demon(-5), later('ch_village_2', 30, 60)]),
      ]),
      c('减半，但照收', [
        o(1, '村长千恩万谢。你知道这是饮鸩止渴，但你需要那些灵石。',
          [ls(0.1), karma(-3), later('ch_village_ruin', 20, 40)]),
      ]),
      c('照收不误，再加一成', [
        o(1, '规矩就是规矩。你的手下回来时，带回了灵石，也带回了几个村民的咒骂。',
          [ls(0.3), karma(-10), demon(6), rep('demonic', 3), later('ch_village_ruin', 15, 30)]),
      ]),
    ],
  },
  {
    id: 'ch_village_ruin', title: '空村',
    text: '你再一次路过那里，看到的只有废墟。村民们说不清是哪一年开始逃的：先是交不起贡的人家连夜走了，然后是年轻人，最后是一场兽潮，把剩下的老弱也卷走了。村口那块贡碑还立着，碑上不知被谁用刀刻满了你的名字，每一个都划了叉。',
    when: ['karma'], w: 1, art: 'scene_ruin',
    choices: [
      c('在废墟上立一座祠，为亡者超度', [
        o(1, '你在这里待了七七四十九天，念了四十九遍往生咒。走的时候，心里那块石头轻了一些，却没有完全放下。',
          [days(49), karma(8), demon(-6), mood(-6)]),
      ]),
      c('找到逃散的村民，赔偿他们', [
        o(2, '你找到了十几户人家，挨家挨户把这些年收的贡还了回去。有人收了，有人当着你的面把灵石扔进了河里。',
          [ls(-0.6), karma(10), mood(-4), rep('fame', 2)]),
        o(1, '他们大多已经死了，活下来的人看见你，只会发抖。',
          [ls(-0.3), karma(4), mood(-12), demon(5)]),
      ]),
      c('一把火烧了贡碑，转身离去', [
        o(1, '火光里，你好像听到了很多人在哭。那块碑烧不化，在废墟里黑黢黢地立着，像一个永远不会结痂的伤疤。',
          [demon(10), mood(-10), karma(-3)]),
      ]),
    ],
  },
  {
    id: 'ch_village_3', title: '香火百年',
    text: '一年冬天，你忽然感到一缕暖意自冥冥中落在身上，心境为之一清。循着那缕因果望去——当年的小镇已经成了一座大城，城中有一座香火鼎盛的仙长庙，庙前石碑上记着「仙长斩狼」的故事，已经被一代代人讲成了神话。',
    when: ['karma'], w: 1, art: 'scene_city',
    choices: [
      c('（曾布护镇大阵）回城看看', [
        o(1, '城主告诉你，三十年前一场兽潮席卷了方圆千里，唯独这座城安然无恙——护城的老阵法一夜间亮了起来。城中百姓都说，那是仙长显灵。',
          [karma(10), rep('fame', 10), demon(-10), attr('luck', 2), mood(20), hist('{name}昔年所布古阵，于兽潮中护住一城百姓。')]),
      ], { req: { flag: 'ch_village_ward' } }),
      c('（曾传孩童心法）城中有人来寻你', [
        o(1, '来的是一位白发苍苍的筑基修士，带着一群弟子：「师祖在上。当年您传的那套心法，我们城里已经传了五代了。」他们请你去城中讲道，你讲了三天，自己也有所悟。',
          [days(3), ins(20), rep('fame', 8), karma(6), mood(15)]),
      ], { req: { flag: 'ch_village_teach' } }),
      c('静静承受这份香火', [
        o(3, '你没有回去。那缕暖意时断时续地陪了你很多年，每当心魔滋生，便有一缕淡淡的香火气息将它压下。',
          [demon(-12), karma(5), mood(10)]),
        o(1, '香火愿力太重，你有些承受不住。夜里打坐时，耳边总响着无数人的祈求。',
          [demon(6), attr('luck', 1), ins(6)]),
      ]),
      c('（曾受香火）以神道之法炼化这份愿力', [
        o(2, '你把那缕香火炼进了道基，修为大进。可城里的百姓说，那一年仙长庙里的泥塑无故裂了一道缝。',
          [xp(350), found(3), karma(-5), rep('fame', -2)]),
        o(1, '炼化到一半，无数人的祈愿涌入识海，你差点迷失其中。',
          [xp(200), demon(15), mood(-10)]),
      ], { req: { flag: 'ch_village_god' } }),
    ],
  },
];

// ───────────────────────── 八、拍卖夺宝 ─────────────────────────
const AUCTION: EventDef[] = [
  {
    id: 'ch_auction_1', title: '一锤定音',
    text: '拍卖会上压轴的是一件上古灵宝。价钱喊到一半，场中只剩下你和二楼雅间里的一位锦衣公子在争。{npc}是本地世家的嫡孙，身后站着两名气息深沉的老仆。他每次加价都只加一点，眼神里带着毫不掩饰的轻蔑：「这位道友，有些东西，不是有灵石就能拿的。」',
    when: ['city'], cond: { realmMin: 5 }, w: 2, once: true,
    npc: 'new', npcRealmOff: -1, art: 'scene_market',
    choices: [
      c('加价，一口气压死他', [
        o(3, '拍卖师落锤的那一刻，二楼雅间的帘子被人狠狠摔下。宝物到手了，但你知道这事没完。',
          [ls(-1.2), loot('rare', 1, 2), loot('treasure', 1, 1), rel({ favor: -40, grudge: 50 }), rep('fame', 4), flag('ch_auc_won'), later('ch_auction_2', 0.2, 1)]),
        o(1, '你赢了，那公子却忽然笑了：「好，好。」他起身离席，经过你身边时低声道：「我记住你了。」',
          [ls(-1.2), loot('rare', 1, 2), loot('treasure', 1, 1), rel({ favor: -30, grudge: 60 }), flag('ch_auc_won'), later('ch_auction_2', 0.2, 1)]),
      ]),
      c('拱手相让', [
        o(2, '那公子意外地看了你一眼，派老仆送来一份谢礼：「识时务。」话不好听，礼倒是不薄。',
          [loot('pill', 2), mood(-3), rel({ favor: 15 }), later('ch_auction_3', 30, 80)]),
        o(1, '他拿下宝物后，连看都没再看你一眼。你忽然有些后悔。',
          [mood(-6), rel({ favor: 5 })]),
      ]),
      c('不争了，在场外截住他', [
        o(1, '两名老仆不是吃素的。',
          [fight('human', 2, 'elite', [loot('rare', 1, 2), loot('treasure'), karma(-8), rep('demonic', 4), rel({ grudge: 80 }), flag('ch_auc_feud'), later('ch_auction_2', 0.2, 1)], [inj(40), ls(-0.4), rel({ grudge: 40 }), rep('fame', -4)], { n: 2, title: '世家老仆' })]),
      ], { hint: '世家护卫强横' }),
    ],
  },
  {
    id: 'ch_auction_2', title: '世家来人',
    text: '一位须发花白的老者登门拜访，自称是那位世家公子{npc}的叔祖。他笑得很和气，话却说得很直：「年轻人之间的意气之争，老夫本不该过问。但那件东西，是我族先祖的遗物，族中找了三百年。道友开个价，或者——我们换个方式谈。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: -1,
    choices: [
      c('赔礼道歉，原价转让', [
        o(2, '老者满意地点头。几天后，那位公子亲自登门，尴尬地道了声谢。你们之间的梁子，算是揭过了。',
          [ls(0.8), rel({ favor: 40, grudge: -50 }), rep('fame', 2), flag('ch_auc_sold'), later('ch_auction_3', 30, 80)]),
        o(1, '老者收了东西，却额外送了你一枚世家的客卿令：「道友是个明白人，我族不会亏待明白人。」',
          [ls(0.6), rel({ favor: 50, grudge: -60 }), sectRel(10), flag('ch_auc_sold'), later('ch_auction_3', 30, 80)]),
      ]),
      c('赔一笔灵石，但东西不交', [
        o(2, '老者沉默片刻，收下了灵石：「道友有骨气。」这句话是夸是骂，你听不出来。',
          [ls(-0.5), rel({ grudge: -10 }), later('ch_auction_3', 30, 80)]),
        o(1, '老者把灵石推了回来：「我族不缺灵石。」他起身告辞，背影里透着寒意。',
          [rel({ grudge: 20 }), flag('ch_auc_feud'), later('ch_auction_3', 30, 80)]),
      ]),
      c('「拍卖场上公平竞价，没什么好谈的。」', [
        o(2, '「那就是没得谈了。」老者叹了口气，袖中飞出一道剑光。',
          [fight('human', 2, 'elite', [rep('fame', 8), loot('human'), rel({ grudge: 40 }), flag('ch_auc_feud'), later('ch_auction_3', 30, 80)], [inj(45), ls(-0.6), rel({ grudge: 20 }), flag('ch_auc_feud'), later('ch_auction_3', 30, 80)], { title: '世家长老' })]),
        o(1, '老者没有动手，只是笑着说了句「好」。之后半年，你在城里买不到一颗丹药，租不到一间静室。',
          [ls(-0.3), mood(-8), flag('ch_auc_feud'), later('ch_auction_3', 30, 80)]),
      ], { hint: '世家势大' }),
    ],
  },
  {
    id: 'ch_auction_3', title: '家主',
    text: '数十年过去，当年拍卖场上那个轻狂的公子{npc}已经接掌了家主之位。他的气度沉稳了许多，派人送来一张请帖，邀你过府一叙。送帖的人特意补了一句：「家主说，当年的事，他想了很多年。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1, art: 'scene_city',
    choices: [
      c('（曾让宝或转让）欣然赴约', [
        o(2, '他亲自在门口迎你，把你奉为上宾：「当年若非道友退一步，我那年少轻狂，迟早闯下大祸。」他提出两家结盟：族中资源任你取用，你则做他的客卿长老。',
          [loot('rare', 1, 2), ls(0.8), rep('fame', 6), rel({ favor: 30, trust: 40 }), flag('ch_auc_ally'), later('ch_auction_4', 100, 250)]),
        o(1, '酒过三巡，他屏退左右，低声道：「族中有人勾结外敌，我能信的人不多。道友，帮我一次。」',
          [fight('human', 2, 'elite', [loot('human', 2), rel({ favor: 40, trust: 50 }), flag('ch_auc_ally'), later('ch_auction_4', 100, 250)], [inj(35), rel({ favor: 20, trust: 30 }), later('ch_auction_4', 100, 250)], { n: 2, title: '世家内鬼' })]),
      ], { req: { favorMin: 10 } }),
      c('赴约，看他想干什么', [
        o(2, '他没有设伏，只是给你倒了一杯茶：「我族这些年一直在找你的麻烦，我累了。道友，我们讲和吧。」',
          [mood(6), rel({ favor: 20, grudge: -40 }), later('ch_auction_4', 100, 250)]),
        o(1, '席间，他的叔祖忽然发难。他没有阻拦，只是垂着眼喝茶。',
          [fight('human', 3, 'boss', [loot('rare', 1, 2), rep('fame', 10), rel({ grudge: 30 }), flag('ch_auc_feud'), later('ch_auction_4', 100, 250)], [inj(50), ls(-0.6), flag('ch_auc_feud'), later('ch_auction_4', 100, 250)], { title: '鸿门之宴', lethal: true })]),
      ], { hint: '可能是个局' }),
      c('（世仇未解）不去，而是先发制人', [
        o(1, '你趁夜潜入世家，在他的书房里留下了一柄匕首。第二天，那张请帖被原样退了回来，上面多了四个字：「不死不休。」',
          [karma(-6), rep('demonic', 4), rel({ grudge: 40 }), demon(5), later('ch_auction_4', 100, 250)]),
      ], { req: { flag: 'ch_auc_feud' } }),
      c('不去', [
        o(1, '你烧了请帖。往后很多年，这家世家都没再出现在你的生活里，仿佛那一场竞价从未发生过。',
          [mood(-2)]),
      ]),
    ],
  },
  {
    id: 'ch_auction_4', title: '世家兴衰',
    text: '百余年后，那家世家的名字又一次传遍了四方。有人说他们与一位大能结了盟，一跃成为一方霸主；也有人说他们得罪了不该得罪的人，正在被一点点蚕食。{npc}已是垂垂老矣，却还是亲自来见了你一面。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1, tier: 'major',
    choices: [
      c('（盟约）应他所请，为世家坐镇一战', [
        o(1, '他握着你的手：「这一战之后，我族便托付给你了。」',
          [fight('human', 3, 'boss', [loot('rare', 2, 3), rep('fame', 15), rel({ favor: 30 }), life(50), hist('{name}为盟友世家坐镇，一战定乾坤，世家自此奉其为太上长老。')], [inj(55), ls(-0.5), rel({ favor: 20 })], { n: 2, title: '世家大敌', lethal: true })]),
      ], { req: { flag: 'ch_auc_ally' } }),
      c('（世仇）他是来求和的', [
        o(2, '「我族已经撑不住了。」老人颤巍巍地捧出当年那件宝物的另一半，「这是先祖遗物的全部。拿去吧，只求放过我的子孙。」',
          [loot('rare', 2, 3), karma(-4), demon(4), rel({ grudge: -80 }), hist('当年与{name}结怨的世家，终在百年后低头求和。')]),
        o(1, '他不是来求和的。他燃尽了最后的寿元，只为了向你出一剑。',
          [fight('npc', 3, 'boss', [npc('kill'), rep('fame', 10), mood(-6)], [inj(60), found(-3)], { title: '燃寿一剑', lethal: true })]),
      ], { req: { flag: 'ch_auc_feud' } }),
      c('听他说完，赠他一份延寿灵物', [
        o(2, '老人愣了愣，接过灵物，忽然老泪纵横：「若当年拍卖场上，我就认识现在的你……」他没有说完。',
          [ls(-0.5), karma(8), mood(8), rel({ favor: 40, grudge: -60 })]),
        o(1, '他推辞了：「人总要死的。我只是想在死之前，再看看那个让我记了一辈子的人。」他笑着走了，第二年便坐化了。',
          [mood(-4), ins(10), karma(4)]),
      ]),
      c('「你我之间，早已两清。」', [
        o(1, '他点点头，蹒跚着走了。世家后来如何，你没有再去打听。',
          [mood(-3)]),
      ]),
    ],
  },
];

export const CHAIN_EVENTS: EventDef[] = [
  ...YOUTH, ...LADY, ...BLOOD, ...DEMON, ...SEAL, ...SWORN, ...VILLAGE, ...AUCTION,
];
