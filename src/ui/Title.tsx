import React, { useState } from 'react';
import { useS } from '../store';
import { Cover, Portrait } from '../art';
import { slotInfo, load, delSlot, importSave, newGame, rollAttrs, rollPhys, offline, DEF_SET } from '../game';
import { PHYS_MAP, ORIGINS, TEMPERS } from '../data';
import { pick } from '../combat';
import { sfx, bgm } from '../audio';
import type { Mode } from '../types';

const MODES: [Mode, string, string][] = [['normal', '普通', '成长与风险平衡'], ['casual', '休闲', '修炼更快，失败无重罚'], ['hard', '硬核', '资源稀缺，死亡即永别'], ['sandbox', '沙盒', '可自由调整修炼倍率与资源'], ['observer', '观察者', '不入世，旁观世界自行演化']];
export const MODE_NAME: Record<string, string> = Object.fromEntries(MODES.map(m => [m[0], m[1]]));
const RARE = ['', '凡品', '灵品', '异品', '绝品', '万古无一'];

export function Title() {
  const { go, setGame, toast } = useS.getState(); const [, re] = useState(0); const [imp, setImp] = useState<number | null>(null); const [txt, setTxt] = useState('');
  const enter = (slot: number) => { const { g, recovered } = load(slot); if (!g) return toast('存档无法读取'); if (recovered) toast('主存档损坏，已从备份恢复'); const rep = offline(g); if (rep) g.report = rep; setGame(g); go({ screen: 'game', tab: 'cult', modal: rep ? 'report' : null }); sfx('click'); bgm('calm'); };
  return (
    <div className="main">
      <Cover />
      <div className="pad col">
        {[1, 2, 3].map(s => { const i = slotInfo(s); return (
          <div className="panel frame row" key={s}>
            {i ? <Portrait seed={i.seed} phys={i.phys} sex={i.sex} size={44} /> : <div style={{ width: 44, height: 53, border: '1px dashed #2f6f72' }} />}
            <div className="grow">{i ? <><h3>{i.name} <span className="chip gold">{MODE_NAME[i.mode]}</span></h3><div className="small mute">{i.realm} · 第{i.year}年</div></> : <><h3 className="mute">空白命格 · 存档{s}</h3><div className="small mute">尚无人踏上此途</div></>}</div>
            {i ? <><button className="btn pri sm" onClick={() => enter(s)}>入世</button><button className="btn dan sm" onClick={() => { if (confirm(`确定抹去存档${s}？此操作不可恢复。`)) { delSlot(s); re(x => x + 1); } }}>抹去</button></>
              : <><button className="btn pri sm" onClick={() => { sfx('click'); go({ screen: 'create', md: { slot: s }, legacy: null }); }}>开启</button><button className="btn sm" onClick={() => { setImp(s); setTxt(''); }}>导入</button></>}
          </div>); })}
        <p className="small mute center">进度保存在本机浏览器中，可在游戏内「设置」导出备份。<br />原创同人向作品，世界观为原创设定，仅修炼体系结构致敬经典。</p>
      </div>
      {imp && <div className="mask"><div className="modal"><h2>导入存档</h2><textarea rows={6} placeholder="粘贴以 WGXT1: 开头的存档文本" value={txt} onChange={e => setTxt(e.target.value)} /><div className="row" style={{ marginTop: 10 }}><button className="btn grow" onClick={() => setImp(null)}>取消</button><button className="btn pri grow" onClick={() => { try { importSave(txt, imp); setImp(null); toast('导入成功'); } catch (e: any) { toast(e.message || '导入失败'); } }}>导入</button></div></div></div>}
    </div>
  );
}

export function Create() {
  const { go, setGame, md, legacy } = useS.getState();
  const [name, setName] = useState(''); const [sex, setSex] = useState<0 | 1>(0); const [mode, setMode] = useState<Mode>(legacy?.mode || 'normal'); const [start, setStart] = useState('random');
  const [origin, setOrigin] = useState('farm'); const [a, setA] = useState(rollAttrs); const [phys, setPhys] = useState(() => rollPhys('random')); const [left, setLeft] = useState(5); const [seed] = useState(() => Math.floor(Math.random() * 1e9));
  const ph = PHYS_MAP[phys]; const AN: [keyof typeof a, string][] = [['wu', '悟性'], ['gen', '根骨'], ['luck', '气运'], ['soul', '神魂'], ['body', '肉身'], ['fu', '福缘'], ['heart', '道心']];
  const reroll = () => { if (left <= 0) return; setLeft(left - 1); setA(rollAttrs()); setPhys(rollPhys(start)); sfx('skill'); };
  const begin = () => {
    const g = newGame(md.slot, { name: name.trim() || (mode === 'observer' ? '观天者' : '无名'), sex, mode, origin, phys, a, temper: pick(TEMPERS), legacy: legacy?.L }, legacy?.world, legacy?.set || { ...DEF_SET });
    setGame(g); go({ screen: 'game', tab: mode === 'observer' ? 'world' : 'cult', legacy: null }); sfx('break'); bgm('calm'); useS.getState().act(() => { });
  };
  return (
    <div className="main pad">
      <h2 className="gold center" style={{ fontSize: 22, letterSpacing: 4, margin: '10px 0' }}>{legacy ? '轮回 · 再入红尘' : '命格初定'}</h2>
      {legacy && <div className="panel small purple">前世道韵、功法记忆与成就将随你转世。世界并未因你的离去而停转。</div>}
      <div className="sec">名讳</div>
      <div className="row"><input value={name} maxLength={8} placeholder="道号 / 姓名" onChange={e => setName(e.target.value)} /><button className={'btn sm' + (sex === 0 ? ' pri' : '')} onClick={() => setSex(0)}>男</button><button className={'btn sm' + (sex === 1 ? ' pri' : '')} onClick={() => setSex(1)}>女</button></div>
      <div className="sec">游戏模式</div>
      <div className="col">{MODES.map(([id, n, d]) => <button key={id} className={'opt' + (mode === id ? ' on' : '')} onClick={() => setMode(id)}><b className="serif">{n}</b> <span className="small mute">{d}</span></button>)}</div>
      {mode !== 'observer' && <>
        <div className="sec">开局</div>
        <div className="grid3">{[['random', '随机出生', '听天由命'], ['mortal', '凡体逆天', '必为凡体'], ['genius', '天骄降世', '必得稀有体质']].map(([id, n, d]) => <button key={id} className={'opt center' + (start === id ? ' on' : '')} onClick={() => { setStart(id); setPhys(rollPhys(id)); }}><b className="serif">{n}</b><div className="small mute">{d}</div></button>)}</div>
        <div className="sec">出身</div>
        <div className="grid2">{ORIGINS.map(o => <button key={o.id} className={'opt' + (origin === o.id ? ' on' : '')} onClick={() => setOrigin(o.id)}><b className="serif">{o.n}</b><div className="small mute">{o.d}</div></button>)}</div>
        <div className="sec">根骨与体质</div>
        <div className="panel frame row" style={{ alignItems: 'flex-start' }}>
          <Portrait seed={seed} phys={phys} sex={sex} size={84} />
          <div className="grow">
            <h3 className="gold">{ph.n} <span className="chip">{RARE[ph.r]}</span></h3>
            <div className="small" style={{ margin: '4px 0' }}>异象：{ph.vision}</div>
            <div className="small good">长：{ph.pro}</div><div className="small bad">短：{ph.con}</div>
            <div className="small mute">修炼资源消耗 ×{ph.cost} · 后期潜力 {'★'.repeat(Math.round(ph.late * 60))}</div>
          </div>
        </div>
        <div className="panel kv" style={{ marginTop: 8 }}>{AN.map(([k, n]) => <div key={k}><span>{n}</span><b>{a[k]}</b></div>)}</div>
        <button className="btn" style={{ width: '100%', marginTop: 8 }} disabled={left <= 0} onClick={reroll}>逆天改命（重掷，余{left}次）</button>
      </>}
      <div className="row" style={{ margin: '16px 0 30px' }}><button className="btn grow" onClick={() => go({ screen: 'title' })}>返回</button><button className="btn pri grow glow" onClick={begin}>{mode === 'observer' ? '开天辟地' : '踏上仙途'}</button></div>
    </div>
  );
}
