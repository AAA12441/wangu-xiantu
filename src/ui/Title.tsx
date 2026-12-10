// 标题画面：继续、新游戏、存档槽、导入。
import { versionLabel } from '../version';
import { useEffect, useRef, useState } from 'react';
import { useStore, enterGame } from './store';
import { Btn, Dialog, useConfirm } from './kit';
import { Assets } from '../render/assets';
import { listSaves, loadGame, deleteSave, importSave, loadBackup, hasBackup, saveGame, type SaveMeta } from '../engine/save';
import { CFG } from '../data/config';
import { durStr } from '../core/time';
import { sfx } from '../audio/audio';

export function Title() {
  const [saves, setSaves] = useState<(SaveMeta | null)[]>([]), [show, setShow] = useState<'load' | 'new' | null>(null), [err, setErr] = useState('');
  const [bak, setBak] = useState<Record<number, boolean>>({});
  const [confirm, ask] = useConfirm(); const setScreen = useStore(s => s.setScreen), say = useStore(s => s.say);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => { void listSaves().then(async s => { setSaves(s); const b: Record<number, boolean> = {}; for (let i = 0; i < s.length; i++) b[i] = await hasBackup(i); setBak(b); }); };
  useEffect(refresh, []);
  const latest = saves.filter((s): s is SaveMeta => !!s && !s.over).sort((a, b) => b.saved - a.saved)[0];
  const load = async (slot: number, backup = false) => { sfx('click'); const r = backup ? await loadBackup(slot) : await loadGame(slot); if (!r.ok) { setErr(r.error); return; } if ('fromBackup' in r && r.fromBackup) say('主存档损坏，已从备份恢复'); r.g.meta.slot = slot; enterGame(r.g); };
  const newIn = (slot: number) => { useStore.setState({ newSlot: slot } as never); setScreen('create'); };
  const onImport = async (f: File) => { const text = await f.text(); const r = importSave(text); if (!r.ok) { setErr(r.error); return; } const free = saves.findIndex(s => !s); const slot = free >= 0 ? free : 0; const go = async () => { r.g.meta.slot = slot; await saveGame(r.g, slot); refresh(); say(`已导入到存档 ${slot + 1}`); }; if (free < 0) ask(`存档已满，导入将覆盖存档 1。确定吗？`, () => void go(), true); else void go(); };
  const bg = Assets.has('cover') ? `url(${Assets.url('cover')})` : undefined;
  return <div className="title" style={{ backgroundImage: bg }}>
    <h1>万古仙途</h1><p className="sub">一念问道 · 万古长生</p>
    <div style={{ flex: 1 }} />
    <div className="col" style={{ padding: '0 40px calc(48px + var(--sab))' }}>
      {latest && <Btn kind="pri" block onClick={() => void load(latest.slot)}>继续 · {latest.name} <span className="sm">{latest.realm}</span></Btn>}
      <Btn kind={latest ? undefined : 'pri'} block onClick={() => setShow('new')}>新的旅程</Btn>
      <Btn block onClick={() => setShow('load')}>读取存档</Btn>
      <Btn block kind="ghost" onClick={() => file.current?.click()}>导入存档文件</Btn>
      <input ref={file} type="file" accept=".json,.txt,application/json" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) void onImport(f); e.target.value = ''; }} />
      <p className="xs c" style={{ margin: '0 auto', padding: '1px 8px', background: 'rgba(0,0,0,.55)', color: '#c8c2b0', textShadow: '1px 1px 0 #000' }}>原创像素修仙 · 纯本地运行 · 存档保存在本机浏览器</p>
      <p className="xs c" style={{ margin: '2px auto 0', padding: '1px 8px', background: 'rgba(0,0,0,.55)', color: '#c8c2b0', textShadow: '1px 1px 0 #000' }}>{versionLabel()}</p>
    </div>
    {show && <Dialog title={show === 'new' ? '选择存档位' : '读取存档'} onClose={() => setShow(null)}>
      <div className="col">{Array.from({ length: CFG.save.slots }, (_, i) => { const s = saves[i]; return <div key={i} className="li" style={{ margin: 0, width: '100%' }}>
        <div className="grow"><div className="b">存档 {i + 1}{s ? ` · ${s.name}` : ''}{s?.over && <span className="red sm"> （已终结）</span>}</div>
          <div className="xs dim">{s ? `${s.realm} · ${s.age}岁 · ${s.loc} · ${CFG.mode[s.mode as keyof typeof CFG.mode]?.name ?? ''}模式 · 游玩 ${Math.round(s.playSec / 60)} 分钟` : '空'}</div>
          {s && <div className="xs dim">{new Date(s.saved).toLocaleString()}</div>}</div>
        <div className="col gap4">
          {show === 'load' && s && <Btn sm kind="pri" onClick={() => void load(i)}>{s.over ? '查看' : '读取'}</Btn>}
          {show === 'load' && s && bak[i] && <Btn sm kind="ghost" onClick={() => void load(i, true)}>备份</Btn>}
          {show === 'new' && <Btn sm kind={s ? 'danger' : 'pri'} onClick={() => s ? ask(`存档 ${i + 1}（${s.name}）将被覆盖，确定吗？`, () => newIn(i), true) : newIn(i)}>{s ? '覆盖' : '开始'}</Btn>}
          {show === 'load' && s && <Btn sm kind="ghost" onClick={() => ask(`删除存档 ${i + 1}（${s.name}）及其备份？此操作不可撤销。`, () => void deleteSave(i).then(refresh), true)}>删除</Btn>}
        </div></div>; })}</div>
      <p className="xs dim mt">每次保存会保留上一份为备份；主存档损坏时自动尝试备份。{durStr(0) && ''}</p>
    </Dialog>}
    {err && <Dialog title="出错了" onClose={() => setErr('')}><p className="mb">{err}</p><Btn block onClick={() => setErr('')}>知道了</Btn></Dialog>}
    {confirm}
  </div>;
}
