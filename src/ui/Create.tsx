// 角色创建（新游戏与轮回转世共用）。
import { useMemo, useState } from 'react';
import { useStore, enterGame } from './store';
import { Btn, Panel, Px, Tag, KV, Tabs } from './kit';
import { faceId } from './Hud';
import { rollCharacter, type Rolled } from '../engine/player';
import { newGame, MODES } from '../engine/state';
import { reincarnate } from '../engine/death';
import { saveGame } from '../engine/save';
import { BACKGROUNDS, BACKGROUND, PHYSIQUE, TALENT, ROOT, ATTR_NAMES, ATTR_DESC, rootTitle } from '../data/traits';
import { REGION } from '../data/regions';
import { CFG } from '../data/config';
import { genName } from '../data/names';
import type { AttrKey, Mode } from '../core/types';
import { sfx } from '../audio/audio';

const RARITY = ['', '凡', '良', '珍', '绝', '神'];
const rarityTone = (r: number) => (r >= 4 ? 'gold' : r >= 3 ? 'good' : undefined);
export function Create() {
  const rebirth = useStore(s => s.rebirth), old = useStore(s => s.g);
  const isRebirth = !!rebirth && !!old;
  const [seed] = useState(() => (Date.now() ^ (Math.random() * 1e9)) >>> 0);
  const rng = useMemo(() => ({ rng: seed || 1 }), [seed]);
  const [sex, setSex] = useState<0 | 1>(0);
  const [name, setName] = useState(() => { try { return genName(rng as never, 0); } catch { return '林青'; } });
  const [bg, setBg] = useState('farmer'), [birth, setBirth] = useState(''), [mode, setMode] = useState<Mode>(isRebirth ? old!.player.mode : 'standard'), [sand, setSand] = useState(3);
  const [rolled, setRolled] = useState<Rolled>(() => rollCharacter(rng as never, 0));
  const [rolls, setRolls] = useState(0), [tab, setTab] = useState<'fate' | 'origin' | 'mode'>('fate');
  const maxRolls = mode === 'hardcore' ? 3 : mode === 'sandbox' ? 999 : 20;
  const reroll = () => { if (rolls >= maxRolls) return; sfx('open'); setRolled(rollCharacter(rng as never, sex)); setRolls(rolls + 1); };
  const setScreen = useStore(s => s.setScreen), setRebirth = useStore(s => s.setRebirth);
  const B = BACKGROUND[bg], ph = PHYSIQUE[rolled.physique];
  const start = () => {
    sfx('bell');
    const opts = { name: name.trim() || '无名', sex, background: bg, birthplace: birth || B.regions[0], mode, rolled, sandMul: mode === 'sandbox' ? sand : 1 };
    if (isRebirth) { reincarnate(old!, opts, rebirth!); setRebirth(null); void saveGame(old!); enterGame(old!, false); return; }
    const slot = (useStore.getState() as unknown as { newSlot?: number }).newSlot ?? 0;
    const g = newGame(seed, opts, slot); void saveGame(g); enterGame(g, false);
  };
  return <div className="page" style={{ animation: 'none' }}>
    <header><Btn sm kind="ghost" onClick={() => isRebirth ? undefined : setScreen('title')} disabled={isRebirth}>返回</Btn><h2>{isRebirth ? '轮回转世' : '降生'}</h2><div style={{ minWidth: 56 }} /></header>
    <div className="body">
      {isRebirth && <Panel><p className="sm">前世「{old!.player.name}」{rebirth}。一点真灵投入轮回，世界仍在运转。来世将继承部分感悟、天赋与法则，旧日因果也终会找上门来。</p></Panel>}
      <Panel>
        <div className="row">
          <div className="col" style={{ alignItems: 'center' }}>
            <div style={{ border: '2px solid #000', boxShadow: '0 0 0 2px var(--gold)', background: '#000' }}><Px id={faceId(sex, rolled.portrait)} /></div>
            <div className="row gap4"><Btn sm kind="ghost" onClick={() => setRolled({ ...rolled, portrait: rolled.portrait <= 1 ? 16 : rolled.portrait - 1 })}>‹</Btn><Btn sm kind="ghost" onClick={() => setRolled({ ...rolled, portrait: rolled.portrait >= 16 ? 1 : rolled.portrait + 1 })}>›</Btn></div>
          </div>
          <div className="col grow">
            <label className="sm dim">姓名</label>
            <div className="row gap4"><input value={name} maxLength={8} onChange={e => setName(e.target.value)} /><Btn sm onClick={() => { try { setName(genName(rng as never, sex)); } catch { /* 名字库缺失时保留 */ } }}>随机</Btn></div>
            <div className="grid2"><Btn sm kind={sex === 0 ? 'pri' : 'ghost'} onClick={() => setSex(0)}>男</Btn><Btn sm kind={sex === 1 ? 'pri' : 'ghost'} onClick={() => setSex(1)}>女</Btn></div>
            <div className="xs dim">降生年龄 {rolled.age} 岁</div>
          </div>
        </div>
      </Panel>
      <Tabs items={[['fate', '天资'], ['origin', '出身'], ['mode', '模式']]} value={tab} onChange={setTab} />
      {tab === 'fate' && <>
        <Panel title="灵根" right={rootTitle(rolled.roots)}>
          {rolled.roots.length ? <div className="row wrap">{rolled.roots.map(r => <span key={r.elem} className="tag" style={{ color: ROOT[r.elem].color, boxShadow: `inset 0 0 0 1px ${ROOT[r.elem].color}` }}>{ROOT[r.elem].name}灵根 {r.purity}</span>)}</div> : <p className="red sm">没有灵根。凡人亦可从炼体、武道起步，后天得机缘方能洗髓重塑。</p>}
          {rolled.roots[0] && <p className="xs dim mt">{ROOT[rolled.roots[0].elem].desc}　灵根越少越纯、修炼越快；数量越多越驳杂。</p>}
        </Panel>
        <Panel title="体质" right={RARITY[ph?.rarity ?? 1] + '品'}>
          <div className="row sb"><span className={`b ${rarityTone(ph?.rarity ?? 1) ?? ''}`}>{ph?.name}</span></div>
          <p className="sm">{ph?.desc}</p><p className="xs jade">机制：{ph?.mech}</p><p className="xs red">限制：{ph?.limit}</p>
        </Panel>
        <Panel title="天赋">
          <div className="col gap4">{rolled.talents.map(t => <div key={t}><Tag tone={rarityTone(TALENT[t]?.rarity ?? 1)}>{RARITY[TALENT[t]?.rarity ?? 1]}</Tag> <span className="b">{TALENT[t]?.name}</span> <span className="xs dim">{TALENT[t]?.desc}</span></div>)}</div>
        </Panel>
        <Panel title="资质" right="出身另有加成">
          {(Object.keys(ATTR_NAMES) as AttrKey[]).map(k => <KV key={k} k={<>{ATTR_NAMES[k]} <span className="xs">{ATTR_DESC[k]}</span></>} v={<b className={rolled.attrs[k] >= 70 ? 'gold' : rolled.attrs[k] < 30 ? 'red' : ''}>{rolled.attrs[k]}</b>} />)}
        </Panel>
        <div style={{ padding: '0 8px' }}><Btn block disabled={rolls >= maxRolls} onClick={reroll}>重掷天命（剩余 {Math.max(0, maxRolls - rolls)} 次）</Btn></div>
      </>}
      {tab === 'origin' && <>
        {BACKGROUNDS.map(b => <button key={b.id} type="button" className={`li ${bg === b.id ? 'on' : ''}`} onClick={() => { setBg(b.id); setBirth(''); }}>
          <div className="grow"><div className="b">{b.name}<span className="xs gold">　灵石 {b.lingshi}</span></div><div className="xs dim">{b.desc}</div>
            <div className="xs jade">{Object.entries(b.attrs).map(([k, v]) => `${ATTR_NAMES[k as AttrKey]}+${v}`).join(' ')}{b.techs?.length ? ' · 家传功法' : ''}</div></div></button>)}
        {B.regions.length > 1 && <Panel title="出生地"><div className="row wrap">{B.regions.map(r => <Btn key={r} sm kind={(birth || B.regions[0]) === r ? 'pri' : 'ghost'} onClick={() => setBirth(r)}>{REGION[r]?.name ?? r}</Btn>)}</div></Panel>}
      </>}
      {tab === 'mode' && <>
        {MODES.map(m => <button key={m} type="button" disabled={isRebirth} className={`li ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)}>
          <div className="grow"><div className="b">{CFG.mode[m].name}</div><div className="xs dim">{CFG.mode[m].desc}</div></div></button>)}
        {mode === 'sandbox' && <Panel title="沙盒：修炼倍率" right={`×${sand}`}><input type="range" min={1} max={20} value={sand} onChange={e => setSand(+e.target.value)} /></Panel>}
      </>}
      <div style={{ padding: '8px' }}><Btn kind="pri" block onClick={start}>{isRebirth ? '转世降生' : '踏上仙途'}</Btn></div>
    </div>
  </div>;
}
