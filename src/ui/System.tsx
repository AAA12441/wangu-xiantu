// 「系统」面板：任何页面右侧都有入口；宽屏从右侧滑出，手机竖屏为底部抽屉。
// 五个功能页：行动推荐 / 系统问答 / 状态分析 / 成长计划 / 系统消息，以及系统设置。
// 系统只给建议：重大操作（远行、悬赏、闭关、进入秘境）都需要宿主再次确认，或跳到对应页面由宿主自己决定。
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useStore, act } from './store';
import { useG, Btn, Bar, Tag, useConfirm, Empty } from './kit';
import { recommend, ask, makePlan, analyzePlayer, sysOf, sysSettings, unread, GOALS, CAT_NAMES, QUICK_QUESTIONS, type SysLink, type SysNav, type SysAction } from '../engine/system';
import { setActivity, explore, gather, restAtInn, arenaFight, bounty, travelDays, travelTo } from '../engine/actions';
import { moveToSite } from '../engine/siteplay';
import { daysToFull } from '../engine/cultivate';
import { REGION } from '../data/regions';
import { shortDate } from '../core/time';
import { eta } from '../engine/time';
import { sfx } from '../audio/audio';

type SysTab = 'rec' | 'chat' | 'state' | 'plan' | 'msg' | 'set';
export const useSys = create<{ open: boolean; tab: SysTab; setOpen(o: boolean, tab?: SysTab): void; setTab(t: SysTab): void }>(set => ({
  open: false, tab: 'rec',
  setOpen: (open, tab) => set(s => ({ open, tab: tab ?? s.tab })),
  setTab: tab => set({ tab }),
}));
const wide = () => typeof window !== 'undefined' && window.innerWidth >= 760;

/** 执行系统建议的跳转；带 confirm 的先确认 */
export function useSysNav(): [React.ReactNode, (l: SysLink) => void] {
  const [node, confirm] = useConfirm();
  const go = (nav: SysNav) => {
    const st = useStore.getState(), g = st.g; if (!g) return;
    const close = () => { if (!wide()) useSys.getState().setOpen(false); };
    switch (nav.t) {
      case 'tab': st.setTab(nav.tab); close(); return;
      case 'page': if (nav.page === 'sys:plan') { useSys.getState().setTab('plan'); return; } st.open(nav.page, nav.arg); close(); return;
      case 'rumor': st.open('rumors'); close(); return;
      case 'site': act(x => moveToSite(x, nav.site)); st.setTab('home'); close(); return;
      case 'region': {
        const d = travelDays(g, g.player.loc, nav.region), r = REGION[nav.region];
        if (nav.region === g.player.loc) { st.setTab('world'); close(); return; }
        if (d === null) { st.say('目前无法直接前往该地', true); return; }
        confirm(`前往${r.name}约需 ${eta(d)}，途中可能遭遇奇遇或拦路之人。确定出发？`, () => { act(x => travelTo(x, nav.region)); st.setTab('home'); close(); });
        return;
      }
      case 'act': switch (nav.act) {
        case 'cultivate': act(x => setActivity(x, { kind: 'cultivate' })); st.setTab('home'); close(); return;
        case 'heal': act(x => setActivity(x, { kind: 'heal' })); st.setTab('home'); close(); return;
        case 'work': act(x => setActivity(x, { kind: 'work' })); st.setTab('home'); close(); return;
        case 'retreat': { const days = Math.min(360, Math.max(1, Math.ceil(daysToFull(g)))); confirm(`闭关约 ${eta(days)}（遇事会自动出关）。确定闭关？`, () => { act(x => setActivity(x, { kind: 'cultivate' })); st.startFF(days, '闭关'); st.setTab('home'); close(); }); return; }
        case 'explore': act(x => explore(x)); close(); return;
        case 'gather': act(x => gather(x)); close(); return;
        case 'inn': act(x => restAtInn(x)); close(); return;
        case 'bounty': act(x => bounty(x)); close(); return;
        case 'arena': act(x => arenaFight(x)); close(); return;
      }
    }
  };
  return [node, (l: SysLink) => { sfx('click'); if (l.confirm) confirm(l.confirm, () => go(l.nav)); else go(l.nav); }];
}

function Links(p: { links?: SysLink[]; onGo: (l: SysLink) => void }) {
  if (!p.links?.length) return null;
  return <div className="row wrap gap4 mt">{p.links.map((l, i) => <Btn key={i} sm kind={i === 0 ? 'jade' : undefined} onClick={() => p.onGo(l)}>【{l.label}】</Btn>)}</div>;
}
export function ActionCard(p: { a: SysAction; i: number; onGo: (l: SysLink) => void; compact?: boolean }) {
  const a = p.a;
  return <div className="sysc">
    <div className="row sb"><span className="b"><span className="sysn">TOP {p.i + 1}</span>{a.title}</span><Tag tone="gold">{CAT_NAMES[a.cat]}</Tag></div>
    <Bar v={a.score} max={100} thin color="var(--sys)" label={`推荐指数 ${a.score}/100`} />
    {!p.compact && <p className="xs mt">{a.reason}</p>}
    <div className="row wrap gap4 xs dim mt">
      <span>推荐指数 <b className="sysn">{a.score}</b>/100</span>
      {a.success !== undefined && <span>成功率 <b className={a.success >= 0.6 ? 'jade' : a.success >= 0.3 ? 'gold' : 'red'}>{Math.round(a.success * 100)}%</b></span>}
      <span>风险 <b className={a.risk >= 0.45 ? 'red' : a.risk >= 0.2 ? 'gold' : 'jade'}>{a.riskText}</b></span>
      {a.time && <span>耗时 {a.time}</span>}{a.cost && <span>花费 {a.cost}</span>}
    </div>
    <Links links={p.compact ? a.links.slice(0, 1) : a.links} onGo={p.onGo} />
  </div>;
}

function RecTab(p: { onGo: (l: SysLink) => void }) {
  const g = useG(), list = recommend(g, 5);
  return <div>
    <p className="xs dim mb">【系统·当前推荐行动】依据宿主的境界、资源、寿元、伤势、所在地与已知的世界动态实时计算；推荐指数≠成功率。</p>
    {list.length ? list.map((a, i) => <ActionCard key={a.id} a={a} i={i} onGo={p.onGo} />) : <Empty>系统暂未检测到需要宿主处理的事项。</Empty>}
    {list.length > 0 && list.length < 5 && <p className="xs dim c mt">当前只有 {list.length} 项合理行动，系统不凑数。</p>}
  </div>;
}
function ChatTab(p: { onGo: (l: SysLink) => void }) {
  const g = useG(), s = sysOf(g), [text, setText] = useState(''), box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo(0, 1e9); }, [s.chat.length]);
  const send = (t: string) => { const v = t.trim(); if (!v) return; act(x => { ask(x, v); }); setText(''); };
  const last = s.chat[s.chat.length - 1];
  return <div className="syschat">
    <div className="msgs" ref={box}>
      {!s.chat.length && <p className="xs dim">宿主可以用自己的话提问，例如「怎么赚钱」「筑基丹在哪里获得」「那里危险吗」。系统只依据宿主已知的信息回答。</p>}
      {s.chat.map((c, i) => <div key={i} className={`bub ${c.who}`}><p className="pre">{c.text}</p>{c.who === 'sys' && <Links links={c.links} onGo={p.onGo} />}</div>)}
    </div>
    <div className="row wrap gap4 mb">{(last?.who === 'sys' && last.sug?.length ? last.sug : QUICK_QUESTIONS.slice(0, 4)).map(q => <button key={q} type="button" className="chip" onClick={() => send(q)}>{q}</button>)}</div>
    <form className="row gap4" onSubmit={e => { e.preventDefault(); send(text); }}>
      <input className="grow" value={text} maxLength={120} placeholder="向系统提问……" onChange={e => setText(e.target.value)} aria-label="向系统提问" />
      <Btn kind="pri" sm onClick={() => send(text)}>发送</Btn>
    </form>
  </div>;
}
function StateTab() {
  const g = useG(), P = analyzePlayer(g);
  const L = (t: string, xs: string[], cls: string) => <div className="mt"><p className={`b sm ${cls}`}>{t}</p>{xs.length ? xs.map((x, i) => <p key={i} className="xs">· {x}</p>) : <p className="xs dim">· 暂无</p>}</div>;
  return <div>
    <div className="kv2 sm"><span>境界</span><b>{P.realmText}</b><span>战力</span><b>{Math.round(P.power)}</b><span>修为</span><b>{Math.round(P.xpPct * 100)}%</b><span>修炼效率</span><b>×{P.rate.toFixed(2)}</b><span>寿元</span><b>{Math.floor(P.life)}/{Math.round(P.lifeMax)} 年</b><span>灵石</span><b>{Math.round(P.lingshi)}</b><span>伤势</span><b className={P.injury >= 40 ? 'red' : ''}>{Math.round(P.injury)}</b><span>心魔</span><b className={P.demon >= 50 ? 'red' : ''}>{Math.round(P.demon)}</b></div>
    <Bar v={P.life} max={P.lifeMax} thin color={P.lifeRatio < 0.15 ? 'var(--red)' : 'var(--jade)'} label="寿元" />
    {L('优势', P.strengths, 'jade')}{L('弱点', P.weaknesses, 'gold')}{L('风险', P.risks, 'red')}
    {P.full && <p className="xs mt">突破：{P.bi.can ? `当前成功率约 ${Math.round(P.biPill.chance * 100)}%` : P.bi.blockers.join('；')}</p>}
  </div>;
}
function PlanTab(p: { onGo: (l: SysLink) => void }) {
  const g = useG(), s = sysOf(g), plan = makePlan(g);
  const Step = (x: { label: string; st: typeof plan.short }) => <div className="sysc"><div className="row sb"><span className="b">{x.label}：{x.st.title}</span><span className="xs gold">{Math.round(x.st.progress * 100)}%</span></div><Bar v={x.st.progress} max={1} thin color="var(--sys)" label=" " /><p className="xs dim mt">{x.st.detail}</p>{x.st.need.length > 0 && <p className="xs mt">下一阶段所需：{x.st.need.join('；')}</p>}</div>;
  return <div>
    <p className="xs dim">发展方向（会改变推荐排序）：</p>
    <div className="row wrap gap4 mb">{GOALS.map(x => <button key={x.id} type="button" className={`chip ${s.goal === x.id ? 'on' : ''}`} title={x.desc} onClick={() => act(gg => { sysOf(gg).goal = x.id; })}>{x.name}</button>)}</div>
    <Step label="短期" st={plan.short} /><Step label="中期" st={plan.mid} /><Step label="长期" st={plan.long} />
    <p className="b sm mt">推荐执行顺序（{plan.goalName}）</p>
    {plan.order.map((a, i) => <ActionCard key={a.id} a={a} i={i} onGo={p.onGo} compact />)}
  </div>;
}
function MsgTab(p: { onGo: (l: SysLink) => void }) {
  const g = useG(), s = sysOf(g);
  useEffect(() => { if (s.msgs.some(m => !m.read)) act(x => { for (const m of sysOf(x).msgs) m.read = true; }); }, [s.msgs.length]);
  return <div>{s.msgs.length ? s.msgs.slice().reverse().map(m => <div key={m.id} className={`sysc ${m.lv}`}><div className="row sb xs"><Tag tone={m.lv === 'warn' ? 'bad' : m.lv === 'tip' ? 'gold' : undefined}>{m.lv === 'warn' ? '系统警告' : m.lv === 'tip' ? '系统提示' : '系统消息'}</Tag><span className="dim">{shortDate(m.day)}</span></div><p className="sm mt">{m.text}</p><Links links={m.links} onGo={p.onGo} /></div>) : <Empty>暂无系统消息。</Empty>}</div>;
}
function SetTab() {
  const g = useG(), set = sysSettings(g), s = g.settings, [node, confirm] = useConfirm();
  const T = (on: boolean, label: string, fn: (v: boolean) => void) => <label className="row sb li"><span>{label}</span><input type="checkbox" checked={on} onChange={e => act(() => fn(e.target.checked))} /></label>;
  return <div>
    {T(set.on, '开启系统', v => { s.sysOn = v; })}
    {T(set.notify, '主动提醒', v => { s.sysNotify = v; })}
    {T(set.sound, '提醒提示音', v => { s.sysSound = v; })}
    {T(s.advisor, '修行页显示系统推荐', v => { s.advisor = v; })}
    <div className="li"><span>提醒频率</span><div className="row gap4">{(['少', '标准', '多'] as const).map((n, i) => <button key={n} type="button" className={`chip ${set.freq === i ? 'on' : ''}`} onClick={() => act(() => { s.sysFreq = i as 0 | 1 | 2; })}>{n}</button>)}</div></div>
    <Btn block kind="ghost" className="mt" onClick={() => confirm('清除与系统的全部对话记录？', () => act(x => { const ss = sysOf(x); ss.chat = []; ss.ctx = {}; }))}>清除聊天记录</Btn>
    <Btn block kind="ghost" className="mt" onClick={() => confirm('清除全部系统消息？', () => act(x => { sysOf(x).msgs = []; }))}>清除系统消息</Btn>
    <p className="xs dim mt">系统只分析宿主自身、已发现的地点与人物、公开的天下大事和打听到的传闻，不会泄露尚未发现的秘密；推测会标注【推测】。发展方向可在「成长计划」中调整。</p>
    {node && <div className="systop">{node}</div>}
  </div>;
}

/** 全局入口：右侧折叠标签 + 面板 + 新提醒气泡 */
export function SystemDock() {
  const g = useG(), open = useSys(s => s.open), tab = useSys(s => s.tab), setOpen = useSys(s => s.setOpen), setTab = useSys(s => s.setTab);
  const [node, onGo] = useSysNav(), set = sysSettings(g), s = sysOf(g), n = unread(g);
  const [bubble, setBubble] = useState<{ id: number; text: string; lv: string } | null>(null), lastId = useRef(s.nextMsg);
  useEffect(() => {
    if (s.nextMsg === lastId.current) return; lastId.current = s.nextMsg;
    const m = s.msgs[s.msgs.length - 1]; if (!m || !set.notify || m.lv === 'info') return;
    setBubble({ id: m.id, text: m.text, lv: m.lv }); if (set.sound) sfx(m.lv === 'warn' ? 'deny' : 'bell');
    const t = setTimeout(() => setBubble(b => (b?.id === m.id ? null : b)), 6000); return () => clearTimeout(t);
  }, [s.nextMsg]);
  if (!set.on) return null;
  const T: [SysTab, string][] = [['rec', '推荐'], ['chat', '问答'], ['state', '状态'], ['plan', '计划'], ['msg', n ? `消息·${n}` : '消息'], ['set', '设置']];
  return <>
    {!open && <button type="button" className="sysdock" aria-label="打开系统" onClick={() => { sfx('open'); setOpen(true); }}><span>系</span><span>统</span>{n > 0 && <i className="dot" />}</button>}
    {!open && bubble && <button type="button" className={`sysbub ${bubble.lv}`} onClick={() => { setBubble(null); setOpen(true, 'msg'); }}><b>{bubble.lv === 'warn' ? '【系统警告】' : '【系统提示】'}</b>{bubble.text}</button>}
    {open && <div className="sysmask" onClick={() => setOpen(false)}><aside className="syspanel" onClick={e => e.stopPropagation()} role="dialog" aria-label="系统">
      <header><span className="sysrune">◈</span><h2>系　统</h2><Btn sm kind="ghost" onClick={() => setOpen(false)}>收起</Btn></header>
      <div className="tabs">{T.map(([id, name]) => <button key={id} type="button" className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{name}</button>)}</div>
      <div className="sysbody">
        {tab === 'rec' && <RecTab onGo={onGo} />}{tab === 'chat' && <ChatTab onGo={onGo} />}{tab === 'state' && <StateTab />}
        {tab === 'plan' && <PlanTab onGo={onGo} />}{tab === 'msg' && <MsgTab onGo={onGo} />}{tab === 'set' && <SetTab />}
      </div>
    </aside></div>}
    {node && <div className="systop">{node}</div>}
  </>;
}
