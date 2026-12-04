import React, { useState, useEffect } from 'react';
import { useS } from '../store';
import { Portrait, Scene, Glyph, hasAsset, assetUrl } from '../art';
import { REALMS, LOC_MAP, ERAS, GROUP_FEAT, ZANG, PATHS, TIERS } from '../data';
import * as G from '../game';
import { fmt } from '../combat';
import { EVT_MAP } from '../events';
import { sfx, bgm } from '../audio';
import { WorldTab, ShopModal, StoneModal } from './World';
import { BattleTab, Tribulation } from './Battle';
import { BagTab, SectTab, PeopleTab, MoreModals } from './Panels';
import { MODE_NAME } from './Title';

const NAV: [string, string, string][] = [['cult', '修炼', 'aux'], ['world', '世界', 'disc'], ['battle', '战斗', 'atk'], ['bag', '行囊', 'gourd'], ['sect', '宗门', 'tower'], ['people', '人物', 'soul']];

export function Bar({ v, max, cls = '' }: { v: number; max: number; cls?: string }) { return <div className={'bar ' + cls + (v >= max ? ' maxed' : '')}><i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }} /></div>; }
export function Modal({ title, children, onClose, wide }: { title?: string; children: React.ReactNode; onClose?: () => void; wide?: boolean }) {
  return <div className="mask" onClick={e => { if (e.target === e.currentTarget && onClose) onClose(); }}><div className="modal" style={wide ? { maxHeight: '94%' } : undefined}>{onClose && <button className="x" aria-label="关闭" onClick={onClose}>×</button>}{title && <h2>{title}</h2>}{children}</div></div>;
}

function Hud() {
  const g = useS(s => s.g)!; useS(s => s.v); const { open } = useS.getState();
  const p = g.p, s = G.pStats(g), nd = G.need(p), life = G.lifeMax(p);
  if (p.mode === 'observer') return <div className="hud"><div className="grow"><h3 className="gold">观天者</h3><div className="small mute">{G.dateStr(g.w.t)} · {ERAS[g.w.era].n} · 在世修士 {g.w.npcs.filter(n => n.alive).length}</div></div><button className="btn sm" onClick={() => open('more')}>更多</button></div>;
  return (
    <div className="hud">
      <div onClick={() => open('me')}><Portrait seed={p.seed} phys={p.phys} sex={p.sex} size={46} /></div>
      <div className="grow">
        <div className="row"><h3>{p.name}</h3>{p.title && <span className="chip gold">{p.title}</span>}<span className="gold serif">{G.realmOf(p).name}</span><button className="btn sm right" onClick={() => open('more')}>更多{g.msgs.length > (p.flags.msgRead || 0) ? ' •' : ''}</button></div>
        <Bar v={p.xp} max={nd} cls="gold" />
        <div className="res"><span>修为 <b>{nd === Infinity ? '圆满' : `${fmt(p.xp)}/${fmt(nd)}`}</b></span><span>寿 <b className={life - p.age < 10 ? 'bad' : ''}>{Math.floor(p.age)}/{fmt(life)}</b></span><span>灵石 <b>{fmt(p.ling)}</b></span><span>源 <b>{fmt(p.inv.yuan || 0)}</b></span>{p.inv.shenyuan ? <span>神源 <b>{p.inv.shenyuan}</b></span> : null}</div>
        <div className="row" style={{ marginTop: 3 }}><div className="grow"><Bar v={p.hp} max={s.hp} cls="hp" /></div><div className="grow"><Bar v={p.mp} max={s.mp} cls="mp" /></div></div>
      </div>
    </div>
  );
}

function CultTab() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open, toast } = useS.getState();
  const p = g.p, r = G.realmOf(p), loc = LOC_MAP[p.loc], rt = G.rate(g), nd = G.need(p), ready = p.xp >= nd && p.realm < REALMS.length - 1, nx = REALMS[p.realm + 1];
  const doBreak = () => {
    const before = p.realm; const res = act(G.tryBreak);
    if (res === 'ok') { sfx('break'); open('bt', { name: G.realmOf(p).name, sub: GROUP_FEAT[G.realmOf(p).group], major: before !== p.realm && G.realmOf(p).major }); }
    else if (res === 'fail') { sfx('fail'); toast('突破失败，修为受损'); }
    else if (res === 'trib') open('trib');
    else if (res === 'blocked') toast(`当世已有大帝【${g.w.emperorName}】，天心印记压制万道。需等待其陨落、黄金大世降临，或将根基磨砺至160以上逆天证道。`);
  };
  const A = (label: string, sub: string, fn: (g: any) => any, s = 'click', dis = false) => <button className="btn actbtn" disabled={dis} onClick={() => { sfx(s); act(fn); }}><span>{label}</span><small>{sub}</small></button>;
  return (
    <>
      <Scene type={loc.type} tier={loc.tier} seed={loc.x}>
        <div className="tag">{loc.n} <span className="small mute">灵气×{loc.aura}</span></div>
        <div className="era">{ERAS[g.w.era].n}{g.w.vision > 0 ? ' · 异象' : ''}</div>
        <div className="hero cult"><Portrait seed={p.seed} phys={p.phys} sex={p.sex} size={104} ring={false} /></div>
        <div className="act">{G.dateStr(g.w.t)} · 每月修为 +{fmt(rt)}{p.injury > 0 ? ` · 负伤(${p.injury}月)` : ''}</div>
      </Scene>
      <div className="pad">
        {ready && <button className="btn pri glow" style={{ width: '100%', marginBottom: 10 }} onClick={doBreak}>{nx.major && nx.trib ? `渡${nx.trib} · 冲击${nx.name}` : `突破至 ${nx.name}（成功率${Math.round(G.breakRate(g) * 100)}%）`}</button>}
        <div className="grid2">
          {A('打坐吐纳', `1月 · 修为+${fmt(rt)}`, g => { G.meditate(g, 1); }, 'click', nd === Infinity)}
          {A('吸收源石', `耗${G.yuanPer(p)}源 · 修为+${fmt(rt * 2.5)}`, G.absorb, 'heal')}
          {A('参悟古经', '1月 · 提升主修功法层数', G.comprehend, 'skill')}
          {A('肉身锤炼', `1月 · 肉身+${r.gi >= 4 ? 2 : 1}（${p.a.body}/${G.attrCap(p)}）`, G.temper, 'hit')}
          {A('神魂观想', `1月 · 神魂+1（${p.a.soul}/${G.attrCap(p)}）`, G.soulTrain, 'skill')}
          {A('参悟异象', g.w.vision > 0 ? '天地异象现世！道韵大增' : '需等待天地异象', G.visionStudy, 'gain', g.w.vision <= 0 || p.flags.vision === g.w.visionId)}
          {r.gi >= 1 && A('开辟苦海', `耗20%修为 · 神力上限+4%（${p.sea}）`, G.expandSea, 'heal')}
          <button className="btn actbtn" onClick={() => open('seclude')}><span>闭关</span><small>长期修炼，世界照常运转</small></button>
        </div>
        <div className="panel small" style={{ marginTop: 10 }}><span className="gold serif">{r.group}境</span> {GROUP_FEAT[r.group]} <span className="mute">根基 {p.found} · 道韵 {Math.round(p.dao)} · 因果 {p.karma}</span></div>
        <div className="sec">修行日志</div>
        <div className="log">{g.log.length ? g.log.slice(-30).reverse().map((l, i) => <p key={i} className={l.k}><time>{G.dateStr(l.t)}</time>{l.s}</p>) : <div className="empty">尚无记录，先从打坐吐纳开始吧。</div>}</div>
      </div>
    </>
  );
}

function Seclude() {
  const g = useS(s => s.g)!; const { act, open } = useS.getState(); const [y, setY] = useState(1); const pv = G.seclusionPreview(g, y);
  return <Modal title="闭关" onClose={() => open(null)}>
    <div className="grid3">{[1, 5, 10, 50, 100].map(n => <button key={n} className={'opt center' + (y === n ? ' on' : '')} onClick={() => setY(n)}>{n}年</button>)}</div>
    <div className="panel col small" style={{ margin: '10px 0' }}>
      <div>预计修为 <b className="gold">+{fmt(pv.xp)}</b>（闭关效率70%，小境界自动突破，大境界需亲自渡劫）</div>
      <div>剩余寿元 {Math.floor(pv.left)}年 → <b className={pv.danger ? 'bad' : 'good'}>{Math.floor(pv.after)}年</b></div>
      <div>心魔风险 每十年约 {Math.round(pv.demon * 300)}%（道心越高越低）</div>
      <div className="mute">闭关期间世界照常运转：故人可能突破、陨落，势力可能兴衰。</div>
      {pv.danger && <div className="bad">警告：出关时寿元将所剩无几，寿尽会被迫出关或坐化。</div>}
    </div>
    <button className="btn pri" style={{ width: '100%' }} onClick={() => { open(null); act(g => { g.report = G.seclude(g, y); }); }}>开始闭关</button>
  </Modal>;
}
function ReportModal() {
  const g = useS(s => s.g)!; const { open, act } = useS.getState(); const r = g.report; if (!r) return null;
  return <Modal title={r.title} onClose={() => { g.report = undefined; open(null); act(() => { }); }}>
    <div className="panel col small"><div>修为增长 <b className="gold">+{fmt(r.xp)}</b>　世界流逝 {r.months >= 12 ? `${r.months / 12}年` : `${r.months}月`}</div><div>剩余寿元 <b>{fmt(Math.floor(r.lifeLeft))}年</b></div>{r.breaks.length > 0 && <div className="good">期间突破：{r.breaks.join(' → ')}</div>}{r.notes.map((n, i) => <div key={i} className="purple">{n}</div>)}</div>
    {r.bonds.length > 0 && <><div className="sec">故人消息</div><div className="log">{r.bonds.map((s, i) => <p key={i} className="evt">{s}</p>)}</div></>}
    <div className="sec">天下大事</div>
    <div className="log">{r.news.length ? r.news.map((c, i) => <p key={i}><time>{c.y + 1}年</time>{c.s}</p>) : <div className="empty">天下太平，无事发生。</div>}</div>
  </Modal>;
}
function EventModal() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act } = useS.getState(); const e = g.evt!; const ev = EVT_MAP[e.id]; const [eff, setEff] = useState<string[] | null>(null);
  return <Modal title={ev.n}>
    <p style={{ lineHeight: 1.8 }}>{G.evtText(g, ev.d)}</p>
    {e.result ? <><div className="panel frame"><p style={{ margin: 0, lineHeight: 1.8 }}>{e.result}</p>{eff && eff.length > 0 && <div className="small gold" style={{ marginTop: 6 }}>{eff.join(' · ')}</div>}</div><button className="btn pri" style={{ width: '100%', marginTop: 10 }} onClick={() => act(g => { g.evt = undefined; })}>继续</button></>
      : <div className="col">{ev.ch.map((c, i) => { const lock = c.req && (g.p.a as any)[c.req[0]] < c.req[1]; return <button key={i} className="btn" disabled={!!lock} onClick={() => { sfx('click'); const r = act(g => G.chooseEvt(g, i)); setEff(r.eff); }}>{c.t}{lock ? `（需${({ wu: '悟性', luck: '气运' } as any)[c.req![0]]}${c.req![1]}）` : ''}</button>; })}</div>}
  </Modal>;
}
function ChoiceModal() {
  const g = useS(s => s.g)!; const { act } = useS.getState();
  if (g.choice === 'zang') return <Modal title="开启神藏"><p className="small mute center">道宫五大神藏，开启顺序由你决定。</p><div className="col">{Object.entries(ZANG).filter(([k]) => !g.p.zang.includes(k)).map(([k, z]) => <button key={k} className="btn" onClick={() => act(g => G.chooseZang(g, k))}>{z.n}　<small className="mute">{z.d}</small></button>)}</div></Modal>;
  return <Modal title="斩道 · 择定大道"><p className="small mute center">此后道韵将化为该大道的神通，且越积越强。一经择定不可更改。</p><div className="col">{PATHS.map(p => <button key={p.id} className="btn actbtn" onClick={() => act(g => G.choosePath(g, p.id))}><span>{p.n} · {p.skill}</span><small>{p.d}</small></button>)}</div></Modal>;
}
function DeathScreen() {
  const g = useS(s => s.g)!; const { go, setGame } = useS.getState(); const p = g.p, hard = p.mode === 'hard';
  return <div className="bt" style={{ background: hasAsset('bg_death') ? `linear-gradient(rgba(4,6,8,.55),rgba(4,6,8,.8)),url(${assetUrl('bg_death')}) center/cover` : 'radial-gradient(circle,#2a1416,#040608 70%)' }}>
    <h1 style={{ textShadow: '0 0 30px #b3261e' }}>道 消</h1>
    <p className="serif" style={{ maxWidth: 300, lineHeight: 1.9 }}>{p.name}，{G.realmOf(p).name}，{g.dead}。<br />享年{Math.floor(p.age)}岁，历{p.wins}战，经{p.evtSeen.length}种奇遇。</p>
    <p className="small mute" style={{ maxWidth: 300 }}>{hard ? '硬核模式：此身已逝，唯成就与图鉴随真灵转世。' : '真灵不灭，可携部分道韵、功法记忆、成就与因果转世重修。'}</p>
    <div className="col" style={{ width: 220 }}>
      <button className="btn pri" onClick={() => { const L = G.legacyOf(g); g.w.t += 240; go({ screen: 'create', md: { slot: g.slot }, legacy: { L, world: g.w, set: g.set, mode: p.mode } }); }}>轮回转世</button>
      <button className="btn" onClick={() => { G.delSlot(g.slot); setGame(null); go({ screen: 'title' }); }}>就此长眠</button>
    </div>
  </div>;
}
function Guide() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act } = useS.getState(); const p = g.p; if (g.set.guide >= 3 || p.mode === 'observer' || p.lives > 1) return null;
  const step = p.realm >= 1 ? 2 : p.xp >= G.need(p) ? 1 : 0;
  const txt = ['点击「打坐吐纳」积累修为。每次行动都会消耗游戏时间，寿元有限，莫要虚度。', '修为已满！点击上方金色按钮突破境界。小境界看成功率，大境界需亲自渡天劫。', '你已踏入仙途。去「世界」游历探索奇遇，在「战斗」中历练，于坊市购置丹药功法。头像可查看属性，「更多」中有功法、天骄榜与大事记。'][step];
  return <div className="guide"><b className="gold serif">引路</b>　{txt}{step === 2 && <button className="btn sm right" style={{ float: 'right', marginTop: 6 }} onClick={() => act(g => { g.set.guide = 3; })}>知道了</button>}</div>;
}
function Observer() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open } = useS.getState(); const [run, setRun] = useState(0);
  useEffect(() => { if (!run) return; const t = setInterval(() => act(g => G.advance(g, 12 * run)), 500); return () => clearInterval(t); }, [run]);
  return <div className="pad">
    <div className="row wrap">{[[0, '暂停'], [1, '1年/跳'], [5, '5年/跳'], [20, '20年/跳']].map(([n, l]) => <button key={n} className={'btn sm' + (run === n ? ' pri' : '')} onClick={() => setRun(n as number)}>{l}</button>)}<button className="btn sm" onClick={() => open('rank')}>天骄榜</button><button className="btn sm" onClick={() => open('chron')}>大事记</button></div>
    <div className="sec">最新大事</div>
    <div className="log">{g.w.chron.slice(-25).reverse().map((c, i) => <p key={i} className={c.k === 'era' ? 'sys' : c.k === 'death' ? 'bad' : ''}><time>{c.y + 1}年</time>{c.s}</p>)}</div>
  </div>;
}

export function GameScreen() {
  const g = useS(s => s.g)!; useS(s => s.v); const tab = useS(s => s.tab), modal = useS(s => s.modal), md = useS(s => s.md), battle = useS(s => s.battle); const { go, open } = useS.getState();
  const obs = g.p.mode === 'observer';
  useEffect(() => { bgm(battle ? (battle.req.e.boss ? 'boss' : 'battle') : modal === 'trib' ? 'trib' : tab === 'world' ? (g.p.tier >= 2 ? 'star' : 'world') : tab === 'sect' ? 'sect' : 'calm'); }, [tab, !!battle, modal]);
  const nav = obs ? NAV.filter(n => ['world', 'people'].includes(n[0])) : NAV;
  return (
    <>
      <Hud />
      <div className="main">
        {tab === 'cult' && (obs ? <Observer /> : <CultTab />)}
        {tab === 'world' && <>{obs && <Observer />}<WorldTab /></>}
        {tab === 'battle' && <BattleTab />}
        {tab === 'bag' && <BagTab />}
        {tab === 'sect' && <SectTab />}
        {tab === 'people' && <PeopleTab />}
      </div>
      <nav className="nav">{nav.map(([id, n, k]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => { sfx('click'); go({ tab: id }); }}><Glyph k={k} />{n}{id === 'battle' && battle && <span className="dot" />}</button>)}</nav>
      {tab === 'cult' && !modal && !g.evt && <Guide />}
      {modal === 'seclude' && <Seclude />}
      {modal === 'report' && <ReportModal />}
      {modal === 'shop' && <ShopModal />}
      {modal === 'stones' && <StoneModal />}
      {modal === 'trib' && <Tribulation />}
      {modal === 'result' && <Modal title={md.fled ? '脱离战斗' : md.win ? '战斗胜利' : '战斗失利'} onClose={() => open(null)}><div className="center mute small">对手：{md.name}</div><div className="col" style={{ margin: '10px 0' }}>{md.out.map((s: string, i: number) => <div key={i} className="panel small">{s}</div>)}</div><button className="btn pri" style={{ width: '100%' }} onClick={() => open(null)}>确定</button></Modal>}
      <MoreModals />
      {g.evt && modal !== 'trib' && (!battle || g.evt.result) && <EventModal />}
      {g.choice && modal !== 'bt' && <ChoiceModal />}
      {modal === 'bt' && <div className="bt" style={hasAsset('bg_break') ? { background: `linear-gradient(rgba(4,6,8,.35),rgba(4,6,8,.7)),url(${assetUrl('bg_break')}) center/cover` } : undefined} onClick={() => open(null)}><div className="rays" /><div className="small gold" style={{ letterSpacing: 6 }}>{md.major ? '大境界突破' : '境界突破'}</div><h1>{md.name}</h1><p className="serif" style={{ maxWidth: 280, lineHeight: 1.8 }}>{md.sub}</p><p className="small mute">点击任意处继续</p></div>}
      {g.dead && <DeathScreen />}
      <span style={{ display: 'none' }}>{MODE_NAME[g.p.mode]}{TIERS.length}</span>
    </>
  );
}
