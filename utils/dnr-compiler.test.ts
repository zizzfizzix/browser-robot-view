import { describe, expect, it } from 'vitest';
import { compileRules, extractRules, pathPatternToRegex } from './dnr-compiler';

describe('extractRules', () => {
  it('selects the specific-agent group over the wildcard group', () => {
    const body = [
      'User-agent: *',
      'Disallow: /everyone',
      '',
      'User-agent: Googlebot',
      'Disallow: /google-only',
      'Allow: /google-only/ok',
    ].join('\n');
    const g = extractRules(body, 'Googlebot');
    expect(g.everSeenSpecificAgent).toBe(true);
    expect(g.rules.map((r) => r.pattern)).toEqual(['/google-only', '/google-only/ok']);

    const b = extractRules(body, 'Bingbot');
    expect(b.everSeenSpecificAgent).toBe(false);
    expect(b.rules.map((r) => r.pattern)).toEqual(['/everyone']);
  });

  it('collects sitemaps and skips empty patterns', () => {
    const body = ['Sitemap: https://x.com/sitemap.xml', 'User-agent: *', 'Disallow:', 'Disallow: /a'].join(
      '\n',
    );
    const r = extractRules(body, 'Bot');
    expect(r.sitemaps).toEqual(['https://x.com/sitemap.xml']);
    expect(r.rules.map((x) => x.pattern)).toEqual(['/a']); // empty Disallow dropped
  });
});

describe('pathPatternToRegex', () => {
  it('translates wildcards and trailing anchor, escapes metachars', () => {
    expect(pathPatternToRegex('/a*b')).toBe('/a.*b');
    expect(pathPatternToRegex('/a$')).toBe('/a$');
    expect(pathPatternToRegex('/a.b?c')).toBe('/a\\.b\\?c');
    // mid-string $ is literal
    expect(pathPatternToRegex('/a$b')).toBe('/a\\$b');
  });

  it('produces regexes that match like robots prefix matching', () => {
    const re = new RegExp(pathPatternToRegex('/secret/'));
    expect(re.test('/secret/page')).toBe(true);
    expect(re.test('/public/')).toBe(false);
    const end = new RegExp(pathPatternToRegex('/exact$'));
    expect(end.test('/exact')).toBe(true);
    expect(end.test('/exactly')).toBe(false);
  });
});

describe('compileRules', () => {
  const host = 'example.com';

  it('emits no rules when policy=allow', () => {
    const r = compileRules({ policy: 'allow', body: '' }, host, 7, 'Googlebot', {
      blockMode: 'smart',
      startId: 1,
    });
    expect(r.rules).toHaveLength(0);
  });

  it('blocks every request when policy=block', () => {
    const r = compileRules({ policy: 'block', body: '' }, host, 7, 'Googlebot', {
      blockMode: 'block',
      startId: 1,
    });
    expect(r.rules).toHaveLength(1);
    expect(r.rules[0].action).toEqual({ type: 'block' });
    expect(r.rules[0].condition.tabIds).toEqual([7]);
    expect(new RegExp(r.rules[0].condition.regexFilter).test('https://example.com/anything')).toBe(
      true,
    );
  });

  it('compiles smart-mode disallow into per-bucket rules with a host+tab anchor', () => {
    const body = 'User-agent: *\nDisallow: /secret/';
    const r = compileRules({ policy: 'parse', body }, host, 42, 'Googlebot', {
      blockMode: 'smart',
      startId: 100,
    });
    // 6 buckets for smart mode, one disallow pattern.
    expect(r.rules).toHaveLength(6);
    for (const rule of r.rules) {
      expect(rule.condition.tabIds).toEqual([42]);
      expect(rule.id).toBeGreaterThanOrEqual(100);
      const re = new RegExp(rule.condition.regexFilter);
      expect(re.test('https://example.com/secret/x')).toBe(true);
      expect(re.test('https://other.com/secret/x')).toBe(false);
    }
    const imageRule = r.rules.find((x) => x.condition.resourceTypes.includes('image'))!;
    expect(imageRule.action).toEqual({
      type: 'redirect',
      redirect: { extensionPath: '/blocked/pixel.gif' },
    });
  });

  it('gives Allow rules an `allow` action and length-based priority', () => {
    const body = 'User-agent: *\nDisallow: /a/\nAllow: /a/keep';
    const r = compileRules({ policy: 'parse', body }, host, 1, 'Googlebot', {
      blockMode: 'block',
      startId: 1,
    });
    const allow = r.rules.find((x) => x.action.type === 'allow')!;
    const block = r.rules.find((x) => x.action.type === 'block')!;
    expect(allow.priority).toBe('/a/keep'.length);
    expect(block.priority).toBe('/a/'.length);
    // longer Allow outranks shorter Disallow -> /a/keep is reachable
    expect(allow.priority).toBeGreaterThan(block.priority);
  });

  it('truncates at maxRules and reports it', () => {
    const lines = ['User-agent: *'];
    for (let i = 0; i < 50; i++) lines.push(`Disallow: /p${i}/`);
    const r = compileRules({ policy: 'parse', body: lines.join('\n') }, host, 1, 'Bot', {
      blockMode: 'smart',
      startId: 1,
      maxRules: 10,
    });
    expect(r.truncated).toBe(true);
    expect(r.rules.length).toBeLessThanOrEqual(10);
  });

  it('assigns unique sequential ids and returns nextId', () => {
    const body = 'User-agent: *\nDisallow: /x\nDisallow: /y';
    const r = compileRules({ policy: 'parse', body }, host, 1, 'Bot', {
      blockMode: 'block',
      startId: 1,
    });
    const ids = r.rules.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(r.nextId).toBe(Math.max(...ids) + 1);
  });
});
