import React, { useState } from 'react';
import { useS } from '../store';
import { Icon, Portrait, Beast, hasAsset, assetUrl } from '../art';
import { ITEM_MAP, ITEMS, ARTS, ART_MAP, ART_TYPE_NAME, GRADES, GRADE_COLOR, REALMS, PHYS, PHYS_MAP, RECIPES, LOC_MAP, PATH_MAP, ELEM_COLOR, BEASTS, ERAS, ZANG } from '../data';
import * as G from '../game';
import { fmt } from '../combat';
import { ranking, npcPower } from '../sim';
import { sfx } from '../audio';
import { Modal } from './Game';
import { MODE_NAME } from './Title';
import type { NPC } from '../types';

const SLOT: [keyof import('../types').Player['eq'], string][] = [['weapon', '兵器'], ['armor', '护甲'], ['trinket', '饰品'], ['treasure', '本命法宝']];

export function BagTab() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open } = useS.getState(); const p = g.p; const [f, setF] = useState('all');
  const ids = Object.keys(p.inv).filter(id => ITEM_MAP[id] && (f === 'all' || ITEM_MAP[id].t === f || (f === 'mat' && ITEM_MAP[id].t === 'res'))).sort((a, b) => ITEM_MAP[b].g - ITEM_MAP[a].g);
  return <div className="pad">
    <div className="sec">装备</div>
    <div className="col">{SLOT.map(([sl, n]) => { const id = p.eq[sl], it = id ? ITEM_MAP[id] : null, lv = id ? p.eqLv[id] || 0 : 0; return <div className="panel row" key={sl}>
      {it ? <Icon id={it.id} k={it.icon} g={it.g} lv={lv} /> : <span className="icon" style={{ width: 44, height: 44, borderColor: '#2b3a3e', borderStyle: 'dashed' }} />}
      <div className="grow"><div className="small mute">{n}</div>{it ? <><div style={{ color: GRADE_COLOR[it.g] }}>{it.n}{sl === 'treasure' && lv >= 6 ? ' · 器灵' : ''}{sl === 'treasure' && lv >= 10 && p.realm >= 37 ? ' · 帝兵' : ''}{p.rune[id!] ? ` 纹${p.rune[id!]}` : ''}</div><div className="small mute">{Object.entries(it.st || {}).map(([k, v]) => `${({ atk: '攻', def: '防', hp: '血', mp: '神力', soul: '魂', spd: '速', crit: '暴', cult: '修炼' } as any)[k]}+${Math.round(v * (1 + 0.1 * lv) * (1 + 0.05 * (p.rune[id!] || 0)) * 100)}%`).join(' ')}{it.skill ? ` · ${it.skill.n}` : ''}</div></> : <div className="mute">未装备</div>}</div>
      {it && <><button className="btn sm" onClick={() => { sfx('hit'); act(g => G.enhance(g, id!)); }}>祭炼</button><button className="btn sm" onClick={() => act(g => G.engrave(g, id!))}>铭纹</button><button className="btn sm" onClick={() => act(g => { G.unequip(g, sl); })}>卸</button></>}
    </div>; })}</div>
    <div className="sec">行囊</div>
    <div className="row"><div className="tabs grow">{[['all', '全部'], ['pill', '丹药'], ['mat', '材料'], ['equip', '装备'], ['misc', '杂物']].map(([k, n]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{n}</button>)}</div><button className="btn sm" onClick={() => open('craft')}>炼丹</button></div>
    {ids.length ? ids.map(id => { const it = ITEM_MAP[id]; const usable = it.t === 'pill' || it.t === 'equip' || id === 'yuan' || id === 'shenyuan' || id === 'm_scroll'; return <div className="line" key={id}><Icon id={it.id} k={it.icon} g={it.g} size={40} lv={p.eqLv[id]} /><div className="grow"><div style={{ color: GRADE_COLOR[it.g] }}>{it.n} <span className="mute">×{fmt(p.inv[id])}</span></div><div className="small mute">{it.d}</div></div>{usable && <button className="btn sm" onClick={() => { sfx('heal'); act(g => G.useItem(g, id)); }}>{it.t === 'equip' ? (Object.values(p.eq).includes(id) ? '已装' : '装备') : id === 'm_scroll' ? '补全' : id === 'yuan' || id === 'shenyuan' ? '吸收' : '服用'}</button>}</div>; }) : <div className="empty">行囊空空。去坊市采买，或外出历练探索。</div>}
  </div>;
}

function Craft() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open } = useS.getState(); const p = g.p;
  return <Modal title="炼丹" onClose={() => open(null)} wide><p className="small mute">成功率取决于神魂、悟性与炼丹熟练（{p.flags.alch || 0}）。每炉耗时1月。持有：灵药{p.inv.m_herb || 0} 妖丹{p.inv.m_core || 0} 药王{p.inv.m_herb2 || 0}</p>
    {RECIPES.map(([id, h, c, h2], i) => { const it = ITEM_MAP[id]; const ok = (p.inv.m_herb || 0) >= h && (p.inv.m_core || 0) >= c && (p.inv.m_herb2 || 0) >= h2; return <div className="line" key={id}><Icon id={it.id} k="pill" g={it.g} size={38} /><div className="grow"><div>{it.n}</div><div className="small mute">灵药×{h}{c ? ` 妖丹×${c}` : ''}{h2 ? ` 药王×${h2}` : ''}</div></div><button className="btn sm" disabled={!ok} onClick={() => { sfx('skill'); act(g => G.craft(g, i)); }}>开炉</button></div>; })}
  </Modal>;
}

export function SectTab() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act } = useS.getState(); const p = g.p; const [nm, setNm] = useState(''); const [tab, setTab] = useState('task');
  if (p.sect < 0 || !g.w.sects[p.sect]) return <div className="pad">
    <div className="sec">天下势力</div>
    {g.w.sects.filter(s => s.alive).sort((a, b) => b.power - a.power).map(s => <div className="line" key={s.id}><span className="icon" style={{ width: 40, height: 40, color: ELEM_COLOR[s.elem], borderColor: ELEM_COLOR[s.elem], fontFamily: 'serif' }}>{hasAsset('sect_' + s.id) ? <img src={assetUrl('sect_' + s.id)} alt="" style={{ width: 32, height: 32, imageRendering: 'pixelated' }} /> : s.n[0]}</span><div className="grow"><div>{s.n} <span className="chip mute">{s.kind}</span></div><div className="small mute">{LOC_MAP[s.loc].n} · 门人{s.mem} · 势力{fmt(s.power)} · 府库{fmt(s.wealth)}</div></div>{p.loc === s.loc ? <button className="btn sm pri" onClick={() => act(g => G.joinSect(g, s.id))}>拜入</button> : <span className="small mute">需亲至</span>}</div>)}
    <div className="sec">开宗立派</div>
    <div className="panel col"><div className="small mute">需化龙境以上、灵石5万，宗门将建于当前所在地。</div><div className="row"><input placeholder="宗门名" maxLength={8} value={nm} onChange={e => setNm(e.target.value)} /><button className="btn" style={{ flex: 'none' }} onClick={() => act(g => G.foundSect(g, nm.trim()))}>创立</button></div></div>
  </div>;
  const s = g.w.sects[p.sect], tasks = G.sectTasks(g), lead = p.rank >= 4, mem = g.w.npcs.filter(n => n.alive && n.sect === s.id).sort((a, b) => b.realm - a.realm);
  return <div className="pad">
    <div className="panel frame"><div className="row"><h3 className="gold">{s.n}</h3><span className="chip mute">{s.kind}</span><span className="right serif">{G.RANKS[p.rank]}</span></div>
      <div className="kv" style={{ marginTop: 8 }}><div><span>贡献</span><b>{fmt(p.contrib)}</b></div><div><span>门人</span><b>{s.mem}</b></div><div><span>府库</span><b>{fmt(s.wealth)}</b></div><div><span>洞府</span><b>{s.fac.cave}级</b></div><div><span>藏经阁</span><b>{s.fac.lib}级</b></div><div><span>矿脉</span><b>{s.fac.mine}级</b></div></div>
      <div className="row wrap" style={{ marginTop: 8 }}>{!lead && <button className="btn sm pri" onClick={() => act(G.promote)}>{p.rank === 3 ? '挑战宗主' : '申请晋升'}</button>}<button className="btn sm" onClick={() => act(G.tournament)}>宗门大比</button><button className="btn sm dan" onClick={() => { if (confirm('叛出宗门将损失因果与同门好感，确定？')) act(g => { G.leaveSect(g); }); }}>{lead ? '卸任离去' : '叛出'}</button></div></div>
    <div className="tabs" style={{ marginTop: 10 }}>{[['task', '任务'], ['lib', '藏经阁'], ['mem', '门人'], ['gov', lead ? '宗务' : '外交']].map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab === 'task' && tasks.map((t, i) => <div className="line" key={i}><div className="grow"><div>{t.d}</div><div className="small mute">贡献 +{t.reward}</div></div><button className="btn sm" disabled={t.done} onClick={() => act(g => G.doTask(g, i))}>{t.done ? '已完成' : '接取'}</button></div>)}
    {tab === 'lib' && G.library(g).map(({ a, cost }) => <div className="line" key={a.id}><Icon k={a.type} g={a.g} size={38} /><div className="grow"><div style={{ color: GRADE_COLOR[a.g] }}>{a.n} <span className="small mute">{GRADES[a.g]} · {ART_TYPE_NAME[a.type]}</span></div><div className="small mute">{a.d}</div></div><button className="btn sm" disabled={!!p.arts[a.id] || p.contrib < cost} onClick={() => act(g => G.buyArt(g, a.id, cost))}>{p.arts[a.id] ? '已习得' : `${fmt(cost)}贡献`}</button></div>)}
    {tab === 'mem' && (mem.length ? mem.slice(0, 30).map(n => <NpcRow key={n.id} n={n} />) : <div className="empty">门下尚无弟子。结交修士后可在其详情中邀请入宗。</div>)}
    {tab === 'gov' && <div className="col" style={{ marginTop: 8 }}>
      {lead && <><div className="grid3">{([['cave', '洞府'], ['lib', '藏经阁'], ['mine', '矿脉']] as const).map(([k, n]) => <button key={k} className="btn actbtn" onClick={() => act(g => G.sectUpgrade(g, k))}><span>升级{n}</span><small>{fmt(3000 * (s.fac[k] + 1) ** 2)}</small></button>)}</div>
        <div className="small mute">洞府提升全宗修炼速度，藏经阁解锁更高阶功法，矿脉增加每年府库收入（每年收支 = 门人×(20×矿脉-5)×宗主境界系数）。</div></>}
      <button className="btn" onClick={() => act(g => G.sectDonate(g, Math.max(100, Math.round(p.ling * 0.1))))}>捐献一成灵石入府库（{fmt(Math.max(100, Math.round(p.ling * 0.1)))}）</button>
      <div className="sec">外交</div>
      {g.w.sects.filter(x => x.alive && x.id !== s.id).map(x => { const v = s.rel[x.id] || 0; return <div className="line" key={x.id}><div className="grow">{x.n} <span className="small mute">势力{fmt(x.power)}</span></div><span className={'small ' + (v > 30 ? 'good' : v < -30 ? 'bad' : 'mute')}>{v > 30 ? '友好' : v < -30 ? '敌对' : '中立'} {v}</span>{lead && <><button className="btn sm" onClick={() => act(g => { const c = Math.round(x.power / 20 + 500); if (g.w.sects[p.sect].wealth < c) return `需府库${fmt(c)}`; g.w.sects[p.sect].wealth -= c; s.rel[x.id] = Math.min(100, v + 20); x.rel[s.id] = s.rel[x.id]; return '遣使结好，关系+20'; })}>结好</button><button className="btn sm dan" onClick={() => { if (confirm(`向${x.n}宣战？`)) act(g => G.declareWar(g, x.id)); }}>宣战</button></>}</div>; })}
    </div>}
  </div>;
}

function NpcRow({ n }: { n: NPC }) {
  const g = useS(s => s.g)!; const { open } = useS.getState();
  return <div className="line" onClick={() => open('npc', n.id)} style={{ cursor: 'pointer' }}><Portrait seed={n.seed} phys={n.phys} sex={n.sex} size={36} /><div className="grow"><div>{n.n} <span className="small gold">{REALMS[n.realm].name}</span>{!n.alive && <span className="small bad"> 已故</span>}</div><div className="small mute">{Math.round(n.age)}岁 · {PHYS_MAP[n.phys].n} · {n.sect >= 0 ? g.w.sects[n.sect]?.n : '散修'} · {n.goal}</div></div><span className={'chip ' + ((g.p.rel[n.id] || 0) <= -20 ? 'bad' : g.p.bond[n.id] ? 'gold' : 'mute')}>{G.relLabel(g, n)}</span></div>;
}
export function PeopleTab() {
  const g = useS(s => s.g)!; useS(s => s.v); const { open } = useS.getState(); const list = g.p.mode === 'observer' ? g.w.npcs.filter(n => n.alive).sort((a, b) => b.realm - a.realm).slice(0, 50) : G.npcsHere(g);
  return <div className="pad">
    <div className="row"><div className="sec grow" style={{ margin: 0 }}>{g.p.mode === 'observer' ? '天下修士' : '身边之人'}</div></div>
    <div className="row" style={{ margin: '8px 0' }}><button className="btn sm" onClick={() => open('graph')}>关系图谱</button><button className="btn sm" onClick={() => open('rank')}>天骄榜</button><button className="btn sm" onClick={() => open('chron')}>大事记</button></div>
    {list.length ? list.map(n => <NpcRow key={n.id} n={n} />) : <div className="empty">四下无人。去城池、宗门走走，或在探索中结识同道。</div>}
  </div>;
}
function NpcModal() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open, md } = useS.getState(); const n = G.npcById(g, md); if (!n) return null; const p = g.p, v = p.rel[n.id] || 0, obs = p.mode === 'observer';
  const nm = (id?: number) => id === -2 ? p.name : id !== undefined ? G.npcById(g, id)?.n : undefined;
  return <Modal title={n.n} onClose={() => open(null)} wide>
    <div className="row" style={{ alignItems: 'flex-start' }}><Portrait seed={n.seed} phys={n.phys} sex={n.sex} size={84} />
      <div className="grow small col" style={{ gap: 3 }}><div className="gold serif" style={{ fontSize: 15 }}>{REALMS[n.realm].name}{n.path ? ` · ${PATH_MAP[n.path].n}` : ''}</div><div>{n.sex ? '女' : '男'} · {Math.round(n.age)}岁 / 寿{fmt(Math.round(REALMS[n.realm].life))}</div><div>体质：{PHYS_MAP[n.phys].n} · 性格：{n.temper}</div><div>势力：{n.sect >= 0 ? g.w.sects[n.sect]?.n : '散修'} · 所在：{LOC_MAP[n.loc]?.n}</div><div>战力 {fmt(npcPower(n))} · 财富 {fmt(n.wealth)} · 战绩 {n.wins}胜{n.kills}杀</div><div>师承：{nm(n.master) || '无'} · 道侣：{nm(n.spouse) || '无'}</div><div>近况：{n.alive ? n.goal : n.cause}</div></div></div>
    {!obs && n.alive && <><div className="row" style={{ margin: '10px 0 4px' }}><span className="small">好感 {v}</span><div className="bar grow"><i style={{ width: `${(v + 100) / 2}%`, background: v < 0 ? '#d0503f' : undefined }} /></div><span className="chip gold">{G.relLabel(g, n)}</span></div>
      <div className="grid3">
        <button className="btn sm" onClick={() => act(g => G.interact(g, n.id, 'talk'))}>论道</button><button className="btn sm" onClick={() => act(g => G.interact(g, n.id, 'gift'))}>赠礼</button><button className="btn sm" onClick={() => { open(null); act(g => G.interact(g, n.id, 'spar')); }}>切磋</button>
        <button className="btn sm" onClick={() => act(g => G.interact(g, n.id, 'bond'))}>结缘</button><button className="btn sm" disabled={p.rank < 4} onClick={() => act(g => G.recruit(g, n.id))}>邀入宗门</button><button className="btn sm dan" onClick={() => { if (confirm(`确定对${n.n}痛下杀手？这将结下因果。`)) { open(null); act(g => G.interact(g, n.id, 'kill')); } }}>袭杀</button>
      </div><p className="small mute">结缘：依好感与境界差，可拜师、收徒、结盟或结为道侣。</p></>}
    <div className="sec">生平</div>
    <div className="log">{n.hist.length ? n.hist.slice(-12).reverse().map((h, i) => <p key={i}>{h}</p>) : <div className="empty">此人尚无值得一提的事迹。</div>}</div>
  </Modal>;
}
function Graph() {
  const g = useS(s => s.g)!; const { open } = useS.getState(); const p = g.p;
  const ids = Object.keys(p.rel).map(Number).filter(id => p.bond[id] || Math.abs(p.rel[id]) >= 20).slice(0, 14); const ns = ids.map(id => G.npcById(g, id)).filter(Boolean) as NPC[];
  const pos = (i: number) => { const a = (i / Math.max(1, ns.length)) * Math.PI * 2 - Math.PI / 2; return [150 + Math.cos(a) * 110, 150 + Math.sin(a) * 110]; };
  const col = (v: number, b?: string) => b === '道侣' ? '#ff8fb0' : b === '师父' || b === '徒弟' ? '#c9a961' : v < 0 ? '#d0503f' : '#6fcf8f';
  return <Modal title="人物关系图谱" onClose={() => open(null)} wide>
    {ns.length ? <svg viewBox="0 0 300 300" width="100%">
      {ns.map((a, i) => ns.map((b, j) => j > i && Math.abs(a.rel[b.id] || 0) >= 30 || (j > i && (a.spouse === b.id || a.master === b.id || b.master === a.id)) ? <line key={i + '-' + j} x1={pos(i)[0]} y1={pos(i)[1]} x2={pos(j)[0]} y2={pos(j)[1]} stroke={a.spouse === b.id ? '#ff8fb0' : (a.rel[b.id] || 0) < 0 ? '#d0503f' : '#5fb4e6'} strokeOpacity="0.45" strokeDasharray="3 3" /> : null))}
      {ns.map((n, i) => <g key={n.id}><line x1="150" y1="150" x2={pos(i)[0]} y2={pos(i)[1]} stroke={col(p.rel[n.id], p.bond[n.id])} strokeWidth={1 + Math.abs(p.rel[n.id]) / 40} /><text x={(150 + pos(i)[0]) / 2} y={(150 + pos(i)[1]) / 2 - 2} fontSize="8" fill={col(p.rel[n.id], p.bond[n.id])} textAnchor="middle">{G.relLabel(g, n)}</text></g>)}
      {ns.map((n, i) => <g key={n.id} transform={`translate(${pos(i)[0]} ${pos(i)[1]})`} onClick={() => open('npc', n.id)} style={{ cursor: 'pointer' }}><circle r="17" fill="#0d1417" stroke={n.alive ? '#c9a961' : '#555'} /><text y="-1" fontSize="9" fill="#e9e4d4" textAnchor="middle" fontFamily="serif">{n.n}</text><text y="9" fontSize="6.5" fill="#8d9a96" textAnchor="middle">{REALMS[n.realm].group}{n.alive ? '' : '·故'}</text></g>)}
      <circle cx="150" cy="150" r="22" fill="#1d2420" stroke="#f3dc9a" strokeWidth="1.5" /><text x="150" y="153" fontSize="11" fill="#f3dc9a" textAnchor="middle" fontFamily="serif">{p.name}</text>
    </svg> : <div className="empty">你尚未与任何人结下因果。</div>}
    <p className="small mute center">实线为你与他人的关系，虚线为他们彼此之间的恩怨。点击人物查看详情。</p>
  </Modal>;
}

function Arts() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open } = useS.getState(); const p = g.p; const [f, setF] = useState('main');
  const groups: Record<string, string[]> = { main: ['main'], pas: ['aux', 'body'], act: ['atk', 'def', 'move', 'soul', 'forbid', 'array'] };
  const list = Object.keys(p.arts).map(id => ART_MAP[id]).filter(a => a && groups[f].includes(a.type)).sort((a, b) => b.g - a.g);
  return <Modal title="功法" onClose={() => open(null)} wide>
    <div className="tabs">{[['main', '主修(1)'], ['pas', `辅修/炼体(${p.pas.length}/2)`], ['act', `出战秘术(${p.act.length}/4)`]].map(([k, n]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{n}</button>)}</div>
    {list.length ? list.map(a => { const on = p.main === a.id || p.pas.includes(a.id) || p.act.includes(a.id), lv = p.arts[a.id]; return <div className="line" key={a.id}><Icon k={a.type} g={a.g} size={40} /><div className="grow"><div style={{ color: GRADE_COLOR[a.g] }}>{a.n} <span className="small mute">{GRADES[a.g]} · {ART_TYPE_NAME[a.type]} · <span style={{ color: ELEM_COLOR[a.elem] }}>{a.elem}</span> · {lv}层</span></div><div className="small mute">{a.d}{a.type === 'main' ? ` 修炼+${Math.round(a.pow * G.artMul(lv) * 100)}%` : ['atk', 'soul', 'forbid'].includes(a.type) ? ` 威力×${(a.pow * G.artMul(lv)).toFixed(1)} 冷却${a.cd}` : ''}</div>{lv < 9 && <div className="bar" style={{ height: 4, marginTop: 3 }}><i style={{ width: `${(p.artXp[a.id] || 0) / G.artNeed(a.id, lv) * 100}%` }} /></div>}</div><button className={'btn sm' + (on ? ' pri' : '')} onClick={() => act(g => { G.setArt(g, a.id); })}>{on ? '运转中' : '运转'}</button></div>; }) : <div className="empty">尚未习得此类功法。可从宗门藏经阁、奇遇、残卷中获得。</div>}
    <p className="small mute">「参悟古经」提升主修功法层数；重复获得已有功法会转化为领悟。集齐5卷功法残卷可在行囊中补全一部古经。</p>
  </Modal>;
}
function Me() {
  const g = useS(s => s.g)!; const { open } = useS.getState(); const p = g.p, s = G.pStats(g), ph = G.physOf(p);
  return <Modal title={p.name} onClose={() => open(null)} wide>
    <div className="row" style={{ alignItems: 'flex-start' }}><Portrait seed={p.seed} phys={p.phys} sex={p.sex} size={90} /><div className="grow small col" style={{ gap: 3 }}><div className="gold serif" style={{ fontSize: 15 }}>{G.realmOf(p).name}{p.path ? ` · ${PATH_MAP[p.path].n}` : ''}</div><div>{ph.n} · 异象「{ph.vision}」</div><div className="good">{ph.pro}</div><div className="bad">{ph.con}</div><div>第{p.lives}世 · {MODE_NAME[p.mode]}模式 · 性格{p.temper}</div></div></div>
    <div className="sec">战斗属性</div>
    <div className="kv"><div><span>战力</span><b className="gold">{fmt(s.power)}</b></div><div><span>攻击</span><b>{fmt(s.atk)}</b></div><div><span>防御</span><b>{fmt(s.def)}</b></div><div><span>气血</span><b>{fmt(s.hp)}</b></div><div><span>神力</span><b>{fmt(s.mp)}</b></div><div><span>神魂</span><b>{fmt(s.soul)}</b></div><div><span>速度</span><b>{Math.round(s.spd)}</b></div><div><span>暴击</span><b>{Math.round(s.crit * 100)}%</b></div><div><span>闪避</span><b>{Math.round(s.dodge * 100)}%</b></div></div>
    <div className="sec">先天与修行</div>
    <div className="kv">{([['wu', '悟性'], ['gen', '根骨'], ['luck', '气运'], ['soul', '神魂'], ['body', '肉身'], ['fu', '福缘'], ['heart', '道心']] as const).map(([k, n]) => <div key={k}><span>{n}</span><b>{p.a[k]}</b></div>)}<div><span>根基</span><b>{p.found}</b></div><div><span>道韵</span><b>{Math.round(p.dao)}</b></div><div><span>因果</span><b className={p.karma < 0 ? 'bad' : 'good'}>{p.karma}</b></div><div><span>源术</span><b>{Math.floor(p.stoneSkill)}</b></div><div><span>五行</span><b style={{ color: ELEM_COLOR[p.elem] }}>{p.elem}</b></div></div>
    {p.zang.length > 0 && <p className="small">神藏：{p.zang.map(z => ZANG[z].n).join('、')}</p>}
    <p className="small mute">根基影响全属性与修炼速度（完美渡劫、生死磨炼可提升）；体质后期潜力随大境界与根基放大。</p>
  </Modal>;
}
function Rank() {
  const g = useS(s => s.g)!; const { open } = useS.getState(); const [young, setY] = useState(true); const p = g.p; const list = ranking(g, young); const mine = G.pStats(g).power;
  const rows: { n?: NPC; pw: number; me?: boolean }[] = [...list]; if (p.mode !== 'observer' && (!young || p.age <= 150)) { rows.push({ pw: mine, me: true }); rows.sort((a, b) => b.pw - a.pw); }
  return <Modal title={young ? '天骄榜' : '至尊榜'} onClose={() => open(null)} wide>
    <div className="tabs"><button className={young ? 'on' : ''} onClick={() => setY(true)}>天骄榜（150岁内）</button><button className={!young ? 'on' : ''} onClick={() => setY(false)}>至尊榜</button></div>
    <p className="small mute">{ERAS[g.w.era].n} · 当世大帝：{g.w.emperor === -1 ? '空缺——帝路已开' : g.w.emperorName}</p>
    {rows.slice(0, 30).map((r, i) => r.me ? <div className="line" key="me" style={{ background: '#1d2420' }}><b className="gold serif" style={{ width: 22 }}>{i + 1}</b><Portrait seed={p.seed} phys={p.phys} sex={p.sex} size={32} /><div className="grow"><div className="gold">{p.name}（你） <span className="small">{G.realmOf(p).name}</span></div><div className="small mute">{Math.floor(p.age)}岁 · {G.physOf(p).n} · {p.wins}胜</div></div><span className="small">{fmt(r.pw)}</span></div>
      : <div className="line" key={r.n!.id} onClick={() => open('npc', r.n!.id)} style={{ cursor: 'pointer' }}><b className="serif mute" style={{ width: 22 }}>{i + 1}</b><Portrait seed={r.n!.seed} phys={r.n!.phys} sex={r.n!.sex} size={32} /><div className="grow"><div>{r.n!.n} <span className="small gold">{REALMS[r.n!.realm].name}</span></div><div className="small mute">{Math.round(r.n!.age)}岁 · {PHYS_MAP[r.n!.phys].n} · {r.n!.sect >= 0 ? g.w.sects[r.n!.sect]?.n : '散修'} · {r.n!.wins}胜 · {r.n!.path ? PATH_MAP[r.n!.path].n + ' · ' : ''}{r.n!.goal}</div></div><span className="small">{fmt(r.pw)}</span></div>)}
  </Modal>;
}
function Chron() {
  const g = useS(s => s.g)!; const { open } = useS.getState(); const [f, setF] = useState('all'); const list = g.w.chron.filter(c => f === 'all' || c.k === f).slice(-120).reverse();
  return <Modal title="修仙大事记" onClose={() => open(null)} wide>
    <div className="tabs">{[['all', '全部'], ['era', '时代'], ['break', '突破'], ['death', '陨落'], ['sect', '势力'], ['war', '战争'], ['duel', '争锋']].map(([k, n]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{n}</button>)}</div>
    <div className="log">{list.length ? list.map((c, i) => <p key={i} className={c.k === 'era' ? 'sys' : c.k === 'death' ? 'bad' : c.k === 'break' ? 'good' : ''}><time>{c.y + 1}年</time>{c.s}</p>) : <div className="empty">史册此页尚是空白。</div>}</div>
  </Modal>;
}
function Codex() {
  const g = useS(s => s.g)!; const { open } = useS.getState(); const [f, setF] = useState('phys'); const c = g.p.codex;
  return <Modal title="图鉴" onClose={() => open(null)} wide>
    <div className="tabs">{[['phys', `体质 ${PHYS.length}`], ['art', `功法 ${ARTS.length}`], ['item', `物品 ${ITEMS.length}`], ['mob', '妖兽']].map(([k, n]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{n}</button>)}</div>
    {f === 'phys' && PHYS.map(p => <div className="line" key={p.id}><span className="icon" style={{ width: 36, height: 36, color: ELEM_COLOR[p.elem], borderColor: GRADE_COLOR[p.r] }}>{p.n[0]}</span><div className="grow"><div style={{ color: GRADE_COLOR[p.r] }}>{p.n} <span className="small mute">异象「{p.vision}」 消耗×{p.cost}</span></div><div className="small good">{p.pro}</div><div className="small bad">{p.con}</div></div></div>)}
    {f === 'art' && ARTS.map(a => { const k = c.includes(a.id); return <div className="line" key={a.id} style={{ opacity: k ? 1 : 0.45 }}><Icon k={a.type} g={a.g} size={36} /><div className="grow"><div style={{ color: GRADE_COLOR[a.g] }}>{k ? a.n : '？？？'} <span className="small mute">{GRADES[a.g]} · {ART_TYPE_NAME[a.type]}</span></div><div className="small mute">{k ? a.d : '尚未得见'}</div></div></div>; })}
    {f === 'item' && ITEMS.map(a => { const k = c.includes(a.id); return <div className="line" key={a.id} style={{ opacity: k ? 1 : 0.45 }}><Icon id={a.id} k={a.icon} g={a.g} size={36} /><div className="grow"><div style={{ color: GRADE_COLOR[a.g] }}>{k ? a.n : '？？？'}</div><div className="small mute">{k ? a.d : '尚未得见'}</div></div></div>; })}
    {f === 'mob' && <div className="grid3">{BEASTS.map(([k, n]) => <div className="panel center" key={k} style={{ opacity: c.includes('mob_' + k) ? 1 : 0.35 }}><Beast kind={k} elem={['金', '木', '水', '火', '土', '雷', '空', '冥'][BEASTS.findIndex(b => b[0] === k)]} size={72} /><div className="small">{c.includes('mob_' + k) ? n + '类' : '？？？'}</div></div>)}</div>}
  </Modal>;
}
function Settings() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open, setGame, go, toast } = useS.getState(); const st = g.set, p = g.p; const [exp, setExp] = useState('');
  const T = (k: 'shake' | 'flash' | 'mute', n: string) => <button className={'btn sm' + (st[k] ? ' pri' : '')} onClick={() => act(g => { (g.set as any)[k] = !g.set[k]; })}>{n}：{st[k] ? '开' : '关'}</button>;
  return <Modal title="设置" onClose={() => open(null)} wide>
    <div className="row wrap">{T('shake', '屏幕震动')}{T('flash', '闪光特效')}{T('mute', '静音')}</div>
    {(['music', 'sfx'] as const).map(k => <label className="row small" key={k} style={{ marginTop: 10 }}><span style={{ width: 40 }}>{k === 'music' ? '音乐' : '音效'}</span><input type="range" min="0" max="1" step="0.05" value={st[k]} onChange={e => act(g => { g.set[k] = +e.target.value; })} /></label>)}
    {p.mode === 'sandbox' && <><div className="sec">沙盒</div><label className="row small"><span style={{ width: 90 }}>修炼倍率 ×{p.sandMul}</span><input type="range" min="0.5" max="50" step="0.5" value={p.sandMul} onChange={e => act(g => { g.p.sandMul = +e.target.value; })} /></label><div className="row wrap" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => act(g => { g.p.ling += 100000; return '灵石+10万'; })}>灵石+10万</button><button className="btn sm" onClick={() => act(g => { G.addItem(g.p, 'yuan', 1000); return '源石+1000'; })}>源石+1000</button><button className="btn sm" onClick={() => act(g => { G.advance(g, 120); return '世界推进10年'; })}>推进10年</button><button className="btn sm" onClick={() => act(g => { g.p.lifeAdd += 1000; return '寿元+1000'; })}>寿元+1000</button></div></>}
    <div className="sec">存档</div>
    <div className="row wrap"><button className="btn sm" onClick={() => { G.save(g); toast('已手动存档'); }}>手动存档</button><button className="btn sm" onClick={() => { const s = G.exportSave(g); setExp(s); navigator.clipboard?.writeText(s).then(() => toast('存档文本已复制'), () => { }); }}>导出存档</button><button className="btn sm" onClick={() => { G.save(g); setGame(null); go({ screen: 'title' }); }}>返回标题</button></div>
    {exp && <textarea rows={4} readOnly value={exp} style={{ marginTop: 8 }} onFocus={e => e.target.select()} />}
    <p className="small mute">进度自动保存在本机浏览器（每次行动后及切到后台时）。导出文本可在标题页空白存档处导入，支持跨设备。存档{g.slot} · 版本{G.SAVE_V}</p>
  </Modal>;
}
export function MoreModals() {
  const g = useS(s => s.g)!; const modal = useS(s => s.modal); const { open, act } = useS.getState(); const p = g.p;
  if (modal === 'more') return <Modal title="更多" onClose={() => open(null)}><div className="grid2">
    {p.mode !== 'observer' && <button className="btn" onClick={() => open('me')}>角色属性</button>}{p.mode !== 'observer' && <button className="btn" onClick={() => open('arts')}>功法</button>}
    <button className="btn" onClick={() => open('rank')}>天骄榜</button><button className="btn" onClick={() => open('chron')}>大事记</button><button className="btn" onClick={() => open('graph')}>关系图谱</button>
    <button className="btn" onClick={() => open('codex')}>图鉴</button><button className="btn" onClick={() => open('ach')}>成就</button><button className="btn" onClick={() => { act(g => { g.p.flags.msgRead = g.msgs.length; }); open('msgs'); }}>消息{g.msgs.length > (p.flags.msgRead || 0) ? ' •' : ''}</button><button className="btn" onClick={() => open('settings')}>设置与存档</button>
  </div></Modal>;
  if (modal === 'me') return <Me />; if (modal === 'arts') return <Arts />; if (modal === 'rank') return <Rank />; if (modal === 'chron') return <Chron />; if (modal === 'codex') return <Codex />; if (modal === 'settings') return <Settings />;
  if (modal === 'npc') return <NpcModal />; if (modal === 'graph') return <Graph />; if (modal === 'craft') return <Craft />;
  if (modal === 'ach') return <Modal title="成就" onClose={() => open(null)} wide>{G.ACHS.map(a => { const ok = p.ach.includes(a.id); return <div className="line" key={a.id} style={{ opacity: ok ? 1 : 0.45 }}><span className="icon" style={{ width: 36, height: 36, color: ok ? '#c9a961' : '#56605c', borderColor: 'currentColor' }}>{ok ? '✦' : '◇'}</span><div className="grow"><div className={ok ? 'gold' : ''}>{a.n}</div><div className="small mute">{a.d}</div></div></div>; })}</Modal>;
  if (modal === 'msgs') return <Modal title="消息" onClose={() => open(null)} wide><div className="log">{g.msgs.length ? g.msgs.slice(-60).reverse().map((m, i) => <p key={i} className={m.k === 'bad' ? 'bad' : m.k === 'good' ? 'good' : 'sys'}><time>{G.dateStr(m.t)}</time>{m.s}</p>) : <div className="empty">暂无消息。故人近况、时代更替与成就会出现在这里。</div>}</div></Modal>;
  return null;
}
