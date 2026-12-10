import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCompanies, getCompany } from '@/lib/data';
import {
  dealRows,
  directoryRows,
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
    expect(fresh.map((c) => c.slug)).toEqual(['cinder-id', 'juniper-remit', 'driftwood-savings']);
  });

  it('every company gets a static profile in the build (if built)', () => {
    const dir = path.join(import.meta.dirname, '..', 'out', 'directory');
    if (!fs.existsSync(dir)) return;
    const html = fs.readdirSync(dir).filter((f) => f.endsWith('.html'));
    expect(html.length).toBe(getCompanies().length);
  });
});

describe('deals', () => {
  const rows = dealRows();
  it('formats amounts and keeps amountDisplay', () => {
    expect(rows.find((r) => r.id === 'halcyon-pay-series-c')!.amount.text).toBe('$120M');
    expect(rows.find((r) => r.id === 'first-heron-driftwood-merger')!.amount.text).toBe('$410M (stock)');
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
