import { storage } from 'wxt/utils/storage';
import type { RobotsCacheSnapshot } from './robots-cache';

// A snapshot of the background's in-memory robots cache, mirrored to session
// storage so the side panel's Cache view can render it reactively via watch().
export const cacheSnapshotItem = storage.defineItem<RobotsCacheSnapshot[]>(
  'session:cacheSnapshot',
  { fallback: [] },
);
