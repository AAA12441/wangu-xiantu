// 探索事件（一）：通用奇遇与凡人阶段的仙缘。
import type { EventDef } from '../../core/types';
import {
  c, o, item, loot, ls, xp, ins, inj, hp, life, attr, mood, demon, karma, rep, rel, tech, equip,
  fight, flag, later, hist, days, death, npc, path, found, sectRel,
} from './dsl';

export const EXPLORE_EVENTS: EventDef[] = [
  {
    id: 'ex_wounded_elder', title: '谷中残烛',
    text: '{region}深处一道无名山谷，乱石间倚坐着一名浑身浴血的修士。{npc}气息已如风中残烛，可那股残存的威压仍压得你喘不过气——至少是位元婴老怪。腰间的储物袋半敞着，隐隐透出宝光。',
    when: ['explore'], cond: { realmMin: 5, realmMax: 6, regionTypes: ['mountain', 'forest', 'cave'] },
    w: 4, once: true, npc: 'new', npcRealmOff: 2, art: 'scene_mount',
    choices: [
      c('倾尽丹药，为其护法疗伤', [
        o(5, '你守了整整一月，{npc}终于睁眼，深深看了你一眼：「这份因果，老夫记下了。」言罢化作一道遁光远去。',
          [days(30), npc('heal'), rel({ favor: 45, trust: 30, debt: 60 }), karma(8), mood(5), later('ka_saved_repay', 3, 12)], { karma: 0.2 }),
        o(2, '伤势稳住后，{npc}随手丢下一枚玉简作谢礼，眼神却在你身上多停了一瞬，像在掂量什么。你说不清那是感激还是别的。',
          [days(30), npc('heal'), rel({ favor: 15, debt: 30 }), karma(6), tech(), later('ka_saved_betray', 2, 8)], { luck: -0.01 }),
        o(2, '疗伤至半，追杀{npc}的仇家循迹而至。对方只当你是同党，二话不说便下了杀手。',
          [days(12), fight('human', 3, 'elite',
            [npc('heal'), rel({ favor: 60, trust: 40, debt: 90 }), karma(10), loot('human'), later('ka_saved_repay', 2, 8)],
            [inj(45), ls(-0.3), npc('kill'), mood(-10)], { title: '护法之战' })], { power: -0.3 }),
      ], { hint: '耗时一月，且不知追杀他的人身在何处' }),
      c('不沾因果，转身离开', [
        o(6, '你绕开山谷继续赶路。修行路上，自保从来不是罪过——只是那双浑浊的眼睛，偶尔还会在入定时浮现。', [mood(-3)]),
        o(2, '数月后听闻那座山谷被人翻了个底朝天，一名筑基散修自此暴富。你摇摇头，各人有各人的缘法。', [mood(-5), ins(3)]),
      ]),
      c('趁其虚弱，夺取储物袋', [
        o(3, '你一把扯下储物袋飞身而退。{npc}连抬手的力气都没有，只是死死盯着你，把你的样貌刻进了眼底。袋中之物远超想象。',
          [loot('rare', 2, 4), ls(0.5), karma(-18), demon(6), rel({ grudge: 80 }), later('ka_kin_revenge', 1, 6)], { luck: 0.02 }),
        o(3, '指尖刚触到袋口，一道残存的本命剑气自{npc}袖中迸出。你捂着半边血肉模糊的身子逃出山谷，什么也没捞到。',
          [inj(55), hp(-0.5), karma(-12), rel({ grudge: 60 })], { luck: -0.01 }),
        o(2, '你下了狠手补上一击，将储物袋与其一身遗物尽数卷走。尸身上一枚命牌悄然碎裂，千里之外，有人睁开了眼。',
          [npc('kill'), loot('rare', 3, 4), loot('treasure', 1, 3), ls(0.5), karma(-30), demon(12), later('ka_kin_revenge', 1, 4, false)], { heart: -0.01 }),
        o(1, '垂死的老怪忽然笑了。元婴自爆的光芒吞没了整座山谷。', [death('贪图元婴修士遗物，死于其元婴自爆')], { luck: -0.03 }),
      ], { hint: '元婴修士纵是垂死，也可能有同归于尽的手段' }),
      c('隐匿气息，在暗处观望几日', [
        o(3, '第三日夜里，两道黑影摸入谷中补刀，与垂死的{npc}同归于尽。你在天亮前清扫了战场。',
          [days(3), npc('kill'), loot('human', 2, 3), loot('treasure', 1, 2), karma(-4)], { luck: 0.02 }),
        o(3, '{npc}调息三日，勉强恢复了几分元气，临走前朝你藏身之处瞥了一眼，丢下一句：「倒是个谨慎的。」',
          [days(3), npc('heal'), ins(6), rel({ favor: 5 })]),
        o(2, '你看着{npc}如何以残存灵力一寸寸接续断脉，那套行气法门竟让你对自身功法多了几分明悟。',
          [days(3), ins(15), xp(40)], { wu: 0.02 }),
        o(2, '来补刀的仇家神识一扫，先发现的却是你。「还有个看戏的？一并留下。」',
          [days(3), fight('human', 3, 'elite', [loot('human', 2, 2), ls(0.3)], [inj(40), ls(-0.4)])], { soul: -0.02 }),
      ]),
      c('传讯附近宗门，请其处置', [
        o(5, '宗门修士闻讯赶来，将{npc}抬回山门救治，记了你一份功劳。',
          [days(5), npc('heal'), rep('righteous', 8), rep('fame', 4), ls(0.15), sectRel(10), rel({ favor: 20, debt: 25 }), later('ka_sect_informed', 2, 6)]),
        o(2, '赶来的长老验过伤势，脸色一变：此人正是其宗门通缉多年的仇敌。你稀里糊涂领了一笔悬赏，也稀里糊涂结下一段说不清的因果。',
          [days(5), npc('kill'), ls(0.4), sectRel(15), karma(-5), later('ka_kin_revenge', 3, 9, false)]),
        o(2, '来的那位执事见财起意，打发你几块灵石便将人与储物袋一并带走。你事后越想越不对味。',
          [days(5), ls(0.05), mood(-6), ins(2)], { luck: -0.02 }),
      ]),
    ],
  },
  {
    id: 'ex_ancient_manual', title: '石匣古卷',
    text: '坍塌的石壁后露出一只尺许石匣，封泥上的符文早已黯淡。匣中是一卷不知什么兽皮鞣成的古册，字迹如刀刻，一眼望去竟有锋芒刺目之感。',
    when: ['explore'], cond: { realmMin: 3, regionTypes: ['ruin', 'cave', 'tomb', 'mountain'] }, w: 5, cd: 1800,
    choices: [
      c('就地盘膝，当场参悟', [
        o(4, '字字如钟，撞得你识海嗡鸣。再睁眼时已是七日之后，一门功法烙在了心里。', [days(7), tech(), ins(12)], { wu: 0.03 }),
        o(3, '古卷上的行气路线与你所学处处相冲，你强行推演，一口逆血喷在了兽皮上。', [days(3), inj(25), demon(5), ins(5)], { wu: -0.02 }),
        o(1, '参悟到一半，兽皮无火自燃，化作灰烬前将最后一段经文印入你的眉心——那不是功法，是一位前人毕生的感悟。',
          [days(5), ins(25), xp(120)], { luck: 0.03 }),
      ], { hint: '荒野之中无人护法，容易岔气' }),
      c('收入怀中，回去慢慢研读', [
        o(6, '你带走了古卷。稳妥是稳妥，只是离了此地的气机，卷上那股刺目的锋芒也淡了几分。', [tech()]),
        o(2, '兽皮离开石匣不过半个时辰便开始朽坏，你手忙脚乱地誊抄，仍只保住了一小半。', [loot('manual'), ins(4)], { luck: -0.02 }),
      ]),
      c('拓印一份，原物封回石匣', [
        o(5, '你将石匣重新封好推回壁中。后来者若有缘，自会再见到它。拓本虽失了神韵，根基倒还完整。',
          [tech(), karma(5), mood(4)]),
        o(2, '封匣之时，匣底暗格弹开，里面是留给「取之有度者」的一份薄礼。', [tech(), karma(5), loot('pill', 2), ls(0.15)], { karma: 0.4 }),
      ]),
    ],
  },
  {
    id: 'ex_dead_master_cave', title: '坐化洞府',
    text: '藤蔓掩着一扇石门，门后是间简朴洞府：石床、丹炉、一具盘坐的枯骨。枯骨膝上横着一柄锈剑，身前地面刻着几行小字：「后来者，叩首三次，可取案上之物。余者，莫动。」',
    when: ['explore'], cond: { realmMin: 4, regionTypes: ['mountain', 'cave', 'forest', 'island'] }, w: 4, cd: 2880, art: 'scene_cave',
    choices: [
      c('恭敬叩首，只取案上之物', [
        o(6, '三叩之后，石案上的禁制如水波散去。一只玉瓶、一枚玉简，是前辈留给后人的善意。', [loot('pill', 2), tech(), karma(3)]),
        o(2, '第三个头磕下去时，地砖微微一沉，一缕残念拂过你的识海：「不贪，可传。」', [loot('legacy'), ins(10), karma(3)], { heart: 0.02, karma: 0.2 }),
      ]),
      c('搜刮一空，连锈剑也带走', [
        o(3, '锈剑入手极沉，剑鞘内竟藏着一截未朽的剑胎。洞府里凡是能搬的你都搬了。', [loot('chest', 2), equip({ slot: 'weapon' }), karma(-6)], { luck: 0.02 }),
        o(4, '手刚碰到锈剑，枯骨眼窝里亮起两点幽火。洞府主人留下的后手，比留下的遗产多得多。',
          [fight('ghost', 2, 'elite', [loot('chest', 2), equip({ slot: 'weapon' }), karma(-6)], [inj(40), demon(8), karma(-6)], { title: '洞府残念' })]),
        o(2, '禁制发动，石门轰然落下。你花了大半个月才从里面凿出一条生路，收获倒也不算少。', [days(20), inj(15), loot('chest'), karma(-6)]),
      ], { hint: '主人明言「余者莫动」' }),
      c('推演洞府禁制，寻找暗室', [
        o(4, '你循着阵纹找到了丹炉后的暗室：主人真正的收藏在这里，叩首之礼不过是第一重筛选。', [days(6), loot('rare'), loot('manual'), path('formation', 1)], { wu: 0.02, soul: 0.02 }),
        o(3, '禁制远比看上去精深，你耗了十日一无所获，只得按规矩叩首取物。', [days(10), loot('pill'), ins(4)]),
      ], { req: { path: 'formation' }, hint: '需通阵道' }),
      c('为前辈收敛遗骨，封门离去', [
        o(5, '你将枯骨葬于洞外向阳处，立了块无字碑。下山时心头一片澄明。', [days(2), karma(8), mood(10), ins(6)]),
        o(1, '敛骨之时，一枚指骨上的戒指自行滑落在你掌心，怎么也放不回去。', [days(2), karma(8), mood(10), equip({ slot: 'storage' })], { karma: 0.4, luck: 0.02 }),
      ]),
    ],
  },
  {
    id: 'ex_ambush', title: '杀人夺宝',
    text: '林间忽然静得反常。{npc}从树后转出，把玩着手里的法器，笑得很和气：「道友这一路收获不小，在下都看在眼里。留下储物袋，你我各走各路，如何？」',
    when: ['explore', 'travel'], cond: { realmMin: 4 }, w: 6, cd: 1080, npc: 'new', npcRealmOff: 0,
    choices: [
      c('废话少说，手底下见真章', [
        o(1, '你不再多言，灵力已在掌中凝聚。{npc}叹了口气：「敬酒不吃。」', [fight('npc', 1, 'elite',
          [npc('kill'), loot('human', 2), ls(0.3), rep('fame', 3), later('ka_kin_revenge', 2, 8, false)],
          [inj(40), ls(-0.5), mood(-8)], { title: '劫道者' })]),
      ], { hint: '对方有备而来' }),
      c('破财消灾，交出部分灵石', [
        o(5, '{npc}掂了掂灵石，倒也守信，侧身让开了路：「识时务。后会有期。」', [ls(-0.35), mood(-6)]),
        o(2, '「就这点？」对方收了灵石，眼神反而更亮了。你这才明白，示弱只会让狼更饿。',
          [ls(-0.35), fight('npc', 1, 'elite', [npc('kill'), loot('human', 2), ls(0.5)], [inj(45), ls(-0.4)])], { luck: -0.02 }),
      ]),
      c('虚张声势：亮出宗门令牌或报上靠山', [
        o(4, '你语气平淡地报了个名号。{npc}的笑容僵了一瞬，拱拱手退入林中。', [mood(4), ins(2)], { heart: 0.03 }),
        o(3, '「巧了，我杀的就是有靠山的。」对方不退反进。',
          [fight('npc', 1, 'elite', [npc('kill'), loot('human', 2), ls(0.3)], [inj(45), ls(-0.5)])], { heart: -0.02 }),
      ]),
      c('祭出遁术，全力逃走', [
        o(5, '你头也不回地遁出三十里，身后的气息终于消失。', [mood(-3)], { bone: 0.02 }),
        o(3, '背后挨了一记狠的，你咬牙没有回头。', [inj(25), mood(-5)]),
        o(1, '慌不择路间你撞进一处无人知晓的小山坳，等追兵散去，才发现脚边生着几株灵药。', [loot('herb', 2), mood(3)], { luck: 0.04 }),
      ]),
    ],
  },
  {
    id: 'ex_herb_beast', title: '灵药与守护兽',
    text: '崖缝间一株灵药正值成熟，药香引得四周草木都朝它倾伏。离它三丈的岩石上，盘踞着一头闭目假寐的妖兽，尾尖一下一下地轻敲地面。',
    when: ['explore'], cond: { realmMin: 3, regionTypes: ['forest', 'mountain', 'island', 'forbidden'] }, w: 8, cd: 540, art: 'scene_forest',
    choices: [
      c('斩杀妖兽，名正言顺取药', [
        o(1, '你祭出法器，直取岩石上的妖兽。它尾尖一顿，睁开了竖瞳。', [fight('snake', 2, 'elite', [loot('herb', 3, 2), loot('core')], [inj(35)], { title: '守药妖蟒' })]),
      ], { hint: '守药妖兽通常强于同地带的同类' }),
      c('以饵食声东击西，引开它', [
        o(4, '妖兽追着饵食窜入林中。你摘下灵药，在它回头之前已在十里开外。', [loot('herb', 2, 2), item('pill_qi1', -1)], { wu: 0.02 }),
        o(3, '它只瞥了一眼饵食，目光便落回你身上。畜生修到这份上，比人还精。', [fight('snake', 2, 'elite', [loot('herb', 3, 2), loot('core')], [inj(35)])]),
      ], { req: { hasItem: 'pill_qi1' }, hint: '消耗一枚养气丹作饵' }),
      c('潜伏等待，等它离巢饮水', [
        o(4, '你在下风处趴了五天五夜。第六日清晨它终于离开，你只取了药，没动它的窝。', [days(6), loot('herb', 2, 2)], { heart: 0.02 }),
        o(2, '你等来的不是时机，而是另一伙采药人。他们惊动了妖兽，两败俱伤，倒让你捡了个现成。', [days(4), loot('herb', 2, 2), loot('human'), karma(-2)], { luck: 0.03 }),
        o(2, '等到第八日，灵药过了药时，花落香散。妖兽懒洋洋地把残株一口吞了。', [days(8), mood(-5)], { luck: -0.02 }),
      ]),
      c('只采崖边伴生的寻常药草', [
        o(1, '你远远绕开妖兽，采了些伴生药草。它掀了掀眼皮，没有理你。', [loot('herb')]),
      ]),
    ],
  },
  {
    id: 'ex_old_array', title: '误触古阵',
    text: '脚下一块青砖微微下陷，四周地面随即亮起纵横交错的光纹。雾气自八方涌来，来路已不可辨——你踏进了一座不知沉睡了多少年的古阵。',
    when: ['explore'], cond: { realmMin: 4, regionTypes: ['ruin', 'forbidden', 'tomb', 'battlefield'] }, w: 6, cd: 1080, art: 'scene_ruin',
    choices: [
      c('以力破巧，轰击阵壁', [
        o(3, '阵法年久失修，被你硬生生砸开一道缺口。阵基里嵌着的灵石还剩些残余。', [ls(0.2), loot('ore')], { power: 0.5 }),
        o(4, '每一击都被原样弹回。等阵法灵力自行耗尽，你已遍体鳞伤。', [inj(30), days(4)], { power: -0.4 }),
      ], { hint: '古阵多有反震之能' }),
      c('静心推演生门所在', [
        o(4, '雾中的光纹渐渐在你眼里有了次序。七步之后，你站在了阵眼上，顺手收走了镇阵之物。', [days(3), loot('treasure'), ins(8), path('formation', 1)], { wu: 0.03, soul: 0.01 }),
        o(3, '你走错了三次，被幻象折腾得心神俱疲，总算摸了出来。', [days(6), mood(-6), ins(4)]),
        o(1, '推演到深处，你忽然看懂了布阵者的心思：这不是杀阵，是一份留给后人的考题。', [days(5), ins(18), loot('manual')], { wu: 0.04 }),
      ]),
      c('往阵眼里填灵石，令其过载', [
        o(5, '古阵吃饱了灵石，光纹大盛而后寸寸崩裂。破财，但是省心。', [ls(-0.2), loot('ore', 2)]),
        o(2, '灵石填进去如泥牛入海。这阵比你想的贪得多，你被困了半个月才等到它自行沉寂。', [ls(-0.3), days(15)], { luck: -0.02 }),
      ]),
      c('原地打坐，等阵法自行平息', [
        o(5, '一连十日，雾气终于散去。你毫发无伤，只是白白耗了光阴。', [days(10), xp(8)]),
        o(1, '阵中灵气被聚而不散，在这里打坐竟比洞府还快上几分。', [days(10), xp(60)], { luck: 0.03 }),
      ]),
    ],
  },
  {
    id: 'ex_inherit_trial', title: '传承试炼',
    text: '石殿正中悬着三盏青铜古灯，分别刻着「心」「力」「悟」。一道苍老的声音自虚空响起：「择一灯而入。过，则得吾道；不过，则留下些东西再走。」',
    when: ['explore', 'secret'], cond: { realmMin: 5, regionTypes: ['ruin', 'tomb', 'forbidden', 'star'] }, w: 3, once: true, art: 'scene_ruin',
    choices: [
      c('入「心」灯：直面本心', [
        o(4, '幻境里你把最不愿回想的那一日又过了一遍，这一次没有躲。灯灭，传承落于掌心。',
          [loot('legacy'), tech({ kind: 'legacy' }), demon(-10), hist('{name}于古殿中通过问心试炼，得一脉传承。')], { heart: 0.04 }),
        o(4, '你在幻境中沉沦了不知多久，醒来时冷汗浸透衣衫，心底多了一道影子。', [demon(15), mood(-10), days(10)], { heart: -0.03 }),
      ], { hint: '道心不坚者会种下心魔' }),
      c('入「力」灯：与守殿之灵一战', [
        o(1, '你踏入灯影，一尊丈许高的石像自殿壁中走了出来。', [fight('golem', 3, 'boss',
          [loot('legacy'), tech({ kind: 'legacy' }), rep('fame', 5), hist('{name}于古殿中击败守殿之灵，得一脉传承。')],
          [inj(50), found(-2)], { title: '守殿之灵' })]),
      ], { hint: '守殿之灵远强于你，败则伤及道基' }),
      c('入「悟」灯：参一幅残缺道图', [
        o(4, '残图在你眼中自行补全。那位前辈缺的那一笔，原来要由后人来添。',
          [days(20), loot('legacy'), tech({ kind: 'legacy' }), ins(20), hist('{name}于古殿中补全道图，得一脉传承。')], { wu: 0.04 }),
        o(4, '你枯坐三月，寿元白白流逝，道图依旧是一团乱麻。', [days(90), life(-1), ins(6)], { wu: -0.03 }),
      ], { hint: '参悟不成，徒耗光阴寿元' }),
      c('自知斤两，行礼退出', [
        o(1, '那声音似乎笑了一声：「知止，也算一种悟。」一缕清气送你出殿。', [ins(5), mood(3)]),
      ]),
    ],
  },
  {
    id: 'ex_rival', title: '狭路天骄',
    text: '同一处机缘地，你与{npc}几乎同时落下身形。对方衣袂纤尘不染，周身灵光内敛，显然出身不凡。四目相对，彼此都从对方眼里看出了打量。',
    when: ['explore', 'secret'], cond: { realmMin: 4 }, w: 5, cd: 1440, npc: 'new', npcRealmOff: 0,
    choices: [
      c('「久闻大名，请赐教。」', [
        o(1, '{npc}眼中一亮，抬手作了个「请」的姿势。', [fight('npc', 1, 'elite',
          [rep('fame', 8), ins(10), rel({ favor: 10, trust: 10 }), later('ka_rival_again', 3, 10)],
          [inj(20), ins(6), mood(-5), rel({ favor: 5 }), later('ka_rival_again', 3, 10)], { title: '天骄之争' })]),
      ], { hint: '天骄的战力不可以常理度之' }),
      c('坐而论道，印证所学', [
        o(5, '你们从午后谈到星斗满天。临别时{npc}难得露出笑意：「下次见面，希望你我都还活着。」',
          [days(1), ins(12), rel({ favor: 25, trust: 15 }), later('ka_rival_again', 3, 10)], { wu: 0.02 }),
        o(2, '话不投机。{npc}的每一句都高高在上，你憋了一肚子火，对方大约也是。', [mood(-5), rel({ favor: -10 })], { heart: -0.01 }),
      ]),
      c('提议联手探索，所得平分', [
        o(4, '有{npc}在侧，沿途凶险迎刃而解。分润时对方半分不多取。', [days(5), loot('treasure'), loot('herb'), rel({ favor: 20, trust: 25 })], { luck: 0.02 }),
        o(2, '最后一件宝物只有一份。{npc}看了你一眼，先动了手。', [days(5), loot('herb'), inj(20), rel({ favor: -30, grudge: 30 }), later('ka_rival_again', 2, 6)]),
      ]),
      c('不争一时，避其锋芒', [
        o(1, '你拱了拱手，转身另寻去处。{npc}在背后轻声道：「倒是可惜。」', [mood(-2)]),
      ]),
    ],
  },
  {
    id: 'ex_sleeper', title: '沉眠者',
    text: '地宫尽头是一口倒悬的青铜棺，九条锁链自穹顶垂下将它缚住，其中三条已经锈断。棺中传来极缓极沉的心跳，每跳一下，你的气血便跟着一滞。棺旁石台上，供着一枚光华流转的古玉。',
    when: ['explore'], cond: { realmMin: 6, regionTypes: ['forbidden', 'tomb', 'ruin'] }, w: 3, once: true, art: 'scene_forbidden',
    choices: [
      c('斩断剩余锁链，放它出来', [
        o(3, '棺盖滑开，一道模糊的身影坐起，望了你许久：「……多少年了。小辈，本座欠你一次出手。」',
          [flag('sleeper_freed'), karma(-5), ins(15), hist('{name}于禁地中放出了一位被封印的古老存在。'), later('ka_sleeper_wakes', 5, 20, false)], { luck: 0.02 }),
        o(3, '出来的东西没有神智，只有饥饿。', [fight('ghost', 4, 'boss', [loot('boss'), loot('legacy')], [inj(60), life(-10), demon(15)], { title: '棺中凶物', lethal: true })]),
      ], { hint: '封印之物善恶难料，可能当场殒命' }),
      c('取走古玉，立刻离开', [
        o(3, '古玉入手温润，是一块上好的养魂之物。你走出很远，那心跳声仍在耳边。', [loot('rare'), later('ka_sleeper_wakes', 5, 20, false)], { luck: 0.02 }),
        o(3, '古玉离台的一瞬，又一条锁链崩断。棺中伸出一只手，隔空在你胸口按了一下。', [loot('rare'), inj(45), life(-5), later('ka_sleeper_wakes', 3, 10, false)]),
        o(1, '那枚古玉正是最后的镇物。', [death('取走禁地镇物，为棺中凶物所杀')], { luck: -0.03 }),
      ], { hint: '那或许是镇压之物，极度危险' }),
      c('以自身灵力修补锁链上的符文', [
        o(5, '你耗去大半修为温养符文，断链重新亮起微光。冥冥之中，似有一份功德落在身上。', [days(15), xp(-60), karma(15), ins(12), rep('righteous', 6)]),
        o(2, '符文补全的刹那，布下封印的那位留在链中的一缕剑意认可了你。', [days(15), xp(-60), karma(15), tech({ kind: 'divine' })], { karma: 0.4, wu: 0.02 }),
      ], { hint: '损耗自身修为' }),
      c('屏息后退，当作从未来过', [
        o(1, '你一步一步退出地宫，用碎石堵死了入口。有些东西不该由你来决定。', [mood(-3), ins(4)]),
      ]),
    ],
  },
  {
    id: 'ex_forest_fox', title: '兽夹里的白狐',
    text: '猎户的铁夹咬住了一只通体雪白的小狐，后腿血肉模糊。它不叫也不挣扎，只用一双过分清亮的眼睛望着你——那不像是野兽的眼神。',
    when: ['explore', 'travel'], cond: { regionTypes: ['forest', 'mountain', 'road'] }, w: 5, once: true, art: 'scene_forest',
    choices: [
      c('掰开兽夹，为它包扎放生', [
        o(6, '白狐一瘸一拐走出几步，回头朝你点了三下头，没入林中。', [karma(6), mood(6), later('ka_fox_repay', 2, 10, false)]),
        o(2, '包扎时它忽然在你手背上舔了一下，一丝清凉顺着手臂直入眉心。', [karma(6), attr('luck', 1), later('ka_fox_repay', 2, 10, false)], { luck: 0.02 }),
      ]),
      c('这身皮毛值不少钱', [
        o(5, '你提着狐皮进了城。皮货商多给了三成价钱，说从没见过这样好的白毛。', [ls(0.25), karma(-8)]),
        o(2, '刀落下的一刻，林子深处传来一声凄厉长啸。此后数月，你总觉得暗处有东西在看着你。', [ls(0.25), karma(-12), demon(5), mood(-8)]),
      ]),
      c('带回去养着', [
        o(4, '它在你身边养了一冬的伤。开春那天窗台上多了一株带露的灵草，狐已不见踪影。', [days(3), karma(4), loot('herb', 1, 2), later('ka_fox_repay', 3, 10, false)]),
        o(2, '养到第三天它便咬断绳子跑了，临走还叼走了你一袋干粮。', [mood(-2), karma(2)]),
      ]),
    ],
  },
  {
    id: 'ex_trib_witness', title: '观劫',
    text: '天色骤暗，方圆百里的云气朝着远处一座孤峰汇聚成漩。峰顶有人负手而立，衣袍猎猎——有修士要在此地渡劫。雷光在云层里翻滚，连你这里的空气都带着焦味。',
    when: ['explore', 'travel'], cond: { realmMin: 4, regionTypes: ['mountain', 'forbidden', 'island', 'road'] }, w: 4, cd: 3600, art: 'trib_thunder',
    choices: [
      c('靠近些，观摩天劫道韵', [
        o(4, '每一道雷落下，你都看清了一点天地运转的纹路。劫云散时，你也仿佛被洗过一遍。', [ins(18), xp(60), days(1)], { wu: 0.02 }),
        o(3, '一道溢散的劫雷把你当成了同党。', [inj(35), ins(10), hp(-0.4)], { luck: -0.03 }),
        o(1, '天劫的气机牵动了你自身的瓶颈，你就地坐下，借着雷威松动了关隘。', [ins(15), xp(200)], { luck: 0.03, bone: 0.01 }),
      ], { hint: '天劫会波及靠近者' }),
      c('远远观望，等一个结果', [
        o(5, '那人撑过了最后一道雷，长啸声传出百里。你朝孤峰遥遥一礼，心中对前路多了几分笃定。', [ins(6), mood(8)]),
        o(3, '第七道雷之后，峰顶再无人影。风里飘来一点灰烬。你默立良久。', [ins(8), mood(-6), demon(2)]),
      ]),
      c('等劫云散去，上峰顶看看', [
        o(3, '渡劫者已成功离去，峰顶被劫雷淬炼过的山石里凝出了几块雷纹矿。', [days(1), loot('ore', 2, 2)], { luck: 0.02 }),
        o(3, '焦土中只剩一只残破的储物袋。你收起遗物，就地为其立了衣冠冢。', [days(1), loot('human', 2, 2), karma(2)]),
        o(2, '那人渡劫成功却虚弱至极，见有人靠近，不由分说便出了手。', [fight('human', 3, 'elite', [loot('human', 2, 3), karma(-6)], [inj(40)])], { luck: -0.02 }),
      ]),
      c('此地不宜久留', [
        o(1, '你转身便走。背后雷声连绵，像是在为谁送行。', []),
      ]),
    ],
  },
  // ───────── 凡人阶段：仙缘初现 ─────────
  {
    id: 'ex_m_warm_stone', title: '会发热的石头',
    text: '溪水里有块鸽蛋大的青白石头，在一片卵石中毫不起眼，可握在手心却是温的，像揣着一只刚出壳的雏鸟。附近的草，也比别处绿得多。',
    when: ['explore'], cond: { realmMax: 3, regionTypes: ['forest', 'mountain', 'mine', 'road'] }, w: 8, once: true, art: 'scene_forest',
    choices: [
      c('贴身收好，每夜握着它入睡', [
        o(5, '一连半月，你夜夜梦见自己浮在温水里。醒来时耳聪目明，连多年的旧伤都不疼了。', [item('lingshi_ore', 1), xp(30), flag('knows_qi')]),
        o(2, '某夜石头在你掌心化成了粉末。那一瞬间，你分明「看见」了屋外每一片叶子上的露水。', [xp(60), ins(5), attr('soul', 1), flag('knows_qi')], { wu: 0.03 }),
      ]),
      c('拿去城里找当铺掌眼', [
        o(4, '朝奉看了一眼便变了脸色，压低声音开了个你一年都挣不到的价。你这才知道，世上有种东西叫「灵石」。', [ls(1.5), flag('knows_qi')]),
        o(3, '朝奉说是块不值钱的暖玉，给了几个铜板。出门时你看见他把石头揣进了自己怀里。', [ls(0.2), mood(-3)], { wu: -0.02 }),
      ]),
      c('顺着溪水往上游找', [
        o(3, '上游的崖壁裂缝里嵌着更多这样的石头，你挖了小半袋。', [days(2), item('lingshi_ore', 4), flag('knows_qi')], { luck: 0.03 }),
        o(3, '上游是处断崖，你失足滑了下去，石头也不知丢到了哪里。', [days(2), inj(20)], { luck: -0.02 }),
        o(2, '裂缝深处有东西在呼吸。你没敢再往里，只捡了洞口的两块。', [item('lingshi_ore', 2), flag('knows_qi')]),
      ]),
    ],
  },
  {
    id: 'ex_m_cliff_bones', title: '崖下枯骨',
    text: '你被一场山雨逼进崖下的浅洞，却见洞里早有一位「住客」：一具靠着石壁的枯骨，衣衫朽烂，指骨间仍攥着一本油布包裹的薄册。',
    when: ['explore'], cond: { realmMax: 3, regionTypes: ['mountain', 'forest', 'cave'] }, w: 7, once: true, art: 'scene_cave',
    choices: [
      c('取下薄册，就着火光翻看', [
        o(5, '册上画着一个个盘坐的小人，身上标着红线。你照着第一幅图坐了一夜，小腹竟生出一股暖流。', [tech({ grade: 1, kind: 'main' }), flag('knows_qi'), ins(3)]),
        o(2, '这不是武功秘籍——扉页写着「引气」二字。你隐约明白，自己摸到了另一个世界的门缝。', [tech({ grade: 2, kind: 'main' }), flag('knows_qi'), ins(5)], { luck: 0.03, wu: 0.02 }),
      ]),
      c('先将枯骨入土为安', [
        o(5, '你用柴刀刨了个浅坑。捧起头骨时，一枚乌黑的铁牌从颈骨间掉了出来，背面刻着「升仙」二字。',
          [days(1), karma(5), tech({ grade: 1, kind: 'main' }), item('token_shengxian', 1), flag('knows_qi')], { karma: 0.4, luck: 0.01 }),
        o(4, '你葬了他，取了薄册，对着土堆磕了个头。雨停了。', [days(1), karma(5), tech({ grade: 1, kind: 'main' }), flag('knows_qi')]),
      ]),
      c('死人的东西晦气，等雨停就走', [
        o(1, '雨歇后你下了山。许多年后想起那本油布包着的册子，仍会愣一会儿神。', [mood(-2)]),
      ]),
    ],
  },
  {
    id: 'ex_m_immortal_duel', title: '天上人',
    text: '两道流光自天际追逐而来，在你头顶的云层里撞在一起。雷火倾泻，半座山头被生生削平。你趴在石缝里，终于确信了一件事：世上真的有仙人。',
    when: ['explore', 'travel'], cond: { realmMax: 3 }, w: 5, once: true, art: 'scene_mount',
    choices: [
      c('等他们走远，去那片焦土上找找', [
        o(3, '焦土里嵌着一块巴掌大的令牌，非金非木，上书「升仙」。你不知道它是什么，只知道该把它藏好。', [item('token_shengxian', 1), flag('knows_qi')], { luck: 0.03 }),
        o(4, '你捡到几片烧得变形的碎铁，和一小瓶滚落在草丛里的丹丸。', [loot('pill'), item('ore1', 2), flag('knows_qi')]),
        o(2, '残留的雷火舔了你一口，半条手臂至今还留着树枝状的疤。', [inj(30), flag('knows_qi')], { luck: -0.03 }),
      ], { hint: '仙人斗法之地，余威犹在' }),
      c('朝着落败者坠落的方向追去', [
        o(3, '坠地的仙人已经没了气息。你在他身上摸出一只小袋，怎么也打不开，却舍不得扔。', [days(1), loot('human', 1, 4), item('token_shengxian', 1), flag('knows_qi'), karma(-2)], { luck: 0.02 }),
        o(3, '那人还活着。他看了你一眼，抬手一指，你便什么都不知道了。醒来已是三日后，头疼欲裂，那片记忆缺了一块。', [days(3), inj(10), mood(-5)]),
        o(1, '胜者去而复返，正撞见蹲在尸身旁的你。凡人的命，在仙人眼里不比草芥重多少。', [death('窥探仙人遗物，被随手抹杀')], { luck: -0.04 }),
      ], { hint: '对仙人而言，凡人与蝼蚁无异' }),
      c('把这一幕记在心里，回去再不甘做凡人', [
        o(1, '那两道流光在你心里烧了很久。从这天起，你练功比谁都狠。', [xp(20), attr('heart', 1), flag('knows_qi')]),
      ]),
    ],
  },
  {
    id: 'ex_m_herb_elder', title: '采药老人',
    text: '山道上一位背着竹篓的老人崴了脚，坐在石头上揉着脚踝，见了你便笑：「后生，搭把手，背老汉下山，篓里的东西分你一半。」竹篓里不过是些寻常草根。',
    when: ['explore', 'travel'], cond: { realmMax: 3, regionTypes: ['mountain', 'forest', 'road'] }, w: 6, once: true, npc: 'new', npcRealmOff: 4,
    choices: [
      c('二话不说，背他下山', [
        o(5, '老人一路絮叨哪座山的哪面坡长什么草。到了山脚你才发觉，这三十里山路，背上的人轻得像一片叶子。他当真分了你半篓草根——每一根都泛着淡淡的光。',
          [days(1), loot('herb', 3, 3), karma(4), rel({ favor: 25 }), flag('knows_qi')]),
        o(2, '临别时老人捏了捏你的肩胛骨，沉吟片刻，从怀里摸出一块铁牌：「三年后山门大开，拿着它来，就说是采药的老陆让你来的。」',
          [days(1), loot('herb', 2, 3), karma(4), item('token_shengxian', 1), rel({ favor: 35, trust: 15 }), flag('knows_qi')], { bone: 0.03, luck: 0.02 }),
      ]),
      c('先问清楚篓里的东西值不值钱', [
        o(1, '老人哈哈一笑：「值钱，也不值钱。」他自己站起身，脚步稳得很，几步便消失在山道拐角。你站在原地，隐约觉得错过了什么。', [mood(-4), ins(2)]),
      ]),
      c('荒山野岭，小心有诈，绕道走', [
        o(1, '你绕了远路。谨慎些总没错，只是那老人的笑声，在山谷里回荡了很久。', [days(1)]),
      ]),
    ],
  },
  {
    id: 'ex_road_bandits', title: '剪径',
    text: '几根绊马索横在道上，五六个汉子提着朴刀从坡后转出来，为首的脸上有道蜈蚣似的疤：「此山是我开——算了，懒得念。钱留下，人滚。」',
    when: ['explore', 'travel'], cond: { realmMax: 4, regionTypes: ['road', 'forest', 'mountain'] }, w: 7, cd: 540,
    choices: [
      c('拔刀', [
        o(1, '你的刀出鞘半寸，对面便已一拥而上。', [fight('human', -1, 'normal',
          [ls(0.4), loot('human'), rep('fame', 2), karma(2)],
          [inj(30), ls(-0.6)], { title: '山贼', n: 3 })]),
      ], { hint: '对方人多' }),
      c('把钱袋扔过去', [
        o(5, '刀疤脸掂了掂钱袋，挥挥手让开了路。', [ls(-0.4), mood(-4)]),
        o(1, '「兄弟们也不容易。」刀疤脸数出几枚铜钱丢还给你当盘缠。盗亦有道，倒叫你哭笑不得。', [ls(-0.3)], { luck: 0.02 }),
      ]),
      c('「几位好汉，可缺个入伙的？」', [
        o(3, '你跟着他们上山喝了三天酒，摸清了寨子的底细，趁夜卷走了库里最值钱的几样东西。', [days(4), ls(0.6), loot('equip'), karma(-4), rep('fame', -1)], { wu: 0.02, heart: 0.01 }),
        o(3, '刀疤脸笑着递来一碗酒。酒里下了蒙汗药。', [days(2), ls(-0.8), inj(15)], { wu: -0.02 }),
      ], { hint: '与虎谋皮' }),
    ],
  },
];
