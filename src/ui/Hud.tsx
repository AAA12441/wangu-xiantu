// 顶部状态栏：头像、名号、境界、时间、灵石、气血灵力、调速。
import { useStore, act } from './store';
import { useG, Bar, Px, fmt } from './kit';
import { realmName } from '../data/realms';
import { dateStr, SHICHEN } from '../core/time';
import { calcStats, yearsLeft, ageOfPlayer } from '../engine/player';
import { REGION } from '../data/regions';
import { ACTIVITY_NAMES } from '../engine/time';

export const faceId = (sex: 0 | 1, portrait: number) => `portrait_${sex ? 'f' : 'm'}_${String(Math.max(1, Math.min(16, portrait))).padStart(2, '0')}`;
const SPEEDS = [0, 1, 2, 5, 10];
export function Hud() {
  const g = useG(), p = g.player, s = calcStats(g), open = useStore(x => x.open), left = yearsLeft(g);
  const busy = g.prompts.length > 0;
  return <div className="hud">
    <button type="button" className="face" onClick={() => open('attrs')}><Px id={faceId(p.sex, p.portrait)} scale={0.5} /></button>
    <div className="grow">
      <div className="row sb"><span className="b ell">{p.name} <span className="gold">{realmName(p.realm, p.stage)}</span></span><span className="xs dim nowrap">{REGION[p.loc]?.name} · {ACTIVITY_NAMES[p.activity.kind]}</span></div>
      <div className="row gap4" style={{ margin: '2px 0' }}><Bar className="grow" v={p.hp} max={s.hp} color="#d9534f" /><Bar className="grow" v={p.mp} max={s.mp} color="#4f8fd9" /></div>
      <div className="row sb xs"><span className="dim">{dateStr(g.day)} {SHICHEN[g.hour] ?? ''}时 · {ageOfPlayer(g)}岁<span className={left < 10 ? 'red' : ''}>（余{Math.max(0, Math.floor(left))}年）</span></span><span className="gold nowrap">灵石 {fmt(p.lingshi)}</span></div>
    </div>
    <div className="col gap4" style={{ alignItems: 'flex-end' }}>
      <div className="speed">{SPEEDS.map(v => <button key={v} type="button" className={!busy && g.settings.speed === v ? 'on' : ''} onClick={() => act(x => { x.settings.speed = v; })}>{v === 0 ? '停' : v + '×'}</button>)}</div>
      <span className="xs dim">{busy ? '待处理事项' : g.settings.speed === 0 ? '时间暂停' : '时间流逝中'}</span>
    </div>
  </div>;
}
