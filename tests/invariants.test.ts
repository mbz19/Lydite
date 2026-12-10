import { describe, expect, it } from 'vitest';
import { StorySchema } from '@/lib/schema';
import { readFixture, runInvariants } from './helpers';
import { validateAll } from '@/lib/data';

describe('§12 invariants', () => {
  it('the base fixture passes every invariant', () => {
    expect(runInvariants()).toEqual([]);
  });

  for (let n = 1; n <= 12; n++) {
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
      11: 'inv11-excerpt-limit.json',
      12: 'inv12-headline-mode.json',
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
    const blank = runInvariants({ patch: { stories: [{ ...aiStory, whyItMatters: '   ' }] } }, 'ai');
    expect(blank).toContain('[10 ai-tech] story base-story is in AI & Tech but has no whyItMatters');
    const stray = runInvariants({ patch: { stories: [{ slug: 'base-story', aiTopic: 'policy' }] } });
    expect(stray).toContain(
      '[10 ai-tech] story base-story sets aiTopic but its section is money, not ai-tech',
    );
  });

  it('invariant 10: whyItMatters is required only in AI mode, and only on AI-written stories', () => {
    const aiStory = { slug: 'base-story', section: 'ai-tech', aiTopic: 'models', dealId: null };
    const err = '[10 ai-tech] story base-story is in AI & Tech but has no whyItMatters';
    expect(runInvariants({ patch: { stories: [aiStory] } }, 'headline')).not.toContain(err);
    expect(runInvariants({ patch: { stories: [aiStory] } }, 'ai')).toContain(err);
    // A headline-shaped story (no summary) stays valid after switching to AI mode.
    const headlineShaped = { ...aiStory, dek: null, summary: null, claims: null, classifiedBy: 'rules' };
    expect(runInvariants({ patch: { stories: [headlineShaped] } }, 'ai')).toEqual([]);
  });

  it('invariant 11 counts words and characters, and skips sample stories', () => {
    const fx = readFixture('inv11-excerpt-limit.json');
    const errs = runInvariants(fx).filter((e) => e.startsWith('[11 '));
    expect(errs).toEqual(['[11 excerpt] story base-story excerpt is 54 words (max 40)']);
    const long = 'x'.repeat(321);
    const chars = runInvariants({ patch: { stories: [{ ...fx.patch.stories[0], excerpt: long }] } });
    expect(chars).toContain('[11 excerpt] story base-story excerpt is 321 chars (max 320)');
    const sample = runInvariants({ patch: { stories: [{ slug: 'base-story', excerpt: long }] } });
    expect(sample.filter((e) => e.startsWith('[11 '))).toEqual([]);
  });

  it('invariant 12 lists every AI-mode field, flags llm classification, and is off in AI mode', () => {
    const fx = readFixture('inv12-headline-mode.json');
    expect(runInvariants(fx).filter((e) => e.startsWith('[12 '))).toEqual([
      '[12 headline mode] story base-story has AI-mode fields: summary, claims, dek',
      "[12 headline mode] story base-story has classifiedBy 'llm' in headline mode",
    ]);
    expect(runInvariants(fx, 'ai').filter((e) => e.startsWith('[12 '))).toEqual([]);
    const clean = {
      ...fx.patch.stories[0],
      dek: null,
      summary: null,
      claims: null,
      classifiedBy: 'rules',
      note: 'A short note.',
      noteBy: 'Merik',
    };
    expect(runInvariants({ patch: { stories: [clean] } }).filter((e) => /^\[(11|12) /.test(e))).toEqual([]);
  });

  it('a note needs noteBy and reviewedBy, and is at most 280 characters', () => {
    const base = readFixture('base.json').stories[0];
    expect(StorySchema.safeParse({ ...base, note: 'Hi.', noteBy: 'Merik' }).success).toBe(true);
    expect(StorySchema.safeParse({ ...base, note: 'Hi.' }).success).toBe(false);
    const unreviewed = { ...base, reviewedBy: undefined };
    expect(StorySchema.safeParse({ ...unreviewed, note: 'Hi.', noteBy: 'Merik' }).success).toBe(false);
    expect(StorySchema.safeParse({ ...base, note: 'x'.repeat(281), noteBy: 'Merik' }).success).toBe(false);
    expect(StorySchema.safeParse({ ...base, noteBy: 'Merik' }).success).toBe(false);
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
