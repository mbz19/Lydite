/**
 * Unit tests check the rules against the fictional seed data, so sample stories stay visible here even though the
 * real config hides them (site.config.ts `showSampleStories: false` since real stories exist). Tests that read the
 * built site (out/) compare against the real config: see `realStoryVisible` in tests/helpers.ts.
 */
import { vi } from 'vitest';

vi.mock('@/site.config', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/site.config')>();
  return { ...mod, siteConfig: { ...mod.siteConfig, showSampleStories: true } };
});
