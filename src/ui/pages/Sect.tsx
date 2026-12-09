// 宗门：所在宗门（任务、藏经阁、宝库、晋升、大比）、天下宗门列表、自建宗门管理。
import { useState } from 'react';
import type { SectBuilding } from '../../core/types';
import { useStore, act } from '../store';
import { useG, Btn, Panel, KV, Tag, Tabs, Empty, Page, Slot, fmt, gradeName, useConfirm, Px } from '../kit';
import { SECT, SECT_KIND_NAMES, SECT_BUILDINGS, SECT_THEME } from '../../data/sects';
import { RANK_NAMES, REALMS, realmName } from '../../data/realms';
import { REGION } from '../../data/regions';
import { TECH } from '../../data/techniques';
import { itemName } from '../../data/items';
import { mySect, canJoin, joinSect, leaveSect, refreshTasks, acceptTask, abandonTask, doTask, sectTechs, learnSectTech, sectShop, sectExchange, stipend, promoteInfo, promote, tourneyReady, joinTourney, challengeLeader, foundCost, foundSect, buildCost, buildSect, sectEconomy, setPolicy, sectWithdraw, sectDonate, diplomacy } from '../../engine/sect';
import { sectMembers } from '../../engine/world';

const ALIGN: Record<string, string> = { righteous: '正道', demonic: '魔道', neutral: '中立' };
export function SectTab() {
  const g = useG(), p = g.player, s = mySect(g), open = useStore(x => x.open);
  if (p.ownSect && g.world.sects[p.ownSect]) return <OwnSect />;
  if (!s || !p.sect) return <>
    <Panel title="宗门"><p className="sm">你尚是散修。拜入宗门可获功法传承、资源供给与庇护，但要遵守门规、完成宗门任务。</p>
      <div className="grid2 mt"><Btn kind="pri" onClick={() => open('sects')}>天下宗门</Btn><Btn onClick={() => open('found')}>开宗立派</Btn></div></Panel>
  </>;
  return <MySect />;
}
function MySect() {
  const g = useG(), p = g.player, s = mySect(g)!, ps = p.sect!, [tab, setTab] = useState<'task' | 'tech' | 'shop' | 'info'>('task'), [confirm, ask] = useConfirm();
  const home = p.loc === s.home, pi = promoteInfo(g), def = SECT[s.def ?? s.id], th = SECT_THEME[s.def ?? s.id];
  if (ps.tasks.length === 0 || g.day - ps.taskDay >= 30) refreshTasks(g);
  return <>
    <Panel title={s.name} right={`${ALIGN[s.align]} · ${SECT_KIND_NAMES[s.kind]}`}>
      <div className="row">{def && <Px id={def.emblem} />}<div className="grow">
        <KV k="身份" v={<span className="gold">{RANK_NAMES[ps.rank]}</span>} /><KV k="贡献" v={fmt(ps.contrib)} /><KV k="宗门实力" v={fmt(s.power)} /></div></div>
      {!home && <p className="xs red">你不在宗门驻地（{REGION[s.home].name}），部分功能需回山。</p>}
      <div className="row wrap gap4 mt">
        {pi && <Btn sm kind={pi.ok ? 'pri' : undefined} disabled={!pi.ok} onClick={() => act(x => promote(x))}>晋升{RANK_NAMES[pi.next]}{!pi.ok && `（${pi.why}）`}</Btn>}
        <Btn sm disabled={!tourneyReady(g)} onClick={() => act(x => joinTourney(x))}>宗门大比</Btn>
        {ps.rank >= 6 && <Btn sm kind="danger" onClick={() => ask('挑战宗主之位？败则声望扫地。', () => act(x => challengeLeader(x)), true)}>挑战宗主</Btn>}
        <Btn sm kind="ghost" onClick={() => act(x => sectDonate(x, Math.max(1, Math.floor(x.player.lingshi * 0.1))))}>捐献一成灵石</Btn>
      </div>
      <p className="xs dim mt">月俸约 {fmt(stipend(g))} 灵石（每月自动发放）{th ? '' : ''}</p>
    </Panel>
    <Tabs items={[['task', '任务堂'], ['tech', '藏经阁'], ['shop', '宝库'], ['info', '同门']]} value={tab} onChange={setTab} />
    {tab === 'task' && <div style={{ padding: '0 0 8px' }}>{ps.tasks.map(t => { const done = (t.progress ?? 0) >= (t.n ?? 1); return <div key={t.id} className="li" style={{ display: 'block' }}>
      <div className="row sb"><span className="b">{t.title}</span><span className="xs gold">贡献 {t.reward.contrib} · 灵石 {fmt(t.reward.lingshi)}{t.reward.item ? ` · ${itemName(t.reward.item)}` : ''}</span></div>
      <p className="xs dim">{t.desc}{t.region ? `（${REGION[t.region]?.name}）` : ''} · 期限 {Math.max(0, Math.ceil((t.expire - g.day) / 30))} 月</p>
      {t.accepted && t.n ? <p className="xs">进度 {t.progress ?? 0}/{t.n}</p> : null}
      <div className="row gap4 mt">{!t.accepted ? <Btn sm kind="pri" onClick={() => act(x => acceptTask(x, t.id))}>接取</Btn> : <><Btn sm kind={done ? 'pri' : undefined} onClick={() => act(x => doTask(x, t.id))}>{done ? '交付' : '执行'}</Btn><Btn sm kind="ghost" onClick={() => act(x => abandonTask(x, t.id))}>放弃</Btn></>}</div></div>; })}
      {!ps.tasks.length && <Empty>暂无任务，下月再来看看。</Empty>}</div>}
    {tab === 'tech' && <div>{sectTechs(g).map(t => { const d = TECH[t.id]; return <div key={t.id} className="li" style={{ display: 'block' }}>
      <div className="row sb"><span className={`b g${d.grade}`}>《{d.name}》</span><Btn sm kind="pri" disabled={!t.ok || !!p.techs[t.id] || !home} onClick={() => act(x => learnSectTech(x, t.id))}>{p.techs[t.id] ? '已学' : `${t.cost} 贡献`}</Btn></div>
      <p className="xs dim">{gradeName(d.grade)} · 需{RANK_NAMES[t.rank]} · {d.desc}</p></div>; })}{!sectTechs(g).length && <Empty>藏经阁中没有你可阅览的典籍。</Empty>}</div>}
    {tab === 'shop' && <div>{sectShop(g).map(it => <div key={it.item} className="li"><Slot item={it.item} size={44} /><div className="grow"><div className="b">{itemName(it.item)}</div><div className="xs dim">需{RANK_NAMES[it.rank]}</div></div><Btn sm kind="pri" disabled={ps.contrib < it.cost || ps.rank < it.rank || !home} onClick={() => act(x => sectExchange(x, it.item))}>{it.cost} 贡献</Btn></div>)}</div>}
    {tab === 'info' && <SectMembers id={s.id} />}
    <div style={{ padding: 8 }}><Btn block kind="danger" onClick={() => ask(`叛出${s.name}？将失去身份、贡献，并与宗门结仇。`, () => act(x => leaveSect(x)), true)}>脱离宗门</Btn></div>
    {confirm}
  </>;
}
function SectMembers({ id }: { id: string }) {
  const g = useG(), open = useStore(x => x.open), list = sectMembers(g, id).sort((a, b) => b.rank - a.rank || b.realm - a.realm).slice(0, 40);
  return <div>{list.map(n => <button key={n.id} type="button" className="li" onClick={() => open('npc', n.id)}><div className="grow"><span className="b">{n.name}</span> <span className="xs gold">{realmName(n.realm, n.stage)}</span></div><span className="xs dim">{RANK_NAMES[n.rank]}</span></button>)}{!list.length && <Empty>无人</Empty>}</div>;
}
export function SectsPage() {
  const g = useG(), [sel, setSel] = useState<string | null>(null), [w, setW] = useState(0);
  const all = Object.values(g.world.sects).filter(s => s.alive && s.world === w).sort((a, b) => b.power - a.power);
  const s = sel ? g.world.sects[sel] : undefined, why = s ? canJoin(g, s.id) : null;
  return <Page title="天下宗门">
    <div className="tabs">{[0, 1, 2, 3, 4, 5, 6, 7].filter(i => Object.values(g.world.sects).some(x => x.world === i && x.alive)).map(i => <button key={i} type="button" className={w === i ? 'on' : ''} onClick={() => setW(i)}>{['凡人界', '修真界', '灵界', '仙界', '神域', '混沌界', '诸天', '原初'][i]}</button>)}</div>
    {all.map(x => <button key={x.id} type="button" className={`li ${sel === x.id ? 'on' : ''}`} onClick={() => setSel(sel === x.id ? null : x.id)}>
      {SECT[x.def ?? x.id] && <Px id={SECT[x.def ?? x.id].emblem} />}
      <div className="grow"><div className="b">{x.name} {x.isPlayer && <Tag tone="gold">你的宗门</Tag>}{x.war && <Tag tone="bad">交战中</Tag>}</div><div className="xs dim">{ALIGN[x.align]} · {SECT_KIND_NAMES[x.kind]} · {REGION[x.home]?.name} · 实力 {fmt(x.power)}</div></div></button>)}
    {s && <Panel title={s.name}>
      <p className="sm">{SECT[s.def ?? s.id]?.desc ?? '新近崛起的宗门。'}</p>
      {SECT[s.def ?? s.id] && <KV k="入门要求" v={`${REALMS[SECT[s.def ?? s.id].join.realmMin].name}～${REALMS[SECT[s.def ?? s.id].join.realmMax].name}${SECT[s.def ?? s.id].join.note ? '；' + SECT[s.def ?? s.id].join.note : ''}`} />}
      <KV k="宗主" v={s.leader === -1 ? g.player.name : g.world.npcs[s.leader]?.name ?? '空缺'} /><KV k="门人" v={`${sectMembers(g, s.id).length} 名有名修士 · 弟子 ${s.mass}`} /><KV k="领地" v={s.territory.map(t => REGION[t]?.name).join('、') || '—'} />
      {!g.player.sect && !g.player.ownSect && <><Btn kind="pri" block className="mt" disabled={!!why || g.player.loc !== s.home} onClick={() => act(x => joinSect(x, s.id))}>拜入山门</Btn>{(why || g.player.loc !== s.home) && <p className="xs red mt">{why ?? `需前往${REGION[s.home]?.name}`}</p>}</>}
    </Panel>}
  </Page>;
}
export function FoundPage() {
  const g = useG(), [name, setName] = useState('');
  return <Page title="开宗立派"><Panel>
    <p className="sm">金丹之后，可在无主之地开宗立派。需要 {fmt(foundCost(g))} 灵石。宗门会自行招收弟子、发展建筑、与其他宗门往来。</p>
    <input className="mt" placeholder="宗门名（留空随机）" value={name} maxLength={8} onChange={e => setName(e.target.value)} />
    <Btn kind="pri" block className="mt" onClick={() => { const r = act(x => foundSect(x, name.trim() || undefined)); if (r?.ok) useStore.getState().back(); }}>在{REGION[g.player.loc].name}立宗</Btn>
  </Panel></Page>;
}
function OwnSect() {
  const g = useG(), s = g.world.sects[g.player.ownSect!], eco = sectEconomy(g, s), [tab, setTab] = useState<'build' | 'policy' | 'diplo' | 'people'>('build');
  const pol = s.policy ?? { recruit: 1, train: 1, tax: 1 }, others = Object.values(g.world.sects).filter(x => x.alive && x.id !== s.id && x.world === s.world);
  return <>
    <Panel title={s.name} right="宗主">
      <KV k="库房" v={`${fmt(s.wealth)} 灵石`} /><KV k="每年收入 / 开支" v={`${fmt(eco.income * 12)} / ${fmt(eco.upkeep * 12)}`} /><KV k="弟子" v={`${eco.members} 名有名修士 · ${s.mass} 名弟子（上限 ${eco.cap}）`} /><KV k="声望 / 实力" v={`${Math.round(s.prestige)} / ${fmt(s.power)}`} />
      <div className="grid2 mt"><Btn sm onClick={() => act(x => sectWithdraw(x, Math.floor(s.wealth * 0.2)))}>支取两成</Btn><Btn sm onClick={() => act(x => sectDonate(x, Math.floor(x.player.lingshi * 0.2)))}>注资两成身家</Btn></div>
    </Panel>
    <Tabs items={[['build', '建设'], ['policy', '方针'], ['diplo', '外交'], ['people', '门人']]} value={tab} onChange={setTab} />
    {tab === 'build' && SECT_BUILDINGS.map(b => <div key={b.id} className="li"><div className="grow"><div className="b">{b.name} <span className="xs gold">{s.b[b.id] ?? 0}/{b.max}</span></div><div className="xs dim">{b.desc}</div></div><Btn sm kind="pri" disabled={(s.b[b.id] ?? 0) >= b.max} onClick={() => act(x => buildSect(x, b.id as SectBuilding))}>{fmt(buildCost(s, b.id as SectBuilding))}</Btn></div>)}
    {tab === 'policy' && <Panel>{([['recruit', '招生力度'], ['train', '培养投入'], ['tax', '赋税']] as const).map(([k, n]) => <div key={k} className="mb"><div className="row sb sm"><span>{n}</span><span className="gold">×{pol[k].toFixed(1)}</span></div><input type="range" min={0} max={2} step={0.1} value={pol[k]} onChange={e => act(x => setPolicy(x, k, +e.target.value))} /></div>)}<p className="xs dim">招生多则弟子增长快但开销大；培养投入影响弟子境界提升；赋税提高收入但降低声望。</p></Panel>}
    {tab === 'diplo' && others.map(o => <div key={o.id} className="li" style={{ display: 'block' }}><div className="row sb"><span className="b">{o.name}</span><span className="xs dim">关系 {Math.round(s.rel[o.id] ?? 0)}{s.allies.includes(o.id) ? ' · 盟友' : ''}{s.war?.foe === o.id ? ' · 交战' : ''}</span></div>
      <div className="row gap4 mt"><Btn sm onClick={() => act(x => diplomacy(x, o.id, 'gift'))}>送礼</Btn><Btn sm onClick={() => act(x => diplomacy(x, o.id, 'ally'))}>结盟</Btn>{s.war?.foe === o.id ? <Btn sm onClick={() => act(x => diplomacy(x, o.id, 'peace'))}>议和</Btn> : <Btn sm kind="danger" onClick={() => act(x => diplomacy(x, o.id, 'war'))}>宣战</Btn>}</div></div>)}
    {tab === 'people' && <SectMembers id={s.id} />}
  </>;
}
