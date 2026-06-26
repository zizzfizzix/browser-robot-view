import { RobotsMatcher } from 'google-robotstxt-parser';
import type { RobotsDecision, RobotsEntry } from './robots-types';

/**
 * Pure decision logic: given a resolved cache entry, decide whether `targetUrl`
 * is allowed for `ua`. Mirrors the upstream proxy's RobotsCache.decide() fail
 * policy (2xx parse / 4xx allow / 5xx-error block), but takes an already-resolved
 * entry so it is trivially unit-testable without any network.
 */
export function decideFromEntry(
  entry: Pick<RobotsEntry, 'policy' | 'body'>,
  ua: string,
  targetUrl: string,
): RobotsDecision {
  if (entry.policy === 'allow') {
    return { allowed: true, reason: 'robots-absent', line: 0 };
  }
  if (entry.policy === 'block') {
    return { allowed: false, reason: 'robots-unavailable', line: 0 };
  }

  // policy === 'parse'
  const matcher = new RobotsMatcher();
  const allowed = matcher.oneAgentAllowedByRobots(entry.body, ua || '*', targetUrl);
  return {
    allowed,
    reason: allowed ? 'robots-allow' : 'robots-disallow',
    line: matcher.matchingLine(),
  };
}
