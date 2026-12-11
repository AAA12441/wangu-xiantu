// NotificationManager：根据真实游戏状态主动提醒。每条提醒有 key、优先级与冷却，避免重复刷屏。
import type { GameState } from '../../core/types';
import { REGION } from '../../data/regions';
import { REALMS, realmName, lvName } from '../../data/realms';
import { ITEM } from '../../data/items';
import { hasMarket, buyPrice } from '../actions';
import { marketStock } from '../world';
import { analyzePlayer, analyzeWorld } from './analyze';
import { sysOf, sysSettings, MSG_CAP, type SysMsg, type SysLink } from './state';

interface Note { key: string; lv: SysMsg['lv']; text: string; cd: number; links?: SysLink[] }

function collect(g: GameState): Note[] {
  const p = g.player, P = analyzePlayer(g), W = analyzeWorld(g), out: Note[] = [], s = sysOf(g);
  if (P.lifeRatio < 0.15 && p.mode !== 'sandbox') out.push({ key: 'life', lv: 'warn', cd: 120, text: `宿主剩余寿元已不足 ${Math.max(1, Math.ceil(P.life))} 年，建议尽快突破境界或寻找延寿丹药。`, links: [{ label: '查看突破条件', nav: { t: 'page', page: 'break' } }] });
  if (P.injury >= 40) out.push({ key: 'injury', lv: 'warn', cd: 30, text: `检测到宿主伤势严重（${Math.round(P.injury)}），建议先静养疗伤，再行修炼或战斗。`, links: [{ label: '开始静养', nav: { t: 'act', act: 'heal' } }] });
  if (P.demon >= 60) out.push({ key: 'demon', lv: 'warn', cd: 60, text: `警告：宿主心魔已达 ${Math.round(P.demon)}，此时突破极易走火入魔。` });
  if (P.dangerGap >= 6 && !P.inSecret && !['town', 'city', 'sect'].includes(REGION[p.loc]?.type ?? '')) out.push({ key: 'danger_' + p.loc, lv: 'warn', cd: 45, text: `警告：此地存在约${lvName(P.regionLv)}的敌人，远超宿主当前实力，建议尽快离开或绕行。`, links: [{ label: '查看地图', nav: { t: 'tab', tab: 'world' } }] });
  if (P.full && !P.maxed) out.push({ key: `full_${p.realm}_${p.stage}`, lv: 'tip', cd: 3650, text: `检测到宿主修为已达到${P.bi.major ? REALMS[p.realm].name + '圆满' : P.realmText + '巅峰'}。${P.bi.can ? `当前突破成功率约 ${Math.round(P.biPill.chance * 100)}%。` : `尚有阻碍：${P.bi.blockers.filter(b => !b.includes('修为')).join('；')}。`}`, links: [{ label: '查看突破条件', nav: { t: 'page', page: 'break' } }] });
  for (const x of W.secrets) {
    out.push({ key: 'secret_' + x.id, lv: 'info', cd: 3650, text: `检测到${x.regionName}出现秘境「${x.name}」，强度约${lvName(x.lv)}，${x.daysLeft} 天后关闭。`, links: [{ label: x.here ? '查看' : '追踪秘境', nav: x.here ? { t: 'tab', tab: 'home' } : { t: 'region', region: x.region } }] });
    if (x.daysLeft <= 5 && (x.here || (x.travel ?? 99) < x.daysLeft)) out.push({ key: 'secretend_' + x.id, lv: 'tip', cd: 3650, text: `秘境「${x.name}」预计 ${x.daysLeft} 日后关闭。` });
  }
  if (P.tech && !P.tech.fits && p.realm >= 4) out.push({ key: 'techfit', lv: 'tip', cd: 360, text: `宿主主修功法《${P.tech.name}》与灵根不合，修炼效率只有六成，建议调整。`, links: [{ label: '查看功法', nav: { t: 'page', page: 'techs' } }] });
  if (P.unequipped > 0) out.push({ key: 'gear_' + p.gear.length, lv: 'info', cd: 180, text: `宿主有 ${P.unequipped} 件可装备的器物闲置。`, links: [{ label: '查看装备', nav: { t: 'page', page: 'gear' } }] });
  // 突破丹降价（只看本地坊市）
  if (P.pillFor && hasMarket(g) && p.realm >= 3) { const st = marketStock(g, p.loc).find(x => x.item === P.pillFor); if (st) { const pr = buyPrice(g, P.pillFor), base = ITEM[P.pillFor].price; if (pr <= base * 0.88) out.push({ key: 'pillprice_' + p.loc, lv: 'tip', cd: 60, text: `此地坊市${ITEM[P.pillFor].name}价格走低（约 ${pr} 灵石，常价约 ${base}），是较好的购买时机。`, links: [{ label: '前往坊市', nav: { t: 'page', page: 'market' } }] }); } }
  if (W.auction && W.auction.daysLeft <= 3) out.push({ key: 'auction_' + W.auction.region + '_' + Math.floor(g.day / 30), lv: 'info', cd: 3650, text: `${W.auction.regionName}拍卖会 ${W.auction.daysLeft} 天后落槌。` });
  for (const e of W.events) out.push({ key: 'ev_' + e.kind + '_' + (e.region ?? '') + '_' + Math.floor(g.day / 360), lv: 'info', cd: 3650, text: `天下大事：${e.name}${e.regionName ? `（${e.regionName}）` : ''}。` });
  // 与宿主有交情 / 恩情的人物：突破或陨落
  for (const [ids, r] of Object.entries(p.rel)) {
    const id = Number(ids), n = g.world.npcs[id]; if (!n) continue;
    const close = r.tags.length > 0 || r.favor >= 40 || r.debt > 0; if (!close) continue;
    const prev = s.npcR[id];
    if (!n.alive) { if (prev !== undefined && prev >= 0) { out.push({ key: 'npcdead_' + id, lv: 'info', cd: 3650, text: `宿主相识的${n.name}已经陨落${n.cause ? `（${n.cause}）` : ''}。` }); s.npcR[id] = -1; } continue; }
    if (prev !== undefined && prev >= 0 && n.realm > prev && n.realm >= 4) out.push({ key: `npcup_${id}_${n.realm}`, lv: 'info', cd: 3650, text: `宿主${r.debt > 0 ? '曾经帮助过的' : '相识的'}修士${n.name}已成功突破至${REALMS[n.realm]?.name ?? realmName(n.realm, 0)}。`, links: [{ label: '查看人物', nav: { t: 'page', page: 'npc', arg: id } }] });
    s.npcR[id] = n.realm;
  }
  return out;
}

/** 每日检查：返回本次新增的提醒（已写入 g.sys.msgs） */
export function checkSystem(g: GameState, force = false): SysMsg[] {
  const set = sysSettings(g), s = sysOf(g);
  if (!set.on || g.over || g.secret) return [];
  if (!force && g.day - s.checked < (set.freq === 0 ? 3 : 1)) return [];
  s.checked = g.day;
  const notes = collect(g), mul = set.freq === 0 ? 2 : set.freq === 2 ? 0.5 : 1, out: SysMsg[] = [];
  const order = { warn: 0, tip: 1, info: 2 };
  for (const n of notes.sort((a, b) => order[a.lv] - order[b.lv])) {
    if ((s.cd[n.key] ?? -1) > g.day) continue;
    if (set.freq === 0 && n.lv === 'info') continue;
    s.cd[n.key] = g.day + n.cd * mul;
    const m: SysMsg = { id: s.nextMsg++, day: g.day, lv: n.lv, key: n.key, text: n.text, links: n.links };
    s.msgs.push(m); out.push(m);
    if (out.length >= 3) break;
  }
  if (s.msgs.length > MSG_CAP) s.msgs.splice(0, s.msgs.length - MSG_CAP);
  // 冷却表瘦身：去掉过期很久的
  if (Object.keys(s.cd).length > 400) for (const k in s.cd) if (s.cd[k] < g.day) delete s.cd[k];
  return out;
}
export const unread = (g: GameState) => sysOf(g).msgs.filter(m => !m.read).length;
