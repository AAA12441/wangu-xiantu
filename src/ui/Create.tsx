// 角色创建（新游戏与轮回转世共用）：天命石碑。
// 出身、灵根、体质、各项资质、天赋与机缘全部由 engine/fate 的随机算法决定，动画只是揭晓过程。
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, enterGame } from './store';
import { Btn, Panel, Px, KV } from './kit';
import { faceId, MY_FACE, myFaceId } from './Hud';
import { newGame, MODES } from '../engine/state';
import { reincarnate } from '../engine/death';
import { saveGame } from '../engine/save';
import { rollFate, drawSeed, rerollLimit, evaluate, slotText, slotPool, tierName, tierColor, type FateDraw } from '../engine/fate';
import { FATE_SLOTS, SLOT_META, CHANCES, type FateSlot } from '../data/fate';
import { BACKGROUND, PHYSIQUE, TALENT, ROOT, ATTR_NAMES, ATTR_DESC, rootTitle } from '../data/traits';
import { REGION } from '../data/regions';
import { CFG } from '../data/config';
import { genName } from '../data/names';
import { Assets } from '../render/assets';
import type { AttrKey, Mode } from '../core/types';
import { sfx, vol, applyVol } from '../audio/audio';
import { getPrefs, setPrefs } from './prefs';

// ───────── 抽取进度（存本机，刷新页面不会重置次数或改变结果） ─────────
const PK = 'wangu-xiantu:fate-pending';
interface Pending { key: string; base: number; used: number; mode: Mode; seen: number }
const loadPending = (key: string): Pending | null => { try { const o = JSON.parse(localStorage.getItem(PK) ?? 'null') as Pending | null; return o && o.key === key && Number.isFinite(o.base) ? o : null; } catch { return null; } };
const savePending = (p: Pending) => { try { localStorage.setItem(PK, JSON.stringify(p)); } catch { /* 无痕模式 */ } };
const clearPending = () => { try { localStorage.removeItem(PK); } catch { /* ignore */ } };
const newBase = () => { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] || 1; } catch { return ((Date.now() ^ (Math.random() * 1e9)) >>> 0) || 1; } };

const ATTR_SLOTS: AttrKey[] = ['wu', 'bone', 'luck', 'soul', 'heart'];
const tierCls = (t: number) => `ft${t}`;

export function Create() {
  const rebirth = useStore(s => s.rebirth), old = useStore(s => s.g);
  const isRebirth = !!rebirth && !!old;
  const lives = isRebirth ? (old!.player.legacy?.life ?? 1) + 1 : 1;
  const slot = (useStore.getState() as unknown as { newSlot?: number }).newSlot ?? 0;
  const key = isRebirth ? `rebirth:${old!.meta.created}:${old!.day}` : `new:${slot}`;
  const [pend, setPend] = useState<Pending>(() => loadPending(key) ?? { key, base: newBase(), used: 0, mode: isRebirth ? old!.player.mode : 'standard', seen: 0 });
  useEffect(() => { savePending(pend); }, [pend]);
  const mode = isRebirth ? old!.player.mode : pend.mode, limit = rerollLimit(mode), rerollsLeft = limit < 0 ? Infinity : Math.max(0, limit - Math.max(0, pend.used - 1));
  const draw: FateDraw | null = useMemo(() => (pend.used > 0 ? rollFate(drawSeed(pend.base, pend.used - 1), lives) : null), [pend.base, pend.used, lives]);
  const ev = useMemo(() => (draw ? evaluate(draw) : null), [draw]);

  const [prefs, setP] = useState(getPrefs);
  useEffect(() => { vol.sfxOn = prefs.sfx; applyVol(); }, [prefs.sfx]);
  const [sex, setSex] = useState<0 | 1>(0), [portrait, setPortrait] = useState<number | null>(MY_FACE);
  const nameRng = useMemo(() => ({ rng: pend.base }), [pend.base]);
  const [name, setName] = useState(() => { try { return genName(nameRng as never, 0); } catch { return '林青'; } });
  const [sand, setSand] = useState(3), [birth, setBirth] = useState('');
  const spinning = draw !== null && pend.seen < pend.used;
  const setScreen = useStore(s => s.setScreen), setRebirth = useStore(s => s.setRebirth);

  const open = () => { if (spinning) return; if (pend.used > 0 && rerollsLeft <= 0) return; sfx('bell'); setBirth(''); setPortrait(x => (x === MY_FACE ? MY_FACE : null)); setPend({ ...pend, used: pend.used + 1 }); setTimeout(() => document.querySelector('.stele')?.scrollIntoView({ block: 'start', behavior: prefs.reduceFx ? 'auto' : 'smooth' }), 30); };
  const revealed = () => setPend(p => ({ ...p, seen: p.used }));
  const start = () => {
    if (!draw) return; sfx('bell');
    const B = BACKGROUND[draw.background], rolled = { ...draw.rolled, portrait: portrait ?? draw.rolled.portrait };
    const opts = { name: name.trim() || '无名', sex, background: draw.background, birthplace: birth || B.regions[0], mode, rolled, sandMul: mode === 'sandbox' ? sand : 1, fate: { draw, draws: pend.used } };
    clearPending();
    if (isRebirth) { reincarnate(old!, opts, rebirth!); setRebirth(null); void saveGame(old!); enterGame(old!, false); return; }
    const g = newGame(pend.base, opts, slot); g.settings.sfx = prefs.sfx; void saveGame(g); enterGame(g, false);
  };
  const face = portrait ?? draw?.rolled.portrait ?? 1;

  return <div className="page" style={{ animation: 'none' }}>
    <header><Btn sm kind="ghost" onClick={() => isRebirth ? undefined : setScreen('title')} disabled={isRebirth || spinning}>返回</Btn><h2>{isRebirth ? `轮回转世 · 第 ${lives} 世` : '降生'}</h2><div style={{ minWidth: 56 }} /></header>
    <div className="body">
      {isRebirth && <Panel><p className="sm">前世「{old!.player.name}」{rebirth}。一点真灵投入轮回，世界仍在运转。来世将继承部分感悟、天赋与法则，旧日因果也终会找上门来。{lives > 1 && <span className="jade">　轮回之力：天命高阶概率提升。</span>}</p></Panel>}
      <Panel>
        <div className="row">
          <div className="col" style={{ alignItems: 'center' }}>
            <div style={{ border: '2px solid #000', boxShadow: '0 0 0 2px var(--gold)', background: '#000' }}><Px id={face === MY_FACE ? myFaceId(draw?.rolled.age ?? 16, 0) : faceId(sex, face)} /></div>
            {draw && !spinning && <div className="row gap4"><Btn sm kind="ghost" onClick={() => setPortrait(face <= 0 ? 16 : face - 1)}>‹</Btn><Btn sm kind="ghost" onClick={() => setPortrait(face >= 16 ? 0 : face + 1)}>›</Btn></div>}
          </div>
          <div className="col grow">
            <label className="sm dim">姓名</label>
            <div className="row gap4"><input value={name} maxLength={8} onChange={e => setName(e.target.value)} /><Btn sm onClick={() => { try { setName(genName({ rng: newBase() } as never, sex)); } catch { /* 名字库缺失时保留 */ } }}>随机</Btn></div>
            <div className="grid2"><Btn sm kind={sex === 0 ? 'pri' : 'ghost'} onClick={() => setSex(0)}>男</Btn><Btn sm kind={sex === 1 ? 'pri' : 'ghost'} onClick={() => setSex(1)}>女</Btn></div>
            {draw && <div className="xs dim">降生年龄 {draw.rolled.age} 岁{face === MY_FACE && <span className="gold">　· 专属头像（随年龄变化）</span>}</div>}
          </div>
        </div>
      </Panel>

      {pend.used === 0 && !isRebirth && <Panel title="选择模式" right="开启天命后锁定">
        {MODES.map(m => { const l = rerollLimit(m); return <button key={m} type="button" className={`li ${mode === m ? 'on' : ''}`} onClick={() => setPend({ ...pend, mode: m })}>
          <div className="grow"><div className="b">{CFG.mode[m].name}<span className="xs gold">　{l < 0 ? '可无限重掷天命' : l === 0 ? '天命只有一次' : `可重掷天命 ${l} 次`}</span></div><div className="xs dim">{CFG.mode[m].desc}</div></div></button>; })}
        {mode === 'sandbox' && <div className="mt"><div className="row sb sm"><span>沙盒：修炼倍率</span><span className="gold">×{sand}</span></div><input type="range" min={1} max={20} value={sand} onChange={e => setSand(+e.target.value)} /></div>}
      </Panel>}

      {!draw && <div style={{ padding: 8 }}><Btn kind="pri" block onClick={open}>开启天命</Btn><p className="xs dim c mt">出身、灵根、体质、资质、天赋与机缘皆由天定。{limit < 0 ? '本模式可无限重掷。' : limit === 0 ? '本模式只有一次机会，须坦然接受。' : `本模式可重掷 ${limit} 次，每次全部重来。`}</p></div>}
      <Stele draw={draw} spinning={spinning} reduce={prefs.reduceFx} onDone={revealed} drawNo={pend.used} />

      <div className="row gap4" style={{ padding: '0 8px' }}>
        <Btn sm kind={prefs.sfx ? 'ghost' : 'danger'} onClick={() => setP(setPrefs({ sfx: !prefs.sfx }))}>{prefs.sfx ? '音效：开' : '音效：关'}</Btn>
        <Btn sm kind={prefs.reduceFx ? 'jade' : 'ghost'} onClick={() => setP(setPrefs({ reduceFx: !prefs.reduceFx }))}>{prefs.reduceFx ? '特效：精简' : '特效：完整'}</Btn>
        <span className="grow" />
        <span className="xs dim">{CFG.mode[mode].name}模式</span>
      </div>


      {draw && !spinning && ev && <FateResult draw={draw} ev={ev} birth={birth} setBirth={setBirth} />}

      {draw && !spinning && <div style={{ padding: 8 }} className="col gap4">
        <Btn kind="pri" block onClick={start}>{isRebirth ? '接受天命，转世降生' : '接受天命，踏上仙途'}</Btn>
        {(limit !== 0) && <Btn block kind="ghost" disabled={rerollsLeft <= 0} onClick={open}>重掷天命（{rerollsLeft === Infinity ? '不限次数' : `剩余 ${rerollsLeft} 次`}）</Btn>}
        {limit === 0 && <p className="xs dim c">{CFG.mode[mode].name}模式：天命只有一次。</p>}
      </div>}
    </div>
  </div>;
}

// ───────── 天命石碑：逐槽滚动、依次停下 ─────────
interface Burst { id: number; row: number; tier: number }
function Stele(p: { draw: FateDraw | null; spinning: boolean; reduce: boolean; onDone: () => void; drawNo: number }) {
  const { draw, spinning, reduce } = p;
  const [shown, setShown] = useState<string[]>(() => FATE_SLOTS.map(() => '？'));
  const [stopped, setStopped] = useState<number>(draw && !spinning ? FATE_SLOTS.length : 0);
  const [bursts, setBursts] = useState<Burst[]>([]), [omen, setOmen] = useState<number>(0);
  const skip = useRef(false), done = useRef(p.onDone); done.current = p.onDone;
  useEffect(() => {
    if (!draw) { setStopped(0); setShown(FATE_SLOTS.map(() => '？')); return; }
    const finals = FATE_SLOTS.map(s => slotText(draw, s)), pools = FATE_SLOTS.map(slotPool);
    if (!spinning) { setShown(finals); setStopped(FATE_SLOTS.length); return; }
    skip.current = false; setOmen(0); setBursts([]);
    const t0 = performance.now(), first = reduce ? 250 : 1100, gap = reduce ? 70 : 330;
    const stopAt = FATE_SLOTS.map((s, i) => first + i * gap + (draw.tiers[s] >= 4 && !reduce ? 450 : 0));
    for (let i = 1; i < stopAt.length; i++) stopAt[i] = Math.max(stopAt[i], stopAt[i - 1] + gap); // 高阶槽位多悬停一会，后面的顺延
    const last = FATE_SLOTS.map(() => 0); let n = 0, tick = 0, raf = 0, maxT = 0;
    const cur = FATE_SLOTS.map(() => '？');
    const frame = (now: number) => {
      const t = now - t0; let changed = false;
      if (skip.current) { for (let i = n; i < FATE_SLOTS.length; i++) { cur[i] = finals[i]; maxT = Math.max(maxT, draw.tiers[FATE_SLOTS[i]]); } n = FATE_SLOTS.length; setShown([...cur]); setStopped(n); finish(maxT); return; }
      while (n < FATE_SLOTS.length && t >= stopAt[n]) { cur[n] = finals[n]; const tier = draw.tiers[FATE_SLOTS[n]]; maxT = Math.max(maxT, tier); land(n, tier); n++; changed = true; }
      for (let i = n; i < FATE_SLOTS.length; i++) {
        const left = stopAt[i] - t, iv = 45 + 260 * Math.max(0, 1 - left / 700); // 越接近停止越慢
        if (now - last[i] >= iv) { last[i] = now; const pool = pools[i]; cur[i] = pool[(Math.random() * pool.length) | 0]; changed = true; }
      }
      if (changed) { setShown([...cur]); setStopped(n); }
      if (n < FATE_SLOTS.length && now - tick > 95) { tick = now; sfx('step'); }
      if (n >= FATE_SLOTS.length) { finish(maxT); return; }
      raf = requestAnimationFrame(frame);
    };
    const land = (i: number, tier: number) => {
      sfx(tier >= 5 ? 'thunder' : tier === 4 ? 'gain' : tier === 3 ? 'skill' : tier === 2 ? 'equip' : 'coin');
      if (!reduce && tier >= 2) setBursts(b => [...b.slice(-12), { id: Date.now() + i, row: i, tier }]);
      if (tier >= 5) setOmen(tier);
    };
    const finish = (mx: number) => {
      if (mx >= 5) { setOmen(mx); sfx('thunder'); setTimeout(() => sfx('break'), 300); } else if (mx >= 4) sfx('break'); else sfx('bell');
      setTimeout(() => done.current(), reduce ? 150 : mx >= 5 ? 1600 : 500);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw?.seed, spinning]);
  useEffect(() => { if (!omen) return; const t = setTimeout(() => setOmen(0), reduce ? 800 : 2600); return () => clearTimeout(t); }, [omen, reduce]);

  return <section className={`pn stele ${spinning ? 'spin' : ''} ${reduce ? 'lite' : ''} ${omen && !reduce ? 'shake' : ''}`}>
    <h3 className="stele-h"><span>天命石碑</span><small>{p.drawNo > 0 ? `第 ${p.drawNo} 次问天` : '未启'}</small></h3>
    <div className="stele-rows">
      {FATE_SLOTS.map((s, i) => {
        const m = SLOT_META[s], tier = draw ? draw.tiers[s] : -1, done = i < stopped;
        const icon = m.icon, meta = Assets.meta(icon), sc = meta ? 20 / (meta.w ?? 32) : 1;
        return <div key={s} className={`fr ${done && tier >= 0 ? tierCls(tier) + ' landed' : ''} ${!done && spinning ? 'rolling' : ''}`}>
          <span className="fi">{Assets.has(icon) && <Px id={icon} scale={sc} />}</span>
          <span className="fn">{m.name}</span>
          <span className="reel"><b key={done ? 'f' : shown[i]}>{shown[i]}</b></span>
          <span className="ftag">{done && tier >= 0 ? tierName(tier) : ''}</span>
          {bursts.filter(b => b.row === i).map(b => <span key={b.id} className={`qi ${tierCls(b.tier)}`}>{Array.from({ length: 4 + b.tier * 2 }, (_, k) => <i key={k} style={{ ['--a' as string]: `${(k * 360) / (4 + b.tier * 2)}deg` }} />)}</span>)}
        </div>;
      })}
    </div>
    {spinning && <div className="c" style={{ padding: '6px 0 2px' }}><Btn sm kind="ghost" onClick={() => { skip.current = true; }}>跳过动画</Btn></div>}
    {omen >= 5 && <div className={`omen ${omen >= 6 ? 'o6' : 'o5'} ${reduce ? 'lite' : ''}`}><b>{omen >= 6 ? '逆天改命' : '天地异象'}</b><small>{omen >= 6 ? '七彩霞光冲霄，雷鸣九响' : '金光贯日，紫气东来三千里'}</small></div>}
  </section>;
}

// ───────── 结果与评价 ─────────
function FateResult({ draw, ev, birth, setBirth }: { draw: FateDraw; ev: ReturnType<typeof evaluate>; birth: string; setBirth: (s: string) => void }) {
  const x = draw.rolled, B = BACKGROUND[draw.background], ph = PHYSIQUE[x.physique], c = CHANCES.find(o => o.id === draw.chance)!;
  const T = (s: FateSlot) => <span className={`ftag ${tierCls(draw.tiers[s])}`}>{tierName(draw.tiers[s])}</span>;
  const gradeTier = Math.min(6, Math.floor(ev.score / 9));
  return <>
    <Panel title="命格总评" right={`综合资质 ${ev.score}`}>
      <div className="c"><span className={`fgrade ${tierCls(gradeTier)}`}>{ev.grade}</span></div>
      <p className="sm fate-text">{ev.text}</p>
      <div className="mt"><span className="xs dim">推荐修炼方向：</span>{ev.advice.map(a => <div key={a.id} className="sm"><b className="gold">{a.name}</b><span className="xs dim">　{a.why}</span></div>)}</div>
    </Panel>
    <Panel title="初期优势与劣势">
      {ev.pros.map((s, i) => <div key={'p' + i} className="xs jade">＋ {s}</div>)}
      {ev.cons.map((s, i) => <div key={'c' + i} className="xs red">－ {s}</div>)}
      {!ev.pros.length && !ev.cons.length && <p className="xs dim">平平稳稳，无大起大落。</p>}
    </Panel>
    <Panel title={<>出身 {T('background')}</>} right={`灵石 ${B.lingshi}`}>
      <div className="b">{B.name}</div><p className="xs dim">{B.desc}</p>
      <div className="xs jade">{Object.entries(B.attrs).map(([k, v]) => `${ATTR_NAMES[k as AttrKey]}${v! > 0 ? '+' : ''}${v}`).join(' ')}{B.techs?.length ? ' · 家传功法' : ''}</div>
      {B.regions.length > 1 && <div className="row wrap mt"><span className="xs dim">出生地：</span>{B.regions.map(r => <Btn key={r} sm kind={(birth || B.regions[0]) === r ? 'pri' : 'ghost'} onClick={() => setBirth(r)}>{REGION[r]?.name ?? r}</Btn>)}</div>}
    </Panel>
    <Panel title={<>灵根 {T('root')}</>} right={rootTitle(x.roots)}>
      {x.roots.length ? <div className="row wrap">{x.roots.map(r => <span key={r.elem} className="tag" style={{ color: ROOT[r.elem].color, boxShadow: `inset 0 0 0 1px ${ROOT[r.elem].color}` }}>{ROOT[r.elem].name}灵根 {r.purity}</span>)}</div> : <p className="red sm">没有灵根。凡人亦可从炼体、武道起步，后天得洗灵仙露、造化之物方能重塑。</p>}
      {x.roots[0] && <p className="xs dim mt">{ROOT[x.roots[0].elem].desc}</p>}
    </Panel>
    <Panel title={<>体质 {T('physique')}</>}>
      <div className="b">{ph.name}</div><p className="sm">{ph.desc}</p><p className="xs jade">机制：{ph.mech}</p><p className="xs red">限制：{ph.limit}</p>
    </Panel>
    <Panel title="先天资质" right="已含出身与天赋加成">
      <KV k={<>修炼天赋 {T('cult')}</>} v={<b>{slotText(draw, 'cult')}　<span className="xs">修炼 {CFG.fate.cultPct[draw.tiers.cult] >= 0 ? '+' : ''}{Math.round(CFG.fate.cultPct[draw.tiers.cult] * 100)}% · 突破 +{Math.round(CFG.fate.breakPct[draw.tiers.cult] * 100)}%</span></b>} />
      {ATTR_SLOTS.map(k => <KV key={k} k={<>{ATTR_NAMES[k]} {T(k as FateSlot)} <span className="xs dim">{ATTR_DESC[k]}</span></>} v={<b className={ev.attrs[k] >= 70 ? 'gold' : ev.attrs[k] < 30 ? 'red' : ''}>{ev.attrs[k]}</b>} />)}
    </Panel>
    <Panel title={<>先天天赋 {T('talent')}</>}>
      <div className="col gap4">{x.talents.map(t => <div key={t}><span className="b">{TALENT[t]?.name}</span> <span className="xs dim">{TALENT[t]?.desc}</span></div>)}</div>
    </Panel>
    <Panel title={<>初始机缘 {T('chance')}</>}>
      <div className="b">{c.name}</div><p className="xs dim">{c.desc}</p>
      {draw.tiers.chance > 0 && <p className="xs jade">{[c.lingshi ? `灵石 ${c.lingshi}` : '', c.techs?.length ? '功法' : '', c.equips?.length ? '法器' : '', c.items ? '丹药与灵物' : ''].filter(Boolean).join(' · ')}</p>}
    </Panel>
    {ev.underdog && <Panel title="逆命之路"><p className="xs jade">天不予，便自取。资质越差，后天成长越猛：每突破一个大境界，修炼速度与突破成功率都会提高；瓶颈感悟更快，气运也略有补偿。朱果、洗灵仙露、造化青莲与轮回转世，都能改写先天。</p></Panel>}
  </>;
}
