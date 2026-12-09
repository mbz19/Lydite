import { describe, expect, it } from 'vitest';
import { score, scoreParts, selectTop5, type RankInput } from '@/lib/rank';

const LATEST = '2026-12-08T16:00:00-05:00';
let n = 0;
function s(section: RankInput['section'], opts: Partial<RankInput> = {}): RankInput {
  n++;
  return {
    slug: opts.slug ?? `s${String(n).padStart(2, '0')}`,
    section,
    publishedAt: opts.publishedAt ?? LATEST,
    sourceTier: opts.sourceTier ?? 1,
    aiInvolved: opts.aiInvolved ?? false,
    consumerImpact: opts.consumerImpact ?? 5,
    rank: opts.rank,
  };
}

describe('score', () => {
  it('adds recency, source tier, section weight, AI bonus and consumer impact', () => {
    const p = scoreParts(
      s('money', {
        publishedAt: '2026-12-08T04:00:00-05:00',
        sourceTier: 2,
        aiInvolved: true,
        consumerImpact: 7,
      }),
      LATEST,
    );
    expect(p).toMatchObject({
      recency: 20,
      sourceTier: 15,
      sectionWeight: 25,
      aiBonus: 10,
      consumerImpact: 7,
      total: 77,
    });
  });
  it('recency bottoms out at 0 after 24 hours', () => {
    expect(scoreParts(s('papers', { publishedAt: '2026-12-06T16:00:00-05:00' }), LATEST).recency).toBe(0);
  });
  it('a stored rank overrides the computed score', () => {
    expect(score(s('on-x', { rank: 999 }), LATEST)).toBe(999);
  });
});

describe('selectTop5', () => {
  it('swaps in Your Money and Fintech stories to meet the quotas', () => {
    // Regulation outscores everything via consumer impact; the day has money and fintech candidates.
    const day = [
      s('regulation', { slug: 'r1', consumerImpact: 10, aiInvolved: true }),
      s('regulation', { slug: 'r2', consumerImpact: 10, aiInvolved: true }),
      s('regulation', { slug: 'r3', consumerImpact: 10, aiInvolved: true }),
      s('regulation', { slug: 'r4', consumerImpact: 10, aiInvolved: true }),
      s('regulation', { slug: 'r5', consumerImpact: 10, aiInvolved: true }),
      s('money', { slug: 'm1', consumerImpact: 0 }),
      s('money', { slug: 'm2', consumerImpact: 0, publishedAt: '2026-12-08T10:00:00-05:00' }),
      s('fintech', { slug: 'f1', consumerImpact: 0 }),
      s('companies', { slug: 'c1' }),
    ];
    const top = selectTop5(day, LATEST).map((x) => x.slug);
    expect(top).toHaveLength(5);
    expect(top.filter((x) => x.startsWith('m'))).toHaveLength(2);
    expect(top.filter((x) => x.startsWith('f'))).toHaveLength(1);
    // The highest-scoring regulation stories survive; the lowest are swapped out.
    expect(top).toContain('r1');
    expect(top).toContain('r2');
    expect(top).not.toContain('r5');
  });

  it('sorts the final five by score (slot 1 = top story)', () => {
    const day = [
      s('papers', { slug: 'p' }),
      s('money', { slug: 'm1', consumerImpact: 9 }),
      s('money', { slug: 'm2' }),
      s('fintech', { slug: 'f' }),
      s('regulation', { slug: 'r' }),
    ];
    const top = selectTop5(day, LATEST);
    for (let i = 1; i < top.length; i++) expect(top[i - 1].score).toBeGreaterThanOrEqual(top[i].score);
    expect(top[0].slug).toBe('m1');
  });

  it('breaks ties by publishedAt (newer first), then slug', () => {
    const day = [
      s('money', { slug: 'b', publishedAt: '2026-12-08T15:00:00-05:00', consumerImpact: 6 }),
      s('money', { slug: 'a', publishedAt: '2026-12-08T15:00:00-05:00', consumerImpact: 6 }),
      // One hour older (recency −2) but +2 impact: same score, older → after a and b.
      s('money', { slug: 'c', publishedAt: '2026-12-08T14:00:00-05:00', consumerImpact: 8 }),
    ];
    const top = selectTop5(day, '2026-12-08T15:00:00-05:00');
    expect(top.map((x) => x.score)).toEqual([top[0].score, top[0].score, top[0].score]);
    expect(top.map((x) => x.slug)).toEqual(['a', 'b', 'c']);
  });

  it('handles a day with no Fintech story without looping', () => {
    const early = '2026-12-08T14:00:00-05:00';
    const day = [
      s('regulation', { slug: 'r1', consumerImpact: 10, aiInvolved: true }), // 95
      s('regulation', { slug: 'r2', consumerImpact: 10, aiInvolved: true }),
      s('regulation', { slug: 'r3', consumerImpact: 10, aiInvolved: true }),
      s('companies', { slug: 'c1', consumerImpact: 10, aiInvolved: true }), // 90
      s('papers', { slug: 'p1', consumerImpact: 10, aiInvolved: true }), // 85
      s('money', { slug: 'm1', consumerImpact: 0, publishedAt: early }), // 82
      s('money', { slug: 'm2', consumerImpact: 0, publishedAt: early }),
      s('money', { slug: 'm3', consumerImpact: 0, publishedAt: early }),
    ];
    const top = selectTop5(day, LATEST).map((x) => x.slug);
    // Papers and Companies (lowest, no quota) are swapped out; there is no Fintech to swap in.
    expect(top).toEqual(['r1', 'r2', 'r3', 'm1', 'm2']);
  });

  it('swaps out a surplus Your Money story when Fintech is missing', () => {
    const day = [
      s('money', { slug: 'm1', consumerImpact: 10 }),
      s('money', { slug: 'm2', consumerImpact: 9 }),
      s('money', { slug: 'm3', consumerImpact: 8 }),
      s('money', { slug: 'm4', consumerImpact: 7 }),
      s('money', { slug: 'm5', consumerImpact: 6 }),
      s('fintech', { slug: 'f1', consumerImpact: 0 }),
    ];
    const top = selectTop5(day, LATEST).map((x) => x.slug);
    expect(top).toEqual(['m1', 'm2', 'm3', 'm4', 'f1']);
  });

  it('returns fewer than five on a thin day', () => {
    expect(selectTop5([s('money'), s('fintech')], LATEST)).toHaveLength(2);
  });
});

describe('AI & Tech', () => {
  it('weighs ai-tech at 8 (between papers 5 and companies 10)', () => {
    expect(scoreParts(s('ai-tech'), LATEST).sectionWeight).toBe(8);
  });

  it('caps slots 1–5 at one ai-tech story, keeping the highest-scoring one', () => {
    const day = [
      s('ai-tech', { slug: 'ai1', rank: 100 }),
      s('ai-tech', { slug: 'ai2', rank: 99 }),
      s('ai-tech', { slug: 'ai3', rank: 98 }),
      s('money', { slug: 'm1', rank: 90 }),
      s('money', { slug: 'm2', rank: 89 }),
      s('fintech', { slug: 'f1', rank: 88 }),
      s('companies', { slug: 'c1', rank: 50 }),
      s('regulation', { slug: 'r1', rank: 40 }),
    ];
    const top = selectTop5(day, LATEST).map((x) => x.slug);
    expect(top).toEqual(['ai1', 'm1', 'm2', 'f1', 'c1']);
  });

  it('applies the cap after the quota swap, and the quotas still hold', () => {
    const day = [
      s('ai-tech', { slug: 'ai1', rank: 100 }),
      s('ai-tech', { slug: 'ai2', rank: 99 }),
      s('companies', { slug: 'c1', rank: 95 }),
      s('companies', { slug: 'c2', rank: 94 }),
      s('companies', { slug: 'c3', rank: 93 }),
      s('money', { slug: 'm1', rank: 50 }),
      s('money', { slug: 'm2', rank: 49 }),
      s('fintech', { slug: 'f1', rank: 40 }),
    ];
    const top = selectTop5(day, LATEST);
    expect(top.map((x) => x.slug)).toEqual(['ai1', 'c1', 'm1', 'm2', 'f1']);
    expect(top.filter((x) => x.section === 'ai-tech')).toHaveLength(1);
    expect(top.filter((x) => x.section === 'money')).toHaveLength(2);
    expect(top.filter((x) => x.section === 'fintech')).toHaveLength(1);
  });

  it('keeps extra ai-tech stories when there is nothing else to swap in (no loop)', () => {
    const day = [
      s('ai-tech', { slug: 'ai1', rank: 100 }),
      s('ai-tech', { slug: 'ai2', rank: 99 }),
      s('money', { slug: 'm1', rank: 50 }),
    ];
    expect(selectTop5(day, LATEST).map((x) => x.slug)).toEqual(['ai1', 'ai2', 'm1']);
  });

  it('one ai-tech story in the top 5 is left alone', () => {
    const day = [
      s('ai-tech', { slug: 'ai1', rank: 100 }),
      s('money', { slug: 'm1', rank: 90 }),
      s('money', { slug: 'm2', rank: 89 }),
      s('fintech', { slug: 'f1', rank: 88 }),
      s('companies', { slug: 'c1', rank: 87 }),
      s('companies', { slug: 'c2', rank: 10 }),
    ];
    expect(selectTop5(day, LATEST).map((x) => x.slug)).toEqual(['ai1', 'm1', 'm2', 'f1', 'c1']);
  });
});
