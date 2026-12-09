// 世界：像素世界地图、地点详情与出行、天下大事。
import { useState } from 'react';
import { useStore, act } from '../store';
import { useG, Btn, Panel, KV, Tag, Sheet, Tabs, Empty, Page } from '../kit';
import { WorldMapView } from '../../render/world/WorldMapView';
import { REGION, REGION_TYPE_NAMES } from '../../data/regions';
import { WORLDS, lvName, lvOf, REALMS } from '../../data/realms';
import { SECT } from '../../data/sects';
import { travelTo, travelDays, portalBlock } from '../../engine/actions';
import { npcsAt, regionQi, WORLD_EVENT_KINDS, ERAS } from '../../engine/world';
import { eta } from '../../engine/time';
import { shortDate } from '../../core/time';

const FEAT_NAMES: Record<string, string> = { market: '坊市', auction: '拍卖行', black: '黑市', inn: '客栈', portal: '传送阵', arena: '斗法台', guild: '悬赏堂', mine: '矿脉', herb: '灵药', work: '活计', ascend: '飞升台' };
export function WorldTab() {
  const g = useG(), p = g.player, rev = useStore(s => s.rev), here = REGION[p.loc];
  const [world, setWorld] = useState(here?.world ?? 0), [sel, setSel] = useState<string | null>(null), [tab, setTab] = useState<'map' | 'news'>('map');
  const seen = WORLDS.filter(w => w.id === 0 || p.discovered.some(id => REGION[id]?.world === w.id));
  const r = sel ? REGION[sel] : undefined, days = r ? travelDays(g, p.loc, r.id) : null, blk = r && here ? portalBlock(g, here, r) : null;
  const lv = lvOf(p.realm, p.stage), evs = g.world.events.filter(e => (e.world ?? REGION[e.region ?? '']?.world) === world);
  return <>
    <Tabs items={[['map', '舆图'], ['news', '天下大事']]} value={tab} onChange={setTab} />
    {tab === 'map' ? <>
      {seen.length > 1 && <div className="tabs">{seen.map(w => <button key={w.id} type="button" className={world === w.id ? 'on' : ''} onClick={() => { setWorld(w.id); setSel(null); }}>{w.name}</button>)}</div>}
      <div className="scene" style={{ height: '58vh', marginTop: 6 }}><WorldMapView g={g} rev={rev} world={world} selected={sel ?? undefined} onSelect={id => setSel(id)} /></div>
      <Panel title={WORLDS[world].name} right={`灵气 ×${WORLDS[world].qi}`}><p className="xs dim">{WORLDS[world].desc}</p>
        <p className="xs mt">时代：<span className="gold">{ERAS[g.world.era.id]?.name ?? '平世'}</span> <span className="dim">{ERAS[g.world.era.id]?.desc}</span></p>
        {evs.map(e => <p key={e.id} className="xs blue">◆ {e.name}{e.region ? `（${REGION[e.region]?.name}）` : ''} — {WORLD_EVENT_KINDS[e.kind]?.desc ?? ''}</p>)}</Panel>
    </> : <News />}
    {r && <Sheet title={r.name} onClose={() => setSel(null)}>
      <div className="row wrap gap4 mb"><Tag>{REGION_TYPE_NAMES[r.type]}</Tag><Tag tone={r.danger > lv + 4 ? 'bad' : r.danger <= lv ? 'good' : undefined}>危险 {lvName(r.danger)}</Tag><Tag>灵气 ×{regionQi(g, r.id).toFixed(2)}</Tag>{r.sect && SECT[r.sect] && <Tag tone="gold">{g.world.sects[r.sect]?.name ?? SECT[r.sect].name}</Tag>}</div>
      <p className="sm mb">{r.desc}</p>
      {r.feats.length > 0 && <KV k="设施" v={r.feats.map(f => FEAT_NAMES[f]).join(' · ')} />}
      {r.id !== p.loc && <KV k="路程" v={days === null ? '无直达道路' : eta(days)} />}
      <KV k="此地修士" v={`${npcsAt(g, r.id).length} 人`} />
      {g.world.regions[r.id]?.owner && <KV k="势力范围" v={g.world.sects[g.world.regions[r.id].owner!]?.name ?? ''} />}
      {blk && <p className="xs red mt">{blk}</p>}
      <div className="grid2 mt">
        {r.id === p.loc ? <Btn kind="pri" onClick={() => { setSel(null); useStore.getState().setTab('home'); }}>就在此地</Btn>
          : <Btn kind="pri" disabled={days === null || !!blk || p.activity.kind === 'travel'} onClick={() => { act(x => travelTo(x, r.id)); setSel(null); useStore.getState().setTab('home'); }}>启程</Btn>}
        {r.id === p.loc && <Btn onClick={() => useStore.getState().open('npcs')}>此地人物</Btn>}
      </div>
      {REALMS[0] && null}
    </Sheet>}
  </>;
}
export function News() {
  const g = useG(), [tab, setTab] = useState<'news' | 'hist'>('news');
  const list = (tab === 'news' ? g.world.news : g.world.history.filter(h => h.major)).slice().reverse().slice(0, 120);
  return <>
    <Tabs items={[['news', '近闻'], ['hist', '史册']]} value={tab} onChange={setTab} />
    <div className="pn log" style={{ maxHeight: 'none' }}>{list.map((h, i) => <p key={i} className={h.major ? 'gain' : 'world'}><time>{shortDate(h.day)}</time>{h.text}</p>)}{!list.length && <Empty>天下太平，尚无大事。</Empty>}</div>
  </>;
}
export function HistoryPage() { return <Page title="天下大事"><News /></Page>; }
