// 程序化美术：人物立绘、妖兽、图标、场景，全部为原创 SVG 绘制，由种子决定外观。
import React from 'react';
import { seeded } from './combat';
import { PHYS_MAP, ELEM_COLOR, GRADE_COLOR } from './data';
import gen from './assets.gen.json';

// 外部图片素材：assets-src/ 中放入对应文件名即可替换程序绘制（见 docs/ASSET_SPEC.md）
const KEYS: string[] = (gen as any).keys || [];
export const hasAsset = (k: string) => KEYS.includes(k);
export const assetUrl = (k: string) => `${import.meta.env.BASE_URL}assets/${k}.webp`;
// 像素图按原生尺寸的整数倍显示；比原生小时平滑缩小，避免丢失五官等细节
export const pxFit = (avail: number, native: number) => avail >= native ? { size: native * Math.floor(avail / native), r: 'pixelated' as const } : { size: avail, r: 'auto' as const };
export const pickAsset = (...ks: (string | false | undefined)[]) => { for (const k of ks) if (k && hasAsset(k)) return assetUrl(k); return ''; };
const POOL = { m: KEYS.filter(k => k.startsWith('portrait_m_')), f: KEYS.filter(k => k.startsWith('portrait_f_')) };

const SKIN = ['#f3d9c4', '#ecc9ae', '#e2b999', '#f7e3d3'];
const HAIR = ['#14161c', '#1d2333', '#2b1d1a', '#d9dde3', '#3a2f4a', '#0f2a2c'];

export function Portrait({ seed, phys = 'fan', sex = 0, size = 96, ring = true }: { seed: number; phys?: string; sex?: number; size?: number; ring?: boolean }) {
  const r = seeded(seed), ph = PHYS_MAP[phys] || PHYS_MAP.fan, ec = ELEM_COLOR[ph.elem], skin = SKIN[Math.floor(r() * 4)], hair = HAIR[Math.floor(r() * 6)];
  const pool = sex ? POOL.f : POOL.m;
  if (pool.length) { const f = pxFit(size, 80); return <span className="portrait" style={{ display: 'inline-flex', alignItems: 'flex-end', justifyContent: 'center', width: size, height: size * 1.2, background: ring ? `#0d1417 radial-gradient(circle at 50% 40%, ${ec}55, transparent 70%)` : undefined, border: ring ? '1px solid rgba(201,169,97,.55)' : undefined, boxSizing: 'border-box', overflow: 'hidden', verticalAlign: 'top' }}><img src={assetUrl(pool[seed % pool.length])} alt="" loading="lazy" style={{ width: f.size, height: f.size * 1.2, imageRendering: f.r, display: 'block', flex: 'none' }} /></span>; }
  const style = Math.floor(r() * 3), robe = ['#1f3b3d', '#2a2440', '#3b2a22', '#22303f', '#3a3a35', '#40242b'][Math.floor(r() * 6)], eye = r() > 0.5, id = 'p' + seed + phys;
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" className="portrait">
      <defs>
        <radialGradient id={id + 'a'} cx="50%" cy="42%" r="60%"><stop offset="0" stopColor={ec} stopOpacity={0.25 + ph.r * 0.1} /><stop offset="1" stopColor="#0b1114" stopOpacity="0" /></radialGradient>
        <linearGradient id={id + 'r'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={robe} /><stop offset="1" stopColor="#0c1012" /></linearGradient>
      </defs>
      {ring && <rect width="100" height="120" fill="#0d1417" />}<rect width="100" height="120" fill={`url(#${id}a)`} />
      {ph.r >= 3 && <g opacity="0.5" stroke={ec} fill="none" strokeWidth="0.6">{[30, 38, 46].map(q => <circle key={q} cx="50" cy="48" r={q} strokeDasharray={`${q / 4} ${q / 3}`} />)}</g>}
      <path d={sex ? 'M22 120 C20 70 26 30 50 26 C74 30 80 70 78 120Z' : 'M28 70 C24 40 34 24 50 24 C66 24 76 40 72 70Z'} fill={hair} />
      <path d="M6 120 C10 92 30 84 42 82 L50 92 L58 82 C70 84 90 92 94 120Z" fill={`url(#${id}r)`} />
      <path d="M42 82 L50 96 L58 82" fill="none" stroke="#c9a961" strokeWidth="1.6" /><path d="M36 84 L50 106 L64 84" fill="none" stroke="#e9e4d4" strokeWidth="2.2" opacity="0.85" />
      <path d="M44 70 h12 v14 l-6 6 l-6 -6z" fill={skin} /><path d="M44 78 q6 5 12 0 v-3 h-12z" fill="#000" opacity="0.18" />
      <path d="M32 50 C32 30 68 30 68 50 C68 66 58 76 50 76 C42 76 32 66 32 50Z" fill={skin} />
      <path d={style === 0 ? 'M31 50 C30 30 44 26 50 34 C56 26 70 30 69 50 C66 40 60 36 50 37 C40 36 34 40 31 50Z' : style === 1 ? 'M31 52 C28 28 60 24 69 44 C60 34 46 36 40 42 C36 44 33 48 31 52Z' : 'M31 50 C30 28 70 28 69 50 C66 38 58 34 52 40 L50 34 L48 40 C42 34 34 38 31 50Z'} fill={hair} />
      {sex ? <><circle cx="38" cy="22" r="7" fill={hair} /><circle cx="62" cy="22" r="7" fill={hair} /><circle cx="50" cy="27" r="2.2" fill="#c9a961" /><path d="M66 20 l12 -6" stroke="#c9a961" strokeWidth="1.5" /></> : <><ellipse cx="50" cy="19" rx="7" ry="8" fill={hair} /><rect x="44" y="23" width="12" height="4" rx="1" fill="#c9a961" /><path d="M38 21 h24" stroke="#e9e4d4" strokeWidth="1.4" /></>}
      <g stroke="#1a1512" strokeWidth="1.5" strokeLinecap="round" fill="none"><path d={eye ? 'M38 52 q4 -3 8 0' : 'M38 51 h8'} /><path d={eye ? 'M54 52 q4 -3 8 0' : 'M54 51 h8'} /><path d="M37 46 l9 -1.5 M54 44.5 l9 1.5" strokeWidth="1.1" /><path d="M46 66 q4 2 8 0" strokeWidth="1" /></g>
      {ph.r >= 4 && <path d="M50 38 l2 4 l-2 4 l-2 -4z" fill={ec} />}
      {ring && <rect x="1" y="1" width="98" height="118" fill="none" stroke="#c9a961" strokeOpacity="0.55" strokeWidth="1.5" />}
    </svg>
  );
}

const BEAST_PATH: Record<string, string> = {
  wolf: 'M30 28 L44 46 L60 40 L76 46 L90 28 L86 58 L96 74 L74 96 L60 104 L46 96 L24 74 L34 58Z',
  snake: 'M60 16 C84 16 92 34 78 44 C60 56 34 50 30 68 C27 84 52 88 70 80 C88 74 98 90 84 100 C66 110 26 106 20 82 C14 58 44 48 58 42 C68 38 64 28 54 30 C46 32 44 20 60 16Z',
  bird: 'M60 30 L68 44 L108 28 L88 58 L104 62 L76 76 L66 104 L60 88 L54 104 L44 76 L16 62 L32 58 L12 28 L52 44Z',
  ape: 'M40 22 H80 L88 44 L108 58 L100 98 H80 L72 76 H48 L40 98 H20 L12 58 L32 44Z',
  turtle: 'M60 26 C92 26 108 52 104 74 L112 88 L92 92 C80 102 40 102 28 92 L8 88 L16 74 C12 52 28 26 60 26Z',
  ghost: 'M60 14 C88 14 96 44 92 70 C90 88 100 98 96 106 C84 102 80 92 72 104 C66 96 60 108 52 100 C44 108 38 96 28 106 C22 96 30 86 28 70 C24 44 32 14 60 14Z',
  dragon: 'M38 14 L48 30 L60 22 L72 30 L82 14 L84 40 C104 52 104 76 86 84 C100 94 86 108 68 100 C50 110 30 100 36 84 C16 76 16 52 36 40Z',
  golem: 'M38 14 H82 V40 H104 V86 H88 V108 H68 V86 H52 V108 H32 V86 H16 V40 H38Z',
  npc: '',
};
export function Beast({ kind, elem = '无', size = 110, boss = false }: { kind: string; elem?: string; size?: number; boss?: boolean }) {
  const c = ELEM_COLOR[elem] || '#cfd8d3', id = 'b' + kind + elem + (boss ? 1 : 0);
  const img = pickAsset(boss && 'boss_' + kind, 'beast_' + kind);
  if (img) { const f = pxFit(size, 96); return <img className="beast" src={img} alt="" width={f.size} height={f.size} style={{ imageRendering: f.r, filter: `drop-shadow(0 0 ${boss ? 6 : 4}px ${boss ? '#ff4433' : c})` }} />; }
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="beast">
      <defs><radialGradient id={id} cx="50%" cy="45%" r="55%"><stop offset="0" stopColor={c} stopOpacity="0.55" /><stop offset="0.7" stopColor={c} stopOpacity="0.08" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
        <linearGradient id={id + 'f'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2b3236" /><stop offset="1" stopColor="#07090a" /></linearGradient></defs>
      <circle cx="60" cy="60" r="58" fill={`url(#${id})`} />
      {boss && <circle cx="60" cy="60" r="54" fill="none" stroke="#b3261e" strokeWidth="1.5" strokeDasharray="4 6" className="spin" />}
      <path d={BEAST_PATH[kind] || BEAST_PATH.wolf} fill={`url(#${id}f)`} stroke={c} strokeWidth="2" strokeLinejoin="round" />
      <g fill={boss ? '#ff4433' : c}><ellipse cx="48" cy="56" rx="5" ry="3" /><ellipse cx="72" cy="56" rx="5" ry="3" /></g>
      <path d="M50 72 q10 8 20 0" stroke={c} strokeWidth="1.5" fill="none" opacity="0.7" />
    </svg>
  );
}

const GLYPH: Record<string, React.ReactNode> = {
  pill: <><circle cx="22" cy="23" r="10" fill="currentColor" opacity="0.9" /><circle cx="18" cy="19" r="3" fill="#fff" opacity="0.6" /></>,
  stone: <path d="M22 8 L34 18 L30 34 L14 36 L8 20Z M22 8 L20 22 L30 34 M20 22 L8 20" fill="currentColor" fillOpacity="0.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />,
  herb: <><path d="M22 38 V18" stroke="currentColor" strokeWidth="2" /><path d="M22 22 C10 20 8 10 10 8 C18 8 22 14 22 22Z M22 28 C34 26 36 16 34 14 C26 14 22 20 22 28Z" fill="currentColor" opacity="0.85" /></>,
  ore: <path d="M8 30 L14 14 L26 10 L36 22 L32 34 L16 36Z M14 14 L22 22 L36 22 M22 22 L16 36" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.5" />,
  rune: <path d="M22 6 V38 M10 14 L34 30 M34 14 L10 30 M14 22 H30" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />,
  scroll: <><rect x="10" y="12" width="24" height="20" fill="currentColor" opacity="0.35" /><rect x="7" y="10" width="5" height="24" rx="2" fill="currentColor" /><rect x="32" y="10" width="5" height="24" rx="2" fill="currentColor" /><path d="M16 18 h12 M16 23 h12 M16 28 h8" stroke="currentColor" strokeWidth="1.3" /></>,
  core: <><circle cx="22" cy="22" r="11" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="22" cy="22" r="5" fill="currentColor" /></>,
  disc: <><path d="M22 6 L33 11 L38 22 L33 33 L22 38 L11 33 L6 22 L11 11Z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M22 12 V32 M12 22 H32" stroke="currentColor" strokeWidth="1.5" /></>,
  boat: <path d="M6 26 H38 L32 34 H12Z M22 26 V8 L34 22 H22" fill="currentColor" opacity="0.85" />,
  sword: <path d="M32 6 L36 10 L18 30 L14 26Z M10 28 L16 34 M13 31 L7 37" fill="currentColor" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />,
  armor: <path d="M12 8 L18 12 H26 L32 8 L38 16 L32 20 V36 H12 V20 L6 16Z" fill="currentColor" opacity="0.85" />,
  ring: <><circle cx="22" cy="25" r="10" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M22 6 l5 6 l-5 5 l-5 -5z" fill="currentColor" /></>,
  ding: <path d="M8 14 H36 V18 H34 C34 28 30 32 22 32 C14 32 10 28 10 18 H8Z M12 32 L9 39 M32 32 L35 39 M22 32 V39 M12 14 V8 M32 14 V8" fill="currentColor" fillOpacity="0.6" stroke="currentColor" strokeWidth="2" />,
  bell: <path d="M22 6 V10 M12 34 C12 16 16 10 22 10 C28 10 32 16 32 34Z M8 34 H36 M22 34 V38" fill="currentColor" fillOpacity="0.6" stroke="currentColor" strokeWidth="2" />,
  tower: <path d="M22 4 L26 10 H18Z M16 10 H28 L30 16 H14Z M14 16 H30 L32 23 H12Z M12 23 H32 L34 30 H10Z M10 30 H34 L36 38 H8Z" fill="currentColor" opacity="0.85" />,
  furnace: <path d="M12 16 H32 L36 26 C36 34 30 36 22 36 C14 36 8 34 8 26Z M16 16 V10 H28 V16 M18 26 q4 -8 8 0 q-4 6 -8 0" fill="currentColor" fillOpacity="0.55" stroke="currentColor" strokeWidth="2" />,
  mirror: <><circle cx="22" cy="18" r="12" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="2.5" /><path d="M22 30 V40 M16 14 l6 -4" stroke="currentColor" strokeWidth="2.5" /></>,
  seal: <path d="M10 26 H34 V36 H10Z M16 26 V16 H28 V26 M19 16 C19 8 25 8 25 16" fill="currentColor" fillOpacity="0.6" stroke="currentColor" strokeWidth="2" />,
  gourd: <path d="M22 6 V10 M22 10 C28 10 28 20 24 21 C36 22 36 38 22 38 C8 38 8 22 20 21 C16 20 16 10 22 10Z" fill="currentColor" fillOpacity="0.6" stroke="currentColor" strokeWidth="2" />,
  main: <path d="M8 10 H20 C22 10 22 12 22 12 C22 12 22 10 24 10 H36 V34 H24 C22 34 22 36 22 36 C22 36 22 34 20 34 H8Z M22 12 V36" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="2" />,
  aux: <><circle cx="22" cy="22" r="14" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M22 8 A7 7 0 0 1 22 22 A7 7 0 0 0 22 36 A14 14 0 0 1 22 8Z" fill="currentColor" /></>,
  body: <path d="M10 20 C10 14 14 12 16 16 V12 C16 8 22 8 22 12 C22 8 28 8 28 12 V14 C28 10 34 10 34 16 V26 C34 34 28 38 22 38 C14 38 10 32 10 26Z" fill="currentColor" opacity="0.85" />,
  atk: <path d="M6 38 L30 10 L38 6 L34 14 L10 38Z M24 22 L32 30" fill="currentColor" stroke="currentColor" strokeWidth="2" />,
  def: <path d="M22 6 L36 11 V22 C36 30 30 36 22 39 C14 36 8 30 8 22 V11Z" fill="currentColor" fillOpacity="0.5" stroke="currentColor" strokeWidth="2" />,
  move: <path d="M6 16 H26 C32 16 32 8 26 9 M6 23 H34 C40 23 40 31 33 30 M6 30 H20 C25 30 25 37 20 36" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />,
  soul: <><path d="M4 22 C12 10 32 10 40 22 C32 34 12 34 4 22Z" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="22" cy="22" r="6" fill="currentColor" /></>,
  forbid: <path d="M22 4 C26 14 36 16 32 28 C30 36 14 36 12 28 C10 22 14 20 16 14 C18 18 20 18 22 4Z" fill="currentColor" opacity="0.85" />,
  array: <path d="M22 4 L26.5 16 H39 L29 24 L33 37 L22 29 L11 37 L15 24 L5 16 H17.5Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
};
export function Icon({ k, g = 0, size = 44, lv, id }: { k: string; g?: number; size?: number; lv?: number; id?: string }) {
  const c = GRADE_COLOR[Math.min(6, g)], img = pickAsset(id && 'item_' + id, 'icon_' + k);
  return (
    <span className={'icon' + (g >= 4 ? ' rare' : '')} style={{ width: size, height: size, color: c, borderColor: c, ['--gc' as any]: c }}>
      {img ? (() => { const f = pxFit(size - 4, 32); return <img src={img} alt="" loading="lazy" style={{ width: f.size, height: f.size, imageRendering: f.r }} />; })() : <svg viewBox="0 0 44 44" width={size - 6} height={size - 6}>{GLYPH[k] || GLYPH.core}</svg>}
      {lv ? <i>+{lv}</i> : null}
    </span>
  );
}

const SKY: Record<string, [string, string, string]> = {
  village: ['#1c3a44', '#3d6b66', '#e7c88a'], city: ['#16293a', '#3a5266', '#f0b354'], forest: ['#0d2622', '#1f4a3c', '#9fd6a0'], mount: ['#13283a', '#3c6078', '#e9e4d4'], cave: ['#0b1418', '#12303a', '#6fe0d0'],
  sect: ['#16223a', '#42507a', '#f2dfa0'], market: ['#231a2c', '#5a3a4a', '#ffb060'], mine: ['#14100c', '#3a2a1c', '#ff9040'], ruin: ['#1a1a22', '#3d3a4a', '#b0a8d0'], forbidden: ['#120608', '#3a0c14', '#ff3b30'], star: ['#04040e', '#141040', '#b58cff'],
};
export function Scene({ type, tier = 0, seed = 1, children }: { type: string; tier?: number; seed?: number; children?: React.ReactNode }) {
  const [c0, c1, sun] = tier >= 3 ? ['#0a0612', '#2a1846', '#fff1b8'] : tier === 2 ? SKY.star : SKY[type] || SKY.mount; const r = seeded(seed * 97 + type.length);
  const ridge = (y: number, amp: number, n: number) => { let d = `M0 260 L0 ${y}`; for (let i = 0; i <= n; i++) d += ` L${(400 / n) * i} ${y - r() * amp - (i % 2 ? amp * 0.4 : 0)}`; return d + ' L400 260Z'; };
  const id = 's' + type + tier, img = pickAsset(`scene_${type}_t${tier}`, tier >= 2 && 'scene_t' + tier, 'scene_' + type);
  if (img) return <div className="scene" style={{ background: `#070b0d url(${img}) center/cover` }}><div className="motes">{Array.from({ length: 14 }).map((_, i) => <b key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-i * 0.9}s`, animationDuration: `${6 + (i % 5)}s`, background: sun }} />)}</div>{children}</div>;
  return (
    <div className="scene">
      <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c0} /><stop offset="1" stopColor={c1} /></linearGradient>
          <radialGradient id={id + 'm'}><stop offset="0" stopColor={sun} stopOpacity="0.9" /><stop offset="0.35" stopColor={sun} stopOpacity="0.25" /><stop offset="1" stopColor={sun} stopOpacity="0" /></radialGradient></defs>
        <rect width="400" height="260" fill={`url(#${id})`} />
        {Array.from({ length: tier >= 2 || type === 'star' ? 70 : 22 }).map((_, i) => <circle key={i} cx={r() * 400} cy={r() * 150} r={r() * 1.3 + 0.2} fill="#fff" opacity={r() * 0.8} className={i % 5 === 0 ? 'twinkle' : ''} />)}
        <circle cx={300 - r() * 200} cy={56} r="70" fill={`url(#${id}m)`} /><circle cx={300 - (r(), 100)} cy={56} r="0" />
        {tier >= 2 && <><circle cx="90" cy="70" r="26" fill="#2a2a5a" stroke="#b58cff" strokeOpacity="0.5" /><ellipse cx="90" cy="70" rx="44" ry="8" fill="none" stroke="#b58cff" strokeOpacity="0.5" /><path d="M0 240 C120 160 280 200 400 90" stroke="#f2e6c2" strokeOpacity="0.35" strokeWidth="10" fill="none" /><path d="M0 240 C120 160 280 200 400 90" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.5" fill="none" strokeDasharray="2 10" /></>}
        <path d={ridge(150, 60, 9)} fill={c1} opacity="0.55" /><path d={ridge(185, 50, 7)} fill={c0} opacity="0.75" />
        <g className="mist"><ellipse cx="120" cy="180" rx="160" ry="14" fill="#fff" opacity="0.10" /><ellipse cx="320" cy="200" rx="140" ry="12" fill="#fff" opacity="0.08" /></g>
        <path d={ridge(225, 30, 6)} fill="#070b0d" opacity="0.92" />
        <g fill="#070b0d" stroke={sun} strokeOpacity="0.35" strokeWidth="0.8">
          {type === 'sect' && <g transform="translate(250 120)">{[0, 1, 2, 3].map(i => <path key={i} d={`M${-30 + i * 5} ${90 - i * 24} h${60 - i * 10} l8 -8 h-${76 - i * 10}z M${-24 + i * 5} ${90 - i * 24} v-16 h${48 - i * 10} v16`} />)}<path d="M0 0 v-18" /></g>}
          {type === 'city' && <g><path d="M60 230 V180 H80 V170 H100 V180 H300 V170 H320 V180 H340 V230Z" /><path d="M180 180 V150 H160 L200 130 L240 150 H220 V180" />{[110, 150, 250, 290].map(x => <rect key={x} x={x} y="192" width="8" height="12" fill={sun} fillOpacity="0.6" stroke="none" />)}</g>}
          {type === 'market' && <g>{[70, 150, 230, 310].map((x, i) => <g key={x}><path d={`M${x - 30} 226 V196 H${x + 30} V226Z M${x - 36} 196 L${x} ${176 - i % 2 * 6} L${x + 36} 196Z`} /><circle cx={x} cy="206" r="4" fill="#ff7a4d" stroke="none" className="twinkle" /></g>)}</g>}
          {type === 'village' && <g>{[90, 170, 280].map(x => <path key={x} d={`M${x - 22} 230 V208 H${x + 22} V230Z M${x - 28} 208 L${x} 190 L${x + 28} 208Z`} />)}</g>}
          {type === 'forest' && <g>{Array.from({ length: 12 }).map((_, i) => { const x = 20 + i * 33, h = 40 + r() * 40; return <path key={i} d={`M${x} 240 V${240 - h * 0.3} L${x - 14} ${240 - h * 0.3} L${x} ${240 - h} L${x + 14} ${240 - h * 0.3} L${x} ${240 - h * 0.3}`} />; })}</g>}
          {type === 'cave' && <path d="M130 240 C130 150 270 150 270 240Z" fill="#020405" />}
          {type === 'mine' && <g><path d="M150 240 V190 H250 V240 M150 190 L200 170 L250 190" /><path d="M160 240 L240 240" stroke="#ff9040" /></g>}
          {type === 'ruin' && <g>{[100, 160, 250, 310].map((x, i) => <path key={x} d={`M${x} 236 V${170 + i % 2 * 26} h14 V236Z`} />)}<path d="M96 170 h82" /></g>}
          {type === 'forbidden' && <g>{[80, 200, 320].map(x => <path key={x} d={`M${x} 240 V180 M${x} 200 l-18 -22 M${x} 190 l16 -24 M${x} 214 l-12 -10`} fill="none" stroke="#000" strokeWidth="4" strokeOpacity="1" />)}</g>}
          {type === 'mount' && <path d="M150 232 L200 120 L250 232Z" />}
        </g>
      </svg>
      <div className="motes">{Array.from({ length: 14 }).map((_, i) => <b key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-i * 0.9}s`, animationDuration: `${6 + (i % 5)}s`, background: sun }} />)}</div>
      {children}
    </div>
  );
}

export function Cover() {
  return (
    <div className="cover">
      {hasAsset('cover') ? <div className="scene" style={{ background: `url(${assetUrl('cover')}) center 30%/cover` }} /> : <Scene type="sect" tier={0} seed={7} />}
      <div className="cover-title"><small>东方玄幻 · 修仙人生</small><h1>万古仙途</h1><em>凡尘一念起，万古仙路开</em></div>
    </div>
  );
}
export const Glyph = ({ k }: { k: string }) => <svg viewBox="0 0 44 44">{GLYPH[k]}</svg>;
