// 动态世界模拟：NPC 效用决策、势力兴衰、时代更替、市场波动。每个游戏年推进一次。
import { REALMS, PHYS, PHYS_MAP, SURN, GIVEN_M, GIVEN_F, TEMPERS, SECT_SEED, LOCS, ERAS, R_EMPEROR, ITEMS, PATHS } from './data';
import { rnd, ri, pick, chance, clamp, wpick } from './combat';
import type { NPC, Sect, World, Game } from './types';

export const yearOf = (w: World) => Math.floor(w.t / 12);
export function chron(w: World, s: string, k = 'world') { w.chron.push({ y: yearOf(w), s, k }); if (w.chron.length > 600) w.chron.splice(0, 100); }
export function mkName(sex: number, fam?: string) { return (fam || pick(SURN)) + pick(sex ? GIVEN_F : GIVEN_M); }
const tierOfRealm = (r: number) => { const gi = REALMS[r].gi; return gi < 2 ? 0 : gi < 7 ? 1 : gi < 10 ? 2 : 3; };
const randLoc = (r: number) => pick(LOCS.filter(l => l.tier === tierOfRealm(r) && !l.hidden)).id;

export function mkNPC(w: World, o: { realm?: number; age?: number; sect?: number; fam?: string; talent?: number } = {}): NPC {
  const sex = (chance(0.45) ? 1 : 0) as 0 | 1;
  const phys = wpick(PHYS, p => [0, 40, 14, 5, 1.5, 0.5][p.r]).id;
  const talent = o.talent ?? clamp(Math.round(20 + rnd() * 50 + (PHYS_MAP[phys].r - 1) * 8 + (chance(0.05) ? 20 : 0)), 5, 99);
  const realm = o.realm ?? ri(0, 3);
  const n: NPC = {
    id: w.nid++, n: mkName(sex, o.fam), sex, seed: ri(1, 1e9), age: o.age ?? ri(15, 25) + realm * ri(3, 8), realm, xp: rnd() * 0.5, phys, talent,
    temper: pick(TEMPERS), wealth: ri(10, 100) * (realm + 1), gear: Math.floor(realm / 6), sect: o.sect ?? -1, loc: '', rel: {}, alive: true,
    found: ri(85, 115), kills: 0, wins: 0, hist: [], born: yearOf(w), goal: '修炼',
  };
  n.loc = n.sect >= 0 && w.sects[n.sect] ? w.sects[n.sect].loc : randLoc(realm);
  if (REALMS[realm].gi >= 6) n.path = pick(PATHS).id;
  w.npcs.push(n);
  return n;
}
export const npcLife = (n: NPC) => { const sp = PHYS_MAP[n.phys].sp; return REALMS[n.realm].life * (sp === 'long' || sp === 'time' ? 1.5 : sp === 'short' ? 0.6 : 1); };
export function npcMul(n: NPC) { const ph = PHYS_MAP[n.phys]; return (0.8 + n.talent / 100) * ((ph.atk + ph.def + ph.hp + ph.soul) / 4) * (1 + ph.late * REALMS[n.realm].gi) * (1 + n.gear * 0.04) * (0.5 + n.found / 200) * (n.inj ? 0.8 : 1); }
export const npcPower = (n: NPC) => REALMS[n.realm].pow * 10 * 6.1 * npcMul(n);

export function newWorld(): World {
  const w: World = { t: 0, npcs: [], sects: [], chron: [], market: {}, stock: {}, era: 0, eraLeft: ri(40, 90), emperor: -1, emperorName: '', nid: 1, vision: 0, visionId: 0 };
  for (const it of ITEMS) w.market[it.id] = 1;
  SECT_SEED.forEach((s, i) => {
    w.sects.push({ id: i, n: s.n, kind: s.kind, loc: s.loc, elem: s.elem, wealth: 3000 * (s.gi + 1) ** 2, power: 0, rel: {}, leader: -1, founded: -ri(800, 30000), alive: true, fac: { cave: s.gi, lib: s.gi, mine: s.gi }, mem: 0 });
    const g0 = REALMS.findIndex(r => r.gi === s.gi + 2);
    const leader = mkNPC(w, { realm: g0 + ri(0, 1), sect: i, talent: ri(60, 90) }); leader.age = Math.round(npcLife(leader) * (0.3 + rnd() * 0.3)); w.sects[i].leader = leader.id;
    for (let k = 0; k < 9; k++) { const m = mkNPC(w, { realm: ri(0, Math.max(2, g0 - 2)), sect: i }); if (chance(0.3)) m.master = leader.id; }
  });
  for (let i = 0; i < w.sects.length; i++) for (let j = i + 1; j < w.sects.length; j++) { const v = ri(-60, 50); w.sects[i].rel[j] = v; w.sects[j].rel[i] = v; }
  for (let k = 0; k < 40; k++) mkNPC(w, { realm: ri(0, 8) });
  chron(w, '天地初定，万族并立，一个新的时代拉开帷幕。', 'era');
  return w;
}

function die(g: Game, n: NPC, cause: string) {
  const w = g.w; n.alive = false; n.died = yearOf(w); n.cause = cause; n.hist.push(`${yearOf(w)}年 ${cause}，享年${Math.round(n.age)}岁`);
  const gi = REALMS[n.realm].gi;
  if (gi >= 5) chron(w, `${REALMS[n.realm].name}强者【${n.n}】${cause}。`, 'death');
  if (w.emperor === n.id) { w.emperor = -1; chron(w, `一代大帝【${n.n}】${cause}，天心印记消散，后世之人迎来证道契机！`, 'era'); }
  if (g.p.bond[n.id]) g.msgs.push({ t: w.t, s: `你的${g.p.bond[n.id]}【${n.n}】${cause}。`, k: 'bad' });
  for (const s of w.sects) if (s.alive && s.leader === n.id) {
    const heir = w.npcs.filter(m => m.alive && m.sect === s.id).sort((a, b) => b.realm - a.realm)[0];
    if (heir) { s.leader = heir.id; heir.hist.push(`${yearOf(w)}年 继任${s.n}之主`); chron(w, `【${heir.n}】继任${s.n}之主。`, 'sect'); } else if (!s.player) s.leader = -1;
  }
  if (n.spouse !== undefined) { const sp = w.npcs.find(m => m.id === n.spouse); if (sp) sp.spouse = undefined; }
}

function npcYear(g: Game, n: NPC, alive: NPC[]) {
  const w = g.w, era = ERAS[w.era], ph = PHYS_MAP[n.phys], y = yearOf(w);
  n.age++; if (n.inj) n.inj--;
  if (n.age > npcLife(n)) return die(g, n, '寿元耗尽，坐化');
  if (era.n === '黑暗动乱' && chance(0.012)) return die(g, n, '陨落于黑暗动乱');
  const t = n.temper;
  const actn = wpick(['cult', 'explore', 'duel', 'social', 'trade'], a => a === 'cult' ? 5 + (t === '沉稳' ? 3 : 0) : a === 'explore' ? 1.5 + (t === '贪婪' || t === '好战' ? 1 : 0) : a === 'duel' ? (t === '好战' ? 2.5 : t === '阴狠' ? 1.5 : t === '孤傲' ? 1.2 : 0.4) * (era.n === '帝兵出世' ? 2 : 1) : a === 'social' ? (t === '仁厚' ? 2 : 0.8) : n.wealth >= 100 * 1.6 ** n.gear ? 1.5 : 0);
  const sect = n.sect >= 0 ? w.sects[n.sect] : undefined;
  const rate = (0.04 + n.talent / 400) * ph.cult / Math.sqrt(ph.cost) * era.aura * (sect ? 1 + sect.fac.cave * 0.05 : 0.9) * (0.6 + rnd() * 0.8) / (1 + n.realm * 0.1);
  n.xp += rate * (actn === 'cult' ? 1 : 0.6);
  n.wealth += (10 + n.realm * n.realm) * (0.5 + rnd());
  if (actn === 'cult') n.goal = '闭关修炼';
  else if (actn === 'explore') {
    n.goal = '探索秘境'; const r = rnd();
    if (r < 0.02 + REALMS[n.realm].gi * 0.002) return die(g, n, '陨落于秘境');
    if (r < 0.1) n.inj = 3; else if (r < 0.6) { n.xp += rate * 0.6; n.wealth += 50 * (n.realm + 1); } else if (r < 0.64) { n.talent = Math.min(99, n.talent + 5); n.found += 5; n.hist.push(`${y}年 于秘境中得到上古传承`); if (REALMS[n.realm].gi >= 3) chron(w, `【${n.n}】于秘境中得到上古传承，一时风头无两。`, 'talent'); }
  } else if (actn === 'duel') {
    const m = pick(alive); n.goal = '挑战天骄';
    if (m && m !== n && m.alive && Math.abs(m.realm - n.realm) <= 4) {
      const win = npcPower(n) * (0.7 + rnd() * 0.6) > npcPower(m) * (0.7 + rnd() * 0.6); const A = win ? n : m, B = win ? m : n;
      A.wins++; A.xp += 0.08; B.inj = 2; A.rel[B.id] = (A.rel[B.id] || 0) - 15; B.rel[A.id] = (B.rel[A.id] || 0) - 30;
      const famous = REALMS[A.realm].gi >= 4;
      if ((A.temper === '阴狠' || (B.rel[A.id] || 0) < -50) && chance(0.25)) {
        A.kills++; A.wealth += B.wealth; A.hist.push(`${y}年 斩杀${B.n}`);
        for (const f of alive) if ((f.rel[B.id] || 0) > 50 || f.master === B.id || B.master === f.id) f.rel[A.id] = (f.rel[A.id] || 0) - 60;
        die(g, B, `被【${A.n}】斩杀`);
      } else { if (famous && chance(0.3)) chron(w, `【${A.n}】与【${B.n}】大战三日，${A.n}胜出。`, 'duel'); A.hist.push(`${y}年 击败${B.n}`); B.hist.push(`${y}年 败于${A.n}之手`); }
    }
  } else if (actn === 'social') {
    const pool = alive.filter(m => m !== n && (m.loc === n.loc || (n.sect >= 0 && m.sect === n.sect))); const m = pool.length ? pick(pool) : undefined; n.goal = '访友论道';
    if (m) {
      const d = ri(8, 20); n.rel[m.id] = (n.rel[m.id] || 0) + d; m.rel[n.id] = (m.rel[n.id] || 0) + d;
      if (n.rel[m.id] > 70 && n.sex !== m.sex && n.spouse === undefined && m.spouse === undefined && chance(0.15)) { n.spouse = m.id; m.spouse = n.id; n.hist.push(`${y}年 与${m.n}结为道侣`); m.hist.push(`${y}年 与${n.n}结为道侣`); }
      if (n.realm - m.realm >= 6 && m.master === undefined && m.age < 80 && chance(0.3)) { m.master = n.id; m.hist.push(`${y}年 拜${n.n}为师`); n.hist.push(`${y}年 收${m.n}为徒`); }
    }
  } else if (n.wealth >= 100 * 1.6 ** n.gear) { n.wealth -= 100 * 1.6 ** n.gear; n.gear++; n.goal = '购置法宝'; w.market.m_ore = Math.min(3, w.market.m_ore * 1.004); }
  // 道侣生子，建立家族
  if (n.sex === 1 && n.spouse !== undefined && n.age < 300 && chance(0.02)) { const fa = w.npcs.find(m => m.id === n.spouse); if (fa) { const c = mkNPC(w, { realm: 0, age: 0, fam: fa.n.slice(0, fa.n.length > 3 ? 2 : 1), sect: fa.sect, talent: clamp(Math.round((n.talent + fa.talent) / 2 + ri(-10, 15)), 5, 99) }); c.hist.push(`${y}年 生于${fa.n}与${n.n}之家`); c.rel[fa.id] = 80; c.rel[n.id] = 80; } }
  // 突破
  if (n.xp >= 1 && n.realm < REALMS.length - 1 && n.age >= 12) {
    const nx = REALMS[n.realm + 1];
    if (nx.i === R_EMPEROR && w.emperor !== -1 && era.n !== '黄金大世') { n.xp = 1; n.goal = '等待证道契机'; }
    else if (nx.i === REALMS.length - 1) { n.xp = 1; n.goal = '寻找成仙路'; if (era.n === '成仙路开' && chance(0.03)) { n.realm++; chron(w, `【${n.n}】于成仙路上逆天而上，红尘成仙！`, 'era'); } }
    else if (!nx.major) { if (chance(clamp(0.9 - n.realm * 0.012 + n.talent / 400, 0.3, 0.97))) { n.realm++; n.xp = 0; } else n.xp = 0.6; }
    else {
      const p = clamp(0.8 - nx.gi * 0.05 + n.talent / 250 + (n.found - 100) / 200, nx.i === R_EMPEROR ? 0.05 : 0.1, nx.i === R_EMPEROR ? 0.3 : 0.95);
      if (chance(p)) {
        n.realm++; n.xp = 0; n.hist.push(`${y}年 渡${nx.trib || '劫'}，晋升${nx.name}`);
        if (nx.gi >= 6 && !n.path) n.path = pick(PATHS).id;
        if (nx.i === R_EMPEROR) { w.emperor = n.id; w.emperorName = n.n; chron(w, `【${n.n}】渡过成道天劫，证道成帝！万道哀鸣，诸天共尊。`, 'era'); g.msgs.push({ t: w.t, s: `【${n.n}】抢先证道成帝！此世天心印记已被占据。`, k: 'bad' }); }
        else if (nx.gi >= 6) chron(w, `【${n.n}】渡过${nx.trib}，晋升${nx.name}。`, 'break');
        if (tierOfRealm(n.realm) !== LOCS.find(l => l.id === n.loc)!.tier && n.sect < 0) n.loc = randLoc(n.realm);
      } else if (chance(0.04 + nx.gi * 0.012)) return die(g, n, `渡${nx.trib || '天劫'}失败，身死道消`);
      else { n.xp = 0.4; n.found = Math.max(50, n.found - 3); }
    }
  }
  // 势力：加入 / 创建
  if (n.sect < 0 && chance(0.12)) { const ss = w.sects.filter(s => s.alive && LOCS.find(l => l.id === s.loc)!.tier <= tierOfRealm(n.realm) + 1); if (ss.length) { const s = wpick(ss, s => 1 + s.power ** 0.2); n.sect = s.id; n.loc = s.loc; n.hist.push(`${y}年 加入${s.n}`); } }
  else if (n.sect >= 0 && sect && sect.leader !== n.id && (t === '孤傲' || t === '阴狠') && chance(0.01)) { n.hist.push(`${y}年 叛出${sect.n}`); n.sect = -1; }
  if (REALMS[n.realm].gi >= 5 && n.wealth > 20000 && (!sect || sect.leader !== n.id) && w.sects.filter(s => s.alive).length < 16 && chance(0.02)) {
    const nm = n.n.slice(0, 1) + pick(['氏神朝', '家', '天宗', '剑阁', '道宫', '神教']);
    const s: Sect = { id: w.sects.length, n: nm, kind: '宗门', loc: randLoc(n.realm), elem: ph.elem === '无' ? pick(['金', '木', '水', '火', '土']) : ph.elem, wealth: n.wealth * 0.8, power: 0, rel: {}, leader: n.id, founded: y, alive: true, fac: { cave: 1, lib: 1, mine: 1 }, mem: 1 };
    n.wealth *= 0.2; w.sects.push(s); n.sect = s.id; n.loc = s.loc; n.hist.push(`${y}年 开宗立派，创立${nm}`); chron(w, `【${n.n}】开宗立派，创立【${nm}】。`, 'sect');
  }
}

function sectsYear(g: Game) {
  const w = g.w, alive = w.npcs.filter(n => n.alive);
  for (const s of w.sects) {
    if (!s.alive) continue;
    const ms = alive.filter(n => n.sect === s.id); s.mem = ms.length + (s.player ? 1 : 0);
    s.power = ms.map(npcPower).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0);
    s.wealth += s.mem * (20 * s.fac.mine - 5) * (1 + REALMS[ms[0]?.realm || 0].gi);
    if (!s.player) { const k = pick(['cave', 'lib', 'mine'] as const); const cost = 3000 * (s.fac[k] + 1) ** 2; if (s.wealth > cost * 2 && s.fac[k] < 10) { s.wealth -= cost; s.fac[k]++; } }
    if (s.mem === 0 && !s.player) { s.alive = false; chron(w, `【${s.n}】传承断绝，就此湮灭于历史。`, 'sect'); continue; }
    const leader = w.npcs.find(n => n.id === s.leader);
    if (leader && s.kind === '宗门' && REALMS[leader.realm].gi >= 7) { s.kind = '圣地'; chron(w, `【${s.n}】出了圣人，晋升为一方圣地。`, 'sect'); }
  }
  const ss = w.sects.filter(s => s.alive);
  if (ss.length >= 2) {
    const a = pick(ss), b = pick(ss);
    if (a !== b) {
      const d = ri(-10, 7); a.rel[b.id] = clamp((a.rel[b.id] || 0) + d, -100, 100); b.rel[a.id] = a.rel[b.id];
      if (a.rel[b.id] < -40 && !a.player && chance(0.2)) {
        const win = a.power * (0.6 + rnd() * 0.8) > b.power * (0.6 + rnd() * 0.8); const W = win ? a : b, L = win ? b : a;
        const loot = L.wealth * 0.4; L.wealth -= loot; W.wealth += loot;
        const victims = alive.filter(n => n.sect === L.id && n.alive && n.id !== L.leader).slice(0, ri(1, 3)); for (const v of victims) die(g, v, `战死于${W.n}与${L.n}之战`);
        chron(w, `【${a.n}】向【${b.n}】宣战！${W.n}大胜，${L.n}元气大伤。`, 'war'); w.market.p_heal = Math.min(3, w.market.p_heal * 1.15); w.market.m_ore = Math.min(3, w.market.m_ore * 1.1);
        if (g.p.sect === L.id || g.p.sect === W.id) g.msgs.push({ t: w.t, s: `你所在的势力卷入了战争：${W.n}击败了${L.n}。`, k: g.p.sect === W.id ? 'good' : 'bad' });
      }
    }
  }
}

/** 推进一个游戏年 */
export function simYear(g: Game) {
  const w = g.w;
  if (--w.eraLeft <= 0) {
    const e = wpick(ERAS.map((e, i) => i).filter(i => i !== w.era), i => ERAS[i].w); w.era = e; w.eraLeft = ri(30, 110);
    chron(w, `天地剧变——【${ERAS[e].n}】降临。${ERAS[e].d}`, 'era'); g.msgs.push({ t: w.t, s: `时代更替：${ERAS[e].n}。${ERAS[e].d}`, k: 'era' });
    if (ERAS[e].n === '古族复苏') for (let i = 0; i < 3; i++) { const n = mkNPC(w, { realm: ri(22, 27), talent: ri(70, 95) }); n.age = 200; n.hist.push(`${yearOf(w)}年 自太古沉眠中苏醒`); }
    w.market.yuan = ERAS[e].aura < 1 ? 1.6 : ERAS[e].aura > 1.2 ? 0.8 : 1;
  }
  if (chance(0.12)) { w.vision = 12; w.visionId++; chron(w, pick(['天降紫气三万里', '大日与皓月同悬', '九龙虚影横贯长空', '天花乱坠，地涌金莲']) + '，天地异象现世。', 'vision'); }
  const alive = w.npcs.filter(n => n.alive);
  for (const n of alive) if (n.alive) npcYear(g, n, alive);
  sectsYear(g);
  for (const k in w.market) w.market[k] = clamp(w.market[k] * (0.94 + rnd() * 0.12) + (1 - w.market[k]) * 0.08, 0.4, 3);
  w.stock = {};
  const cnt = w.npcs.filter(n => n.alive).length;
  for (let i = 0; i < Math.min(8, 110 - cnt); i++) mkNPC(w);
  const y = yearOf(w);
  if (w.npcs.length > 400) w.npcs = w.npcs.filter(n => n.alive || g.p.bond[n.id] || REALMS[n.realm].gi >= 6 || y - (n.died || 0) < 30);
}

export function ranking(g: Game, young: boolean) {
  const lim = young ? 150 : 1e9;
  return g.w.npcs.filter(n => n.alive && n.age <= lim).map(n => ({ n, pw: npcPower(n) })).sort((a, b) => b.pw - a.pw).slice(0, 30);
}
