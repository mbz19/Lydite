import { describe, expect, it } from 'vitest';
import { etDateKey, formatLongDay, formatTimeET, hoursBetween, isOnEtDay } from '@/lib/dates';

describe('dates', () => {
  it('a story at 11:30 PM ET on Dec 7 is not "Today" on Dec 8', () => {
    const late = '2026-12-07T23:30:00-05:00'; // = 04:30 UTC on Dec 8
    expect(etDateKey(late)).toBe('2026-12-07');
    expect(isOnEtDay(late, '2026-12-08')).toBe(false);
  });

  it('converts a UTC timestamp to the right ET calendar day', () => {
    expect(etDateKey('2026-12-08T03:00:00Z')).toBe('2026-12-07');
    expect(etDateKey('2026-12-08T05:00:00Z')).toBe('2026-12-08');
  });

  it('handles the DST change (Nov 1, 2026: clocks fall back at 2 AM EDT)', () => {
    // 05:30Z = 1:30 AM EDT on Nov 1; 06:30Z = 1:30 AM EST on Nov 1 (the hour repeats).
    expect(etDateKey('2026-11-01T05:30:00Z')).toBe('2026-11-01');
    expect(etDateKey('2026-11-01T06:30:00Z')).toBe('2026-11-01');
    expect(formatTimeET('2026-11-01T05:30:00Z')).toBe('1:30 AM');
    expect(formatTimeET('2026-11-01T06:30:00Z')).toBe('1:30 AM');
    // Midnight to midnight across the change is 25 hours.
    expect(hoursBetween('2026-11-01T00:00:00-04:00', '2026-11-02T00:00:00-05:00')).toBe(25);
    // Spring forward: Mar 8, 2026 2 AM EST → 3 AM EDT.
    expect(etDateKey('2026-03-08T07:30:00Z')).toBe('2026-03-08');
    expect(formatTimeET('2026-03-08T07:30:00Z')).toBe('3:30 AM');
  });

  it('formats the page heading with an ordinal', () => {
    expect(formatLongDay('2026-12-08')).toBe('Tuesday, December 8th');
    expect(formatLongDay('2026-12-01')).toBe('Tuesday, December 1st');
    expect(formatLongDay('2026-12-02')).toBe('Wednesday, December 2nd');
    expect(formatLongDay('2026-12-03')).toBe('Thursday, December 3rd');
    expect(formatLongDay('2026-12-11')).toBe('Friday, December 11th');
    expect(formatLongDay('2026-12-22')).toBe('Tuesday, December 22nd');
  });
});
