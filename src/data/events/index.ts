// 事件总表。按主题拆分在同目录各文件中；karma 类事件只由因果队列触发。
import type { EventDef } from '../../core/types';
import { EXPLORE_EVENTS } from './explore';
import { EXPLORE_REGION_EVENTS } from './explore_regions';
import { TRAVEL_EVENTS } from './travel';
import { CULTIVATE_EVENTS, CAVE_EVENTS } from './cultivate';
import { CITY_EVENTS } from './city';
import { SECT_EVENTS } from './sect';
import { KARMA_EVENTS } from './karma';
import { WORLD_EVENTS, SECRET_EVENTS } from './world';

export const EVENTS: EventDef[] = [
  ...EXPLORE_EVENTS, ...EXPLORE_REGION_EVENTS, ...TRAVEL_EVENTS, ...CULTIVATE_EVENTS, ...CAVE_EVENTS,
  ...CITY_EVENTS, ...SECT_EVENTS, ...KARMA_EVENTS, ...WORLD_EVENTS, ...SECRET_EVENTS,
];
export const EVENT: Record<string, EventDef> = Object.fromEntries(EVENTS.map(e => [e.id, e]));
