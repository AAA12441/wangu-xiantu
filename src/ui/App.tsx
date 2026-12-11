// 应用外壳：标题 / 建角 / 游戏主界面（顶部状态、中部内容、底部导航、子页面栈、弹窗队列）。
import { Component, useEffect, useState, type ReactNode } from 'react';
import { useStore, type Tab } from './store';
import { Title } from './Title';
import { Create } from './Create';
import { Hud } from './Hud';
import { Home } from './Home';
import { Prompts } from './Prompts';
import { TABS, PAGES } from './pages/index';
import { Assets } from '../render/assets';
import { preloadCharacters } from '../render/characters';
import { setAudio, bgm } from '../audio/audio';
import { REGION } from '../data/regions';
import { Bar, Btn } from './kit';
import { durStr } from '../core/time';
import { SecretView } from './SecretView';
import { applySkin } from './skin';
import { Px } from '../render/Px';
import { SystemDock } from './System';

const NAV: [Tab, string][] = [['home', '修行'], ['world', '世界'], ['char', '角色'], ['sect', '宗门'], ['more', '更多']];
export function App() {
  const screen = useStore(s => s.screen), toast = useStore(s => s.toast);
  const [ready, setReady] = useState(false);
  useEffect(() => { let on = true; void Promise.all([Assets.load(['cover', 'app_icon']), preloadCharacters(), applySkin()]).catch(() => undefined).then(() => { if (on) setReady(true); }); return () => { on = false; }; }, []);
  return <div className="app">
    {!ready ? <div className="title"><p className="sub" style={{ marginTop: '45vh' }}>载入中……</p></div> : screen === 'title' ? <Title /> : screen === 'create' ? <Create /> : <Guard><Game /></Guard>}
    {toast && <div key={toast.id} className={`toast ${toast.bad ? 'bad' : ''}`}>{toast.text}</div>}
  </div>;
}
function Game() {
  const g = useStore(s => s.g)!, tab = useStore(s => s.tab), pages = useStore(s => s.pages), setTab = useStore(s => s.setTab), ff = useStore(s => s.ff), stopFF = useStore(s => s.stopFF);
  useStore(s => s.rev);
  const s = g.settings, prompt = g.prompts[0], reg = REGION[g.player.loc];
  useEffect(() => { setAudio({ musicOn: s.music, sfxOn: s.sfx, music: s.musicVol, sfx: s.sfxVol }); }, [s.music, s.sfx, s.musicVol, s.sfxVol]);
  const mood = prompt?.t === 'battle' ? (prompt.setup.kind === 'boss' ? 'boss' : 'battle') : prompt?.t === 'trib' ? 'trib' : g.secret ? 'wild' : !reg ? 'calm' : reg.type === 'sect' ? 'sect' : reg.type === 'city' || reg.type === 'town' ? 'city' : reg.world >= 4 ? 'star' : tab === 'world' ? 'world' : g.player.activity.kind === 'cultivate' ? 'calm' : 'wild';
  useEffect(() => { bgm(s.music ? mood : 'none'); }, [mood, s.music]);
  const TabView = tab === 'home' ? Home : TABS[tab];
  const top = pages[pages.length - 1], PageView = top ? PAGES[top.id] : undefined;
  const dot = (t: Tab) => t === 'sect' && !!g.player.sect?.tasks.some(x => x.accepted && (x.progress ?? 0) >= (x.n ?? 1));
  return <>
    <Hud />
    <div className="main">
      {g.secret ? <SecretView /> : <TabView />}
      {ff && <div className="ffbar pn" style={{ margin: 0 }}><div className="row sb mb"><span className="gold b">{ff.label}</span><span className="sm dim">剩余 {durStr(Math.ceil(ff.left))}</span></div><Bar v={ff.total - ff.left} max={ff.total} label=" " color="var(--gold)" /><Btn sm block kind="ghost" className="mt" onClick={stopFF}>中止</Btn></div>}
    </div>
    {!g.secret && <nav className="nav">{NAV.map(([id, name]) => <button key={id} type="button" className={tab === id && !pages.length ? 'on' : ''} onClick={() => setTab(id)}>{Assets.has('ui_nav_' + id) && <Px id={'ui_nav_' + id} scale={0.5} />}{name}{dot(id) && <i className="dot" />}</button>)}</nav>}
    {top && (PageView ? <PageView key={pages.length + top.id} arg={top.arg} /> : null)}
    {prompt && <Prompts key={prompt.pid} p={prompt} />}
    <SystemDock />
  </>;
}

/** 渲染出错时不让整个界面变黑：显示错误并可返回主界面（存档不受影响） */
class Guard extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error('[界面错误]', err); }
  reset = () => { const st = useStore.getState(); st.closeAll(); st.setTab('home'); this.setState({ err: null }); };
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="pn" style={{ margin: 16, marginTop: '30vh' }}><h2 className="gold">界面出了点问题</h2><p className="sm mb">此处显示出错，游戏进度未受影响。可返回修行界面继续。</p><p className="xs dim mb" style={{ wordBreak: 'break-all' }}>{String(this.state.err.message).slice(0, 160)}</p><Btn block kind="pri" onClick={this.reset}>返回修行</Btn></div>;
  }
}
