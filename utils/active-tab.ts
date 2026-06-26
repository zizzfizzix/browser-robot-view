import { storage } from 'wxt/utils/storage';

/** The tab the side panel is currently following. */
export interface ActiveTabInfo {
  tabId: number;
  windowId: number;
  url: string;
  title: string;
  favIconUrl?: string;
}

export const activeTabItem = storage.defineItem<ActiveTabInfo | null>('session:activeTab', {
  fallback: null,
});
