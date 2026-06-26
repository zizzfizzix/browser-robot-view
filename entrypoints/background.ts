import { browser } from 'wxt/browser';
import { RobotsCache } from '@/utils/robots-cache';
import { compileRules, type DnrRule } from '@/utils/dnr-compiler';
import { activeCrawler, DEFAULT_SETTINGS, settingsItem, type Settings } from '@/utils/settings';
import { activeTabItem } from '@/utils/active-tab';
import { appendBlocks, clearBlocks, type LogEntry } from '@/utils/block-log';
import { cacheSnapshotItem } from '@/utils/cache-state';
import { PORT_NAME, type PanelMessage } from '@/utils/messages';

export default defineBackground(() => {
  // Toolbar icon toggles the side panel.
  if (import.meta.env.FIREFOX) {
    // sidebarAction is Firefox-only and absent from the Chrome browser type.
    const ff = browser as unknown as { sidebarAction: { toggle(): void } };
    browser.browserAction?.onClicked.addListener(() => ff.sidebarAction.toggle());
  } else {
    browser.sidePanel
      ?.setPanelBehavior({ openPanelOnActionClick: true })
      .catch((err) => console.error('[robot-view] setPanelBehavior failed', err));
  }

  // ── In-memory session state (resets on SW restart; rebuilt when the panel
  // reconnects its port). ──────────────────────────────────────────────────────
  let settings: Settings = DEFAULT_SETTINGS;
  let inspectedTabId: number | null = null;
  let connected = false;

  let nextRuleId = 1;
  let tabRuleIds: number[] = []; // all session-rule ids we own for the inspected tab
  const compiledOrigins = new Set<string>(); // origins compiled for the current session
  let lastReloadedUrl: string | null = null; // auto-reload-once guard (per main-frame url)
  let reloadTimer: ReturnType<typeof setTimeout> | null = null;

  const cache = new RobotsCache({
    onChange: () => scheduleSnapshot(),
  });

  // ── Cache snapshot mirroring (debounced) ─────────────────────────────────────
  let snapshotTimer: ReturnType<typeof setTimeout> | null = null;
  function scheduleSnapshot() {
    if (snapshotTimer) return;
    snapshotTimer = setTimeout(() => {
      snapshotTimer = null;
      void cacheSnapshotItem.setValue(cache.getAll());
    }, 150);
  }

  // ── Settings ─────────────────────────────────────────────────────────────────
  void settingsItem.getValue().then((s) => {
    settings = s;
    cache.config.cacheTtlMs = s.cacheTtlMs;
  });
  settingsItem.watch((s) => {
    settings = s ?? DEFAULT_SETTINGS;
    cache.config.cacheTtlMs = settings.cacheTtlMs;
    if (inspectedTabId != null) void resyncTab('settings changed');
  });

  // ── Inspection lifecycle (driven by the side-panel port) ─────────────────────
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_NAME) return;
    connected = true;
    port.onMessage.addListener((msg: PanelMessage) => void handlePanelMessage(msg));
    port.onDisconnect.addListener(() => {
      connected = false;
      void stopInspection();
    });
  });

  async function handlePanelMessage(msg: PanelMessage) {
    switch (msg.type) {
      case 'inspect':
        await startInspection(msg.tabId);
        break;
      case 'reload':
        if (inspectedTabId != null) {
          lastReloadedUrl = null; // explicit reload bypasses the once-guard
          await browser.tabs.reload(inspectedTabId);
        }
        break;
      case 'refreshCache': {
        cache.remove(msg.origin);
        compiledOrigins.delete(msg.origin);
        await cache.getEntry(msg.origin);
        await resyncTab('cache refreshed');
        break;
      }
      case 'removeCache':
        cache.remove(msg.origin);
        compiledOrigins.delete(msg.origin);
        await resyncTab('cache removed');
        break;
      case 'overrideCache':
        cache.override(msg.origin, msg.body);
        compiledOrigins.delete(msg.origin);
        await resyncTab('cache overridden');
        break;
      case 'clearLog':
        await clearBlocks();
        break;
    }
  }

  async function startInspection(tabId: number) {
    if (inspectedTabId !== tabId) {
      await clearTabRules();
      compiledOrigins.clear();
      lastReloadedUrl = null;
    }
    inspectedTabId = tabId;
    await updateActiveTab(tabId);
    await applyUaSpoof();
    // Warm the current page's main origin so a manual reload immediately enforces.
    try {
      const tab = await browser.tabs.get(tabId);
      if (tab.url) await ensureOriginCompiled(originOf(tab.url));
    } catch {
      /* tab may be gone */
    }
  }

  async function stopInspection() {
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = null;
    await clearTabRules();
    compiledOrigins.clear();
    inspectedTabId = null;
    lastReloadedUrl = null;
    await activeTabItem.setValue(null);
  }

  // ── DNR rule management ───────────────────────────────────────────────────────
  async function clearTabRules() {
    if (tabRuleIds.length === 0) return;
    try {
      await browser.declarativeNetRequest.updateSessionRules({ removeRuleIds: tabRuleIds });
    } catch (err) {
      console.error('[robot-view] failed clearing rules', err);
    }
    tabRuleIds = [];
  }

  /** Recompile every known origin for the inspected tab from scratch. */
  async function resyncTab(_reason: string) {
    if (inspectedTabId == null) return;
    const origins = [...compiledOrigins];
    await clearTabRules();
    compiledOrigins.clear();
    for (const origin of origins) await ensureOriginCompiled(origin, { silentReload: true });
    scheduleReload();
  }

  /** Fetch+compile (once) the rules for an origin, scoped to the inspected tab. */
  async function ensureOriginCompiled(origin: string, opts: { silentReload?: boolean } = {}) {
    if (inspectedTabId == null || !settings.enabled) return;
    if (!origin || compiledOrigins.has(origin)) return;
    compiledOrigins.add(origin);

    let host: string;
    try {
      host = new URL(origin).host;
    } catch {
      return;
    }

    const entry = await cache.getEntry(origin);
    const { token } = activeCrawler(settings);
    const { rules } = compileRules(entry, host, inspectedTabId, token, {
      blockMode: settings.blockMode,
      startId: nextRuleId,
    });
    if (rules.length === 0) return;
    nextRuleId = Math.max(nextRuleId, ...rules.map((r) => r.id)) + 1;
    tabRuleIds.push(...rules.map((r) => r.id));
    try {
      await browser.declarativeNetRequest.updateSessionRules({
        addRules: rules as unknown as Browser.declarativeNetRequest.Rule[],
      });
      if (!opts.silentReload) scheduleReload();
    } catch (err) {
      console.error('[robot-view] failed adding rules', err);
    }
  }

  /** Replace the UA-spoof header rule for the inspected tab (or remove it). */
  let uaRuleId: number | null = null;
  async function applyUaSpoof() {
    if (uaRuleId != null) {
      await browser.declarativeNetRequest
        .updateSessionRules({ removeRuleIds: [uaRuleId] })
        .catch(() => {});
      uaRuleId = null;
    }
    if (inspectedTabId == null || !settings.enabled || !settings.spoofUaHeader) return;
    const { ua } = activeCrawler(settings);
    uaRuleId = nextRuleId++;
    await browser.declarativeNetRequest
      .updateSessionRules({
        addRules: [
          {
            id: uaRuleId,
            priority: 1,
            action: {
              type: 'modifyHeaders',
              requestHeaders: [{ header: 'user-agent', operation: 'set', value: ua }],
            },
            condition: { tabIds: [inspectedTabId] },
          } as unknown as Browser.declarativeNetRequest.Rule,
        ],
      })
      .catch((err) => console.error('[robot-view] ua spoof failed', err));
  }

  // ── Auto-reload-once ──────────────────────────────────────────────────────────
  function scheduleReload() {
    if (!settings.autoReload || inspectedTabId == null) return;
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => void maybeReloadOnce(), 400);
  }
  async function maybeReloadOnce() {
    reloadTimer = null;
    if (inspectedTabId == null || !settings.autoReload) return;
    try {
      const tab = await browser.tabs.get(inspectedTabId);
      if (!tab.url || tab.url === lastReloadedUrl) return;
      lastReloadedUrl = tab.url; // set guard BEFORE reloading to avoid loops
      await browser.tabs.reload(inspectedTabId);
    } catch {
      /* tab gone */
    }
  }

  // ── Observers (registered once; gated to the inspected tab) ───────────────────
  browser.tabs.onActivated.addListener(({ tabId }) => {
    // The panel drives which tab is inspected, but keep activeTab fresh on switch.
    if (connected) void updateActiveTab(tabId);
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (tabId !== inspectedTabId) return;
    if (changeInfo.url || changeInfo.status === 'complete') void updateActiveTab(tabId);
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    if (tabId === inspectedTabId) void stopInspection();
  });

  // Proactive main-origin warming + reset the reload guard for a new navigation.
  browser.webNavigation.onBeforeNavigate.addListener((d) => {
    if (d.tabId !== inspectedTabId || d.frameId !== 0) return;
    if (d.url !== lastReloadedUrl) lastReloadedUrl = null; // new destination -> eligible again
    void ensureOriginCompiled(originOf(d.url));
  });

  // Observe (non-blocking) every request on the inspected tab: discover origins,
  // compile their rules, and recompute the decision with the real parser to feed
  // the block log (DNR can't report matches reliably in a published extension).
  browser.webRequest.onBeforeRequest.addListener(
    (details): undefined => {
      if (details.tabId !== inspectedTabId || !settings.enabled) return undefined;
      void observeRequest(details);
      return undefined; // non-blocking observation only
    },
    { urls: ['<all_urls>'] },
  );

  async function observeRequest(details: Browser.webRequest.OnBeforeRequestDetails) {
    const origin = originOf(details.url);
    if (!origin) return;
    await ensureOriginCompiled(origin);

    const { token, label } = activeCrawler(settings);
    let decision;
    try {
      decision = await cache.decide(details.url, token);
    } catch {
      return;
    }
    if (decision.allowed) return;
    const entry: Omit<LogEntry, 'id'> = {
      ts: Date.now(),
      tabId: details.tabId,
      url: details.url,
      origin,
      method: details.method,
      resourceType: details.type,
      reason: decision.reason,
      line: decision.line,
      crawler: label,
    };
    await appendBlocks([entry]);
  }

  async function updateActiveTab(tabId: number) {
    try {
      const tab = await browser.tabs.get(tabId);
      await activeTabItem.setValue({
        tabId,
        windowId: tab.windowId ?? -1,
        url: tab.url ?? '',
        title: tab.title ?? '',
        favIconUrl: tab.favIconUrl,
      });
    } catch {
      /* tab gone */
    }
  }
});

function originOf(url: string | undefined): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.origin;
  } catch {
    return '';
  }
}
