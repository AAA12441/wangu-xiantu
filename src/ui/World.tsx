import React, { useState, useMemo, useEffect } from 'react';
import { useS } from '../store';
import { Icon, hasAsset, assetUrl } from '../art';
import { LOCS, LOC_MAP, TIERS, TYPE_NAME, ITEM_MAP, REALMS, GRADES, ELEM_COLOR } from '../data';
import * as G from '../game';
import { fmt, seeded } from '../combat';
import { sfx } from '../audio';
import { Modal } from './Game';

const TIER_BG = [['#12322f', '#0a1a1c', '#24544a'], ['#1a2c3c', '#0a1218', '#33506a'], ['#0a0820', '#02020a', '#2a2460'], ['#1a0f2a', '#07040c', '#4a3070']];
const NODE: Record<string, string> = { village: 'M-4 3 V-1 L0 -5 L4 -1 V3Z', city: 'M-5 3 V-3 H-3 V-1 H-1 V-5 H1 V-1 H3 V-3 H5 V3Z', forest: 'M0 -5 L4 2 H1 V4 H-1 V2 H-4Z', mount: 'M-6 3 L-1 -5 L2 0 L4 -2 L6 3Z', cave: 'M-5 3 C-5 -6 5 -6 5 3Z', sect: 'M-5 -1 L0 -5 L5 -1 H3 V3 H-3 V-1Z M-6 1 H6', market: 'M-5 -3 H5 L4 0 H-4Z M-4 0 V3 H4 V0', mine: 'M-5 3 L0 -4 L5 3Z M-2 3 V0 H2 V3', ruin: 'M-5 3 V-4 H-3 V3 M-1 3 V-2 H1 V3 M3 3 V-5 H5 V3', forbidden: 'M0 -5 L5 0 L0 5 L-5 0Z M-2 -1 h1 M1 -1 h1 M-2 2 h4', star: 'M0 -6 L1.5 -1.5 L6 0 L1.5 1.5 L0 6 L-1.5 1.5 L-6 0 L-1.5 -1.5Z' };

export function WorldTab() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open, go } = useS.getState(); const p = g.p; const [sel, setSel] = useState(p.loc);
  useEffect(() => setSel(p.loc), [p.loc]);
  const tier = p.tier, [c0, c1, c2] = TIER_BG[tier], locs = LOCS.filter(l => l.tier === tier);
  const deco = useMemo(() => { const r = seeded(tier * 31 + 5); return { blobs: Array.from({ length: 7 }, () => [r() * 100, r() * 130, 14 + r() * 22]), mts: Array.from({ length: 26 }, () => [r() * 100, r() * 130, 2 + r() * 3]), stars: Array.from({ length: 60 }, () => [r() * 100, r() * 130, r()]) }; }, [tier]);
  const npcAt = useMemo(() => { const m: Record<string, number> = {}; for (const n of g.w.npcs) if (n.alive) m[n.loc] = (m[n.loc] || 0) + 1; return m; }, [g.w.t, tier]);
  const s = LOC_MAP[sel] && LOC_MAP[sel].tier === tier ? LOC_MAP[sel] : LOC_MAP[p.loc]; const here = s.id === p.loc, seen = p.seen.includes(s.id), obs = p.mode === 'observer';
  const sect = s.sect !== undefined ? g.w.sects[s.sect] : g.w.sects.find(x => x.alive && x.loc === s.id);
  return (
    <>
      <div className="map">
        <svg viewBox="0 0 100 130">
          <defs><radialGradient id="mbg" cx="50%" cy="50%" r="75%"><stop offset="0" stopColor={c0} /><stop offset="1" stopColor={c1} /></radialGradient>
            <mask id="fog"><rect width="100" height="130" fill="#fff" />{locs.filter(l => obs || p.seen.includes(l.id)).map(l => <circle key={l.id} cx={l.x} cy={l.y} r="17" fill="#000" />)}</mask>
            <filter id="blur"><feGaussianBlur stdDeviation="3" /></filter></defs>
          <rect width="100" height="130" fill="url(#mbg)" />
          {hasAsset('map_' + tier) ? <image href={assetUrl('map_' + tier)} width="100" height="130" preserveAspectRatio="xMidYMid slice" /> : tier < 2 ? <>
            {deco.blobs.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={c2} opacity="0.35" filter="url(#blur)" />)}
            <path d="M-2 20 C30 40 20 70 50 78 C80 86 70 110 104 124" fill="none" stroke="#5fb4e6" strokeOpacity="0.45" strokeWidth="1.6" />
            {deco.mts.map(([x, y, h], i) => <path key={i} d={`M${x - h} ${y} L${x} ${y - h * 1.6} L${x + h} ${y}`} fill="none" stroke="#e9e4d4" strokeOpacity="0.16" strokeWidth="0.4" />)}
          </> : <>{deco.stars.map(([x, y, o], i) => <circle key={i} cx={x} cy={y} r={o * 0.5 + 0.1} fill="#fff" opacity={o} className={i % 6 === 0 ? 'twinkle' : ''} />)}
            <path d={'M' + locs.map(l => `${l.x} ${l.y}`).join(' L')} fill="none" stroke="#f2e6c2" strokeOpacity="0.3" strokeWidth="0.8" strokeDasharray="1 2" /></>}
          {g.w.sects.filter(x => x.alive && LOC_MAP[x.loc].tier === tier).map(x => <circle key={x.id} cx={LOC_MAP[x.loc].x} cy={LOC_MAP[x.loc].y} r={8 + Math.min(8, Math.log10(1 + x.power))} fill={ELEM_COLOR[x.elem]} fillOpacity="0.1" stroke={ELEM_COLOR[x.elem]} strokeOpacity="0.45" strokeWidth="0.3" strokeDasharray="1 1" />)}
          <rect width="100" height="130" fill="#020405" opacity="0.72" mask="url(#fog)" />
          <g className="cloud" fill="#fff" opacity="0.07"><ellipse cx="20" cy="30" rx="22" ry="4" /><ellipse cx="74" cy="84" rx="26" ry="5" /><ellipse cx="40" cy="118" rx="20" ry="3" /></g>
          {locs.map(l => {
            const vis = obs || p.seen.includes(l.id); if (!vis && l.hidden) return null; const cur = l.id === p.loc && !obs, danger = l.d > p.realm + 4;
            return <g key={l.id} className="node" transform={`translate(${l.x} ${l.y})`} onClick={() => { sfx('click'); setSel(l.id); }} opacity={vis ? 1 : 0.45}>
              <circle r="9" fill="transparent" />
              {l.id === sel && <circle r="7.5" fill="none" stroke="#c9a961" strokeWidth="0.5" strokeDasharray="2 1.5" />}
              {cur && <circle r="6.5" fill="none" stroke="#7fe0d0" strokeWidth="0.8" className="here" />}
              <circle r="5" fill="#0a1012" stroke={l.type === 'forbidden' ? '#d0503f' : vis ? '#c9a961' : '#56605c'} strokeWidth="0.5" />
              {vis ? <path d={NODE[l.type]} transform="scale(0.62)" fill={l.type === 'forbidden' ? '#d0503f' : '#e9e4d4'} stroke="#e9e4d4" strokeWidth="0.3" /> : <text y="1.8" textAnchor="middle" fontSize="5" fill="#8d9a96">?</text>}
              <text y="9.6" textAnchor="middle" fontSize="3.4" fill={vis ? '#e9e4d4' : '#6c7774'} fontFamily="serif" stroke="#000" strokeWidth="0.6" paintOrder="stroke">{vis ? l.n : '未知之地'}</text>
              {vis && danger && !obs && <path d="M5 -7 l2 3.5 h-4z" fill="#d0503f" />}
              {vis && (npcAt[l.id] || 0) > 0 && Array.from({ length: Math.min(4, Math.ceil(npcAt[l.id] / 4)) }).map((_, i) => <circle key={i} cx={-6 + i * 1.8} cy={-6.4} r="0.7" fill="#b58cff" />)}
              {vis && g.w.vision > 0 && l.aura >= 2 && <path d="M-6 -3 l.8 1.6 l1.6 .3 l-1.2 1.1 l.3 1.6 l-1.5 -.8 l-1.5 .8 l.3 -1.6 l-1.2 -1.1 l1.6 -.3z" fill="#f0b354" className="twinkle" />}
            </g>;
          })}
        </svg>
      </div>
      <div className="pad">
        <div className="tabs">{TIERS.map((t, i) => <button key={i} className={tier === i ? 'on' : ''} onClick={() => { if (i === tier || obs) { if (obs) act(g => { g.p.tier = i; g.p.loc = LOCS.find(l => l.tier === i)!.id; }); return; } if (confirm(`跨域前往【${t.n}】？耗时6个月。`)) act(g => G.crossTier(g, i)); }}>{t.n}<span className="small mute"> {t.sub}</span></button>)}</div>
        <div className="panel frame" style={{ marginTop: 8 }}>
          <div className="row"><h3 className="gold">{seen || obs ? s.n : '未知之地'}</h3><span className="chip mute">{TYPE_NAME[s.type]}</span>{(seen || obs) && <span className="small mute right">灵气×{s.aura} · 险度 {REALMS[Math.min(s.d, REALMS.length - 1)].name}</span>}</div>
          <p className="small" style={{ margin: '6px 0' }}>{seen || obs ? s.desc : '云雾遮蔽，需靠近周边地点后方可看清。'}</p>
          {(seen || obs) && <div className="small mute">此地修士 {npcAt[s.id] || 0} 人{sect ? ` · ${sect.kind}【${sect.n}】门人${sect.mem}` : ''}</div>}
          {!obs && <div className="row wrap" style={{ marginTop: 8 }}>
            {!here && seen && <button className="btn pri" onClick={() => { sfx('skill'); act(g => G.travel(g, s.id)); }}>前往（{G.travelTime(g, s.id)}月）</button>}
            {here && <button className="btn pri" onClick={() => { sfx('skill'); act(g => { G.explore(g); }); }}>探索（1月）</button>}
            {here && s.shop && s.shop !== 'stone' && <button className="btn" onClick={() => open('shop')}>{s.shop === 'black' ? '黑市' : '坊市'}</button>}
            {here && s.shop === 'stone' && <button className="btn" onClick={() => { act(G.refreshStones); open('stones'); }}>赌石坊</button>}
            {here && s.type !== 'city' && s.type !== 'market' && s.type !== 'village' && <button className="btn" onClick={() => go({ tab: 'battle' })}>历练</button>}
            {here && sect && p.sect < 0 && <button className="btn" onClick={() => act(g => G.joinSect(g, sect.id))}>拜入{sect.n}</button>}
          </div>}
        </div>
      </div>
    </>
  );
}

export function ShopModal() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open } = useS.getState(); const [tab, setTab] = useState('buy'); const p = g.p; const goods = G.shopGoods(g);
  const trend = (id: string) => { const m = g.w.market[id] || 1; return m > 1.15 ? <span className="bad small">↑{Math.round(m * 100)}%</span> : m < 0.87 ? <span className="good small">↓{Math.round(m * 100)}%</span> : null; };
  return <Modal title={LOC_MAP[p.loc].shop === 'black' ? '鬼墟黑市' : LOC_MAP[p.loc].n + '坊市'} onClose={() => open(null)} wide>
    <div className="row"><div className="tabs grow"><button className={tab === 'buy' ? 'on' : ''} onClick={() => setTab('buy')}>购买</button><button className={tab === 'sell' ? 'on' : ''} onClick={() => setTab('sell')}>出售</button></div><span className="small">灵石 <b className="gold">{fmt(p.ling)}</b></span></div>
    <p className="small mute" style={{ margin: '4px 0' }}>价格随供需、战争与时代波动；高阶物品每年库存有限。</p>
    {tab === 'buy' ? goods.map(id => { const it = ITEM_MAP[id], pr = G.priceOf(g, id), st = G.stockOf(g, id); return <div className="line" key={id}><Icon id={it.id} k={it.icon} g={it.g} size={38} /><div className="grow"><div>{it.n} {trend(id)} {st < 50 && <span className="small mute">余{st}</span>}</div><div className="small mute">{it.d}</div></div><button className="btn sm" disabled={p.ling < pr || st < 1} onClick={() => { sfx('gain'); act(g => G.buy(g, id)); }}>{fmt(pr)}</button></div>; })
      : Object.keys(p.inv).length ? Object.keys(p.inv).map(id => { const it = ITEM_MAP[id]; if (!it) return null; return <div className="line" key={id}><Icon id={it.id} k={it.icon} g={it.g} size={38} /><div className="grow"><div>{it.n} ×{fmt(p.inv[id])} {trend(id)}</div><div className="small mute">单价 {fmt(G.sellPrice(g, id))}</div></div><button className="btn sm" onClick={() => act(g => G.sell(g, id))}>卖1</button>{p.inv[id] >= 10 && <button className="btn sm" onClick={() => act(g => G.sell(g, id, 10))}>卖10</button>}</div>; }) : <div className="empty">行囊空空，无物可售。</div>}
  </Modal>;
}

function StoneArt({ seed, g: gr, glow }: { seed: number; g: number; glow?: string }) {
  const r = seeded(seed), pts = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2, d = 30 + r() * 14; return `${50 + Math.cos(a) * d},${52 + Math.sin(a) * d * 0.85}`; }).join(' '); const col = ['#6b6a66', '#5d7a70', '#5b5f86', '#8a6f4a'][gr];
  if (hasAsset('stone_' + gr)) return <div style={{ position: 'relative', width: '100%' }}>{glow && <div className="twinkle" style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: glow, opacity: 0.35, filter: 'blur(8px)' }} />}<img src={assetUrl('stone_' + gr)} alt="" style={{ position: 'relative', width: '100%', display: 'block', imageRendering: 'pixelated', transform: `rotate(${seed % 40 - 20}deg) scaleX(${seed % 2 ? -1 : 1})` }} /></div>;
  return <svg viewBox="0 0 100 100" width="100%"><defs><radialGradient id={'st' + seed} cx="40%" cy="35%"><stop offset="0" stopColor={col} /><stop offset="1" stopColor="#15191a" /></radialGradient></defs>
    {glow && <circle cx="50" cy="52" r="46" fill={glow} opacity="0.35" className="twinkle" />}
    <polygon points={pts} fill={`url(#st${seed})`} stroke="#000" strokeWidth="1.5" />
    {Array.from({ length: 3 + gr * 2 }).map((_, i) => <path key={i} d={`M${30 + r() * 40} ${30 + r() * 40} q${r() * 16 - 8} ${r() * 16 - 8} ${r() * 20 - 10} ${r() * 20 - 10}`} stroke={gr >= 2 ? '#e8d9a0' : '#222'} strokeOpacity="0.6" strokeWidth="0.8" fill="none" />)}
  </svg>;
}
export function StoneModal() {
  const g = useS(s => s.g)!; useS(s => s.v); const { act, open } = useS.getState(); const [res, setRes] = useState<{ i: number; txt: string; good: boolean } | null>(null); const p = g.p;
  return <Modal title="源石坊" onClose={() => open(null)} wide>
    <div className="row small"><span>灵石 <b className="gold">{fmt(p.ling)}</b></span><span className="right">源术 <b>{Math.floor(p.stoneSkill)}</b> · 鉴定准度 {Math.round(G.stoneAcc(g) * 100)}%</span></div>
    <p className="small mute" style={{ margin: '4px 0' }}>每季度换一批原石。观石（收费5%）可得源术判断，但未必准确；切开方知真相。仅使用游戏内灵石。</p>
    <div className="grid3">{g.stones.map((st, i) => <div className="panel center" key={st.id + '-' + g.stoneT} style={{ padding: 6 }}>
      <div className={'stone' + (st.cut ? ' cut' : '')}><StoneArt seed={st.seed} g={st.g} glow={st.cut && res?.i === i ? (res.good ? '#f0b354' : '#555') : st.hint?.includes('宝光') ? '#b58cff' : undefined} /></div>
      <div className="small serif gold">{G.STONE_G[st.g]}</div><div className="small">{fmt(st.price)}</div>
      {st.cut ? <div className="small mute">已切</div> : <div className="col" style={{ gap: 4, marginTop: 4 }}><button className="btn sm" disabled={!!st.hint} onClick={() => { sfx('skill'); act(g => { G.inspectStone(g, i); }); }}>观石</button><button className="btn sm pri" disabled={p.ling < st.price} onClick={() => { sfx('cut'); const r = act(g => G.cutStone(g, i)); setRes({ i, txt: r.txt, good: r.good }); if (r.good) setTimeout(() => sfx('gain'), 600); }}>切石</button></div>}
      {st.hint && !st.cut && <div className="small purple" style={{ marginTop: 4 }}>{st.hint}</div>}
    </div>)}</div>
    {res && <div className={'panel frame center ' + (res.good ? 'gold' : 'mute')} style={{ marginTop: 10 }}>{res.txt}</div>}
    <span style={{ display: 'none' }}>{GRADES[0]}</span>
  </Modal>;
}
