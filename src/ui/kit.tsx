// 通用界面组件。所有页面共用，保持像素风一致。
import { useEffect, useState, type ReactNode, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { GameState, Equip, Mods } from '../core/types';
import { useStore } from './store';
import { Px } from '../render/Px';
import { Assets } from '../render/assets';
import { ITEM, EQUIP } from '../data/items';
import { GRADE_NAMES, EQUIP_GRADE_NAMES, QUALITY_NAMES } from '../data/realms';
import { ELEM_NAMES } from '../data/traits';
import { fmt, pct } from '../core/fmt';

/** 取当前游戏状态并订阅刷新（只能在游戏界面内使用） */
export function useG(): GameState { useStore(s => s.rev); return useStore.getState().g as GameState; }
export function Btn(p: { onClick?: () => void; kind?: 'pri' | 'jade' | 'danger' | 'ghost'; sm?: boolean; block?: boolean; disabled?: boolean; children: ReactNode; className?: string; style?: CSSProperties; title?: string }) {
  return <button type="button" title={p.title} style={p.style} className={`btn ${p.kind ?? ''} ${p.sm ? 'sm' : ''} ${p.block ? 'block' : ''} ${p.className ?? ''}`} disabled={p.disabled} onClick={p.onClick}>{p.children}</button>;
}
export function Bar(p: { v: number; max: number; color?: string; label?: ReactNode; thin?: boolean; className?: string }) {
  const k = p.max > 0 ? Math.max(0, Math.min(1, p.v / p.max)) : 0;
  return <div className={`bar ${p.thin ? 'thin' : ''} ${p.className ?? ''}`}><i style={{ width: k * 100 + '%', background: p.color }} /><b>{p.label ?? `${fmt(p.v)}/${fmt(p.max)}`}</b></div>;
}
export function Panel(p: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <section className={`pn ${p.className ?? ''}`} style={p.style}>{p.title !== undefined && <h3><span>{p.title}</span>{p.right !== undefined && <small>{p.right}</small>}</h3>}{p.children}</section>;
}
export const KV = (p: { k: ReactNode; v: ReactNode; cls?: string }) => <div className="kv"><span>{p.k}</span><span className={p.cls}>{p.v}</span></div>;
export const Tag = (p: { tone?: 'good' | 'bad' | 'gold'; children: ReactNode }) => <span className={`tag ${p.tone ?? ''}`}>{p.children}</span>;
export const Empty = (p: { children: ReactNode }) => <p className="dim c sm" style={{ padding: '24px 12px' }}>{p.children}</p>;
export function Tabs<T extends string>(p: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return <div className="tabs">{p.items.map(([id, name]) => <button key={id} type="button" className={p.value === id ? 'on' : ''} onClick={() => p.onChange(id)}>{name}</button>)}</div>;
}
/** 全屏子页面（带返回） */
export function Page(p: { title: string; right?: ReactNode; children: ReactNode; onBack?: () => void }) {
  const back = useStore(s => s.back);
  return <div className="page"><header><Btn sm kind="ghost" onClick={p.onBack ?? back}>{Assets.has('ui_ic_back') && <Px id="ui_ic_back" scale={0.5} />}返回</Btn><h2>{p.title}</h2><div style={{ minWidth: 56, textAlign: 'right' }}>{p.right}</div></header><div className="body">{p.children}</div></div>;
}
/** 底部弹出面板 */
export function Sheet(p: { title?: string; onClose: () => void; children: ReactNode }) {
  return <div className="mask bottom" onClick={p.onClose}><div className="dlg" onClick={e => e.stopPropagation()}>{p.title && <h2>{p.title}</h2>}{p.children}</div></div>;
}
/** 弹窗。挂到 .app 根上（portal）：若留在可滚动的 .main 里，遮罩只盖住内容顶部一屏，滚动后对话框会跑到视野外，屏幕只剩一片黑。 */
export function Dialog(p: { title?: string; children: ReactNode; art?: string; onClose?: () => void; top?: boolean }) {
  const node = <div className={`mask${p.top ? ' top' : ''}`} onClick={p.onClose}><div className="dlg" onClick={e => e.stopPropagation()}>{p.art && Assets.has(p.art) && <img className="art px" src={Assets.url(p.art)} alt="" />}{p.title && <h2>{p.title}</h2>}{p.children}</div></div>;
  const root = typeof document !== 'undefined' ? document.querySelector('.app') : null;
  return root ? createPortal(node, root) : node;
}
/** 二次确认 */
export function useConfirm(): [ReactNode, (text: string, yes: () => void, danger?: boolean) => void] {
  const [c, setC] = useState<{ text: string; yes: () => void; danger?: boolean } | null>(null);
  const node = c ? <Dialog top title="确认" onClose={() => setC(null)}><p className="pre mb">{c.text}</p><div className="grid2"><Btn kind="ghost" onClick={() => setC(null)}>取消</Btn><Btn kind={c.danger ? 'danger' : 'pri'} onClick={() => { const f = c.yes; setC(null); f(); }}>确定</Btn></div></Dialog> : null;
  return [node, (text, yes, danger) => setC({ text, yes, danger })];
}
export const gradeName = (grade: number) => GRADE_NAMES[grade] ?? '';
export const equipGradeName = (grade: number) => EQUIP_GRADE_NAMES[grade] ?? '';
export const qualityName = (q: number) => QUALITY_NAMES[q] ?? '';
/** 物品/装备图标格：品阶边框 + 品阶文字（不只靠颜色区分） */
export function Slot(p: { item?: string; equip?: Equip; n?: number; onClick?: () => void; size?: number; on?: boolean; empty?: string }) {
  const d = p.equip ? EQUIP[p.equip.def] : p.item ? ITEM[p.item] ?? EQUIP[p.item] : undefined;
  const grade = d?.grade ?? 0, size = p.size ?? 52, icon = d?.icon, frame = 'frame_g' + grade;
  const label = d ? ('slot' in d ? equipGradeName(grade) : gradeName(grade)).slice(0, 1) : '';
  return <button type="button" className="slot" style={{ width: size, height: size, boxShadow: p.on ? 'inset 0 0 0 2px var(--gold)' : undefined }} onClick={p.onClick} title={d?.name}>
    {icon && <Px id={icon} scale={Math.max(1, Math.floor((size - 8) / 32))} />}
    {d && Assets.has(frame) && <img className="fr px" src={Assets.url(frame)} alt="" />}
    {d && <span className={`gq g${grade}`}>{label}</span>}
    {p.equip && p.equip.lv > 0 && <span className="n gold">+{p.equip.lv}</span>}
    {p.n !== undefined && p.n > 1 && <span className="n">{fmt(p.n)}</span>}
    {!d && p.empty && <span className="xs dim">{p.empty}</span>}
  </button>;
}
const MOD_NAMES: Record<string, [string, boolean]> = { hpPct: ['气血', true], mpPct: ['灵力', true], atkPct: ['攻击', true], defPct: ['防御', true], spdPct: ['身法', true], sensePct: ['神识', true], crit: ['暴击', true], dodge: ['闪避', true], hit: ['命中', true], critDmg: ['暴伤', true], cultPct: ['修炼速度', true], breakPct: ['突破成功率', true], insightPct: ['感悟获取', true], lifespan: ['寿元', false], allRes: ['全抗性', true], lawPower: ['法则压制', true], lootPct: ['机缘收益', true], tribPct: ['天劫减伤', true], craftPct: ['技艺成功率', true], mpRegenPct: ['灵力回复', true], leech: ['吸血', true] };
/** 把加成对象转成可读文字 */
export function modLines(m: Mods | undefined, k = 1): string[] {
  if (!m) return []; const out: string[] = [];
  for (const key in m) {
    const v = (m as Record<string, unknown>)[key];
    if (key === 'res' || key === 'elemDmg') { for (const e in v as Record<string, number>) { const x = (v as Record<string, number>)[e] * k; if (x) out.push(`${ELEM_NAMES[e as keyof typeof ELEM_NAMES] ?? e}${key === 'res' ? '抗性' : '伤害'} ${x > 0 ? '+' : ''}${pct(x)}`); } continue; }
    if (typeof v !== 'number' || !v) continue; const def = MOD_NAMES[key]; if (!def) continue; const x = v * k;
    out.push(`${def[0]} ${x > 0 ? '+' : ''}${def[1] ? pct(x) : Math.round(x) + (key === 'lifespan' ? '年' : '')}`);
  }
  return out;
}
/** 数值变化时闪一下 */
export function useFlash(v: unknown): boolean { const [f, setF] = useState(false); useEffect(() => { setF(true); const t = setTimeout(() => setF(false), 500); return () => clearTimeout(t); }, [v]); return f; }
export { fmt, pct, Px };
