import { describe, expect, it } from 'vitest';
import { mergeCompanies, normalizeDomain } from '@/lib/merge';
import type { Company } from '@/lib/schema';

const base = (o: Partial<Company>): Company =>
  ({
    segment: ['payments'],
    partners: [],
    footnotes: [],
    unconfirmed: [],
    addedAt: '2026-12-08',
    sample: false,
    ...o,
  }) as Company;

describe('normalizeDomain', () => {
  it('strips protocol, www. and path, and lowercases', () => {
    expect(normalizeDomain('HTTPS://www.Stripe.com/about?x=1')).toBe('stripe.com');
    expect(normalizeDomain('stripe.com')).toBe('stripe.com');
    expect(normalizeDomain(null)).toBe('');
  });
});

describe('mergeCompanies', () => {
  it('matches by slug through an explicit alias and keeps the alias target as the slug', () => {
    const r = mergeCompanies(
      [
        base({
          slug: 'stripe',
          name: 'Stripe',
          source: 'watchlist',
          segment: ['payments'],
          products: ['Checkout'],
        }),
        base({
          slug: 'yc-stripe',
          name: 'Stripe',
          source: 'yc-directory',
          segment: ['payments', 'banking'],
          ycBatch: 'Summer 2009',
          oneLiner: 'Payments infrastructure',
        }),
      ],
      [{ slug: 'yc-stripe', aliasOf: 'stripe' }],
    );
    expect(r.errors).toEqual([]);
    expect(r.companies).toHaveLength(1);
    const c = r.companies[0];
    expect(c.slug).toBe('stripe');
    expect(c.sources).toEqual(['watchlist', 'yc-directory']);
    expect(c.aliases).toEqual(['yc-stripe']);
    expect(c.segment).toEqual(['payments', 'banking']);
    expect(c.ycBatch).toBe('Summer 2009');
    expect(c.oneLiner).toBe('Payments infrastructure');
    expect(r.log).toEqual(['merged stripe: watchlist + yc-directory']);
  });

  it('matches records from different sources by normalized website domain', () => {
    const r = mergeCompanies([
      base({ slug: 'acme', name: 'Acme', source: 'watchlist', website: 'https://www.acme.com/' }),
      base({ slug: 'yc-acme', name: 'Acme Inc', source: 'yc-directory', website: 'http://acme.com/jobs' }),
    ]);
    expect(r.companies).toHaveLength(1);
    expect(r.companies[0].slug).toBe('acme');
  });

  it('never matches by name alone', () => {
    const r = mergeCompanies([
      base({ slug: 'acme', name: 'Acme', source: 'watchlist' }),
      base({ slug: 'yc-acme', name: 'Acme', source: 'yc-directory' }),
    ]);
    expect(r.companies).toHaveLength(2);
  });

  it('fails on a same-source domain collision without an alias', () => {
    const r = mergeCompanies([
      base({ slug: 'yc-a', name: 'A', source: 'yc-directory', website: 'a.com' }),
      base({ slug: 'yc-b', name: 'B', source: 'yc-directory', website: 'https://www.a.com' }),
    ]);
    expect(r.errors[0]).toMatch(/domain collision: yc-a and yc-b/);
    // ...and an alias resolves it
    const ok = mergeCompanies(
      [
        base({ slug: 'yc-a', name: 'A', source: 'yc-directory', website: 'a.com' }),
        base({ slug: 'yc-b', name: 'B', source: 'yc-directory', website: 'https://www.a.com' }),
      ],
      [{ slug: 'yc-b', aliasOf: 'yc-a' }],
    );
    expect(ok.errors).toEqual([]);
    expect(ok.companies).toHaveLength(1);
  });

  it('applies precedence manual > watchlist > fdic > fed-lbr > yc-directory field by field', () => {
    const r = mergeCompanies(
      [
        base({
          slug: 'x-yc',
          name: 'X (YC)',
          source: 'yc-directory',
          description: 'yc desc',
          hq: { city: 'SF', state: 'CA' },
        }),
        base({ slug: 'x', name: 'X', source: 'watchlist', description: 'watchlist desc' }),
        base({ slug: 'x-manual', name: 'X Corp', source: 'manual' }),
      ],
      [
        { slug: 'x-yc', aliasOf: 'x' },
        { slug: 'x-manual', aliasOf: 'x' },
      ],
    );
    const c = r.companies[0];
    expect(c.name).toBe('X Corp'); // manual wins
    expect(c.description).toBe('watchlist desc'); // manual has none → watchlist
    expect(c.hq).toEqual({ city: 'SF', state: 'CA' }); // only YC has it
    expect(c.source).toBe('manual');
    expect(c.sources).toEqual(['manual', 'watchlist', 'yc-directory']);
  });

  it('combines footnotes, renumbers them per profile and remaps figure references', () => {
    const r = mergeCompanies(
      [
        base({
          slug: 'bank',
          name: 'Bank',
          source: 'fed-lbr',
          assets: { valueMillions: 100, asOf: '2026-06-30', footnote: 1 },
          footnotes: [{ n: 1, title: 'Fed LBR', url: 'https://fed.gov/lbr', accessed: '2026-12-08' }],
        }),
        base({
          slug: 'bank-m',
          name: 'Bank',
          source: 'manual',
          fundingTotal: { value: 5, footnote: 1 },
          partners: [{ name: 'P', footnote: 2 }],
          footnotes: [
            { n: 1, title: 'Funding', url: 'https://bank.com/f', accessed: '2026-12-08' },
            { n: 2, title: 'Partner', url: 'https://bank.com/p', accessed: '2026-12-08' },
          ],
        }),
      ],
      [{ slug: 'bank-m', aliasOf: 'bank' }],
    );
    const c = r.companies[0];
    expect(c.footnotes.map((f) => [f.n, f.url])).toEqual([
      [1, 'https://bank.com/f'],
      [2, 'https://bank.com/p'],
      [3, 'https://fed.gov/lbr'],
    ]);
    expect(c.fundingTotal?.footnote).toBe(1);
    expect(c.partners[0].footnote).toBe(2);
    expect(c.assets?.footnote).toBe(3);
  });

  it('drops a field from undisclosed once a merged record sources it', () => {
    const r = mergeCompanies(
      [
        base({
          slug: 'y',
          name: 'Y',
          source: 'watchlist',
          undisclosed: ['fundingTotal', 'partners'],
          lastChecked: '2026-11-01',
        }),
        base({
          slug: 'y-m',
          name: 'Y',
          source: 'manual',
          fundingTotal: { value: 9, footnote: 1 },
          footnotes: [{ n: 1, title: 't', url: 'https://y.com/a', accessed: '2026-12-08' }],
          lastChecked: '2026-12-08',
        }),
      ],
      [{ slug: 'y-m', aliasOf: 'y' }],
    );
    expect(r.companies[0].undisclosed).toEqual(['partners']);
    expect(r.companies[0].lastChecked).toBe('2026-12-08');
  });
});
