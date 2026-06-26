import { describe, expect, it } from 'vitest';
import { decideFromEntry } from './decide';

const URL = 'https://example.com/secret/page';

describe('decideFromEntry', () => {
  it('allows everything when policy=allow (robots absent)', () => {
    const d = decideFromEntry({ policy: 'allow', body: '' }, 'Googlebot', URL);
    expect(d).toEqual({ allowed: true, reason: 'robots-absent', line: 0 });
  });

  it('blocks everything when policy=block (robots unavailable)', () => {
    const d = decideFromEntry({ policy: 'block', body: '' }, 'Googlebot', URL);
    expect(d).toEqual({ allowed: false, reason: 'robots-unavailable', line: 0 });
  });

  it('disallows a matching path and reports the line', () => {
    const body = 'User-agent: *\nDisallow: /secret/';
    const d = decideFromEntry({ policy: 'parse', body }, 'Googlebot', URL);
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe('robots-disallow');
    expect(d.line).toBe(2);
  });

  it('allows a non-matching path', () => {
    const body = 'User-agent: *\nDisallow: /admin/';
    const d = decideFromEntry({ policy: 'parse', body }, 'Googlebot', URL);
    expect(d.allowed).toBe(true);
    expect(d.reason).toBe('robots-allow');
  });

  it('lets a specific agent group override the wildcard group', () => {
    const body = ['User-agent: *', 'Disallow: /secret/', '', 'User-agent: Googlebot', 'Allow: /'].join(
      '\n',
    );
    expect(decideFromEntry({ policy: 'parse', body }, 'Googlebot', URL).allowed).toBe(true);
    expect(decideFromEntry({ policy: 'parse', body }, 'Bingbot', URL).allowed).toBe(false);
  });

  it('honors longest-match-wins (Allow beats shorter Disallow)', () => {
    const body = 'User-agent: *\nDisallow: /secret/\nAllow: /secret/page';
    expect(decideFromEntry({ policy: 'parse', body }, 'Googlebot', URL).allowed).toBe(true);
  });

  it('defaults to the wildcard agent when ua is empty', () => {
    const body = 'User-agent: *\nDisallow: /secret/';
    expect(decideFromEntry({ policy: 'parse', body }, '', URL).allowed).toBe(false);
  });
});
