// Maps a block mode + resource type to the DNR action used to enforce a
// disallowed request. Ported in spirit from the upstream proxy's smart-block
// strategy (src/httpProxy.js), adapted to MV3 declarativeNetRequest.
//
// Chrome MV3 limitation: DNR can only block or redirect — it cannot synthesize a
// response body or set a custom status code. The "smart" mode therefore redirects
// each resource type to a bundled stand-in (a 1x1 GIF, an empty script, etc.) so
// pages degrade gracefully instead of showing broken-resource errors. True 403/204
// *status* responses are not achievable on Chrome and are approximated (see below);
// a faithful version is possible later on the Firefox webRequest path.

export type BlockMode = 'smart' | '403' | '204' | 'block';

/** Extension-relative paths to the bundled stand-in resources. */
export const BLOCKED_ASSETS = {
  pixelGif: '/blocked/pixel.gif',
  emptyJs: '/blocked/empty.js',
  emptyCss: '/blocked/empty.css',
  blockedJson: '/blocked/blocked.json',
  blockPage: '/blocked/403.html',
} as const;

export type ResourceType =
  | 'main_frame'
  | 'sub_frame'
  | 'stylesheet'
  | 'script'
  | 'image'
  | 'font'
  | 'object'
  | 'xmlhttprequest'
  | 'ping'
  | 'csp_report'
  | 'media'
  | 'websocket'
  | 'webtransport'
  | 'webbundle'
  | 'other';

export const ALL_RESOURCE_TYPES: ResourceType[] = [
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

export type RuleAction =
  | { type: 'block' }
  | { type: 'redirect'; redirect: { extensionPath: string } };

export interface ActionBucket {
  resourceTypes: ResourceType[];
  action: RuleAction;
}

const redirect = (extensionPath: string): RuleAction => ({
  type: 'redirect',
  redirect: { extensionPath },
});
const BLOCK: RuleAction = { type: 'block' };

// Resource types that get a type-appropriate stand-in in "smart" mode.
const SMART_REDIRECTS: { types: ResourceType[]; path: string }[] = [
  { types: ['main_frame', 'sub_frame'], path: BLOCKED_ASSETS.blockPage },
  { types: ['script'], path: BLOCKED_ASSETS.emptyJs },
  { types: ['stylesheet'], path: BLOCKED_ASSETS.emptyCss },
  { types: ['image'], path: BLOCKED_ASSETS.pixelGif },
  { types: ['xmlhttprequest'], path: BLOCKED_ASSETS.blockedJson },
];

/**
 * The set of (resourceTypes -> action) buckets for a block mode. The DNR compiler
 * emits one rule per (disallow pattern x bucket). Buckets are non-overlapping so
 * rules never compete at equal priority.
 */
export function blockBuckets(mode: BlockMode): ActionBucket[] {
  switch (mode) {
    case 'smart': {
      const covered = new Set(SMART_REDIRECTS.flatMap((r) => r.types));
      const rest = ALL_RESOURCE_TYPES.filter((t) => !covered.has(t));
      return [
        ...SMART_REDIRECTS.map((r) => ({ resourceTypes: r.types, action: redirect(r.path) })),
        // Fonts, media, objects, websockets, pings, etc. have no useful stand-in.
        { resourceTypes: rest, action: BLOCK },
      ];
    }
    case '403':
      // Approximation: show the block page for everything. (Cannot set a 403 status
      // via DNR; sub-resources receive an HTML body — still clearly "blocked".)
      return [{ resourceTypes: ALL_RESOURCE_TYPES, action: redirect(BLOCKED_ASSETS.blockPage) }];
    case '204':
    case 'block':
      // Cancel the request outright (closest to "no content" on Chrome DNR).
      return [{ resourceTypes: ALL_RESOURCE_TYPES, action: BLOCK }];
  }
}
