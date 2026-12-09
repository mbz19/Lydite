import { describe, expect, it } from 'vitest';
import { computeTier } from '@/lib/tier';

describe('computeTier', () => {
  it.each([
    [100, true, 'S'],
    [80, true, 'S'],
    [100, false, 'A'],
    [80, false, 'A'],
    [79, true, 'A'],
    [60, false, 'A'],
    [59, true, 'B'],
    [40, false, 'B'],
    [39, true, 'C'],
    [20, false, 'C'],
    [19, true, 'D'],
    [0, false, 'D'],
  ] as const)('total %i, regulated %s → %s', (total, reg, tier) => {
    expect(computeTier(total, reg)).toBe(tier);
  });
});
