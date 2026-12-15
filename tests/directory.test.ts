import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCompanies, getCompany } from '@/lib/data';
import {
  dealRows,
  directoryRows,
  filingLinks,
  listingCell,
  statusCell,
  fundingCell,
  hqFootnote,
  lastRoundCell,
  newCompanies,
  partnersCell,
  ycFootnote,
} from '@/lib/directory';

describe('directory', () => {
  it('has ~470 companies, Lydite pinned first', () => {
    const rows = directoryRows();
    expect(rows.length).toBeGreaterThan(450);
    expect(rows[0].slug).toBe('lydite');
    expect(rows[0].pinned).toBe(true);
  });

  it('merges Stripe from watchlist + YC (alias yc-stripe resolves)', () => {
    const s = getCompany('stripe')!;
    expect(s.sources).toEqual(expect.arrayContaining(['watchlist', 'yc-directory']));
    expect(getCompany('yc-stripe')?.slug).toBe('stripe');
    expect(getCompanies().filter((c) => c.name === 'Stripe')).toHaveLength(1);
  });

  it('real-company empty figures read "Not yet sourced"; undisclosed reads "Not public"', () => {
    const s = getCompany('stripe')!;
    expect(fundingCell(s).text).toBe('Not yet sourced');
    expect(partnersCell(s).status).toBe('unsourced');
    const l = getCompany('lydite')!;
    expect(fundingCell(l).text).toBe('Not public');
    expect(lastRoundCell(l).status).toBe('undisclosed');
  });

  it('YC rows fall back to "YC {batch}" in the table but not on the profile', () => {
    const s = getCompany('stripe')!;
    expect(lastRoundCell(s).text).toBe('YC Summer 2009');
    expect(lastRoundCell(s, { ycFallback: false }).text).toBe('Not yet sourced');
  });

  it('profile HQ and YC facts cite where they came from; sample HQ cites nothing', () => {
    const s = getCompany('stripe')!;
    expect(ycFootnote(s)?.url).toMatch(/ycombinator\.com\/companies\/stripe/);
    expect(hqFootnote(s)).toEqual(ycFootnote(s));
    const bank = getCompany('capital-one-financial-7')!;
    expect(hqFootnote(bank)?.url).toMatch(/federalreserve\.gov/);
    expect(hqFootnote(getCompany('halcyon-pay')!)).toBeUndefined();
  });

  it('banks show assets with an as-of date and footnote', () => {
    const c = getCompany('capital-one-financial-7')!;
    const cell = fundingCell(c);
    expect(cell.sub).toMatch(/^Assets, as of/);
    expect(cell.fn).toBeDefined();
  });

  it('New Companies: recent, non-bulk, max 6, newest first', () => {
    const fresh = newCompanies();
    expect(fresh.length).toBeLessThanOrEqual(6);
    expect(fresh.map((c) => c.slug)).toEqual([
      'cobaltline-cloud',
      'example-cloud-co',
      'granitepeak',
      'tessellate-semi',
      'cinder-id',
      'juniper-remit',
    ]);
  });

  it('every company gets a static profile in the build (if built)', () => {
    const dir = path.join(import.meta.dirname, '..', 'out', 'directory');
    if (!fs.existsSync(dir)) return;
    const html = fs.readdirSync(dir).filter((f) => f.endsWith('.html'));
    expect(html.length).toBe(getCompanies().length);
  });
});

describe('AI-infrastructure Directory (pivot Phase 5)', () => {
  const rows = directoryRows();
  const ai = rows.filter((r) => r.desks.includes('ai'));
  const pf = rows.filter((r) => r.desks.includes('pf'));

  it('defaults to AI infrastructure; fintech companies and banks stay under Personal Finance', () => {
    expect(ai.length).toBeGreaterThan(150);
    expect(ai.every((r) => r.category || r.pinned)).toBe(true);
    expect(pf.some((r) => r.isBank) && pf.some((r) => r.isYc)).toBe(true);
    expect(pf.find((r) => r.slug === 'nvidia')).toBeUndefined();
    // Watchlist names that are also infra companies show in both views.
    expect(rows.find((r) => r.slug === 'meta')!.desks).toEqual(['ai', 'pf']);
    expect(rows[0].slug).toBe('lydite');
  });

  it('public SEC filers link 10-K/10-Q/8-K; new issuers add S-1 and 424B; foreign filers 20-F and 6-K', () => {
    expect(filingLinks(getCompany('nvidia')!).map((l) => l.form)).toEqual(['10-K', '10-Q', '8-K']);
    expect(filingLinks(getCompany('coreweave')!).map((l) => l.form)).toEqual([
      '10-K',
      '10-Q',
      '8-K',
      'S-1',
      '424B',
    ]);
    expect(filingLinks(getCompany('sk-hynix')!).map((l) => l.form)).toEqual(['20-F', '6-K', 'F-1', '424B']);
    expect(filingLinks(getCompany('nvidia')!)[0].url).toBe(
      'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001045810&type=10-K&dateb=&owner=include&count=40',
    );
  });

  it('private companies link Form D only when one exists', () => {
    expect(filingLinks(getCompany('crusoe')!).map((l) => l.form)).toEqual(['D']);
    expect(filingLinks(getCompany('mistral-ai')!)).toEqual([]);
  });

  it('listing and status cite their sources; an unsourced ticker reads "Not yet sourced"', () => {
    const n = getCompany('nvidia')!;
    expect(listingCell(n).text).toBe('Nasdaq: NVDA');
    expect(listingCell(n).fn?.url).toMatch(/company_tickers_exchange\.json$/);
    expect(listingCell(getCompany('omterra')!).text).toBe('Not yet sourced');
    const x = getCompany('xai')!;
    expect(statusCell(x).text).toBe('Subsidiary of SpaceX');
    expect(statusCell(x).fn).toBeDefined();
    expect(statusCell(getCompany('digitalbridge')!).text).toBe('Subsidiary of SoftBank Group');
  });

  it('real AI-infrastructure records carry no figures', () => {
    for (const c of getCompanies().filter((c) => c.category && !c.sample)) {
      expect(c.fundingTotal ?? null).toBeNull();
      expect(c.lastRound ?? null).toBeNull();
      expect(c.lastChecked).toBe('2026-12-14');
      expect(fundingCell(c).status).not.toBe('sourced');
    }
  });

  it('REIT supplemental links only where the company publishes one', () => {
    const withSupp = getCompanies()
      .filter((c) => c.supplementalUrl)
      .map((c) => c.slug);
    expect(withSupp.sort()).toEqual(['iron-mountain', 'uniti-group']);
  });
});

describe('deals', () => {
  const rows = dealRows();
  it('formats amounts and keeps amountDisplay', () => {
    expect(rows.find((r) => r.id === 'halcyon-pay-series-c')!.amount.text).toBe('$120M');
    expect(rows.find((r) => r.id === 'first-heron-driftwood-merger')!.amount.text).toBe('$410M (stock)');
  });
  it('deals split by desk: AI-infrastructure types for infra companies, fintech deals under Personal Finance', () => {
    expect(
      rows
        .filter((r) => r.desk === 'ai')
        .map((r) => r.type)
        .sort(),
    ).toEqual(['capacity-lease', 'capex', 'chip-supply', 'financing', 'ppa']);
    expect(rows.find((r) => r.id === 'halcyon-pay-series-c')!.desk).toBe('pf');
    expect(rows.find((r) => r.id === 'granitepeak-abilene-lease')!.valuation.text).toBe('—');
    expect(rows.find((r) => r.id === 'granitepeak-abilene-lease')!.investors.text).toBe(
      'Tenant: Cobaltline Cloud',
    );
  });
  it('null valuation reads "Not public"', () => {
    expect(rows.find((r) => r.id === 'ferrule-series-a')!.valuation.text).toBe('Not public');
  });
  it('a cell that shows something has a sort key; only empty cells sort as null', () => {
    for (const r of rows) {
      expect(r.investors.sort === null).toBe(r.investors.text === '—');
      expect(r.amount.sort === null).toBe(r.amount.status !== 'sourced');
      expect(r.valuation.sort === null).toBe(r.valuation.status !== 'sourced');
    }
  });
  it('investors show first 3 then +N', () => {
    const r = rows.find((x) => x.id === 'halcyon-pay-series-c')!;
    expect(r.investors.text.split(', ')).toHaveLength(3);
    expect(r.investors.more).toBe(2);
  });
});
