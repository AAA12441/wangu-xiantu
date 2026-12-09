// 修仙助手：本地规则引擎。根据境界、资源、寿元、功法、装备与世界状态给出可直接跳转的建议。
import type { GameState } from '../core/types';
import { REGION } from '../data/regions';
import { REALMS, lvOf, lvName, realmName, gradeRealm, WORLDS } from '../data/realms';
import { TECH } from '../data/techniques';
import { ITEM } from '../data/items';
import { SECTS } from '../data/sects';
import { lawTotal } from '../data/traits';
import { yearsLeft, calcStats, gearOf } from './player';
import { breakInfo, xpFull, techFits, daysToFull, cultRate } from './cultivate';
import { canJoin, promoteInfo, tourneyReady } from './sect';
import { buyPrice } from './actions';
import { marketStock } from './world';
import { caveHere, canOpenCave, cavePrice } from './cave';
import { eta } from './time';
import { fmt } from '../core/fmt';

/** 跳转目标：界面据此打开相应页面 */
export type Jump = 'cultivate' | 'break' | 'market' | 'map' | 'bag' | 'techs' | 'sect' | 'sects' | 'gear' | 'cave' | 'craft' | 'laws' | 'rest' | 'explore' | 'rankings' | 'relations';
export interface Advice { id: string; level: 'urgent' | 'tip' | 'info'; text: string; jump?: Jump; jumpArg?: string }
export function advise(g: GameState): Advice[] {
  const p = g.player, out: Advice[] = [], reg = REGION[p.loc], lv = lvOf(p.realm, p.stage), s = calcStats(g), left = yearsLeft(g);
  const add = (id: string, level: Advice['level'], text: string, jump?: Jump, jumpArg?: string) => out.push({ id, level, text, jump, jumpArg });
  if (p.activity.kind === 'travel') return out;
  // 生存类
  if (left < Math.max(5, REALMS[p.realm].life * 0.08) && p.mode !== 'sandbox') add('life', 'urgent', `寿元仅剩约 ${Math.max(0, Math.floor(left))} 年。尽快突破大境界，或寻延寿丹药、延寿传承。`, xpFull(p) ? 'break' : 'market');
  if (p.injury >= 40) add('injury', 'urgent', `伤势严重（${Math.round(p.injury)}），修炼与战力大打折扣。先静养或服用疗伤丹。`, 'rest');
  if (p.hp < s.hp * 0.4 && p.injury < 40) add('hp', 'tip', '生命不足四成，此时遇敌十分危险。', 'rest');
  if (p.toxin >= 50) add('toxin', 'tip', `丹毒累积（${Math.round(p.toxin)}），丹药效果下降。停药一段时间或服用化毒丹。`, 'bag');
  if (p.demon >= 50) add('demon', 'urgent', `心魔深重（${Math.round(p.demon)}），突破与心魔劫极其危险。服清心丹、去金蝉寺，或静心修养。`, 'bag');
  if (reg && reg.danger > lv + 6 && !['town', 'city', 'sect'].includes(reg.type)) add('danger', 'urgent', `${reg.name}的敌人约为${lvName(reg.danger)}，远超你的实力，尽快离开。`, 'map');
  // 修炼类
  if (p.realm === 0 && p.xp === 0 && p.activity.kind === 'idle') add('start', 'tip', '点击「打坐修炼」开始打熬筋骨；时间会自动流逝，可用右上角调速。', 'cultivate');
  if (p.realm >= 3 && !p.mainTech) add('notech', 'urgent', '你还没有修仙功法，无法引气入体。可去云岚城坊市购买，或拜入宗门获授。', reg?.feats.includes('market') ? 'market' : 'sects');
  if (p.mainTech && p.realm >= 4 && !techFits(p, p.mainTech)) add('fit', 'tip', `主修功法《${TECH[p.mainTech].name}》与你的灵根不合，修炼只有六成效率。换一门属性相合的功法。`, 'techs');
  if (p.mainTech && p.realm >= 5 && TECH[p.mainTech].grade < Math.max(1, gradeRealm(1) + Math.floor(p.realm / 2) - 1) && TECH[p.mainTech].grade <= 2 && p.realm >= 6) add('lowtech', 'tip', `《${TECH[p.mainTech].name}》品阶已跟不上你的境界，寻一门更高阶的主修功法。`, 'techs');
  const bi = breakInfo(g, []);
  if (xpFull(p) && p.realm < REALMS.length - 1) {
    if (bi.can) {
      const withPills = bi.pills.length ? breakInfo(g, bi.pills).chance : bi.chance;
      if (bi.major && p.realm >= 3 && p.insight < 60) add('insight', 'tip', `修为已圆满，但瓶颈感悟只有 ${Math.floor(p.insight)}%，此时冲关成功率仅 ${(withPills * 100).toFixed(0)}%。去历练、战斗、与人论道以积累感悟。`, 'explore');
      else add('break', 'urgent', `修为已达突破要求，当前成功率约 ${(withPills * 100).toFixed(0)}%。`, 'break');
      if (bi.major && !bi.pills.length && p.physique !== 'hundun') { const pill = Object.values(ITEM).find(i => i.breakRealm === bi.toRealm); if (pill) { const here = reg?.feats.includes('market') && marketStock(g, p.loc).some(x => x.item === pill.id); add('pill', 'tip', `建议备一枚${pill.name}（成功率 +${Math.round((pill.breakPct ?? 0) * 100)}%）${here ? `，此地坊市有售，约 ${fmt(buyPrice(g, pill.id))} 灵石` : '。'}`, here ? 'market' : 'craft'); } }
      if (bi.trib) { const armor = gearOf(p, 'armor') ?? gearOf(p, 'treasure'); if (!armor) add('trib', 'tip', '此次突破将引来天劫。建议先备好防御法宝、渡劫阵盘与疗伤丹药。', 'gear'); }
    } else for (const b of bi.blockers.filter(x => !x.includes('修为'))) add('block_' + b.slice(0, 6), 'urgent', b, b.includes('法则') ? 'laws' : b.includes('功法') ? 'sects' : 'map');
  } else if (p.activity.kind !== 'cultivate' && p.realm < REALMS.length - 1 && p.injury < 40) add('idle', 'info', `当前没有在修炼。按现有效率（×${cultRate(g).total.toFixed(2)}），距小境界圆满还需约 ${eta(daysToFull(g) + (p.activity.kind === 'cultivate' ? 0 : 0))}。`, 'cultivate');
  if (p.realm >= 4 && cultRate(g).total < 0.5 && !xpFull(p)) add('slow', 'tip', '修炼效率偏低。灵气更浓的地点、聚灵阵洞府、更好的功法与丹药都能大幅提速。', 'map');
  if (p.realm >= 8 && lawTotal(p.laws) < (REALMS[p.realm + 1]?.lawReq ?? 0)) add('law', 'tip', `下一大境界需要法则感悟累计 ${REALMS[p.realm + 1].lawReq} 层（当前 ${lawTotal(p.laws)}）。可在「法则」中选择一条参悟。`, 'laws');
  if (p.realm === WORLDS[reg?.world ?? 0].capRealm && p.stage >= 2) { const nw = WORLDS[(reg?.world ?? 0) + 1]; if (nw) add('cap', 'tip', `${WORLDS[reg.world].name}最高只能修到${REALMS[p.realm].name}。${nw.name}：${nw.enterDesc}`, 'map'); }
  // 发展类
  if (!p.sect && p.realm <= 6) { const open = SECTS.filter(d => d.world === (reg?.world ?? 0) && !canJoin(g, d.id)); if (open.length) add('sect', 'info', `${open.slice(0, 2).map(d => d.name).join('、')}正在招收弟子，你符合条件。宗门可提供功法、俸禄与庇护。`, 'sects'); }
  if (p.sect) { const pi = promoteInfo(g); if (pi?.ok) add('promote', 'tip', '你已满足宗门晋升条件。', 'sect'); if (tourneyReady(g)) add('tourney', 'info', '宗门大比已可参加，名次优异可得大量贡献与声望。', 'sect'); }
  if (p.realm >= 4 && !p.caves.length && !canOpenCave(g) && p.lingshi >= cavePrice(g) * 1.5 && reg.qi >= 1.2) add('cave', 'info', `此地灵气不错，可花 ${fmt(cavePrice(g))} 灵石开辟洞府，建聚灵阵与灵田。`, 'cave');
  if (caveHere(g)?.plots.some(pl => pl.seed && (pl.ready ?? 1e18) <= g.day)) add('harvest', 'tip', '洞府灵田有灵药成熟了。', 'cave');
  const secret = g.world.events.find(e => e.kind === 'secret' && e.region && REGION[e.region]?.world === reg?.world && Math.abs(Number(e.data?.lv ?? 0) - lv) <= 6);
  if (secret) add('secret', 'info', `「${secret.name}」正在${REGION[secret.region!].name}开启，强度约${lvName(Number(secret.data?.lv ?? lv))}，${Math.ceil(secret.until - g.day)} 天后关闭。`, 'map', secret.region);
  if (g.world.auction && REGION[g.world.auction.region]?.world === reg?.world && g.world.auction.day >= g.day) add('auction', 'info', `${REGION[g.world.auction.region].name}拍卖会将于 ${Math.ceil(g.world.auction.day - g.day)} 天后落槌。`, 'map', g.world.auction.region);
  if (!gearOf(p, 'weapon') && p.gear.length) add('equip', 'tip', '你有未装备的武器/法宝。', 'gear');
  const order = { urgent: 0, tip: 1, info: 2 }; out.sort((a, b) => order[a.level] - order[b.level]);
  void realmName; return out.slice(0, 5);
}
