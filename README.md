# Robot View

Browse a site **the way a crawler sees it**. Robot View enforces a site's
`robots.txt` in your browser as a chosen crawler (Googlebot, Bingbot, GPTBot,
ClaudeBot, PerplexityBot, …) and shows, per request, exactly what would be
blocked — an SEO/AEO debugging tool you drive from a side panel.

It is a browser-extension port of
[VorticonCmdr/robotstxtProxy](https://github.com/VorticonCmdr/robotstxtProxy)
(a Node forward proxy, Apache-2.0). The proxy/transport layer is replaced with
extension APIs; the decision logic, caching model, and smart-block strategy are
ported over.

## How it works

- **Inspection is opt-in.** The extension is dormant until you open the side
  panel; the panel holds a long-lived port to the background, and all
  work (fetching `robots.txt`, compiling rules, logging, auto-reload) is scoped
  to the **one tab** you're inspecting. Close the panel → everything is torn down.
- **A tab loads from many origins.** `robots.txt` is fetched and cached **per
  origin** (shared across tabs), while enforcement is installed **per inspected
  tab** via `declarativeNetRequest` session rules (`tabIds`).
- **Enforcement (Chrome MV3):** each origin's `Disallow`/`Allow` rules for the
  selected crawler are compiled into DNR rules. Disallowed requests are blocked
  or, in **smart** mode, redirected to a bundled stand-in by resource type — a
  1×1 GIF for images, an empty script/stylesheet, `{}` for fetch/XHR, a 403 page
  for documents — so pages degrade gracefully.
- **The block log** is computed by re-running the real parser over a
  non-blocking `webRequest` observation pass (DNR can't reliably report matches
  in a published extension), so every entry has an accurate reason and
  `robots.txt` line number.
- **First-load race:** rules for a freshly-seen origin aren't installed until its
  `robots.txt` is fetched, so Robot View **auto-reloads the inspected tab once**
  (toggleable) after warming cold origins; the main origin is also warmed
  proactively on navigation. Repeat/iterative browsing of a site needs no reload.

## Crawler selection

A predefined catalogue (`utils/crawlers.ts`) covers major search and AI crawlers
plus a **Custom** option. The selected token is always used for **matching**
(safe). Sending the crawler's real `User-Agent` header is a **separate opt-in,
off by default** — some WAFs/bot managers block spoofed crawler UAs and would
invalidate the test.

## Block modes

| Mode | Behavior |
|---|---|
| `smart` (default) | Redirect disallowed requests to type-appropriate stand-ins. |
| `403` | Show the block page for everything. |
| `204` / `block` | Cancel the request. |

## Develop

```bash
pnpm install          # also generates the offline icon bundle + wxt prepare
pnpm dev              # Chrome/Edge (loads the unpacked extension)
pnpm dev:firefox      # Firefox
pnpm build            # production build -> .output/chrome-mv3
pnpm build:firefox    # -> .output/firefox-mv2
pnpm test             # unit tests (parser/decide/cache/compiler/smart-block)
pnpm compile          # type-check
```

The extension icon toggles the panel (Chrome side panel / Firefox sidebar).

## Browser support

- **Chrome / Edge (MV3): supported and verified.** DNR enforcement, smart-block
  redirects, and the block log are tested end-to-end.
- **Firefox (MV2): builds, experimental.** Firefox's `declarativeNetRequest`
  support (session rules, `tabIds`) is less mature and enforcement is **not yet
  verified**. A faithful Firefox path using blocking `webRequest` +
  `filterResponseData` (which can rewrite response bodies and emit true
  403/204 statuses) is a planned enhancement.

## Known limitations

- **DNR ≠ Google parser semantics.** DNR matching approximates the parser's
  longest-match / `Allow`-override rules (priority = pattern length, `allow`
  outranks `block`) but can't reproduce every edge case (e.g. the `/index.html`
  directory fallback). **The parser is the source of truth for the block log;**
  DNR is best-effort enforcement.
- **No synthetic status codes on Chrome.** DNR can redirect or block but can't
  set a 403/204 status or synthesize a body, so `403`/`204` modes are
  approximated (see the Firefox enhancement above).
- **Dropped vs upstream:** TLS MITM, `CONNECT`, proxy auth, and WebSocket-upgrade
  filtering (irrelevant in-browser). `Crawl-delay` and `Sitemap` are not enforced
  (the parser doesn't expose them), matching the original.

## Credits

- Decision logic, caching, and smart-block strategy ported from
  [VorticonCmdr/robotstxtProxy](https://github.com/VorticonCmdr/robotstxtProxy)
  (Apache-2.0).
- Matching uses
  [`google-robotstxt-parser`](https://github.com/VorticonCmdr/google-robotstxt-parser)
  (Apache-2.0), a pure-JS port of Google's `robotstxt`.
- Built with [WXT](https://wxt.dev), Vue 3, and [Nuxt UI](https://ui.nuxt.com).

Licensed under Apache-2.0.
