// 「更多」：功能入口、排行榜、百科、助手、设置与存档、传记。
import { useState } from 'react';
import { useStore, act, doSave } from '../store';
import { useG, Btn, Panel, KV, Tabs, Empty, Page, Tag, useConfirm, fmt, gradeName, Slot } from '../kit';
import { rankings, RANK_BOARD_NAMES, type RankBoard } from '../../engine/world';
import { recommend } from '../../engine/system';
import { ActionCard, useSysNav, useSys } from '../System';
import { REALMS, WORLDS, realmName, lvName } from '../../data/realms';
import { REGION, REGION_TYPE_NAMES } from '../../data/regions';
import { ROOTS, PHYSIQUES, TALENTS, LAWS, PATHS, TRIBS } from '../../data/traits';
import { ITEMS, EQUIPS, BEASTS } from '../../data/items';
import { TECH } from '../../data/techniques';
import { CFG } from '../../data/config';
import { exportSave } from '../../engine/save';
import { getQuality, setQuality, type Quality } from '../../render/canvas';
import { playerPower, ageOfPlayer } from '../../engine/player';
import { dateStr, durStr } from '../../core/time';
import { hasMarket } from '../../engine/actions';
import { Px } from '../kit';
import { MENU_ICON } from '../skin';
import { Assets } from '../../render/assets';
import { VERSION, BUILD_HASH, BUILD_TIME } from '../../version';
import { getPrefs, setPrefs } from '../prefs';

export function MoreTab() {
  const g = useG(), open = useStore(s => s.open);
  const items: [string, string, string, boolean?][] = [
    ['market', '坊市', '买卖灵物、法器、功法', !hasMarket(g)], ['craft', '技艺', '炼丹 · 炼器 · 刻阵 · 制符'], ['cave', '洞府', '聚灵、灵田、仓库、小世界'],
    ['rankings', '天下榜单', '天骄榜、战力榜、宗门榜……'], ['history', '天下大事', '近闻与史册'], ['exploration', '探索进度', '地区、地点、人物、事件的发现记录'], ['rumors', '传闻录', '听来的消息与线索追踪'], ['codex', '百科', '境界、灵根、体质、法则、图鉴'],
    ['advisor', '系统', '行动推荐 TOP 5、问答、成长计划'], ['settings', '设置与存档', '速度、音频、画质、导出存档'],
  ];
  return <>{items.map(([id, n, d, off]) => <button key={id} type="button" className="li" onClick={() => open(id)} style={off ? { opacity: 0.55 } : undefined}>{MENU_ICON[id] && Assets.has(MENU_ICON[id]) && <Px id={MENU_ICON[id]} scale={0.5} />}<div className="grow"><div className="b">{n}</div><div className="xs dim">{off ? '此地没有坊市' : d}</div></div><span className="gold">›</span></button>)}</>;
}
export function RankingsPage() {
  const g = useG(), [board, setBoard] = useState<RankBoard>('power'), [w, setW] = useState(REGION[g.player.loc]?.world ?? 0), open = useStore(s => s.open);
  const list = rankings(g, board, w, 30, playerPower(g));
  return <Page title="天下榜单">
    <div className="tabs">{(Object.keys(RANK_BOARD_NAMES) as RankBoard[]).map(b => <button key={b} type="button" className={board === b ? 'on' : ''} onClick={() => setBoard(b)}>{RANK_BOARD_NAMES[b]}</button>)}</div>
    <div className="tabs">{WORLDS.slice(0, 8).map(x => <button key={x.id} type="button" className={w === x.id ? 'on' : ''} onClick={() => setW(x.id)}>{x.name}</button>)}</div>
    {list.map(e => <button key={e.rank + e.name} type="button" className={`li ${e.isPlayer ? 'on' : ''}`} onClick={() => e.npc !== undefined && open('npc', e.npc)}>
      <b className={e.rank <= 3 ? 'gold' : 'dim'} style={{ width: 24 }}>{e.rank}</b><div className="grow"><div className="b">{e.name}</div><div className="xs dim">{e.sub}</div></div><span className="sm gold">{e.valueText}</span></button>)}
    {!list.length && <Empty>榜上无名</Empty>}
  </Page>;
}
export function AdvisorPage() {
  const g = useG(), list = recommend(g, 5), [node, onGo] = useSysNav();
  return <Page title="系统 · 行动推荐">
    <Panel><p className="xs dim">「系统」依据宿主的实际状态与已知信息实时计算 TOP 5 行动，只提供建议，不替宿主做决定。问答、状态分析、成长计划与系统消息请打开右侧的「系统」面板。</p><Btn sm kind="pri" className="mt" onClick={() => useSys.getState().setOpen(true, 'chat')}>打开系统问答</Btn></Panel>
    <div style={{ padding: '0 8px' }}>{list.map((a, i) => <ActionCard key={a.id} a={a} i={i} onGo={onGo} />)}</div>
    {!list.length && <Empty>一切安好，按自己的道走下去。</Empty>}
    {node && <div className="systop">{node}</div>}
  </Page>;
}
export function CodexPage() {
  const g = useG(), [tab, setTab] = useState<'realm' | 'world' | 'root' | 'phys' | 'law' | 'path' | 'trib' | 'item' | 'beast' | 'region'>('realm');
  const seen = new Set(g.player.codex);
  return <Page title="百科">
    <Tabs items={[['realm', '境界'], ['world', '诸界'], ['region', '地点'], ['root', '灵根'], ['phys', '体质天赋'], ['law', '法则'], ['path', '道途'], ['trib', '天劫'], ['item', '物品图鉴'], ['beast', '妖兽']]} value={tab} onChange={setTab} />
    {tab === 'realm' && REALMS.map(r => <div key={r.id} className={`li ${g.player.realm === r.id ? 'on' : ''}`} style={{ display: 'block' }}><div className="row sb"><span className="b">{r.name}</span><span className="xs dim">寿元 {r.life} 年{r.trib ? ' · 有天劫' : ''}{r.lawReq ? ` · 法则 ${r.lawReq} 层` : ''}</span></div><p className="xs dim">{r.desc}</p></div>)}
    {tab === 'world' && WORLDS.map(w => <div key={w.id} className="li" style={{ display: 'block' }}><div className="row sb"><span className="b">{w.name}</span><span className="xs dim">灵气 ×{w.qi} · 上限{REALMS[w.capRealm]?.name}</span></div><p className="xs dim">{w.desc}</p><p className="xs gold">进入：{w.enterDesc}</p></div>)}
    {tab === 'region' && g.player.discovered.map(id => REGION[id]).filter(Boolean).map(r => <div key={r.id} className="li" style={{ display: 'block' }}><div className="row sb"><span className="b">{r.name}</span><span className="xs dim">{WORLDS[r.world].name} · {REGION_TYPE_NAMES[r.type]} · {lvName(r.danger)}</span></div><p className="xs dim">{r.desc}</p></div>)}
    {tab === 'root' && ROOTS.map(r => <div key={r.id} className="li" style={{ display: 'block' }}><span className="b" style={{ color: r.color }}>{r.name}灵根</span><p className="xs dim">{r.desc}</p></div>)}
    {tab === 'phys' && <>{PHYSIQUES.map(x => <div key={x.id} className="li" style={{ display: 'block' }}><span className="b">{x.name}</span><p className="xs">{x.desc}</p><p className="xs jade">{x.mech}</p><p className="xs red">{x.limit}</p></div>)}{TALENTS.map(x => <div key={x.id} className="li" style={{ display: 'block' }}><span className="b gold">{x.name}</span><p className="xs dim">{x.desc}</p></div>)}</>}
    {tab === 'law' && LAWS.map(x => <div key={x.id} className="li" style={{ display: 'block' }}><span className="b">{x.name}之道</span><p className="xs dim">{x.desc}</p>{x.perks.map((k, i) => <p key={i} className="xs">{[1, 3, 5, 7, 9][i]}层：{k}</p>)}</div>)}
    {tab === 'path' && PATHS.map(x => <div key={x.id} className="li" style={{ display: 'block' }}><span className="b">{x.name}</span><p className="xs dim">{x.desc}</p>{x.perks.map((k, i) => <p key={i} className="xs">{[1, 3, 5, 7, 9][i]}级：{k}</p>)}</div>)}
    {tab === 'trib' && TRIBS.map(x => <div key={x.id} className="li" style={{ display: 'block' }}><span className="b">{x.name}</span> <span className="xs dim">{x.waves} 重</span><p className="xs dim">{x.desc}</p></div>)}
    {tab === 'item' && <><p className="xs dim c">已收录 {ITEMS.filter(i => seen.has(i.id)).length + EQUIPS.filter(e => seen.has(e.id)).length} / {ITEMS.length + EQUIPS.length}</p><div className="grid5" style={{ padding: 8 }}>{[...ITEMS, ...EQUIPS].map(i => seen.has(i.id) ? <Slot key={i.id} item={i.id} /> : <div key={i.id} className="slot" title="未曾得见"><span className="dim">?</span></div>)}</div></>}
    {tab === 'beast' && BEASTS.map(b => <div key={b.id} className="li"><Px id={b.art} /><div className="grow"><span className="b">{b.name}</span><p className="xs dim">{b.desc}</p></div></div>)}
    {void gradeName}{void TECH}
  </Page>;
}
export function SettingsPage() {
  const g = useG(), s = g.settings, [confirm, ask] = useConfirm(), [q, setQ] = useState<Quality>(getQuality());
  const set = (f: () => void) => act(() => { f(); });
  const download = () => { const blob = new Blob([exportSave(g)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `wangu-xiantu-${g.player.name}-${Date.now()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  return <Page title="设置与存档">
    <Panel title="游戏">
      <KV k="模式" v={CFG.mode[g.player.mode].name} />
      <Toggle on={s.sysOn !== false} label="开启「系统」" onChange={v => set(() => { s.sysOn = v; })} />
      <Toggle on={s.advisor} label="修行页显示系统推荐" onChange={v => set(() => { s.advisor = v; })} />
      <Toggle on={s.autoBattle} label="默认自动战斗" onChange={v => set(() => { s.autoBattle = v; })} />
      <Toggle on={s.pauseOnNews} label="重大世界事件时暂停" onChange={v => set(() => { s.pauseOnNews = v; })} />
      <div className="row sb mt"><span className="sm">随机事件频率</span><span className="row gap4">{(['低', '标准', '高'] as const).map((n, i) => <Btn key={n} sm kind={(s.eventFreq ?? 1) === i ? 'pri' : 'ghost'} onClick={() => set(() => { s.eventFreq = i as 0 | 1 | 2; })}>{n}</Btn>)}</span></div>
      {g.player.mode === 'sandbox' && <div className="mt"><div className="row sb sm"><span>沙盒修炼倍率</span><span className="gold">×{g.player.sandMul}</span></div><input type="range" min={1} max={50} value={g.player.sandMul} onChange={e => set(() => { g.player.sandMul = +e.target.value; })} /></div>}
    </Panel>
    <Panel title="音频">
      <Toggle on={s.music} label="背景音乐" onChange={v => set(() => { s.music = v; })} />
      <input type="range" min={0} max={1} step={0.05} value={s.musicVol} onChange={e => set(() => { s.musicVol = +e.target.value; })} />
      <Toggle on={s.sfx} label="音效" onChange={v => set(() => { s.sfx = v; })} />
      <input type="range" min={0} max={1} step={0.05} value={s.sfxVol} onChange={e => set(() => { s.sfxVol = +e.target.value; })} />
    </Panel>
    <Panel title="画质" right="本机设置">
      <Toggle on={getPrefs().reduceFx} label="减少动画特效（天命石碑等）" onChange={v => { setPrefs({ reduceFx: v }); useStore.getState().bump(); }} />
      <div className="grid3">{(['low', 'mid', 'high'] as Quality[]).map(x => <Btn key={x} sm kind={q === x ? 'pri' : 'ghost'} onClick={() => { setQuality(x); setQ(x); }}>{{ low: '流畅', mid: '均衡', high: '精致' }[x]}</Btn>)}</div>
      <p className="xs dim mt">流畅：关闭天气与光影、24 帧；均衡：30 帧；精致：完整粒子与光照。</p>
    </Panel>
    <Panel title="存档" right={`存档 ${g.meta.slot + 1}`}>
      <p className="xs dim mb">每 {CFG.save.autosaveSec} 秒及关键节点自动保存；离开页面时也会保存。离线收益最多结算 {CFG.offline.maxHours} 小时。</p>
      <div className="grid2"><Btn kind="pri" onClick={() => { doSave(); useStore.getState().say('已保存'); }}>立即保存</Btn><Btn onClick={download}>导出存档文件</Btn></div>
      <Btn block className="mt" kind="ghost" onClick={() => ask('保存并返回标题画面？', () => { doSave(); useStore.getState().setGame(null); useStore.getState().setScreen('title'); })}>返回标题</Btn>
    </Panel>
    <Panel title="关于" right={`v${VERSION}`}><KV k="版本" v={`v${VERSION}`} /><KV k="构建" v={`${BUILD_HASH}${BUILD_TIME ? ` · ${BUILD_TIME}` : ''}`} /><p className="xs dim">万古仙途 · 原创像素修仙。全部美术由仓库内脚本程序化生成，音乐音效为实时合成。素材与许可说明见仓库 THIRD_PARTY_ASSETS.md。</p></Panel>
    {confirm}
  </Page>;
}
function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return <button type="button" className="row sb" style={{ width: '100%', padding: '6px 0' }} onClick={() => onChange(!on)}><span>{label}</span><span className={`tag ${on ? 'good' : ''}`}>{on ? '开' : '关'}</span></button>;
}
export function BiographyPage() {
  const g = useG(), p = g.player, st = useStore.getState();
  const life = (g.over?.day ?? g.day) - p.born;
  return <Page title="此生传记" onBack={() => { st.setGame(null); st.setScreen('title'); }}>
    <Panel><div className="lg b c">{p.name}</div><p className="c gold">{realmName(p.realm, p.stage)}</p><p className="c sm dim">{g.over?.cause}</p></Panel>
    <Panel title="生平">
      <KV k="享年" v={`${ageOfPlayer(g)} 岁（${durStr(life)}）`} /><KV k="卒于" v={dateStr(g.over?.day ?? g.day)} /><KV k="出身" v={REGION[p.birthplace]?.name} />
      <KV k="战力" v={fmt(playerPower(g))} /><KV k="功法" v={`${Object.keys(p.techs).length} 部`} /><KV k="灵石" v={fmt(p.lingshi)} />
      {Object.entries(p.stat).slice(0, 12).map(([k, v]) => <KV key={k} k={STAT_NAMES[k] ?? k} v={fmt(v)} />)}
      {p.legacy && <KV k="轮回" v={`第 ${p.legacy.life} 世`} />}
    </Panel>
    <Panel title="大事记">{g.world.history.filter(h => h.text.includes(p.name)).slice(-20).map((h, i) => <p key={i} className="xs">{dateStr(h.day)} {h.text}</p>)}</Panel>
    <div style={{ padding: 8 }}><Btn kind="pri" block onClick={() => { st.setGame(null); st.setScreen('title'); }}>回到标题</Btn></div>
  </Page>;
}
const STAT_NAMES: Record<string, string> = { kills: '击杀', explores: '探索', breakTries: '冲关次数', tribs: '渡劫', tasks: '宗门任务', crafts: '炼制', wins: '胜场', losses: '败场' };
