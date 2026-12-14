import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getStories } from '@/lib/data';
import { etDateKey, latestIso } from '@/lib/dates';
import {
  disclosuresFor,
  getToday,
  homePool,
  reviewLine,
  shortSummary,
  authorsLine,
  storiesNewestFirst,
} from '@/lib/news';
import { rankStories } from '@/lib/rank';
import type { Story } from '@/lib/schema';
import { selectTop5 } from '@/lib/rank';
import { realToday } from './helpers';

// Seed-day checks use the sample stories only, so real stories published later don't move "today".
describe('News · Today on the seed data', () => {
  const stories = getStories().filter((s) => s.sample);
  const today = getToday(stories)!;
  const latest = latestIso(stories, (s) => s.publishedAt)!;

  it('takes "today" from the latest publishedAt, not the clock', () => {
    expect(today.dayKey).toBe(etDateKey(latest));
    expect(today.heading).toBe('Tuesday, December 8th');
    expect(today.updated).toBe('4:20 PM');
  });

  it('top 5 matches rank.ts output for the seed day', () => {
    const day = stories.filter((s) => etDateKey(s.publishedAt) === today.dayKey);
    expect(today.top.map((s) => s.slug)).toEqual(selectTop5(day, latest).map((s) => s.slug));
  });

  it('leads with AI Infrastructure: ≥3 infra and ≤1 Personal Finance in the top 5', () => {
    const day = stories.filter((s) => etDateKey(s.publishedAt) === today.dayKey);
    expect(day.filter((s) => s.section === 'infra').length).toBeGreaterThanOrEqual(3);
    expect(today.top.filter((s) => s.section === 'infra').length).toBeGreaterThanOrEqual(3);
    expect(
      today.top.filter((s) => s.section === 'money' || s.section === 'regulation').length,
    ).toBeLessThanOrEqual(1);
    expect(today.top).toHaveLength(5);
  });

  it('keeps Models & Labs capped: ≤1 in the top 5, ≤3 in Rest of Today (the seed day has 2)', () => {
    const day = stories.filter((s) => etDateKey(s.publishedAt) === today.dayKey);
    expect(day.filter((s) => s.section === 'models').length).toBeGreaterThanOrEqual(2);
    expect(today.top.filter((s) => s.section === 'models').length).toBeLessThanOrEqual(1);
    expect(today.rest.filter((s) => s.section === 'models').length).toBeLessThanOrEqual(3);
  });

  it('Rest of Today keeps at most 2 Personal Finance stories and still has at least 10 stories', () => {
    expect(
      today.rest.filter((s) => s.section === 'money' || s.section === 'regulation').length,
    ).toBeLessThanOrEqual(2);
    expect(today.top.length + today.rest.length).toBeGreaterThanOrEqual(10);
  });
});

describe('story page lines', () => {
  it('footer switches on reviewedBy', () => {
    expect(reviewLine('Merik')).toBe(
      'Written and checked by AI models against the linked source, then approved by Merik before publishing. Check the source.',
    );
    expect(reviewLine(undefined)).toBe(
      'Written and checked by AI models against the linked source. No person reviewed it before publishing. Check the source.',
    );
    expect(reviewLine('  ')).toMatch(/No person reviewed it/);
  });

  it('disclosure appears only when companies intersect a disclosure', () => {
    expect(disclosuresFor(['capital-one-financial-7'])).toEqual([
      '[[Merik has worked at Capital One. — final wording TBD]]',
    ]);
    expect(disclosuresFor(['brex-capital-one'])).toHaveLength(1);
    expect(disclosuresFor(['northwind-credit'])).toEqual([]);
    expect(disclosuresFor([])).toEqual([]);
  });

  it('inline summary is 2–4 sentences; authors line uses et al. for 3+', () => {
    const n = (shortSummary('One. Two! Three? Four. Five.').match(/[.!?]/g) ?? []).length;
    expect(n).toBe(3);
    expect(authorsLine(['A', 'B', 'C'])).toBe('A et al.');
    expect(authorsLine(['A', 'B'])).toBe('A and B');
  });
});

describe('built site (runs when out/ exists)', () => {
  const html = fs.existsSync('out/index.html') ? fs.readFileSync('out/index.html', 'utf8') : null;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;');
  it.skipIf(!html)('home renders the date header and top story from the data', () => {
    const today = realToday()!;
    expect(html).toContain(today.heading);
    expect(html).toContain(esc(today.top[0].headline));
  });
  it.skipIf(!html)('home renders all five top stories in rank.ts order, above Rest of Today', () => {
    const rest = html!.indexOf('Rest of Today');
    const pos = realToday()!.top.map((s) => html!.indexOf(esc(s.headline)));
    expect(pos.every((p) => p > 0 && p < rest)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });
  // An AI-written sample story (the top story is headline-shaped; see tests/headline-mode.test.ts).
  const story = fs.existsSync('out/news/halcyon-card-ai-dispute-letters.html')
    ? fs.readFileSync('out/news/halcyon-card-ai-dispute-letters.html', 'utf8')
    : null;
  it.skipIf(!story)(
    'AI-written story page carries the reviewed footer line and no disclosure for sample companies',
    () => {
      expect(story).toContain('then approved by Merik before publishing');
      expect(story).not.toContain('Disclosure:');
    },
  );
});

describe('home page caps (site.config `home`) vs. section pages', () => {
  const base = getStories().find((s) => s.sample && s.section === 'money')!;
  const mk = (i: number, section: Story['section'], day: string): Story => ({
    ...base,
    slug: `cap-${day}-${i}`,
    section,
    publishedAt: `${day}T${String(10 + (i % 12)).padStart(2, '0')}:${String(i).padStart(2, '0')}:00Z`,
    consumerImpact: i % 10,
  });
  // Dec 12: 14 Models & Labs + 15 others (models cap binds). Dec 11: 40 money/regulation (daily cap binds).
  const dec12 = [
    ...Array.from({ length: 14 }, (_, i) => mk(i, 'models', '2026-12-12')),
    ...Array.from({ length: 15 }, (_, i) => mk(20 + i, i % 2 ? 'regulation' : 'money', '2026-12-12')),
  ];
  const dec11 = Array.from({ length: 40 }, (_, i) => mk(i, i % 2 ? 'regulation' : 'money', '2026-12-11'));
  const all = [...dec12, ...dec11];
  // Personal Finance cap set high here so the daily and models caps are tested alone; it has its own test below.
  const pool = homePool(all, { storiesPerDay: 30, modelsPerDay: 10, personalFinancePerDay: 100 });
  const on = (d: string) => pool.filter((s) => s.publishedAt.startsWith(d));
  const slugs = (xs: { slug: string }[]) => xs.map((s) => s.slug).sort();

  it('keeps at most 10 Models & Labs a day on the home page: the 10 best-ranked', () => {
    const ai = on('2026-12-12').filter((s) => s.section === 'models');
    const ranked = rankStories(
      dec12,
      latestIso(dec12, (s) => s.publishedAt)!,
    );
    expect(slugs(ai)).toEqual(slugs(ranked.filter((s) => s.section === 'models').slice(0, 10)));
    expect(on('2026-12-12')).toHaveLength(25); // the 15 others all fit
  });

  it('keeps at most 30 stories a day on the home page: the 30 best-ranked', () => {
    const ranked = rankStories(
      dec11,
      latestIso(dec11, (s) => s.publishedAt)!,
    );
    expect(slugs(on('2026-12-11'))).toEqual(slugs(ranked.slice(0, 30)));
  });

  it('returns the original records, not ranked copies', () => {
    expect(pool.every((s) => all.includes(s) && !('score' in s))).toBe(true);
  });

  it('section pages are not capped: they list every story of the section', () => {
    expect(storiesNewestFirst('models', all)).toHaveLength(14);
    expect(storiesNewestFirst('models', pool)).toHaveLength(10);
    // The default pool (used by /news/[section], topics and profiles) is every visible story.
    expect(storiesNewestFirst().length).toBe(getStories().length);
  });

  it('keeps at most `personalFinancePerDay` Your Money + Regulation stories a day: the best-ranked', () => {
    const capped = homePool(all, { storiesPerDay: 30, modelsPerDay: 10, personalFinancePerDay: 8 });
    const pf = capped.filter((s) => s.publishedAt.startsWith('2026-12-11'));
    const ranked = rankStories(
      dec11,
      latestIso(dec11, (s) => s.publishedAt)!,
    );
    expect(slugs(pf)).toEqual(slugs(ranked.slice(0, 8)));
  });

  it("Today's own limits still apply inside the capped pool", () => {
    const t = getToday(pool)!;
    expect(t.top.filter((s) => s.section === 'models').length).toBeLessThanOrEqual(1);
    expect(t.rest.filter((s) => s.section === 'models').length).toBeLessThanOrEqual(3);
  });
});
