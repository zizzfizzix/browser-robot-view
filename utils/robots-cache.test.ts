import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RobotsCache } from './robots-cache';

interface FetchCall {
  url: string;
  headers: Record<string, string>;
}

/** Builds a fetch stub from a handler, recording each call. */
function makeFetch(handler: (url: string, call: number) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: (init?.headers as Record<string, string>) ?? {} });
    return handler(url, calls.length);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const ORIGIN = 'https://a.com';
const robots = (body: string, init?: ResponseInit) => new Response(body, { status: 200, ...init });

describe('RobotsCache', () => {
  let clock = 1_000;
  const now = () => clock;
  beforeEach(() => {
    clock = 1_000;
  });

  it('2xx -> parse policy and applies rules', async () => {
    const { fn, calls } = makeFetch(() => robots('User-agent: *\nDisallow: /x'));
    const cache = new RobotsCache({ fetchImpl: fn, now });
    expect((await cache.decide(`${ORIGIN}/x`, 'Bot')).allowed).toBe(false);
    expect((await cache.decide(`${ORIGIN}/y`, 'Bot')).allowed).toBe(true);
    expect(calls.length).toBe(1); // second call served from cache
  });

  it('4xx -> allow all', async () => {
    const { fn } = makeFetch(() => new Response('', { status: 404 }));
    const cache = new RobotsCache({ fetchImpl: fn, now });
    const d = await cache.decide(`${ORIGIN}/anything`, 'Bot');
    expect(d).toMatchObject({ allowed: true, reason: 'robots-absent' });
  });

  it('5xx -> block all (fail closed)', async () => {
    const { fn } = makeFetch(() => new Response('', { status: 503 }));
    const cache = new RobotsCache({ fetchImpl: fn, now });
    const d = await cache.decide(`${ORIGIN}/anything`, 'Bot');
    expect(d).toMatchObject({ allowed: false, reason: 'robots-unavailable' });
  });

  it('network error -> block all', async () => {
    const fn = (async () => {
      throw new Error('boom');
    }) as unknown as typeof fetch;
    const cache = new RobotsCache({ fetchImpl: fn, now });
    expect((await cache.decide(`${ORIGIN}/x`, 'Bot')).allowed).toBe(false);
  });

  it('caches within TTL and refetches after expiry', async () => {
    const { fn, calls } = makeFetch(() => robots('User-agent: *\nDisallow: /x'));
    const cache = new RobotsCache({ fetchImpl: fn, now, config: { cacheTtlMs: 1000 } });
    await cache.getEntry(ORIGIN);
    clock += 500;
    await cache.getEntry(ORIGIN);
    expect(calls.length).toBe(1);
    clock += 1000; // now past expiry
    await cache.getEntry(ORIGIN);
    expect(calls.length).toBe(2);
  });

  it('honors Cache-Control: max-age capped at the ceiling', async () => {
    const { fn } = makeFetch(() =>
      robots('User-agent: *', { headers: { 'cache-control': 'max-age=30' } }),
    );
    const cache = new RobotsCache({ fetchImpl: fn, now, config: { cacheTtlMs: 10_000 } });
    const e = await cache.getEntry(ORIGIN);
    expect(e.ttlMs).toBe(10_000); // 30s > 10s ceiling -> capped
  });

  it('dedups concurrent fetches per origin', async () => {
    let resolve!: (r: Response) => void;
    const { fn, calls } = makeFetch(() => new Promise<Response>((r) => (resolve = r)));
    const cache = new RobotsCache({ fetchImpl: fn, now });
    const p1 = cache.getEntry(ORIGIN);
    const p2 = cache.getEntry(ORIGIN);
    resolve(robots('User-agent: *'));
    await Promise.all([p1, p2]);
    expect(calls.length).toBe(1);
  });

  it('override() pins a body without fetching', async () => {
    const { fn, calls } = makeFetch(() => robots(''));
    const cache = new RobotsCache({ fetchImpl: fn, now });
    cache.override(ORIGIN, 'User-agent: *\nDisallow: /x');
    expect((await cache.decide(`${ORIGIN}/x`, 'Bot')).allowed).toBe(false);
    expect(calls.length).toBe(0);
    expect(cache.getAll()[0]).toMatchObject({ origin: ORIGIN, isOverride: true });
  });

  it('remove() forces a refetch', async () => {
    const { fn, calls } = makeFetch(() => robots('User-agent: *'));
    const cache = new RobotsCache({ fetchImpl: fn, now });
    await cache.getEntry(ORIGIN);
    cache.remove(ORIGIN);
    await cache.getEntry(ORIGIN);
    expect(calls.length).toBe(2);
  });

  it('evicts least-recently-set beyond cacheMax', async () => {
    const { fn } = makeFetch(() => robots('User-agent: *'));
    const cache = new RobotsCache({ fetchImpl: fn, now, config: { cacheMax: 2 } });
    await cache.getEntry('https://1.com');
    await cache.getEntry('https://2.com');
    await cache.getEntry('https://3.com');
    const origins = cache.getAll().map((e) => e.origin);
    expect(origins).toEqual(['https://2.com', 'https://3.com']);
  });

  it('revalidates with ETag and reuses the body on 304', async () => {
    const { fn, calls } = makeFetch((_url, call) =>
      call === 1
        ? robots('User-agent: *\nDisallow: /x', { headers: { etag: '"v1"' } })
        : new Response(null, { status: 304 }),
    );
    const cache = new RobotsCache({ fetchImpl: fn, now, config: { cacheTtlMs: 1000 } });
    await cache.getEntry(ORIGIN);
    clock += 2000; // expire
    const e = await cache.getEntry(ORIGIN);
    expect(calls.length).toBe(2);
    expect(calls[1].headers['if-none-match']).toBe('"v1"');
    // 304 keeps the original body/policy, just refreshes expiry.
    expect((await cache.decide(`${ORIGIN}/x`, 'Bot')).allowed).toBe(false);
    expect(e.expires).toBe(clock + 1000);
  });

  it('notifies onChange after mutations', async () => {
    const onChange = vi.fn();
    const { fn } = makeFetch(() => robots('User-agent: *'));
    const cache = new RobotsCache({ fetchImpl: fn, now, onChange });
    await cache.getEntry(ORIGIN);
    cache.override('https://b.com', 'User-agent: *');
    cache.remove(ORIGIN);
    expect(onChange).toHaveBeenCalledTimes(3);
  });
});
