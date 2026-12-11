// 「修行」主界面：中部像素场景，下方行动栏、修炼进度、修仙助手与日志。
import { useState } from 'react';
import { useStore, act } from './store';
import { useG, Btn, Bar, Sheet, fmt } from './kit';
import { LocalSceneView } from '../render/local/LocalSceneView';
import type { SceneTarget } from '../render/local/scene';
import { REGION, REGION_TYPE_NAMES } from '../data/regions';
import { realmName, REALMS, WORLDS } from '../data/realms';
import { shortDate } from '../core/time';
import { setActivity, explore, gather, restAtInn, arenaFight, bounty, innCost, hasMarket } from '../engine/actions';
import { cultRate, xpNeedOf, daysToFull, xpFull, breakInfo } from '../engine/cultivate';
import { recommend } from '../engine/system';
import { ACTIVITY_NAMES, eta } from '../engine/time';
import { ActionCard, useSysNav, useSys } from './System';
import { regionQi } from '../engine/world';
import { secretsHere, enterSecret } from '../engine/secret';
import { curSite, siteName, siteSvcs, kindOf, regionMap } from '../engine/sites';
import { siteAction, exploreSite, moveToSite } from '../engine/siteplay';
import { envOf, envLabel } from '../engine/env';
import { SVC_NAMES, type SiteSvc } from '../data/sites';

export function Home() {
  const g = useG(), p = g.player, reg = REGION[p.loc], st = useStore.getState(), rev = useStore(s => s.rev);
  const [retreat, setRetreat] = useState(false), [showLog, setShowLog] = useState(false);
  const full = xpFull(p), need = xpNeedOf(p), rate = cultRate(g).total, bi = full ? breakInfo(g) : null;
  const tips = g.settings.advisor && g.settings.sysOn !== false ? recommend(g, 2) : [], [sysNode, onGo] = useSysNav();
  const travel = p.activity.kind === 'travel' ? p.activity : null;
  const site = curSite(g), atHub = !site || site.core === 'hub', svcs = site && !atHub ? siteSvcs(g, site) : [];
  const hubId = regionMap(g, p.loc)?.hub;
  const doSvc = (v: SiteSvc) => {
    if (!site) return;
    switch (v) {
      case 'market': case 'black': case 'beastmarket': case 'library': st.open('market'); return;
      case 'auction': st.open('auction'); return;
      case 'sect': st.setTab('sect'); return;
      case 'portal': st.setTab('world'); return;
      default: act(x => siteAction(x, site.id, v));
    }
  };
  const onInteract = (t: SceneTarget) => {
    switch (t.kind) {
      case 'npc': st.open('npc', t.id); return;
      case 'gather': act(x => gather(x, reg.feats.includes('mine') && !reg.feats.includes('herb'))); return;
      case 'explore': act(x => explore(x)); return;
      case 'cultivate': act(x => setActivity(x, { kind: 'cultivate' })); return;
      case 'sect': case 'building': st.setTab('sect'); return;
      case 'cave': st.open('cave'); return;
      case 'exit': st.setTab('world'); return;
      case 'feat': switch (t.feat) {
        case 'market': case 'black': st.open('market'); return;
        case 'auction': st.open('auction'); return;
        case 'inn': act(x => restAtInn(x)); return;
        case 'arena': act(x => arenaFight(x)); return;
        case 'guild': act(x => bounty(x)); return;
        case 'work': act(x => setActivity(x, { kind: 'work' })); return;
        case 'mine': act(x => gather(x, true)); return;
        case 'herb': act(x => gather(x)); return;
        case 'portal': st.setTab('world'); return;
        case 'ascend': st.open('break'); return;
      }
    }
  };
  const startRetreat = (days: number, label: string) => { setRetreat(false); act(x => setActivity(x, { kind: 'cultivate' })); st.startFF(days, label); };
  return <>
    <div className="scene" style={{ height: '42vh', minHeight: 230 }}>
      <LocalSceneView g={g} rev={rev} onInteract={onInteract} />
      <div style={{ position: 'absolute', left: 6, top: 6, pointerEvents: 'none', textShadow: '1px 1px 0 #000,-1px -1px 0 #000' }}>
        <div className="b">{reg?.name}{site && !atHub ? <span className="gold"> · {siteName(g, site)}</span> : <span className="xs dim"> {REGION_TYPE_NAMES[reg?.type] ?? ''}</span>}</div>
        <div className="xs">{WORLDS[reg?.world ?? 0].name} · 灵气 ×{regionQi(g, p.loc).toFixed(2)} · {shortDate(g.day)}</div>
        <div className="xs dim">{envLabel(envOf(g))}</div>
      </div>
    </div>
    {travel ? <section className="pn"><h3><span>赶路中</span><small>前往 {REGION[travel.to]?.name}</small></h3><Bar v={travel.total - travel.left} max={travel.total} label={`剩余 ${eta(travel.left)}`} color="var(--gold)" /><p className="xs dim mt">路上可能遭遇奇遇或拦路之人。可在顶部调快时间。</p></section> : <>
      <section className="pn">
        <h3><span>{realmName(p.realm, p.stage)}</span><small>{ACTIVITY_NAMES[p.activity.kind]} · 修炼效率 ×{rate.toFixed(2)}</small></h3>
        <Bar v={p.xp} max={need} color={full ? 'var(--gold)' : 'var(--jade)'} label={full ? '修为圆满 · 可以突破' : `${fmt(p.xp)} / ${fmt(need)}（约 ${eta(daysToFull(g))}）`} className={full ? 'pulse' : ''} />
        {p.realm >= 3 && <div className="row sb xs dim mt"><span>瓶颈感悟 {Math.floor(p.insight)}%</span><span>道基 {Math.round(p.foundation)}</span><span>心境 {Math.round(p.mood)}</span><span className={p.demon >= 40 ? 'red' : ''}>心魔 {Math.round(p.demon)}</span></div>}
        <div className="grid3 mt">
          <Btn kind={p.activity.kind === 'cultivate' ? 'jade' : undefined} onClick={() => act(x => setActivity(x, { kind: 'cultivate' }))}>打坐修炼</Btn>
          <Btn onClick={() => setRetreat(true)}>闭关</Btn>
          <Btn kind={full ? 'pri' : undefined} className={full && bi?.can ? 'pulse' : ''} onClick={() => st.open('break')}>突破</Btn>
          <Btn onClick={() => act(x => (site && !atHub ? exploreSite(x, site) : explore(x)))}>探索</Btn>
          {site && !atHub ? <Btn disabled={!svcs.includes('gather') && !svcs.includes('mine')} onClick={() => doSvc(svcs.includes('mine') ? 'mine' : 'gather')}>采集</Btn>
            : <Btn disabled={!reg?.gather?.length} onClick={() => act(x => gather(x))}>采集</Btn>}
          <Btn kind={p.activity.kind === 'heal' ? 'jade' : undefined} onClick={() => act(x => setActivity(x, { kind: 'heal' }))}>静养</Btn>
        </div>
        {site && !atHub ? <div className="row wrap gap4 mt">
          <span className="xs gold" style={{ alignSelf: 'center' }}>{kindOf(g, site).name}：</span>
          {svcs.filter(v => v !== 'explore' && v !== 'gather' && v !== 'mine').map(v => <Btn key={v} sm onClick={() => doSvc(v)}>{SVC_NAMES[v]}</Btn>)}
          {hubId && <Btn sm onClick={() => act(x => moveToSite(x, hubId))}>返回{reg?.name}</Btn>}
          <Btn sm onClick={() => st.setTab('world')}>地区地图</Btn>
        </div> : <div className="row wrap gap4 mt">
          {hasMarket(g) && <Btn sm onClick={() => st.open('market')}>坊市</Btn>}
          {reg?.feats.includes('inn') && <Btn sm onClick={() => act(x => restAtInn(x))}>客栈歇脚（{innCost(g)}灵石）</Btn>}
          {reg?.feats.includes('work') && <Btn sm kind={p.activity.kind === 'work' ? 'jade' : undefined} onClick={() => act(x => setActivity(x, { kind: 'work' }))}>劳作谋生</Btn>}
          {reg?.feats.includes('arena') && <Btn sm onClick={() => act(x => arenaFight(x))}>斗法台</Btn>}
          {reg?.feats.includes('guild') && <Btn sm onClick={() => act(x => bounty(x))}>悬赏</Btn>}
          {reg?.feats.includes('auction') && <Btn sm onClick={() => st.open('auction')}>拍卖会</Btn>}
          {secretsHere(g).map(e => <Btn key={e.id} sm kind="pri" className="pulse" onClick={() => act(x => { const err = enterSecret(x, x.player.loc, Number(e.data?.lv ?? reg.danger), String(e.data?.name ?? e.name), e.id); return { ok: !err, msg: err ?? '' }; })}>进入秘境「{String(e.data?.name ?? e.name)}」</Btn>)}
          <Btn sm onClick={() => st.open('npcs')}>此地人物</Btn>
          <Btn sm onClick={() => st.setTab('world')}>地区地图 · 出行</Btn>
        </div>}
      </section>
    </>}
    {tips.length > 0 && <section className="pn"><h3><span className="sysn">系统 · 推荐</span><small><button type="button" className="gold" onClick={() => useSys.getState().setOpen(true, 'rec')}>TOP 5 ›</button></small></h3>
      {tips.map((a, i) => <ActionCard key={a.id} a={a} i={i} onGo={onGo} compact />)}{sysNode && <div className="systop">{sysNode}</div>}</section>}
    <section className="pn"><h3><span>见闻</span><small><button type="button" className="gold" onClick={() => setShowLog(true)}>更多</button></small></h3>
      <div className="log">{g.log.slice(-6).reverse().map((l, i) => <p key={i} className={l.kind}><time>{shortDate(l.day)}</time>{l.text}</p>)}</div></section>
    {retreat && <Sheet title="闭关" onClose={() => setRetreat(false)}>
      <p className="sm mb">闭关期间时间飞速流逝，遇到需要处理的事会自动停下。当前修炼效率 ×{rate.toFixed(2)}，距圆满约 {eta(daysToFull(g))}。寿元剩余是闭关的硬限制。</p>
      <div className="grid2">
        <Btn disabled={full} onClick={() => startRetreat(Math.min(Math.max(1, Math.ceil(daysToFull(g))), 360 * 200), '闭关至圆满')}>直到修为圆满</Btn>
        <Btn onClick={() => startRetreat(30, '闭关一月')}>一个月</Btn>
        <Btn onClick={() => startRetreat(360, '闭关一年')}>一年</Btn>
        <Btn onClick={() => startRetreat(3600, '闭关十年')}>十年</Btn>
      </div>
      {p.realm >= 4 && REALMS[p.realm] && <p className="xs dim mt">提示：修为圆满后继续闭关不会增长修为，但仍会积累少量感悟。</p>}
    </Sheet>}
    {showLog && <Sheet title="见闻录" onClose={() => setShowLog(false)}><div className="log" style={{ maxHeight: '60vh' }}>{g.log.slice().reverse().map((l, i) => <p key={i} className={l.kind}><time>{shortDate(l.day)}</time>{l.text}</p>)}</div></Sheet>}
  </>;
}
