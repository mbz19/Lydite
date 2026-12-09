import { describe, expect, it } from 'vitest';
import { fieldStatus } from '@/lib/fieldStatus';
import type { Company } from '@/lib/schema';

const c = (o: Partial<Company>): Company =>
  ({
    slug: 'c',
    name: 'C',
    segment: ['lending'],
    partners: [],
    footnotes: [],
    unconfirmed: [],
    addedAt: '2026-12-08',
    sample: false,
    ...o,
  }) as Company;

describe('fieldStatus', () => {
  it('sourced when the value is present, with its footnote', () => {
    const r = fieldStatus(
      c({
        fundingTotal: { value: 1, footnote: 2 },
        footnotes: [{ n: 2, title: 't', url: 'https://c.com', accessed: '2026-12-08' }],
      }),
      'fundingTotal',
    );
    expect(r.status).toBe('sourced');
    expect(r.status === 'sourced' && r.footnotes[0].n).toBe(2);
  });
  it('undisclosed ("Not public") only when listed in undisclosed', () => {
    expect(
      fieldStatus(c({ undisclosed: ['fundingTotal'], lastChecked: '2026-12-01' }), 'fundingTotal'),
    ).toEqual({
      status: 'undisclosed',
      checkedOn: '2026-12-01',
    });
  });
  it('unsourced ("Not yet sourced") by default — e.g. a real import nobody has researched', () => {
    expect(fieldStatus(c({}), 'fundingTotal')).toEqual({ status: 'unsourced' });
    expect(fieldStatus(c({}), 'partners')).toEqual({ status: 'unsourced' });
    expect(fieldStatus(c({ fundingTotal: null }), 'fundingTotal')).toEqual({ status: 'unsourced' });
  });
  it('a sourced value beats a stale undisclosed flag', () => {
    expect(fieldStatus(c({ founded: 2020, undisclosed: ['founded'] }), 'founded').status).toBe('sourced');
  });
});
