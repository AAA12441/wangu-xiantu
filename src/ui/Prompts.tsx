// 弹窗队列：存在待处理事项时时间暂停。逐个处理 g.prompts[0]。
import { useMemo, useState } from 'react';
import type { Prompt, FighterSpec } from '../core/types';
import { useStore, act, doSave } from './store';
import { useG, Btn, Dialog, Bar, Px, Tag } from './kit';
import { closePrompt } from '../engine/state';
import { chooseEvent, eventView } from '../engine/events';
import { finishBattle, battleItems } from '../engine/encounter';
import { tribInit, tribOptions, tribWave, tribFinish, type TribRun } from '../engine/cultivate';
import { resolveDeath, type DeathPlan } from '../engine/death';
import { ascendTo } from '../engine/actions';
import { BattleView } from './battle/BattleView';
import { appearanceOfPlayer, appearanceOfNpc } from '../render/characters';
import { TRIB } from '../data/traits';
import { REALMS, WORLDS } from '../data/realms';
import { Assets } from '../render/assets';
import { sfx } from '../audio/audio';
import { faceId } from './Hud';
import { pct } from '../core/fmt';

export function Prompts({ p }: { p: Prompt }) {
  switch (p.t) {
    case 'event': return <EventPrompt p={p} />;
    case 'result': return <ResultPrompt p={p} />;
    case 'battle': return <BattlePrompt p={p} />;
    case 'trib': return <TribPrompt p={p} />;
    case 'breakthrough': return <BreakPrompt p={p} />;
    case 'death': return <DeathPrompt p={p} />;
    case 'ascend': return <AscendPrompt p={p} />;
    case 'offline': return <Dialog title="离线修行"><div className="col gap4 mb">{p.lines.map((l, i) => <p key={i} className="sm">{l}</p>)}</div><Btn kind="pri" block onClick={() => act(g => closePrompt(g, p.pid))}>好</Btn></Dialog>;
  }
}
const close = (pid: number) => act(g => closePrompt(g, pid));
function Lines({ lines }: { lines: string[] }) { return lines.length ? <div className="pn" style={{ margin: '8px 0' }}>{lines.map((l, i) => <p key={i} className="sm">· {l}</p>)}</div> : null; }

function EventPrompt({ p }: { p: Extract<Prompt, { t: 'event' }> }) {
  const g = useG(), v = useMemo(() => eventView(g, p.id, p.ctx), [g, p.id, p.ctx]);
  if (!v) return <Dialog title="……"><p className="mb">（此事已无从追索）</p><Btn block onClick={() => close(p.pid)}>继续</Btn></Dialog>;
  return <Dialog title={v.def.title} art={v.def.art}>
    {v.npc && <div className="row mb"><Px id={faceId(v.npc.sex, v.npc.portrait)} scale={0.5} /><span className="b">{v.npc.name}</span></div>}
    <p className="pre mb" style={{ lineHeight: 1.7 }}>{v.text}</p>
    <div className="col">{v.choices.map(c => <Btn key={c.idx} block onClick={() => { sfx('click'); act(x => chooseEvent(x, p.pid, c.idx)); }} style={{ flexDirection: 'column', alignItems: 'stretch', textAlign: 'left', whiteSpace: 'normal', padding: '8px 12px' }}>
      <span>{c.text}</span>{(c.hint || c.odds !== null) && <span className="xs dim" style={{ fontWeight: 400 }}>{c.hint}{c.odds !== null && `（把握约 ${pct(c.odds)}）`}</span>}</Btn>)}
      {!v.choices.length && <Btn block onClick={() => close(p.pid)}>离开</Btn>}</div>
  </Dialog>;
}
function ResultPrompt({ p }: { p: Extract<Prompt, { t: 'result' }> }) {
  return <Dialog title={p.title} art={p.art}><p className={`pre ${p.tone === 'bad' ? 'red' : ''}`} style={{ lineHeight: 1.7 }}>{p.text}</p><Lines lines={p.lines} /><Btn kind="pri" block onClick={() => close(p.pid)}>继续</Btn></Dialog>;
}
function BattlePrompt({ p }: { p: Extract<Prompt, { t: 'battle' }> }) {
  const g = useG();
  const setup = useMemo(() => {
    const look = (f: FighterSpec): FighterSpec => f.isBeast ? f : { ...f, look: f.isPlayer ? appearanceOfPlayer(g) : f.npc !== undefined && g.world.npcs[f.npc] ? appearanceOfNpc(g.world.npcs[f.npc], g) : f.look };
    return { ...p.setup, allies: p.setup.allies.map(look), enemies: p.setup.enemies.map(look) };
  }, [g, p.setup]);
  const seed = useMemo(() => (g.rng ^ (p.pid * 2654435761)) >>> 0, [g, p.pid]);
  return <div className="mask" style={{ padding: 0, background: '#000' }}>
    <div style={{ position: 'absolute', inset: 0 }}>
      <BattleView setup={setup} seed={seed} auto={g.settings.autoBattle} speed={g.settings.battleSpeed} items={battleItems(g)}
        onSettings={(auto, speed) => { g.settings.autoBattle = auto; g.settings.battleSpeed = speed; }}
        onDone={r => { act(x => finishBattle(x, p.pid, r)); doSave(); }} />
    </div>
  </div>;
}
function TribPrompt({ p }: { p: Extract<Prompt, { t: 'trib' }> }) {
  const g = useG(), d = TRIB[p.trib];
  const [run, setRun] = useState<TribRun>(() => tribInit(g, p.trib, p.toRealm)), [, force] = useState(0), [shake, setShake] = useState(0);
  const opts = tribOptions(g, run);
  const go = (id: Parameters<typeof tribWave>[2]) => { tribWave(g, run, id); sfx(d.elem === 'thunder' || !d.heart ? 'thunder' : 'fail'); setShake(s => s + 1); setRun(run); force(x => x + 1); useStore.getState().bump(); };
  const finish = () => { act(x => { closePrompt(x, p.pid); tribFinish(x, run); }); doSave(); };
  const bg = Assets.has(d.bg) ? `url(${Assets.url(d.bg)})` : undefined;
  return <div className="mask" style={{ backgroundImage: bg, backgroundSize: 'cover', backgroundPosition: 'center', imageRendering: 'pixelated', alignItems: 'flex-end' }}>
    <div key={shake} className={`dlg ${shake ? 'shake' : ''}`} style={{ background: 'rgba(16,19,28,.92)' }}>
      <h2>{d.name}</h2><p className="xs dim c mb">冲击{REALMS[p.toRealm].name} · 第 {Math.min(run.wave + 1, run.waves)} / {run.waves} 重</p>
      <div className="col gap4 mb"><Bar v={run.hp} max={run.hpMax} color="#d9534f" label={`气血 ${Math.round(run.hp)}/${Math.round(run.hpMax)}`} /><Bar v={run.mp} max={run.mpMax} color="#4f8fd9" label={`灵力 ${Math.round(run.mp)}/${Math.round(run.mpMax)}`} /></div>
      <div className="log mb" style={{ maxHeight: 120 }}>{run.log.slice(-5).map((l, i) => <p key={i}>{l}</p>)}</div>
      {run.over ? <Btn kind={run.over === 'ok' ? 'pri' : 'danger'} block onClick={finish}>{run.over === 'ok' ? '劫云散尽' : '……'}</Btn>
        : <div className="grid2">{opts.map(o => <Btn key={o.id} disabled={!o.ok} onClick={() => go(o.id)} style={{ flexDirection: 'column', whiteSpace: 'normal', minHeight: 54 }}><span>{o.name}</span><span className="xs dim" style={{ fontWeight: 400 }}>{o.desc}</span></Btn>)}</div>}
    </div>
  </div>;
}
function BreakPrompt({ p }: { p: Extract<Prompt, { t: 'breakthrough' }> }) {
  useMemo(() => sfx(p.ok ? 'break' : 'fail'), [p.ok]);
  return <Dialog title={p.title} art={p.major ? (p.ok ? 'bg_break' : 'bg_death') : undefined}><p className={`pre ${p.ok ? 'gold' : 'red'}`} style={{ lineHeight: 1.7 }}>{p.text}</p><Lines lines={p.lines} /><Btn kind="pri" block onClick={() => { close(p.pid); doSave(); }}>{p.ok ? '稳固境界' : '收敛心神'}</Btn></Dialog>;
}
function DeathPrompt({ p }: { p: Extract<Prompt, { t: 'death' }> }) {
  const g = useG(); const [plan] = useState<DeathPlan>(() => { sfx('death'); return resolveDeath(g, p.cause); });
  const st = useStore.getState();
  const next = () => {
    if (plan.kind === 'reincarnate') { closePrompt(g, p.pid); g.prompts = []; st.setRebirth(p.cause); st.setScreen('create'); return; }
    act(x => closePrompt(x, p.pid)); doSave();
    if (plan.kind === 'over') { g.prompts = []; st.open('biography'); }
  };
  return <Dialog title={plan.kind === 'saved' ? '死里逃生' : plan.kind === 'revive' ? '鬼门关前' : plan.kind === 'reincarnate' ? '轮回' : '身死道消'} art="bg_death">
    <p className="b mb red">{p.cause}</p><p className="pre" style={{ lineHeight: 1.7 }}>{plan.text}</p>{'lines' in plan && <Lines lines={plan.lines} />}
    <Btn kind="pri" block className="mt" onClick={next}>{plan.kind === 'reincarnate' ? '投入轮回' : plan.kind === 'over' ? '翻阅此生' : '醒来'}</Btn>
  </Dialog>;
}
function AscendPrompt({ p }: { p: Extract<Prompt, { t: 'ascend' }> }) {
  const w = WORLDS[p.toWorld];
  return <Dialog title="飞升" art="bg_break"><p className="pre mb" style={{ lineHeight: 1.7 }}>天门洞开，接引仙光垂落。{w ? `「${w.name}」在光的彼端。${w.desc}` : ''}</p>
    <p className="xs dim mb">飞升后将抵达上界，下界的洞府、宗门仍在，但往返需借助跨界传送阵。</p>
    <div className="grid2"><Btn kind="ghost" onClick={() => close(p.pid)}>暂留此界</Btn><Btn kind="pri" onClick={() => { act(x => { closePrompt(x, p.pid); return ascendTo(x, p.toWorld); }); sfx('break'); doSave(); }}>踏入仙光</Btn></div>
    <Tag tone="gold">此生之路，由此登高</Tag>
  </Dialog>;
}
