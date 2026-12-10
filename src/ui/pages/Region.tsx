// 地区：地区地图、地点筛选/搜索、附近与推荐地点、地点详情与行动；传闻录；探索进度。
import { useMemo, useState } from 'react';
import { useStore, act } from '../store';
import { useG, Btn, Panel, KV, Tag, Sheet, Tabs, Empty, Page } from '../kit';
import { RegionMapView } from '../../render/region/RegionMapView';
import { REGION, REGION_TYPE_NAMES, REGIONS } from '../../data/regions';
import { lvName, lvOf } from '../../data/realms';
import { SECT } from '../../data/sects';
import { SITE_CAT_NAMES, SVC_NAMES, type SiteCat, type SiteSvc } from '../../data/sites';
import { shortDate } from '../../core/time';
import {
  regionMap, curSite, psites, planRoute, kindOf, siteName, siteDanger, siteSvcs, siteKnown, siteGone, siteState, siteOpen, moveModes,
  MOVE_NAMES, TERRAIN_NAMES, siteById, type MoveMode, type Site,
} from '../../engine/sites';
import { moveToSite, siteAction } from '../../engine/siteplay';
import { envOf, envLabel, envMoveMul } from '../../engine/env';
import { rumorsOf, followRumor, RUMOR_KIND_NAMES } from '../../engine/rumors';
import { npcsAt, sectPower } from '../../engine/world';
import { EVENTS } from '../../data/events';
import { TECHS } from '../../data/techniques';

const shichenStr = (sh: number) => (sh < 1 ? '不到一个时辰' : sh < 12 ? `约 ${Math.round(sh)} 个时辰` : `约 ${(sh / 12).toFixed(1)} 天`);
type Filter = 'all' | SiteCat | 'mark' | 'new';

export function RegionPanel() {
  const g = useG(), rev = useStore(s => s.rev), st = useStore.getState(), p = g.player, reg = REGION[p.loc];
  const [sel, setSel] = useState<string | null>(null), [filter, setFilter] = useState<Filter>('all'), [q, setQ] = useState(''), [showRes, setShowRes] = useState(false);
  const [walk, setWalk] = useState<{ path: number[]; key: number } | null>(null), [focus, setFocus] = useState<{ id: string; key: number } | null>(null);
  const ps = psites(g), modes = moveModes(g), [mode, setMode] = useState<MoveMode>(ps.mode && modes.includes(ps.mode) ? ps.mode : modes[modes.length - 1]);
  const m = regionMap(g, p.loc), here = curSite(g), env = envOf(g), plv = lvOf(p.realm, p.stage), wm = envMoveMul(g);
  const known = useMemo(() => (m ? m.sites.filter(s => siteKnown(g, s) && !siteGone(g, s)) : []), [m, g, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const match = (s: Site) => {
    const k = kindOf(g, s);
    if (q && !siteName(g, s).includes(q) && !k.name.includes(q)) return false;
    if (filter === 'mark') return ps.marks.includes(s.id);
    if (filter === 'new') return !ps.visited.includes(s.id);
    return filter === 'all' || k.cat === filter;
  };
  const listed = known.filter(match);
  const dist = (s: Site) => (here ? Math.hypot(s.x - here.x, s.y - here.y) : 0);
  const nearby = listed.filter(s => s.id !== here?.id).sort((a, b) => dist(a) - dist(b)).slice(0, 8);
  const recommend = known.filter(s => !ps.visited.includes(s.id) && !s.core && Math.abs(siteDanger(g, s) - plv) <= 4).sort((a, b) => dist(a) - dist(b)).slice(0, 3);
  const active = known.filter(s => kindOf(g, s).dyn === 'secret' && siteOpen(g, s) && siteState(g, s.id).open);
  const s = sel ? siteById(g, sel) : undefined, route = s && here && s.id !== here.id ? planRoute(g, s, mode, wm) : null;
  const unknownN = m ? m.sites.filter(x => x.hidden && !ps.seen.includes(x.id)).length : 0;
  if (!m || !here) return <Empty>此地无图可查。</Empty>;
  const go = (id: string) => {
    const t = siteById(g, id), r = t ? planRoute(g, t, mode, wm) : null;
    act(x => moveToSite(x, id, mode));
    if (r) setWalk({ path: r.path, key: Date.now() });
  };
  return <>
    <div className="row sb xs" style={{ padding: '4px 6px' }}><span className="gold">{reg.name} · {REGION_TYPE_NAMES[reg.type]}</span><span className="dim">{envLabel(env)}</span></div>
    <div className="scene" style={{ height: '50vh', minHeight: 260 }}>
      <RegionMapView g={g} rev={rev} selected={sel ?? undefined} onSelect={setSel} route={route?.path ?? null} walk={walk} showRes={showRes} filter={filter === 'all' && !q ? undefined : match} focus={focus} />
      <div style={{ position: 'absolute', left: 6, top: 6, pointerEvents: 'none', textShadow: '1px 1px 0 #000,-1px -1px 0 #000' }} className="xs">
        <div className="b">所在：{siteName(g, here)}</div>
        <div className="dim">已探明 {known.length}/{m.sites.length - unknownN}{unknownN > 0 ? ` · 尚有未知之地` : ''}</div>
      </div>
    </div>
    <div className="row wrap gap4" style={{ padding: '6px 6px 0' }}>
      {(['all', 'mortal', 'cult', 'wild', 'special', 'mark', 'new'] as Filter[]).map(f => <Btn key={f} sm kind={filter === f ? 'pri' : 'ghost'} onClick={() => setFilter(f)}>{f === 'all' ? '全部' : f === 'mark' ? '标记' : f === 'new' ? '未到访' : SITE_CAT_NAMES[f]}</Btn>)}
      <Btn sm kind={showRes ? 'jade' : 'ghost'} onClick={() => setShowRes(!showRes)}>资源</Btn>
    </div>
    <div className="row gap4" style={{ padding: '6px' }}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜索地点" style={{ flex: 1 }} aria-label="搜索地点" />
      {modes.length > 1 && modes.map(md => <Btn key={md} sm kind={mode === md ? 'jade' : 'ghost'} onClick={() => setMode(md)}>{MOVE_NAMES[md]}</Btn>)}
    </div>
    {active.length > 0 && <Panel title="当前异动">{active.map(a => <button key={a.id} type="button" className="li" onClick={() => { setSel(a.id); setFocus({ id: a.id, key: Date.now() }); }}><span className="grow">◆ {siteName(g, a)} <span className="xs dim">{kindOf(g, a).name}</span></span><span className="xs blue">开启中</span></button>)}</Panel>}
    {recommend.length > 0 && <Panel title="推荐探索">{recommend.map(r => <SiteRow key={r.id} s={r} here={here} onPick={() => { setSel(r.id); setFocus({ id: r.id, key: Date.now() }); }} />)}</Panel>}
    <Panel title={q || filter !== 'all' ? `筛选结果（${listed.length}）` : '附近地点'} right={<button type="button" className="gold xs" onClick={() => st.open('rumors')}>传闻录 ›</button>}>
      {(q || filter !== 'all' ? listed.filter(x => x.id !== here.id).sort((a, b) => dist(a) - dist(b)) : nearby).map(r => <SiteRow key={r.id} s={r} here={here} onPick={() => { setSel(r.id); setFocus({ id: r.id, key: Date.now() }); }} />)}
      {!listed.length && <Empty>没有符合条件的地点。</Empty>}
    </Panel>
    {s && <SiteSheet s={s} here={here} route={route} mode={mode} onGo={() => { go(s.id); setSel(null); }} onClose={() => setSel(null)} />}
  </>;
}
function SiteRow({ s, here, onPick }: { s: Site; here: Site; onPick: () => void }) {
  const g = useG(), k = kindOf(g, s), ps = psites(g), d = siteDanger(g, s), plv = lvOf(g.player.realm, g.player.stage);
  return <button type="button" className="li" onClick={onPick}>
    <span className="grow">{siteName(g, s)}{ps.marks.includes(s.id) && <span className="gold"> ★</span>}{!ps.visited.includes(s.id) && <span className="xs blue"> 未至</span>}<br /><span className="xs dim">{k.name} · {SITE_CAT_NAMES[k.cat]}{siteState(g, s.id).note ? ` · ${siteState(g, s.id).note}` : ''}</span></span>
    <span className="xs nowrap"><span className={d > plv + 4 ? 'red' : d <= plv ? 'jade' : ''}>{lvName(d)}</span><br /><span className="dim">{Math.round(Math.hypot(s.x - here.x, s.y - here.y))} 里</span></span>
  </button>;
}
function SiteSheet({ s, here, route, mode, onGo, onClose }: { s: Site; here: Site; route: ReturnType<typeof planRoute>; mode: MoveMode; onGo: () => void; onClose: () => void }) {
  const g = useG(), st = useStore.getState(), p = g.player, k = kindOf(g, s), ss = siteState(g, s.id), ps = psites(g), d = siteDanger(g, s), plv = lvOf(p.realm, p.stage);
  const isHere = s.id === here.id, svcs = siteSvcs(g, s), m = regionMap(g, s.region)!;
  const sectId = s.sect ?? ss.owner, sect = sectId ? g.world.sects[sectId] : undefined;
  const people = npcsAt(g, s.region).length;
  const doSvc = (v: SiteSvc) => {
    switch (v) {
      case 'hub': onClose(); st.setTab('home'); return;
      case 'market': case 'black': case 'beastmarket': case 'library': st.open('market'); return;
      case 'auction': st.open('auction'); return;
      case 'sect': onClose(); st.setTab('sect'); return;
      case 'portal': onClose(); useStore.getState().setTab('world'); return;
      default: act(x => siteAction(x, s.id, v)); onClose();
    }
  };
  return <Sheet title={siteName(g, s)} onClose={onClose}>
    <div className="row wrap gap4 mb"><Tag>{k.name}</Tag><Tag>{SITE_CAT_NAMES[k.cat]}</Tag><Tag tone={d > plv + 4 ? 'bad' : d <= plv ? 'good' : undefined}>危险 {lvName(d)}</Tag><Tag>{TERRAIN_NAMES[m.terrain[s.y * m.w + s.x]]}</Tag>{s.core === 'hub' && <Tag tone="gold">地区中心</Tag>}{s.born && <Tag tone="gold">新生</Tag>}</div>
    <p className="sm mb">{k.desc}</p>
    {ss.note && <KV k="近况" v={`${ss.note}${ss.at !== undefined ? `（${shortDate(ss.at)}）` : ''}`} />}
    {sect && <KV k="所属势力" v={`${sect.name}${sect.alive ? ` · 实力 ${Math.round(sectPower(g, sect))}` : ' · 已覆灭'}`} />}
    {(k.svc.includes('gather') || k.svc.includes('mine') || k.dyn === 'ruin') && <KV k={k.dyn === 'ruin' ? '剩余宝藏' : '资源存量'} v={`${Math.round((ss.res ?? 1) * 100)}%`} />}
    {k.dyn === 'secret' && <KV k="秘境" v={siteOpen(g, s) ? (ss.open ? `开启中，约 ${Math.max(0, Math.ceil((ss.open - g.day) / 30))} 月后关闭` : '入口可见') : '入口闭合'} />}
    {s.core === 'hub' && <KV k="此地修士" v={`${people} 人`} />}
    {!isHere && <KV k="路程" v={route ? `${MOVE_NAMES[mode]} ${shichenStr(route.shichen)}（${route.tiles} 里）` : '无路可通'} />}
    {ps.visited.includes(s.id) ? null : <p className="xs blue">尚未到访，详情要亲自去看过才知道。</p>}
    {isHere ? <>
      <h4 className="mt">可做之事</h4>
      <div className="grid2">{svcs.map(v => <Btn key={v} onClick={() => doSvc(v)}>{v === 'hub' ? '进入城中' : SVC_NAMES[v]}</Btn>)}</div>
      {!svcs.length && <Empty>这里已经什么都没有了。</Empty>}
    </> : <div className="grid2 mt"><Btn kind="pri" disabled={!route || p.activity.kind === 'travel'} onClick={onGo}>前往</Btn><Btn onClick={() => act(x => { const q = psites(x); const i = q.marks.indexOf(s.id); if (i >= 0) q.marks.splice(i, 1); else q.marks.push(s.id); return { ok: true, msg: i >= 0 ? '已取消标记' : '已标记' }; })}>{ps.marks.includes(s.id) ? '取消标记' : '标记'}</Btn></div>}
  </Sheet>;
}

export function RumorsPage() {
  const g = useG(), [tab, setTab] = useState<'open' | 'done'>('open');
  const list = rumorsOf(g).filter(r => (tab === 'open' ? !r.done : !!r.done)).slice().reverse();
  return <Page title="传闻录">
    <Tabs items={[['open', '未证实'], ['done', '已了结']]} value={tab} onChange={setTab} />
    <p className="xs dim" style={{ padding: '0 8px' }}>在客栈、酒楼、茶馆、情报交易所「打听消息」可得传闻。传闻有真有假，也可能早已过时。</p>
    {list.map(r => <Panel key={r.id} title={`${RUMOR_KIND_NAMES[r.kind]} · ${shortDate(r.day)}`} right={<span className="xs">可信 {'●'.repeat(r.cred)}{'○'.repeat(5 - r.cred)}</span>}>
      <p className="sm">{r.text}</p>
      {r.done && <p className="xs mt">{r.done === 'true' ? <span className="jade">已证实</span> : r.done === 'false' ? <span className="red">是假消息</span> : <span className="dim">已过时</span>}</p>}
      {!r.done && (r.site || r.region) && <div className="row gap4 mt">
        {r.site && <Btn sm onClick={() => act(x => ({ ok: true, msg: followRumor(x, r.id) }))}>{r.track ? '已追踪' : '追踪'}</Btn>}
        {r.region && <span className="xs dim">地点：{REGION[r.region]?.name}{r.region === g.player.loc ? '（就在此地）' : ''}</span>}
      </div>}
    </Panel>)}
    {!list.length && <Empty>{tab === 'open' ? '还没有听到什么传闻。去客栈酒楼坐坐吧。' : '暂无。'}</Empty>}
  </Page>;
}

/** 探索进度与世界百科的统计 */
export function ExplorePage() {
  const g = useG(), p = g.player, ps = psites(g), stat = p.stat;
  const regs = REGIONS.filter(r => p.discovered.includes(r.id));
  let totalSites = 0, hiddenFound = 0; for (const r of regs) { const m = regionMap(g, r.id); if (!m) continue; totalSites += m.sites.length; hiddenFound += m.sites.filter(s => s.hidden && ps.seen.includes(s.id)).length; }
  const known = Object.values(g.world.npcs).filter(n => n.known).length + Object.keys(p.rel).length;
  const sects = new Set(regs.map(r => r.sect).filter(Boolean)).size;
  const evSeen = (p as typeof p & { evSeen?: string[] }).evSeen?.length ?? 0;
  const beasts = p.codex.filter(c => c.startsWith('b:') || c.startsWith('beast')).length;
  const legacies = ps.visited.filter(id => { const s = siteById(g, id); return s && kindOf(g, s).tags.includes('legacy'); }).length;
  const rows: [string, string][] = [
    ['已探索地区', `${regs.length} / ${REGIONS.length}`], ['已发现地点', `${ps.seen.length}（到访 ${ps.visited.length}，已探明地区内共 ${totalSites}）`], ['发现隐秘之地', `${hiddenFound}`],
    ['遇见的修士', `${known}`], ['知晓的宗门', `${sects}`], ['经历的事件', `${evSeen} 种 / 共 ${stat.events ?? 0} 次`],
    ['掌握功法', `${Object.keys(p.techs).length} / ${TECHS.length}`], ['妖兽图鉴', `${beasts}`], ['探过的秘境', `${(stat.secrets ?? 0)} 次`], ['到访传承之地', `${legacies}`],
    ['传闻', `${rumorsOf(g).length} 则`], ['事件总数', `${EVENTS.length} 种事件模板`],
  ];
  return <Page title="探索进度">
    <Panel title="游历">{rows.map(([k, v]) => <KV key={k} k={k} v={v} />)}</Panel>
    <Panel title="各地区">{regs.map(r => { const m = regionMap(g, r.id); const n = m ? m.sites.filter(s => ps.visited.includes(s.id)).length : 0; return <KV key={r.id} k={r.name} v={`到访 ${n}/${m?.sites.length ?? 0}`} />; })}</Panel>
    <Panel title="世界史册（近事）">{g.world.history.filter(h => h.major).slice(-12).reverse().map((h, i) => <p key={i} className="xs"><time className="dim">{shortDate(h.day)} </time>{h.text}</p>)}</Panel>
  </Page>;
}
export { SECT };
