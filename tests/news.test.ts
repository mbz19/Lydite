import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getStories } from '@/lib/data';
import { etDateKey, latestIso } from '@/lib/dates';
import { disclosuresFor, getToday, reviewLine, shortSummary, authorsLine } from '@/lib/news';
import { selectTop5 } from '@/lib/rank';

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

  it('meets the quota (≥2 Your Money, ≥1 Fintech) — the seed day needs a swap to get there', () => {
    expect(today.top.filter((s) => s.section === 'money').length).toBeGreaterThanOrEqual(2);
    expect(today.top.filter((s) => s.section === 'fintech').length).toBeGreaterThanOrEqual(1);
    expect(today.top.map((s) => s.slug)).toContain('halcyon-pay-raises-series-c');
    expect(today.top.map((s) => s.slug)).not.toContain('northwind-small-mortgage-cash-flow');
  });

  it('keeps AI & Tech capped: ≤1 in the top 5, ≤3 in Rest of Today (the seed day has 2)', () => {
    const day = stories.filter((s) => etDateKey(s.publishedAt) === today.dayKey);
    expect(day.filter((s) => s.section === 'ai-tech').length).toBeGreaterThanOrEqual(2);
    expect(today.top.filter((s) => s.section === 'ai-tech').length).toBeLessThanOrEqual(1);
    expect(today.rest.filter((s) => s.section === 'ai-tech').length).toBeLessThanOrEqual(3);
  });

  it('has at least 14 stories on the latest day', () => {
    expect(today.top.length + today.rest.length).toBeGreaterThanOrEqual(14);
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
    const today = getToday()!;
    expect(html).toContain(today.heading);
    expect(html).toContain(esc(today.top[0].headline));
  });
  it.skipIf(!html)('home renders all five top stories in rank.ts order, above Rest of Today', () => {
    const rest = html!.indexOf('Rest of Today');
    const pos = getToday()!.top.map((s) => html!.indexOf(esc(s.headline)));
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
