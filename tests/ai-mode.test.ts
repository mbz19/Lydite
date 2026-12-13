/**
 * Switching siteConfig.mode to 'ai' (as a test build would) restores the AI-mode layout for stories that
 * have summaries, with no schema or data changes.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/site.config', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/site.config')>();
  return { siteConfig: { ...mod.siteConfig, mode: 'ai', showSampleStories: true } };
});

const { validateAll, getStories } = await import('@/lib/data');
const { getToday, shortSummary, toCard } = await import('@/lib/news');

describe("mode: 'ai'", () => {
  const stories = getStories();
  const bySlug = (slug: string) => stories.find((s) => s.slug === slug)!;

  it('the same data validates (invariants 10–12 adapt; no schema change)', () => {
    expect(() => validateAll()).not.toThrow();
  });

  it('AI-written stories link to their story page and show the AI dek and summary', () => {
    const s = bySlug('halcyon-card-ai-dispute-letters');
    const c = toCard(s);
    expect([c.href, c.external]).toEqual([`/news/${s.slug}`, false]);
    expect(c.dek).toBe(s.dek);
    expect(c.short).toBe(shortSummary(s.summary!));
    expect(c.claimLabel).toBe(s.claims![0].label);
  });

  it('headline-shaped stories keep linking out unless they have a note page', () => {
    const plain = toCard(bySlug('bramblebank-raises-savings-rate'));
    expect(plain.external).toBe(true);
    const noted = toCard(bySlug('voice-clone-scam-calls-rise-quillguard'));
    expect([noted.href, noted.external]).toEqual(['/news/voice-clone-scam-calls-rise-quillguard', false]);
    expect(noted.dek).toBe(bySlug('voice-clone-scam-calls-rise-quillguard').excerpt);
  });

  it('Today still ranks the same top 5', () => {
    expect(getToday()!.top.map((c) => c.slug)).toHaveLength(5);
  });
});
