// 交易：坊市（买卖物品、法器、功法）与拍卖会。
import { useState } from 'react';
import { act } from '../store';
import { useG, Btn, Page, Tabs, Slot, Sheet, Empty, KV, fmt, gradeName, equipGradeName, qualityName } from '../kit';
import { ITEM, EQUIP, itemName } from '../../data/items';
import { TECH } from '../../data/techniques';
import { REGION } from '../../data/regions';
import { buy, sell, buyPrice, sellPrice, shopEquips, buyEquip, shopTechs, buyTech, auctionBid, hasMarket } from '../../engine/actions';
import { marketStock, isBlackGood } from '../../engine/world';
import { sfx } from '../../audio/audio';

export function MarketPage() {
  const g = useG(), p = g.player, [tab, setTab] = useState<'buy' | 'sell' | 'gear' | 'tech'>('buy'), [sel, setSel] = useState<{ id: string; side: 'buy' | 'sell' } | null>(null), [n, setN] = useState(1);
  if (!hasMarket(g)) return <Page title="坊市"><Empty>此地没有坊市。</Empty></Page>;
  const stock = marketStock(g, p.loc), mine = Object.keys(p.inv).filter(id => p.inv[id] > 0 && ITEM[id]).sort((a, b) => ITEM[b].grade - ITEM[a].grade);
  const d = sel ? ITEM[sel.id] : undefined, max = sel ? (sel.side === 'buy' ? Math.min(stock.find(s => s.item === sel.id)?.n ?? 0, Math.floor(p.lingshi / Math.max(1, buyPrice(g, sel.id)))) : p.inv[sel.id] ?? 0) : 0;
  const price = sel ? (sel.side === 'buy' ? buyPrice(g, sel.id) : sellPrice(g, sel.id)) : 0;
  return <Page title={`${REGION[p.loc].name} · 坊市`} right={<span className="xs gold">{fmt(p.lingshi)}</span>}>
    <Tabs items={[['buy', '购买'], ['sell', '出售'], ['gear', '法器铺'], ['tech', '功法阁']]} value={tab} onChange={setTab} />
    {tab === 'buy' && <div className="col gap4" style={{ padding: 8 }}>{stock.map(s => <button key={s.item} type="button" className="li" style={{ margin: 0, width: '100%' }} onClick={() => { setSel({ id: s.item, side: 'buy' }); setN(1); }}>
      <Slot item={s.item} size={44} /><div className="grow"><div className={`b g${ITEM[s.item]?.grade}`}>{itemName(s.item)}{isBlackGood(p.loc, s.item) && <span className="xs red"> 黑货</span>}</div><div className="xs dim">存货 {s.n}</div></div><span className="gold sm">{fmt(buyPrice(g, s.item))}</span></button>)}{!stock.length && <Empty>货架空空</Empty>}</div>}
    {tab === 'sell' && <div className="col gap4" style={{ padding: 8 }}>{mine.map(id => <button key={id} type="button" className="li" style={{ margin: 0, width: '100%' }} onClick={() => { setSel({ id, side: 'sell' }); setN(1); }}>
      <Slot item={id} n={p.inv[id]} size={44} /><div className="grow"><div className={`b g${ITEM[id].grade}`}>{ITEM[id].name}</div><div className="xs dim">持有 {p.inv[id]}</div></div><span className="jade sm">{fmt(sellPrice(g, id))}</span></button>)}{!mine.length && <Empty>没有可卖的东西</Empty>}</div>}
    {tab === 'gear' && <div className="col gap4" style={{ padding: 8 }}>{shopEquips(g).map(e => { const ed = EQUIP[e.def]; return <div key={e.key} className="li" style={{ margin: 0, width: '100%' }}>
      <Slot item={e.def} size={44} /><div className="grow"><div className={`b g${ed.grade}`}>{ed.name}</div><div className="xs dim">{equipGradeName(ed.grade)} · <span className={`q${e.q}`}>{qualityName(e.q)}</span></div><div className="xs dim">{ed.desc}</div></div>
      <Btn sm kind="pri" disabled={p.lingshi < e.price} onClick={() => { act(x => buyEquip(x, e.key)); sfx('coin'); }}>{fmt(e.price)}</Btn></div>; })}{!shopEquips(g).length && <Empty>法器铺今日无货</Empty>}</div>}
    {tab === 'tech' && <div className="col gap4" style={{ padding: 8 }}>{shopTechs(g).map(t => { const td = TECH[t.id]; return <div key={t.id} className="li" style={{ margin: 0, width: '100%', display: 'block' }}>
      <div className="row sb"><span className={`b g${td.grade}`}>《{td.name}》</span><Btn sm kind="pri" disabled={!!p.techs[t.id] || p.lingshi < t.price} onClick={() => act(x => buyTech(x, t.id))}>{p.techs[t.id] ? '已学' : fmt(t.price)}</Btn></div>
      <div className="xs dim">{gradeName(td.grade)} · {td.desc}</div></div>; })}{!shopTechs(g).length && <Empty>此处不售功法</Empty>}</div>}
    {sel && d && <Sheet title={d.name} onClose={() => setSel(null)}>
      <div className="row mb"><Slot item={sel.id} /><div className="grow sm">{gradeName(d.grade)} · 单价 <b className="gold">{fmt(price)}</b><div className="xs dim">参考价 {fmt(d.price)}（物价随供需浮动）</div></div></div>
      <p className="sm mb">{d.desc}</p>
      <div className="row mb"><Btn sm onClick={() => setN(Math.max(1, n - 1))}>-</Btn><input type="number" value={n} min={1} max={Math.max(1, max)} onChange={e => setN(Math.max(1, Math.min(Math.max(1, max), +e.target.value || 1)))} style={{ textAlign: 'center' }} /><Btn sm onClick={() => setN(Math.min(Math.max(1, max), n + 1))}>+</Btn><Btn sm onClick={() => setN(Math.max(1, max))}>最多</Btn></div>
      <KV k="合计" v={fmt(price * n)} />
      <Btn kind="pri" block className="mt" disabled={max < 1} onClick={() => { act(x => sel.side === 'buy' ? buy(x, sel.id, n) : sell(x, sel.id, n)); sfx('coin'); setSel(null); }}>{sel.side === 'buy' ? '购买' : '出售'}</Btn>
    </Sheet>}
  </Page>;
}
export function AuctionPage() {
  const g = useG(), a = g.world.auction, here = a && a.region === g.player.loc;
  return <Page title="拍卖会">
    {!a ? <Empty>近期没有拍卖会。大城每隔一段时间举办一次，消息会出现在天下大事中。</Empty> : !here ? <Empty>拍卖会正在{REGION[a.region]?.name}举行。</Empty> :
      <div className="col gap4" style={{ padding: 8 }}>{a.lots.map(l => { const name = l.item ? itemName(l.item) : l.equip ? EQUIP[l.equip.def]?.name : '?'; return <div key={l.id} className="li" style={{ margin: 0, width: '100%' }}>
        {l.item ? <Slot item={l.item} n={l.n} size={44} /> : <Slot equip={l.equip} size={44} />}
        <div className="grow"><div className="b">{name}{l.n > 1 ? ` ×${l.n}` : ''}</div><div className="xs dim">底价 {fmt(l.base)} · 当前 {fmt(l.bid)}{l.bidder === 'player' ? '（你）' : ''}</div></div>
        {l.sold ? <span className="xs dim">{l.bidder === 'player' ? '已得手' : '已落槌'}</span> : <Btn sm kind="pri" onClick={() => act(x => auctionBid(x, l.id))}>竞价</Btn>}</div>; })}</div>}
  </Page>;
}
