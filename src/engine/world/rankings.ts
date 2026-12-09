// 天下榜单：天骄、战力、境界、宗门、财富、至宝、丹道、剑道、通缉、风云奇人。
import type { GameState, NPC } from '../../core/types';
import { REGION } from '../../data/regions';
import { lvOf, powerAt, realmName, WORLDS } from '../../data/realms';
import { pathLv } from '../../data/traits';
import { fmt } from '../../core/fmt';
import { DAYS_YEAR } from '../../core/time';
import { aliveNpcs, curDay } from './history';
import { npcAge, npcLifespan, npcPower, npcTitle, worldOfNpc } from './npc';
import { sectMembers } from './sects';

export type RankBoard = 'genius' | 'power' | 'realm' | 'sect' | 'wealth' | 'treasure' | 'alchemy' | 'sword' | 'wanted' | 'wonder';
export interface RankEntry {
  rank: number; name: string; sub: string; value: number; valueText: string;
  npc?: number; sect?: string; isPlayer?: boolean;
}
export const RANK_BOARD_NAMES: Record<RankBoard, string> = {
  genius: '天骄榜', power: '战力榜', realm: '境界榜', sect: '宗门榜', wealth: '财富榜',
  treasure: '至宝榜', alchemy: '丹道榜', sword: '剑道榜', wanted: '通缉榜', wonder: '风云榜',
};
type Row = Omit<RankEntry, 'rank'>;
/** 年少：不到寿元的一成半，或未满四十 */
const isYoung = (age: number, life: number) => age < Math.max(40, life * 0.15);

/**
 * 某榜单的前若干名。world 省略时为诸界总榜。玩家也会上榜：
 * 战力优先取传入的 playerPower，否则按境界基数估算。
 */
export function rankings(g: GameState, board: RankBoard, world?: number, top = 20, playerPower?: number): RankEntry[] {
  const day = curDay(g);
  const rows: Row[] = [];
  const npcs = aliveNpcs(g).filter(n => world === undefined || worldOfNpc(n) === world);
  const row = (n: NPC, value: number, valueText: string, sub?: string): Row =>
    ({ name: n.name, sub: sub ?? npcTitle(n, g), value, valueText, npc: n.id });
  const p = g.player;
  const pIn = !!p && typeof p.name === 'string' && (world === undefined || (REGION[p.loc]?.world ?? 0) === world);
  const pPow = pIn ? Math.max(1, Math.round(playerPower ?? powerAt(p.realm ?? 0, p.stage ?? 0))) : 0;
  const pSub = pIn ? (p.sect && g.world.sects[p.sect.id] ? g.world.sects[p.sect.id].name : '道友本人') : '';
  const me = (value: number, valueText: string, sub = pSub): Row => ({ name: p.name, sub, value, valueText, isPlayer: true });
  switch (board) {
    case 'genius': {
      for (const n of npcs) {
        const age = npcAge(n, day);
        if (age < 10 || !isYoung(age, npcLifespan(n))) continue;
        const v = Math.round(npcPower(n) * (0.5 + n.talent / 100));
        rows.push(row(n, v, `${realmName(n.realm, n.stage)} · ${age}岁`));
      }
      if (pIn) {
        const age = Math.floor((g.day - (p.born ?? g.day)) / DAYS_YEAR);
        if (age < 40) rows.push(me(pPow, `${realmName(p.realm ?? 0, p.stage ?? 0)} · ${age}岁`));
      }
      break;
    }
    case 'power':
      for (const n of npcs) { const v = npcPower(n); rows.push(row(n, v, fmt(v))); }
      if (pIn) rows.push(me(pPow, fmt(pPow)));
      break;
    case 'realm':
      for (const n of npcs) rows.push(row(n, lvOf(n.realm, n.stage) + n.prog * 0.99, realmName(n.realm, n.stage)));
      if (pIn) rows.push(me(lvOf(p.realm ?? 0, p.stage ?? 0), realmName(p.realm ?? 0, p.stage ?? 0)));
      break;
    case 'sect':
      for (const id in g.world.sects) {
        const s = g.world.sects[id];
        if (!s.alive || (world !== undefined && s.world !== world)) continue;
        const lead = g.world.npcs[s.leader];
        const mine = !!s.isPlayer || (!!p && p.ownSect === id);
        const cnt = sectMembers(g, id).length + s.mass;
        rows.push({
          name: s.name, sub: `${WORLDS[s.world].name} · 宗主${mine ? p?.name ?? '' : lead?.name ?? '空悬'} · 门人${cnt}`,
          value: s.power, valueText: fmt(s.power), sect: id, isPlayer: mine || undefined,
        });
      }
      break;
    case 'wealth':
      for (const n of npcs) rows.push(row(n, n.wealth, fmt(n.wealth) + '灵石'));
      if (pIn) rows.push(me(p.lingshi ?? 0, fmt(p.lingshi ?? 0) + '灵石'));
      break;
    case 'treasure':
      for (const n of npcs) {
        if (!n.treasure) continue;
        const v = Math.round(npcPower(n) * n.gear);
        rows.push({ name: n.treasure, sub: `持有者：${n.name}（${npcTitle(n, g)}）`, value: v, valueText: `威能 ${fmt(v)}`, npc: n.id });
      }
      break;
    case 'alchemy':
      for (const n of npcs) {
        if (n.path !== 'alchemy' || n.craft <= 0) continue;
        rows.push(row(n, n.craft * 100 + lvOf(n.realm, n.stage), `${n.craft}品丹师`));
      }
      if (pIn) {
        const lv = pathLv(p.paths?.alchemy);
        if (lv > 0) rows.push(me(lv * 100 + lvOf(p.realm ?? 0, p.stage ?? 0), `${lv}品丹师`));
      }
      break;
    case 'sword':
      for (const n of npcs) { if (n.path === 'sword') { const v = npcPower(n); rows.push(row(n, v, fmt(v))); } }
      if (pIn && pathLv(p.paths?.sword) > 0) rows.push(me(pPow, fmt(pPow)));
      break;
    case 'wanted':
      for (const n of npcs) { if (n.evil >= 30) rows.push(row(n, Math.round(n.evil), `恶名 ${Math.round(n.evil)}`)); }
      if (pIn && (p.karma ?? 0) <= -30) rows.push(me(Math.round(-p.karma), `恶名 ${Math.round(-p.karma)}`));
      break;
    case 'wonder':
      for (const n of npcs) { if (n.fame > 0) rows.push(row(n, n.fame, `名望 ${fmt(n.fame)}`)); }
      if (pIn && (p.rep?.fame ?? 0) > 0) rows.push(me(p.rep.fame, `名望 ${fmt(p.rep.fame)}`));
      break;
  }
  rows.sort((a, b) => b.value - a.value || (a.npc ?? 0) - (b.npc ?? 0));
  return rows.slice(0, Math.max(1, top)).map((r, i) => ({ rank: i + 1, ...r }));
}
