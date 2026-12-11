// AdvisorEngine / ActionScorer：生成当前「可执行」的候选行动，按紧急度、收益、成功率、风险、耗时、成本、成长价值与玩家目标打分。
// 推荐指数（0–100）≠ 成功率：成功率只在存在判定时单独给出。不足五项时只给实际存在的。
import type { GameState } from '../../core/types';
import { REGION } from '../../data/regions';
import { REALMS, WORLDS, lvName, realmGrade } from '../../data/realms';
import { TECH } from '../../data/techniques';
import { ITEM, EQUIP } from '../../data/items';
import { SECTS } from '../../data/sects';
import { lawTotal } from '../../data/traits';
import { fmt } from '../../core/fmt';
import { eta } from '../time';
import { hasMarket, buyPrice, shopTechs, shopEquips, techPrice } from '../actions';
import { marketStock } from '../world';
import { canJoin, promoteInfo, tourneyReady, sectTechs, foundCost } from '../sect';
import { caveHere, canOpenCave, cavePrice } from '../cave';
import { techFits } from '../cultivate';
import { secretsHere } from '../secret';
import { curSite, siteSvcs } from '../sites';
import { analyzePlayer, analyzeWorld, type PlayerView, type WorldView } from './analyze';
import { sysOf, type SysGoal, type SysLink } from './state';

export type ActCat = 'break' | 'cult' | 'heal' | 'safe' | 'tech' | 'gear' | 'money' | 'sect' | 'explore' | 'secret' | 'craft' | 'life' | 'law' | 'travel' | 'social';
export const CAT_NAMES: Record<ActCat, string> = { break: '突破', cult: '修炼', heal: '疗伤', safe: '避险', tech: '功法', gear: '装备', money: '资源', sect: '宗门', explore: '探索', secret: '秘境', craft: '技艺', life: '延寿', law: '法则', travel: '出行', social: '人脉' };
export interface SysAction {
  id: string; cat: ActCat; title: string; reason: string;
  /** 推荐指数 0–100 */ score: number;
  /** 成功率（有判定时） */ success?: number;
  /** 风险 0–1 */ risk: number; riskText: string;
  time?: string; cost?: string;
  links: SysLink[];
}
interface Cand { id: string; cat: ActCat; title: string; reason: string; urg: number; gain: number; growth?: number; risk?: number; success?: number; time?: string; cost?: string; links: SysLink[] }

/** 目标 → 各类行动的权重 */
const GW: Record<SysGoal, Partial<Record<ActCat, number>>> = {
  realm: { break: 1.25, cult: 1.2, tech: 1.1, law: 1.1, money: 0.9, explore: 0.85 },
  sword: { tech: 1.3, gear: 1.25, break: 1.05, secret: 1.05, explore: 1, craft: 0.7 },
  alchemy: { craft: 1.4, money: 1.05, explore: 1.05, gear: 0.8, secret: 0.9 },
  wealth: { money: 1.4, craft: 1.1, explore: 1.05, cult: 0.85, secret: 1 },
  sect: { sect: 1.35, money: 1.2, break: 1, social: 1.15 },
  rogue: { sect: 0.4, explore: 1.2, secret: 1.15, money: 1.1 },
  explore: { explore: 1.4, travel: 1.3, secret: 1.2, cult: 0.8 },
  treasure: { gear: 1.35, secret: 1.25, money: 1.1, explore: 1.1 },
  longevity: { life: 1.5, break: 1.2, heal: 1.2, safe: 1.3, secret: 0.8 },
  steady: { safe: 1.4, heal: 1.3, cult: 1.15, secret: 0.7, explore: 0.85 },
  gamble: { secret: 1.4, explore: 1.25, gear: 1.1, safe: 0.8, heal: 0.85 },
  ascend: { law: 1.4, break: 1.2, travel: 1.15, cult: 1.1 },
};
const riskText = (r: number) => (r >= 0.7 ? '极高' : r >= 0.45 ? '较高' : r >= 0.25 ? '中等' : r >= 0.1 ? '较低' : '很低');
const L = (label: string, nav: SysLink['nav'], confirm?: string): SysLink => ({ label, nav, confirm });
const pct = (x: number) => `${Math.round(x * 100)}%`;

function candidates(g: GameState, P: PlayerView, W: WorldView): Cand[] {
  const p = g.player, reg = REGION[p.loc], out: Cand[] = [], add = (c: Cand) => out.push(c);
  if (P.traveling) { add({ id: 'travel', cat: 'travel', title: `赶路前往${REGION[(p.activity as { to: string }).to]?.name ?? ''}`, reason: '正在赶路，抵达后系统会重新评估。可在顶部调快时间。', urg: 30, gain: 30, risk: 0.05, links: [L('查看行程', { t: 'tab', tab: 'home' })] }); return out; }
  const hub = !curSite(g) || curSite(g)?.core === 'hub', svcs = !hub && curSite(g) ? siteSvcs(g, curSite(g)!) : [];
  // —— 生存 ——
  if (P.dangerGap >= 6 && !['town', 'city', 'sect'].includes(reg?.type ?? '')) {
    const safe = W.links.filter(l => l.danger <= P.lv + 2).sort((a, b) => a.days - b.days)[0];
    add({ id: 'flee', cat: 'safe', title: safe ? `离开险地，前往${safe.name}` : '离开险地', reason: `此处敌人约为${lvName(P.regionLv)}，远超宿主的${P.realmText}。继续停留随时可能遭遇致命战斗。`, urg: 98, gain: 60, risk: 0.1, time: safe ? `${safe.days} 天` : undefined, links: [safe ? L('前往' + safe.name, { t: 'region', region: safe.region }) : L('查看地图', { t: 'tab', tab: 'world' })] });
  }
  if (P.injury >= 15 || P.hpPct < 0.5) {
    const heavy = P.injury >= 40 || P.hpPct < 0.25;
    const hasPill = Object.keys(p.inv).some(id => (p.inv[id] ?? 0) > 0 && (ITEM[id]?.use?.t === 'injury' || ITEM[id]?.use?.t === 'heal'));
    add({ id: 'heal', cat: 'heal', title: heavy ? '先疗伤：静养或服用疗伤丹' : '恢复伤势', reason: `${P.injury >= 15 ? `伤势 ${Math.round(P.injury)}，突破成功率与战力都会下降` : ''}${P.hpPct < 0.5 ? `${P.injury >= 15 ? '；' : ''}生命仅剩 ${pct(P.hpPct)}` : ''}。${hasPill ? '背包中有疗伤丹药可用。' : ''}`, urg: heavy ? 92 : 62, gain: 45, risk: 0, links: [L('开始静养', { t: 'act', act: 'heal' }), ...(hasPill ? [L('打开背包', { t: 'page', page: 'bag' })] : [])] });
  }
  if (P.demon >= 40) add({ id: 'demon', cat: 'heal', title: '压制心魔', reason: `心魔 ${Math.round(P.demon)}，突破时会大幅降低成功率，过高还可能引发心魔劫。可服清心丹、静修或去寺观祈福。`, urg: P.demon >= 60 ? 85 : 60, gain: 40, risk: 0, links: [L('打开背包', { t: 'page', page: 'bag' }), L('静养调息', { t: 'act', act: 'heal' })] });
  if (P.toxin >= 50) add({ id: 'toxin', cat: 'heal', title: '化解丹毒', reason: `丹毒 ${Math.round(P.toxin)}，丹药效果正在打折。停服一段时间或服用化毒丹。`, urg: 45, gain: 30, risk: 0, links: [L('打开背包', { t: 'page', page: 'bag' })] });
  // —— 寿元 ——
  const lifeUrg = P.lifeRatio < 0.08 ? 99 : P.lifeRatio < 0.15 ? 85 : P.lifeRatio < 0.25 ? 55 : 0;
  if (lifeUrg && p.mode !== 'sandbox') {
    const lifePill = Object.keys(p.inv).find(id => (p.inv[id] ?? 0) > 0 && ITEM[id]?.use?.t === 'life' && (p.used[id] ?? 0) < ((ITEM[id].use as { limit: number }).limit ?? 1));
    if (lifePill) add({ id: 'lifepill', cat: 'life', title: `服用${ITEM[lifePill].name}`, reason: `寿元仅剩约 ${Math.floor(P.life)} 年，背包中正好有延寿丹药。`, urg: lifeUrg, gain: 80, risk: 0, links: [L('打开背包', { t: 'page', page: 'bag' })] });
    else add({ id: 'life', cat: 'life', title: '寻找延寿之法', reason: `寿元仅剩约 ${Math.floor(P.life)} 年（上限 ${Math.round(P.lifeMax)} 年）。突破大境界会大幅增寿；也可在坊市、拍卖会寻延寿丹。`, urg: lifeUrg - 10, gain: 70, risk: 0.1, links: hasMarket(g) ? [L('前往坊市', { t: 'page', page: 'market' })] : [L('查看地图', { t: 'tab', tab: 'world' })] });
  }
  // —— 突破 ——
  if (P.full && !P.maxed) {
    if (P.bi.can) {
      const c = P.biPill.chance, low = P.bi.major && p.realm >= 3 && p.insight < 60;
      const urg = (lifeUrg ? 95 : 70) + (P.bi.major ? 5 : 10);
      add({ id: 'break', cat: 'break', title: `尝试突破${P.bi.major ? REALMS[P.bi.toRealm].name : '至' + lvName(P.lv + 1)}`, reason: `修为已圆满，满足突破条件${P.bi.pills.length ? `，背包中有${P.bi.pills.map(i => ITEM[i]?.name).join('、')}` : ''}。${low ? `瓶颈感悟仅 ${Math.floor(p.insight)}%，成功率会受影响。` : ''}${P.bi.trib ? '将引来天劫，请先备好防御法宝与疗伤丹。' : ''}`, urg: low ? urg - 20 : urg, gain: P.bi.major ? 90 : 60, growth: 90, risk: P.bi.major ? Math.min(0.9, (1 - c) * 0.8) : (1 - c) * 0.3, success: c, links: [L('查看突破条件', { t: 'page', page: 'break' })] });
      if (low) add({ id: 'insight', cat: 'break', title: '积累瓶颈感悟', reason: `冲击${REALMS[P.bi.toRealm].name}前，感悟越高成功率越高（当前 ${Math.floor(p.insight)}%）。历练、战斗、论道与探索都能增加感悟。`, urg: 66, gain: 55, growth: 60, risk: 0.2, links: [L('外出探索', { t: 'act', act: 'explore' }), L('结交论道', { t: 'page', page: 'npcs' })] });
      if (P.bi.major && !P.bi.pills.length && P.pillFor && p.physique !== 'hundun') {
        const stock = hasMarket(g) ? marketStock(g, p.loc).find(x => x.item === P.pillFor) : undefined, price = stock ? buyPrice(g, P.pillFor) : 0;
        if (stock && p.lingshi >= price) add({ id: 'buypill', cat: 'break', title: `购买${ITEM[P.pillFor].name}`, reason: `此地坊市有售，约 ${fmt(price)} 灵石（宿主现有 ${fmt(p.lingshi)}），服用后突破成功率 +${pct(ITEM[P.pillFor].breakPct ?? 0)}。`, urg: 80, gain: 70, growth: 50, risk: 0, cost: `${fmt(price)} 灵石`, links: [L('前往坊市', { t: 'page', page: 'market' })] });
        else add({ id: 'findpill', cat: 'break', title: `寻找${ITEM[P.pillFor].name}`, reason: `冲击${REALMS[P.bi.toRealm].name}可服${ITEM[P.pillFor].name}提升成功率 ${pct(ITEM[P.pillFor].breakPct ?? 0)}。来源：${ITEM[P.pillFor].from ?? '炼丹、拍卖'}。${stock ? `此地有售（约 ${fmt(price)} 灵石），但灵石不足。` : ''}`, urg: 50, gain: 55, growth: 40, risk: 0.1, links: [L('查看资源来源', { t: 'page', page: 'codex' }), ...(p.sect ? [L('宗门兑换', { t: 'tab', tab: 'sect' })] : [])] });
      }
    } else {
      for (const b of P.bi.blockers.filter(x => !x.includes('修为'))) {
        const law = b.includes('法则'), world = b.includes('世界') || b.includes('飞升台');
        add({ id: 'block_' + (law ? 'law' : world ? 'world' : 'tech'), cat: law ? 'law' : world ? 'travel' : 'tech', title: law ? '参悟法则' : world ? '前往更高层的世界' : '获取修仙功法', reason: `突破受阻：${b}。`, urg: 82, gain: 75, growth: 85, risk: world ? 0.3 : 0.05, links: law ? [L('参悟法则', { t: 'page', page: 'laws' })] : world ? [L('查看地图', { t: 'tab', tab: 'world' })] : [L(hasMarket(g) ? '前往坊市' : '查看宗门', hasMarket(g) ? { t: 'page', page: 'market' } : { t: 'page', page: 'sects' })] });
      }
    }
  }
  // —— 修炼 ——
  if (!P.full && !P.maxed && P.injury < 40) {
    const qiGood = P.rate >= 1.2;
    add({ id: 'cultivate', cat: 'cult', title: P.cultivating ? '继续修炼 / 闭关' : '开始修炼', reason: `修炼效率 ×${P.rate.toFixed(2)}${qiGood ? '，此地修炼条件不错' : ''}。距${P.realmText}圆满约 ${eta(P.daysToFull)}（修为 ${pct(P.xpPct)}）。`, urg: P.cultivating ? 30 : 48, gain: 40 + Math.min(25, P.rate * 10), growth: 55, risk: 0, time: eta(P.daysToFull), links: [P.cultivating ? L('闭关', { t: 'act', act: 'retreat' }) : L('开始修炼', { t: 'act', act: 'cultivate' })] });
  }
  if (p.realm >= 4 && P.rate < 0.6 && !P.full) add({ id: 'slowcult', cat: 'cult', title: '改善修炼环境', reason: `修炼效率仅 ×${P.rate.toFixed(2)}。灵气更浓的地点、洞府聚灵阵、相合的功法都能大幅提速。`, urg: 40, gain: 55, growth: 60, risk: 0.05, links: [L('地区地图', { t: 'tab', tab: 'world' }), L('查看功法', { t: 'page', page: 'techs' })] });
  // —— 功法 ——
  if (p.realm >= 3) {
    const shop = shopTechs(g).filter(x => { const t = TECH[x.id]; return t && t.cult && t.reqRealm <= p.realm && (!t.reqRoots || t.reqRoots.some(r => p.roots.some(o => o.elem === r))); });
    const better = shop.filter(x => { const t = TECH[x.id]; return (!P.tech || t.grade > P.tech.grade || (!P.tech.fits && techFits(p, t.id))) && x.price <= p.lingshi * 1.2; }).sort((a, b) => TECH[b.id].grade - TECH[a.id].grade)[0];
    const sectT = sectTechs(g).filter(x => x.ok && TECH[x.id]?.cult && !p.techs[x.id] && (!P.tech || TECH[x.id].grade > P.tech.grade) && (p.sect?.contrib ?? 0) >= x.cost)[0];
    if (!P.tech) add({ id: 'notech', cat: 'tech', title: '获取主修功法', reason: '宿主尚无主修功法，无法引气入体、修为难以增长。', urg: 90, gain: 85, growth: 95, risk: 0.05, links: better ? [L('前往坊市', { t: 'page', page: 'market' })] : [L('查看宗门', { t: 'page', page: 'sects' })] });
    else if (better || sectT) {
      const t = TECH[(better ?? sectT)!.id];
      add({ id: 'newtech', cat: 'tech', title: `${better ? '购买' : '兑换'}功法《${t.name}》`, reason: `当前主修《${P.tech.name}》${P.tech.fits ? '' : '与灵根不合（只有六成效率）'}${P.techBehind ? '品阶落后于境界' : ''}。《${t.name}》为 ${t.grade} 阶${techFits(p, t.id) ? '，与宿主灵根相合' : ''}。`, urg: P.tech.fits ? 50 : 70, gain: 70, growth: 80, risk: 0, cost: better ? `${fmt(better.price)} 灵石` : `${sectT!.cost} 贡献`, links: [better ? L('前往坊市', { t: 'page', page: 'market' }) : L('查看宗门', { t: 'tab', tab: 'sect' })] });
    } else if (!P.tech.fits || P.techBehind) add({ id: 'techlow', cat: 'tech', title: '寻找更合适的功法', reason: `主修《${P.tech.name}》${P.tech.fits ? '品阶已跟不上境界' : '与灵根不合，修炼只有六成效率'}。坊市、宗门藏经阁、秘境传承都可能获得。`, urg: 45, gain: 60, growth: 70, risk: 0.1, links: [L('查看功法', { t: 'page', page: 'techs' })] });
  }
  // —— 装备 ——
  if (P.unequipped > 0) add({ id: 'equip', cat: 'gear', title: '整理装备', reason: `背包里有 ${P.unequipped} 件可以穿戴但未装备的器物。`, urg: 55, gain: 45, risk: 0, links: [L('查看装备', { t: 'page', page: 'gear' })] });
  if (p.realm >= 4 && (P.emptySlots.length >= 2 || (P.gearGrade > 0 && P.gearGrade < P.wantGrade - 1))) {
    const shop = shopEquips(g).filter(x => (EQUIP[x.def]?.reqRealm ?? 99) <= p.realm && x.price <= p.lingshi);
    add({ id: 'gear', cat: 'gear', title: shop.length ? '在坊市添置装备' : '提升装备', reason: `${P.emptySlots.length >= 2 ? `装备栏有 ${P.emptySlots.length} 处空缺` : '装备品阶落后于境界'}，战力打了折扣。${shop.length ? `此地有 ${shop.length} 件买得起的装备。` : '可炼器、拍卖或从首领与秘境中获取。'}`, urg: 45, gain: 55, growth: 50, risk: 0, links: shop.length ? [L('前往坊市', { t: 'page', page: 'market' })] : [L('查看装备', { t: 'page', page: 'gear' }), L('炼器', { t: 'page', page: 'craft' })] });
  }
  // —— 灵石 ——
  if (P.wealthRatio < 0.5 || (P.full && P.pillFor && !P.bi.pills.length)) {
    const urg = P.wealthRatio < 0.15 ? 62 : 45;
    if (P.sellValue >= Math.max(20, p.lingshi * 0.3) && hasMarket(g)) add({ id: 'sell', cat: 'money', title: '出售多余材料', reason: `背包中可出售的材料约值 ${fmt(P.sellValue)} 灵石（${P.sellable.slice(0, 3).map(x => ITEM[x.id].name).join('、')}等）。`, urg, gain: 50, risk: 0, links: [L('前往坊市', { t: 'page', page: 'market' })] });
    if (reg?.feats.includes('guild') || svcs.includes('guild')) add({ id: 'bounty', cat: 'money', title: '接取悬赏', reason: `灵石储备 ${fmt(p.lingshi)}，偏少。悬赏可得灵石，但需要战斗。`, urg, gain: 50, growth: 30, risk: Math.max(0.15, Math.min(0.6, 0.3 + P.dangerGap * 0.05)), links: [L('接取悬赏', { t: 'act', act: 'bounty' }, '悬赏需要战斗，确定接取？')] });
    if (p.sect) { const done = p.sect.tasks.filter(t => t.accepted && (t.progress ?? 0) >= (t.n ?? 1)).length, open = p.sect.tasks.filter(t => !t.accepted).length; if (done || open) add({ id: 'sectTask', cat: 'sect', title: done ? '交付宗门任务' : '完成宗门任务', reason: done ? `有 ${done} 个宗门任务已可交付，可得灵石与贡献。` : `宗门有 ${open} 个任务可接，可得灵石与宗门贡献。`, urg: done ? 70 : urg - 5, gain: 50, growth: 30, risk: 0.15, links: [L('查看任务', { t: 'tab', tab: 'sect' })] }); }
    if (reg?.feats.includes('work') && p.realm < 5) add({ id: 'work', cat: 'money', title: '劳作谋生', reason: '低阶时劳作可稳定赚取少量灵石，毫无风险。', urg: urg - 10, gain: 30, risk: 0, links: [L('开始劳作', { t: 'act', act: 'work' })] });
    if (reg?.gather?.length || svcs.includes('gather') || svcs.includes('mine')) add({ id: 'gather', cat: 'money', title: '采集灵药 / 矿材', reason: '此地可以采集，材料既能自用也能出售。', urg: urg - 8, gain: 38, risk: 0.1, links: [L('采集', { t: 'act', act: 'gather' })] });
  }
  // —— 宗门 ——
  if (!p.sect && !p.ownSect && p.realm <= 7) {
    const ok = SECTS.filter(d => d.world === (reg?.world ?? 0) && !canJoin(g, d.id) && g.world.sects[d.id]?.alive && (!REGION[d.home]?.hidden || p.discovered.includes(d.home)));
    if (ok.length) add({ id: 'joinsect', cat: 'sect', title: `拜入${ok[0].name}`, reason: `宿主符合${ok.slice(0, 3).map(d => d.name).join('、')}的收徒条件。宗门提供功法、俸禄、任务与庇护。`, urg: p.realm >= 4 ? 52 : 40, gain: 60, growth: 70, risk: 0, links: [L('查看宗门', { t: 'page', page: 'sects' })] });
  }
  if (p.sect) {
    if (promoteInfo(g)?.ok) add({ id: 'promote', cat: 'sect', title: '申请宗门晋升', reason: '已满足晋升条件，晋升后俸禄、可兑换物品与功法都会提升。', urg: 60, gain: 55, growth: 50, risk: 0, links: [L('查看宗门', { t: 'tab', tab: 'sect' })] });
    if (tourneyReady(g)) add({ id: 'tourney', cat: 'sect', title: '参加宗门大比', reason: '宗门大比开放，名次优异可得大量贡献与声望。', urg: 45, gain: 55, growth: 40, risk: 0.25, links: [L('查看宗门', { t: 'tab', tab: 'sect' })] });
  }
  if (!p.ownSect && p.realm >= 6 && p.lingshi >= foundCost(g)) add({ id: 'found', cat: 'sect', title: '开宗立派', reason: `灵石已足（需 ${fmt(foundCost(g))}），可自创宗门。`, urg: 30, gain: 50, growth: 60, risk: 0.1, links: [L('创建宗门', { t: 'page', page: 'found' })] });
  // —— 秘境 / 机缘（只看已知） ——
  for (const s of W.secrets) {
    const gap = s.lv - P.lv, risk = Math.max(0.05, Math.min(0.95, 0.3 + gap * 0.07)), soon = s.daysLeft <= 10;
    if (gap > 8) continue;
    const reach = s.here || (s.travel !== null && s.travel < s.daysLeft);
    if (!reach) continue;
    add({ id: 'secret_' + s.id, cat: 'secret', title: `${s.here ? '探索' : '前往'}秘境「${s.name}」`, reason: `${s.regionName}的秘境强度约${lvName(s.lv)}（宿主${P.realmText}），${s.daysLeft} 天后关闭${s.here ? '' : `，路程约 ${s.travel} 天`}。秘境中有灵药、功法与传承。${gap >= 4 ? '对宿主而言相当凶险。' : ''}`, urg: soon ? 75 : 55, gain: 75, growth: 70, risk, time: s.here ? undefined : `${s.travel} 天`, links: [s.here ? L('进入秘境', { t: 'tab', tab: 'home' }, '秘境凶险，进入后可能陷入战斗，确定前往？') : L('前往' + s.regionName, { t: 'region', region: s.region })] });
  }
  if (secretsHere(g).length === 0 && W.auction) add({ id: 'auction', cat: 'gear', title: `关注${W.auction.regionName}拍卖会`, reason: `拍卖会 ${W.auction.daysLeft} 天后落槌，常有突破丹、延寿丹与法宝。`, urg: 30, gain: 45, risk: 0, links: [W.auction.region === p.loc ? L('查看拍卖', { t: 'page', page: 'auction' }) : L('前往' + W.auction.regionName, { t: 'region', region: W.auction.region })] });
  // —— 探索：附近已知、未到访、危险可接受的地点 ——
  const cand = W.sites.filter(s => !s.visited && s.danger <= P.lv + 3 && s.site.core !== 'hub' && s.shichen !== null).sort((a, b) => (b.cat === 'special' ? 1 : 0) - (a.cat === 'special' ? 1 : 0) || (a.shichen ?? 0) - (b.shichen ?? 0))[0];
  if (cand) add({ id: 'site_' + cand.site.id, cat: 'explore', title: `探索${cand.name}`, reason: `附近尚未到访的${cand.kind}，路程约 ${Math.max(1, Math.round(cand.shichen ?? 1))} 时辰，危险约${lvName(cand.danger)}。探索可得材料、感悟与奇遇。`, urg: 35, gain: 50, growth: 45, risk: Math.max(0.05, Math.min(0.8, 0.15 + (cand.danger - P.lv) * 0.06)), links: [L('前往该地点', { t: 'site', site: cand.site.id })] });
  const tracked = W.rumors.filter(r => r.track && r.site && r.until > g.day)[0] ?? W.rumors.filter(r => r.kind === 'treasure' && r.cred >= 4 && r.site)[0];
  if (tracked) add({ id: 'rumor_' + tracked.id, cat: 'explore', title: '追查传闻', reason: `「${tracked.text.slice(0, 40)}」——可信度 ${tracked.cred}/5（${tracked.cred >= 4 ? '较可信' : '真假难辨'}），${Math.max(0, Math.ceil(tracked.until - g.day))} 天内有效。【推测】传闻可能已过时或有诈。`, urg: 38, gain: 55, growth: 35, risk: 0.3, links: [L('查看传闻', { t: 'page', page: 'rumors' }), ...(tracked.site ? [L('前往该地点', { t: 'site', site: tracked.site })] : [])] });
  // —— 洞府 ——
  const cave = caveHere(g);
  if (cave?.plots.some(pl => pl.seed && (pl.ready ?? 1e18) <= g.day)) add({ id: 'harvest', cat: 'craft', title: '收获灵田', reason: '洞府灵田的灵药已经成熟。', urg: 50, gain: 40, risk: 0, links: [L('前往洞府', { t: 'page', page: 'cave' })] });
  if (!cave && p.realm >= 4 && !canOpenCave(g) && p.lingshi >= cavePrice(g) * 1.5 && (reg?.qi ?? 1) >= 1.2) add({ id: 'cave', cat: 'cult', title: '开辟洞府', reason: `此地灵气浓郁，${fmt(cavePrice(g))} 灵石即可开辟洞府，可建聚灵阵、灵田，长期提升修炼。`, urg: 30, gain: 50, growth: 60, risk: 0, cost: `${fmt(cavePrice(g))} 灵石`, links: [L('开辟洞府', { t: 'page', page: 'cave' })] });
  // —— 法则 / 跨界 ——
  const next = REALMS[p.realm + 1];
  if (p.realm >= 8 && next?.lawReq && lawTotal(p.laws) < next.lawReq && p.activity.kind !== 'law') add({ id: 'law', cat: 'law', title: '参悟法则', reason: `${next.name}需要法则感悟累计 ${next.lawReq} 层（当前 ${lawTotal(p.laws)} 层），越早参悟越好。`, urg: P.full ? 75 : 40, gain: 60, growth: 80, risk: 0, links: [L('参悟法则', { t: 'page', page: 'laws' })] });
  const w = WORLDS[reg?.world ?? 0];
  if (p.realm >= w.capRealm && p.stage >= 2 && WORLDS[w.id + 1]) add({ id: 'cap', cat: 'travel', title: `准备前往${WORLDS[w.id + 1].name}`, reason: `${w.name}最高只能修到${REALMS[w.capRealm].name}。进入条件：${WORLDS[w.id + 1].enterDesc}`, urg: 65, gain: 70, growth: 90, risk: 0.3, links: [L('查看地图', { t: 'tab', tab: 'world' })] });
  // —— 低境界起步 ——
  if (p.realm < 3 && p.xp === 0 && p.activity.kind === 'idle') add({ id: 'cultivate_start', cat: 'cult', title: '打坐修炼，打熬筋骨', reason: '凡人修行从打熬筋骨开始。时间会自动流逝，可在右上角调速。', urg: 70, gain: 50, risk: 0, links: [L('开始修炼', { t: 'act', act: 'cultivate' })] });
  return out;
}

/** 计算推荐：返回按推荐指数排序的行动（最多 n 项，只含可执行且有意义的） */
export function recommend(g: GameState, n = 5, goal?: SysGoal): SysAction[] {
  const P = analyzePlayer(g), W = analyzeWorld(g), gw = GW[goal ?? sysOf(g).goal] ?? {};
  const riskAverse = goal === 'steady' || goal === 'longevity' || sysOf(g).goal === 'steady' || sysOf(g).goal === 'longevity', bold = (goal ?? sysOf(g).goal) === 'gamble';
  const list = candidates(g, P, W).map(c => {
    const risk = c.risk ?? 0;
    // 紧急度与收益为主；成长价值加分；风险按目标偏好扣分；成功率低的再扣
    let s = c.urg * 0.55 + c.gain * 0.35 + (c.growth ?? 0) * 0.1;
    s -= risk * (riskAverse ? 30 : bold ? 6 : 16);
    if (c.success !== undefined) s -= (1 - c.success) * (riskAverse ? 18 : bold ? 4 : 10);
    s *= gw[c.cat] ?? 1;
    const score = Math.max(1, Math.min(100, Math.round(s)));
    return { id: c.id, cat: c.cat, title: c.title, reason: c.reason, score, success: c.success, risk, riskText: riskText(risk), time: c.time, cost: c.cost, links: c.links } as SysAction;
  });
  // 去重（同类别同 id 前缀只留最高）并过滤无意义的低分项
  const seen = new Set<string>(), out: SysAction[] = [];
  for (const a of list.sort((x, y) => y.score - x.score)) { const k = a.id.split('_')[0]; if (seen.has(k) && k !== 'secret') continue; seen.add(k); if (a.score >= 15) out.push(a); }
  return out.slice(0, n);
}
export { analyzePlayer, analyzeWorld, realmGrade, techPrice };
