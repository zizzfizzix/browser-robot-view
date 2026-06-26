import { describe, expect, it } from 'vitest';
import { ALL_RESOURCE_TYPES, blockBuckets, type ResourceType } from './smart-block';

function assertPartition(buckets: { resourceTypes: ResourceType[] }[]) {
  const seen = new Set<ResourceType>();
  for (const b of buckets) {
    for (const t of b.resourceTypes) {
      expect(seen.has(t), `duplicate resource type ${t}`).toBe(false);
      seen.add(t);
    }
  }
  expect([...seen].sort()).toEqual([...ALL_RESOURCE_TYPES].sort());
}

describe('blockBuckets', () => {
  it('smart mode partitions all resource types without overlap', () => {
    assertPartition(blockBuckets('smart'));
  });

  it('smart mode redirects documents to the block page and images to the pixel', () => {
    const buckets = blockBuckets('smart');
    const doc = buckets.find((b) => b.resourceTypes.includes('main_frame'))!;
    expect(doc.action).toEqual({ type: 'redirect', redirect: { extensionPath: '/blocked/403.html' } });
    const img = buckets.find((b) => b.resourceTypes.includes('image'))!;
    expect(img.action).toEqual({ type: 'redirect', redirect: { extensionPath: '/blocked/pixel.gif' } });
    const font = buckets.find((b) => b.resourceTypes.includes('font'))!;
    expect(font.action).toEqual({ type: 'block' });
  });

  it('block and 204 modes cancel every resource type', () => {
    for (const mode of ['block', '204'] as const) {
      const buckets = blockBuckets(mode);
      expect(buckets).toHaveLength(1);
      expect(buckets[0].action).toEqual({ type: 'block' });
      assertPartition(buckets);
    }
  });

  it('403 mode redirects everything to the block page', () => {
    const buckets = blockBuckets('403');
    expect(buckets).toHaveLength(1);
    expect(buckets[0].action).toEqual({
      type: 'redirect',
      redirect: { extensionPath: '/blocked/403.html' },
    });
  });
});
