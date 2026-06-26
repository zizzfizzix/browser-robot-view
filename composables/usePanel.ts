import { ref, type Ref } from 'vue';
import { browser } from 'wxt/browser';
import { activeTabItem, type ActiveTabInfo } from '@/utils/active-tab';
import { blockLogItem, type LogEntry } from '@/utils/block-log';
import { cacheSnapshotItem } from '@/utils/cache-state';
import type { RobotsCacheSnapshot } from '@/utils/robots-cache';
import { PORT_NAME, type PanelMessage } from '@/utils/messages';

// Singleton panel state: one inspection port for the whole side panel, plus
// reactive mirrors of the background's session storage.

const activeTab = ref<ActiveTabInfo | null>(null);
const blockLog = ref<LogEntry[]>([]);
const cache = ref<RobotsCacheSnapshot[]>([]);
const connected = ref(false);

let port: ReturnType<typeof browser.runtime.connect> | null = null;
let started = false;

function bindStorage<T>(
  item: { getValue: () => Promise<T>; watch: (cb: (v: T) => void) => void },
  target: Ref<T>,
) {
  void item.getValue().then((v) => (target.value = v));
  item.watch((v) => (target.value = v));
}

async function inspectActive() {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id != null) post({ type: 'inspect', tabId: tab.id });
  } catch {
    /* ignore */
  }
}

function connect() {
  port = browser.runtime.connect({ name: PORT_NAME });
  connected.value = true;
  port.onDisconnect.addListener(() => {
    connected.value = false;
    port = null;
    // SW was torn down; reconnect and re-point at the active tab.
    setTimeout(() => {
      connect();
      void inspectActive();
    }, 300);
  });
}

function post(msg: PanelMessage) {
  try {
    port?.postMessage(msg);
  } catch {
    /* port may be reconnecting */
  }
}

function start() {
  if (started) return;
  started = true;

  bindStorage(activeTabItem, activeTab);
  bindStorage(blockLogItem, blockLog);
  bindStorage(cacheSnapshotItem, cache);

  connect();
  void inspectActive();

  // Follow the active tab within this window.
  browser.tabs.onActivated.addListener(() => void inspectActive());
  browser.tabs.onUpdated.addListener((_id, info) => {
    if (info.url || info.status === 'complete') void inspectActive();
  });
  browser.windows?.onFocusChanged?.addListener(() => void inspectActive());
}

export function usePanel() {
  start();
  return {
    activeTab,
    blockLog,
    cache,
    connected,
    reload: () => post({ type: 'reload' }),
    refreshCache: (origin: string) => post({ type: 'refreshCache', origin }),
    removeCache: (origin: string) => post({ type: 'removeCache', origin }),
    overrideCache: (origin: string, body: string) => post({ type: 'overrideCache', origin, body }),
    clearLog: () => post({ type: 'clearLog' }),
  };
}
