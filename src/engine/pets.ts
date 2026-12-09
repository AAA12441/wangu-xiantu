// 灵兽：孵化灵兽蛋、喂养成长、出战。
import type { GameState } from '../core/types';
import { BEAST, ITEM, beastName } from '../data/items';
import { lvOf } from '../data/realms';
import { takeItem, hasPerk, addPath } from './player';
import { caveHere } from './cave';
import type { Res } from './actions';
const OK = (msg: string): Res => ({ ok: true, msg }), NO = (msg: string): Res => ({ ok: false, msg });
export const petCap = (g: GameState) => 1 + (hasPerk(g.player, 'beast', 2) ? 1 : 0) + Math.max(...g.player.caves.map(c => c.b.beast ?? 0), 0);
export function hatch(g: GameState, egg: string): Res { const p = g.player, id = egg.replace(/^egg_/, ''); if (!BEAST[id] || !ITEM[egg]) return NO('这不是灵兽蛋'); if (p.pets.length >= petCap(g)) return NO('灵兽数量已达上限（灵兽栏、御兽之道可提升）'); if (!takeItem(g, egg, 1)) return NO('没有这枚蛋'); const pet = { uid: g.nextUid++, beast: id, name: beastName(id, 1, 'normal'), lv: Math.max(1, lvOf(p.realm, p.stage) - 6), exp: 0, loyalty: 50 }; p.pets.push(pet); p.activePet ??= pet.uid; addPath(g, 'beast', 40); return OK(`蛋壳裂开，一只${pet.name}探出头来，把你认作了亲人。`); }
export function feedPet(g: GameState, uid: number, item: string): Res { const p = g.player, pet = p.pets.find(x => x.uid === uid), d = ITEM[item]; if (!pet || !d) return NO('无效'); if (d.cat !== 'core' && item !== 'beast_food' && d.cat !== 'herb') return NO('灵兽只吃妖丹、灵草与兽粮'); if (!takeItem(g, item, 1)) return NO('数量不足'); const cap = lvOf(p.realm, p.stage) + (hasPerk(p, 'beast', 3) ? 2 : 0); const k = (1 + 0.2 * (caveHere(g)?.b.beast ?? 0)) * (hasPerk(p, 'beast', 1) ? 1.5 : 1); pet.exp += d.grade * 30 * k; pet.loyalty = Math.min(100, pet.loyalty + 2); let up = 0; while (pet.exp >= 40 + pet.lv * 12 && pet.lv < cap) { pet.exp -= 40 + pet.lv * 12; pet.lv++; up++; } if (up) { pet.name = beastName(pet.beast, pet.lv, pet.lv > 60 ? 'boss' : pet.lv > 30 ? 'elite' : 'normal'); addPath(g, 'beast', 8 * up); return OK(`${pet.name}成长至 ${pet.lv} 级`); } return OK(pet.lv >= cap ? `${pet.name}吃得很香，但它的成长受限于你的境界。` : `${pet.name}吃得很香。`); }
export function setActivePet(g: GameState, uid?: number) { g.player.activePet = uid; }
export function releasePet(g: GameState, uid: number) { const p = g.player; p.pets = p.pets.filter(x => x.uid !== uid); if (p.activePet === uid) p.activePet = p.pets[0]?.uid; }
