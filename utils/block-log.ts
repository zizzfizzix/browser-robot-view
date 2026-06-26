import { storage } from 'wxt/utils/storage';
import type { ResourceType } from './smart-block';
import type { RobotsReason } from './robots-types';

export interface LogEntry {
  id: number;
  ts: number;
  tabId: number;
  url: string;
  origin: string;
  method: string;
  resourceType: ResourceType | string;
  reason: RobotsReason;
  line: number;
  /** Crawler label this decision was computed for. */
  crawler: string;
}

export const MAX_LOG_ENTRIES = 500;

// Session-scoped: the log is a debugging artifact for the current browsing
// session, not something to persist across browser restarts.
export const blockLogItem = storage.defineItem<LogEntry[]>('session:blockLog', {
  fallback: [],
});

let seq = 0;

/** Append blocked entries to the ring buffer (newest first), capped at MAX. */
export async function appendBlocks(entries: Omit<LogEntry, 'id'>[]): Promise<void> {
  if (entries.length === 0) return;
  const withIds = entries.map((e) => ({ ...e, id: ++seq + Date.now() }));
  const current = (await blockLogItem.getValue()) ?? [];
  const next = [...withIds.reverse(), ...current].slice(0, MAX_LOG_ENTRIES);
  await blockLogItem.setValue(next);
}

export async function clearBlocks(): Promise<void> {
  await blockLogItem.setValue([]);
}
