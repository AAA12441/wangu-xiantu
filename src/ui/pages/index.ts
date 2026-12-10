// 页面注册表：底部导航的四个标签页与可叠加的子页面。
import type { ComponentType } from 'react';
import type { Tab } from '../store';
import { WorldTab, HistoryPage } from './World';
import { CharTab, BreakPage, AttrsPage, BagPage, GearPage, TechsPage, LawsPage, PetsPage } from './Char';
import { SectTab, SectsPage, FoundPage } from './Sect';
import { MoreTab, RankingsPage, AdvisorPage, CodexPage, SettingsPage, BiographyPage } from './More';
import { MarketPage, AuctionPage } from './Trade';
import { NpcsPage, NpcPage, RelationsPage } from './People';
import { CraftPage, CavePage } from './Craft';
import { RumorsPage, ExplorePage } from './Region';

export const TABS: Record<Exclude<Tab, 'home'>, ComponentType> = { world: WorldTab, char: CharTab, sect: SectTab, more: MoreTab };
export const PAGES: Record<string, ComponentType<{ arg?: string | number }>> = {
  break: BreakPage, attrs: AttrsPage, bag: BagPage, gear: GearPage, techs: TechsPage, laws: LawsPage, paths: LawsPage, pets: PetsPage,
  sects: SectsPage, found: FoundPage, market: MarketPage, auction: AuctionPage, npcs: NpcsPage, npc: NpcPage, relations: RelationsPage,
  craft: CraftPage, cave: CavePage, rankings: RankingsPage, advisor: AdvisorPage, codex: CodexPage, settings: SettingsPage, biography: BiographyPage, history: HistoryPage, rumors: RumorsPage, exploration: ExplorePage,
  // 助手跳转的别名
  cultivate: BreakPage, explore: BagPage, rest: AttrsPage, map: CodexPage, sect: SectsPage,
};
