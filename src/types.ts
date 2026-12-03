export interface NPC {
  id: number; n: string; sex: 0 | 1; seed: number; age: number; realm: number; xp: number; phys: string; talent: number; temper: string;
  wealth: number; gear: number; sect: number; loc: string; rel: Record<number, number>; alive: boolean; found: number; kills: number; wins: number;
  hist: string[]; path?: string; master?: number; spouse?: number; born: number; died?: number; cause?: string; goal: string; inj?: number;
}
export interface Sect {
  id: number; n: string; kind: string; loc: string; elem: string; wealth: number; power: number; rel: Record<number, number>; leader: number;
  founded: number; alive: boolean; fac: { cave: number; lib: number; mine: number }; mem: number; player?: boolean;
}
export interface Chron { y: number; s: string; k: string }
export interface World {
  t: number; npcs: NPC[]; sects: Sect[]; chron: Chron[]; market: Record<string, number>; stock: Record<string, number>;
  era: number; eraLeft: number; emperor: number; emperorName: string; nid: number; vision: number; visionId: number;
}
export interface Task { id: number; kind: 'hunt' | 'herb' | 'donate'; d: string; reward: number; done?: boolean }
export interface Stone { id: number; g: number; price: number; kind: string; item?: string; n?: number; seed: number; hint?: string; cut?: boolean }
export type Mode = 'normal' | 'casual' | 'hard' | 'sandbox' | 'observer';
export interface Player {
  name: string; sex: 0 | 1; seed: number; phys: string; origin: string; temper: string; elem: string;
  a: { wu: number; gen: number; luck: number; soul: number; body: number; fu: number; heart: number };
  age: number; lifeAdd: number; realm: number; xp: number; found: number; dao: number; hp: number; mp: number; injury: number; karma: number; ling: number;
  inv: Record<string, number>; eq: { weapon?: string; armor?: string; trinket?: string; treasure?: string }; eqLv: Record<string, number>; rune: Record<string, number>;
  arts: Record<string, number>; artXp: Record<string, number>; main?: string; pas: string[]; act: string[];
  loc: string; seen: string[]; tier: number; sect: number; contrib: number; rank: number; tasks: Task[]; taskYear: number; biYear: number;
  path?: string; zang: string[]; sea: number; rel: Record<number, number>; bond: Record<number, string>;
  stoneSkill: number; kills: number; wins: number; lives: number; breakBuff: number; tribBuff: number; lifePills: number; immortal: number;
  ach: string[]; flags: Record<string, number>; mode: Mode; sandMul: number; title: string; evtSeen: string[]; codex: string[];
}
export interface Settings { shake: boolean; flash: boolean; music: number; sfx: number; mute: boolean; speed: number; auto: boolean; guide: number }
export interface LogLine { t: number; s: string; k?: string }
export interface EnemySpec { n: string; kind: string; elem: string; realm: number; boss?: boolean; npc?: number; mul?: number }
export interface FightReq { e: EnemySpec; ctx: string; win?: any; lethal?: boolean; chain?: EnemySpec[] }
export interface Game {
  v: number; slot: number; p: Player; w: World; log: LogLine[]; last: number; set: Settings; stones: Stone[]; stoneT: number;
  evt?: { id: string; npc?: number; sect?: number; result?: string }; fight?: FightReq; choice?: 'zang' | 'path'; dead?: string; report?: Report; msgs: LogLine[];
}
export interface Report { title: string; months: number; xp: number; breaks: string[]; news: Chron[]; bonds: string[]; lifeLeft: number; notes: string[] }
