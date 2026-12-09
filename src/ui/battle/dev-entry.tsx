// 临时调试入口（验证完即删除）
import { createRoot } from 'react-dom/client';
import { BattleView } from './BattleView';
import { dummyFighter, makeDummySetup } from '../../engine/combat';
import type { BattleSetup } from '../../core/types';

const q = new URLSearchParams(location.search);
const look = (sex: 0 | 1, outfit: string, c1: string, c2: string, weapon: string, aura: number) => ({ sex, skin: 1, hair: sex ? 1 : 0, hairColor: 0, outfit, c1, c2, weapon, aura, auraColor: '#7fe0d0' });
function setupOf(): BattleSetup {
  const s = q.get('s') ?? 'boss';
  const base = makeDummySetup();
  base.allies[0].look = look(0, 'robe', '#2f6f72', '#f3dc9a', 'sword', 2);
  if (s === 'boss') return base;
  if (s === 'duel') {
    const foe = dummyFighter('厉无咎', 1, 22, 'fire', { npc: 7, look: look(0, 'demon', '#4a1018', '#b58cff', 'blade', 3) });
    return { ...base, title: '狭路相逢', kind: 'duel', allies: [base.allies[0]], enemies: [foe], bg: 'scene_forest', canTalk: true, terrain: undefined };
  }
  if (s === 'high') {
    const me = { ...base.allies[0], lv: 60, realm: 15 }, foe = dummyFighter('天魔', 1, 60, 'dark', { look: look(1, 'demon', '#1a1428', '#e0624f', 'staff', 4) });
    me.stats = foe.stats; me.skills = [...me.skills, { id: 'x', name: '混沌归墟', skill: { power: 2, mp: 0.1, cd: 2, target: 'all', kind: 'dmg', elem: 'chaos', fx: 'chaos' } }];
    return { ...base, title: '仙魔之争', kind: 'duel', allies: [me], enemies: [foe], bg: 'scene_star', canTalk: true, terrain: undefined };
  }
  // multi：4 对 4，含缺失素材
  const fxs = ['thunder', 'quake', 'void', 'soul', 'array', 'treasure', 'time', 'light', 'poison', 'wind', 'beam', 'orb', 'bolt', 'frost', 'dark'];
  const mk = (n: string, side: 0 | 1, lv: number, el: any, over: any, k: number) => {
    const f = dummyFighter(n, side, lv, el, over);
    f.skills = f.skills.map((x, j) => ({ ...x, skill: { ...x.skill, fx: j < 2 ? fxs[(k * 2 + j) % fxs.length] : x.skill.fx } }));
    return f;
  };
  return {
    ...base, title: '乱战', kind: 'melee', bg: q.get('nobg') ? 'nope' : 'scene_ruin', canTalk: true,
    allies: [{ ...base.allies[0] }, mk('小白', 0, 20, 'ice', { isBeast: true, pet: true, art: 'beast_wolf' }, 1), mk('师妹', 0, 21, 'wood', { look: look(1, 'fayi', '#7fb4ec', '#fff6d8', 'fan', 1) }, 2), mk('无相', 0, 21, 'light', {}, 3)],
    enemies: [mk('魔修甲', 1, 21, 'dark', { look: look(0, 'demon', '#4a1018', '#b58cff', 'blade', 1) }, 4), mk('石傀', 1, 20, 'earth', { isBeast: true, art: 'beast_golem' }, 5), mk('幽魂', 1, 20, 'soul', { isBeast: true, art: 'beast_ghost' }, 6), mk('缺图兽', 1, 20, 'thunder', { isBeast: true, art: 'missing_art' }, 7)],
  };
}
const items = [
  { id: 'pill_heal2', name: '回春丹', icon: 'item_p_heal', n: 3, skill: { power: 2, mp: 0, cd: 0, target: 'self', kind: 'heal', elem: 'wood', fx: 'heal' } as const },
  { id: 'talisman_fire', name: '烈火符', icon: 'item_m_rune', n: 2, skill: { power: 2.2, mp: 0, cd: 0, target: 'one', kind: 'dmg', elem: 'fire', fx: 'flame' } as const },
];
function App() {
  return (
    <div style={{ width: '100%', height: '100%' }}>
      <BattleView setup={setupOf()} seed={Number(q.get('seed') ?? 7)} auto={q.get('auto') === '1'} speed={Number(q.get('speed') ?? 1)} items={items}
        onSettings={(a, s) => { (window as any).__settings = [a, s]; }} onDone={r => { (window as any).__done = r; document.title = 'done:' + r.outcome; }} />
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
