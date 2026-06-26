import { RobotsParseHandler, parseRobotsTxt } from 'google-robotstxt-parser';
import { blockBuckets, type BlockMode, type ResourceType } from './smart-block';
import type { RobotsEntry } from './robots-types';

// Compiles a robots.txt body into declarativeNetRequest session rules that block
// (or redirect to a stand-in) the requests a chosen crawler would be disallowed
// from making, scoped to one host and one tab.
//
// Fidelity caveat: DNR matching cannot perfectly reproduce the Google parser's
// longest-match / Allow-override semantics in every edge case (e.g. the
// /index.html directory fallback). We approximate it with priority = pattern
// length and `allow` actions that outrank `block`/`redirect` at equal priority.
// The parser remains the source of truth for the block LOG; DNR is best-effort
// enforcement. See README.

export interface ExtractedRule {
  kind: 'allow' | 'disallow';
  pattern: string;
  line: number;
}

export interface ExtractedRobots {
  rules: ExtractedRule[];
  sitemaps: string[];
  everSeenSpecificAgent: boolean;
}

/**
 * Extract the allow/disallow rules that apply to a single user-agent token,
 * mirroring RobotsMatcher's group selection (a specific-agent group, if present,
 * wins over the `*` group entirely). Values arrive already canonicalised by the
 * parser (maybeEscapePattern).
 */
export function extractRules(robotsBody: string, token: string): ExtractedRobots {
  const global: ExtractedRule[] = [];
  const specific: ExtractedRule[] = [];
  const sitemaps: string[] = [];

  class Collector extends RobotsParseHandler {
    seenGlobal = false;
    seenSpecific = false;
    everSpecific = false;
    seenSeparator = false;

    handleUserAgent(_lineNum: number, value: string): void {
      if (this.seenSeparator) {
        this.seenSpecific = this.seenGlobal = this.seenSeparator = false;
      }
      if (value.length >= 1 && value[0] === '*' && (value.length === 1 || /\s/.test(value[1]))) {
        this.seenGlobal = true;
      } else {
        let end = 0;
        while (end < value.length && /[a-zA-Z_-]/.test(value[end])) end++;
        const extracted = value.slice(0, end);
        if (extracted.toLowerCase() === token.toLowerCase()) {
          this.everSpecific = this.seenSpecific = true;
        }
      }
    }

    private record(kind: 'allow' | 'disallow', lineNum: number, value: string) {
      if (!this.seenGlobal && !this.seenSpecific) return;
      this.seenSeparator = true;
      if (!value) return; // empty Disallow/Allow is a no-op
      (this.seenSpecific ? specific : global).push({ kind, pattern: value, line: lineNum });
    }

    handleAllow(lineNum: number, value: string): void {
      this.record('allow', lineNum, value);
    }
    handleDisallow(lineNum: number, value: string): void {
      this.record('disallow', lineNum, value);
    }
    handleSitemap(_lineNum: number, value: string): void {
      if (value) sitemaps.push(value);
    }
  }

  const c = new Collector();
  parseRobotsTxt(robotsBody, c);
  return {
    rules: c.everSpecific ? specific : global,
    sitemaps,
    everSeenSpecificAgent: c.everSpecific,
  };
}

// ── DNR rule shape (subset of chrome.declarativeNetRequest.Rule we emit) ───────

export interface DnrRule {
  id: number;
  priority: number;
  action:
    | { type: 'block' }
    | { type: 'allow' }
    | { type: 'redirect'; redirect: { extensionPath: string } };
  condition: {
    regexFilter: string;
    resourceTypes: ResourceType[];
    tabIds: number[];
  };
}

const RE_META = /[.+?^${}()|[\]\\]/;

/** Translate a robots.txt path pattern (`*`, trailing `$`) to an RE2 fragment. */
export function pathPatternToRegex(pattern: string): string {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '*') out += '.*';
    else if (ch === '$' && i === pattern.length - 1) out += '$';
    else out += RE_META.test(ch) ? '\\' + ch : ch;
  }
  return out;
}

function hostAnchoredRegex(host: string, pattern: string): string {
  const hostEsc = host.replace(/[.+?^${}()|[\]\\*]/g, '\\$&');
  return `^https?://${hostEsc}(:\\d+)?${pathPatternToRegex(pattern)}`;
}

export interface CompileOptions {
  blockMode: BlockMode;
  /** First rule id to assign; ids increment from here. */
  startId: number;
  /** Safety cap on rules emitted for one origin. */
  maxRules?: number;
}

export interface CompileResult {
  rules: DnrRule[];
  nextId: number;
  sitemaps: string[];
  truncated: boolean;
}

const ALL_TYPES_FOR_ALLOW: ResourceType[] = [
  'main_frame',
  'sub_frame',
  'stylesheet',
  'script',
  'image',
  'font',
  'object',
  'xmlhttprequest',
  'ping',
  'csp_report',
  'media',
  'websocket',
  'webtransport',
  'webbundle',
  'other',
];

/**
 * Build the DNR session rules enforcing `entry` for `host`, scoped to `tabId`.
 * - policy 'allow'  -> no rules (robots absent => unrestricted)
 * - policy 'block'  -> block every request to the host (fail closed)
 * - policy 'parse'  -> a rule per (disallow pattern x block bucket) plus allow rules
 */
export function compileRules(
  entry: Pick<RobotsEntry, 'policy' | 'body'>,
  host: string,
  tabId: number,
  token: string,
  opts: CompileOptions,
): CompileResult {
  const maxRules = opts.maxRules ?? 4000;
  const rules: DnrRule[] = [];
  let id = opts.startId;
  let truncated = false;
  let sitemaps: string[] = [];

  const push = (rule: DnrRule): boolean => {
    if (rules.length >= maxRules) {
      truncated = true;
      return false;
    }
    rules.push(rule);
    return true;
  };

  if (entry.policy === 'allow') {
    return { rules, nextId: id, sitemaps, truncated };
  }

  if (entry.policy === 'block') {
    push({
      id: id++,
      priority: 1,
      action: { type: 'block' },
      condition: {
        regexFilter: `^https?://${host.replace(/[.+?^${}()|[\]\\*]/g, '\\$&')}(:\\d+)?/`,
        resourceTypes: ALL_TYPES_FOR_ALLOW,
        tabIds: [tabId],
      },
    });
    return { rules, nextId: id, sitemaps, truncated };
  }

  // policy === 'parse'
  const extracted = extractRules(entry.body, token);
  sitemaps = extracted.sitemaps;
  const buckets = blockBuckets(opts.blockMode);

  for (const rule of extracted.rules) {
    const regexFilter = hostAnchoredRegex(host, rule.pattern);
    const priority = Math.max(1, rule.pattern.length);

    if (rule.kind === 'allow') {
      // `allow` outranks block/redirect at equal priority -> longest-match ties
      // resolve in favour of Allow, matching Google's matcher.
      if (!push({ id: id++, priority, action: { type: 'allow' }, condition: { regexFilter, resourceTypes: ALL_TYPES_FOR_ALLOW, tabIds: [tabId] } })) break;
    } else {
      for (const bucket of buckets) {
        if (!push({ id: id++, priority, action: bucket.action, condition: { regexFilter, resourceTypes: bucket.resourceTypes, tabIds: [tabId] } })) break;
      }
      if (truncated) break;
    }
  }

  return { rules, nextId: id, sitemaps, truncated };
}
