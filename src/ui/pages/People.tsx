// 人物：此地人物、人物详情与交往、人际关系。
import { useState } from 'react';
import type { NPC } from '../../core/types';
import { useStore, act } from '../store';
import { useG, Btn, Page, Panel, KV, Tag, Bar, Sheet, Slot, Empty, Px, Tabs } from '../kit';
import { faceId } from '../Hud';
import { realmName } from '../../data/realms';
import { REGION } from '../../data/regions';
import { ITEM } from '../../data/items';
import { npcsAt, npcTitle, npcAge, npcLifespan } from '../../engine/world';
import { relOf, attitude, talk, gift, discuss, askTeach, askMaster, takeDisciple, proposeDaolv, swear, sizeUp, TAG_NAMES, type ActResult } from '../../engine/relations';
import { startBattle } from '../../engine/encounter';
import { recruit } from '../../engine/sect';
import { shortDate } from '../../core/time';

const PERS: Record<string, string> = { righteous: '正直', ruthless: '狠辣', cautious: '谨慎', greedy: '贪婪', proud: '高傲', kind: '仁善', scheming: '城府', wild: '狂放', loyal: '重义', aloof: '孤僻' };
function NpcRow({ n, onClick }: { n: NPC; onClick: () => void }) {
  const g = useG(), r = g.player.rel[n.id];
  return <button type="button" className="li" onClick={onClick}><Px id={faceId(n.sex, n.portrait)} scale={0.5} />
    <div className="grow"><div className="b">{n.name} <span className="xs gold">{realmName(n.realm, n.stage)}</span></div><div className="xs dim">{npcTitle(n, g)}</div></div>
    <span className="xs dim">{r ? attitude(r) : n.known ? '点头之交' : '陌生'}</span></button>;
}
export function NpcsPage() {
  const g = useG(), open = useStore(s => s.open), list = npcsAt(g, g.player.loc).filter(n => n.alive).sort((a, b) => b.realm - a.realm || b.stage - a.stage);
  return <Page title={`${REGION[g.player.loc].name} · 人物`}>{list.map(n => <NpcRow key={n.id} n={n} onClick={() => open('npc', n.id)} />)}{!list.length && <Empty>此地人迹罕至。</Empty>}</Page>;
}
export function RelationsPage() {
  const g = useG(), open = useStore(s => s.open), [tab, setTab] = useState<'close' | 'all' | 'foe'>('close');
  const ids = Object.keys(g.player.rel).map(Number).filter(id => g.world.npcs[id]);
  const list = ids.map(id => g.world.npcs[id]).filter(n => { const r = g.player.rel[n.id]; return tab === 'all' || (tab === 'close' ? r.tags.some(t => !['rival', 'nemesis'].includes(t)) || r.favor >= 40 : r.grudge >= 30 || r.tags.includes('nemesis') || r.tags.includes('rival')); });
  return <Page title="人际">
    <Tabs items={[['close', '亲近'], ['foe', '仇敌'], ['all', '全部']]} value={tab} onChange={setTab} />
    {list.map(n => <NpcRow key={n.id} n={n} onClick={() => open('npc', n.id)} />)}{!list.length && <Empty>尚无此类关系。</Empty>}
  </Page>;
}
export function NpcPage({ arg }: { arg?: string | number }) {
  const g = useG(), n = g.world.npcs[Number(arg)], [gifting, setGifting] = useState(false);
  if (!n) return <Page title="人物"><Empty>查无此人。</Empty></Page>;
  const r = g.player.rel[n.id], here = n.loc === g.player.loc && n.alive, sect = n.sect ? g.world.sects[n.sect] : undefined;
  const run = (f: (x: typeof g, m: NPC) => ActResult) => act(x => { relOf(x, n.id); const res = f(x, n); return { ok: res.ok, msg: res.text }; });
  const gifts = Object.keys(g.player.inv).filter(id => ITEM[id] && g.player.inv[id] > 0).sort((a, b) => ITEM[b].grade - ITEM[a].grade).slice(0, 30);
  return <Page title={n.name}>
    <Panel><div className="row"><Px id={faceId(n.sex, n.portrait)} scale={0.75} /><div className="grow">
      <div className="lg b">{n.name} {!n.alive && <Tag tone="bad">已故</Tag>}</div><div className="gold">{realmName(n.realm, n.stage)}</div>
      <div className="xs dim">{npcTitle(n, g)} · {npcAge(n, g.day)} 岁 / {npcLifespan(n)}</div>
      <div className="xs">{PERS[n.personality]} · 观其气息：{sizeUp(g, n)}</div></div></div>
      {sect && <KV k="宗门" v={sect.name} />}<KV k="所在" v={REGION[n.loc]?.name} />
      {r && <><KV k="态度" v={attitude(r)} /><div className="grid2 xs"><span>好感 <Bar thin v={Math.max(0, r.favor)} max={100} color="var(--jade)" /></span><span>仇怨 <Bar thin v={r.grudge} max={100} color="var(--red)" /></span></div>
        {r.tags.length > 0 && <div className="row wrap gap4 mt">{r.tags.map(t => <Tag key={t} tone={t === 'nemesis' || t === 'rival' ? 'bad' : 'good'}>{TAG_NAMES[t]}</Tag>)}</div>}</>}
    </Panel>
    {here ? <Panel title="交往"><div className="grid3">
      <Btn sm onClick={() => run(talk)}>交谈</Btn><Btn sm onClick={() => setGifting(true)}>赠礼</Btn><Btn sm onClick={() => run(discuss)}>论道</Btn>
      <Btn sm onClick={() => run(askTeach)}>请教</Btn><Btn sm onClick={() => run(askMaster)}>拜师</Btn><Btn sm onClick={() => run(takeDisciple)}>收徒</Btn>
      <Btn sm onClick={() => run(swear)}>结拜</Btn><Btn sm onClick={() => run(proposeDaolv)}>结为道侣</Btn>
      {g.player.ownSect && <Btn sm onClick={() => act(x => recruit(x, n))}>招揽</Btn>}
      <Btn sm kind="ghost" onClick={() => act(x => { startBattle(x, { kind: 'npc', npc: n.id }, { title: `切磋 · ${n.name}`, npc: n.id, kind: 'spar' }); })}>切磋</Btn>
      <Btn sm kind="danger" onClick={() => act(x => { startBattle(x, { kind: 'npc', npc: n.id }, { title: `生死斗 · ${n.name}`, npc: n.id, kind: 'duel', lethal: true }); const rr = relOf(x, n.id); rr.grudge = Math.min(100, rr.grudge + 40); })}>出手</Btn>
    </div></Panel> : n.alive && <p className="xs dim c">此人不在身边，无法当面交往。</p>}
    <Panel title="生平">{n.bio.slice().reverse().slice(0, 20).map((b, i) => <p key={i} className="xs"><span className="dim">{shortDate(b.day)}</span> {b.text}</p>)}{!n.bio.length && <Empty>无甚可记</Empty>}</Panel>
    {gifting && <Sheet title="赠礼" onClose={() => setGifting(false)}><div className="grid5">{gifts.map(id => <Slot key={id} item={id} n={g.player.inv[id]} onClick={() => { run((x, m) => gift(x, m, id, 1)); setGifting(false); }} />)}</div>{!gifts.length && <Empty>身无长物</Empty>}</Sheet>}
  </Page>;
}
