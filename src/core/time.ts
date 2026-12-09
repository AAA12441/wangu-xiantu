// 历法：一年 12 月，一月 30 天，一天 12 时辰。纪年为「天元历」。
export const DAYS_MONTH = 30, DAYS_YEAR = 360, HOURS_DAY = 12, EPOCH_YEAR = 3001;
export const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const yearOf = (day: number) => EPOCH_YEAR + Math.floor(day / DAYS_YEAR);
export const monthOf = (day: number) => Math.floor((((day % DAYS_YEAR) + DAYS_YEAR) % DAYS_YEAR) / DAYS_MONTH) + 1;
export const dayOf = (day: number) => (((day % DAYS_MONTH) + DAYS_MONTH) % DAYS_MONTH) + 1;
export const dateStr = (day: number, hour?: number) => `天元${yearOf(day)}年${monthOf(day)}月${dayOf(day)}日${hour === undefined ? '' : ' ' + SHICHEN[hour] + '时'}`;
export const shortDate = (day: number) => `${yearOf(day)}年${monthOf(day)}月`;
/** 年龄（岁，向下取整） */
export const ageOf = (born: number, day: number) => Math.floor((day - born) / DAYS_YEAR);
/** 时长的中文描述 */
export function durStr(days: number): string {
  if (days >= DAYS_YEAR) { const y = days / DAYS_YEAR; return y >= 10 || Number.isInteger(y) ? `${Math.round(y)}年` : `${y.toFixed(1)}年`; }
  if (days >= DAYS_MONTH) { const m = days / DAYS_MONTH; return Number.isInteger(m) ? `${m}个月` : `${m.toFixed(1)}个月`; }
  if (days >= 1) return `${Math.round(days)}天`;
  return `${Math.max(1, Math.round(days * HOURS_DAY))}个时辰`;
}
