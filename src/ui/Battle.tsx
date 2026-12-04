import React, { useState, useEffect, useRef } from 'react';
import { useS } from '../store';
import { Portrait, Beast, Scene, hasAsset, assetUrl } from '../art';

export const TRIB_KEY: Record<string, string> = { 普通雷劫: 'trib_thunder', 五行天劫: 'trib_five', 九重雷劫: 'trib_nine', 心魔劫: 'trib_heart', 混沌雷劫: 'trib_chaos', 古代强者虚影: 'trib_ancient', 少年大帝虚影: 'trib_emperor', 成道天劫: 'trib_dao', 仙道大劫: 'trib_immortal' };
import { LOC_MAP, REALMS, ELEM_COLOR, BEATS } from '../data';
import * as G from '../game';
import { fmt, step, aiPick, usable, Act, Ev, Fighter } from '../combat';
import { sfx } from '../audio';
import { Bar } from './Game';
import { addItem } from '../game';

function Look({ f, size }: { f: Fighter; size: number }) { return f.look.human ? <Portrait seed={f.look.seed} phys={f.look.phys} sex={f.look.sex} size={size} ring={false} /> : <Beast kind={f.look.beast!} elem={f.elem} size={size * 1.15} boss={f.look.boss} />; }

export function BattleTab() {
  const g = useS(s => s.g)!; useS(s => s.v); const battle = useS(s => s.battle); const { act } = useS.getState();
  if (battle) return <BattleView key={battle.B.b.n + battle.B.b.hpMax} />;
  const p = g.p, loc = LOC_MAP[p.loc], list = G.huntList(g), safe = ['city', 'market', 'village'].includes(loc.type);
  return <div className="pad">
    <div className="sec">{loc.n} · 历练</div>
    {safe ? <div className="empty">此地禁止私斗。前往山林、遗迹或禁区方可历练。</div> : <>
      {list.map((e, i) => <div className="panel row" key={i} style={{ marginBottom: 8 }}>
        <Beast kind={e.kind} elem={e.elem} size={64} boss={e.boss} />
        <div className="grow"><h3 className={e.boss ? 'bad' : ''}>{e.n}{e.boss && <span className="chip bad" style={{ marginLeft: 6 }}>首领</span>}</h3><div className="small mute">{REALMS[e.realm].name} · <span style={{ color: ELEM_COLOR[e.elem] }}>{e.elem}</span>{BEATS[p.elem] === e.elem ? ' · 你克制它' : BEATS[e.elem] === p.elem ? ' · 它克制你' : ''}</div><div className="small" style={{ color: e.realm > p.realm + 3 ? '#d0503f' : e.realm < p.realm - 2 ? '#6fcf8f' : '#c9a961' }}>{e.realm > p.realm + 3 ? '凶险万分' : e.realm > p.realm ? '强敌' : e.realm < p.realm - 2 ? '不堪一击' : '势均力敌'}</div></div>
        <button className="btn pri" onClick={() => { sfx('skill'); act(g => { g.fight = { e, ctx: 'hunt' }; (g as any)._hunt = null; g.p.flags = Object.fromEntries(Object.entries(g.p.flags).filter(([k]) => !k.startsWith('hunt_'))); }); }}>挑战</button>
      </div>)}
      <button className="btn dan" style={{ width: '100%' }} onClick={() => act(g => { G.advance(g, 1); g.fight = { e: { ...G.mkEnemy(g, g.p.realm + 2, true), mul: 1.5 }, ctx: 'ordeal', lethal: true }; })}>生死磨炼 <small className="mute">（耗1月，挑战越两阶的强敌，胜则根基+2）</small></button>
    </>}
    <p className="small mute" style={{ marginTop: 12 }}>战斗提示：属性克制伤害×1.25；每高一个大境界伤害+18%；禁忌秘术消耗气血；异象每场一次；手动搭配护盾与身法可以弱胜强。</p>
  </div>;
}

interface Flt { id: number; side: 'a' | 'b'; txt: string; cls: string; dx: number }
function BattleView() {
  const g = useS(s => s.g)!; const battle = useS(s => s.battle)!; const { endBattle, act } = useS.getState(); const B = battle.B;
  const [, re] = useState(0); const [busy, setBusy] = useState(false); const [auto, setAuto] = useState(g.set.auto); const [spd, setSpd] = useState(g.set.speed || 1);
  const [flts, setFlts] = useState<Flt[]>([]); const [anim, setAnim] = useState<{ atk?: string; hit?: string; fx?: { cls: string; c: string; x: string }; shake?: boolean; flash?: boolean }>({});
  const fid = useRef(1), alive = useRef(true), ended = useRef(false);
  useEffect(() => () => { alive.current = false; }, []);
  const play = (evs: Ev[], i = 0) => {
    if (!alive.current) return;
    if (i >= evs.length) { setAnim({}); setBusy(false); re(x => x + 1); if (B.over && !ended.current) { ended.current = true; setTimeout(() => alive.current && endBattle(), 700 / spd); } return; }
    const e = evs[i], tgt = e.who === 'a' ? 'b' : 'a', c = ELEM_COLOR[e.elem || '无'] || '#fff';
    const add = (side: 'a' | 'b', txt: string, cls: string) => { const id = fid.current++; setFlts(f => [...f.slice(-6), { id, side, txt, cls, dx: Math.random() * 40 - 20 }]); setTimeout(() => setFlts(f => f.filter(x => x.id !== id)), 950); };
    if (e.t === 'hit') { sfx(e.crit ? 'crit' : e.elem === '雷' ? 'thunder' : 'hit'); add(tgt, (e.crit ? '暴击 ' : '') + '-' + fmt(e.dmg!), e.crit ? 'crit' : ''); if (e.n !== '普通攻击' && e.kind !== 'dot') add(e.who, e.n, 'info'); setAnim({ atk: e.kind === 'dot' ? undefined : e.who, hit: tgt, fx: { cls: e.kind === 'soul' || e.kind === 'dot' ? 'orb' : 'slash', c, x: tgt === 'b' ? '62%' : '12%' }, shake: g.set.shake && (e.crit || e.dmg! > (tgt === 'a' ? B.a : B.b).hpMax * 0.2), flash: g.set.flash && e.crit }); }
    else if (e.t === 'miss') { sfx('miss'); add(tgt, '闪避', 'miss'); setAnim({ atk: e.who }); }
    else if (e.t === 'heal') { sfx('heal'); add(e.who, '+' + fmt(e.dmg!), 'heal'); setAnim({}); }
    else { sfx('skill'); add(e.who, e.n, 'info'); setAnim(e.kind === 'domain' || e.kind === 'array' ? { fx: { cls: 'dom', c, x: e.who === 'a' ? '25%' : '75%' } } : {}); }
    re(x => x + 1); setTimeout(() => play(evs, i + 1), 420 / spd);
  };
  const doAct = (a: Act) => { if (busy || B.over) return; setBusy(true); play(step(B, a)); };
  useEffect(() => { if (auto && !busy && !B.over) { const t = setTimeout(() => doAct(aiPick(B.a, B.b)), 250 / spd); return () => clearTimeout(t); } }, [auto, busy, B.turn]);
  const heal = g.p.inv.p_heal || 0, loc = LOC_MAP[g.p.loc];
  const F = (side: 'a' | 'b') => { const f = side === 'a' ? B.a : B.b; return <div className={`fighter ${side} ${anim.atk === side ? 'atk' : ''} ${anim.hit === side ? 'hit' : ''}`}>
    {flts.filter(x => x.side === side).map(x => <div key={x.id} className={'flt ' + x.cls} style={{ left: `calc(50% + ${x.dx}px)`, top: 10, transform: 'translateX(-50%)' }}>{x.txt}</div>)}
    <Look f={f} size={92} />
    <div className="nm">{f.n} <span className="small gold">{REALMS[f.realm].name}</span></div>
    <Bar v={f.hp} max={f.hpMax} cls="hp" /><div className="small">{fmt(f.hp)}/{fmt(f.hpMax)}{f.buffs.some(b => b.k === 'shield' && b.v > 0) ? ' 盾' : ''}</div>
    <Bar v={f.mp} max={f.mpMax} cls="mp" />
  </div>; };
  return <>
    <div className={'arena' + (anim.shake ? ' shake' : '')}>
      <Scene type={loc.type} tier={loc.tier} seed={loc.y} />
      {anim.fx && <div className={'fx ' + anim.fx.cls} style={{ ['--c' as any]: anim.fx.c, ['--x' as any]: anim.fx.x }} />}
      {F('a')}{F('b')}
      {anim.flash && <div className="flash" />}
      <div className="tag" style={{ position: 'absolute', left: 10, top: 10, background: 'rgba(5,8,10,.6)', padding: '2px 8px', fontSize: 12 }}>第{B.turn + 1}回合</div>
    </div>
    <div className="pad">
      <div className="row" style={{ marginBottom: 8 }}>
        <button className={'btn sm' + (auto ? ' pri' : '')} onClick={() => { setAuto(!auto); g.set.auto = !auto; }}>{auto ? '自动中' : '自动'}</button>
        {[1, 2, 4].map(n => <button key={n} className={'btn sm' + (spd === n ? ' pri' : '')} onClick={() => { setSpd(n); g.set.speed = n; }}>×{n}</button>)}
        <span className="small mute right">{battle.req.ctx === 'spar' || battle.req.ctx === 'bi' ? '切磋 · 点到为止' : battle.req.lethal ? '生死战' : ''}</span>
      </div>
      <div className="skills">
        <button className="btn" disabled={busy || auto} onClick={() => doAct({ t: 'atk' })}>普通攻击<small>无消耗</small></button>
        {B.a.skills.map(s => <button key={s.id} className="btn" style={{ borderColor: ELEM_COLOR[s.elem] }} disabled={busy || auto || !usable(B.a, s)} onClick={() => doAct({ t: 'skill', id: s.id })}>{s.n}<small>{(B.a.cds[s.id] || 0) > 0 ? `冷却${B.a.cds[s.id]}` : `神力${fmt(s.cost)}`}</small></button>)}
        <button className="btn" disabled={busy || auto} onClick={() => doAct({ t: 'guard' })}>防御<small>减伤55% 回神力</small></button>
        <button className="btn" disabled={busy || auto || heal < 1} onClick={() => { act(g => { addItem(g.p, 'p_heal', -1); }); B.a.hp = Math.min(B.a.hpMax, B.a.hp + B.a.hpMax * 0.5); doAct({ t: 'item' }); }}>回春丹<small>余{heal}</small></button>
        <button className="btn dan" disabled={busy || auto} onClick={() => doAct({ t: 'flee' })}>逃跑<small>看速度与境界</small></button>
      </div>
      <div className="log" style={{ marginTop: 10 }}>{B.log.slice(-6).reverse().map((l, i) => <p key={i}>{l}</p>)}</div>
    </div>
  </>;
}

export function Tribulation() {
  const g = useS(s => s.g)!; const { act, open } = useS.getState(); const p = g.p;
  const [plan] = useState(() => G.tribPlan(g)); const [phase, setPhase] = useState<'prep' | 'run' | 'done'>('prep'); const [i, setI] = useState(0); const s = G.pStats(g);
  const [hp, setHp] = useState(p.hp); const [msg, setMsg] = useState(''); const [res, setRes] = useState<{ grade: string; txt: string } | null>(null); const [fx, setFx] = useState(0); const [, re] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null), bolts = useRef<{ pts: number[][]; life: number; c: string }[]>([]);
  useEffect(() => {
    const c = cv.current; if (!c) return; const x = c.getContext('2d')!; let raf = 0, t = 0;
    const draw = () => { const W = c.width = c.clientWidth, H = c.height = c.clientHeight; t++; if (hasAsset(TRIB_KEY[plan.kind])) x.clearRect(0, 0, W, H); else { const gr = x.createRadialGradient(W / 2, H * 0.2, 10, W / 2, H * 0.2, H); gr.addColorStop(0, plan.kind.includes('心魔') ? '#3a1030' : plan.kind.includes('混沌') ? '#2a2a3a' : '#2a1f55'); gr.addColorStop(1, '#030407'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      for (let k = 0; k < 9; k++) { x.beginPath(); x.fillStyle = `rgba(${20 + k * 4},${18 + k * 3},${40 + k * 6},0.55)`; x.ellipse(W * (0.1 + k * 0.11) + Math.sin(t / 60 + k) * 14, H * (0.1 + (k % 3) * 0.05), W * 0.22, H * 0.07, 0, 0, 7); x.fill(); } }
      bolts.current = bolts.current.filter(b => b.life-- > 0); for (const b of bolts.current) { x.strokeStyle = b.c; x.lineWidth = 1 + b.life / 4; x.shadowColor = b.c; x.shadowBlur = 18; x.beginPath(); b.pts.forEach((q, n) => n ? x.lineTo(q[0] * W, q[1] * H) : x.moveTo(q[0] * W, q[1] * H)); x.stroke(); x.shadowBlur = 0; }
      raf = requestAnimationFrame(draw); };
    draw(); return () => cancelAnimationFrame(raf);
  }, [phase]);
  const bolt = (type: string) => { const c = ({ 雷: '#c9b6ff', 火: '#ff7a4d', 水: '#5fb4e6', 金: '#e8d9a0', 木: '#6fcf8f', 土: '#c9a26b', 混: '#e9e4d4', 影: '#ffd75e', 魂: '#d06bd0' } as any)[type] || '#fff'; for (let k = 0; k < 3; k++) { let xx = 0.3 + Math.random() * 0.4, y = 0.12; const pts = [[xx, y]]; while (y < 0.62) { y += 0.04 + Math.random() * 0.05; xx += (0.5 - xx) * 0.3 + (Math.random() - 0.5) * 0.14; pts.push([xx, y]); } bolts.current.push({ pts, life: 14 + k * 3, c }); } };
  const w = plan.waves[i];
  const choose = (c: string) => {
    if (msg) return; bolt(w.type); sfx('thunder'); setFx(x => x + 1);
    const r = G.tribWave(g, w, c, hp); setHp(r.hp); setMsg(r.txt); re(x => x + 1);
    setTimeout(() => { setMsg(''); if (r.hp <= 0 || i + 1 >= plan.waves.length) { const before = p.realm; const out = act(g => G.finishTrib(g, r.hp / s.hp)); setRes(out); setPhase('done'); sfx(p.realm > before ? 'break' : 'fail'); } else setI(i + 1); }, 1300);
  };
  const start = () => { setPhase('run'); if (plan.array) { addItem(p, 'a_array', -1); bolt(plan.waves[0].type); setMsg('护劫阵盘光华大放，替你挡下了第一道天劫！'); setTimeout(() => { setMsg(''); setI(1); }, 1300); } };
  const total = plan.waves.reduce((a, b) => a + b.dmg, 0);
  return <div className="full" style={hasAsset(TRIB_KEY[plan.kind]) ? { background: `#040608 url(${assetUrl(TRIB_KEY[plan.kind])}) center/cover` } : undefined}>
    <canvas className="trib" ref={cv} />
    {fx > 0 && g.set.flash && <div className="flash" key={fx} />}
    <div className={'grow col' + (fx && g.set.shake ? ' shake' : '')} key={'s' + fx} style={{ position: 'relative', padding: 'calc(env(safe-area-inset-top) + 16px) 16px 16px', justifyContent: 'space-between' }}>
      <div className="center"><h1 style={{ fontSize: 30, letterSpacing: 6, color: '#fff6d8', textShadow: '0 0 20px #9a7bd6' }}>{plan.kind}</h1><div className="small mute">{plan.cfg.d}</div></div>
      <div className="center" style={{ marginTop: 'auto' }}><Portrait seed={p.seed} phys={p.phys} sex={p.sex} size={96} ring={false} /><div style={{ maxWidth: 260, margin: '6px auto' }}><Bar v={hp} max={s.hp} cls="hp" /><div className="small">气血 {fmt(hp)}/{fmt(s.hp)}　神力 {fmt(p.mp)}/{fmt(s.mp)}</div></div></div>
      {phase === 'prep' && <div className="modal" style={{ maxHeight: 'none' }}>
        <h2>渡劫准备 · 冲击{plan.target}</h2>
        <div className="col small">
          <div>天劫共 <b className="gold">{plan.waves.length}</b> 道，总威力约为你气血上限的 <b className={total > s.hp * 1.6 ? 'bad' : 'gold'}>{Math.round(total / s.hp * 100)}%</b>（未计应对减伤）</div>
          <div className={p.loc === 'dt' ? 'good' : 'mute'}>渡劫地点：{LOC_MAP[p.loc].n}{p.loc === 'dt' ? '（伤害-15%）' : '（玄黄大陆「问天渡劫台」可减伤15%）'}</div>
          <div className={p.tribBuff ? 'good' : 'mute'}>渡劫丹：{p.tribBuff ? '已服用（-20%）' : `未服用（持有${p.inv.p_trib || 0}）`} {!p.tribBuff && p.inv.p_trib ? <button className="btn sm" onClick={() => { act(g => G.useItem(g, 'p_trib')); open(null); setTimeout(() => open('trib'), 0); }}>服用</button> : null}</div>
          <div className={plan.array ? 'good' : 'mute'}>护劫阵盘：{plan.array ? '已布置，抵消第一道' : '无'}</div>
          <div className={p.eq.treasure ? 'good' : 'mute'}>本命法宝：{p.eq.treasure ? '可祭出挡劫（-70%）' : '无'}　回春丹：{p.inv.p_heal || 0}</div>
          <div className="mute">气血以当前值入劫。结局依剩余气血判定：完美 / 正常 / 带伤 / 失败。{p.mode === 'hard' ? '硬核模式失败可能陨落。' : ''}</div>
        </div>
        <div className="row" style={{ marginTop: 12 }}><button className="btn grow" onClick={() => open(null)}>再做准备</button><button className="btn pri grow glow" onClick={start}>引动天劫</button></div>
      </div>}
      {phase === 'run' && <div className="modal" style={{ maxHeight: 'none' }}>
        <h2>{w.n}（{i + 1}/{plan.waves.length}）</h2>
        {msg ? <p className="center serif" style={{ minHeight: 96, lineHeight: 1.8 }}>{msg}</p> : <>
          <div className="center small mute" style={{ marginBottom: 8 }}>来袭威力 {fmt(w.dmg)}{w.type === '魂' ? ' · 道心可大幅化解' : ''}</div>
          <div className="grid2">
            <button className="btn actbtn" onClick={() => choose('body')}><span>肉身硬抗</span><small>按防御减伤，或可淬体</small></button>
            <button className="btn actbtn" disabled={p.mp < s.mp * 0.25} onClick={() => choose('mp')}><span>{w.type === '魂' ? '紧守本心' : '神力护体'}</span><small>耗25%神力，伤害减半</small></button>
            <button className="btn actbtn" disabled={!p.eq.treasure} onClick={() => choose('treasure')}><span>法宝挡劫</span><small>伤害-70%，法宝或受损</small></button>
            <button className="btn actbtn" onClick={() => choose('attack')}><span>逆劫而上</span><small>成则-85%且根基+1，败则+25%</small></button>
            <button className="btn actbtn" disabled={!(p.inv.p_heal > 0)} onClick={() => choose('pill')}><span>服丹硬撑</span><small>回50%气血，伤害-20%（余{p.inv.p_heal || 0}）</small></button>
          </div></>}
      </div>}
      {phase === 'done' && res && <div className="modal" style={{ maxHeight: 'none' }}><h2>{res.grade}</h2><p className="center serif" style={{ lineHeight: 1.9 }}>{res.txt}</p><button className="btn pri" style={{ width: '100%' }} onClick={() => open(null)}>收功</button></div>}
    </div>
  </div>;
}
