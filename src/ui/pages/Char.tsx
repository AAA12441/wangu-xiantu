// 角色相关：角色总览（标签页）、突破、属性、背包、装备、功法、法则、道途、灵宠。
import { FATE_SLOTS, SLOT_META } from '../../data/fate';
import { tierName } from '../../engine/fate';
import { useState } from 'react';
import type { Slot as SlotId, LawId, PathId, AttrKey } from '../../core/types';
import { useStore, act } from '../store';
import { useG, Btn, Bar, Panel, KV, Page, Tabs, Tag, Empty, Sheet, Slot, Px, fmt, pct, modLines, gradeName, equipGradeName, qualityName, useConfirm } from '../kit';
import { MENU_ICON } from '../skin';
import { Assets } from '../../render/assets';
import { playerFace } from '../Hud';
import { realmName, REALMS, PROF_NAMES, lvName, lvOf } from '../../data/realms';
import { ITEM, EQUIP, equipStats, itemName } from '../../data/items';
import { TECH } from '../../data/techniques';
import { ATTR_NAMES, ATTR_DESC, PHYSIQUE, TALENT, ROOT, rootTitle, LAWS, LAW, lawLv, lawNeed, lawTotal, PATHS, PATH, pathLv, pathNeed } from '../../data/traits';
import { BEAST } from '../../data/items';
import { calcStats, playerPower, lifespanOf, ageOfPlayer, equip, unequip, gearOf, collectMods, canUseGrade, removeEquip } from '../../engine/player';
import { breakInfo, attemptBreakthrough, cultRate, profNeed, skillSlots, techFits, xpFull } from '../../engine/cultivate';
import { useItem, setActivity, sellEquip, equipSellPrice } from '../../engine/actions';
import { petCap, feedPet, setActivePet, releasePet, hatch } from '../../engine/pets';
import { ACTIVITY_NAMES } from '../../engine/time';
import { sfx } from '../../audio/audio';

const SLOT_NAMES: Record<SlotId, string> = { weapon: '武器', armor: '护甲', robe: '法衣', accessory: '饰品', flyer: '飞行法器', storage: '储物', treasure: '法宝' };
const SLOTS = Object.keys(SLOT_NAMES) as SlotId[];
const KIND_NAMES: Record<string, string> = { main: '主修功法', attack: '攻击术法', defense: '防御术法', move: '身法', soul: '神魂秘术', forbidden: '禁术', divine: '神通', aux: '辅助', legacy: '传承' };
const CAT_NAMES: Record<string, string> = { all: '全部', pill: '丹药', herb: '灵草', ore: '矿材', core: '妖丹', treasure: '天材地宝', shard: '碎片', talisman: '符箓', array: '阵盘', recipe: '丹方图纸', manual: '秘籍', seed: '灵种', egg: '兽卵', token: '信物', misc: '杂物' };

/** 角色标签页 */
export function CharTab() {
  const g = useG(), p = g.player, s = calcStats(g), open = useStore(x => x.open);
  const links: [string, string, string][] = [['gear', '装备', `${Object.keys(p.equipped).length} 件`], ['bag', '储物袋', `${Object.keys(p.inv).length} 种 · ${p.gear.length} 件法器`], ['techs', '功法', `${Object.keys(p.techs).length} 部`], ['laws', '法则', `共 ${lawTotal(p.laws)} 层`], ['paths', '道途技艺', ''], ['relations', '人际', `${Object.keys(p.rel).length} 人`], ['pets', '灵宠', `${p.pets.length} 只`], ['attrs', '详细属性', '']];
  return <>
    <Panel>
      <div className="row">
        <button type="button" title="点击更换头像" aria-label="更换头像" onClick={() => act(x => { x.player.portrait = (x.player.portrait + 1) % 17; })} style={{ border: '2px solid #000', boxShadow: '0 0 0 2px var(--gold)', background: '#000', flex: 'none', padding: 0, cursor: 'pointer' }}><Px id={playerFace(g)} scale={0.75} /></button>
        <div className="grow">
          <div className="lg b">{p.name} {p.titles[0] && <Tag tone="gold">{p.titles[0]}</Tag>}</div>
          <div className="gold">{realmName(p.realm, p.stage)}</div>
          <div className="xs dim">{ageOfPlayer(g)} 岁 / 寿元 {lifespanOf(g)} · {rootTitle(p.roots)} · {PHYSIQUE[p.physique]?.name}{p.fate && <> · 命格 <span className="gold">{p.fate.grade}</span></>}</div>
          <div className="xs">战力 <b className="gold">{fmt(playerPower(g))}</b> · {ACTIVITY_NAMES[p.activity.kind]}</div>
        </div>
      </div>
      <div className="grid4 mt xs c">
        <div>攻 <b>{fmt(s.atk)}</b></div><div>防 <b>{fmt(s.def)}</b></div><div>速 <b>{fmt(s.spd)}</b></div><div>识 <b>{fmt(s.sense)}</b></div>
      </div>
      <div className="row wrap gap4 mt">{(Object.keys(ATTR_NAMES) as AttrKey[]).map(k => <Tag key={k}>{ATTR_NAMES[k]} {p.attrs[k]}</Tag>)}</div>
    </Panel>
    {links.map(([id, name, sub]) => <button key={id} type="button" className="li" onClick={() => open(id)}>{MENU_ICON[id] && Assets.has(MENU_ICON[id]) && <Px id={MENU_ICON[id]} scale={0.5} />}<span className="grow b">{name}</span><span className="xs dim">{sub}</span><span className="gold">›</span></button>)}
  </>;
}

export function BreakPage() {
  const g = useG(), p = g.player, [pills, setPills] = useState<string[]>([]), [confirm, ask] = useConfirm();
  const bi = breakInfo(g, pills), avail = breakInfo(g, []).pills;
  const go = () => { sfx('bell'); act(x => { const ok = attemptBreakthrough(x, pills); void ok; }); setPills([]); useStore.getState().back(); };
  return <Page title="突破">
    <Panel title={bi.major ? `冲击大境界 · ${REALMS[bi.toRealm]?.name ?? ''}` : '小境界突破'} right={realmName(p.realm, p.stage) + ' → ' + (REALMS[bi.toRealm] ? realmName(bi.toRealm, bi.toStage) : '—')}>
      <div className="c" style={{ margin: '8px 0' }}><div className="xs dim">成功率</div><div style={{ fontSize: 34, fontWeight: 900 }} className={bi.chance >= 0.6 ? 'jade' : bi.chance >= 0.3 ? 'gold' : 'red'}>{pct(bi.chance)}</div></div>
      {bi.parts.map((x, i) => <KV key={i} k={x.name} v={(i === 0 ? '' : x.v >= 0 ? '+' : '') + pct(x.v)} cls={i === 0 ? '' : x.v >= 0 ? 'jade' : 'red'} />)}
      {bi.trib && <p className="sm red mt">此次突破将引来「{bi.trib && (REALMS[bi.toRealm]?.trib ? '天劫' : '')}」——需逐重抵御，失败可能身死道消。</p>}
      {bi.ascend && <p className="sm gold mt">此地为飞升台，突破成功即可飞升上界。</p>}
      {bi.blockers.map(b => <p key={b} className="sm red">✕ {b}</p>)}
    </Panel>
    {bi.major && <Panel title="辅助丹药" right="大境界可选">
      {avail.length ? <div className="row wrap">{avail.map(id => <button key={id} type="button" onClick={() => setPills(pills.includes(id) ? pills.filter(x => x !== id) : [...pills, id])} className="col gap4" style={{ alignItems: 'center' }}><Slot item={id} n={p.inv[id]} on={pills.includes(id)} /><span className="xs">{ITEM[id]?.name}</span></button>)}</div> : <Empty>没有对应此境界的突破丹药。可在坊市、拍卖会、宗门宝库或炼丹获得。</Empty>}
    </Panel>}
    <Panel title="失败的代价"><p className="xs dim">{bi.major ? '大境界失败：修为倒退、道基受损、心魔滋生、可能重伤，极低概率走火入魔。连续失败成功率会小幅上升（积累经验）。' : '小境界失败：损失部分修为，轻微心魔。'}</p></Panel>
    <div style={{ padding: 8 }}><Btn kind="pri" block disabled={!bi.can} onClick={() => bi.chance < 0.3 ? ask(`成功率只有 ${pct(bi.chance)}，确定强行冲关吗？`, go, true) : go()}>{bi.can ? '冲击瓶颈' : '尚不能突破'}</Btn></div>
    {confirm}
  </Page>;
}

export function AttrsPage() {
  const g = useG(), p = g.player, s = calcStats(g), m = collectMods(g), r = cultRate(g);
  return <Page title="详细属性">
    <Panel title="战斗属性">
      <div className="grid2"><div>
        <KV k="气血" v={fmt(s.hp)} /><KV k="灵力" v={fmt(s.mp)} /><KV k="攻击" v={fmt(s.atk)} /><KV k="防御" v={fmt(s.def)} /><KV k="身法" v={fmt(s.spd)} /><KV k="神识" v={fmt(s.sense)} /></div><div>
        <KV k="暴击" v={pct(s.crit)} /><KV k="暴伤" v={pct(s.critDmg)} /><KV k="闪避" v={pct(s.dodge)} /><KV k="命中" v={pct(s.hit)} /><KV k="法则压制" v={pct(s.lawPower)} /><KV k="吸血" v={pct(s.leech)} /></div></div>
    </Panel>
    <Panel title="修炼效率" right={'×' + r.total.toFixed(2)}>{r.parts.map((x, i) => <KV key={i} k={x.name} v={'×' + x.v.toFixed(2)} />)}</Panel>
    {p.fate && <Panel title="命格" right={`${p.fate.grade} · ${p.fate.score}`}>
      <p className="xs fate-text">{p.fate.text}</p>
      <div className="row wrap gap4 mt">{FATE_SLOTS.map(k => <span key={k} className={`tag ft${p.fate!.tiers[k] ?? 0}`} style={{ color: 'var(--fc)' }}>{SLOT_META[k].name}·{tierName(p.fate!.tiers[k] ?? 0)}</span>)}</div>
      {p.fate.underdog && <p className="xs jade mt">逆命之路：每突破一个大境界，修炼与突破加成继续增长。</p>}
    </Panel>}
    <Panel title="资质">{(Object.keys(ATTR_NAMES) as AttrKey[]).map(k => <KV key={k} k={<>{ATTR_NAMES[k]} <span className="xs">{ATTR_DESC[k]}</span></>} v={p.attrs[k]} />)}</Panel>
    <Panel title="根基">
      <KV k="灵根" v={p.roots.length ? p.roots.map(x => `${ROOT[x.elem].name}${x.purity}`).join(' ') : '无'} />
      <KV k="体质" v={PHYSIQUE[p.physique]?.name} /><p className="xs jade">{PHYSIQUE[p.physique]?.mech}</p><p className="xs red">{PHYSIQUE[p.physique]?.limit}</p>
      <KV k="天赋" v={p.talents.map(t => TALENT[t]?.name).join('、')} />
      <KV k="道基" v={Math.round(p.foundation)} /><KV k="心境" v={Math.round(p.mood)} /><KV k="心魔" v={Math.round(p.demon)} /><KV k="丹毒" v={Math.round(p.toxin)} /><KV k="伤势" v={Math.round(p.injury)} />
      <KV k="正道声望 / 魔道声望 / 名望" v={`${p.rep.righteous} / ${p.rep.demonic} / ${p.rep.fame}`} /><KV k="因果业力" v={p.karma} />
      {p.legacy && <KV k="轮回" v={`第 ${p.legacy.life} 世`} />}
    </Panel>
    <Panel title="全部加成">{modLines(m).map((l, i) => <p key={i} className="sm">{l}</p>)}{!modLines(m).length && <Empty>暂无</Empty>}</Panel>
    {p.buffs.length > 0 && <Panel title="状态">{p.buffs.map(b => <KV key={b.id} k={b.name} v={`剩 ${Math.max(0, Math.ceil(b.until - g.day))} 天`} />)}</Panel>}
  </Page>;
}

export function BagPage() {
  const g = useG(), p = g.player, [cat, setCat] = useState('all'), [sel, setSel] = useState<string | null>(null), [selE, setSelE] = useState<number | null>(null);
  const ids = Object.keys(p.inv).filter(id => p.inv[id] > 0 && ITEM[id] && (cat === 'all' || ITEM[id].cat === cat)).sort((a, b) => ITEM[b].grade - ITEM[a].grade || a.localeCompare(b));
  const cats = ['all', ...new Set(Object.keys(p.inv).map(id => ITEM[id]?.cat).filter(Boolean) as string[])];
  const d = sel ? ITEM[sel] : undefined;
  const loose = p.gear.filter(e => !Object.values(p.equipped).includes(e.uid));
  return <Page title="储物袋" right={<span className="xs gold">{fmt(p.lingshi)} 灵石</span>}>
    <Tabs items={[...cats.map(c => [c, CAT_NAMES[c] ?? c] as [string, string]), ['gear', '法器']]} value={cat} onChange={setCat} />
    {cat === 'gear' ? <div className="grid5" style={{ padding: 8 }}>{loose.map(e => <Slot key={e.uid} equip={e} onClick={() => setSelE(e.uid)} />)}{!loose.length && <Empty>没有闲置法器</Empty>}</div>
      : <div className="grid5" style={{ padding: 8 }}>{ids.map(id => <Slot key={id} item={id} n={p.inv[id]} onClick={() => setSel(id)} />)}{!ids.length && <Empty>空空如也</Empty>}</div>}
    {d && sel && <Sheet title={d.name} onClose={() => setSel(null)}>
      <div className="row mb"><Slot item={sel} n={p.inv[sel]} /><div className="grow"><span className={`g${d.grade}`}>{gradeName(d.grade)}</span> · {CAT_NAMES[d.cat]} · 持有 {p.inv[sel] ?? 0}<div className="xs dim">参考价 {fmt(d.price)} 灵石</div></div></div>
      <p className="sm mb">{d.desc}</p>{d.from && <p className="xs dim mb">来源：{d.from}</p>}{d.toxin ? <p className="xs red">丹毒 +{d.toxin}</p> : null}
      {d.use && <Btn kind="pri" block onClick={() => { act(x => useItem(x, sel)); if (!(g.player.inv[sel] > 0)) setSel(null); }}>使用</Btn>}
      {d.use && (p.inv[sel] ?? 0) > 1 && d.use.t !== 'learn' && d.use.t !== 'recipe' && <Btn block className="mt" onClick={() => { const n = Math.min(10, p.inv[sel]); for (let i = 0; i < n; i++) { const r = useItem(g, sel); if (!r.ok) break; } useStore.getState().bump(); if (!(g.player.inv[sel] > 0)) setSel(null); }}>连续使用（至多 10）</Btn>}
      {d.cat === 'egg' && <Btn kind="pri" block onClick={() => { act(x => hatch(x, sel)); setSel(null); }}>孵化</Btn>}
    </Sheet>}
    {selE !== null && <EquipSheet uid={selE} onClose={() => setSelE(null)} />}
  </Page>;
}
function EquipSheet({ uid, onClose }: { uid: number; onClose: () => void }) {
  const g = useG(), p = g.player, e = p.gear.find(x => x.uid === uid), [confirm, ask] = useConfirm(), open = useStore(s => s.open);
  if (!e) return null; const d = EQUIP[e.def]; if (!d) return null;
  const st = equipStats(d, e.q, e.lv, e.refine), on = Object.values(p.equipped).includes(uid);
  return <Sheet title={d.name} onClose={onClose}>
    <div className="row mb"><Slot equip={e} /><div className="grow"><span className={`g${d.grade}`}>{equipGradeName(d.grade)}</span> · <span className={`q${e.q}`}>{qualityName(e.q)}</span> · {SLOT_NAMES[d.slot]}{e.lv > 0 && <span className="gold"> +{e.lv}</span>}{e.refine > 0 && <span className="purple"> 祭炼{e.refine}</span>}
      <div className="xs dim">需求 {REALMS[d.reqRealm]?.name} · 耐久 {e.dur}/{e.maxDur}{e.natal ? ' · 本命' : e.bound ? ' · 已认主' : ''}</div></div></div>
    <p className="sm mb">{d.desc}</p>
    {e.identified ? <>
      <div className="grid2 sm">{st.atk ? <KV k="攻击" v={fmt(st.atk)} /> : null}{st.def ? <KV k="防御" v={fmt(st.def)} /> : null}{st.hp ? <KV k="气血" v={fmt(st.hp)} /> : null}{st.spd ? <KV k="身法" v={fmt(st.spd)} /> : null}</div>
      {modLines(st.mods).map((l, i) => <p key={i} className="xs jade">{l}</p>)}
      {e.affixes.length > 0 && <div className="mt">{e.affixes.map((a, i) => <p key={i} className="xs blue">◆ {modLines({ [a.k]: a.v } as never)[0]}</p>)}</div>}
      {d.skill && <p className="xs gold mt">器技「{d.skillName ?? '法宝神通'}」</p>}
      {e.spirit && <p className="xs purple">器灵「{e.spirit.name}」Lv{e.spirit.lv} · {e.spirit.trait}</p>}
    </> : <p className="sm red">未鉴定：属性不明，无法装备。</p>}
    <div className="grid2 mt">
      {on ? <Btn onClick={() => { act(x => unequip(x, d.slot)); onClose(); }}>卸下</Btn> : <Btn kind="pri" disabled={!e.identified} onClick={() => { const err = equip(g, uid); if (err) useStore.getState().say(err, true); else { sfx('equip'); useStore.getState().bump(); onClose(); } }}>装备</Btn>}
      <Btn onClick={() => { onClose(); open('craft', 'equip:' + uid); }}>炼器处理</Btn>
      {!on && !e.natal && <Btn kind="ghost" onClick={() => ask(`将「${d.name}」卖给附近商铺，得 ${fmt(equipSellPrice(g, e))} 灵石？`, () => { act(x => sellEquip(x, uid)); onClose(); })}>出售</Btn>}
      {!on && !e.natal && <Btn kind="danger" onClick={() => ask(`销毁「${d.name}」？不可撤销。`, () => { act(x => removeEquip(x, uid)); onClose(); }, true)}>丢弃</Btn>}
    </div>
    {!canUseGrade(p, d.grade) && <p className="xs red mt">境界不足以催动此宝，强行装备效果大减。</p>}
    {confirm}
  </Sheet>;
}
export function GearPage() {
  const g = useG(), p = g.player, [sel, setSel] = useState<number | null>(null), [pick, setPick] = useState<SlotId | null>(null);
  return <Page title="装备">
    <div className="col" style={{ padding: 8 }}>{SLOTS.map(sl => { const e = gearOf(p, sl), d = e && EQUIP[e.def]; return <div key={sl} className="li" style={{ margin: 0, width: '100%' }}>
      <Slot equip={e} empty={SLOT_NAMES[sl]} onClick={() => e ? setSel(e.uid) : setPick(sl)} />
      <div className="grow">{d ? <><div className={`b g${d.grade}`}>{d.name}{e.lv ? ` +${e.lv}` : ''}</div><div className="xs dim">{SLOT_NAMES[sl]} · <span className={`q${e.q}`}>{qualityName(e.q)}</span> · 耐久 {e.dur}/{e.maxDur}</div></> : <span className="dim sm">{SLOT_NAMES[sl]}：空</span>}</div>
      <Btn sm kind="ghost" onClick={() => setPick(sl)}>更换</Btn></div>; })}</div>
    {sel !== null && <EquipSheet uid={sel} onClose={() => setSel(null)} />}
    {pick && <Sheet title={`选择${SLOT_NAMES[pick]}`} onClose={() => setPick(null)}>
      {p.gear.filter(e => EQUIP[e.def]?.slot === pick).map(e => { const d = EQUIP[e.def]; return <button key={e.uid} type="button" className="li" style={{ margin: '4px 0', width: '100%' }} onClick={() => { setPick(null); setSel(e.uid); }}><Slot equip={e} size={40} /><span className={`grow g${d.grade}`}>{d.name}{e.lv ? ` +${e.lv}` : ''}</span><span className="xs dim">{Object.values(p.equipped).includes(e.uid) ? '装备中' : e.identified ? qualityName(e.q) : '未鉴定'}</span></button>; })}
      {!p.gear.some(e => EQUIP[e.def]?.slot === pick) && <Empty>没有此类法器</Empty>}
    </Sheet>}
  </Page>;
}
export function TechsPage() {
  const g = useG(), p = g.player, [sel, setSel] = useState<string | null>(null);
  const ids = Object.keys(p.techs).filter(id => TECH[id]).sort((a, b) => (a === p.mainTech ? -1 : b === p.mainTech ? 1 : TECH[b].grade - TECH[a].grade));
  const d = sel ? TECH[sel] : undefined, t = sel ? p.techs[sel] : undefined, slots = skillSlots(p);
  const toggleBar = (id: string) => act(x => { const bar = x.player.skillBar; if (bar.includes(id)) x.player.skillBar = bar.filter(b => b !== id); else if (bar.length < slots) bar.push(id); else return { ok: false, msg: `技能栏已满（${slots} 格）` }; return { ok: true, msg: '' }; });
  return <Page title="功法">
    <Panel title="技能栏" right={`${p.skillBar.length}/${slots}`}><div className="row wrap gap4">{p.skillBar.map(id => <Tag key={id} tone="gold">{TECH[id]?.name}</Tag>)}{!p.skillBar.length && <span className="xs dim">战斗中可用的术法。点下方功法加入。</span>}</div></Panel>
    {ids.map(id => { const x = TECH[id], tp = p.techs[id]; return <button key={id} type="button" className={`li ${id === p.mainTech ? 'on' : ''}`} onClick={() => setSel(id)}>
      <div className="grow"><div className="b"><span className={`g${x.grade}`}>《{x.name}》</span> <span className="xs dim">{gradeName(x.grade)} · {KIND_NAMES[x.kind]}</span>{id === p.mainTech && <Tag tone="gold">主修</Tag>}{p.skillBar.includes(id) && <Tag>技能栏</Tag>}</div>
        <Bar thin v={tp.exp} max={profNeed(x.grade, tp.lv)} color="var(--gold)" /><div className="xs dim">{PROF_NAMES[tp.lv]}</div></div></button>; })}
    {!ids.length && <Empty>尚未习得任何功法。坊市、宗门藏经阁、奇遇与传承都能获得。</Empty>}
    {d && t && sel && <Sheet title={`《${d.name}》`} onClose={() => setSel(null)}>
      <p className="xs mb"><span className={`g${d.grade}`}>{gradeName(d.grade)}</span> · {KIND_NAMES[d.kind]} · {PROF_NAMES[t.lv]}（{fmt(t.exp)}/{fmt(profNeed(d.grade, t.lv))}）{d.elem && ` · ${d.elem}`}</p>
      <p className="sm mb">{d.desc}</p>
      {d.cult && <p className="xs jade">修炼倍率 ×{d.cult}{!techFits(p, sel) && <span className="red">（与灵根不合，效率六成）</span>}</p>}
      {modLines(d.mods).map((l, i) => <p key={i} className="xs jade">{l}（随熟练度提升）</p>)}
      {d.skill && <p className="xs gold">术法：威力 {pct(d.skill.power)} · 灵力 {pct(d.skill.mp)} · 冷却 {d.skill.cd} 回合 {d.skill.lifeCost ? `· 折寿 ${d.skill.lifeCost} 年` : ''}</p>}
      <div className="grid2 mt">
        {d.kind === 'main' && sel !== p.mainTech && <Btn kind="pri" onClick={() => act(x => { x.player.mainTech = sel; return { ok: true, msg: `改修《${d.name}》` }; })}>设为主修</Btn>}
        {d.skill && <Btn onClick={() => toggleBar(sel)}>{p.skillBar.includes(sel) ? '移出技能栏' : '加入技能栏'}</Btn>}
        <Btn kind={p.activity.kind === 'comprehend' && p.activity.tech === sel ? 'jade' : undefined} onClick={() => act(x => setActivity(x, { kind: 'comprehend', tech: sel }))}>参悟修习</Btn>
        <Btn kind="ghost" onClick={() => { setSel(null); useStore.getState().open('craft', 'deduce:' + sel); }}>推演</Btn>
      </div>
    </Sheet>}
  </Page>;
}
export function LawsPage() {
  const g = useG(), p = g.player, [tab, setTab] = useState<'laws' | 'paths'>(useStore.getState().pages[useStore.getState().pages.length - 1]?.id === 'paths' ? 'paths' : 'laws');
  const nextReq = REALMS[p.realm + 1]?.lawReq;
  return <Page title={tab === 'laws' ? '法则' : '道途技艺'}>
    <Tabs items={[['laws', '天地法则'], ['paths', '道途技艺']]} value={tab} onChange={setTab} />
    {tab === 'laws' ? <>
      <Panel title="法则感悟" right={`共 ${lawTotal(p.laws)} 层${nextReq ? ` · 下一境界需 ${nextReq}` : ''}`}><p className="xs dim">化神之后，可在灵气充沛或特殊之地参悟法则。每 1/3/5/7/9 层解锁一项能力。</p></Panel>
      {LAWS.map(l => { const lv = lawLv(p.laws[l.id]); let left = p.laws[l.id] ?? 0; for (let i = 0; i < lv; i++) left -= lawNeed(i); return <div key={l.id} className="li" style={{ display: 'block' }}>
        <div className="row sb"><span className="b">{l.name}之道 <span className="gold xs">{lv} 层</span></span><Btn sm kind={p.activity.kind === 'law' && p.activity.law === l.id ? 'jade' : undefined} onClick={() => act(x => setActivity(x, { kind: 'law', law: l.id as LawId }))}>参悟</Btn></div>
        {lv < 9 && <Bar thin v={left} max={lawNeed(lv)} color="var(--purple)" />}
        <p className="xs dim">{l.desc}</p>{l.perks.map((k, i) => <p key={i} className={`xs ${lv >= [1, 3, 5, 7, 9][i] ? 'jade' : 'dim'}`}>{[1, 3, 5, 7, 9][i]}层：{k}</p>)}</div>; })}
      {void LAW}
    </> : <>
      {PATHS.map(x => { const lv = pathLv(p.paths[x.id]); let left = p.paths[x.id] ?? 0; for (let i = 0; i < lv; i++) left -= pathNeed(i); return <div key={x.id} className="li" style={{ display: 'block' }}>
        <div className="row sb"><span className="b">{x.name} <span className="gold xs">{lv} 级</span></span><Btn sm kind={p.activity.kind === 'train' && p.activity.path === x.id ? 'jade' : undefined} onClick={() => act(y => setActivity(y, { kind: 'train', path: x.id as PathId }))}>修习</Btn></div>
        {lv < 9 && <Bar thin v={left} max={pathNeed(lv)} color="var(--blue)" />}
        <p className="xs dim">{x.desc}</p>{x.perks.map((k, i) => <p key={i} className={`xs ${lv >= [1, 3, 5, 7, 9][i] ? 'jade' : 'dim'}`}>{[1, 3, 5, 7, 9][i]}级：{k}</p>)}</div>; })}
      {void PATH}
    </>}
  </Page>;
}
export function PetsPage() {
  const g = useG(), p = g.player, [sel, setSel] = useState<number | null>(null), [confirm, ask] = useConfirm();
  const pet = p.pets.find(x => x.uid === sel), foods = Object.keys(p.inv).filter(id => ['core', 'herb'].includes(ITEM[id]?.cat ?? ''));
  return <Page title="灵宠" right={<span className="xs dim">{p.pets.length}/{petCap(g)}</span>}>
    {p.pets.map(x => <button key={x.uid} type="button" className={`li ${p.activePet === x.uid ? 'on' : ''}`} onClick={() => setSel(x.uid)}>
      {BEAST[x.beast] && <Px id={BEAST[x.beast].art} scale={1} />}<div className="grow"><div className="b">{x.name} <span className="xs dim">{BEAST[x.beast]?.name} · {lvName(x.lv)}</span></div><div className="xs dim">忠诚 {x.loyalty}{p.activePet === x.uid ? ' · 出战中' : ''}</div></div></button>)}
    {!p.pets.length && <Empty>还没有灵宠。兽卵可在秘境、坊市获得，御兽之道能驯服野兽。</Empty>}
    {pet && <Sheet title={pet.name} onClose={() => setSel(null)}>
      <p className="sm mb">{BEAST[pet.beast]?.desc}</p><KV k="等级" v={lvName(pet.lv)} /><KV k="忠诚" v={pet.loyalty} />
      <div className="grid2 mt"><Btn kind="pri" onClick={() => act(x => setActivePet(x, p.activePet === pet.uid ? undefined : pet.uid))}>{p.activePet === pet.uid ? '休息' : '出战'}</Btn>
        <Btn kind="danger" onClick={() => ask(`放生「${pet.name}」？`, () => { act(x => releasePet(x, pet.uid)); setSel(null); }, true)}>放生</Btn></div>
      <p className="xs dim mt">喂食：</p><div className="row wrap">{foods.map(id => <Slot key={id} item={id} n={p.inv[id]} size={44} onClick={() => act(x => feedPet(x, pet.uid, id))} />)}{!foods.length && <span className="xs dim">没有妖丹或灵草</span>}</div>
    </Sheet>}
    {confirm}
  </Page>;
}
void itemName; void lvOf; void xpFull;
