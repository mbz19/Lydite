/**
 * Dates are data-derived, never wall-clock (§5.2). Everything here is pure and runs at build time.
 * "Today" = the America/New_York calendar day of the latest `publishedAt` in the data.
 */
export const TZ = 'America/New_York';

const keyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const shortFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
const longFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const weekdayLongFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
});
// Calendar dates (YYYY-MM-DD) have no time of day: format them in UTC so they never shift.
const dShortFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const dLongFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const dFullFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

/** YYYY-MM-DD of an instant, in Eastern Time. */
export function etDateKey(iso: string): string {
  return keyFmt.format(new Date(iso));
}

export function latestIso<T>(items: T[], get: (t: T) => string): string | null {
  let best: string | null = null;
  let bestMs = -Infinity;
  for (const it of items) {
    const ms = Date.parse(get(it));
    if (ms > bestMs) {
      bestMs = ms;
      best = get(it);
    }
  }
  return best;
}

/** Hours between two instants (b − a). DST-safe because it works on epoch ms. */
export function hoursBetween(aIso: string, bIso: string): number {
  return (Date.parse(bIso) - Date.parse(aIso)) / 3_600_000;
}

/** Whether `iso` falls on the ET calendar day `dayKey`. */
export function isOnEtDay(iso: string, dayKey: string): boolean {
  return etDateKey(iso) === dayKey;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "Tuesday, December 8th" for an ET day key. */
export function formatLongDay(dayKey: string): string {
  const d = new Date(dayKey + 'T12:00:00Z');
  const parts = weekdayLongFmt.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('weekday')}, ${get('month')} ${ordinal(Number(get('day')))}`;
}

/** "3:07 PM" in ET. */
export function formatTimeET(iso: string): string {
  return timeFmt.format(new Date(iso));
}
/** "Dec 8" in ET. */
export function formatShortET(iso: string): string {
  return shortFmt.format(new Date(iso));
}
/** "Dec 8, 2026" in ET. */
export function formatMediumET(iso: string): string {
  return longFmt.format(new Date(iso));
}

/** Calendar-date formatters for YYYY-MM-DD strings. */
export function formatDateShort(date: string): string {
  return dShortFmt.format(new Date(date + 'T00:00:00Z'));
}
export function formatDateMedium(date: string): string {
  return dLongFmt.format(new Date(date + 'T00:00:00Z'));
}
export function formatDateLong(date: string): string {
  return dFullFmt.format(new Date(date + 'T00:00:00Z'));
}

/** Days between two calendar dates (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}
