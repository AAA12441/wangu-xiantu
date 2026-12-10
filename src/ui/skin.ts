// 界面皮肤：把 ui_* 九宫格框体注册为 CSS 变量（--ui-panel 等），并给根节点加上 .skin。
// 素材缺失时不加 .skin，界面退回纯 CSS 像素边框。
import { Assets } from '../render/assets';

export const UI_SKIN_IDS = () => Assets.list('ui_');
/** 预加载并启用界面皮肤 */
export async function applySkin(): Promise<void> {
  if (typeof document === 'undefined') return;
  const ids = UI_SKIN_IDS(); if (!ids.includes('ui_panel')) return;
  await Assets.load(ids);
  const root = document.documentElement;
  for (const id of ids) if (!Assets.isFailed(id)) root.style.setProperty('--' + id.replace(/_/g, '-'), `url("${new URL(Assets.url(id), document.baseURI).href}")`);
  if (!Assets.isFailed('ui_panel')) root.classList.add('skin');
}
/** 菜单项对应的界面图标 */
export const MENU_ICON: Record<string, string> = {
  market: 'ui_ic_trade', craft: 'ui_ic_craft', rankings: 'ui_ic_rank', codex: 'ui_ic_codex', settings: 'ui_ic_settings', history: 'ui_nav_world', advisor: 'ui_nav_home', cave: 'ui_nav_sect',
  bag: 'ui_ic_bag', techs: 'ui_ic_tech', relations: 'ui_ic_people', gear: 'ui_nav_char',
};
