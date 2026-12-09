// 因果事件：只由 {t:'later'}（或引擎的因果队列）触发，是多年前某个选择的回响。
// 带 {npc} 的事件通常由 later 的 keepNpc 传入当事人；npc 字段仅作缺省兜底。
import type { EventDef } from '../../core/types';
import {
  c, o, item, loot, ls, xp, ins, inj, life, attr, mood, demon, karma, rep, rel, tech, equip,
  fight, flag, later, days, npc, hist, law, death, found, hp, contrib,
} from './dsl';

export const KARMA_EVENTS: EventDef[] = [
  {
    id: 'ka_saved_repay', title: '故人来访',
    text: '一道遁光落在你面前，来人气息渊深，正是当年山谷中你救下的{npc}。对方伤势早已痊愈，修为似乎更进了一步，见了你，抚掌而笑：「小友，老夫说过，这份因果记下了。今日特来了结。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 2,
    choices: [
      c('「前辈言重，举手之劳。」', [
        o(4, '{npc}大笑：「举手之劳救的是老夫的命。」不由分说，将一只玉匣塞进你手里，又留下一枚可向其求援一次的传讯玉符。',
          [loot('rare', 2, 2), tech(), rel({ favor: 20, debt: 40 }), flag('elder_token'), rep('fame', 3)]),
        o(2, '「不居功，很好。」{npc}沉吟片刻，「财物易散。老夫指点你三日，能悟多少，看你造化。」', [days(3), ins(25), xp(200), rel({ favor: 25, trust: 20 })], { wu: 0.02 }),
      ]),
      c('请前辈指点修行上的困惑', [
        o(1, '{npc}听完你的问题，随手折了根树枝在地上画了几笔。困了你数年的关隘，被这几笔点得通透。', [days(1), ins(20), xp(260), rel({ favor: 15 })]),
      ]),
      c('直言所需：求一件护身之物', [
        o(1, '「爽快。」{npc}解下腰间一件随身多年的法器，「跟了老夫三百年，如今于我已是鸡肋，于你正合用。」', [equip(), rel({ favor: 5, debt: -20 })]),
      ]),
      c('「晚辈想拜入前辈门下。」', [
        o(3, '{npc}端详你许久：「老夫门下规矩大。你若不怕，便随我来磕头。」', [rel({ favor: 30, trust: 30 }), tech(), ins(10), flag('elder_disciple'), hist('{name}拜入昔日所救的前辈门下。')], { bone: 0.02, wu: 0.02 }),
        o(3, '「师徒讲缘法，你我之间是恩义，不是师徒缘。」{npc}摇头，留下的谢礼却比预想的更厚。', [loot('rare', 2, 2), tech(), rel({ favor: 10 })]),
      ]),
    ],
  },
  {
    id: 'ka_saved_betray', title: '农夫与蛇',
    text: '夜半，你洞府的禁制无声碎裂。{npc}负手立在门外，月光下看不清神色：「当年老夫落难的丑态，世上只有你一人见过。老夫想了几年，还是觉得……不大放心。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 2,
    choices: [
      c('以心魔起誓，终生不对人言', [
        o(4, '{npc}盯着你发完誓，沉默良久，转身离去：「……罢了。算老夫小人之心。」誓言的枷锁落在心头，沉甸甸的。', [demon(8), mood(-8), rel({ favor: -20, trust: -40 })], { heart: 0.02 }),
        o(3, '「誓言？老夫只信死人。」', [fight('npc', 3, 'boss', [npc('kill'), loot('rare', 3), rep('fame', 12), mood(-5)], [inj(60), ls(-0.5), found(-3)], { title: '恩将仇报', lethal: true })]),
      ]),
      c('「前辈若要灭口，当年就不该让我活着离开山谷。」', [
        o(4, '{npc}怔了怔，杀意一点点散去，竟现出几分惭色：「是老夫魔怔了。」他留下一瓶丹药作赔礼，此后再无音讯。', [loot('pill', 2), rel({ favor: 5, trust: -20 }), ins(6)], { heart: 0.04 }),
        o(2, '对方不为所动。', [fight('npc', 3, 'boss', [npc('kill'), loot('rare', 3), rep('fame', 12)], [inj(60), ls(-0.5), found(-3)], { title: '恩将仇报', lethal: true })], { heart: -0.03 }),
      ]),
      c('早有防备：启动洞府杀阵', [
        o(1, '你等这一天也有些年头了。阵光亮起，{npc}的脸色终于变了。', [fight('npc', 1, 'boss', [npc('kill'), loot('rare', 3), rep('fame', 12)], [inj(50), ls(-0.4)], { title: '恩将仇报' })]),
      ], { req: { path: 'formation' } }),
      c('舍弃洞府，燃血遁走', [
        o(4, '你逃出了三千里。洞府没了，命还在。从此你知道，救人之前，要先看清救的是什么人。', [hp(-0.4), inj(25), ls(-0.3), mood(-10), rel({ grudge: 60 })]),
        o(2, '元婴修士的神识锁定之下，你没能逃掉。', [fight('npc', 3, 'boss', [npc('kill'), loot('rare', 3)], [inj(60), ls(-0.5), found(-3)], { lethal: true })]),
      ]),
    ],
  },
  {
    id: 'ka_kin_revenge', title: '血债',
    text: '有人拦在了你的必经之路上。{npc}一身缟素，手按兵刃，眼里是烧了多年的火：「{name}。你杀人夺宝的时候，可想过死者也有师门亲族？今日，一命还一命。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1,
    choices: [
      c('「是我做的。来吧。」', [
        o(1, '你没有辩解。修行路上的债，躲不过，就只能接着。', [fight('npc', 2, 'elite',
          [npc('kill'), loot('human', 2), karma(-8), demon(6), rep('demonic', 3)],
          [inj(55), ls(-0.5), found(-2)], { title: '寻仇者', lethal: true })]),
      ], { hint: '对方为复仇准备多年' }),
      c('归还当年所夺之物，并以重金赔罪', [
        o(4, '{npc}看着地上的东西，握兵刃的手抖得厉害：「东西还得回来，人呢？」终究没有拔刀，卷起遗物走了，留下一句：「别再让我看见你。」', [ls(-0.5), karma(6), mood(-6), rel({ grudge: -20 })], { heart: 0.02 }),
        o(3, '「你以为这是买卖？」', [ls(-0.3), fight('npc', 2, 'elite', [npc('kill'), karma(-8), demon(6)], [inj(55), found(-2)], { title: '寻仇者', lethal: true })]),
      ]),
      c('避而不战，远走他乡', [
        o(4, '你换了名号，迁居千里之外。此后每到一处陌生地方，你都会下意识先看清退路。', [days(60), ls(-0.2), mood(-8), rep('fame', -3), later('ka_kin_revenge', 4, 10)]),
        o(2, '你的遁术快过了对方的恨意。可对方在身后立下的誓言，你听得清清楚楚。', [days(30), mood(-5), later('ka_kin_revenge', 2, 6)]),
      ]),
      c('斩草除根：反过来设伏', [
        o(3, '你提前布下的手段让这场复仇成了一次送死。一桩血债，变成了两桩。', [npc('kill'), loot('human', 2), karma(-15), demon(12), rep('demonic', 5)], { wu: 0.02 }),
        o(3, '对方并非独自前来。', [fight('human', 2, 'elite', [karma(-12), demon(10), loot('human', 3)], [inj(60), ls(-0.5), found(-3)], { n: 2, lethal: true, title: '同门寻仇' })]),
      ], { hint: '业力深重' }),
    ],
  },
  {
    id: 'ka_fox_repay', title: '白狐衔草',
    text: '月色很好。你推开窗，看见院墙上蹲着一只白狐，体态比当年大了一圈，三条蓬松的尾巴在月下如烟似雾。它看见你，轻盈地跃下墙头，把嘴里衔着的东西放在你脚边，仰头望着你，眼神清亮一如当年。',
    when: ['karma'], w: 1, art: 'scene_forest',
    choices: [
      c('收下它的谢礼', [
        o(4, '那是一株叫不出名字的灵草，根须上还带着深山的雾气。白狐蹭了蹭你的手，转身没入夜色。', [loot('herb', 2, 3), mood(10), karma(2)]),
        o(2, '它衔来的是一枚温润的珠子——狐族百年方能凝出一粒的月华。', [loot('rare'), attr('luck', 2), mood(10)], { luck: 0.03, karma: 0.3 }),
      ]),
      c('「不必谢我。你过得好就行。」', [
        o(1, '白狐歪了歪头，像是听懂了。它把灵草又往你脚边推了推，然后绕着你转了三圈。次日起，你发觉自己的运道似乎好了些。', [loot('herb', 1, 3), attr('luck', 2), mood(12)]),
      ]),
      c('问它愿不愿意留下', [
        o(3, '白狐犹豫片刻，跳上了你的肩头。', [loot('beast'), mood(12), flag('fox_companion')], { karma: 0.4 }),
        o(4, '它回头望了望远山，又望了望你，轻轻叫了一声，终究是走了。山野才是它的道场。', [loot('herb', 2, 3), mood(4)]),
      ]),
    ],
  },
  {
    id: 'ka_family_child', title: '当年的孩子',
    text: '一名年轻修士在你面前长揖到地，抬起头来，眉眼间依稀有几分熟悉。「恩公不记得我了。」{npc}笑道，「当年若非恩公援手，世上早没有我这个人。我找了恩公许多年。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: -1,
    choices: [
      c('扶起对方，问问这些年的经历', [
        o(4, '{npc}说起如何被路过的修士看中、如何入了山门、如何一步步走到今天。临别时执意留下多年积攒的谢礼：「恩公当年分文未取，我却不能不还。」', [loot('pill', 2), ls(0.2), mood(12), karma(4), rel({ favor: 60, trust: 50, debt: 30 })]),
        o(2, '「家乡如今为恩公立了生祠，香火不断。」你听着，隐隐感到一缕说不清的愿力落在身上，心境为之一清。', [demon(-10), mood(15), karma(6), attr('luck', 1), rel({ favor: 60, trust: 50 })], { karma: 0.4 }),
      ]),
      c('「既有此缘，可愿随我修行？」', [
        o(1, '{npc}喜出望外，当即拜倒。你有了一个肯为你赴汤蹈火的追随者。', [rel({ favor: 80, trust: 70 }), mood(10), flag('follower'), later('ka_disciple_success', 5, 12)]),
      ]),
      c('「我只是路过。你该谢的是你自己。」', [
        o(1, '{npc}怔了怔，又深深一揖。你转身走远，心里那点暖意，许久未散。', [mood(8), ins(5), rel({ favor: 50 })]),
      ]),
    ],
  },
  {
    id: 'ka_old_friend', title: '酒葫芦',
    text: '陌生的城，陌生的酒肆，角落里却有个熟悉的背影，腰间挂着一只擦得锃亮的酒葫芦。{npc}回过头，愣了一瞬，随即大笑着拍桌子：「{name}！我就知道你这家伙死不了！来来来，这顿我请！」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0, art: 'scene_city',
    choices: [
      c('一醉方休', [
        o(4, '你们从黄昏喝到天明，把这些年的凶险与得意都就着酒咽了下去。江湖夜雨十年灯，故人尚在，便是幸事。', [days(1), mood(18), demon(-6), rel({ favor: 30, trust: 25 })]),
        o(2, '酒酣耳热之际，{npc}压低声音，说起一处自己力有未逮的机缘：「我一个人吃不下。你来，我放心。」', [days(1), mood(12), rel({ favor: 30, trust: 30 }), loot('treasure'), flag('friend_lead')]),
      ]),
      c('交换这些年的修行心得', [
        o(1, '各自走过的路不同，说出来的东西恰好能补上对方的缺。这一夜的收获，胜过半年独修。', [days(1), ins(15), xp(80), rel({ favor: 20, trust: 20 })]),
      ]),
      c('对方看上去过得不好——悄悄替他把账结了，再留下些灵石', [
        o(3, '{npc}发现后追出来，红着脸骂了你一顿，最后还是收下了。「算我借的。」他说。', [ls(-0.15), karma(3), rel({ favor: 35, trust: 30, debt: 30 })]),
        o(2, '「你看不起我？」{npc}把灵石拍回桌上，酒也没喝完便走了。有些人的骨头，比命硬。', [mood(-5), rel({ favor: -10 })]),
      ]),
    ],
  },
  {
    id: 'ka_disciple_success', title: '青出于蓝',
    text: '宗门钟鸣九响——有人在大比上一鸣惊人。你后来才听说，夺魁的正是当年那个连入门心法都练不顺的{npc}。领奖时被问及师承，对方当着满场的人，报的是你的名字。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: -1, art: 'scene_sect',
    choices: [
      c('前去道贺', [
        o(4, '{npc}拨开人群奔过来，仍像当年那样喊你。他把夺魁所得的奖赏分出一半，硬要你收下：「没有您那个下午，就没有今天。」', [loot('pill', 2), rep('fame', 6), mood(15), rel({ favor: 30, trust: 30 })]),
        o(2, '看着他如今的气象，你忽然明白了「教学相长」四个字——当年为他讲的那些，你自己也是在那时才真正懂的。', [ins(18), rep('fame', 6), mood(15), rel({ favor: 30 })], { wu: 0.02 }),
      ]),
      c('不去凑热闹，托人带去一句话：「莫骄。」', [
        o(1, '带话的人回来说，{npc}听完，在原地站了很久，朝你所在的方向行了一礼。', [rep('fame', 4), mood(8), ins(6), rel({ favor: 20, trust: 40 })]),
      ]),
      c('心里不是滋味：他竟已追上了我', [
        o(3, '嫉妒是一条细小的蛇。你把它按了下去，回去后闭关苦修了许久。', [xp(120), demon(5), mood(-5)], { heart: 0.02 }),
        o(3, '你没能按住它。再见面时，你的话里带了刺，{npc}的笑容僵在脸上。', [demon(10), mood(-8), rel({ favor: -30, trust: -20 })], { heart: -0.03 }),
      ]),
    ],
  },
  {
    id: 'ka_creditor', title: '九出十三归',
    text: '三年之期一日不差。{npc}带着两名黑袍人出现在你的住处，笑眯眯地展开那张血契：「本金加利，承惠。」契上的血印正微微发烫，你的心口也跟着隐隐作痛——这债，是落在魂魄上的。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1,
    choices: [
      c('连本带利，如数奉还', [
        o(1, '{npc}清点完毕，当面焚了血契，拱手笑道：「道友是讲究人。下回手头紧，还来找我。」', [ls(-1.05), flag('black_debt', 0), rel({ debt: 80, favor: 10 }), mood(3)]),
      ], { hint: '需要一大笔灵石' }),
      c('手头不够：以修为与寿元抵债', [
        o(1, '黑袍人取出一盏青铜小灯，在你眉心一引。你眼看着自己的十年阳寿与一截修为化作灯芯上的一点火苗。「两清。」', [life(-10), xp(-200), flag('black_debt', 0), mood(-12), demon(5)]),
      ], { hint: '折寿十年' }),
      c('「替你们办件事，抵这笔债。」', [
        o(3, '{npc}想了想，递来一张画像：「此人欠得比你久。带他的储物袋回来。」', [fight('human', 1, 'elite',
          [flag('black_debt', 0), karma(-10), rep('demonic', 4), rel({ favor: 15 })],
          [inj(40), life(-5), flag('black_debt', 0)], { title: '代人讨债' })]),
        o(2, '「我们不缺办事的人。」对方的笑容收了起来。', [life(-10), xp(-200), flag('black_debt', 0), mood(-12)]),
      ], { hint: '脏活' }),
      c('撕毁血契，动手', [
        o(1, '血契撕裂的一瞬，心口剧痛如绞。鬼市敢放这笔债，就不怕人赖。', [inj(20), fight('npc', 2, 'elite',
          [npc('kill'), flag('black_debt', 0), loot('human', 2), rep('demonic', -3), later('ka_kin_revenge', 1, 4, false)],
          [inj(50), life(-15), ls(-0.8), flag('black_debt', 0)], { title: '鬼市讨债人', lethal: true, n: 2 })]),
      ], { hint: '血契反噬，且鬼市不会善罢甘休' }),
    ],
  },
  {
    id: 'ka_debt_repaid', title: '欠条',
    text: '{npc}登门了。距离那次借灵石，已过去好些年。对方站在门口，神色有些局促，手里攥着一只布袋。',
    when: ['karma'], w: 1, npc: 'friend',
    choices: [
      c('请进来坐', [
        o(5, '「连本带利。」{npc}把布袋放在桌上，长出了一口气，「那年若不是你，我过不去那道坎。」袋中除了灵石，还有一份谢礼。', [ls(0.5), loot('pill'), rel({ favor: 25, trust: 30, debt: -60 }), mood(8)], { favor: 0.3 }),
        o(2, '布袋里只有当年的三成。{npc}低着头：「我……这些年不顺。余下的，再宽限我几年。」', [ls(0.12), rel({ trust: -5 }), mood(-2)]),
        o(2, '对方不是来还钱的。「上次的还没还，本不该再开口……」', [rel({ trust: -15 }), mood(-5), ins(2)], { favor: -0.3 }),
      ]),
      c('「那笔灵石，不用还了。」', [
        o(4, '{npc}猛地抬头，嘴唇动了动，最后只说出一句：「我记着。」有些情分，比灵石经用。', [karma(4), rel({ favor: 40, trust: 40, debt: 40 }), mood(8)]),
        o(2, '「一码归一码。」{npc}硬把布袋塞给你，「朋友是朋友，账是账。不然下回我没脸再来找你喝酒。」', [ls(0.4), rel({ favor: 30, trust: 40, debt: -60 }), mood(10)]),
      ]),
      c('收下，并当面把账算清楚', [
        o(1, '你一五一十点清了数目。{npc}笑了笑，说不上是释然还是别的什么。钱货两讫，你们之间好像也少了点东西。', [ls(0.45), rel({ favor: -5, debt: -60 })]),
      ]),
    ],
  },
  {
    id: 'ka_pursued_repay', title: '一饭之恩',
    text: '一辆华贵的兽车停在你面前，车帘掀开，下来的竟是当年藏在你车底的{npc}。今非昔比，对方身后跟着成队的随从，看你的眼神却与当年在草料堆里时一样郑重。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1,
    choices: [
      c('「看来你后来过得不错。」', [
        o(4, '{npc}大笑：「托道友的福，没死成，还翻了身。」一只沉甸甸的储物袋递了过来，「当年说的重谢，迟了些年。」', [ls(0.5), loot('treasure'), rel({ favor: 30, trust: 30, debt: -50 }), mood(8)]),
        o(2, '「当年追杀我的人，如今是我的阶下囚。」{npc}淡淡道，「道友若有仇家，报个名字便是。」这份人情的分量，让你有些心惊。', [ls(0.3), rel({ favor: 30, trust: 20 }), flag('powerful_friend'), rep('fame', 3)]),
      ]),
      c('不要财物，只求一个消息或门路', [
        o(1, '{npc}略一思索，给了你一枚令牌：「凭此物，我名下的商号与人手，道友可调用一次。」', [flag('powerful_friend'), loot('rare'), rel({ favor: 25, trust: 30 })]),
      ]),
      c('「举手之劳，不足挂齿。」转身便走', [
        o(3, '{npc}在身后喊：「那就当我欠着！」你摆摆手。施恩不图报，这滋味也不坏。', [karma(5), mood(10), rel({ favor: 40, trust: 40, debt: 30 })]),
        o(1, '对方追上来，硬把一枚玉简塞进你袖中：「钱财你看不上，这个总有用。」', [karma(5), tech(), rel({ favor: 40, trust: 40 })]),
      ]),
    ],
  },
  {
    id: 'ka_demon_price', title: '血印发烫',
    text: '掌心那枚洗不掉的血印，在一个无月之夜忽然烫得钻心。{npc}的声音直接在你耳边响起，还是那副笑吟吟的调子：「道友，该还愿了。三日之内，去替我取一个人的心头血——放心，那人与你无冤无仇。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 1,
    choices: [
      c('照办', [
        o(1, '你找到了那个人。对方到死都不明白，一个素不相识的修士为何要对自己下手。血印淡去了，你手上的血却再也洗不干净。',
          [days(3), fight('human', 0, 'normal',
            [karma(-25), demon(15), rep('demonic', 6), flag('demon_pact', 0), xp(100)],
            [inj(35), demon(10), life(-5)], { title: '还愿' })]),
      ], { hint: '滥杀无辜，业力深重' }),
      c('拒绝，硬扛血契反噬', [
        o(3, '血印如烙铁般灼了你七天七夜。你咬碎了两颗牙，没有松口。第八日，血印崩裂，连带着崩去的还有你一截修为。', [days(8), inj(40), xp(-300), found(-2), demon(-10), flag('demon_pact', 0), attr('heart', 2)], { heart: 0.04 }),
        o(3, '你撑到第五日，神智已近崩溃。血印没有碎，只是暂时安静了下去。它还会再响。', [days(5), inj(40), demon(15), life(-5), later('ka_demon_price', 2, 5)], { heart: -0.03 }),
      ], { hint: '反噬极重，考验道心' }),
      c('循着血印的感应，去杀了下契之人', [
        o(1, '契约是双向的线。你顺着这根线，找到了{npc}的藏身处。', [fight('npc', 2, 'boss',
          [npc('kill'), flag('demon_pact', 0), demon(-15), rep('righteous', 8), loot('human', 3), karma(8)],
          [inj(55), demon(20), life(-10)], { title: '斩契', lethal: true })]),
      ], { hint: '对方修为高于你' }),
      c('求助佛门或正道高人化解', [
        o(3, '老僧以佛火为你炼了四十九日，血印终于化作一缕青烟。香火钱不菲，但这是你花得最值的一笔。', [days(49), ls(-0.5), flag('demon_pact', 0), demon(-20), karma(3)], { karma: 0.3 }),
        o(2, '「自作孽。」对方看了一眼血印，闭门不纳。', [mood(-8), later('ka_demon_price', 1, 3)]),
      ]),
    ],
  },
  {
    id: 'ka_dying_wish', title: '半块玉佩',
    text: '你按信上的地址，走了很远的路，来到一座小镇。巷子尽头的院门前，{npc}正在晾晒衣物，腰间系着半块玉佩。看见你手里的另外半块，对方的手停在了半空，许久，轻声问：「……人，是怎么走的？」',
    when: ['karma'], cond: { flag: 'dying_wish' }, w: 1, npc: 'new', npcRealmOff: -2, art: 'scene_village',
    choices: [
      c('如实相告，把信与玉佩交到对方手上', [
        o(4, '{npc}读完信，把两块玉佩合在一起，握了很久，没有哭。临别时对你深深一拜：「多谢你，让我等到了一个答案。」你走出小巷，肩上像卸下了什么。',
          [days(20), karma(10), mood(10), demon(-8), flag('dying_wish', 0), rel({ favor: 50, trust: 40 })]),
        o(2, '信里除了诀别的话，还提到故居梁上藏着一样东西，「留给替我走这一趟的人」。', [days(20), karma(10), mood(10), flag('dying_wish', 0), loot('rare'), tech()], { luck: 0.02 }),
      ]),
      c('只说「走得很安详」，隐去那些苦处', [
        o(1, '{npc}看着你的眼睛，慢慢点了点头。有些谎言，双方都心知肚明，也都愿意相信。', [days(20), karma(8), mood(6), flag('dying_wish', 0), rel({ favor: 40 })]),
      ]),
      c('放下东西，留些灵石便走，不忍多看', [
        o(1, '你把信、玉佩与一袋灵石放在门槛上，转身离开。身后很久都没有声音，然后是压抑的哭声。', [days(20), ls(-0.1), karma(8), mood(-4), flag('dying_wish', 0)]),
      ]),
    ],
  },
  {
    id: 'ka_beggar_return', title: '三颗牙',
    text: '你最狼狈的时候，又闻到了那股劣酒的味道。老乞丐{npc}不知何时蹲在了你旁边，还是那只豁口破碗，还是那三颗牙：「小友，当年那壶酒不错。老头子嘴馋，又想起来了。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 5,
    choices: [
      c('再请他喝一壶', [
        o(4, '老乞丐喝完，抹抹嘴：「两壶酒，换你两句话。头一句：你那门功法第三重练岔了。第二句——」他凑近，把第二句说得极轻。你如遭雷击。', [ls(-0.02), ins(25), xp(200), found(2), rel({ favor: 20 })]),
        o(2, '「酒钱不能白喝。」他把那只破碗塞给了你，摇摇晃晃走了。碗是真的破，可盛过的水，都带着一丝若有若无的灵气。', [ls(-0.02), loot('rare'), attr('luck', 1), rel({ favor: 20 })], { luck: 0.02 }),
      ]),
      c('请教他究竟是谁', [
        o(3, '「一个把路走到头，发现前面还是路的人。」老乞丐嘿嘿一笑，「别学我。」他随口讲了些旧事，每一件都够写进一界的史书。', [ins(20), law('random', 1), rel({ favor: 10, trust: 10 })], { wu: 0.02 }),
        o(3, '「要饭的。」他答得理直气壮。', [mood(4), ins(5)]),
      ]),
      c('求他收自己为徒', [
        o(2, '老乞丐上下看了你三遍，叹了口气：「麻烦。」然后从怀里摸出一册被酒渍浸透的薄本，丢进你怀里。', [tech({ kind: 'legacy' }), rel({ favor: 30, trust: 30 }), flag('beggar_disciple'), hist('{name}得一位游戏风尘的前辈青眼，授以传承。')], { heart: 0.03, karma: 0.3 }),
        o(4, '「收徒？老头子连自己都养不活。」他晃晃破碗，「不过看在酒的份上，指你条路。」', [ins(12), loot('treasure')]),
      ]),
    ],
  },
  {
    id: 'ka_rival_again', title: '又见',
    text: '人群自动分开一条路。{npc}缓步走来，气息比当年深沉了不知多少，目光在你身上一顿，嘴角微扬：「我说过，下次见面，希望你我都还活着。看来，都没有食言。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0,
    choices: [
      c('「上次未尽兴。」再战一场', [
        o(1, '周围的人退出百丈。这一战，你们都等了很多年。', [fight('npc', 1, 'boss',
          [rep('fame', 15), ins(15), rel({ favor: 15, trust: 20 }), hist('{name}与宿敌再战，胜之。')],
          [inj(30), ins(12), rep('fame', 3), rel({ favor: 10, trust: 15 })], { title: '宿敌' })]),
      ]),
      c('把酒言欢，印证这些年所得', [
        o(4, '棋逢对手，是修行路上少有的乐事。你们各自讲了对「道」的新解，针锋相对，又彼此成全。', [days(2), ins(20), mood(10), rel({ favor: 30, trust: 25 })], { favor: 0.3 }),
        o(2, '话说到一半，{npc}忽然道：「有个地方，我一人闯不过去。同行否？」', [days(10), loot('rare'), loot('treasure'), ins(10), rel({ favor: 35, trust: 35 })]),
      ]),
      c('旧怨未消：冷眼相对', [
        o(3, '「看来你还记着。」{npc}收起笑容，「也好。」你们擦肩而过，都知道下一次见面不会这么平静。', [rel({ grudge: 20, favor: -15 }), later('ka_rival_again', 3, 8)]),
        o(2, '对方先一步出手试探，被你挡下。两人各退三步，谁也没占到便宜。', [hp(-0.15), rel({ grudge: 15 }), ins(5), later('ka_rival_again', 3, 8)]),
      ], { req: { favorMax: 0 } }),
    ],
  },
  {
    id: 'ka_robbed_revenge', title: '旧账',
    text: '你认得这张脸。{npc}比上次见面时瘦了许多，眼窝深陷，看你的眼神像在看一个死人：「你大概早忘了。我可是每天都记着。」对方身后，还站着几个面生的帮手。',
    when: ['karma'], w: 1, npc: 'enemy',
    choices: [
      c('迎战', [
        o(1, '话不投机，那就不必再说。', [fight('npc', 1, 'elite',
          [npc('kill'), loot('human', 2), karma(-5), demon(4)],
          [inj(45), ls(-0.5), mood(-8)], { title: '旧怨', n: 2 })]),
      ]),
      c('赔礼，加倍偿还当年所欠', [
        o(4, '{npc}盯着你推过去的灵石，胸口起伏了许久：「……晚了。但我收下。」带着人走了。怨没有全消，至少不必见血。', [ls(-0.4), karma(5), rel({ grudge: -40 }), mood(-3)], { heart: 0.02 }),
        o(3, '「我要的不是钱。」', [fight('npc', 1, 'elite', [npc('kill'), karma(-5)], [inj(45), ls(-0.5)], { n: 2 })]),
      ]),
      c('「当年之事另有隐情。」试着解释', [
        o(3, '你把当年的前因后果摊开来说。{npc}的脸色变了几变，最终挥手让帮手退下：「我去查。若有半句假话——」', [rel({ grudge: -25 }), ins(3)], { karma: 0.4, heart: 0.02 }),
        o(4, '「编得不错。」对方的刀已经出鞘。', [fight('npc', 1, 'elite', [npc('kill'), karma(-5)], [inj(45), ls(-0.5)], { n: 2 })], { karma: -0.4 }),
      ]),
      c('走为上', [
        o(3, '你甩开了他们。梁子还在，下一回，对方只会准备得更充分。', [mood(-5), later('ka_robbed_revenge', 2, 6)]),
        o(3, '退路被堵死了。', [inj(15), fight('npc', 1, 'elite', [npc('kill'), karma(-5)], [inj(45), ls(-0.5)], { n: 2 })]),
      ]),
    ],
  },
  {
    id: 'ka_sleeper_wakes', title: '棺中之约',
    text: '你的影子忽然自己动了一下。一个仿佛来自极深地底的声音，在你识海中缓缓响起：「小辈……还记得那口青铜棺吗？」当年地宫里那沉重的心跳，隔着千山万水，再一次与你的气血共振。',
    when: ['karma'], w: 1, art: 'scene_forbidden',
    choices: [
      c('（若曾放它出来）「前辈当年许我一次出手。」', [
        o(4, '「本座言出必践。」你的影子里升起一道模糊的身形，在你指明的方向上轻轻一按。远方传来山崩之声。此后那声音再未响起，因果两清。',
          [flag('sleeper_freed', 0), loot('boss'), rep('fame', 8), ins(15), hist('一位古老存在为{name}出手一次，了结因果。')]),
        o(2, '「出手一次，或是传你一式，自己选。」不等你回答，一段晦涩的经文已烙入识海，「罢了，本座替你选了。」', [flag('sleeper_freed', 0), tech({ kind: 'divine' }), ins(20), demon(5)]),
      ], { req: { flag: 'sleeper_freed' } }),
      c('（若曾取走古玉）归还古玉，求它罢手', [
        o(3, '「镇物……你倒乖觉。」那股共振缓缓退去，「还来便罢。本座今日心情尚可。」', [mood(-5), ins(8), life(-3)], { luck: 0.02 }),
        o(3, '「晚了。」影子猛地缠上了你的脚踝。', [fight('ghost', 3, 'boss', [loot('boss'), loot('legacy'), rep('fame', 10)], [inj(60), life(-15), demon(15)], { title: '棺中凶物的化身', lethal: true })]),
      ], { req: { noFlag: 'sleeper_freed' } }),
      c('封闭识海，以全部心神相抗', [
        o(3, '你守住了灵台最后一点清明。那声音试探了一夜，终于退去：「心志不错……来日方长。」', [demon(6), attr('heart', 1), mood(-8), later('ka_sleeper_wakes', 5, 15, false)], { heart: 0.04, soul: 0.02 }),
        o(3, '你的防线被一寸寸压垮。它没有夺舍，只是在你识海里留下了一枚印记，像牧人给牲口烙的记号。', [demon(20), life(-5), inj(25), later('ka_sleeper_wakes', 3, 10, false)], { heart: -0.03 }),
      ]),
      c('求助宗门或高人，合力将其重新镇压', [
        o(3, '数位大能循着你身上的气机找到地宫，重铸九链。你作为引路人，得了一份镇魔的功德。', [days(30), karma(15), rep('righteous', 10), rep('fame', 5), loot('rare'), flag('sleeper_freed', 0)], { karma: 0.3 }),
        o(2, '没人相信一个小辈口中「古老存在」的说辞。', [mood(-8), later('ka_sleeper_wakes', 3, 10, false)]),
      ]),
    ],
  },
  {
    id: 'ka_sect_informed', title: '宗门的谢礼',
    text: '一名宗门执事寻到了你，客客气气地递上拜帖：当年你传讯救下的{npc}如今已伤愈出关，在宗内地位不低，特命人前来相请，「有一份薄礼，要当面致谢」。',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 2, art: 'scene_sect',
    choices: [
      c('欣然赴约', [
        o(4, '{npc}在山门设宴，席间亲自为你斟酒。谢礼之外，对方还许你自由出入其宗藏经阁外层三日。', [days(4), loot('pill', 2), tech(), ins(8), rel({ favor: 30, trust: 25 }), rep('fame', 3)]),
        o(2, '宴席上，{npc}当众说：「此子于我有再造之恩。」自此，那一宗的弟子见了你，都要客气三分。', [days(4), loot('treasure'), rep('fame', 8), rep('righteous', 4), rel({ favor: 35, trust: 30 })]),
      ]),
      c('婉拒宴请，只收下谢礼', [
        o(1, '执事奉上一只锦盒，转达了主人的话：「他日若有难处，可持此帖上山。」', [loot('pill', 2), ls(0.2), flag('sect_favor'), rel({ favor: 15 })]),
      ]),
      c('借机请求拜入该宗', [
        o(3, '有{npc}作保，入门考核不过是走个过场。', [flag('sect_invite'), item('token_shengxian', 1), rel({ favor: 20, trust: 20 })]),
        o(2, '「入门须按规矩。不过，我可以给你一个参加考核的名额。」', [flag('sect_invite'), rel({ favor: 10 })]),
      ], { req: { noSect: true } }),
    ],
  },
  {
    id: 'ka_traitor_return', title: '归来的叛徒',
    text: '一个披着斗篷的人在僻静处拦住了你，掀开兜帽，是当年夜遁出宗的{npc}。岁月与风霜在那张脸上刻得很深。「我回来，有两件事，」对方说，「一是还你当年的情分，二是……想求你再帮我一次。」',
    when: ['karma'], w: 1, npc: 'new', npcRealmOff: 0,
    choices: [
      c('先听听是什么事', [
        o(3, '「胁迫我的人已经死了，我亲手杀的。玉简我原样带回来了，想托你交还宗门，再替我向师父磕个头。」他把包袱和一只储物袋一并递来，「袋里的，是谢你的。」',
          [loot('treasure'), ls(0.3), contrib(60), karma(5), rel({ favor: 30, trust: 30, debt: -40 }), mood(6)]),
        o(3, '「他们要我再偷一次，这回要的东西在内库。你如今的身份，进得去。」{npc}的眼神躲闪，「事成之后，五五分。」', [rel({ trust: -30 }), mood(-6), ins(3), flag('traitor_offer')]),
      ]),
      c('「你走吧。我没见过你。」', [
        o(1, '{npc}苦笑一声，把一只储物袋放在地上，重新戴好兜帽，消失在巷子深处。', [ls(0.2), rel({ favor: 5 }), mood(-3)]),
      ]),
      c('当场拿下，押回宗门', [
        o(1, '「……你还是当年值夜的那个人。」{npc}没有束手就擒。', [fight('npc', 1, 'elite',
          [contrib(100), rep('righteous', 5), npc('kill'), mood(-8), karma(-2)],
          [inj(40), rel({ grudge: 60 }), ls(-0.2)], { title: '叛徒' })]),
      ]),
    ],
  },
  // ───────── 引擎直接调用的因果事件（ctx.npc 由引擎传入） ─────────
  {
    id: 'karma_revenge', title: '寻仇',
    text: '杀气先于人影而至。{npc}自暗处走出，一字一顿：「{name}，你我之间的账，今日该清了。」对方的修为比你记忆中高出一截，显然这些年不曾有一日懈怠。',
    when: ['karma'], w: 1, npc: 'enemy',
    choices: [
      c('应战', [
        o(1, '你没有多问缘由。对方眼里的恨意，已是最好的解释。', [fight('npc', 1, 'elite',
          [npc('kill'), loot('human', 2), demon(4), rep('fame', 4)],
          [inj(50), ls(-0.4), found(-1), mood(-8)], { title: '仇家寻仇', lethal: true })]),
      ], { hint: '对方有备而来，败则可能殒命' }),
      c('「冤家宜解不宜结。」提出赔偿与和解', [
        o(3, '{npc}握着兵刃的手紧了又松。良久，冷冷报出一个数目。你付了，这段仇，算是用灵石埋了一半。', [ls(-0.5), rel({ grudge: -40 }), karma(3), mood(-4)], { heart: 0.03, karma: 0.3 }),
        o(4, '「我不缺灵石，只缺你的命。」', [fight('npc', 1, 'elite', [npc('kill'), loot('human', 2), demon(4)], [inj(50), ls(-0.4), found(-1)], { title: '仇家寻仇', lethal: true })], { karma: -0.3 }),
      ]),
      c('且战且退，寻机脱身', [
        o(4, '你硬接三招，借力遁出。对方的声音追着你：「你躲得了一世吗？」', [inj(20), hp(-0.25), mood(-6), rel({ grudge: 10 })], { bone: 0.02 }),
        o(3, '对方封死了所有退路。', [inj(15), fight('npc', 1, 'elite', [npc('kill'), loot('human', 2)], [inj(50), ls(-0.4), found(-1)], { lethal: true })]),
      ]),
      c('束手而立：「这一剑，我受了。此后两清。」', [
        o(3, '{npc}的剑刺入你肩头三寸，停住了。对方盯着你看了很久，抽剑转身：「……两清。」', [inj(35), hp(-0.4), rel({ grudge: -80 }), karma(5), attr('heart', 1)], { karma: 0.4 }),
        o(2, '对方没有留手。你带着贯穿的伤口倒下，仅存一口气。', [inj(60), hp(-0.8), found(-2), rel({ grudge: -60 })]),
        o(1, '这一剑，对着的是心口。', [death('自愿受仇家一剑以了因果，伤重不治')], { karma: -0.4, luck: -0.03 }),
      ], { hint: '生死交于人手' }),
    ],
  },
  {
    id: 'karma_past_foe', title: '似曾相识的恨意',
    text: '素未谋面的{npc}第一眼看见你，瞳孔便骤然一缩。对方绕着你走了半圈，声音发冷：「这道神魂的气息……错不了。你换了皮囊，忘了前尘，可我没忘。上辈子的债，这辈子一样要还。」',
    when: ['karma'], w: 1, npc: 'enemy',
    choices: [
      c('「前世之事我已不记得。但你若要战，我奉陪。」', [
        o(1, '你不知道上一世的自己做过什么。但这一世的命，是你自己的。', [fight('npc', 2, 'elite',
          [npc('kill'), loot('human', 2), ins(10), demon(3)],
          [inj(50), ls(-0.4), found(-1)], { title: '隔世之仇', lethal: true })]),
      ], { hint: '对方比你多活了一世的岁月' }),
      c('请对方说说前世的恩怨', [
        o(3, '{npc}说得咬牙切齿。你听着那个「前世的自己」的所作所为，像在听一个陌生人的故事，胸口却莫名发闷。你郑重致歉，对方沉默良久：「……你倒比他像个人。」',
          [ins(15), rel({ grudge: -40 }), mood(-5), karma(3)], { heart: 0.03 }),
        o(3, '说到恨处，对方再按捺不住。', [ins(8), fight('npc', 2, 'elite', [npc('kill'), loot('human', 2)], [inj(50), ls(-0.4), found(-1)], { title: '隔世之仇', lethal: true })]),
        o(1, '听到一半，你脑中轰然一响，一段不属于今生的记忆碎片浮了上来——连同那一世未竟的感悟。', [ins(25), demon(6), rel({ grudge: -20 })], { soul: 0.03 }),
      ]),
      c('「前世是前世，我是我。」不认这笔账，转身离开', [
        o(3, '对方没有追上来，只在背后冷冷道：「因果不是你不认，就不存在的。」', [mood(-4), later('karma_past_foe', 3, 8)]),
        o(3, '一道劲风自背后袭来。', [inj(20), fight('npc', 2, 'elite', [npc('kill'), loot('human', 2)], [inj(45), ls(-0.4)], { title: '隔世之仇' })]),
      ]),
    ],
  },
  {
    id: 'karma_past_friend', title: '隔世重逢',
    text: '{npc}在人群中望见你，手里的东西「啪」地掉在地上。对方踉跄着走近，眼眶泛红，伸出手又不敢碰你：「……是你吗？你身上的气息，和那个人一模一样。我以为……我以为这辈子再也见不到了。」',
    when: ['karma'], w: 1, npc: 'friend',
    choices: [
      c('「我不记得了。但你愿意讲给我听吗？」', [
        o(4, '你们找了间茶肆。{npc}讲了一下午，讲那个「你」的喜好、脾气、做过的傻事。你听着听着，竟觉得那些事，本就该是你做的。', [days(1), mood(15), ins(12), rel({ favor: 40, trust: 40 })]),
        o(2, '说到某件旧事，你脱口接了下半句。两人都愣住了。前世的记忆像水底的石头，被这场重逢搅动，浮上来一角。', [days(1), mood(15), ins(25), xp(150), rel({ favor: 50, trust: 50 })], { soul: 0.03 }),
      ]),
      c('「你认错人了。」', [
        o(3, '{npc}的手垂了下去，勉强笑了笑：「……是，是我唐突了。」对方走出很远，还回头望了一眼。', [mood(-6), rel({ favor: -10 })]),
        o(2, '「你前世托我保管了一样东西，说若有来生，让我还给你。」对方把一只旧匣子放在你手里，「认不认，都是你的。」', [loot('rare'), tech(), mood(5), rel({ favor: 20, trust: 30 })]),
      ]),
      c('「前世的情分，这一世我接着认。」', [
        o(1, '{npc}终于哭了出来，又笑着擦掉：「还是这副口气。」对方把替你守了一世的遗物交还，其中有你前世留给自己的话。', [loot('legacy'), ins(15), mood(18), demon(-8), rel({ favor: 60, trust: 60 }), hist('{name}与前世故人重逢，再续旧谊。')]),
      ]),
    ],
  },
];
