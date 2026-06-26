import { decideFromEntry } from './decide';
import {
  DEFAULT_CACHE_CONFIG,
  type RobotsCacheConfig,
  type RobotsDecision,
  type RobotsEntry,
} from './robots-types';

export interface RobotsCacheSnapshot {
  origin: string;
  policy: RobotsEntry['policy'];
  expiresAt: number;
  ttlMs: number;
  isOverride: boolean;
  remainingMs: number;
  status: number;
  fetchedAt: number;
  body: string;
}

export interface RobotsCacheOptions {
  config?: Partial<RobotsCacheConfig>;
  /** fetch-compatible function (injectable for tests). */
  fetchImpl?: typeof fetch;
  /** clock (injectable for tests). */
  now?: () => number;
  /** Called after any cache mutation, so a host can persist / broadcast. */
  onChange?: (origin: string) => void;
}

/**
 * Fetches a target origin's robots.txt, caches it (TTL + size-bounded LRU,
 * honoring Cache-Control: max-age, with ETag/Last-Modified revalidation), dedups
 * concurrent fetches per origin, and decides whether a URL is allowed.
 *
 * Ported from VorticonCmdr/robotstxtProxy `src/robots.js` (Apache-2.0), adapted
 * for the extension: kept in-memory (the SW is ephemeral; entries are re-fetched
 * cheaply via conditional requests after a restart) with an onChange hook so the
 * background can persist a snapshot and notify the side panel.
 */
export class RobotsCache {
  readonly config: RobotsCacheConfig;
  private fetchImpl: typeof fetch;
  private nowFn: () => number;
  private onChange?: (origin: string) => void;

  private cache = new Map<string, RobotsEntry>();
  private pending = new Map<string, Promise<RobotsEntry>>();

  constructor(opts: RobotsCacheOptions = {}) {
    this.config = { ...DEFAULT_CACHE_CONFIG, ...opts.config };
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.nowFn = opts.now ?? Date.now;
    this.onChange = opts.onChange;
  }

  /** Decide whether `targetUrl` is allowed for user-agent `ua`. */
  async decide(targetUrl: string, ua: string): Promise<RobotsDecision> {
    const origin = new URL(targetUrl).origin;
    const entry = await this.getEntry(origin);
    return decideFromEntry(entry, ua, targetUrl);
  }

  /** Resolve (from cache or by fetching) the entry for an origin. */
  async getEntry(origin: string): Promise<RobotsEntry> {
    const cached = this.cache.get(origin);
    if (cached && cached.expires > this.nowFn()) return cached;

    const inflight = this.pending.get(origin);
    if (inflight) return inflight;

    const p = this.fetchEntry(origin, cached).finally(() => this.pending.delete(origin));
    this.pending.set(origin, p);
    return p;
  }

  private async fetchEntry(origin: string, stale?: RobotsEntry): Promise<RobotsEntry> {
    const robotsUrl = `${origin}/robots.txt`;
    let ttlMs = this.config.cacheTtlMs;
    let entry: RobotsEntry;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.robotsTimeoutMs);
      // Conditional revalidation when we have a stale entry with validators.
      const headers: Record<string, string> = { 'user-agent': 'robot-view-extension' };
      if (stale?.etag) headers['if-none-match'] = stale.etag;
      if (stale?.lastModified) headers['if-modified-since'] = stale.lastModified;

      let res: Response;
      try {
        res = await this.fetchImpl(robotsUrl, {
          signal: controller.signal,
          redirect: 'follow',
          headers,
        });
      } finally {
        clearTimeout(timer);
      }

      // Respect Cache-Control: max-age, capped at the config ceiling.
      const cc = (res.headers?.get?.('cache-control') ?? '').toLowerCase();
      const maxAge = /max-age\s*=\s*(\d+)/.exec(cc);
      if (maxAge) ttlMs = Math.min(parseInt(maxAge[1], 10) * 1000, this.config.cacheTtlMs);

      const etag = res.headers?.get?.('etag') ?? undefined;
      const lastModified = res.headers?.get?.('last-modified') ?? undefined;

      if (res.status === 304 && stale) {
        // Not modified: reuse the stale body/policy, just refresh expiry.
        entry = { ...stale, etag: etag ?? stale.etag, lastModified: lastModified ?? stale.lastModified };
      } else if (res.ok) {
        entry = { policy: 'parse', body: await res.text(), status: res.status } as RobotsEntry;
      } else if (res.status >= 400 && res.status < 500) {
        entry = { policy: 'allow', body: '', status: res.status } as RobotsEntry;
      } else {
        entry = { policy: 'block', body: '', status: res.status } as RobotsEntry;
      }
      entry.etag = etag ?? (res.status === 304 ? stale?.etag : undefined);
      entry.lastModified = lastModified ?? (res.status === 304 ? stale?.lastModified : undefined);
    } catch {
      // Network error, timeout/abort, DNS failure, etc. -> fail closed.
      entry = { policy: 'block', body: '', status: 0 } as RobotsEntry;
    }

    const now = this.nowFn();
    entry.expires = now + ttlMs;
    entry.ttlMs = ttlMs;
    entry.fetchedAt = now;
    entry.isOverride = false;
    this.set(origin, entry);
    return entry;
  }

  /** Snapshot of all cache entries, for the side panel's Cache view. */
  getAll(): RobotsCacheSnapshot[] {
    const now = this.nowFn();
    return [...this.cache.entries()].map(([origin, e]) => ({
      origin,
      policy: e.policy,
      expiresAt: e.expires,
      ttlMs: e.ttlMs,
      isOverride: e.isOverride,
      remainingMs: Math.max(0, e.expires - now),
      status: e.status,
      fetchedAt: e.fetchedAt,
      body: e.body,
    }));
  }

  /** Read a single cached entry without fetching (undefined if not cached). */
  peek(origin: string): RobotsEntry | undefined {
    return this.cache.get(origin);
  }

  /** Remove an origin; the next request re-fetches. */
  remove(origin: string): void {
    if (this.cache.delete(origin)) this.onChange?.(origin);
  }

  /** Pin a robots.txt body for an origin without a network fetch. */
  override(origin: string, body: string): RobotsEntry {
    const now = this.nowFn();
    const entry: RobotsEntry = {
      policy: 'parse',
      body,
      expires: now + this.config.cacheTtlMs,
      ttlMs: this.config.cacheTtlMs,
      isOverride: true,
      fetchedAt: now,
      status: 0,
    };
    this.set(origin, entry);
    return entry;
  }

  /** Load a previously persisted entry (e.g. after a service-worker restart). */
  hydrate(origin: string, entry: RobotsEntry): void {
    this.cache.set(origin, entry);
  }

  clear(): void {
    this.cache.clear();
    this.pending.clear();
  }

  private set(origin: string, entry: RobotsEntry): void {
    // Refresh insertion order so eviction is least-recently-set.
    this.cache.delete(origin);
    this.cache.set(origin, entry);
    while (this.cache.size > this.config.cacheMax) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    this.onChange?.(origin);
  }
}
