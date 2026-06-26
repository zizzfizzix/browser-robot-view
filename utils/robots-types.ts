// Shared types for the robots.txt decision + cache layer.

/** How a cached origin's robots.txt should be applied. */
export type RobotsPolicy =
  | 'parse' // 2xx: parse `body` and apply the rules
  | 'allow' // 4xx: missing/forbidden robots.txt => no restrictions
  | 'block'; // 5xx / network error / timeout => fail closed

/** Why a given URL was allowed or disallowed. */
export type RobotsReason =
  | 'robots-absent' // policy=allow (no robots.txt)
  | 'robots-unavailable' // policy=block (robots.txt could not be fetched)
  | 'robots-allow' // parsed and explicitly/again allowed
  | 'robots-disallow'; // parsed and disallowed

export interface RobotsEntry {
  policy: RobotsPolicy;
  /** robots.txt body (only meaningful for policy='parse'). */
  body: string;
  /** Epoch ms when this entry goes stale and should be revalidated. */
  expires: number;
  /** TTL that produced `expires` (for display). */
  ttlMs: number;
  /** True when pinned manually via override() (no network fetch). */
  isOverride: boolean;
  /** Epoch ms of the last successful (or attempted) fetch. */
  fetchedAt: number;
  /** HTTP status of the last fetch (0 for network error / override). */
  status: number;
  /** Validators for conditional revalidation. */
  etag?: string;
  lastModified?: string;
}

export interface RobotsDecision {
  allowed: boolean;
  reason: RobotsReason;
  /** robots.txt line number of the winning rule, or 0 if none. */
  line: number;
}

export interface RobotsCacheConfig {
  /** Default TTL ceiling in ms (also the cap for Cache-Control: max-age). */
  cacheTtlMs: number;
  /** Maximum number of cached origins (LRU eviction). */
  cacheMax: number;
  /** Abort a robots.txt fetch after this many ms. */
  robotsTimeoutMs: number;
}

export const DEFAULT_CACHE_CONFIG: RobotsCacheConfig = {
  cacheTtlMs: 24 * 60 * 60 * 1000, // 24h
  cacheMax: 1000,
  robotsTimeoutMs: 5000,
};
