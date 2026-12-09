// 境界与世界层级。所有成长曲线集中在此，便于统一调整。
import type { RealmDef, WorldDef } from '../core/types';

type Row = [name: string, tier: number, life: number, needDays: number, breakBase: number, insight: number, sense: number, desc: string, trib?: string, lawReq?: number];
const ROWS: Row[] = [
  ['凡人', 0, 75, 40, 1, 1, 0, '未入修行之门的普通人。'],
  ['炼体', 0, 85, 70, 0.95, 1, 0, '打熬筋骨，气血充盈，寻常刀剑难伤。'],
  ['后天', 0, 95, 110, 0.9, 1, 0, '内劲自生，贯通十二正经，凡俗武林中已是高手。'],
  ['先天', 0, 120, 180, 0.72, 1, 1, '返后天为先天，可感应天地灵气，是踏入仙途的门槛。'],
  ['炼气', 1, 150, 600, 0.62, 1, 5, '引气入体，开辟丹田气海，正式成为修士。'],
  ['筑基', 1, 260, 1800, 0.38, 1.3, 30, '灵气化液，铸就道基。道基品质将影响此后所有境界。'],
  ['金丹', 1, 520, 4500, 0.3, 1.7, 120, '灵液凝丹，一粒金丹吞入腹，我命由我不由天。', 'thunder3'],
  ['元婴', 1, 1100, 10000, 0.24, 2.2, 500, '碎丹成婴，神魂寄于元婴之中，肉身损毁亦可夺舍重生。', 'heart'],
  ['化神', 1, 2200, 20000, 0.2, 2.8, 2000, '元婴化为元神，初窥天地法则。', 'thunder6', 1],
  ['炼虚', 1, 3600, 36000, 0.17, 3.5, 8000, '炼神返虚，可在体内开辟洞天雏形。', 'five', 2],
  ['合体', 1, 5200, 55000, 0.15, 4.3, 3e4, '元神与肉身、法则三者合一。', 'thunder9', 4],
  ['大乘', 1, 8200, 90000, 0.13, 5.2, 1e5, '大道将成，一界之内罕逢敌手。', 'yinfire', 6],
  ['渡劫', 1, 12000, 130000, 0.12, 6.2, 3e5, '天道不容，劫数随身。渡过九重仙劫便可飞升仙界。', undefined, 8],
  ['人仙', 2, 22000, 220000, 0.1, 7.5, 1e6, '褪去凡胎，初成仙体，寿元以万年计。', 'immortal', 10],
  ['地仙', 2, 34000, 320000, 0.1, 9, 3e6, '与一方大地气运相连，坐镇洞天福地。', undefined, 12],
  ['天仙', 2, 52000, 460000, 0.09, 10.5, 1e7, '仙力通天，可遨游九霄。', undefined, 14],
  ['真仙', 2, 80000, 660000, 0.09, 12, 3e7, '去伪存真，仙道根基圆满。', 'immortal', 17],
  ['玄仙', 2, 125000, 950000, 0.08, 14, 1e8, '参悟玄机，法则初成领域。', undefined, 20],
  ['金仙', 2, 200000, 1350000, 0.08, 16, 3e8, '金性不朽，万劫不磨。', 'dao', 24],
  ['太乙金仙', 2, 320000, 1900000, 0.07, 18, 1e9, '顶上三花聚顶，胸中五气朝元。', undefined, 28],
  ['大罗金仙', 2, 520000, 2700000, 0.07, 20, 3e9, '跳出三界外，不在五行中。', 'chaos', 33],
  ['仙君', 3, 850000, 3800000, 0.06, 23, 1e10, '统御一方仙域，言出法随。', undefined, 38],
  ['仙王', 3, 1300000, 5400000, 0.06, 26, 3e10, '王者镇压一个时代。', 'chaos', 44],
  ['准帝', 3, 2100000, 7600000, 0.05, 30, 1e11, '半步帝境，只差一枚天心印记。', undefined, 50],
  ['仙帝', 3, 5200000, 11000000, 0.045, 35, 1e12, '证道称帝，万道臣服。', 'emperor', 58],
  ['道祖', 3, 12000000, 16000000, 0.04, 40, 1e13, '开创一道，为万世之祖。', 'dao', 66],
  ['混元', 3, 100000000, 24000000, 0.035, 46, 1e15, '混元无极，与大道同存。', 'ancient', 75],
  ['超脱', 3, 1e12, 1, 0.03, 55, 1e18, '超脱诸天之外，不在因果之中。', 'ancient', 85],
];
/** 战力基数：凡人阶段平缓，之后每个大境界约 ×2.2（仙道 ×2.4，至高 ×2.6） */
function powerOf(i: number): number {
  const early = [10, 16, 26, 42, 72];
  if (i < early.length) return early[i];
  let p = early[4];
  for (let k = 5; k <= i; k++) p *= k >= 21 ? 2.6 : k >= 13 ? 2.4 : 2.2;
  return Math.round(p);
}
export const REALMS: RealmDef[] = ROWS.map((r, i) => ({
  id: i, name: r[0], tier: r[1], stages: i === 0 || i === ROWS.length - 1 ? 1 : 4, life: r[2], needDays: r[3], breakBase: r[4],
  insightReq: r[5], sense: r[6], desc: r[7], trib: r[8], lawReq: r[9], power: powerOf(i),
}));
export const STAGES = ['初期', '中期', '后期', '圆满'];
export const TIER_NAMES = ['凡人阶段', '修真阶段', '仙道阶段', '至高阶段'];
export const MAX_REALM = REALMS.length - 1;
export const R = { fanren: 0, lianti: 1, houtian: 2, xiantian: 3, lianqi: 4, zhuji: 5, jindan: 6, yuanying: 7, huashen: 8, lianxu: 9, heti: 10, dacheng: 11, dujie: 12, renxian: 13, dixian: 14, tianxian: 15, zhenxian: 16, xuanxian: 17, jinxian: 18, taiyi: 19, daluo: 20, xianjun: 21, xianwang: 22, zhundi: 23, xiandi: 24, daozu: 25, hunyuan: 26, chaotuo: 27 } as const;

/** 总等级：凡人 0，炼体初期 1 … 每个大境界 4 级 */
export function lvOf(realm: number, stage: number): number { return realm <= 0 ? 0 : realm >= MAX_REALM ? 1 + (MAX_REALM - 1) * 4 : 1 + (realm - 1) * 4 + stage; }
export const MAX_LV = lvOf(MAX_REALM, 0);
export function fromLv(lv: number): { realm: number; stage: number } {
  lv = Math.max(0, Math.min(MAX_LV, Math.round(lv)));
  if (lv === 0) return { realm: 0, stage: 0 };
  if (lv >= MAX_LV) return { realm: MAX_REALM, stage: 0 };
  return { realm: 1 + Math.floor((lv - 1) / 4), stage: (lv - 1) % 4 };
}
export function realmName(realm: number, stage: number): string { const r = REALMS[Math.max(0, Math.min(MAX_REALM, realm))]; return r.stages > 1 ? r.name + STAGES[stage] : r.name; }
export const lvName = (lv: number) => { const { realm, stage } = fromLv(lv); return realmName(realm, stage); };
/** 某总等级的战力基数（小境界每级 +18%） */
export function powerAt(realm: number, stage: number): number { return REALMS[Math.max(0, Math.min(MAX_REALM, realm))].power * (1 + 0.18 * stage); }
export const powerAtLv = (lv: number) => { const { realm, stage } = fromLv(lv); return powerAt(realm, stage); };
/** 每日基础修为（仅用于让修为数字随境界增长，实际进度由 needDays 决定） */
export const baseXpRate = (realm: number) => Math.round(10 * Math.pow(1.6, realm));
export const xpNeed = (realm: number, stage: number) => Math.round(baseXpRate(realm) * REALMS[realm].needDays * (1 + 0.25 * stage));
/** 财富尺度：同阶修士的典型身家（灵石），每个大境界约 ×3.2 */
export const wealthAt = (realm: number) => Math.round(20 * Math.pow(3.2, Math.max(0, realm - 1)));

export const WORLDS: WorldDef[] = [
  { id: 0, name: '凡人界', desc: '灵气稀薄的红尘俗世，王朝更替，武林纷争。修士在此如凤毛麟角。', qi: 0.55, capRealm: R.zhuji, enterRealm: 0, enterDesc: '生于斯长于斯。', map: 'worldmap_0', hue: 150 },
  { id: 1, name: '修真界', desc: '宗门林立的玄黄大陆，正魔对峙千年，灵脉、秘境与机缘遍布四方。', qi: 1, capRealm: R.huashen, enterRealm: R.lianqi, enterDesc: '炼气后期以上，经渡仙台跨界传送。', map: 'worldmap_1', hue: 200 },
  { id: 2, name: '灵界', desc: '灵气化雾的上界，上古大族与圣地盘踞，妖域辽阔无边。', qi: 2.2, capRealm: R.dujie, enterRealm: R.huashen, enterDesc: '化神以上，穿越虚空裂缝。', map: 'worldmap_2', hue: 265 },
  { id: 3, name: '仙界', desc: '仙灵之气充盈的仙域，仙宫与魔庭争夺仙源，古仙陵寝深埋秘辛。', qi: 5, capRealm: R.jinxian, enterRealm: R.renxian, enterDesc: '渡过九重仙劫，飞升而至。', map: 'worldmap_3', hue: 45 },
  { id: 4, name: '神域', desc: '远古神祇陨落之地，法则显化为山川，神庭残部仍在此发号施令。', qi: 11, capRealm: R.xianjun, enterRealm: R.jinxian, enterDesc: '金仙以上，持神域令叩开神域之门。', map: 'worldmap_4', hue: 20 },
  { id: 5, name: '混沌界', desc: '天地未分的混沌海，混沌之气既是至宝也是剧毒，帝者陵墓沉浮其中。', qi: 24, capRealm: R.zhundi, enterRealm: R.xianjun, enterDesc: '仙君以上，以法则护身横渡混沌之门。', map: 'worldmap_5', hue: 300 },
  { id: 6, name: '诸天万界', desc: '万界交汇的古路，无数纪元的强者在此留下脚印，也留下尸骨。', qi: 50, capRealm: R.daozu, enterRealm: R.zhundi, enterDesc: '准帝以上，踏上诸天古路。', map: 'worldmap_6', hue: 230 },
  { id: 7, name: '原初之地', desc: '大道的源头，一切法则诞生与归寂之处。', qi: 120, capRealm: R.chaotuo, enterRealm: R.daozu, enterDesc: '道祖以上，推开原初之门。', map: 'worldmap_7', hue: 0 },
];
/** 功法/法宝品阶名 */
export const GRADE_NAMES = ['', '凡阶', '黄阶', '玄阶', '地阶', '天阶', '灵阶', '圣阶', '仙阶', '帝阶', '道阶'];
export const GRADE_COLORS = ['#9aa3a7', '#9aa3a7', '#d9c27a', '#6fb3d9', '#7ed39a', '#c58af0', '#5fe0d0', '#f0a35a', '#f06f8f', '#ffd75a', '#ffffff'];
export const EQUIP_GRADE_NAMES = ['', '凡器', '法器', '灵器', '法宝', '灵宝', '古宝', '圣器', '仙器', '帝器', '道器'];
export const QUALITY_NAMES = ['凡品', '良品', '上品', '极品', '绝品'];
export const PROF_NAMES = ['入门', '小成', '大成', '圆满', '化境'];
export const RANK_NAMES = ['杂役弟子', '外门弟子', '内门弟子', '核心弟子', '真传弟子', '执事', '长老', '太上长老', '宗主'];
/** 某品阶物品/功法通常对应的大境界（1 凡阶≈凡人阶段，2 黄阶≈炼气…） */
export const gradeRealm = (grade: number) => [0, 0, 4, 5, 6, 8, 10, 12, 14, 20, 24][Math.max(1, Math.min(10, grade))];
/** 某大境界通常使用的品阶 */
export function realmGrade(realm: number): number { let g = 1; for (let k = 1; k <= 10; k++) if (realm >= gradeRealm(k)) g = k; return g; }
