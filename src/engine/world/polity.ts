// 宗门之外的势力：凡人王朝、妖族、地下组织、商业联盟、上古道统、跨界势力。
// 它们与宗门、地点、市场、世界事件相互影响：王朝更替让凡俗聚落动荡，妖族坐大会引发兽潮，
// 地下组织强盛时假消息变多，商盟兴旺时物价更平、商路更通。
import type { GameState } from '../../core/types';
import { chance, clamp, pick, ri, rand } from '../../core/rng';
import { REGION, regionsOf } from '../../data/regions';
import { WORLDS } from '../../data/realms';
import { note, addHistory } from './history';
import { startEvent } from './events';
import { siteWorld, regionMap } from '../sites';

export type PolityType = 'dynasty' | 'yao' | 'shadow' | 'merchant' | 'ancient' | 'cross';
export const POLITY_TYPE_NAMES: Record<PolityType, string> = { dynasty: '凡人王朝', yao: '妖族势力', shadow: '地下组织', merchant: '商业联盟', ancient: '上古道统', cross: '跨界势力' };
export interface Polity {
  id: number; name: string; type: PolityType; world: number;
  /** 实力 0–100 */ power: number; /** 稳定 0–100 */ stab: number;
  /** 影响的地区 */ regions: string[];
  /** 对其他势力（含宗门 id）的态度 -100..100 */ rel: Record<string, number>;
  founded: number; alive: boolean; fallen?: number;
  /** 当前图谋 */ goal: string;
}
export interface PolityWorld { list: Polity[]; next: number; acc: number[] }
export function polityWorld(g: GameState): PolityWorld {
  const w = g.world as GameState['world'] & { polity?: PolityWorld };
  if (!w.polity) { w.polity = { list: [], next: 1, acc: WORLDS.map(() => 0) }; seed(g, w.polity); }
  return w.polity;
}
const DYN_A = ['大', '北', '南', '东', '西', '后', '新'], DYN_B = ['周', '梁', '晋', '燕', '齐', '楚', '陈', '宋', '魏', '夏', '隋', '昭', '靖', '衡'];
const GOALS: Record<PolityType, string[]> = {
  dynasty: ['招揽供奉修士', '整饬边防', '开凿运河', '镇压民变', '寻访长生之术'],
  yao: ['夺回祖地', '培育妖王', '与魔修结盟', '吞并人族村镇'],
  shadow: ['操纵黑市', '散布假消息', '刺杀政敌', '倒卖禁物'],
  merchant: ['开辟新商路', '垄断灵材', '扶持散修', '修建驿站'],
  ancient: ['寻找传人', '守护封印', '重现道统'],
  cross: ['打通界门', '掠夺资源', '寻找故土'],
};
function mk(g: GameState, pw: PolityWorld, type: PolityType, world: number, name: string, day: number): Polity {
  const regs = regionsOf(world).filter(r => type === 'dynasty' ? ['town', 'city', 'road'].includes(r.type) : type === 'yao' ? ['forest', 'mountain', 'island'].includes(r.type) : true).map(r => r.id);
  const p: Polity = { id: pw.next++, name, type, world, power: ri(g, 25, 60), stab: ri(g, 45, 80), regions: regs.length ? regs.slice(0, ri(g, 1, Math.min(4, regs.length))) : [], rel: {}, founded: day - ri(g, 20, 600) * 360, alive: true, goal: pick(g, GOALS[type]) };
  pw.list.push(p); return p;
}
function seed(g: GameState, pw: PolityWorld) {
  const day = g.day;
  mk(g, pw, 'dynasty', 0, `${pick(g, DYN_A)}${pick(g, DYN_B)}王朝`, day);
  mk(g, pw, 'shadow', 0, '无面楼', day);
  mk(g, pw, 'yao', 1, '万妖盟', day);
  mk(g, pw, 'merchant', 1, '四海商盟', day);
  mk(g, pw, 'shadow', 1, '黑潮会', day);
  mk(g, pw, 'ancient', 1, '太初遗脉', day);
  mk(g, pw, 'cross', 2, '界外来客', day);
  mk(g, pw, 'yao', 2, '妖庭残部', day);
  mk(g, pw, 'merchant', 2, '琼华商会', day);
  for (const p of pw.list) for (const q of pw.list) if (p !== q && p.world === q.world) p.rel[String(q.id)] = Math.round((rand(g) - 0.5) * 80);
}
export function politiesOf(g: GameState, world?: number) { return polityWorld(g).list.filter(p => p.alive && (world === undefined || p.world === world)); }
/** 地下组织对消息准确度的干扰 0–0.3 */
export function shadowNoise(g: GameState, world: number) { return Math.min(0.3, politiesOf(g, world).filter(p => p.type === 'shadow').reduce((a, p) => a + p.power, 0) / 300); }

function tickOne(g: GameState, p: Polity, day: number, years: number) {
  const chaos = p.regions.reduce((a, r) => a + (g.world.regions[r]?.chaos ?? 0), 0) / Math.max(1, p.regions.length);
  p.stab = clamp(p.stab + (rand(g) - 0.5) * 8 * Math.sqrt(years) - (chaos > 40 ? 3 * years : 0) + (p.stab < 40 ? 1 : 0), 0, 100);
  p.power = clamp(p.power + (rand(g) - 0.48) * 6 * Math.sqrt(years) + (p.stab - 50) / 50 * years, 3, 100);
  if (chance(g, Math.min(1, 0.15 * years))) p.goal = pick(g, GOALS[p.type]);
  switch (p.type) {
    case 'dynasty': {
      if (p.stab < 10 && chance(g, Math.min(1, 0.35 * years))) {
        const old = p.name; p.alive = false; p.fallen = day;
        const np = mk(g, polityWorld(g), 'dynasty', p.world, `${pick(g, DYN_A)}${pick(g, DYN_B)}王朝`, day); np.founded = day; np.stab = 60; np.regions = p.regions;
        addHistory(g, { kind: 'polity', text: `${old}气数已尽，${np.name}取而代之。凡俗天下改朝换代。`, major: true });
        // 改朝换代让凡俗聚落动荡
        const sw = siteWorld(g);
        for (const r of p.regions) { const m = regionMap(g, r); if (!m) continue; for (const s of m.sites) if (['village', 'town', 'capital'].includes(s.kind)) { const st = (sw.dyn[s.id] ??= {}); st.pros = Math.max(0, (st.pros ?? 50) - 20); } const rs = g.world.regions[r]; if (rs) rs.chaos = Math.min(100, rs.chaos + 15); }
      }
      break;
    }
    case 'yao': {
      // 妖族坐大：兽潮
      let dz = 0; const sw = siteWorld(g);
      for (const r of regionsOf(p.world)) { const m = regionMap(g, r.id); if (m) for (const s of m.sites) dz += Math.max(0, sw.dyn[s.id]?.dz ?? 0); }
      p.power = clamp(p.power + dz / 200 * years, 3, 100);
      if (p.power > 75 && chance(g, Math.min(1, 0.12 * years))) {
        const r = pick(g, regionsOf(p.world).filter(x => ['town', 'city', 'forest', 'mountain'].includes(x.type)));
        if (r && startEvent(g, 'beast_tide', { region: r.id })) { p.power -= 25; note(g, { kind: 'polity', text: `${p.name}驱使群妖冲出山林，${r.name}一带兽潮滔天。`, major: true }); }
      }
      break;
    }
    case 'shadow': if (p.power > 60 && chance(g, Math.min(1, 0.08 * years))) note(g, { kind: 'polity', text: `坊间流言四起，据说是${p.name}在暗中推波助澜。` }, 0.4); break;
    case 'merchant': if (chance(g, Math.min(1, 0.1 * years))) note(g, { kind: 'polity', text: `${p.name}${p.power > 60 ? '开辟了新的商路，货通各地' : '的商队屡遭劫掠，生意艰难'}。` }, 0.4); break;
    case 'ancient': if (p.power > 70 && chance(g, Math.min(1, 0.04 * years))) note(g, { kind: 'polity', text: `${p.name}的门人重现世间，四处寻找有缘传人。`, major: true }); break;
    case 'cross': if (p.power > 65 && chance(g, Math.min(1, 0.05 * years))) { const r = pick(g, regionsOf(p.world)); if (r) { note(g, { kind: 'polity', text: `${p.name}自${r.name}的界隙中涌出，与本界修士发生冲突。`, major: true }); const rs = g.world.regions[r.id]; if (rs) rs.chaos = Math.min(100, rs.chaos + 20); p.power -= 20; } } break;
  }
  // 同界势力之间的结盟与敌对
  for (const q of politiesOf(g, p.world)) { if (q === p) continue; const k = String(q.id); p.rel[k] = clamp((p.rel[k] ?? 0) + (rand(g) - 0.5) * 10 * Math.sqrt(years), -100, 100); }
  // 衰亡（王朝之外）：实力过低且不稳
  if (p.type !== 'dynasty' && p.power < 6 && p.stab < 20 && chance(g, Math.min(1, 0.2 * years))) { p.alive = false; p.fallen = day; note(g, { kind: 'polity', text: `${p.name}分崩离析，从此销声匿迹。`, major: true }); }
}
/** 每月调用；玩家所在世界每年结算，其他世界每三年 */
export function tickPolity(g: GameState, day: number, dt: number) {
  const pw = polityWorld(g), here = REGION[g.player?.loc ?? '']?.world ?? 0;
  for (let w = 0; w < WORLDS.length; w++) {
    pw.acc[w] = (pw.acc[w] ?? 0) + dt;
    const need = w === here ? 360 : 1080; if (pw.acc[w] < need) continue;
    const years = pw.acc[w] / 360; pw.acc[w] = 0;
    for (const p of pw.list.filter(x => x.alive && x.world === w)) tickOne(g, p, day, years);
    // 新势力崛起（极少）
    const n = pw.list.filter(x => x.alive && x.world === w).length;
    if (n < 4 && w <= 3 && chance(g, Math.min(1, 0.02 * years))) { const t = pick(g, ['shadow', 'merchant', 'yao', 'ancient'] as PolityType[]); const np = mk(g, pw, t, w, `${pick(g, ['玄', '幽', '金', '青', '赤', '天'])}${pick(g, ['月', '风', '火', '鳞', '羽', '石'])}${t === 'merchant' ? '商会' : t === 'shadow' ? '阁' : t === 'yao' ? '妖府' : '道统'}`, day); np.founded = day; note(g, { kind: 'polity', text: `${WORLDS[w].name}新崛起一股势力：${np.name}（${POLITY_TYPE_NAMES[t]}）。`, major: true }); }
  }
  // 存档体积：只保留最近覆灭的 20 个
  const dead = pw.list.filter(x => !x.alive); if (dead.length > 20) pw.list = pw.list.filter(x => x.alive || dead.slice(-20).includes(x));
}
