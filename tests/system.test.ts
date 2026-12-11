// 「系统」智能修仙助手：100+ 种玩家状态下的推荐合理性、问答（同义说法、上下文、实体、诚实拒答）、
// 信息权限（不泄露未发现的内容）、主动提醒的冷却、存档往返与性能。
import { describe, it, expect } from 'vitest';
import { rollFate, drawSeed } from '../src/engine/fate';
import { newGame } from '../src/engine/state';
import { serialize, parseSave, checksum } from '../src/engine/save';
import { recommend, ask, answer, makePlan, checkSystem, sysOf, analyzePlayer, GOALS, type SysAction, type SysLink, type SysGoal } from '../src/engine/system';
import { breakInfo, xpNeedOf } from '../src/engine/cultivate';
import { lifespanOf } from '../src/engine/player';
import { REGION, REGIONS } from '../src/data/regions';
import { REALMS, lvOf, MAX_REALM } from '../src/data/realms';
import { ITEM, EQUIP } from '../src/data/items';
import { TECH } from '../src/data/techniques';
import { regionMap, siteKnown, psites } from '../src/engine/sites';
import type { GameState } from '../src/core/types';

const make = (seed = 7): GameState => { const d = rollFate(drawSeed(seed, 0), 1); return newGame(seed, { name: '测试', sex: 0, background: d.background, mode: 'standard', rolled: d.rolled, fate: { draw: d, draws: 1 } }); };
const PAGES = new Set(['break', 'bag', 'gear', 'techs', 'laws', 'market', 'sects', 'codex', 'npcs', 'cave', 'craft', 'found', 'rumors', 'auction', 'attrs', 'npc', 'sys:plan', 'rankings']);
function validLink(g: GameState, l: SysLink) {
  const n = l.nav;
  if (n.t === 'page') expect(PAGES.has(n.page), `页面 ${n.page}`).toBe(true);
  if (n.t === 'region') { expect(REGION[n.region]).toBeTruthy(); expect(!REGION[n.region].hidden || g.player.discovered.includes(n.region)).toBe(true); }
  if (n.t === 'site') { const m = regionMap(g, g.player.loc)!, s = m.sites.find(x => x.id === n.site); expect(s, `地点 ${n.site}`).toBeTruthy(); expect(siteKnown(g, s!)).toBe(true); }
}
function checkList(g: GameState, list: SysAction[]) {
  expect(list.length).toBeLessThanOrEqual(5);
  const ids = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    expect(a.score).toBeGreaterThanOrEqual(1); expect(a.score).toBeLessThanOrEqual(100);
    if (i) expect(a.score).toBeLessThanOrEqual(list[i - 1].score);
    expect(ids.has(a.id)).toBe(false); ids.add(a.id);
    expect(a.links.length).toBeGreaterThan(0); a.links.forEach(l => validLink(g, l));
    if (a.success !== undefined) { expect(a.success).toBeGreaterThanOrEqual(0); expect(a.success).toBeLessThanOrEqual(1); }
    expect(a.title.length).toBeGreaterThan(1); expect(a.reason.length).toBeGreaterThan(4);
    expect(a.reason).not.toMatch(/undefined|NaN|\[object/);
  }
}

// ───────── 状态生成：境界 × 修为 × 伤势 × 寿元 × 资源 × 功法 × 地点 ─────────
interface Sc { name: string; g: GameState }
function scenarios(): Sc[] {
  const out: Sc[] = [];
  const mut = (name: string, seed: number, f: (g: GameState) => void) => { const g = make(seed); f(g); out.push({ name, g }); };
  const realms = [0, 2, 3, 4, 5];
  for (const seed of [3, 11]) for (const r of realms) for (const full of [false, true]) for (const hurt of [0, 55]) {
    mut(`s${seed} r${r} full${full} hurt${hurt}`, seed, g => { const p = g.player; p.realm = r; p.stage = full ? 3 : 1; p.xp = full ? xpNeedOf(p) : 0; p.injury = hurt; if (r >= 3 && !p.mainTech) { const t = Object.values(TECH).find(x => x.cult && x.reqRealm <= r); if (t) { p.techs[t.id] = { lv: 0, exp: 0 }; p.mainTech = t.id; } } });
  }
  for (const seed of [5, 9, 21]) {
    mut(`s${seed} 寿元将尽`, seed, g => { g.player.born = g.day - (lifespanOf(g) - 1.5) * 360; });
    mut(`s${seed} 重伤`, seed, g => { g.player.injury = 90; g.player.hp = 1; });
    mut(`s${seed} 心魔`, seed, g => { g.player.demon = 75; });
    mut(`s${seed} 丹毒`, seed, g => { g.player.toxin = 70; });
    mut(`s${seed} 身无分文`, seed, g => { g.player.lingshi = 0; g.player.realm = 4; });
    mut(`s${seed} 富可敌国`, seed, g => { g.player.lingshi = 1e7; g.player.realm = 6; });
    mut(`s${seed} 无功法`, seed, g => { g.player.realm = 4; g.player.mainTech = undefined; });
    mut(`s${seed} 筑基圆满有丹`, seed, g => { const p = g.player; p.realm = 4; p.stage = 3; p.xp = xpNeedOf(p); p.inv['pill_break5'] = 1; p.insight = 80; const t = Object.values(TECH).find(x => x.cult && x.reqRealm <= 4); if (t) { p.techs[t.id] = { lv: 0, exp: 0 }; p.mainTech = t.id; } });
    mut(`s${seed} 筑基圆满无感悟`, seed, g => { const p = g.player; p.realm = 4; p.stage = 3; p.xp = xpNeedOf(p); p.insight = 5; const t = Object.values(TECH).find(x => x.cult && x.reqRealm <= 4); if (t) { p.techs[t.id] = { lv: 0, exp: 0 }; p.mainTech = t.id; } });
    mut(`s${seed} 入宗`, seed, g => { g.player.realm = 4; g.player.sect = { id: 'luoxia', rank: 1, contrib: 500, joined: 0, tasks: [], taskDay: 0, lastTourney: -9999 }; });
    mut(`s${seed} 赶路`, seed, g => { g.player.activity = { kind: 'travel', to: 'qingshi', left: 2, total: 3, from: g.player.loc }; });
    mut(`s${seed} 高境界`, seed, g => { const p = g.player; p.realm = 9; p.stage = 2; p.xp = 0; });
    mut(`s${seed} 化神圆满缺法则`, seed, g => { const p = g.player; p.realm = 8; p.stage = 3; p.xp = xpNeedOf(p); p.laws = {}; });
  }
  for (const seed of [31, 47]) for (const r of [6, 7, 8]) for (const full of [false, true]) mut(`s${seed} 高阶 r${r} full${full}`, seed, g => { const p = g.player; p.realm = r; p.stage = full ? 3 : 0; p.xp = full ? xpNeedOf(p) : 0; p.lingshi = 5000; });
  // 险地：把玩家放进远超实力的地区
  const danger = REGIONS.filter(r => r.world === 0 && !r.hidden && r.danger >= 20 && !['town', 'city', 'sect'].includes(r.type));
  for (const [i, r] of danger.slice(0, 4).entries()) for (const seed of [2, 8]) mut(`险地 ${r.name} ${seed}`, seed + i, g => { g.player.loc = r.id; g.player.discovered.push(r.id); psites(g).at = undefined; });
  // 目标 × 状态
  for (const goal of GOALS) mut(`目标 ${goal.id}`, 13, g => { sysOf(g).goal = goal.id; g.player.realm = 5; g.player.lingshi = 3000; g.player.injury = 20; });
  // 背包里有闲置装备 / 延寿丹
  mut('闲置装备', 4, g => { const e = Object.values(EQUIP).find(x => x.reqRealm <= 0)!; g.player.gear.push({ uid: 999, def: e.id, q: 1, lv: 0, refine: 0, dur: 100, maxDur: 100, affixes: [], identified: true, bound: false }); });
  mut('有延寿丹将尽', 6, g => { g.player.inv['pill_life1'] = 2; g.player.born = g.day - (lifespanOf(g) - 2) * 360; });
  return out;
}

const SC = scenarios();
describe('系统·行动推荐', () => {
  it(`覆盖 ${SC.length} 种玩家状态（≥100），推荐都合法、有序、可执行`, () => {
    expect(SC.length).toBeGreaterThanOrEqual(100);
    for (const { name, g } of SC) { try { checkList(g, recommend(g, 5)); } catch (e) { throw new Error(`${name}: ${(e as Error).message}`); } }
  });
  it('紧急情况排在前面：寿元将尽、重伤、险地、可突破', () => {
    for (const { name, g } of SC) {
      const top = recommend(g, 3).map(a => a.cat), P = analyzePlayer(g);
      if (name.includes('寿元将尽')) expect(top.some(c => c === 'life' || c === 'break'), name).toBe(true);
      if (name.includes('重伤')) expect(top, name).toContain('heal');
      if (name.startsWith('险地') && P.dangerGap >= 6) expect(recommend(g, 1)[0].cat, name).toBe('safe');
      if (name.includes('筑基圆满有丹')) expect(top, name).toContain('break');
      if (name.includes('有延寿丹将尽')) expect(recommend(g, 2).some(a => a.id === 'lifepill'), name).toBe(true);
    }
  });
  it('不推荐无法执行的操作', () => {
    for (const { name, g } of SC) {
      const list = recommend(g, 5), P = analyzePlayer(g);
      if (!P.full) expect(list.some(a => a.id === 'break'), name).toBe(false);
      if (P.full && !breakInfo(g).can) expect(list.some(a => a.id === 'break'), name).toBe(false);
      for (const a of list) if (a.id === 'buypill') expect(g.player.lingshi, name).toBeGreaterThan(0);
      if (g.player.activity.kind === 'travel') expect(list.every(a => a.cat === 'travel'), name).toBe(true);
      if (name.includes('化神圆满缺法则')) expect(list.some(a => a.cat === 'law'), name).toBe(true);
    }
  });
  it('成功率与突破判断一致', () => {
    for (const { g } of SC) { const b = recommend(g, 5).find(a => a.id === 'break'); if (b) { const bi = breakInfo(g, []), c = breakInfo(g, bi.pills).chance; expect(b.success).toBeCloseTo(c, 5); } }
  });
  it('不同发展目标给出不同的推荐', () => {
    const g = make(13); g.player.realm = 5; g.player.lingshi = 3000; g.player.injury = 25;
    const orders = new Set(GOALS.map(x => recommend(g, 5, x.id as SysGoal).map(a => a.id).join(',')));
    expect(orders.size).toBeGreaterThan(1);
    const steady = recommend(g, 5, 'steady'), gamble = recommend(g, 5, 'gamble');
    const avgRisk = (l: SysAction[]) => l.reduce((a, x) => a + x.risk * x.score, 0) / Math.max(1, l.reduce((a, x) => a + x.score, 0));
    expect(avgRisk(steady)).toBeLessThanOrEqual(avgRisk(gamble) + 1e-9);
  });
  it('成长计划：短中长期有进度与条件', () => {
    for (const goal of GOALS) { const g = make(17); const pl = makePlan(g, goal.id); for (const s of [pl.short, pl.mid, pl.long]) { expect(s.progress).toBeGreaterThanOrEqual(0); expect(s.progress).toBeLessThanOrEqual(1); expect(s.title).not.toMatch(/undefined|NaN/); } }
  });
});

// ───────── 问答 ─────────
const SAME: Record<string, string[]> = {
  money: ['怎么赚钱', '怎么获得灵石', '我没钱了怎么办', '如何快速获得灵石', '目前最赚钱的方法是什么', '缺钱', '钱不够用'],
  what_now: ['我现在应该做什么', '我该干嘛', '接下来做什么好', '给点建议', '下一步怎么办'],
  break_can: ['我现在能突破吗', '可以突破了吗', '突破需要什么'],
  break_why: ['为什么我的突破成功率这么低', '突破失败的原因', '突破几率怎么这么低'],
  lifespan: ['如何延长寿元', '我还能活多久', '怎么延寿'],
  tech_fit: ['我适合修炼什么功法', '推荐一门功法', '该练什么功法'],
  explore_where: ['附近有什么值得探索的地方', '我应该去哪里探索', '附近有什么好玩的', '推荐个去处'],
  sects_q: ['附近有哪些宗门', '哪个宗门适合我', '我该拜入哪个宗'],
  news_q: ['最近修仙界发生了什么', '最近有什么大事', '天下局势如何'],
  analyze: ['分析一下我的实力', '评估一下我', '我的实力如何'],
  cult_speed: ['如何提高修炼速度', '修炼太慢了', '怎么加快修炼'],
  power_up: ['如何提高战斗力', '怎么变强', '提升实力'],
  plan_q: ['帮我制定未来十年的修炼计划', '规划一下成长路线', '我的长期发展方向'],
  lack: ['我现在最缺少什么资源', '我缺什么'],
  secret_q: ['有没有即将关闭的秘境', '哪个秘境适合我的境界'],
  sellable: ['我背包中的哪些物品可以出售', '有什么可以卖的'],
  found_sect: ['如何创建自己的宗门', '我想开宗立派'],
  strong_sect: ['当前最强大的宗门是什么', '宗门排名'],
  wars_q: ['哪些势力之间正在发生战争', '最近有宗门开战吗'],
  sect_promote: ['如何成为宗门长老', '怎么晋升'],
  better_gear: ['如何获得更好的法宝', '去哪弄更好的装备'],
  gear_change: ['我应该更换什么装备'],
  why_lose: ['为什么我会输掉战斗'],
  fight_flee: ['我现在应该战斗还是逃跑'],
  cult_or_explore: ['我应该继续修炼还是外出探索'],
  aptitude: ['我的灵根和体质有什么优势', '我是什么灵根'],
  greet: ['你好', '系统你好'],
  thanks: ['谢谢'],
  level_fast: ['如何快速提升境界', '教我修炼', '怎么升级最快'],
  improve_talent: ['如何改善自己的天赋'],
  herb_where: ['附近哪里可以采集灵药'],
};
describe('系统·问答', () => {
  it('同一问题的不同说法识别为同一意图，且回答基于数据', () => {
    const g = make(7);
    for (const [intent, qs] of Object.entries(SAME)) for (const q of qs) {
      const a = answer(g, q);
      expect(a.intent, q).toBe(intent);
      expect(a.text.length, q).toBeGreaterThan(8);
      expect(a.text, q).not.toMatch(/undefined|NaN|\[object/);
      a.links?.forEach(l => validLink(g, l));
    }
  });
  it('「能突破吗」调用真实的突破判断', () => {
    const g = make(9), p = g.player; p.realm = 4; p.stage = 3; p.xp = xpNeedOf(p); p.inv['pill_break5'] = 1; p.insight = 70;
    const bi = breakInfo(g, []), c = Math.round(breakInfo(g, bi.pills).chance * 100);
    expect(answer(g, '我现在能突破吗').text).toContain(`${c}%`);
  });
  it('筑基丹来源、物品说明、功法说明都来自数据', () => {
    const g = make(7);
    const a = answer(g, '筑基丹在哪里获得'); expect(a.intent).toBe('item_where'); expect(a.text).toContain('筑基丹'); expect(a.text).toContain(ITEM.pill_break5.from!.slice(0, 4));
    const b = answer(g, '筑基丹有什么用'); expect(b.text).toContain('冲击筑基');
    const t = Object.values(TECH).find(x => x.cult)!; const c = answer(g, `《${t.name}》是什么`); expect(c.text).toContain(t.name);
    const r = answer(g, '元婴是什么'); expect(r.text).toContain(String(REALMS[7].life));
  });
  it('诚实拒答：不认识的物品与无关问题不编造', () => {
    const g = make(7);
    const a = answer(g, '九转还魂草在哪里'); expect(a.text).toMatch(/没有关于「九转还魂草」/);
    const b = answer(g, '今天中午吃什么'); expect(b.intent).toBe('unknown'); expect(b.sug!.length).toBeGreaterThan(0);
    const c = answer(g, '哈哈哈哈'); expect(['unknown', 'greet']).toContain(c.intent);
  });
  it('连续对话：理解「那里」「刚才那个秘境」「这个功法」', () => {
    const g = make(7);
    const a = ask(g, '附近有什么值得探索的地方'); expect(a.intent).toBe('explore_where');
    const site = sysOf(g).ctx.site; expect(site).toBeTruthy();
    const b = ask(g, '那里危险吗'); expect(b.text).toMatch(/危险程度/);
    const c = ask(g, '能获得什么'); expect(c.text).toMatch(/可做的事|可采集|设施/);
    const d = ask(g, '怎么去'); expect(d.text).toMatch(/时辰|需先前往|无法/);
    const t = Object.values(TECH).find(x => x.cult)!; ask(g, `《${t.name}》是什么`);
    const e = ask(g, '这个功法有什么用'); expect(e.text).toContain(t.name);
    // 秘境
    g.world.events.push({ id: 9999, kind: 'secret', name: '新秘境开启', region: g.player.loc, start: g.day, until: g.day + 8, data: { lv: 3, name: '测试洞天' } });
    ask(g, '有没有即将关闭的秘境'); expect(sysOf(g).ctx.secret).toBe(9999);
    const f = ask(g, '刚才那个秘境能获得什么'); expect(f.text).toContain('测试洞天');
    expect(sysOf(g).chat.length).toBe(16);
  });
  it('人物与上下文：认识的人可以评估，不认识的人不泄露', () => {
    const g = make(7), npcs = Object.values(g.world.npcs).filter(n => n.alive);
    const known = npcs[0]; known.known = true; const unknown = npcs.find(n => !n.known && n.name !== known.name && n.name.length >= 2)!;
    const a = answer(g, `我能打赢${known.name}吗`); expect(a.intent).toBe('fight_win'); expect(a.text).toContain(known.name);
    const b = ask(g, `${known.name}是谁`); expect(b.text).toContain(known.name);
    const c = answer(g, `我能打赢${unknown.name}吗`); expect(c.text).not.toContain(REALMS[unknown.realm].name + (REALMS[unknown.realm].stages > 1 ? '' : '') + '。对方');
    expect(c.text).toMatch(/没有识别出/);
  });
  it('信息权限：未发现的隐藏地区与地点不会出现在任何回答里', () => {
    const g = make(7), hidden = REGIONS.filter(r => r.hidden && !g.player.discovered.includes(r.id));
    expect(hidden.length).toBeGreaterThan(0);
    const m = regionMap(g, g.player.loc)!, secretSites = m.sites.filter(s => !siteKnown(g, s)).map(s => s.name);
    const qs = [...Object.values(SAME).flat(), ...hidden.map(r => `${r.name}在哪里`), ...hidden.map(r => `怎么去${r.name}`)];
    for (const q of qs) { const t = answer(g, q).text; for (const r of hidden) expect(t.includes(r.desc.slice(0, 12)), `${q} 泄露 ${r.name}`).toBe(false); for (const n of secretSites) if (n.length >= 3) expect(t.includes(n), `${q} 泄露地点 ${n}`).toBe(false); }
  });
  it('多种状态下全部问题都能作答且不报错', () => {
    const qs = Object.values(SAME).flat();
    for (const { name, g } of SC.filter((_, i) => i % 6 === 0)) for (const q of qs) { const a = answer(g, q); expect(a.text, `${name}/${q}`).not.toMatch(/undefined|NaN|\[object/); }
  }, 60000);
  it('路线规划：从当前到元婴、十年计划', () => {
    const g = make(7);
    const a = answer(g, '帮我规划从当前境界到元婴期的成长路线'); expect(a.text).toContain('元婴'); expect(a.text).toContain('筑基丹');
    const b = answer(g, '帮我制定未来十年的修炼计划'); expect(b.text).toContain('10 年');
    const c = answer(g, '如果我想成为剑修，应该如何发展'); expect(c.intent).toBe('path_q'); expect(c.text).toContain('剑修');
  });
});

// ───────── 主动提醒 ─────────
describe('系统·主动提醒', () => {
  it('寿元告急只提醒一次（冷却内不重复）；频率「少」不推送普通消息', () => {
    const g = make(5); g.player.born = g.day - (lifespanOf(g) - 3) * 360;
    const a = checkSystem(g, true); expect(a.some(m => m.key === 'life')).toBe(true);
    g.day += 2; const b = checkSystem(g, true); expect(b.some(m => m.key === 'life')).toBe(false);
    const g2 = make(6); g2.settings.sysFreq = 0; g2.world.events.push({ id: 777, kind: 'beast_tide', name: '兽潮', world: 0, start: g2.day, until: g2.day + 30 });
    expect(checkSystem(g2, true).every(m => m.lv !== 'info')).toBe(true);
    const g3 = make(6); g3.settings.sysOn = false; g3.player.injury = 90; expect(checkSystem(g3, true).length).toBe(0);
  });
  it('秘境出现与即将关闭会提醒，且基于真实数据', () => {
    const g = make(8); g.world.events.push({ id: 4242, kind: 'secret', name: '新秘境开启', region: g.player.loc, start: g.day, until: g.day + 4, data: { lv: 2, name: '青冥洞' } });
    const ms = checkSystem(g, true); expect(ms.some(m => m.text.includes('青冥洞'))).toBe(true);
  });
  it('时间推进会自动检查，消息数量有上限', async () => {
    const { advance } = await import('../src/engine/time');
    const g = make(10); g.player.activity = { kind: 'cultivate' };
    for (let i = 0; i < 400 && !g.over; i++) { g.prompts = []; advance(g, 3); }
    const s = sysOf(g); expect(s.checked).toBeGreaterThan(0); expect(s.msgs.length).toBeLessThanOrEqual(60);
    const keys = s.msgs.map(m => m.key); expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('系统·存档与性能', () => {
  it('存档往返保留系统状态；旧存档无系统字段也能用', () => {
    const g = make(12); sysOf(g).goal = 'wealth'; ask(g, '怎么赚钱'); g.player.injury = 80; checkSystem(g, true);
    const data = serialize(g), r = parseSave(data, checksum(data)); expect(r.ok).toBe(true);
    const g2 = (r as { g: GameState }).g, s2 = sysOf(g2);
    expect(s2.goal).toBe('wealth'); expect(s2.chat.length).toBe(2); expect(s2.msgs.length).toBe(sysOf(g).msgs.length);
    const old = make(12) as GameState & { sys?: unknown }; delete old.sys; delete old.settings.sysOn;
    const d2 = JSON.stringify(old), r2 = parseSave(d2, checksum(d2)); expect(r2.ok).toBe(true);
    const g3 = (r2 as { g: GameState }).g; expect(recommend(g3).length).toBeGreaterThan(0); expect(answer(g3, '我现在应该做什么').intent).toBe('what_now');
  });
  it('推荐与问答足够快（手机端不卡顿）', () => {
    const g = make(14); g.player.realm = 5;
    let t = performance.now(); for (let i = 0; i < 40; i++) recommend(g, 5); const rec = (performance.now() - t) / 40;
    t = performance.now(); for (let i = 0; i < 40; i++) answer(g, '附近有什么值得探索的地方'); const qa = (performance.now() - t) / 40;
    expect(rec).toBeLessThan(40); expect(qa).toBeLessThan(60);
    void lvOf; void MAX_REALM;
  });
});
