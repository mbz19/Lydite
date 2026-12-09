/** Number formatting shared by Deals and Directory. Pure; safe on server and client. */

/** Integer USD → "$45M", "$1.2B", "$6.5M", "$500K", "$950". */
export function formatUsd(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const abs = Math.abs(value);
  const fmt = (n: number, unit: string) => {
    const s =
      n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(n % 1 === 0 ? 0 : 1) : n.toFixed(n % 1 === 0 ? 0 : 1);
    return `$${s.replace(/\.0$/, '')}${unit}`;
  };
  if (abs >= 1e12) return fmt(value / 1e12, 'T');
  if (abs >= 1e9) return fmt(value / 1e9, 'B');
  if (abs >= 1e6) return fmt(value / 1e6, 'M');
  if (abs >= 1e3) return fmt(value / 1e3, 'K');
  return `$${value}`;
}

/** Bank assets in millions → "$4,091.3B" (or the record's own display string). */
export function formatAssetsMillions(m: number): string {
  if (m >= 1000)
    return `$${(m / 1000).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}B`;
  return `$${m.toLocaleString('en-US')}M`;
}

/** Sort with nulls last in BOTH directions (§5.6). */
export function compareNullsLast<T>(
  a: T | null | undefined,
  b: T | null | undefined,
  dir: 'asc' | 'desc',
): number {
  const an = a === null || a === undefined || (typeof a === 'string' && a === '');
  const bn = b === null || b === undefined || (typeof b === 'string' && b === '');
  if (an && bn) return 0;
  if (an) return 1;
  if (bn) return -1;
  let c: number;
  if (typeof a === 'number' && typeof b === 'number') c = a - b;
  else c = String(a).localeCompare(String(b), 'en', { sensitivity: 'base', numeric: true });
  return dir === 'asc' ? c : -c;
}
