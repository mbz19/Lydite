import { describe, expect, it } from 'vitest';
import { getTools } from '@/lib/data';
import { methodsByStage, latestMethodStories, toolRows } from '@/lib/playbook';
import { computeTier } from '@/lib/tier';

describe('playbook', () => {
  it('every tool tier comes from tier.ts', () => {
    for (const r of toolRows()) {
      const t = getTools().find((x) => x.slug === r.slug)!;
      expect(r.tier).toBe(computeTier(t.total, t.regulatedProvider));
    }
  });
  it('an 80+ unregulated sample tool shows A (capped)', () => {
    const pc = toolRows().find((r) => r.slug === 'penny-compass')!;
    expect(pc.total).toBeGreaterThanOrEqual(80);
    expect(pc.regulatedProvider).toBe(false);
    expect(pc.tier).toBe('A');
    expect(pc.capped).toBe(true);
  });
  it('tools sort by points, high to low', () => {
    const totals = toolRows().map((r) => r.total);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
  });
  it('has 5 stages with 3 methods each, in spec order', () => {
    const s = methodsByStage();
    expect(s.map((x) => x.stage)).toEqual(['score', 'watch', 'advise', 'move', 'prove']);
    expect(s.every((x) => x.methods.length === 3)).toBe(true);
  });
  it('Latest strip shows the 3 newest method-tagged stories', () => {
    const l = latestMethodStories(3);
    expect(l).toHaveLength(3);
    const times = l.map((s) => Date.parse(s.publishedAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
});
