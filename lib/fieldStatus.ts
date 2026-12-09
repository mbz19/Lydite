/**
 * Field status (§6, §5.7). Two empty states that must never be confused:
 *  - undisclosed → "Not public": someone checked (on lastChecked) and the company doesn't disclose it.
 *  - unsourced   → "Not yet sourced": nobody has researched it yet (default for real-company imports).
 */
import type { Company, FigureField, Footnote } from './schema';

export type FieldStatus =
  | { status: 'sourced'; footnotes: Footnote[] }
  | { status: 'undisclosed'; checkedOn: string | null }
  | { status: 'unsourced' };

export const STATUS_TEXT = { undisclosed: 'Not public', unsourced: 'Not yet sourced' } as const;

function footnoteFor(c: Company, n: number | undefined): Footnote[] {
  if (n === undefined) return [];
  const f = c.footnotes.find((x) => x.n === n);
  return f ? [f] : [];
}

/** Whether the field has a value, and the footnotes that back it. */
function sourced(c: Company, field: FigureField): Footnote[] | null {
  switch (field) {
    case 'fundingTotal':
      return c.fundingTotal ? footnoteFor(c, c.fundingTotal.footnote) : null;
    case 'lastRound':
      return c.lastRound ? footnoteFor(c, c.lastRound.footnote) : null;
    case 'assets':
      return c.assets ? footnoteFor(c, c.assets.footnote) : null;
    case 'partners':
      return c.partners.length
        ? c.partners
            .flatMap((p) => footnoteFor(c, p.footnote))
            .filter((f, i, a) => a.findIndex((x) => x.n === f.n) === i)
        : null;
    case 'founded':
      return typeof c.founded === 'number' ? [] : null;
    case 'valuation':
      // Valuation lives on deals, never on the company record; a company can only mark it undisclosed.
      return null;
  }
}

export function fieldStatus(c: Company, field: FigureField): FieldStatus {
  const fns = sourced(c, field);
  if (fns) return { status: 'sourced', footnotes: fns };
  if (c.undisclosed?.includes(field)) return { status: 'undisclosed', checkedOn: c.lastChecked ?? null };
  return { status: 'unsourced' };
}
