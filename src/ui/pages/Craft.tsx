// 技艺与产业：炼丹/炼器/刻阵/制符、法器处理（强化/修理/鉴定/祭炼/本命/器灵）、功法推演、洞府、小世界。
import { useState } from 'react';
import type { RecipeDef, BuildingId } from '../../core/types';
import { useStore, act } from '../store';
import { useG, Btn, Panel, KV, Tabs, Empty, Page, Slot, Sheet, fmt, pct, equipGradeName, useConfirm } from '../kit';
import { ITEM, EQUIP, RECIPE, itemName } from '../../data/items';
import { TECH } from '../../data/techniques';
import { REGION } from '../../data/regions';
import { KIND_NAMES, craftLv, knownRecipes, craftChance, hasMats, craft, enhance, enhanceCost, enhanceChance, repair, repairCost, identify, identifyCost, refineEquip, bindNatal, feedSpirit, deduceTech } from '../../engine/craft';
import { CAVE_BUILDINGS, caveHere, cavePrice, canOpenCave, openCave, caveBuildCost, buildCave, plant, harvest, harvestAll, storeItem, canCreateWorld, worldCost, createSmallWorld, upgradeWorld, worldYield, collectWorld } from '../../engine/cave';
import { sfx } from '../../audio/audio';

export function CraftPage({ arg }: { arg?: string | number }) {
  const a = String(arg ?? ''), [kind, setKind] = useState<RecipeDef['kind'] | 'equip' | 'deduce'>(a.startsWith('equip:') ? 'equip' : a.startsWith('deduce:') ? 'deduce' : 'pill');
  return <Page title="技艺">
    <Tabs items={[['pill', '炼丹'], ['forge', '炼器'], ['array', '刻阵'], ['talisman', '制符'], ['equip', '法器处理'], ['deduce', '功法推演']]} value={kind} onChange={setKind} />
    {kind === 'equip' ? <EquipWork pre={a.startsWith('equip:') ? +a.slice(6) : undefined} /> : kind === 'deduce' ? <Deduce /> : <Recipes kind={kind} />}
  </Page>;
}
function Recipes({ kind }: { kind: RecipeDef['kind'] }) {
  const g = useG(), [sel, setSel] = useState<string | null>(null), list = knownRecipes(g, kind), r = sel ? RECIPE[sel] : undefined;
  const outName = (x: RecipeDef) => x.isEquip ? EQUIP[x.out]?.name : itemName(x.out);
  return <>
    <Panel title={KIND_NAMES[kind]} right={`技艺 ${craftLv(g, kind)} 级`}><p className="xs dim">提升对应道途等级可解锁更多配方、提高成功率。丹方图纸、奇遇与宗门也能获得配方。</p></Panel>
    {list.map(x => <button key={x.id} type="button" className="li" onClick={() => setSel(x.id)}><Slot item={x.out} size={44} /><div className="grow"><div className={`b g${x.grade}`}>{outName(x)}{x.n > 1 ? ` ×${x.n}` : ''}</div><div className="xs dim">成功率 {pct(craftChance(g, x))} · {x.days} 天</div></div>{hasMats(g, x) ? <span className="jade xs">材料齐备</span> : <span className="xs dim">缺材料</span>}</button>)}
    {!list.length && <Empty>尚无可用配方</Empty>}
    {r && <Sheet title={outName(r)} onClose={() => setSel(null)}>
      {Object.entries(r.mats).map(([id, n]) => <KV key={id} k={itemName(id)} v={<span className={(g.player.inv[id] ?? 0) >= n ? 'jade' : 'red'}>{g.player.inv[id] ?? 0}/{n}</span>} />)}
      <KV k="成功率" v={pct(craftChance(g, r))} /><KV k="耗时" v={`${r.days} 天`} />
      <div className="grid2 mt"><Btn kind="pri" disabled={!hasMats(g, r)} onClick={() => { act(x => craft(x, r.id)); sfx('fire'); }}>开炉</Btn><Btn disabled={!hasMats(g, r, 5)} onClick={() => act(x => craft(x, r.id, 5))}>连炼五炉</Btn></div>
    </Sheet>}
  </>;
}
function EquipWork({ pre }: { pre?: number }) {
  const g = useG(), p = g.player, [uid, setUid] = useState<number | undefined>(pre), e = p.gear.find(x => x.uid === uid), d = e && EQUIP[e.def], [confirm, ask] = useConfirm();
  return <>
    <div className="grid5" style={{ padding: 8 }}>{p.gear.map(x => <Slot key={x.uid} equip={x} on={x.uid === uid} onClick={() => setUid(x.uid)} />)}{!p.gear.length && <Empty>没有法器</Empty>}</div>
    {e && d && <Panel title={d.name} right={`${equipGradeName(d.grade)} +${e.lv} · 祭炼${e.refine}`}>
      <KV k="耐久" v={`${e.dur}/${e.maxDur}`} />{e.natal && <KV k="本命" v="是" />}{e.spirit && <KV k="器灵" v={`${e.spirit.name} Lv${e.spirit.lv}（${e.spirit.trait}）`} />}
      <div className="grid2 mt">
        {!e.identified && <Btn kind="pri" onClick={() => act(x => identify(x, e.uid))}>鉴定（{fmt(identifyCost(e))}）</Btn>}
        <Btn onClick={() => ask(`强化至 +${e.lv + 1}：花费 ${fmt(enhanceCost(e))} 灵石，成功率 ${pct(enhanceChance(g, e))}。失败可能掉级。`, () => { act(x => enhance(x, e.uid)); sfx('equip'); })}>强化 +{e.lv + 1}</Btn>
        <Btn disabled={e.dur >= e.maxDur} onClick={() => act(x => repair(x, e.uid))}>修理（{fmt(repairCost(g, e))}）</Btn>
        <Btn onClick={() => act(x => refineEquip(x, e.uid))}>祭炼（耗妖丹）</Btn>
        {d.natal && !e.natal && <Btn kind="pri" onClick={() => ask('以精血认主为本命法宝？折寿 1 年，一生仅此一件。', () => act(x => bindNatal(x, e.uid)))}>认主本命</Btn>}
        {e.natal && <Btn kind="pri" onClick={() => act(x => feedSpirit(x, e.uid))}>{e.spirit ? '温养器灵' : '唤醒器灵'}</Btn>}
      </div></Panel>}
    {confirm}
  </>;
}
function Deduce() {
  const g = useG(), ids = Object.keys(g.player.techs).filter(id => TECH[id]);
  return <><Panel><p className="xs dim">金丹后可消耗 20% 瓶颈感悟与约两月闭关推演功法，大幅提升熟练度。</p></Panel>
    {ids.map(id => <div key={id} className="li"><span className="grow b">《{TECH[id].name}》</span><Btn sm kind="pri" onClick={() => act(x => deduceTech(x, id))}>推演</Btn></div>)}</>;
}
export function CavePage() {
  const g = useG(), p = g.player, c = caveHere(g), [plantAt, setPlantAt] = useState<number | null>(null), [store, setStore] = useState(false), [name, setName] = useState('');
  const err = canOpenCave(g), seeds = Object.keys(p.inv).filter(id => ITEM[id]?.cat === 'seed');
  if (!c) return <Page title="洞府">
    {p.caves.length > 0 && <Panel title="你的洞府">{p.caves.map(x => <KV key={x.id} k={x.name} v={REGION[x.region]?.name} />)}</Panel>}
    <Panel title={`在${REGION[p.loc].name}开辟洞府`}><p className="sm">洞府可布置聚灵阵加速修炼、开辟灵田种植、建丹房器室、养灵兽、储藏物品、布护山大阵。</p><KV k="地价" v={`${fmt(cavePrice(g))} 灵石`} />
      {err && <p className="xs red mt">{err}</p>}<Btn kind="pri" block className="mt" disabled={!!err} onClick={() => act(x => openCave(x))}>开辟洞府</Btn></Panel>
    <SmallWorld />
  </Page>;
  return <Page title={c.name}>
    <Panel title="建筑">{CAVE_BUILDINGS.map(b => <div key={b.id} className="row sb" style={{ padding: '4px 0' }}><div className="grow"><span className="b">{b.name}</span> <span className="xs gold">{c.b[b.id] ?? 0}/{b.max}</span><div className="xs dim">{b.desc}</div></div><Btn sm disabled={(c.b[b.id] ?? 0) >= b.max} onClick={() => act(x => buildCave(x, b.id as BuildingId))}>{fmt(caveBuildCost(c, b.id as BuildingId))}</Btn></div>)}</Panel>
    {c.plots.length > 0 && <Panel title="灵田" right={<button type="button" className="gold" onClick={() => act(x => harvestAll(x))}>一键收获</button>}><div className="grid4">{c.plots.map((pl, i) => { const ready = pl.seed && pl.ready !== undefined && g.day >= pl.ready; return <button key={i} type="button" className="col gap4" style={{ alignItems: 'center' }} onClick={() => pl.seed ? act(x => harvest(x, i)) : setPlantAt(i)}>
      {pl.seed ? <Slot item={ITEM[pl.seed]?.grow?.out ?? pl.seed} size={44} /> : <Slot size={44} empty="空" />}<span className={`xs ${ready ? 'jade' : 'dim'}`}>{pl.seed ? ready ? '可收获' : `${Math.ceil((pl.ready ?? 0) - g.day)}天` : '播种'}</span></button>; })}</div></Panel>}
    {c.b.store ? <Btn block onClick={() => setStore(true)}>仓库（{Object.keys(c.store).length} 种）</Btn> : null}
    <SmallWorld />
    {plantAt !== null && <Sheet title="选择灵种" onClose={() => setPlantAt(null)}><div className="grid5">{seeds.map(id => <Slot key={id} item={id} n={p.inv[id]} onClick={() => { act(x => plant(x, plantAt, id)); setPlantAt(null); }} />)}</div>{!seeds.length && <Empty>没有灵种，坊市有售</Empty>}</Sheet>}
    {store && <Sheet title="仓库" onClose={() => setStore(false)}>
      <p className="xs dim mb">点仓库中的物品取出；点储物袋中的物品存入（每次 10 个）。</p>
      <div className="grid5 mb">{Object.keys(c.store).map(id => <Slot key={id} item={id} n={c.store[id]} onClick={() => act(x => storeItem(x, id, Math.min(10, c.store[id]), true))} />)}</div>
      <div className="grid5">{Object.keys(p.inv).filter(id => ITEM[id]).map(id => <Slot key={id} item={id} n={p.inv[id]} onClick={() => act(x => storeItem(x, id, Math.min(10, p.inv[id])))} />)}</div>
    </Sheet>}
    {void name}{void setName}
  </Page>;
}
function SmallWorld() {
  const g = useG(), w = g.player.smallWorld, err = canCreateWorld(g), [name, setName] = useState('');
  if (!w) return <Panel title="小世界"><p className="xs dim">炼虚之后，以空间碎片开辟属于自己的小世界：灵脉、生灵、法则可逐步升级，持续产出资源。</p>
    {!err && <><KV k="需要" v={`空间碎片 ×${worldCost(g).shard} · ${fmt(worldCost(g).lingshi)} 灵石`} /><input className="mt" placeholder="小世界之名" value={name} maxLength={8} onChange={e => setName(e.target.value)} /><Btn kind="pri" block className="mt" onClick={() => act(x => createSmallWorld(x, name.trim() || '无名天地'))}>开天辟地</Btn></>}
    {err && <p className="xs red">{err}</p>}</Panel>;
  const y = worldYield(g);
  return <Panel title={`小世界 · ${w.name}`}>
    <KV k="灵脉 / 生灵 / 法则" v={`${w.vein} / ${w.life} / ${w.law}`} /><KV k="待收取" v={`${y.years.toFixed(1)} 年产出 · ${fmt(y.lingshi)} 灵石 · ${Object.keys(y.items).length} 种物产`} />
    <div className="grid3 mt"><Btn sm onClick={() => act(x => upgradeWorld(x, 'vein'))}>扩灵脉</Btn><Btn sm onClick={() => act(x => upgradeWorld(x, 'life'))}>育生灵</Btn><Btn sm onClick={() => act(x => upgradeWorld(x, 'law'))}>立法则</Btn></div>
    <Btn kind="pri" block className="mt" onClick={() => act(x => collectWorld(x))}>收取产出</Btn>
  </Panel>;
}
void useStore;
