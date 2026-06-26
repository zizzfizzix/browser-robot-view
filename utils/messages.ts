// Message protocol between the side panel and the background service worker.
//
// The side panel opens a long-lived runtime port named PORT_NAME; the port's
// lifetime *is* the inspection session (disconnect => stop inspecting). Reactive
// state (settings, active tab, block log, cache snapshot) flows through storage
// watch(); the port carries imperative commands only.

export const PORT_NAME = 'robot-view-inspection';

export type PanelMessage =
  | { type: 'inspect'; tabId: number } // start/repoint inspection at a tab
  | { type: 'reload' } // reload the inspected tab now
  | { type: 'refreshCache'; origin: string } // evict + re-fetch one origin
  | { type: 'removeCache'; origin: string }
  | { type: 'overrideCache'; origin: string; body: string }
  | { type: 'clearLog' };

export type BackgroundMessage =
  | { type: 'ready' }
  | { type: 'error'; message: string };
