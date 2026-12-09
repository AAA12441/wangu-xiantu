// 秘境视图：瓦片地牢 + 迷雾 + 点击寻路逐格移动。
import { useEffect, useRef, useState } from 'react';
import { useStore, act } from './store';
import { useG, Btn, Bar, Sheet, KV, useConfirm } from './kit';
import { fitCanvas, loop, findPath, getQuality } from '../render/canvas';
import { Assets } from '../render/assets';
import { drawChar, appearanceOfPlayer } from '../render/characters';
import { stepTo, walkable, objAt, syncSecret, leaveSecret, OBJ_NAMES, THEME_NAMES, BOONS, sightOf } from '../engine/secret';
import { BEAST, ITEM, EQUIP } from '../data/items';
import { calcStats } from '../engine/player';
import { lvName } from '../data/realms';
import type { SecretRun, SecretObj } from '../core/types';
import { sfx } from '../audio/audio';
import { fmt } from '../core/fmt';

const T = 32;
const FLOOR: Record<SecretRun['theme'], string> = { ruin: 'ruin', cave: 'stone2', forest: 'grass1', demon: 'demon', star: 'star0' };
const WALL: Record<SecretRun['theme'], string> = { ruin: 'rock', cave: 'rock', forest: 'dirt', demon: 'blood0', star: 'void' };
const PROP: Partial<Record<SecretObj['kind'], string>> = { chest: 'crates', herb: 'herb_pur', ore: 'ore_gol', altar: 'burner', legacy: 'stele', stairs: 'rune0', exit: 'sign_exit', trap: 'rune1', spring: 'crystal' };
type Sprite = { x: number; y: number; w: number; h: number };
function tileRect(name: string): Sprite | null {
  const m = Assets.meta('tiles_ground') as unknown as { tiles?: Record<string, number>; cols?: number } | undefined; const i = m?.tiles?.[name]; if (i === undefined) return null;
  const cols = m?.cols ?? 16; return { x: (i % cols) * T, y: Math.floor(i / cols) * T, w: T, h: T };
}
function propRect(name: string): Sprite | null { const m = Assets.meta('tiles_props') as unknown as { sprites?: Record<string, Sprite> } | undefined; return m?.sprites?.[name] ?? null; }

export function SecretView() {
  const g = useG(), run = g.secret!, st = useStore.getState(), cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const path = useRef<{ x: number; y: number }[]>([]), cam = useRef({ x: run.px * T, y: run.py * T }), walkT = useRef(0);
  const [bag, setBag] = useState(false), [confirm, ask] = useConfirm();
  const s = calcStats(g);
  // 战斗/事件结束后同步结果
  useEffect(() => { if (!g.prompts.length && run.fighting) act(x => syncSecret(x)); });
  useEffect(() => { void Assets.load(['tiles_ground', 'tiles_props', ...Object.values(BEAST).map(b => b.art)]); }, []);
  useEffect(() => {
    const c = cv.current!, b = box.current!; let size = { w: 0, h: 0, scale: 1 };
    const ro = new ResizeObserver(() => { size = fitCanvas(c, b.clientWidth, b.clientHeight, 288); }); ro.observe(b); size = fitCanvas(c, b.clientWidth, b.clientHeight, 288);
    let stepAcc = 0;
    const stop = loop((dt, t) => {
      const gg = useStore.getState().g; const r = gg?.secret; if (!gg || !r) return;
      // 逐格移动（每 0.12 秒一步）
      if (path.current.length && !gg.prompts.length) { stepAcc += dt; walkT.current += dt; if (stepAcc >= 0.12) { stepAcc = 0; const n = path.current.shift()!; const res = stepTo(gg, n.x, n.y); if (res.moved) sfx('step'); if (res.stop || !res.moved) path.current = []; useStore.getState().bump(); } } else walkT.current = 0;
      const ctx = c.getContext('2d')!; const { w, h } = size;
      cam.current.x += (r.px * T + T / 2 - cam.current.x) * Math.min(1, dt * 8); cam.current.y += (r.py * T + T / 2 - cam.current.y) * Math.min(1, dt * 8);
      const ox = Math.round(cam.current.x - w / 2), oy = Math.round(cam.current.y - h / 2);
      ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, w, h);
      const ground = Assets.get('tiles_ground'), props = Assets.get('tiles_props');
      const fr = tileRect(FLOOR[r.theme]), wr = tileRect(WALL[r.theme]), wa = tileRect('water0');
      const x0 = Math.max(0, Math.floor(ox / T)), y0 = Math.max(0, Math.floor(oy / T)), x1 = Math.min(r.w - 1, Math.ceil((ox + w) / T)), y1 = Math.min(r.h - 1, Math.ceil((oy + h) / T));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const seen = r.seen[y * r.w + x]; if (!seen) continue; const tt = r.tiles[y * r.w + x], dx = x * T - ox, dy = y * T - oy;
        const rect = tt === 1 ? fr : tt === 2 ? wa : wr;
        if (ground && rect) ctx.drawImage(ground, rect.x, rect.y, T, T, dx, dy, T, T); else { ctx.fillStyle = tt === 1 ? '#2b2f3a' : '#111'; ctx.fillRect(dx, dy, T, T); }
        if (tt === 0) { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(dx, dy, T, T); if (walkableS(r, x, y + 1)) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(dx, dy + T - 6, T, 6); } }
      }
      // 对象（y 排序）
      const vis = r.objs.filter(o => !o.done && r.seen[o.y * r.w + o.x] && !(o.kind === 'trap' && o.hidden)).sort((a, b) => a.y - b.y);
      for (const o of vis) {
        const dx = o.x * T - ox, dy = o.y * T - oy;
        if (o.kind === 'enemy' || o.kind === 'elite' || o.kind === 'boss') { const bd = BEAST[o.beast ?? 'wolf'], id = o.kind === 'boss' ? bd?.bossArt ?? bd?.art : bd?.art; const sz = o.kind === 'boss' ? 48 : 32; const bob = Math.round(Math.sin(t * 3 + o.id) * 1);
          ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(dx + 6, dy + T - 5, T - 12, 3);
          if (!id || !Assets.draw(ctx, id, dx + (T - sz) / 2, dy + T - sz + bob, { dw: sz, dh: sz })) { ctx.fillStyle = '#c33'; ctx.fillRect(dx + 8, dy + 8, 16, 16); }
          if (o.kind !== 'enemy') { ctx.strokeStyle = o.kind === 'boss' ? '#ff5a3c' : '#e8c170'; ctx.strokeRect(dx + 1.5, dy + 1.5, T - 3, T - 3); }
        } else if (o.kind === 'rival') { const a = { ...appearanceOfPlayer(gg), sex: (o.id % 2) as 0 | 1, outfit: 'demon', hair: o.id % 8 } as ReturnType<typeof appearanceOfPlayer>; if (!drawChar(ctx, a, 'idle_down', t + o.id, dx + T / 2, dy + T - 2)) { ctx.fillStyle = '#a5f'; ctx.fillRect(dx + 10, dy + 4, 12, 24); } }
        else { const pr = PROP[o.kind] ? propRect(PROP[o.kind]!) : null; if (props && pr) { const k = pr.w > T ? T / pr.w : 1, w2 = pr.w * k, h2 = pr.h * k; ctx.drawImage(props, pr.x, pr.y, pr.w, pr.h, dx + (T - w2) / 2, dy + T - h2, w2, h2); } else { ctx.fillStyle = '#e8c170'; ctx.fillRect(dx + 10, dy + 10, 12, 12); }
          if (o.kind === 'stairs' || o.kind === 'exit' || o.kind === 'legacy') { const a = 0.25 + 0.2 * Math.sin(t * 4); ctx.fillStyle = `rgba(255,230,140,${a})`; ctx.fillRect(dx + 4, dy + T - 4, T - 8, 2); } }
      }
      // 玩家
      const anim = walkT.current > 0 ? 'walk_down' : 'idle_down';
      if (!drawChar(ctx, appearanceOfPlayer(gg), anim, t, r.px * T - ox + T / 2, r.py * T - oy + T - 2)) { ctx.fillStyle = '#e8c170'; ctx.fillRect(r.px * T - ox + 10, r.py * T - oy + 4, 12, 24); }
      // 视野边缘暗角
      if (getQuality() !== 'low') { const R = sightOf(gg) * T, px = r.px * T - ox + T / 2, py = r.py * T - oy + T / 2, gr = ctx.createRadialGradient(px, py, R * 0.45, px, py, R * 1.05); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); }
      // 路径提示
      ctx.fillStyle = 'rgba(232,193,112,.7)'; for (const n of path.current) ctx.fillRect(n.x * T - ox + 14, n.y * T - oy + 14, 4, 4);
    });
    const onTap = (e: PointerEvent) => {
      const gg = useStore.getState().g, r = gg?.secret; if (!gg || !r || gg.prompts.length) return; const rect = c.getBoundingClientRect();
      const lx = (e.clientX - rect.left) / size.scale, ly = (e.clientY - rect.top) / size.scale, ox = Math.round(cam.current.x - size.w / 2), oy = Math.round(cam.current.y - size.h / 2);
      const tx = Math.floor((lx + ox) / T), ty = Math.floor((ly + oy) / T); if (!r.seen[ty * r.w + tx]) return;
      const target = objAt(r, tx, ty);
      const blocked = (x: number, y: number) => !walkable(r, x, y) || (!!objAt(r, x, y) && !(x === tx && y === ty)) || !r.seen[y * r.w + x];
      // 点对象：走到它旁边再撞上去
      const p = target ? findPath(r.w, r.h, (x, y) => blocked(x, y) && !(x === tx && y === ty), r.px, r.py, tx, ty) : findPath(r.w, r.h, blocked, r.px, r.py, tx, ty);
      path.current = p ?? [];
    };
    c.addEventListener('pointerup', onTap);
    return () => { stop(); ro.disconnect(); c.removeEventListener('pointerup', onTap); };
  }, []);
  const loot = run.loot, n = Object.keys(loot.items).length + loot.equips.length;
  return <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }}>
    <div className="row sb" style={{ padding: '6px 8px', background: '#141926', borderBottom: '2px solid #000' }}>
      <div><div className="b gold">{run.name}</div><div className="xs dim">{THEME_NAMES[run.theme]} · 第 {run.floor}/{run.floors} 层 · {lvName(run.lv)}</div></div>
      <div className="row gap4"><Btn sm onClick={() => setBag(true)}>收获 {n}</Btn><Btn sm kind="danger" onClick={() => ask('放弃探索、立即离开秘境？已得收获可全部带走。', () => act(x => leaveSecret(x, true)))}>撤离</Btn></div>
    </div>
    <div ref={box} className="scene" style={{ flex: 1, minHeight: 0 }}><canvas ref={cv} /></div>
    <div style={{ padding: '6px 8px', background: '#141926', borderTop: '2px solid #000', paddingBottom: 'calc(6px + var(--sab))' }}>
      <div className="row gap4"><Bar className="grow" v={g.player.hp} max={s.hp} color="#d9534f" /><Bar className="grow" v={g.player.mp} max={s.mp} color="#4f8fd9" /></div>
      <div className="xs dim mt">点地面移动，点目标前往交互。{run.boons.length ? '增益：' + run.boons.map(b => BOONS[b]?.name).join('、') : '迷雾随神识揭开。'}</div>
    </div>
    {bag && <Sheet title="本次收获" onClose={() => setBag(false)}>
      <KV k="灵石" v={fmt(loot.lingshi)} />{Object.entries(loot.items).map(([id, k]) => <KV key={id} k={ITEM[id]?.name ?? id} v={'×' + k} />)}{loot.equips.map((e, i) => <KV key={i} k={EQUIP[e.def]?.name ?? e.def} v="未鉴定" />)}
      <p className="xs dim mt">若在秘境中战败，只能带走一半收获。</p></Sheet>}
    {confirm}
    {void OBJ_NAMES}
  </div>;
}
const walkableS = (r: SecretRun, x: number, y: number) => x >= 0 && y >= 0 && x < r.w && y < r.h && r.tiles[y * r.w + x] === 1;
