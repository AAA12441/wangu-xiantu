// 战斗界面：战前评估面板 → 像素战斗场景（Canvas）+ 指令栏（DOM）→ 结算。
// 引擎逐个行动推进（battleStep 的 maxActs=1），界面按事件队列顺序回放，回放完才请求下一步，因此不会与引擎状态脱节。
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import type { BattleSetup, DmgElem, FighterSpec, SkillDef, StatusId } from '../../core/types';
import {
  battleStep, canUse, createBattle, dangerLabel, estimateWinRate, fleeChance, isDebuff, skillMpCost, statusName, talkChance,
  type BattleCmd, type BattleEvent, type BattleOutcome, type BattleState,
} from '../../engine/combat';
import { ELEM_COLORS, ELEM_NAMES, elemAdv } from '../../data/traits';
import { lvName } from '../../data/realms';
import { fitCanvas, loop } from '../../render/canvas';
import { Assets } from '../../render/assets';
import { preloadCharacters } from '../../render/characters';
import { BattleScene, type Floater, type SceneHooks } from './scene';
import './battle.css';

export interface BattleItem { id: string; name: string; icon: string; n: number; skill: SkillDef }
export interface BattleViewProps {
  setup: BattleSetup; seed: number; auto: boolean; /** 1 | 2 | 4 */ speed: number;
  items: BattleItem[];
  onSettings?: (auto: boolean, speed: number) => void;
  onDone: (r: BattleOutcome) => void;
}

const PIP: Record<StatusId, string> = {
  burn: '灼', poison: '毒', bleed: '血', freeze: '冰', stun: '晕', slow: '缓', haste: '疾', shield: '盾', weak: '弱',
  vuln: '破', seal: '封', regen: '春', fury: '怒', evade: '闪', reflect: '反', fear: '惧', mark: '标',
};
const PIP_COLOR: Record<StatusId, string> = {
  burn: '#e0624f', poison: '#4f9a5a', bleed: '#b3402f', freeze: '#7fb4ec', stun: '#c9a961', slow: '#4a7ab8', haste: '#7fe0d0', shield: '#f3dc9a', weak: '#70787e',
  vuln: '#b58cff', seal: '#7d6bb3', regen: '#8fd68a', fury: '#ff9a6a', evade: '#c4f4ea', reflect: '#d4dade', fear: '#4a3a6a', mark: '#e0624f',
};
const KIND_NAMES: Record<BattleSetup['kind'], string> = { duel: '斗法', beast: '遭遇妖兽', ambush: '遇袭', arena: '擂台', boss: '首领之战', war: '宗门之战', spar: '切磋', melee: '混战' };
const OUTCOME: Record<BattleOutcome['outcome'], { title: string; sub: string; tone: string }> = {
  win: { title: '胜', sub: '此战告捷', tone: 'good' },
  lose: { title: '败', sub: '力竭倒地', tone: 'bad' },
  flee: { title: '遁', sub: '全身而退', tone: 'info' },
  talk: { title: '和', sub: '罢手言和', tone: 'info' },
  yield: { title: '退', sub: '认输离场', tone: 'info' },
};
const fmtN = (n: number) => (n >= 1e8 ? (n / 1e8).toFixed(1) + '亿' : n >= 1e4 ? (n / 1e4).toFixed(1) + '万' : String(Math.round(n)));
const pct = (x: number) => Math.round(x * 100) + '%';

/** 像素警示标记（不用 Emoji）：三角 + 感叹号 */
function PixelWarn({ size = 22 }: { size?: number }) {
  const rows = ['.....#.....', '....###....', '....#o#....', '...##o##...', '...##o##...', '..###o###..', '..###o###..', '.#########.', '.####o####.', '###########'];
  const cells: { x: number; y: number; c: string }[] = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') cells.push({ x, y, c: ch === '#' ? '#ffd75a' : '#24080c' }); }));
  return (
    <svg className="bv-warn" width={size} height={Math.round(size * 10 / 11)} viewBox="0 0 11 10" shapeRendering="crispEdges" aria-hidden="true">
      {cells.map((c, k) => <rect key={k} x={c.x} y={c.y} width={1} height={1} fill={c.c} />)}
    </svg>
  );
}

interface Runtime {
  b: BattleState; scene: BattleScene; queue: BattleEvent[]; nextAt: number; ended: boolean; awaiting: boolean; pending?: BattleCmd;
}
interface Targeting { cmd: BattleCmd; list: number[]; pick: number; label: string }
interface Flash { id: number; kind: 'cancel' | 'phase' | 'talk' | 'info'; text: string }

export function BattleView(props: BattleViewProps) {
  const { setup, seed, items, onDone, onSettings } = props;
  const [auto, setAuto] = useState(!!props.auto);
  const [speed, setSpeed] = useState([1, 2, 4].includes(props.speed) ? props.speed : 1);
  const [stage, setStage] = useState<'pre' | 'fight' | 'result'>('pre');
  const [awaiting, setAwaiting] = useState(false);
  const [menu, setMenu] = useState<'main' | 'items'>('main');
  const [targeting, setTargeting] = useState<Targeting | null>(null);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [caption, setCaption] = useState<{ id: number; text: string; color?: string } | null>(null);
  const [tele, setTele] = useState<{ who: number; name: string } | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [geom, setGeom] = useState({ w: 195, h: 290, scale: 2 });
  const [usedItems, setUsedItems] = useState<Record<string, number>>({});
  const [, bump] = useReducer((x: number) => x + 1, 0);

  const autoRef = useRef(auto), speedRef = useRef(speed), stageRef = useRef(stage);
  autoRef.current = auto; speedRef.current = speed; stageRef.current = stage;
  const uid = useRef(1), doneRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null), cvRef = useRef<HTMLCanvasElement>(null);

  // 场景 → DOM 的回调（通过 ref 保持最新，避免重建场景）
  const hooks = useRef<SceneHooks>({
    changed: () => bump(),
    floater: f => setFloaters(list => [...list.slice(-17), { ...f, id: uid.current++, dx: ((uid.current * 37) % 21) - 10 }]),
    caption: (text, color) => setCaption({ id: uid.current++, text, color }),
    banner: (kind, text, who) => {
      if (kind === 'telegraph') setTele({ who: who ?? -1, name: text });
      else setFlash({ id: uid.current++, kind, text });
    },
    clearTelegraph: who => setTele(t => (t && t.who === who ? null : t)),
  });

  const rtRef = useRef<Runtime | null>(null);
  const rtKey = useRef('');
  const key = `${setup.id}:${seed}:${setup.allies.length}:${setup.enemies.length}`;
  if (!rtRef.current || rtKey.current !== key) {
    const b = createBattle(setup, seed);
    rtRef.current = { b, scene: new BattleScene(setup, b, hooks.current), queue: [], nextAt: 0, ended: false, awaiting: false };
    rtKey.current = key;
  }
  const rt = rtRef.current;
  const { b, scene } = rt;

  // 战前评估
  const pre = useMemo(() => {
    const wr = estimateWinRate(setup, seed, 30);
    const sum = (fs: FighterSpec[], k: 'hp' | 'atk' | 'def' | 'spd') => fs.reduce((s, f) => s + (k === 'hp' ? f.hpNow ?? f.stats.hp : f.stats[k]), 0);
    const avg = (fs: FighterSpec[], k: 'spd') => sum(fs, k) / Math.max(1, fs.length);
    const rows = [
      { label: '生命', a: sum(setup.allies, 'hp'), e: sum(setup.enemies, 'hp') },
      { label: '攻击', a: sum(setup.allies, 'atk'), e: sum(setup.enemies, 'atk') },
      { label: '防御', a: sum(setup.allies, 'def'), e: sum(setup.enemies, 'def') },
      { label: '速度', a: avg(setup.allies, 'spd'), e: avg(setup.enemies, 'spd') },
    ];
    const me = setup.allies.find(f => f.isPlayer) ?? setup.allies[0];
    const matchup = setup.enemies.map(e => {
      const out = me?.elem ? elemAdv(me.elem, e.elem) : 0, inc = e.elem ? elemAdv(e.elem, me?.elem) : 0;
      return { name: e.name, elem: e.elem, out, inc };
    });
    return { wr, danger: dangerLabel(wr), rows, me, matchup };
  }, [setup, seed]);

  // 画布尺寸
  useEffect(() => {
    const wrap = wrapRef.current, cv = cvRef.current;
    if (!wrap || !cv) return;
    const fit = () => {
      const r = wrap.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      const g = fitCanvas(cv, r.width, r.height, 240);
      scene.layout(g.w, g.h);
      setGeom(g);
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(wrap);
    window.addEventListener('resize', fit);
    return () => { ro?.disconnect(); window.removeEventListener('resize', fit); };
  }, [scene]);

  // 预加载本场用到的素材（失败也无妨，场景有剪影兜底）
  useEffect(() => {
    const ids = new Set<string>([setup.bg, 'fx_hit', 'fx_crit', 'fx_shield', 'fx_levelup']);
    for (const f of [...setup.allies, ...setup.enemies]) {
      if (f.isBeast && f.art) ids.add(f.art);
      for (const s of f.skills) ids.add('fx_' + s.skill.fx);
    }
    for (const it of items) ids.add('fx_' + it.skill.fx);
    void Assets.load([...ids].filter(id => Assets.has(id)));
    if ([...setup.allies, ...setup.enemies].some(f => !f.isBeast && f.look)) void preloadCharacters().catch(() => undefined);
  }, [setup, items]);

  // 主循环：推进场景时间 → 回放事件 → 绘制
  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const push = (ev: BattleEvent[]) => { rt.queue.push(...ev); };
    const tick = () => {
      if (stageRef.current !== 'fight') return;
      if (rt.queue.length) {
        if (scene.time < rt.nextAt) return;
        const e = rt.queue.shift()!;
        rt.nextAt = scene.time + scene.play(e, rt.queue[0]);
        if (e.t === 'end') rt.ended = true;
        return;
      }
      if (scene.time < rt.nextAt) return;
      if (rt.ended) { stageRef.current = 'result'; setStage('result'); return; }
      if (b.over) return;
      const useAuto = autoRef.current && !rt.pending;
      if (b.waiting !== undefined && !useAuto) {
        if (rt.pending) { const cmd = rt.pending; rt.pending = undefined; push(battleStep(b, cmd, false, 1)); return; }
        if (!rt.awaiting) { rt.awaiting = true; scene.actor = b.waiting; setAwaiting(true); setMenu('main'); }
        return;
      }
      if (rt.awaiting) { rt.awaiting = false; setAwaiting(false); }
      push(battleStep(b, undefined, useAuto, 1));
    };
    const stop = loop(dt => {
      scene.update(dt * 1000 * speedRef.current);
      tick();
      const ctx = cv.getContext('2d');
      if (ctx) scene.draw(ctx);
    });
    return stop;
  }, [rt, b, scene]);

  // ───────────── 指令 ─────────────
  const send = useCallback((cmd: BattleCmd) => {
    if (!rt.awaiting || b.over || b.waiting === undefined) return;
    rt.awaiting = false; setAwaiting(false); setTargeting(null); setMenu('main');
    scene.targetable = []; scene.picked = -1;
    if (cmd.type === 'item' && cmd.item) { const id = cmd.item.id; setUsedItems(u => ({ ...u, [id]: (u[id] ?? 0) + 1 })); }
    rt.queue.push(...battleStep(b, cmd, false, 1));
  }, [rt, b, scene]);

  /** 选择了某个动作：需要选目标时进入选目标状态，否则直接执行 */
  const choose = useCallback((cmd: BattleCmd, sk: SkillDef, label: string) => {
    const me = b.waiting !== undefined ? b.fighters[b.waiting] : undefined;
    if (!me) return;
    const off = sk.kind === 'dmg' || sk.kind === 'debuff';
    const single = sk.target === 'one' || sk.target === 'ally';
    const pool = b.fighters.filter(f => f.alive && (off ? f.side !== me.side : f.side === me.side));
    if (!single || sk.target === 'self' || pool.length <= 1) { send(cmd); return; }
    // 再点一次同一个按钮 = 使用默认目标
    if (targeting && targeting.label === label) { send({ ...targeting.cmd, target: targeting.pick }); return; }
    const def = pool.reduce((m, f) => (f.hp / f.maxHp < m.hp / m.maxHp ? f : m)).i;
    scene.targetable = pool.map(f => f.i); scene.picked = def;
    setTargeting({ cmd, list: scene.targetable, pick: def, label });
  }, [b, scene, send, targeting]);

  const cancelTarget = useCallback(() => { scene.targetable = []; scene.picked = -1; setTargeting(null); }, [scene]);

  const onScenePointer = useCallback((e: RPointerEvent<HTMLDivElement>) => {
    if (!targeting) return;
    const r = e.currentTarget.getBoundingClientRect();
    const i = scene.pick((e.clientX - r.left) / geom.scale, (e.clientY - r.top) / geom.scale);
    if (i >= 0) send({ ...targeting.cmd, target: i });
  }, [targeting, scene, geom.scale, send]);

  const toggleAuto = () => { const v = !auto; setAuto(v); autoRef.current = v; if (v) cancelTarget(); onSettings?.(v, speed); };
  const cycleSpeed = () => { const v = speed === 1 ? 2 : speed === 2 ? 4 : 1; setSpeed(v); speedRef.current = v; onSettings?.(auto, v); };
  const start = (cmd?: BattleCmd) => { rt.pending = cmd; stageRef.current = 'fight'; setStage('fight'); };
  const finish = () => { if (doneRef.current || !b.over) return; doneRef.current = true; onDone(b.over); };

  // ───────────── 渲染 ─────────────
  const me = b.waiting !== undefined ? b.fighters[b.waiting] : undefined;
  const S = geom.scale;
  const rootStyle = { '--spd': speed } as CSSProperties;
  const showCmd = stage === 'fight' && awaiting && !auto && !!me;
  const teleGauge = tele && tele.who >= 0 ? scene.disp[tele.who]?.gauge ?? 0 : 0;

  return (
    <div className="bv" style={rootStyle}>
      {/* 行动条 */}
      <div className="bv-top">
        <div className="bv-title"><b>{setup.title}</b><span>{KIND_NAMES[setup.kind]}{setup.terrain ? ` · ${setup.terrain.name}` : ''}</span></div>
        <div className="bv-gauge" aria-label="行动顺序">
          <i className="bv-gauge-end" />
          {scene.disp.map((d, i) => d.alive && (
            <span key={i} className={`bv-chip s${scene.views[i].side}${scene.actor === i ? ' on' : ''}${scene.views[i].spec.boss ? ' boss' : ''}`}
              style={{ left: `calc(${Math.min(100, d.gauge)}% - ${Math.min(100, d.gauge) * 0.2}px)` }}>{[...scene.views[i].spec.name][0]}</span>
          ))}
        </div>
        <div className="bv-toggles">
          <button type="button" className={'bv-tog' + (auto ? ' on' : '')} onClick={toggleAuto} aria-pressed={auto}>自动</button>
          <button type="button" className="bv-tog" onClick={cycleSpeed} aria-label="战斗速度">×{speed}</button>
        </div>
      </div>

      {/* 场景 */}
      <div className="bv-scene" ref={wrapRef}>
        <canvas ref={cvRef} className="bv-canvas" />
        <div className={'bv-overlay' + (targeting ? ' targeting' : '')} style={{ width: geom.w * S, height: geom.h * S }} onPointerDown={onScenePointer}>
          {stage !== 'pre' && scene.views.map(v => {
            const d = scene.disp[v.i];
            if (!d.alive || v.gone) return null;
            const hd = scene.head(v.i);
            const sts = (Object.keys(d.statuses) as StatusId[]).filter(k => d.statuses[k] !== undefined);
            return (
              <div key={v.i} className={`bv-hud s${v.side}${v.spec.boss ? ' boss' : ''}`} style={{ left: hd.x * S, top: Math.max(30, hd.y * S) }}>
                <div className="bv-hud-name">{v.spec.name}</div>
                <div className="bv-bar hp"><i style={{ width: pct(d.hp / d.maxHp) }} />{d.sh > 0 && <u style={{ width: pct(Math.min(1, d.sh / d.maxHp)) }} />}</div>
                {d.maxMp > 0 && <div className="bv-bar mp"><i style={{ width: pct(d.mp / d.maxMp) }} /></div>}
                {(sts.length > 0 || d.defending) && (
                  <div className="bv-pips">
                    {d.defending && <span className="bv-pip" style={{ background: '#c9a961' }} title="防御">防</span>}
                    {sts.map(k => <span key={k} className={'bv-pip' + (isDebuff(k) ? ' bad' : '')} style={{ background: PIP_COLOR[k] }} title={statusName(k)}>{PIP[k]}</span>)}
                  </div>
                )}
              </div>
            );
          })}
          {floaters.map(f => {
            const c = scene.center(f.who);
            return (
              <span key={f.id} className={'bv-float ' + f.cls} style={{ left: c.x * S + f.dx, top: (c.y - 14) * S + ((f.id * 13) % 22) }}
                onAnimationEnd={() => setFloaters(list => list.filter(x => x.id !== f.id))}>{f.text}</span>
            );
          })}
          {stage === 'fight' && caption && <div key={caption.id} className="bv-caption" style={{ borderColor: caption.color ?? '#c9a961' }}>{caption.text}</div>}
          {stage === 'fight' && tele && (
            <div className="bv-tele" role="alert">
              <PixelWarn />
              <div className="bv-tele-body">
                <b>{scene.views[tele.who]?.spec.name ?? ''} 蓄力「{tele.name}」</b>
                <span>下次行动释放 · 防御或击晕可化解</span>
                <div className="bv-tele-bar"><i style={{ width: pct(teleGauge / 100) }} /></div>
              </div>
              <em>{teleGauge >= 70 ? '将至' : '1 回合'}</em>
            </div>
          )}
          {stage === 'fight' && flash && <div key={flash.id} className={'bv-flash ' + flash.kind} onAnimationEnd={() => setFlash(f => (f && f.id === flash.id ? null : f))}>{flash.text}</div>}
          {targeting && <div className="bv-hint">点选目标 · 再点一次「{targeting.label}」使用默认目标</div>}
        </div>

        {/* 战前评估 */}
        {stage === 'pre' && (
          <div className="bv-pre">
            <div className="bv-panel">
              <h2>{setup.title}</h2>
              <div className="bv-vs">
                <SideList fs={setup.allies} side={0} />
                <div className="bv-vs-mid">对</div>
                <SideList fs={setup.enemies} side={1} />
              </div>
              <div className="bv-cmp">
                {pre.rows.map(r => {
                  const t = r.a + r.e > 0 ? r.a / (r.a + r.e) : 0.5;
                  return (
                    <div key={r.label} className="bv-cmp-row">
                      <span className="n a">{fmtN(r.a)}</span>
                      <div className="bv-cmp-bar"><i style={{ width: pct(t) }} /><b>{r.label}</b></div>
                      <span className="n e">{fmtN(r.e)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="bv-match">
                {pre.matchup.map((m, k) => (
                  <div key={k}>
                    <span style={{ color: ELEM_COLORS[pre.me?.elem ?? 'phys'] }}>{ELEM_NAMES[pre.me?.elem ?? 'phys']}</span>
                    <em className={m.out > 0 ? 'good' : m.out < 0 || m.inc > 0 ? 'bad' : ''}>{m.out > 0 ? '克制' : m.out < 0 ? '受制于' : m.inc > 0 ? '被克于' : '对'}</em>
                    <span style={{ color: ELEM_COLORS[m.elem ?? 'phys'] }}>{ELEM_NAMES[m.elem ?? 'phys']}</span>
                    <small>{m.name}</small>
                  </div>
                ))}
                {setup.terrain?.elem && <div><small>地利</small><span style={{ color: ELEM_COLORS[setup.terrain.elem] }}>{setup.terrain.name}</span><em>{ELEM_NAMES[setup.terrain.elem]}系 +{pct(setup.terrain.pct ?? 0)}</em></div>}
              </div>
              <div className={'bv-odds ' + pre.danger.tone}>
                <span>预估胜算</span><b>{pct(pre.wr)}</b><em>{pre.danger.text}</em>
              </div>
              <div className="bv-pre-btns">
                <button type="button" className="bv-btn primary" onClick={() => start()}>开战</button>
                {setup.canFlee && <button type="button" className="bv-btn" onClick={() => start({ type: 'flee' })}>逃跑<small>{pct(fleeChance(b))}</small></button>}
                {setup.canTalk && <button type="button" className="bv-btn" onClick={() => start({ type: 'talk' })}>谈判<small>{pct(talkChance(b, 'talk'))}</small></button>}
                {setup.canTalk && <button type="button" className="bv-btn" onClick={() => start({ type: 'yield' })}>求饶<small>{pct(talkChance(b, 'yield'))}</small></button>}
              </div>
            </div>
          </div>
        )}

        {/* 结算 */}
        {stage === 'result' && b.over && (
          <div className="bv-pre">
            <div className={'bv-panel result ' + OUTCOME[b.over.outcome].tone}>
              <div className="bv-seal">{OUTCOME[b.over.outcome].title}</div>
              <h2>{OUTCOME[b.over.outcome].sub}</h2>
              <ul className="bv-sum">
                <li><span>历时</span><b>{b.over.turns} 个行动</b></li>
                <li><span>剩余生命</span><b>{fmtN(b.over.hpLeft)}</b></li>
                <li><span>剩余灵力</span><b>{fmtN(b.over.mpLeft)}</b></li>
                {b.over.killed.length > 0 && <li><span>斩杀修士</span><b>{b.over.killed.length} 人</b></li>}
                {Object.keys(b.over.used).length > 0 && <li><span>消耗道具</span><b>{Object.entries(b.over.used).map(([id, n]) => `${items.find(i => i.id === id)?.name ?? id}×${n}`).join('、')}</b></li>}
                {b.over.lifeCost > 0 && <li className="bad"><span>禁术折寿</span><b>{b.over.lifeCost} 年</b></li>}
              </ul>
              <button type="button" className="bv-btn primary" onClick={finish}>继续</button>
            </div>
          </div>
        )}
      </div>

      {/* 指令栏 */}
      <div className="bv-cmd">
        {stage === 'fight' && !showCmd && (
          <div className="bv-wait">{auto ? '自动战斗中…' : b.over ? '战斗结束' : '对方行动中…'}</div>
        )}
        {stage !== 'fight' && <div className="bv-wait">{stage === 'pre' ? '审时度势，再作决断' : '尘埃落定'}</div>}
        {showCmd && me && menu === 'main' && (
          <>
            <div className="bv-skills">
              {me.spec.skills.map((s, k) => {
                const ok = canUse(me, k), cd = me.cds[k], cost = skillMpCost(me, k);
                const label = s.name, sel = targeting?.label === label;
                const sealed = me.statuses.some(x => x.id === 'seal');
                return (
                  <button type="button" key={s.id + k} className={'bv-skill' + (sel ? ' sel' : '')} disabled={!ok}
                    style={{ '--elem': ELEM_COLORS[s.skill.elem] } as CSSProperties}
                    onClick={() => choose({ type: 'skill', skill: k }, s.skill, label)}>
                    <b>{s.name}</b>
                    <span className="meta">
                      <i className="el">{ELEM_NAMES[s.skill.elem]}</i>
                      <i className={'mp' + (me.mp < cost ? ' lack' : '')}>灵 {fmtN(cost)}</i>
                      {(s.skill.hpCost ?? 0) > 0 && <i className="hpc">血 {pct(s.skill.hpCost ?? 0)}</i>}
                      {(s.skill.lifeCost ?? 0) > 0 && <i className="hpc">寿 {s.skill.lifeCost}</i>}
                    </span>
                    {cd > 0 && <span className="cd">{cd}</span>}
                    {cd <= 0 && sealed && <span className="cd">封</span>}
                  </button>
                );
              })}
            </div>
            <div className="bv-acts">
              <button type="button" className={'bv-btn' + (targeting?.label === '普攻' ? ' sel' : '')}
                onClick={() => choose({ type: 'attack' }, { power: 1, mp: 0, cd: 0, target: me.spec.traits?.includes('aoe_basic') ? 'all' : 'one', kind: 'dmg', elem: 'phys', fx: 'slash' }, '普攻')}>普攻</button>
              <button type="button" className="bv-btn" onClick={() => send({ type: 'defend' })}>防御</button>
              <button type="button" className="bv-btn" disabled={!items.some(i => i.n - (usedItems[i.id] ?? 0) > 0)} onClick={() => { cancelTarget(); setMenu('items'); }}>道具</button>
              <button type="button" className="bv-btn" disabled={!setup.canFlee} onClick={() => send({ type: 'flee' })}>逃跑</button>
              {targeting && <button type="button" className="bv-btn ghost" onClick={cancelTarget}>取消</button>}
            </div>
          </>
        )}
        {showCmd && me && menu === 'items' && (
          <>
            <div className="bv-skills items">
              {items.filter(i => i.n - (usedItems[i.id] ?? 0) > 0).map(it => (
                <button type="button" key={it.id} className={'bv-skill' + (targeting?.label === it.name ? ' sel' : '')} style={{ '--elem': ELEM_COLORS[it.skill.elem as DmgElem] } as CSSProperties}
                  onClick={() => choose({ type: 'item', item: { id: it.id, name: it.name, skill: it.skill } }, it.skill, it.name)}>
                  <b>{Assets.has(it.icon) && <span className="bv-icon" style={{ backgroundImage: `url(${Assets.url(it.icon)})` }} />}{it.name}</b>
                  <span className="meta"><i className="el">{it.skill.kind === 'heal' ? '疗伤' : it.skill.kind === 'dmg' ? '攻击' : it.skill.kind === 'shield' ? '护身' : it.skill.kind === 'buff' ? '增益' : '减益'}</i><i className="mp">余 {it.n - (usedItems[it.id] ?? 0)}</i></span>
                </button>
              ))}
            </div>
            <div className="bv-acts">
              <button type="button" className="bv-btn ghost" onClick={() => { cancelTarget(); setMenu('main'); }}>返回</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SideList({ fs, side }: { fs: FighterSpec[]; side: 0 | 1 }) {
  return (
    <div className={'bv-side s' + side}>
      {fs.map((f, k) => (
        <div key={k} className="bv-side-row">
          <b>{f.name}{f.boss && <i className="tag">首领</i>}{f.pet && <i className="tag pet">灵宠</i>}</b>
          <span>{lvName(f.lv)}<i style={{ color: ELEM_COLORS[f.elem ?? 'phys'] }}> · {ELEM_NAMES[f.elem ?? 'phys']}</i></span>
        </div>
      ))}
    </div>
  );
}
