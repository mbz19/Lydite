import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';
import { getStories } from '@/lib/data';
import { LEGACY_SECTION_PATHS } from '@/lib/labels';
import { MAIN_NAV, NEWS_SUBNAV, PF_SUBNAV, activeMain, subnavState } from '@/lib/nav';
import { inPfGroup, isCredit, isFintech, pfGroupOf } from '@/lib/personalFinance';

describe('Personal Finance section (pivot Phase 6)', () => {
  it('is a main nav item in place of Playbook; the Playbook is one of its sub-tabs', () => {
    expect(MAIN_NAV.map((n) => n.label)).toEqual([
      'News',
      'Posts',
      'Deals',
      'Directory',
      'Personal Finance',
      'About',
    ]);
    expect(PF_SUBNAV.map((n) => n.label)).toEqual([
      'Overview',
      'Your Money',
      'Credit',
      'Fintech',
      'Regulation',
      'Playbook',
    ]);
    expect(NEWS_SUBNAV.map((n) => n.href)).not.toContain('/news/money');
  });

  it('keeps the old URLs and marks them as Personal Finance', () => {
    for (const p of [
      '/news/money',
      '/news/regulation',
      '/playbook',
      '/playbook/tools',
      '/playbook/methods/x',
      '/personal-finance/credit',
    ]) {
      expect(activeMain(p)).toBe('/personal-finance');
      expect(subnavState(p).nav).toBe('pf');
    }
    expect(subnavState('/playbook/tools').active).toBe('/playbook');
    expect(subnavState('/news/money.html').active).toBe('/news/money');
    expect(activeMain('/news/infrastructure')).toBe('/');
    expect(subnavState('/news/some-story').nav).toBe('news');
    expect(subnavState('/directory').nav).toBeNull();
    expect(LEGACY_SECTION_PATHS['/news/fintech']).toBe('/personal-finance/fintech');
  });

  it('groups each Personal Finance story once on the overview, matching the page filters', () => {
    const stories = getStories();
    for (const s of stories) {
      const g = pfGroupOf(s);
      if (s.section !== 'money' && s.section !== 'regulation') expect(g).toBeNull();
      else expect(g && inPfGroup(s, g)).toBe(true);
      // Credit and Fintech never overlap; both are Your Money stories.
      expect(isCredit(s) && isFintech(s)).toBe(false);
      if (isCredit(s) || isFintech(s)) expect(inPfGroup(s, 'money')).toBe(true);
    }
    expect(stories.filter(isCredit).length).toBeGreaterThan(0);
    expect(stories.filter(isFintech).length).toBeGreaterThan(0);
  });

  it('the sitemap lists every Personal Finance page and none of the forwarding ones', () => {
    const urls = sitemap().map((e) => new URL(e.url).pathname);
    for (const n of PF_SUBNAV) expect(urls.some((u) => u.endsWith(n.href))).toBe(true);
    expect(urls.some((u) => u.endsWith('/playbook/tools'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/news/fintech'))).toBe(false);
  });

  it('every Personal Finance page is in the build, and /news/fintech forwards (if built)', () => {
    const out = path.join(process.cwd(), 'out');
    if (!fs.existsSync(out)) return;
    for (const n of PF_SUBNAV) {
      const f = path.join(out, n.href === '/' ? 'index.html' : `${n.href}.html`);
      expect(fs.existsSync(f), f).toBe(true);
    }
    const moved = fs.readFileSync(path.join(out, 'news/fintech.html'), 'utf8');
    expect(moved).toMatch(/http-equiv="refresh" content="0; url=[^"]*\/personal-finance\/fintech"/);
  });
});
