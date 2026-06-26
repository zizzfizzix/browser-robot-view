// Predefined crawler catalogue: "what does Googlebot / Bing / OpenAI / Anthropic
// see?". Each entry carries the product `token` fed to the robots.txt matcher
// (matching is always safe) and the full `ua` string used only when UA spoofing is
// explicitly enabled (off by default — some WAFs block spoofed crawler UAs).

export type CrawlerCategory = 'Search' | 'AI' | 'Other';

export interface Crawler {
  id: string;
  label: string;
  category: CrawlerCategory;
  /** Product token robots.txt groups match on (passed to the parser). */
  token: string;
  /** Full User-Agent header, used only when spoofing is enabled. */
  ua: string;
}

export const CUSTOM_CRAWLER_ID = 'custom';

export const CRAWLERS: Crawler[] = [
  // ── Search engines ──────────────────────────────────────────────────────────
  {
    id: 'googlebot',
    label: 'Googlebot',
    category: 'Search',
    token: 'Googlebot',
    ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  },
  {
    id: 'googlebot-smartphone',
    label: 'Googlebot (Smartphone)',
    category: 'Search',
    token: 'Googlebot',
    ua: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  },
  {
    id: 'googlebot-image',
    label: 'Googlebot-Image',
    category: 'Search',
    token: 'Googlebot-Image',
    ua: 'Googlebot-Image/1.0',
  },
  {
    id: 'googlebot-news',
    label: 'Googlebot-News',
    category: 'Search',
    token: 'Googlebot-News',
    ua: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  },
  {
    id: 'bingbot',
    label: 'Bingbot',
    category: 'Search',
    token: 'bingbot',
    ua: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  },
  {
    id: 'duckduckbot',
    label: 'DuckDuckBot',
    category: 'Search',
    token: 'DuckDuckBot',
    ua: 'DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)',
  },
  {
    id: 'yandexbot',
    label: 'YandexBot',
    category: 'Search',
    token: 'Yandex',
    ua: 'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
  },
  {
    id: 'baiduspider',
    label: 'Baiduspider',
    category: 'Search',
    token: 'Baiduspider',
    ua: 'Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)',
  },
  {
    id: 'applebot',
    label: 'Applebot',
    category: 'Search',
    token: 'Applebot',
    ua: 'Mozilla/5.0 (compatible; Applebot/0.1; +http://www.apple.com/go/applebot)',
  },
  // ── AI crawlers ─────────────────────────────────────────────────────────────
  {
    id: 'gptbot',
    label: 'GPTBot (OpenAI)',
    category: 'AI',
    token: 'GPTBot',
    ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.1; +https://openai.com/gptbot',
  },
  {
    id: 'oai-searchbot',
    label: 'OAI-SearchBot (OpenAI)',
    category: 'AI',
    token: 'OAI-SearchBot',
    ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
  },
  {
    id: 'chatgpt-user',
    label: 'ChatGPT-User (OpenAI)',
    category: 'AI',
    token: 'ChatGPT-User',
    ua: 'Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)',
  },
  {
    id: 'claudebot',
    label: 'ClaudeBot (Anthropic)',
    category: 'AI',
    token: 'ClaudeBot',
    ua: 'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  },
  {
    id: 'anthropic-ai',
    label: 'anthropic-ai (Anthropic)',
    category: 'AI',
    token: 'anthropic-ai',
    ua: 'Mozilla/5.0 (compatible; anthropic-ai/1.0; +https://www.anthropic.com)',
  },
  {
    id: 'perplexitybot',
    label: 'PerplexityBot',
    category: 'AI',
    token: 'PerplexityBot',
    ua: 'Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
  },
  {
    id: 'ccbot',
    label: 'CCBot (Common Crawl)',
    category: 'AI',
    token: 'CCBot',
    ua: 'CCBot/2.0 (https://commoncrawl.org/faq/)',
  },
  // ── Other ───────────────────────────────────────────────────────────────────
  {
    id: 'amazonbot',
    label: 'Amazonbot',
    category: 'Other',
    token: 'Amazonbot',
    ua: 'Mozilla/5.0 (compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)',
  },
  {
    id: 'meta-externalagent',
    label: 'Meta (meta-externalagent)',
    category: 'Other',
    token: 'meta-externalagent',
    ua: 'meta-externalagent/1.1 (+https://developer.facebook.com/docs/sharing/webmasters/crawler)',
  },
];

const BY_ID = new Map(CRAWLERS.map((c) => [c.id, c]));

export function getCrawler(id: string): Crawler | undefined {
  return BY_ID.get(id);
}

/**
 * Resolve the active match token + UA string from settings. Falls back to the
 * default crawler if an unknown id is stored; honors custom token/UA.
 */
export function resolveCrawler(opts: {
  crawlerId: string;
  customToken?: string;
  customUa?: string;
}): { token: string; ua: string; label: string } {
  if (opts.crawlerId === CUSTOM_CRAWLER_ID) {
    const token = (opts.customToken || '').trim() || '*';
    return { token, ua: (opts.customUa || '').trim() || token, label: 'Custom' };
  }
  const c = getCrawler(opts.crawlerId) ?? CRAWLERS[0];
  return { token: c.token, ua: c.ua, label: c.label };
}
