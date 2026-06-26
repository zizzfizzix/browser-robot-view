import { storage } from 'wxt/utils/storage';
import { CRAWLERS, resolveCrawler } from './crawlers';
import type { BlockMode } from './smart-block';

export interface Settings {
  /** Master enable; when false the extension blocks nothing. */
  enabled: boolean;
  /** Selected crawler id (see CRAWLERS) or 'custom'. */
  crawlerId: string;
  /** Match token when crawlerId === 'custom'. */
  customToken: string;
  /** UA string when crawlerId === 'custom' and spoofing is on. */
  customUa: string;
  /** Also send the crawler UA as the real User-Agent header (off by default). */
  spoofUaHeader: boolean;
  /** How blocked requests are enforced. */
  blockMode: BlockMode;
  /** robots.txt cache TTL ceiling, ms. */
  cacheTtlMs: number;
  /** Auto-reload the inspected tab once when cold-origin rules are installed. */
  autoReload: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  crawlerId: CRAWLERS[0].id, // Googlebot
  customToken: '',
  customUa: '',
  spoofUaHeader: false,
  blockMode: 'smart',
  cacheTtlMs: 24 * 60 * 60 * 1000,
  autoReload: true,
};

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
  version: 1,
});

/** Resolve the active crawler token/UA from the current settings. */
export function activeCrawler(settings: Settings) {
  return resolveCrawler({
    crawlerId: settings.crawlerId,
    customToken: settings.customToken,
    customUa: settings.customUa,
  });
}
