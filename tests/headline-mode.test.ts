import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getStories } from '@/lib/data';
import { getToday, hasStoryPage, headlineLine, storyFooterLine, toCard } from '@/lib/news';
import { generateStaticParams } from '@/app/news/[slug]/page';
import sitemap from '@/app/sitemap';
import { siteConfig } from '@/site.config';
import { realStories, realToday } from './helpers';
import { LEGACY_SECTION_PATHS, SECTION_PATHS } from '@/lib/labels';

const stories = getStories();
const bySlug = (slug: string) => stories.find((s) => s.slug === slug)!;

describe('headline mode: config and seed data', () => {
  it('launches in headline mode', () => {
    expect(siteConfig.mode).toBe('headline');
  });

  it('has 16 headline-shaped seed stories, 5 with a note; the rest keep the AI-mode shape', () => {
    const seed = stories.filter((s) => s.sample);
    const headline = seed.filter((s) => !s.summary);
    expect(headline).toHaveLength(16); // 10 original + 6 AI Infrastructure seeds (pivot Phase 2)
    for (const s of headline) {
      expect(s.sample).toBe(true);
      expect(s.claims ?? s.dek ?? s.whyItMatters ?? s.partlyVerified).toBeUndefined();
      expect(s.classifiedBy).toBe('rules');
      expect(s.excerpt.length).toBeGreaterThan(0);
    }
    const notes = headline.filter((s) => s.note);
    expect(notes).toHaveLength(5);
    for (const s of notes) expect([s.noteBy, s.reviewedBy]).toEqual(['Merik', 'Merik']);
    const ai = seed.filter((s) => s.summary);
    expect(ai).toHaveLength(46);
    for (const s of ai)
      expect([s.classifiedBy, Boolean(s.claims?.length), Boolean(s.dek)]).toEqual(['llm', true, true]);
    expect(stories.filter((s) => s.partlyVerified)).toHaveLength(1);
  });

  it('every seed excerpt is within the 40-word / 320-char limit', () => {
    for (const s of stories) {
      expect(s.excerpt.split(/\s+/).length).toBeLessThanOrEqual(40);
      expect(s.excerpt.length).toBeLessThanOrEqual(320);
    }
  });
});

describe('headline mode: Today', () => {
  const today = getToday()!;

  it('the seed-day top story is headline-shaped, links out, and carries its excerpt as the dek and a note', () => {
    const lead = getToday(stories.filter((s) => s.sample))!.top[0];
    expect(lead.slug).toBe('granitepeak-campus-300mw-texas');
    const s = bySlug(lead.slug);
    expect(lead.external).toBe(true);
    expect(lead.href).toBe(s.sourceUrl);
    expect(lead.dek).toBe(s.excerpt);
    expect(lead.note).toBe(s.note);
    expect(lead.claimLabel).toBeNull();
  });

  it('every headline links straight to its source in headline mode', () => {
    for (const c of [...today.top, ...today.rest]) {
      expect(c.external).toBe(true);
      expect(c.href).toBe(bySlug(c.slug).sourceUrl);
    }
  });

  it('the "+" panel shows the excerpt, not a summary', () => {
    for (const c of today.top) expect(c.short).toBe(bySlug(c.slug).excerpt);
  });

  it('Models & Labs: a note fills the "why it matters" slot; otherwise the AI line stays (samples only)', () => {
    const noted = toCard(bySlug('larkspur-labs-small-model-phones'));
    expect(noted.note).toBeTruthy();
    expect(noted.whyItMatters).toBeNull();
    const aiShaped = toCard(bySlug('example-state-ai-ad-label-bill'));
    expect(aiShaped.whyItMatters).toBeTruthy();
  });
});

describe('story pages exist only for a note or a summary', () => {
  const withPage = stories
    .filter(hasStoryPage)
    .map((s) => s.slug)
    .sort();

  it('51 seed stories get pages (46 AI-shaped + 5 notes); 11 headline-only stories do not', () => {
    expect(withPage).toHaveLength(51);
    expect(hasStoryPage(bySlug('bramblebank-raises-savings-rate'))).toBe(false);
    expect(hasStoryPage(bySlug('halcyon-pay-raises-series-c'))).toBe(true);
  });

  it('generateStaticParams and the sitemap list exactly those pages', () => {
    expect(
      generateStaticParams()
        .map((p) => p.slug)
        .sort(),
    ).toEqual(withPage);
    const urls = sitemap()
      .map((e) => e.url)
      .filter((u) => /\/news\/[^/]+$/.test(u))
      .map((u) => u.split('/news/')[1])
      .filter((slug) => stories.some((s) => s.slug === slug))
      .sort();
    expect(urls).toEqual(withPage);
  });

  it('footer line follows the story shape', () => {
    expect(headlineLine('Quillguard blog', 'Merik', true)).toBe(
      'Headline and excerpt from Quillguard blog. Selected by Merik, with a note. Read the source for the full story.',
    );
    expect(headlineLine('Example News', 'Merik', false)).toBe(
      'Headline and excerpt from Example News. Selected by Merik. Read the source for the full story.',
    );
    expect(storyFooterLine(bySlug('voice-clone-scam-calls-rise-quillguard'))).toMatch(
      /^Headline and excerpt/,
    );
    expect(storyFooterLine(bySlug('halcyon-card-ai-dispute-letters'))).toMatch(/^Written and checked by AI/);
  });
});

describe('built site (runs when out/ exists)', () => {
  const out = path.join(import.meta.dirname, '..', 'out');
  const built = fs.existsSync(path.join(out, 'index.html'));
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;');

  it.skipIf(!built)('out/news holds a page for exactly the note-or-summary stories', () => {
    // Section pages, current and retired (forwarding pages), are not story pages.
    const sections = new Set(
      [...Object.values(SECTION_PATHS), ...Object.keys(LEGACY_SECTION_PATHS)].map((p) =>
        p.replace('/news/', ''),
      ),
    );
    const pages = fs
      .readdirSync(path.join(out, 'news'))
      .filter((f) => f.endsWith('.html'))
      .map((f) => f.replace(/\.html$/, ''))
      .filter((s) => !sections.has(s))
      .sort();
    const expected = realStories()
      .filter(hasStoryPage)
      .map((s) => s.slug)
      .sort();
    // With no story pages, the route keeps one placeholder page so the static export builds.
    expect(pages).toEqual(expected.length ? expected : ['_none']);
  });

  it.skipIf(!built)(
    'home: the top story headline links to the source in a new tab, with note and button',
    () => {
      const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
      const s = bySlug(realToday()!.top[0].slug); // the real build's Today lead
      expect(html).toContain(`href="${esc(s.sourceUrl)}" target="_blank" rel="noopener"`);
      if (s.note) expect(html).toContain(esc(s.note));
      expect(html).toContain(`Read at <!-- -->${esc(s.sourceName)}`);
      expect(html).not.toContain('href="/news/bramblebank-raises-savings-rate"');
    },
  );

  const notePage = path.join(out, 'news', 'voice-clone-scam-calls-rise-quillguard.html');
  // A sample story: its page is built only while sample stories show (site.config `showSampleStories`).
  it.skipIf(!fs.existsSync(notePage))(
    "a note-only story page: quoted excerpt, Merik's note, headline-mode footer",
    () => {
      const html = fs.readFileSync(
        path.join(out, 'news', 'voice-clone-scam-calls-rise-quillguard.html'),
        'utf8',
      );
      expect(html).toContain('From <!-- -->Quillguard blog');
      expect(html).toContain('Merik<!-- -->:');
      expect(html).toContain(
        'Headline and excerpt from Quillguard blog. Selected by Merik, with a note. Read the source for the full story.',
      );
      expect(html).not.toContain('What the source says');
    },
  );
});
