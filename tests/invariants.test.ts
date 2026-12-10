import { describe, expect, it } from 'vitest';
import { StorySchema } from '@/lib/schema';
import { readFixture, runInvariants } from './helpers';
import { validateAll } from '@/lib/data';

describe('§12 invariants', () => {
  it('the base fixture passes every invariant', () => {
    expect(runInvariants()).toEqual([]);
  });

  for (let n = 1; n <= 10; n++) {
    const file = {
      1: 'inv1-sample-labeling.json',
      2: 'inv2-footnotes.json',
      3: 'inv3-invented-figures.json',
      4: 'inv4-sample-isolation.json',
      5: 'inv5-human-review.json',
      6: 'inv6-tier.json',
      7: 'inv7-references.json',
      8: 'inv8-merge-safety.json',
      9: 'inv9-deal-sourcing.json',
      10: 'inv10-ai-tech.json',
    }[n]!;
    it(`fixture ${file} fails invariant ${n}`, () => {
      const errors = runInvariants(readFixture(file));
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.startsWith(`[${n} `))).toBe(true);
    });
  }

  it('invariant 2 reports an unmerged record once (it appears in both raw and merged lists)', () => {
    const errors = runInvariants(readFixture('inv2-footnotes.json')).filter((e) => e.startsWith('[2 '));
    expect(errors).toEqual(['[2 footnotes] sample-co.fundingTotal cites footnote 7, which does not exist']);
  });

  it('invariant 6 catches an 80+ unregulated tool marked S', () => {
    const errors = runInvariants({ patch: { tools: [{ slug: 'base-tool', tier: 'S' }] } });
    expect(errors).toContain('[6 tier consistency] tool base-tool tier S ≠ computed A');
  });

  it('invariant 9 matches path-scoped exclusions (CNBC Select) but not the rest of the domain', () => {
    const select = runInvariants({
      patch: {
        deals: [
          {
            id: 'base-deal',
            sample: false,
            companySlug: 'real-co',
            sourceUrl: 'https://www.cnbc.com/select/best-cards/',
            sourceLabel: 'press',
          },
        ],
        stories: [{ slug: 'base-story', dealId: null }],
      },
    });
    expect(select.some((e) => e.startsWith('[9 '))).toBe(true);
    const news = runInvariants({
      patch: {
        deals: [
          {
            id: 'base-deal',
            sample: false,
            companySlug: 'real-co',
            sourceUrl: 'https://www.cnbc.com/2026/12/08/deal.html',
            sourceLabel: 'press',
          },
        ],
        stories: [{ slug: 'base-story', dealId: null }],
      },
    });
    expect(news.some((e) => e.startsWith('[9 '))).toBe(false);
  });

  it('invariant 10 checks aiTopic, whyItMatters (present, ≤ 160 chars) and aiTopic outside AI & Tech', () => {
    const aiStory = {
      slug: 'base-story',
      section: 'ai-tech',
      aiTopic: 'models',
      whyItMatters: 'Banking apps could get new features.',
      dealId: null,
    };
    expect(runInvariants({ patch: { stories: [aiStory] } }).filter((e) => e.startsWith('[10 '))).toEqual([]);
    const tooLong = runInvariants({ patch: { stories: [{ ...aiStory, whyItMatters: 'x'.repeat(161) }] } });
    expect(tooLong).toContain('[10 ai-tech] story base-story whyItMatters is 161 chars (max 160)');
    const noTopic = runInvariants({ patch: { stories: [{ ...aiStory, aiTopic: null }] } });
    expect(noTopic).toContain('[10 ai-tech] story base-story is in AI & Tech but has no aiTopic');
    const blank = runInvariants({ patch: { stories: [{ ...aiStory, whyItMatters: '   ' }] } });
    expect(blank).toContain('[10 ai-tech] story base-story is in AI & Tech but has no whyItMatters');
    const stray = runInvariants({ patch: { stories: [{ slug: 'base-story', aiTopic: 'policy' }] } });
    expect(stray).toContain(
      '[10 ai-tech] story base-story sets aiTopic but its section is money, not ai-tech',
    );
  });

  it('a story without an explicit timezone offset fails schema validation', () => {
    expect(StorySchema.safeParse(readFixture('schema-bad-date.json').story).success).toBe(false);
  });

  it('the real repo data passes every check', () => {
    const { report, mergeLog } = validateAll();
    expect(report.length).toBeGreaterThan(0);
    expect(mergeLog).toContain('merged stripe: watchlist + yc-directory');
  });
});
