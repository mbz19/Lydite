import { describe, expect, it } from 'vitest';
import {
  CAROUSEL_CAPS,
  SECTION_WEIGHT,
  TOP5_RULES,
  score,
  scoreParts,
  selectTop5,
  type RankInput,
} from '@/lib/rank';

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
      sectionWeight: 10,
      aiBonus: 10,
      consumerImpact: 7,
      total: 62,
    });
  });
  it('gives the AI bonus to Personal Finance stories only', () => {
    expect(scoreParts(s('regulation', { aiInvolved: true }), LATEST).aiBonus).toBe(10);
    for (const sec of ['infra', 'models', 'papers'] as const)
      expect(scoreParts(s(sec, { aiInvolved: true }), LATEST).aiBonus).toBe(0);
  });
  it('weighs AI Infrastructure highest, then Models & Labs, then Personal Finance and Papers', () => {
    expect(SECTION_WEIGHT).toEqual({
      infra: 30,
      models: 15,
      regulation: 12,
      money: 10,
      papers: 8,
      'on-x': 0,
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
  it('uses the Phase 2 rules: ≥3 AI Infrastructure, ≤1 Personal Finance, ≤1 Models & Labs', () => {
    expect(TOP5_RULES).toEqual({ min: { infra: 3 }, max: { pf: 1, models: 1 } });
    expect(CAROUSEL_CAPS).toEqual({ models: 3, pf: 2 });
  });

  it('swaps in AI Infrastructure stories to meet the quota, then caps Personal Finance at one', () => {
    const day = [
      s('regulation', { slug: 'r1', rank: 100 }),
      s('regulation', { slug: 'r2', rank: 99 }),
      s('money', { slug: 'm1', rank: 98 }),
      s('money', { slug: 'm2', rank: 97 }),
      s('papers', { slug: 'c1', rank: 96 }),
      s('infra', { slug: 'f1', rank: 50 }),
      s('infra', { slug: 'f2', rank: 49 }),
      s('infra', { slug: 'f3', rank: 48 }),
      s('models', { slug: 'ai1', rank: 47 }),
      s('papers', { slug: 'c2', rank: 46 }),
    ];
    const top = selectTop5(day, LATEST).map((x) => x.slug);
    // Quota: c1, m2, m1 make way for f1–f3. Cap: r2 makes way for c1, the best story left outside a full group.
    expect(top).toEqual(['r1', 'c1', 'f1', 'f2', 'f3']);
  });

  it('sorts the final five by score (slot 1 = top story)', () => {
    const day = [
      s('papers', { slug: 'p' }),
      s('money', { slug: 'm1', consumerImpact: 9 }),
      s('infra', { slug: 'f' }),
      s('regulation', { slug: 'r' }),
      s('models', { slug: 'ai' }),
    ];
    const top = selectTop5(day, LATEST);
    for (let i = 1; i < top.length; i++) expect(top[i - 1].score).toBeGreaterThanOrEqual(top[i].score);
    expect(top.map((x) => x.slug)).toEqual(['f', 'ai', 'm1', 'r', 'p']);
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

  it('handles a day with no AI Infrastructure story without looping, and never swaps in a capped extra', () => {
    const day = [
      s('regulation', { slug: 'r1', rank: 100 }),
      s('money', { slug: 'm1', rank: 99 }),
      s('money', { slug: 'm2', rank: 98 }),
      s('models', { slug: 'ai1', rank: 97 }),
      s('models', { slug: 'ai2', rank: 96 }),
      s('papers', { slug: 'c1', rank: 90 }),
      s('papers', { slug: 'c2', rank: 89 }),
      s('papers', { slug: 'c3', rank: 88 }),
    ];
    // m2, m1 → c1, c2 (Personal Finance cap); ai2 → c3, skipping m1/m2 because Personal Finance is full.
    expect(selectTop5(day, LATEST).map((x) => x.slug)).toEqual(['r1', 'ai1', 'c1', 'c2', 'c3']);
  });

  it('keeps capped extras when there is nothing else to swap in (a thin day still fills its slots)', () => {
    const day = [
      s('regulation', { slug: 'r1', rank: 100 }),
      s('money', { slug: 'm1', rank: 99 }),
      s('money', { slug: 'm2', rank: 98 }),
      s('models', { slug: 'ai1', rank: 97 }),
      s('models', { slug: 'ai2', rank: 96 }),
    ];
    expect(selectTop5(day, LATEST).map((x) => x.slug)).toEqual(['r1', 'm1', 'm2', 'ai1', 'ai2']);
  });

  it('returns fewer than five on a thin day', () => {
    expect(selectTop5([s('money'), s('infra')], LATEST)).toHaveLength(2);
  });
});

describe('Models & Labs', () => {
  it('caps slots 1–5 at one models story, keeping the highest-scoring one', () => {
    const day = [
      s('models', { slug: 'ai1', rank: 100 }),
      s('models', { slug: 'ai2', rank: 99 }),
      s('models', { slug: 'ai3', rank: 98 }),
      s('infra', { slug: 'f1', rank: 90 }),
      s('infra', { slug: 'f2', rank: 89 }),
      s('infra', { slug: 'f3', rank: 88 }),
      s('papers', { slug: 'c1', rank: 50 }),
      s('regulation', { slug: 'r1', rank: 40 }),
    ];
    expect(selectTop5(day, LATEST).map((x) => x.slug)).toEqual(['ai1', 'f1', 'f2', 'f3', 'c1']);
  });

  it('keeps extra models stories when there is nothing else to swap in (no loop)', () => {
    const day = [
      s('models', { slug: 'ai1', rank: 100 }),
      s('models', { slug: 'ai2', rank: 99 }),
      s('money', { slug: 'm1', rank: 50 }),
    ];
    expect(selectTop5(day, LATEST).map((x) => x.slug)).toEqual(['ai1', 'ai2', 'm1']);
  });

  it('one models story in the top 5 is left alone', () => {
    const day = [
      s('models', { slug: 'ai1', rank: 100 }),
      s('infra', { slug: 'f1', rank: 90 }),
      s('infra', { slug: 'f2', rank: 89 }),
      s('infra', { slug: 'f3', rank: 88 }),
      s('papers', { slug: 'c1', rank: 87 }),
      s('papers', { slug: 'c2', rank: 10 }),
    ];
    expect(selectTop5(day, LATEST).map((x) => x.slug)).toEqual(['ai1', 'f1', 'f2', 'f3', 'c1']);
  });
});
