import { describe, expect, it } from 'vitest';
import { compareNullsLast, formatAssetsMillions, formatUsd } from '@/lib/format';

describe('formatUsd', () => {
  it.each([
    [45_000_000, '$45M'],
    [1_200_000_000, '$1.2B'],
    [6_500_000, '$6.5M'],
    [120_000_000, '$120M'],
    [1_400_000_000, '$1.4B'],
    [500_000, '$500K'],
    [28_000_000, '$28M'],
    [2_000_000_000, '$2B'],
    [950, '$950'],
  ])('%i → %s', (v, s) => expect(formatUsd(v)).toBe(s));
  it('null stays null', () => expect(formatUsd(null)).toBeNull());
});

describe('formatAssetsMillions', () => {
  it('formats billions with one decimal', () => expect(formatAssetsMillions(4091315)).toBe('$4,091.3B'));
});

describe('compareNullsLast', () => {
  const vals = [3, null, 1, undefined, 2];
  it('ascending puts nulls last', () =>
    expect([...vals].sort((a, b) => compareNullsLast(a, b, 'asc'))).toEqual([1, 2, 3, null, undefined]));
  it('descending also puts nulls last', () => {
    const out = [...vals].sort((a, b) => compareNullsLast(a, b, 'desc'));
    expect(out.slice(0, 3)).toEqual([3, 2, 1]);
    expect(out.slice(3).every((v) => v == null)).toBe(true);
  });
  it('strings compare case-insensitively', () =>
    expect(['b', 'A', null, 'c'].sort((a, b) => compareNullsLast(a, b, 'asc'))).toEqual([
      'A',
      'b',
      'c',
      null,
    ]));
});
