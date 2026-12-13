/**
 * The Tools table must derive tiers with `computeTier`, not echo the stored `tier` field. Invariant 6 keeps the two
 * equal in real data, so this feeds `toolRows` tools whose stored tier is deliberately wrong.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/data', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/lib/data')>();
  const tool = (slug: string, total: number, regulatedProvider: boolean, tier: string) => ({
    slug,
    name: slug,
    does: 'Sample tool',
    segment: 'banking',
    points: { reach: total - 20, independent: 10, transparency: 10 },
    total,
    tier,
    regulatedProvider,
    lastChecked: '2026-12-01',
    sample: true,
  });
  return {
    ...mod,
    getTools: () => [
      tool('unregulated-84', 84, false, 'S'),
      tool('regulated-84', 84, true, 'A'),
      tool('edge-80-unregulated', 80, false, 'S'),
      tool('edge-79', 79, true, 'S'),
      tool('edge-20', 20, false, 'D'),
      tool('edge-19', 19, false, 'C'),
    ],
  };
});

const { toolRows } = await import('@/lib/playbook');

describe('toolRows tier source', () => {
  it('ignores the stored tier and uses tier.ts', () => {
    const tiers = Object.fromEntries(toolRows().map((r) => [r.slug, [r.tier, r.capped]]));
    expect(tiers).toEqual({
      'unregulated-84': ['A', true],
      'regulated-84': ['S', false],
      'edge-80-unregulated': ['A', true],
      'edge-79': ['A', false],
      'edge-20': ['C', false],
      'edge-19': ['D', false],
    });
  });
});
