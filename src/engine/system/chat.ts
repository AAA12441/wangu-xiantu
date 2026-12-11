// IntentParser + ChatEngine：本地规则引擎。识别问题意图与实体（含同义说法、上下文指代），
// 调用真实的游戏判断逻辑生成回答。无法理解时如实说明并给出相近问题，不编造不存在的内容。
import type { GameState, NPC } from '../../core/types';
import { REGION } from '../../data/regions';
import { REALMS, WORLDS, lvName, lvOf, realmName, realmGrade, MAX_REALM, RANK_NAMES } from '../../data/realms';
import { ITEM, EQUIP, BEAST } from '../../data/items';
import { TECH, TECHS } from '../../data/techniques';
import { SECT, SECTS, SECT_KIND_NAMES } from '../../data/sects';
import { ROOT, PHYSIQUE, TALENT, PATH, LAW, TRIB, ATTR_NAMES, ATTR_DESC, pathLv, lawTotal, ELEM_NAMES } from '../../data/traits';
import { SITE_KIND, SVC_NAMES } from '../../data/sites';
import { fmt } from '../../core/fmt';
import { shortDate } from '../../core/time';
import { eta } from '../time';
import { breakInfo, cultRate, techFits } from '../cultivate';
import { hasMarket, buyPrice, shopTechs, shopEquips, travelDays, portalBlock } from '../actions';
import { marketStock, regionDanger, sectPower } from '../world';
import { canJoin, promoteInfo, sectTechs, sectShop, foundCost } from '../sect';
import { estimateWinRate } from '../combat';
import { attitude } from '../relations';
import { gearOf, equippedList } from '../player';
import { planRoute, moveModes, MOVE_NAMES, siteDanger, kindOf, siteName, siteSvcs, siteState } from '../sites';
import { analyzePlayer, analyzeWorld, knows, npcStrength, type PlayerView, type WorldView } from './analyze';
import { recommend, CAT_NAMES } from './rank';
import { routeTo, daysToRealm } from './plan';
import { findEntities, itemSources, techSources, gradeLabel, siteOf, TERMS, type Ent } from './kb';
import { sysOf, CHAT_CAP, type SysLink, type SysCtx } from './state';

export interface Answer { text: string; links?: SysLink[]; sug?: string[]; intent: string }
interface Q { g: GameState; raw: string; text: string; ents: Ent[]; ctx: SysCtx; P: PlayerView; W: WorldView; first: (t: Ent['type']) => Ent | undefined }

// ───────── 意图 ─────────
type Intent = { id: string; re: RegExp[]; w?: number };
const I = (id: string, ...re: (string | RegExp)[]): Intent => ({ id, re: re.map(r => (typeof r === 'string' ? new RegExp(r) : r)) });
const INTENTS: Intent[] = [
  I('greet', /^(系统)?(你好|您好|在吗|在不在|嗨|哈喽|hello|hi|喂)(系统)?$|^系统$/),
  I('thanks', /^(谢谢|多谢|感谢|辛苦了|好的|明白了|知道了|收到)/),
  I('help', '你能做什么', '能问什么', '怎么用', '帮助', '有什么功能', '你是谁'),
  I('what_now', '应该做什么', '该做什么', '该干(什么|嘛|啥)?$', '干嘛', '干(什么|嘛|啥)好', '做(什么|啥)好', '下一步', '接下来', '怎么玩', '迷茫', '不知道(做|干)', '推荐(一下)?行动', '有什么建议', '给点建议', '现在做什么'),
  I('level_fast', '快速(提升|升级|提高|突破)', '(提升|提高|增长|涨)(境界|修为)', '怎么升级', '如何升级', '升级(快|最快)', '(境界|修为).{0,4}(快|最快)', '尽快突破', '(教我|怎么|如何|怎样)修炼'),
  I('tech_fit', '(适合|推荐|该练|该修|选|练)(什么|哪|啥)?.{0,6}功法', '功法.{0,6}(推荐|适合|选|哪个|哪门|好)', '练什么'),
  I('break_why', '突破.{0,6}(成功率|概率|几率|把握)', '为(什么|何).{0,6}(突破|失败)', '突破失败', '成功率(这么|太|很)?低'),
  I('break_can', '能(不能)?突破', '可以突破', '突破吗', '能否突破', '突破(的)?条件', '突破需要', '怎么突破'),
  I('cult_speed', '修炼(速度|效率)', '修炼(太|很|好)?慢', '(提高|加快|提升).{0,3}修炼', '修炼更快', '修为.{0,3}慢'),
  I('aptitude', '我(是|有)?(什么|啥)(灵根|体质|天赋)', '我.{0,2}(灵根|体质|天赋|资质)(是|怎么|如何|好)', '(我的)?(灵根|体质|天赋|资质|根骨).{0,6}(怎么样|如何|优势|好不好|强不强|有什么|是什么|特点)', '我的(灵根|体质|天赋|资质)'),
  I('improve_talent', '(改善|提升|提高|改变|改造|洗|增强).{0,4}(天赋|灵根|资质|体质|属性|悟性|根骨|气运)', '洗髓', '逆天改命', '伐毛洗髓'),
  I('lifespan', '寿元', '寿命', '延寿', '长寿', '老死', '快死', '活(得|更)?久', '还能活'),
  I('money', '灵石', '钱(不够|太少|用完|花光)', '赚钱', '挣钱', '没钱', '缺钱', '穷', '发财', '财富', '来钱', '收入', '搞钱', '最赚钱'),
  I('item_where', '(在哪|哪里|哪儿|何处|怎么|如何|怎样|去哪).{0,4}(获得|得到|买|弄|找|获取|入手|搞到|拿到)', '从哪', '哪里(有|能)(卖|买|得)', '来源', '哪(里|儿)有', /^.{2,10}在哪(里)?$/),
  I('herb_where', '(采集|采药|灵药|灵草|药材|草药|矿石|灵矿|挖矿).{0,6}(哪|何处|地方)', '哪(里|儿).{0,4}(采|挖|采集)', '附近.{0,4}(采|灵药|灵草|矿)'),
  I('better_gear', '(更好|更强|好的|升级|高阶|厉害).{0,4}(法宝|装备|武器|法器|灵器)', '(法宝|装备|武器).{0,6}(哪|获得|怎么|如何)', '装备(太)?差'),
  I('sellable', '(哪些|什么).{0,6}(卖|出售|变卖)', '可以(卖|出售)', '值钱', '卖掉'),
  I('explore_where', '(去哪|哪里|附近|周围).{0,6}(探索|历练|值得|好玩|去)', '值得.{0,4}(去|探索)', '推荐.{0,4}(地点|地方|去处)', '附近有什么', '去哪(里|儿)?$', '该去哪'),
  I('secret_q', '秘境', '洞天', '遗迹.{0,4}(开|关)'),
  I('sects_q', '(附近|有哪些|哪些|有什么|这里).{0,4}宗门', '宗门.{0,4}(适合|加入|拜|推荐)', '(加入|拜入|拜师|入门).{0,6}(哪|宗)', '哪个宗门', '拜师'),
  I('travel_how', '(怎么|如何|怎样)(去|前往|到达|走|过去)', '去.{0,8}(怎么走|路线)', '路线', '多远', '要走多久', '怎么过去'),
  I('danger_q', '危险', '安全吗', '凶险', '险地', '危不危险', '有危险'),
  I('news_q', '最近.{0,6}(发生|事|消息|新闻|动静)', '大事', '天下', '新闻', '重要事件', '修仙界.{0,4}(发生|怎么样|局势)', '局势'),
  I('fight_win', '打得过', '打赢', '能赢', '胜算', '打得赢', '战胜', '是对手', '赢吗'),
  I('power_up', '(提高|提升|增强|加强|增加).{0,4}(战力|战斗力|实力|攻击|伤害)', '战斗力', '变强', '更强'),
  I('gear_change', '(更换|换|穿|选|用).{0,4}(什么|哪件|哪个)?.{0,2}(装备|法宝|武器)', '装备.{0,4}(搭配|怎么选|换)'),
  I('why_lose', '(为什么|为何|怎么).{0,6}(输|败|打不过|死)', '输了', '老是输'),
  I('fight_flee', '(战斗|打|战|迎战)还是(逃|跑|撤)', '逃跑', '该不该打', '要不要打', '跑吗'),
  I('sect_promote', '长老', '晋升', '升职', '核心弟子', '真传', '升(到|为)?.{0,4}弟子', '宗门(地位|职位)'),
  I('found_sect', '(创建|建立|创立|开|自建).{0,4}(宗门|门派|山门|势力)', '开宗立派', '自立门户'),
  I('strong_sect', '(最强|最厉害|第一|排名|最大).{0,4}(宗门|势力|门派)', '宗门排(名|行)'),
  I('wars_q', '战争', '打仗', '交战', '开战', '宣战', '(势力|宗门).{0,4}(冲突|关系|争斗)'),
  I('analyze', '会(不会)?死', '安全吗我', '分析', '评估', '我的实力', '实力如何', '我怎么样', '我强吗', '我的状态', '看看我'),
  I('weak', '弱点', '短板', '缺点', '不足', '有什么问题'),
  I('plan_q', '计划', '规划', '路线图', '成长路线', '十年', '百年', '长期', '发展方向', '怎么发展'),
  I('lack', '(缺|缺少|需要|差).{0,4}(什么|啥|资源)', '最缺'),
  I('path_q', '成为.{0,6}(修|师)', '走.{0,4}(道|路线|流派)', '(想|要)当.{0,4}(修|师)', '流派', '道途'),
  I('cult_or_explore', '修炼还是.{0,4}(探索|出去|历练|出门)', '(探索|历练|出门)还是.{0,4}(修炼|闭关)', '闭关还是'),
  I('place_yield', '(能|可以)?(获得|得到|产出|出产|产什么|掉落|收获|有什么(东西|资源|好处))', '有什么好东西'),
  I('info_q', '是什么', '什么是', '有什么用', '作用', '介绍', '怎么用', '解释', '含义', '说明', '效果'),
];
/** 同义说法归一（只影响意图判断，不改原文的实体识别） */
const NORM: [RegExp, string][] = [[/怎样|咋样|咋/g, '怎么'], [/哪儿/g, '哪里'], [/可不可以/g, '能不能'], [/我该/g, '我应该'], [/仙石|晶石/g, '灵石'], [/修行/g, '修炼'], [/打不打得过/g, '打得过'], [/[吗呢呀啊吧哦]+$/g, '']];
const norm = (s: string) => { let t = s.toLowerCase().replace(/[\s?？!！,，。.、~～…:：;；"“”'‘’]/g, ''); for (const [a, b] of NORM) t = t.replace(a, b); return t; };
function scoreIntents(text: string): { id: string; s: number }[] {
  return INTENTS.map(it => ({ id: it.id, s: it.re.reduce((a, r) => { const m = text.match(r); return a + (m ? 1 + m[0].length * 0.15 : 0); }, 0) * (it.w ?? 1) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
}

// ───────── 回答工具 ─────────
const L = (label: string, nav: SysLink['nav'], confirm?: string): SysLink => ({ label, nav, confirm });
const pct = (x: number) => `${Math.round(x * 100)}%`;
const say = (intent: string, lines: (string | false | undefined | null)[], links: SysLink[] = [], sug: string[] = []): Answer => ({ intent, text: lines.filter(Boolean).join('\n'), links: links.slice(0, 4), sug: sug.slice(0, 3) });
const dangerWord = (gap: number) => (gap >= 8 ? '极其凶险，宿主几乎没有胜算' : gap >= 5 ? '凶险，远超宿主当前实力' : gap >= 2 ? '有一定风险' : gap >= -2 ? '与宿主实力相当' : '对宿主而言较为安全');

function placeOf(q: Q): { region?: string; site?: string } {
  const s = q.first('site'), r = q.first('region');
  if (s) return { site: s.id, region: s.id.split('#')[0] };
  if (r) return { region: r.id };
  if (/这里|此地|此处|当地|本地/.test(q.raw)) return { region: q.g.player.loc };
  return { site: q.ctx.site, region: q.ctx.region };
}
function describePlace(q: Q, pl: { region?: string; site?: string }, want: 'all' | 'danger' | 'yield' | 'travel' = 'all'): Answer {
  const g = q.g, p = g.player, lines: string[] = [], links: SysLink[] = [];
  if (pl.site) {
    const s = siteOf(g, pl.site); if (!s) return say('place', ['系统没有关于该地点的记录。']);
    const k = kindOf(g, s), d = siteDanger(g, s), st = siteState(g, s.id), here = s.region === p.loc;
    if (want === 'all') lines.push(`【${siteName(g, s)}】${REGION[s.region]?.name}的${k.name}。${k.desc}`);
    if (want === 'all' || want === 'danger') lines.push(`危险程度：约${lvName(d)}，${dangerWord(d - q.P.lv)}。`);
    if (want === 'all' || want === 'yield') {
      const svc = siteSvcs(g, s).filter(v => v !== 'hub').map(v => SVC_NAMES[v]);
      lines.push(`可做的事：${svc.join('、') || '暂无'}。`);
      if (st.res !== undefined) lines.push(`资源存量：约 ${Math.round(st.res * 100)}%${st.res < 0.25 ? '，已近枯竭' : ''}。`);
    }
    if (want === 'all' || want === 'travel') {
      if (here) { const md = moveModes(g).slice(-1)[0], r = planRoute(g, s, md); lines.push(r ? `${MOVE_NAMES[md]}前往约需 ${Math.max(1, Math.round(r.shichen))} 个时辰。` : '目前无法规划到达该处的路线。'); }
      else lines.push(`该地点位于${REGION[s.region]?.name}，需先前往该地区。`);
      links.push(here ? L('前往该地点', { t: 'site', site: s.id }) : L('前往' + REGION[s.region]?.name, { t: 'region', region: s.region }));
    }
    return say('place', lines, links, ['那里危险吗', '能获得什么', '怎么去']);
  }
  const id = pl.region; if (!id || !REGION[id] || !knows(g, id)) return say('place', ['系统没有关于该地点的记录。宿主可以先问「附近有什么值得探索的地方」。']);
  const r = REGION[id], dz = regionDanger(g, id);
  if (want === 'all') lines.push(`【${r.name}】${WORLDS[r.world].name}·${r.desc}`);
  if (want === 'all' || want === 'danger') lines.push(`危险程度：约${lvName(dz)}，${dangerWord(dz - q.P.lv)}。${(g.world.regions[id]?.chaos ?? 0) >= 30 ? '近来此地动荡不安。' : ''}`);
  if (want === 'all' || want === 'yield') {
    const gather = (r.gather ?? []).map(x => ITEM[x.item]?.name).filter(Boolean), beasts = (r.beasts ?? []).map(b => BEAST[b]?.name).filter(Boolean);
    if (gather.length) lines.push(`可采集：${gather.slice(0, 6).join('、')}。`);
    if (beasts.length) lines.push(`出没妖兽：${beasts.slice(0, 5).join('、')}（可得妖丹与材料）。`);
    const feats = r.feats.map(f => ({ market: '坊市', auction: '拍卖会', black: '黑市', inn: '客栈', portal: '传送阵', arena: '斗法台', guild: '任务堂', mine: '矿脉', herb: '药圃', work: '劳作', ascend: '飞升台' } as Record<string, string>)[f]).filter(Boolean);
    if (feats.length) lines.push(`设施：${feats.join('、')}。`);
    if (!gather.length && !beasts.length && !feats.length) lines.push('系统暂未掌握此地的物产信息。');
  }
  if (want === 'all' || want === 'travel') {
    if (id === p.loc) lines.push('宿主就在此地。');
    else { const d = travelDays(g, p.loc, id); const blk = portalBlock(g, REGION[p.loc], r); lines.push(d === null ? `目前无法直接前往${blk ? `：${blk}` : '（可能需要跨界传送）'}。` : `从${REGION[p.loc].name}出发约需 ${eta(d)}。`); if (d !== null) links.push(L('前往' + r.name, { t: 'region', region: id })); }
  }
  return say('place', lines, links, ['那里危险吗', '能获得什么', '怎么去']);
}

// ───────── 各意图的回答 ─────────
function topActions(q: Q, n = 5): Answer {
  const list = recommend(q.g, n); if (!list.length) return say('what_now', ['系统暂未检测到需要宿主立即处理的事项。可以继续修炼，或外出探索寻找机缘。'], [L('开始修炼', { t: 'act', act: 'cultivate' })]);
  return say('what_now', ['根据宿主当前状态，系统推荐：', ...list.map((a, i) => `TOP ${i + 1}：${a.title}（推荐指数 ${a.score}${a.success !== undefined ? `，成功率约 ${pct(a.success)}` : ''}）\n　${a.reason}`)], list.flatMap(a => a.links.slice(0, 1)), ['分析一下我的实力', '帮我制定修炼计划', '我最缺什么资源']);
}
function cultSpeed(q: Q): Answer {
  const r = cultRate(q.g), pos = r.parts.filter(x => x.v > 1).sort((a, b) => b.v - a.v).slice(0, 4), neg = r.parts.filter(x => x.v < 1).sort((a, b) => a.v - b.v).slice(0, 4), p = q.g.player;
  const tips: string[] = [];
  if (!p.mainTech && p.realm >= 3) tips.push('先获得主修功法');
  else if (q.P.tech && !q.P.tech.fits) tips.push(`换一门与${q.P.rootNames}灵根相合的功法（当前不合只有六成）`);
  if (q.P.techBehind) tips.push('主修功法品阶落后，换更高阶功法');
  if ((REGION[p.loc]?.qi ?? 1) < 1.2) tips.push('前往灵气更浓的地点（宗门、灵脉、洞府、灵气异常区）');
  if (!q.g.player.caves.length && p.realm >= 4) tips.push('开辟洞府并建聚灵阵');
  if (Object.keys(p.inv).some(id => ITEM[id]?.use?.t === 'xp')) tips.push('背包中有修炼丹药可服用');
  if (q.P.toxin >= 40) tips.push('丹毒偏高会削弱丹药效果，先化解丹毒');
  return say('cult_speed', [`宿主当前修炼效率 ×${r.total.toFixed(2)}。`, pos.length ? `助力：${pos.map(x => `${x.name}×${x.v.toFixed(2)}`).join('、')}` : '', neg.length ? `拖累：${neg.map(x => `${x.name}×${x.v.toFixed(2)}`).join('、')}` : '', tips.length ? `建议：${tips.join('；')}。` : '当前修炼条件已经不错，持之以恒即可。'], [L('查看功法', { t: 'page', page: 'techs' }), L('地区地图', { t: 'tab', tab: 'world' })], ['我适合修炼什么功法', '附近有什么值得探索的地方']);
}
function breakAns(q: Q, why: boolean): Answer {
  const P = q.P, b = P.biPill, p = q.g.player;
  if (P.maxed) return say('break', ['宿主已至超脱，前方再无境界。']);
  const lines: string[] = [];
  if (!P.full) lines.push(`宿主修为尚未圆满（${pct(P.xpPct)}），按当前效率约需 ${eta(P.daysToFull)}。`);
  if (P.bi.blockers.filter(x => !x.includes('修为')).length) lines.push(`突破障碍：${P.bi.blockers.filter(x => !x.includes('修为')).join('；')}。`);
  lines.push(`${P.bi.major ? `冲击${REALMS[P.bi.toRealm].name}` : '下一小境界'}当前成功率约 ${pct(b.chance)}${P.bi.pills.length ? '（已计入背包中的突破丹）' : ''}。`);
  const neg = b.parts.filter(x => x.v < 0).sort((a, c) => a.v - c.v), pos = b.parts.filter(x => x.v > 0 && !x.name.startsWith('冲击') && !x.name.includes('基础'));
  if (why || neg.length) { if (neg.length) lines.push(`拉低成功率的因素：${neg.map(x => `${x.name} ${Math.round(x.v * 100)}%`).join('、')}。`); if (pos.length) lines.push(`有利因素：${pos.map(x => `${x.name} +${Math.round(x.v * 100)}%`).join('、')}。`); }
  const tips: string[] = [];
  if (P.bi.major && p.realm >= 3 && p.insight < 60) tips.push(`积累瓶颈感悟（当前 ${Math.floor(p.insight)}%）`);
  if (P.bi.major && !P.bi.pills.length && P.pillFor) tips.push(`准备${ITEM[P.pillFor].name}（+${pct(ITEM[P.pillFor].breakPct ?? 0)}）`);
  if (p.injury > 0) tips.push('治好伤势'); if (p.demon >= 15) tips.push('压制心魔'); if (p.foundation < 60) tips.push('服固基丹稳固道基'); if (p.mood < 50) tips.push('调整心境');
  if (P.bi.trib) tips.push(`此次将引来天劫（${TRIB[P.bi.trib]?.name ?? '天劫'}），备好防御法宝、渡劫丹与疗伤丹`);
  if (tips.length) lines.push(`建议：${tips.join('；')}。`);
  return say(why ? 'break_why' : 'break_can', lines, [L('查看突破条件', { t: 'page', page: 'break' })], ['如何提高修炼速度', '筑基丹在哪里获得', '帮我规划成长路线']);
}
function techFit(q: Q): Answer {
  const g = q.g, p = g.player, roots = p.roots.map(r => r.elem), lines: string[] = [];
  lines.push(`宿主灵根：${q.P.rootNames}${p.roots.length === 1 ? '（单灵根）' : ''}。与灵根属性相合的主修功法效率最高，不合只有六成。`);
  if (q.P.tech) lines.push(`当前主修《${q.P.tech.name}》（${gradeLabel(q.P.tech.grade)}）${q.P.tech.fits ? '，与灵根相合' : '，与灵根不合'}${q.P.techBehind ? '，品阶已落后' : ''}。`);
  const ok = (id: string) => { const t = TECH[id]; return t && t.cult && t.reqRealm <= p.realm && techFits(p, id) && (!t.reqRoots || t.reqRoots.some(r => roots.includes(r))); };
  const shop = shopTechs(g).filter(x => ok(x.id)).sort((a, b) => TECH[b.id].grade - TECH[a.id].grade).slice(0, 3);
  const sect = sectTechs(g).filter(x => ok(x.id) && !p.techs[x.id]).slice(0, 3);
  const own = Object.keys(p.techs).filter(id => ok(id) && id !== p.mainTech && TECH[id].grade >= (q.P.tech?.grade ?? 0));
  if (own.length) lines.push(`宿主已学会、可改为主修的：${own.map(id => `《${TECH[id].name}》`).join('、')}。`);
  if (shop.length) lines.push(`此地坊市有售：${shop.map(x => `《${TECH[x.id].name}》${gradeLabel(TECH[x.id].grade)} ${fmt(x.price)} 灵石`).join('；')}。`);
  if (sect.length) lines.push(`宗门藏经阁可兑换：${sect.map(x => `《${TECH[x.id].name}》${x.cost} 贡献${x.ok ? '' : '（身份不足）'}`).join('；')}。`);
  if (!own.length && !shop.length && !sect.length) {
    const want = realmGrade(p.realm), ref = TECHS.filter(t => t.cult && t.grade <= want + 1 && t.grade >= want - 1 && t.reqRealm <= p.realm + 2 && (!t.reqRoots || t.reqRoots.some(r => roots.includes(r))) && techFits(p, t.id) && t.src.some(s => s === 'shop' || s.startsWith('sect:'))).slice(0, 3);
    lines.push(ref.length ? `附近暂无现成的合适功法。参考：${ref.map(t => `《${t.name}》（${techSources(g, t.id)}）`).join('；')}。` : '附近暂无现成的合适功法，可在其他坊市、宗门或秘境中寻找。');
  }
  return say('tech_fit', lines, [L('查看功法', { t: 'page', page: 'techs' }), ...(hasMarket(g) ? [L('前往坊市', { t: 'page', page: 'market' } as const)] : [])], ['如何提高修炼速度', '附近有哪些宗门']);
}
function aptitude(q: Q): Answer {
  const p = q.g.player, ph = PHYSIQUE[p.physique], lines: string[] = [];
  lines.push(`灵根：${p.roots.map(r => `${ROOT[r.elem]?.name}（纯度 ${Math.round(r.purity)}）`).join('、')}。${p.roots.length === 1 ? '单灵根专精，同属性功法效率极高。' : p.roots.length >= 4 ? '杂灵根修炼偏慢，但可修的功法更多。' : ''}`);
  if (ph) lines.push(`体质：${ph.name}——${ph.desc}${ph.mech ? `\n　机制：${ph.mech}` : ''}${ph.limit ? `\n　限制：${ph.limit}` : ''}`);
  if (p.talents.length) lines.push(`天赋：${p.talents.map(id => TALENT[id] ? `${TALENT[id].name}（${TALENT[id].desc}）` : id).join('；')}`);
  lines.push(`属性：${(Object.keys(ATTR_NAMES) as (keyof typeof ATTR_NAMES)[]).map(k => `${ATTR_NAMES[k]} ${p.attrs[k]}`).join('、')}。`);
  if (q.P.strengths.length) lines.push(`优势：${q.P.strengths.slice(0, 4).join('；')}。`);
  return say('aptitude', lines, [L('查看属性', { t: 'page', page: 'attrs' })], ['如何改善自己的天赋', '我适合修炼什么功法']);
}
function improveTalent(q: Q): Answer {
  const items = Object.values(ITEM).filter(i => i.use && ['attr', 'root', 'physique', 'foundation'].includes(i.use.t)).slice(0, 6);
  return say('improve_talent', ['先天资质很难改变，但并非没有办法：', ...items.map(i => `· ${i.name}：${i.desc}（来源：${i.from ?? '奇遇'}）`), '· 奇遇事件中也有洗髓、灵泉、天材地宝等机缘。', '· 道基可用固基丹弥补；心境、悟性的短板可以由功法、法宝与天时地利补足。'], [L('查看属性', { t: 'page', page: 'attrs' })], ['附近有什么值得探索的地方', '我的灵根和体质有什么优势']);
}
function lifespan(q: Q): Answer {
  const P = q.P, p = q.g.player, next = REALMS[Math.min(MAX_REALM, p.realm + 1)], lines: string[] = [];
  lines.push(`宿主现年约 ${Math.floor(P.age)} 岁，寿元上限 ${Math.round(P.lifeMax)} 年，剩余约 ${Math.floor(P.life)} 年。`);
  if (!P.maxed) lines.push(`突破至${next.name}，寿元上限可达约 ${next.life} 年——这是最有效的延寿方式。`);
  const pills = Object.values(ITEM).filter(i => i.use?.t === 'life'), held = pills.filter(i => (p.inv[i.id] ?? 0) > 0);
  if (held.length) lines.push(`背包中的延寿丹药：${held.map(i => `${i.name}×${p.inv[i.id]}`).join('、')}（每种一生至多服用 ${(held[0].use as { limit: number }).limit} 枚，已服 ${held.map(i => p.used[i.id] ?? 0).join('/')}）。`);
  const here = hasMarket(q.g) ? marketStock(q.g, p.loc).filter(x => ITEM[x.item]?.use?.t === 'life') : [];
  if (here.length) lines.push(`此地坊市有售：${here.map(x => `${ITEM[x.item].name} 约 ${fmt(buyPrice(q.g, x.item))} 灵石`).join('、')}。`);
  lines.push(`延寿丹药：${pills.map(i => i.name).join('、')}，来源多为炼丹、拍卖会与传承。`);
  return say('lifespan', lines, [L('查看突破条件', { t: 'page', page: 'break' }), ...(here.length ? [L('前往坊市', { t: 'page', page: 'market' } as const)] : [])], ['我现在能突破吗', '帮我规划成长路线']);
}
function money(q: Q): Answer {
  const g = q.g, p = g.player, P = q.P, reg = REGION[p.loc], ways: string[] = [], links: SysLink[] = [];
  if (P.sellValue > 0) { ways.push(`出售背包中多余的材料，约值 ${fmt(P.sellValue)} 灵石（${P.sellable.slice(0, 3).map(x => ITEM[x.id].name).join('、')}等）${hasMarket(g) ? '' : '，需到有坊市的地方'}`); if (hasMarket(g)) links.push(L('前往坊市', { t: 'page', page: 'market' })); }
  if (p.sect) { const t = p.sect.tasks.filter(x => !x.accepted || (x.progress ?? 0) >= (x.n ?? 1)); if (t.length) { ways.push(`宗门任务：${t.length} 个可接或可交付，报酬灵石与贡献`); links.push(L('查看任务', { t: 'tab', tab: 'sect' })); } }
  if (reg?.feats.includes('guild')) { ways.push('任务堂悬赏：报酬较高，但需要战斗'); links.push(L('接取悬赏', { t: 'act', act: 'bounty' }, '悬赏需要战斗，确定接取？')); }
  if (reg?.feats.includes('arena')) ways.push('斗法台：胜者得彩头');
  if (reg?.gather?.length) { ways.push(`此地可采集${reg.gather.slice(0, 3).map(x => ITEM[x.item]?.name).join('、')}，可自用或出售`); links.push(L('采集', { t: 'act', act: 'gather' })); }
  if (reg?.feats.includes('work') && p.realm < 5) { ways.push('劳作谋生：收入低但毫无风险'); links.push(L('开始劳作', { t: 'act', act: 'work' })); }
  if (pathLv(p.paths.alchemy) >= 1 || pathLv(p.paths.forge) >= 1) ways.push('炼丹 / 炼器后出售成品，技艺越高利润越大');
  if (q.W.secrets.length) ways.push(`秘境「${q.W.secrets[0].name}」中有宝物可得，风险较高`);
  return say('money', [`宿主现有 ${fmt(p.lingshi)} 灵石${P.wealthRatio < 0.3 ? '，对当前境界而言偏少' : ''}。按当前条件，可行的来源：`, ...(ways.length ? ways.map((w, i) => `${i + 1}. ${w}`) : ['此地缺少赚钱门路，建议前往有坊市、任务堂的城池。'])], links, ['我背包中的哪些物品可以出售', '附近哪里可以采集灵药']);
}
function itemWhere(q: Q): Answer {
  const e = q.first('item') ?? q.first('equip') ?? (q.ctx.item ? { type: 'item', id: q.ctx.item, name: ITEM[q.ctx.item]?.name ?? EQUIP[q.ctx.item]?.name ?? '', pos: 0, len: 0 } as Ent : undefined);
  if (!e) { const m = q.raw.replace(/\s/g, '').match(/^(.{2,10}?)(在哪|哪里|怎么|如何|从哪|去哪)/); return say('item_where', [m ? `系统的资料中没有关于「${m[1].replace(/^(请问|那|我想要|我要|我想)/, '')}」的记录，无法提供来源。系统不会编造不存在的东西。` : '宿主想找哪件物品？请说出它的名字，例如「筑基丹在哪里获得」。'], [], ['筑基丹在哪里获得', '如何获得更好的法宝']); }
  const g = q.g, p = g.player, id = e.id, d = ITEM[id] ?? EQUIP[id], lines: string[] = [];
  lines.push(`【${d.name}】${'slot' in d ? gradeLabel(d.grade, true) : gradeLabel(d.grade)}。${d.desc}`);
  lines.push(...itemSources(g, id));
  if (hasMarket(g) && ITEM[id]) { const st = marketStock(g, p.loc).find(x => x.item === id); lines.push(st ? `此地坊市现有 ${st.n} 份，约 ${fmt(buyPrice(g, id))} 灵石一份。` : '此地坊市目前无货。'); }
  const ss = sectShop(g).find(x => x.item === id); if (ss) lines.push(`宗门可用 ${ss.cost} 贡献兑换（需${RANK_NAMES[ss.rank]}）。`);
  if ((p.inv[id] ?? 0) > 0) lines.push(`宿主背包中已有 ${p.inv[id]} 份。`);
  return say('item_where', lines, [...(hasMarket(g) ? [L('前往坊市', { t: 'page', page: 'market' } as const)] : []), L('查看资源来源', { t: 'page', page: 'codex' })], [`${d.name}有什么用`]);
}
function herbWhere(q: Q): Answer {
  const g = q.g, p = g.player, reg = REGION[p.loc], lines: string[] = [], links: SysLink[] = [];
  const ore = /矿/.test(q.raw);
  const items = (reg?.gather ?? []).map(x => ITEM[x.item]).filter(i => i && (ore ? i.cat === 'ore' : i.cat !== 'ore'));
  if (items.length) { lines.push(`宿主所在的${reg.name}可采集：${items.map(i => i.name).join('、')}。`); links.push(L('就地采集', { t: 'act', act: 'gather' })); }
  const sites = q.W.sites.filter(s => siteSvcs(g, s.site).includes(ore ? 'mine' : 'gather')).sort((a, b) => (a.shichen ?? 99) - (b.shichen ?? 99)).slice(0, 3);
  if (sites.length) { lines.push(`附近已知的${ore ? '矿点' : '采集地'}：${sites.map(s => `${s.name}（${s.kind}，约 ${Math.max(1, Math.round(s.shichen ?? 1))} 时辰${s.res !== undefined && s.res < 0.3 ? '，资源将尽' : ''}）`).join('；')}。`); links.push(L('前往' + sites[0].name, { t: 'site', site: sites[0].site.id })); q.ctx.site = sites[0].site.id; }
  const far = q.W.links.filter(l => (REGION[l.region].gather ?? []).some(x => ITEM[x.item] && (ore ? ITEM[x.item].cat === 'ore' : ITEM[x.item].cat !== 'ore'))).slice(0, 3);
  if (far.length) lines.push(`相邻地区：${far.map(l => `${l.name}（${l.days} 天，${dangerWord(l.danger - q.P.lv)}）`).join('；')}。`);
  if (!lines.length) lines.push(`系统暂未发现附近可${ore ? '采矿' : '采药'}的地方。提升神识、多加探索，或前往山林、矿脉类地区。`);
  return say('herb_where', lines, links, ['那里危险吗', '附近有什么值得探索的地方']);
}
function betterGear(q: Q): Answer {
  const g = q.g, p = g.player, P = q.P, lines: string[] = [], links: SysLink[] = [];
  lines.push(`宿主已装备 ${equippedList(p).length} 件${P.gearGrade ? `，平均${gradeLabel(Math.round(P.gearGrade), true)}` : ''}；以${P.realmText}而言，${gradeLabel(P.wantGrade, true)}左右的器物较为合适。${P.emptySlots.length ? `空缺：${P.emptySlots.map(s => ({ weapon: '武器', armor: '护甲', robe: '法袍', accessory: '饰品' } as Record<string, string>)[s]).join('、')}。` : ''}`);
  if (P.unequipped) { lines.push(`背包中有 ${P.unequipped} 件可穿戴的器物尚未装备。`); links.push(L('查看装备', { t: 'page', page: 'gear' })); }
  const shop = shopEquips(g).filter(x => (EQUIP[x.def]?.reqRealm ?? 99) <= p.realm).sort((a, b) => EQUIP[b.def].grade - EQUIP[a.def].grade).slice(0, 3);
  if (shop.length) { lines.push(`此地坊市：${shop.map(x => `${EQUIP[x.def].name}（${gradeLabel(EQUIP[x.def].grade, true)}）${fmt(x.price)} 灵石${x.price > p.lingshi ? '·灵石不足' : ''}`).join('；')}。`); links.push(L('前往坊市', { t: 'page', page: 'market' })); }
  lines.push('其他来源：炼器（需器道技艺与材料）、拍卖会、秘境宝箱、首领掉落、上古传承。');
  if (q.W.auction) lines.push(`${q.W.auction.regionName}拍卖会 ${q.W.auction.daysLeft} 天后举行。`);
  links.push(L('炼器', { t: 'page', page: 'craft' }));
  return say('better_gear', lines, links, ['我应该更换什么装备', '如何提高战斗力']);
}
function sellable(q: Q): Answer {
  const P = q.P; if (!P.sellable.length) return say('sellable', ['宿主背包中没有适合出售的材料。丹药、符箓、功法类物品系统默认建议保留。']);
  return say('sellable', [`以下材料可以出售${hasMarket(q.g) ? '（按此地坊市收购价）' : '（此地无坊市，按常价估计）'}：`, ...P.sellable.slice(0, 8).map(x => `· ${ITEM[x.id].name}×${x.n}：约 ${fmt(x.value)} 灵石`), `合计约 ${fmt(P.sellValue)} 灵石。炼丹、炼器会用到的材料请自行斟酌。出售前坊市会再次确认。`], hasMarket(q.g) ? [L('前往坊市', { t: 'page', page: 'market' })] : [L('查看背包', { t: 'page', page: 'bag' })], ['目前最赚钱的方法是什么']);
}
function exploreWhere(q: Q): Answer {
  const P = q.P, lines: string[] = [], links: SysLink[] = [];
  const sites = q.W.sites.filter(s => s.site.core !== 'hub' && s.shichen !== null).map(s => ({ s, v: (s.visited ? 0 : 30) + (s.cat === 'special' ? 15 : s.cat === 'wild' ? 10 : 0) - Math.max(0, s.danger - P.lv - 2) * 12 - (s.shichen ?? 0) * 0.5 })).sort((a, b) => b.v - a.v).slice(0, 4);
  if (sites.length) { lines.push(`${REGION[q.g.player.loc]?.name}附近：`); for (const { s } of sites) lines.push(`· ${s.name}（${s.kind}）${s.visited ? '' : '·未到访'}，约 ${Math.max(1, Math.round(s.shichen ?? 1))} 时辰，${dangerWord(s.danger - P.lv)}`); links.push(L('前往' + sites[0].s.name, { t: 'site', site: sites[0].s.site.id })); q.ctx.site = sites[0].s.site.id; q.ctx.region = sites[0].s.site.region; }
  const regs = q.W.links.filter(l => l.danger <= P.lv + 3).sort((a, b) => a.days - b.days).slice(0, 3);
  if (regs.length) lines.push(`相邻地区：${regs.map(l => `${l.name}（${l.days} 天，${dangerWord(l.danger - P.lv)}）`).join('；')}。`);
  if (q.W.secrets.length) lines.push(`另有秘境「${q.W.secrets[0].name}」在${q.W.secrets[0].regionName}开启。`);
  if (!lines.length) lines.push('系统暂未发现附近可去的地点。提升神识或向客栈、酒楼打听消息，可以发现更多隐藏之处。');
  lines.push(`推荐依据：未到访、危险程度不超过宿主太多、路程近。${sites.length ? `首选${sites[0].s.name}。` : ''}`);
  return say('explore_where', lines, [...links, L('地区地图', { t: 'tab', tab: 'world' })], ['那里危险吗', '能获得什么', '怎么去']);
}
function secretQ(q: Q): Answer {
  const P = q.P, W = q.W;
  const refer = /刚才|那个|该秘境|这个秘境/.test(q.raw) && q.ctx.secret ? W.secrets.find(s => s.id === q.ctx.secret) : undefined;
  const list = refer ? [refer] : W.secrets;
  if (!list.length) {
    const rum = W.rumors.filter(r => r.kind === 'secret').slice(0, 2);
    return say('secret_q', ['目前没有宿主已知的秘境正在开启。', rum.length ? `传闻中提到：${rum.map(r => `「${r.text.slice(0, 30)}」（可信度 ${r.cred}/5）`).join('；')}。【推测】仅为传闻，可能不实。` : '【推测】灵潮期间与天下大事前后，秘境更容易出现；系统会在发现时提醒宿主。'], [L('传闻录', { t: 'page', page: 'rumors' })], ['附近有什么值得探索的地方']);
  }
  q.ctx.secret = list[0].id; q.ctx.region = list[0].region; q.ctx.site = undefined;
  return say('secret_q', [`宿主已知的秘境：`, ...list.map(s => { const gap = s.lv - P.lv; return `· 「${s.name}」在${s.regionName}，强度约${lvName(s.lv)}，${s.daysLeft} 天后关闭${s.here ? '（就在此地）' : s.travel !== null ? `，路程约 ${s.travel} 天${s.travel >= s.daysLeft ? '·恐怕赶不上' : ''}` : '，目前无法直达'}。${gap >= 6 ? '对宿主而言极其凶险' : gap >= 3 ? '有相当风险' : gap <= -4 ? '收获可能有限' : '强度适合宿主'}。`; })], list[0].here ? [L('查看', { t: 'tab', tab: 'home' })] : [L('追踪秘境', { t: 'region', region: list[0].region })], ['那里危险吗', '能获得什么']);
}
function sectsQ(q: Q): Answer {
  const g = q.g, p = g.player, w = REGION[p.loc]?.world ?? 0, lines: string[] = [];
  if (p.sect) { const s = g.world.sects[p.sect.id]; lines.push(`宿主已是${s?.name ?? '宗门'}的${RANK_NAMES[p.sect.rank]}。`); }
  const list = SECTS.filter(d => d.world === w && g.world.sects[d.id]?.alive && (!REGION[d.home]?.hidden || p.discovered.includes(d.home)));
  const fit = list.map(d => { const why = canJoin(g, d.id), match = (d.elem && p.roots.some(r => r.elem === d.elem) ? 2 : 0) + (pathLv(p.paths[d.path]) > 0 ? 1 : 0); return { d, why, match }; }).sort((a, b) => (a.why ? 1 : 0) - (b.why ? 1 : 0) || b.match - a.match);
  lines.push(`${WORLDS[w].name}中宿主所知的宗门：`);
  for (const x of fit.slice(0, 6)) lines.push(`· ${x.d.name}（${SECT_KIND_NAMES[x.d.kind]}，${x.d.align === 'righteous' ? '正道' : x.d.align === 'demonic' ? '魔道' : '中立'}，驻${REGION[x.d.home]?.name}）${x.why ? `——${x.why}` : `——可拜入${x.match >= 2 ? '，与宿主灵根相合' : ''}`}`);
  const best = fit.find(x => !x.why);
  if (best) { lines.push(`系统推荐：${best.d.name}。`); q.ctx.sect = best.d.id; q.ctx.region = best.d.home; q.ctx.site = undefined; }
  return say('sects_q', lines, [L('查看宗门', { t: 'page', page: 'sects' })], ['如何成为宗门长老', '当前最强大的宗门是什么']);
}
function newsQ(q: Q): Answer {
  const g = q.g, w = REGION[g.player.loc]?.world ?? 0, news = g.world.news.filter(n => !n.sect || g.world.sects[n.sect]?.world === w).slice(-6).reverse();
  const lines = ['最近的天下大事：', ...(news.length ? news.map(n => `· ${shortDate(n.day)} ${n.text}`) : ['· 近来风平浪静。'])];
  if (q.W.events.length) lines.push(`正在进行：${q.W.events.map(e => `${e.name}${e.regionName ? `（${e.regionName}）` : ''}`).join('、')}。`);
  if (q.W.secrets.length) lines.push(`秘境：${q.W.secrets.map(s => `「${s.name}」${s.regionName}`).join('、')}。`);
  return say('news_q', lines, [L('天下大事', { t: 'tab', tab: 'world' })], ['哪些势力之间正在发生战争', '有没有即将关闭的秘境']);
}
function fightWin(q: Q): Answer {
  const g = q.g, n = npcOf(q);
  const bp = g.prompts.find(x => x.t === 'battle');
  if (bp && bp.t === 'battle' && !n) { const wr = estimateWinRate(bp.setup, g.seed + g.day, 24); return say('fight_win', [`系统推演「${bp.setup.title}」：宿主胜率约 ${pct(wr)}。${wr >= 0.7 ? '可以一战。' : wr >= 0.4 ? '胜负难料，可备好丹药符箓。' : bp.setup.canFlee ? '胜算渺茫，建议撤退。' : '胜算渺茫，且无法撤退，请全力以赴或尝试交涉。'}`, '【推测】推演基于双方当前属性多次模拟，实战仍有变数。']); }
  if (n) { const k = npcStrength(g, n); q.ctx.npc = n.id; return say('fight_win', [`${n.name}：${realmName(n.realm, n.stage)}。`, `以系统推算，对方实力约为宿主的 ${k.toFixed(1)} 倍——${k > 3 ? '深不可测，切勿交手' : k > 1.6 ? '远胜于宿主，胜算很低' : k > 1.15 ? '略胜一筹，需借助丹药法宝' : k > 0.85 ? '旗鼓相当，胜负五五开' : k > 0.5 ? '宿主占优' : '宿主稳胜'}。`, '【推测】未计入对方隐藏的底牌与法宝。'], [L('查看人物', { t: 'page', page: 'npc', arg: n.id })]); }
  const gap = q.P.regionLv - q.P.lv;
  return say('fight_win', [`系统没有识别出宿主所指的对手。以宿主所在之处而言：此地敌人约${lvName(q.P.regionLv)}，${dangerWord(gap)}。`, '遇到具体的对手时，战前界面会显示推演胜率；也可以说出对方的名字再问系统。'], [], ['如何提高战斗力', '我现在应该战斗还是逃跑']);
}
function npcOf(q: Q): NPC | undefined { const e = q.first('npc'); const id = e ? Number(e.id) : (/他|她|此人|这个人|对方/.test(q.raw) ? q.ctx.npc : undefined); const n = id !== undefined ? q.g.world.npcs[id] : undefined; return n && n.known ? n : undefined; }
function powerUp(q: Q): Answer {
  const P = q.P, p = q.g.player, tips: string[] = [];
  if (P.full && P.bi.can) tips.push('突破境界：境界是战力最大的来源');
  if (P.unequipped) tips.push(`装备背包中闲置的 ${P.unequipped} 件器物`);
  if (P.emptySlots.length) tips.push(`补齐装备空缺（${P.emptySlots.length} 处）`);
  if (P.gearGrade && P.gearGrade < P.wantGrade - 1) tips.push('更换更高品阶的装备或强化现有装备');
  const atk = Object.keys(p.techs).filter(id => TECH[id]?.skill), low = Object.entries(p.techs).filter(([id, t]) => TECH[id] && t.lv < 2);
  if (atk.length < 2) tips.push('学习攻击类功法以获得战斗技能');
  if (low.length) tips.push(`提升功法熟练度（${low.slice(0, 2).map(([id]) => `《${TECH[id].name}》`).join('、')}尚浅）`);
  if (!p.pets.length && p.realm >= 4) tips.push('收服灵兽助战');
  if (P.injury > 0) tips.push('治好伤势（伤势会削弱战力）');
  tips.push('战斗中善用符箓、丹药，并利用属性克制');
  return say('power_up', [`宿主当前战力约 ${fmt(P.power)}（${P.realmText}）。提升途径：`, ...tips.map((t, i) => `${i + 1}. ${t}`)], [L('查看装备', { t: 'page', page: 'gear' }), L('查看功法', { t: 'page', page: 'techs' })], ['我应该更换什么装备', '我的角色有哪些弱点']);
}
function gearChange(q: Q): Answer {
  const p = q.g.player, out: string[] = [];
  for (const e of p.gear) { const d = EQUIP[e.def]; if (!d || Object.values(p.equipped).includes(e.uid) || d.reqRealm > p.realm) continue; const cur = gearOf(p, d.slot), cd = cur ? EQUIP[cur.def] : undefined; if (!cd || d.grade * 10 + e.q * 3 + e.lv > cd.grade * 10 + cur!.q * 3 + cur!.lv) out.push(`· ${d.name}（${gradeLabel(d.grade, true)}）可替换${cd ? `当前的${cd.name}` : '空着的位置'}`); }
  return say('gear_change', out.length ? ['系统比较了品阶、品质与强化等级，以下更换可以提升实力：', ...out.slice(0, 6), '具体属性请在装备页对比后再决定。'] : ['宿主背包中没有比当前更好的装备。可在坊市、拍卖会、秘境中寻找，或自行炼器。'], [L('查看装备', { t: 'page', page: 'gear' })], ['如何获得更好的法宝']);
}
function whyLose(q: Q): Answer {
  const P = q.P, p = q.g.player, r: string[] = [];
  if (P.dangerGap >= 3) r.push(`所在之处的敌人约${lvName(P.regionLv)}，高于宿主的${P.realmText}`);
  if (P.injury > 0) r.push(`带伤作战（伤势 ${Math.round(P.injury)}）`);
  if (P.hpPct < 0.6) r.push('战前生命不满');
  if (P.emptySlots.length || (P.gearGrade && P.gearGrade < P.wantGrade - 1)) r.push('装备不足或品阶落后');
  if (Object.keys(p.techs).filter(id => TECH[id]?.skill).length < 2) r.push('缺少攻击类功法技能');
  if (!Object.keys(p.inv).some(id => ITEM[id]?.battle)) r.push('没有携带可在战斗中使用的丹药或符箓');
  return say('why_lose', [`宿主共战斗 ${p.stat.battles ?? 0} 场，胜 ${p.stat.wins ?? 0} 场、败 ${p.stat.losses ?? 0} 场。`, r.length ? `系统分析可能的原因：\n${r.map(x => '· ' + x).join('\n')}` : '从数据看，宿主的准备并无明显短板，失利可能是遭遇了实力远超的对手或运气不佳。'], [L('查看装备', { t: 'page', page: 'gear' })], ['如何提高战斗力']);
}
function fightFlee(q: Q): Answer {
  const g = q.g, bp = g.prompts.find(x => x.t === 'battle');
  if (bp && bp.t === 'battle') { const wr = estimateWinRate(bp.setup, g.seed + g.day, 24); return say('fight_flee', [`推演胜率约 ${pct(wr)}。${wr >= 0.55 ? '建议迎战。' : bp.setup.canFlee ? '建议撤退：保存实力，来日方长。' : '此战无法撤退，可尝试交涉或全力一搏。'}`, '【推测】实战仍有变数。']); }
  const gap = q.P.dangerGap;
  return say('fight_flee', [gap >= 5 ? '此地敌人远强于宿主，遇敌以撤退为上。' : gap >= 2 ? '此地敌人略强，状态不佳时避战，状态良好可以一试。' : '此地敌人不足为惧，可以迎战历练。', q.P.hpPct < 0.5 ? `当前生命只有 ${pct(q.P.hpPct)}，建议先恢复。` : '']);
}
function sectPromote(q: Q): Answer {
  const g = q.g, p = g.player; if (!p.sect) return say('sect_promote', ['宿主尚未加入宗门。先拜入宗门，再通过完成任务积累贡献、提升境界来晋升。'], [L('查看宗门', { t: 'page', page: 'sects' })], ['附近有哪些宗门']);
  const i = promoteInfo(g), lines = [`宿主现为${RANK_NAMES[p.sect.rank]}，累计贡献 ${p.sect.contrib}。`];
  if (i) lines.push(`晋升${RANK_NAMES[i.next]}需要：${REALMS[Math.min(MAX_REALM, i.req.realm)].name}以上、贡献 ${i.req.contrib}。${i.ok ? '宿主已满足条件，可以申请晋升。' : `尚缺：${i.why}。`}`);
  lines.push('长老之位（执事之后）需要较高境界与大量贡献。贡献来源：宗门任务、宗门大比、捐献灵石。');
  return say('sect_promote', lines, [L('查看宗门', { t: 'tab', tab: 'sect' })]);
}
function foundSectQ(q: Q): Answer {
  const g = q.g, p = g.player, c = foundCost(g), lines: string[] = [];
  if (p.ownSect) return say('found_sect', [`宿主已创立${g.world.sects[p.ownSect]?.name ?? '宗门'}。可在宗门页面扩建、招募、外交。`], [L('查看宗门', { t: 'tab', tab: 'sect' })]);
  lines.push('开宗立派的条件：', `· 境界：金丹以上（宿主${q.P.realmText}${p.realm >= 6 ? ' ✓' : ''}）`, `· 灵石：${fmt(c)}（现有 ${fmt(p.lingshi)}${p.lingshi >= c ? ' ✓' : ''}）`, `· 需先脱离现有宗门${p.sect ? '（宿主仍在宗门中）' : ' ✓'}`, '· 选址：不能是已有势力盘踞的城池或他人领地。');
  return say('found_sect', lines, [L('创建宗门', { t: 'page', page: 'found' })], ['目前最赚钱的方法是什么']);
}
function strongSect(q: Q): Answer {
  const g = q.g, w = REGION[g.player.loc]?.world ?? 0, list = Object.values(g.world.sects).filter(s => s.alive && s.world === w && (!SECT[s.id] || !REGION[SECT[s.id].home]?.hidden || g.player.discovered.includes(SECT[s.id].home))).map(s => ({ s, pw: sectPower(g, s) })).sort((a, b) => b.pw - a.pw).slice(0, 5);
  return say('strong_sect', [`${WORLDS[w].name}宗门实力排行（公开消息）：`, ...list.map(({ s, pw }, i) => `${i + 1}. ${s.name}（实力 ${fmt(Math.round(pw))}${s.war ? `，正与${g.world.sects[s.war.foe]?.name ?? '他宗'}交战` : ''}）`)], [L('排行榜', { t: 'page', page: 'rankings' })]);
}
function warsQ(q: Q): Answer { return say('wars_q', q.W.wars.length ? ['正在交战的势力：', ...q.W.wars.map(w => `· ${w.a} ⚔ ${w.b}`), '战乱地区疗伤丹药价格上涨，也更危险。'] : ['目前宿主所在的世界没有宗门之间公开交战。'], [L('天下大事', { t: 'tab', tab: 'world' })]); }
function analyzeQ(q: Q, weakOnly = false): Answer {
  const P = q.P, lines: string[] = [];
  if (!weakOnly) { lines.push(`【状态】${P.realmText}，修为 ${pct(P.xpPct)}，战力约 ${fmt(P.power)}，修炼效率 ×${P.rate.toFixed(2)}。`); lines.push(`寿元：剩余约 ${Math.floor(P.life)} / ${Math.round(P.lifeMax)} 年；灵石 ${fmt(P.lingshi)}。`); if (P.strengths.length) lines.push(`【优势】${P.strengths.slice(0, 5).join('；')}`); }
  lines.push(P.weaknesses.length ? `【弱点】${P.weaknesses.join('；')}` : '【弱点】暂无明显短板。');
  if (P.risks.length) lines.push(`【风险】${P.risks.join('；')}`);
  const top = recommend(q.g, 2); if (top.length) lines.push(`【建议】${top.map(a => a.title).join('；')}。`);
  return say(weakOnly ? 'weak' : 'analyze', lines, top.flatMap(a => a.links.slice(0, 1)), ['我最缺什么资源', '帮我制定修炼计划']);
}
const CN: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100, 千: 1000 };
function yearsIn(text: string): number | null {
  const m = text.match(/(\d+)\s*年/); if (m) return Number(m[1]);
  const c = text.match(/([一二两三四五六七八九十百千]+)年/); if (!c) return null; const s = c[1];
  if (s === '十') return 10; if (s === '百') return 100; if (s === '千') return 1000;
  let n = 0, cur = 0; for (const ch of s) { const v = CN[ch]; if (v >= 10) { n += (cur || 1) * v; cur = 0; } else cur = v; } return n + cur;
}
function planQ(q: Q): Answer {
  const g = q.g, p = g.player, P = q.P, realm = q.first('realm');
  if (realm && Number(realm.id) > p.realm) { const target = Number(realm.id); q.ctx.realm = target; return say('plan_q', [`从${P.realmText}到${REALMS[target].name}的成长路线：`, ...routeTo(g, target).map((x, i) => `${i + 1}. ${x}`), '每次大境界前都要：修为圆满、积累感悟、备好突破丹；有天劫的要备防御法宝与渡劫丹。'], [L('查看突破条件', { t: 'page', page: 'break' })], ['如何提高修炼速度', '筑基丹在哪里获得']); }
  const yrs = yearsIn(q.raw), lines: string[] = [];
  if (yrs) {
    const days = yrs * 360; let reach = p.realm;
    for (let r = p.realm + 1; r <= MAX_REALM; r++) { if (daysToRealm(g, P, r) <= days) reach = r; else break; }
    lines.push(`宿主未来 ${yrs} 年的修炼计划（按当前效率 ×${P.rate.toFixed(2)} 估算）：`);
    lines.push(reach > p.realm ? `· 理想情况下可修至${REALMS[reach].name}（需每次突破顺利）。` : `· 单靠修炼难以在 ${yrs} 年内晋升大境界，需要提升修炼效率。`);
    if (yrs > P.life) lines.push(`· 注意：宿主寿元只剩约 ${Math.floor(P.life)} 年，必须先解决寿元问题。`);
  } else lines.push(`宿主当前${P.realmText}，按当前状态，系统建议的发展顺序：`);
  const list = recommend(g, 5); lines.push(...list.map((a, i) => `${i + 1}. ${a.title}——${a.reason.split('。')[0]}`));
  if (!realm) lines.push(`中期目标：晋升${REALMS[Math.min(MAX_REALM, p.realm + 1)].name}；长期可在「成长计划」中设定发展方向。`);
  return say('plan_q', lines, [L('成长计划', { t: 'page', page: 'sys:plan' }), ...list.slice(0, 2).flatMap(a => a.links.slice(0, 1))], ['帮我规划到元婴期的成长路线', '我最缺什么资源']);
}
function lackQ(q: Q): Answer {
  const P = q.P, p = q.g.player, need: string[] = [];
  if (P.full && P.bi.major && P.pillFor && !P.bi.pills.length) need.push(`${ITEM[P.pillFor].name}（冲击${REALMS[P.bi.toRealm].name}）`);
  if (P.full && P.bi.major && p.realm >= 3 && p.insight < 60) need.push(`瓶颈感悟（${Math.floor(p.insight)}%）`);
  if (!P.tech && p.realm >= 3) need.push('主修功法'); else if (P.tech && (!P.tech.fits || P.techBehind)) need.push('更合适的主修功法');
  if (P.wealthRatio < 0.3) need.push(`灵石（现有 ${fmt(p.lingshi)}）`);
  if (P.emptySlots.length || (P.gearGrade && P.gearGrade < P.wantGrade - 1)) need.push('合适的装备');
  if (P.lifeRatio < 0.2) need.push('寿元 / 延寿丹');
  if (P.injury >= 15) need.push('疗伤丹药');
  if (P.bi.blockers.some(b => b.includes('法则'))) need.push('法则感悟');
  return say('lack', need.length ? ['系统检测到宿主当前最缺：', ...need.map((x, i) => `${i + 1}. ${x}`)] : ['宿主眼下并不缺什么关键资源。持续修炼，顺势而为即可。'], recommend(q.g, 2).flatMap(a => a.links.slice(0, 1)), ['目前最赚钱的方法是什么', '我适合修炼什么功法']);
}
function pathQ(q: Q): Answer {
  const g = q.g, p = g.player, e = q.first('path'); if (!e) return say('path_q', [`系统识别的修行方向有：${Object.values(PATH).map(x => x.name).join('、')}。请问宿主想走哪一条？`], [], ['如果我想成为剑修应该如何发展']);
  const d = PATH[e.id as keyof typeof PATH], lv = pathLv(p.paths[d.id]);
  const techs = TECHS.filter(t => t.path === d.id && t.reqRealm <= p.realm + 2 && t.grade <= realmGrade(p.realm) + 1).sort((a, b) => b.grade - a.grade).slice(0, 3);
  const sects = SECTS.filter(s => s.path === d.id && g.world.sects[s.id]?.alive && (!REGION[s.home]?.hidden || p.discovered.includes(s.home))).slice(0, 3);
  return say('path_q', [`【${d.name}】${d.desc}`, `宿主当前${d.name}等级 ${lv}。等级特性：${d.perks.slice(0, 3).map((k, i) => `${[1, 3, 5][i]}级 ${k}`).join('；')}。`, techs.length ? `可参考的功法：${techs.map(t => `《${t.name}》（${techSources(g, t.id)}）`).join('；')}。` : '', sects.length ? `以此道见长的宗门：${sects.map(s => s.name).join('、')}。` : '', `发展建议：选择${d.name}相关功法为主修或攻击功法，多用该道途的方式行事（战斗、炼制等）积累经验。`], [L('查看功法', { t: 'page', page: 'techs' }), ...(sects.length ? [L('查看宗门', { t: 'page', page: 'sects' } as const)] : [])]);
}
function cultOrExplore(q: Q): Answer {
  const P = q.P, p = q.g.player;
  const v = P.injury >= 30 ? '先疗伤，再做打算。' : P.full ? (P.bi.major && p.realm >= 3 && p.insight < 60 ? `修为已圆满但感悟不足（${Math.floor(p.insight)}%），应外出探索、历练以积累感悟。` : '修为已圆满，应先尝试突破。') : P.rate >= 1 ? `修为尚未圆满，此地修炼效率 ×${P.rate.toFixed(2)} 不错，建议继续修炼；需要灵石或材料时再外出。` : `此地修炼效率只有 ×${P.rate.toFixed(2)}，建议外出探索，寻找更好的修炼之地、功法或机缘。`;
  return say('cult_or_explore', [v], [P.full || P.rate < 1 ? L('附近探索', { t: 'tab', tab: 'world' }) : L('开始修炼', { t: 'act', act: 'cultivate' })], ['附近有什么值得探索的地方']);
}
function info(q: Q, e: Ent): Answer {
  const g = q.g, p = g.player;
  switch (e.type) {
    case 'item': { const d = ITEM[e.id]; q.ctx.item = e.id; return say('info', [`【${d.name}】${gradeLabel(d.grade)}·${d.desc}`, `常价约 ${fmt(d.price)} 灵石。${(p.inv[e.id] ?? 0) > 0 ? `宿主持有 ${p.inv[e.id]} 份。` : ''}`, d.breakRealm ? `冲击${REALMS[d.breakRealm].name}时服用。${p.realm + 1 === d.breakRealm ? '正是宿主下一个大境界所需。' : ''}` : ''], [], [`${d.name}在哪里获得`]); }
    case 'equip': { const d = EQUIP[e.id]; q.ctx.item = e.id; return say('info', [`【${d.name}】${gradeLabel(d.grade, true)}，需${REALMS[d.reqRealm]?.name ?? ''}以上。${d.desc}`], [], [`${d.name}在哪里获得`]); }
    case 'tech': { const t = TECH[e.id]; q.ctx.tech = e.id; const fits = techFits(p, e.id), can = t.reqRealm <= p.realm; return say('info', [`《${t.name}》${gradeLabel(t.grade)}·${t.desc}`, `修习条件：${REALMS[t.reqRealm]?.name}以上${t.reqRoots?.length ? `，需${t.reqRoots.map(r => ELEM_NAMES[r]).join('/')}灵根` : ''}。${t.cult ? `可作主修，${fits ? '与宿主灵根相合' : '与宿主灵根不合（主修只有六成效率）'}。` : ''}${can ? '' : '宿主境界尚不足以修习。'}${p.techs[e.id] ? '宿主已学会此功法。' : ''}`, `来源：${techSources(g, e.id)}。`], [L('查看功法', { t: 'page', page: 'techs' })], ['我适合修炼什么功法']); }
    case 'realm': { const r = REALMS[Number(e.id)]; q.ctx.realm = r.id; return say('info', [`【${r.name}】${r.desc}`, `寿元上限 ${r.life} 年${r.trib ? `，突破时有天劫（${TRIB[r.trib]?.name ?? ''}）` : ''}${r.lawReq ? `，需法则 ${r.lawReq} 层` : ''}。`, r.id > p.realm ? `宿主距此还有 ${lvOf(r.id, 0) - lvOf(p.realm, p.stage)} 个小境界。` : r.id === p.realm ? '宿主正处于此境界。' : '宿主已越过此境界。'], [], [`帮我规划到${r.name}的成长路线`]); }
    case 'region': case 'site': { if (e.type === 'site') { q.ctx.site = e.id; q.ctx.region = e.id.split('#')[0]; } else { q.ctx.region = e.id; q.ctx.site = undefined; } return describePlace(q, e.type === 'site' ? { site: e.id } : { region: e.id }); }
    case 'sect': { const s = g.world.sects[e.id], d = SECT[e.id]; q.ctx.sect = e.id; if (!s) return say('info', ['系统没有该宗门的记录。']); const why = canJoin(g, e.id); if (d?.home) { q.ctx.region = d.home; q.ctx.site = undefined; } return say('info', [`【${s.name}】${d ? `${SECT_KIND_NAMES[d.kind]}·${d.desc}` : '新兴势力'}`, `${s.alive ? `实力 ${fmt(Math.round(sectPower(g, s)))}，驻${REGION[s.home]?.name ?? '未知'}${s.war ? `，正与${g.world.sects[s.war.foe]?.name ?? '他宗'}交战` : ''}。` : '此宗已经覆灭。'}`, s.alive && !p.sect ? (why ? `宿主暂不能拜入：${why}。` : '宿主符合收徒条件。') : ''], [L('查看宗门', { t: 'page', page: 'sects' })], ['那里危险吗', '怎么去']); }
    case 'npc': { const n = g.world.npcs[Number(e.id)]; q.ctx.npc = n.id; if (!n.alive) return say('info', [`${n.name}已经陨落${n.cause ? `（${n.cause}）` : ''}。`]); return say('info', [`${n.name}：${realmName(n.realm, n.stage)}${n.sect ? `，${g.world.sects[n.sect]?.name ?? ''}` : '，散修'}，现在${REGION[n.loc] && knows(g, n.loc) ? REGION[n.loc].name : '下落不明'}。`, `与宿主的关系：${attitude(p.rel[n.id])}。`], [L('查看人物', { t: 'page', page: 'npc', arg: n.id })], ['我能打赢他吗']); }
    case 'beast': { const b = BEAST[e.id]; return say('info', [`【${b.name}】${b.desc}`, `属性：${ELEM_NAMES[b.elem] ?? b.elem}；出没于约${lvName(b.lvMin)}~${lvName(b.lvMax)}的地带${b.tamable ? '，可驯服' : ''}。`]); }
    case 'root': { const r = ROOT[e.id as keyof typeof ROOT]; return say('info', [`【${r.name}灵根】${r.desc}`, p.roots.some(x => x.elem === r.id) ? '宿主拥有此灵根。' : '']); }
    case 'physique': { const x = PHYSIQUE[e.id]; return say('info', [`【${x.name}】${x.desc}`, `机制：${x.mech}`, `限制：${x.limit}`, p.physique === x.id ? '宿主正是此体质。' : '']); }
    case 'talent': { const x = TALENT[e.id]; return say('info', [`【${x.name}】${x.desc}`, p.talents.includes(x.id) ? '宿主拥有此天赋。' : '']); }
    case 'path': return pathQ(q);
    case 'law': { const x = LAW[e.id as keyof typeof LAW]; return say('info', [`【${x.name}】${x.desc}`, x.perks.slice(0, 3).map((k, i) => `${[1, 3, 5][i]}层：${k}`).join('；'), `宿主累计法则 ${lawTotal(p.laws)} 层。`], [L('参悟法则', { t: 'page', page: 'laws' })]); }
    case 'trib': { const x = TRIB[e.id]; return say('info', [`【${x.name}】${x.desc}，共 ${x.waves} 重。`, '可用防御法宝、渡劫阵盘、渡劫丹、疗伤丹抵挡。']); }
    case 'attr': return say('info', [`【${ATTR_NAMES[e.id as keyof typeof ATTR_NAMES]}】${ATTR_DESC[e.id as keyof typeof ATTR_DESC]}`, `宿主当前 ${p.attrs[e.id as keyof typeof p.attrs]}。`]);
    case 'sitekind': { const k = SITE_KIND[e.id]; return say('info', [`【${k.name}】${k.desc}`, `可做的事：${k.svc.map(v => SVC_NAMES[v]).join('、')}。`]); }
    case 'term': return say('info', [`【${e.id}】${TERMS[e.id]}`]);
  }
}

const EXAMPLES = ['我现在应该做什么', '如何快速提升境界', '我适合修炼什么功法', '为什么我的突破成功率这么低', '如何提高修炼速度', '如何延长寿元', '如何快速获得灵石', '筑基丹在哪里获得', '附近有什么值得探索的地方', '有没有即将关闭的秘境', '附近有哪些宗门', '最近修仙界发生了什么', '如何提高战斗力', '分析一下我的实力', '帮我制定未来十年的修炼计划', '我最缺什么资源'];
function similar(text: string): string[] {
  const set = new Set(text); return EXAMPLES.map(e => ({ e, s: [...new Set(e)].filter(c => set.has(c)).length / e.length })).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.e);
}

// ───────── 主入口 ─────────
export function answer(g: GameState, raw: string): Answer {
  const s = sysOf(g), ctx = s.ctx, text = norm(raw);
  if (!text) return say('empty', ['宿主请说。'], [], EXAMPLES.slice(0, 3));
  const ents = findEntities(g, raw.replace(/\s/g, ''));
  // 指代消解：这个功法 / 这枚丹 / 这件法宝 / 他 → 上下文中的实体
  if (ctx.tech && !ents.some(e => e.type === 'tech') && /(这|那|该)(个|门|部)?功法|它/.test(raw)) ents.push({ type: 'tech', id: ctx.tech, name: TECH[ctx.tech]?.name ?? '', pos: 0, len: 0 });
  else if (ctx.item && !ents.some(e => e.type === 'item' || e.type === 'equip') && /(这|那|该)(个|枚|颗|件|种)?(丹|药|东西|物品|宝物|法宝)|它/.test(raw)) ents.push({ type: ITEM[ctx.item] ? 'item' : 'equip', id: ctx.item, name: ITEM[ctx.item]?.name ?? EQUIP[ctx.item]?.name ?? '', pos: 0, len: 0 });
  if (ctx.npc !== undefined && !ents.some(e => e.type === 'npc') && /他|她|此人|这个人|对方/.test(raw) && q0Known(g, ctx.npc)) ents.push({ type: 'npc', id: String(ctx.npc), name: g.world.npcs[ctx.npc].name, pos: 0, len: 0 });
  const q: Q = { g, raw, text, ents, ctx, P: analyzePlayer(g), W: analyzeWorld(g), first: t => ents.find(e => e.type === t) };
  const scored = scoreIntents(text); let intent = scored[0]?.id;
  // 「怎么获得灵石」这类没有具体物品的『获取』问题，交给次优意图（如赚钱）
  if (intent === 'item_where' && !ents.some(e => e.type === 'item' || e.type === 'equip') && scored[1]) intent = scored[1].id;
  const placeEnt = q.first('site') ?? q.first('region'), anyEnt = ents.find(e => e.type !== 'term' && e.type !== 'sitekind') ?? ents[0];
  const pron = /那里|那儿|那边|该地|那个地方|那地方/.test(raw);
  // 实体 + 意图的组合判断
  if ((intent === 'item_where' || intent === 'info_q' || !intent) && (q.first('item') || q.first('equip')) && intent !== 'info_q') intent = 'item_where';
  if (intent === 'info_q' && anyEnt) return finish(g, raw, info(q, anyEnt));
  if ((intent === 'danger_q' || intent === 'place_yield' || intent === 'travel_how' || intent === 'explore_where') && (placeEnt || pron || (intent !== 'explore_where' && !scored[1] && (ctx.site || ctx.region) && text.length <= 8))) {
    const pl = placeOf(q); if (pl.region || pl.site) { if (placeEnt) { ctx.site = pl.site; ctx.region = pl.region; } return finish(g, raw, describePlace(q, pl, intent === 'danger_q' ? 'danger' : intent === 'place_yield' ? 'yield' : intent === 'travel_how' ? 'travel' : 'all')); }
  }
  if (intent === 'place_yield' && ctx.secret && /秘境/.test(raw + (ctx.last ?? ''))) { const sct = q.W.secrets.find(x => x.id === ctx.secret); if (sct) return finish(g, raw, say('place_yield', [`秘境「${sct.name}」中通常有宝箱、灵药、矿材、妖兽与首领，偶有传承；强度约${lvName(sct.lv)}，收获品阶随强度而定。【推测】具体收获进入后才能知晓。`], [L('追踪秘境', { t: 'region', region: sct.region })])); }
  if (intent === 'tech_fit' && q.first('tech')) return finish(g, raw, info(q, q.first('tech')!));
  if (!intent && anyEnt) return finish(g, raw, info(q, anyEnt));
  if (!intent && /那个功法|这个功法|这门功法|该功法/.test(raw) && ctx.tech) return finish(g, raw, info(q, { type: 'tech', id: ctx.tech, name: '', pos: 0, len: 0 }));
  const map: Record<string, (q: Q) => Answer> = {
    thanks: () => say('thanks', ['宿主客气。系统随时待命，祝宿主仙途坦荡。'], [], EXAMPLES.slice(0, 3)),
    greet: () => say('greet', ['系统在此。宿主有何吩咐？可以问系统当前该做什么、如何突破、去哪探索、如何赚取灵石等。'], [], EXAMPLES.slice(0, 3)),
    help: () => say('help', ['系统可以：', '1. 根据宿主的实际状态推荐最值得做的五件事', '2. 回答修炼、资源、探索、战斗、宗门与世界相关的问题', '3. 分析宿主的优势、弱点与风险', '4. 按宿主选定的目标制定短中长期计划', '5. 在寿元告急、秘境将闭等关键时刻主动提醒', '系统只依据宿主已知的信息作答，不会泄露未发现的秘密。'], [], EXAMPLES.slice(0, 3)),
    what_now: q => topActions(q), level_fast: q => { const a = breakAns(q, false), b = cultSpeed(q); return say('level_fast', [q.P.full ? a.text : b.text, '', '提升境界的关键：高效修炼（相合功法、浓郁灵气、洞府聚灵阵、修炼丹药）+ 顺利突破（感悟、突破丹、道基、心境）。'], [...(a.links ?? []), ...(b.links ?? [])], ['帮我规划成长路线']); },
    tech_fit: techFit, break_why: q => breakAns(q, true), break_can: q => breakAns(q, false), cult_speed: cultSpeed, aptitude, improve_talent: improveTalent, lifespan, money, item_where: itemWhere, herb_where: herbWhere,
    better_gear: betterGear, sellable, explore_where: exploreWhere, secret_q: secretQ, sects_q: sectsQ, travel_how: q => (placeEnt || ctx.region ? describePlace(q, placeOf(q), 'travel') : say('travel_how', ['宿主想去哪里？请说出地名，例如「怎么去」+地名。'])),
    danger_q: q => { const dl = q.W.links.filter(l => l.danger - q.P.lv >= 5).map(l => l.name); return say('danger_q', [`宿主所在之处：敌人约${lvName(q.P.regionLv)}，${dangerWord(q.P.dangerGap)}。`, dl.length ? `相邻的险地：${dl.join('、')}。` : '相邻地区暂无远超宿主实力的险地。'], [L('地区地图', { t: 'tab', tab: 'world' })]); },
    news_q: newsQ, fight_win: fightWin, power_up: powerUp, gear_change: gearChange, why_lose: whyLose, fight_flee: fightFlee, sect_promote: sectPromote, found_sect: foundSectQ, strong_sect: strongSect, wars_q: warsQ,
    analyze: q => analyzeQ(q), weak: q => analyzeQ(q, true), plan_q: planQ, lack: lackQ, path_q: pathQ, cult_or_explore: cultOrExplore,
    place_yield: q => describePlace(q, placeOf(q), 'yield'),
  };
  if (intent && intent !== 'info_q' && map[intent]) return finish(g, raw, map[intent](q));
  if (q.first('path') && /成为|走|想当/.test(raw)) return finish(g, raw, pathQ(q));
  return finish(g, raw, say('unknown', ['系统暂时无法理解宿主的问题。系统只回答与当前游戏有关的内容，不会凭空编造。宿主可以换个说法，或试试：'], [], similar(text)));
}
const q0Known = (g: GameState, id: number) => !!g.world.npcs[id]?.known;
function finish(g: GameState, raw: string, a: Answer): Answer {
  const s = sysOf(g); s.ctx.intent = a.intent; s.ctx.last = raw;
  return a;
}
/** 问一句：写入对话记录并返回回答 */
export function ask(g: GameState, raw: string): Answer {
  const s = sysOf(g), a = answer(g, raw.slice(0, 120));
  s.chat.push({ who: 'me', text: raw.slice(0, 120), day: g.day }, { who: 'sys', text: a.text, links: a.links, sug: a.sug, day: g.day });
  if (s.chat.length > CHAT_CAP) s.chat.splice(0, s.chat.length - CHAT_CAP);
  return a;
}
export const QUICK_QUESTIONS = EXAMPLES;
export { CAT_NAMES };
