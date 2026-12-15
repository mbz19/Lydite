/**
 * Directory and Deals view models (server/build time). Every cell carries its display text, its field status
 * ("Not public" vs "Not yet sourced") and a numeric/string sort key, so the client only sorts and filters.
 */
import { getCompanies, getCompany, getDeals } from './data';
import { daysBetween, formatDateMedium, formatDateShort } from './dates';
import { fieldStatus } from './fieldStatus';
import { compareNullsLast, formatAssetsMillions, formatUsd } from './format';
import {
  DEAL_STATUS_LABELS,
  DEAL_TYPE_LABELS,
  INFRA_CATEGORY_LABELS,
  LISTING_STATUS_LABELS,
  type Desk,
} from './labels';
import { initials } from './news';
import type { Company, Deal, DealType, FigureField, FilingForm, InfraCategory, Segment } from './schema';

export type CellStatus = 'sourced' | 'undisclosed' | 'unsourced' | 'na';
export interface Cell {
  text: string;
  sub?: string;
  status: CellStatus;
  /** Tooltip, e.g. the check date for "Not public". */
  title?: string;
  /** Footnote link for the figure (source URL) and its number on the profile. */
  fn?: { n: number; url: string; title: string };
  sort: number | string | null;
}

export interface DirectoryRow {
  slug: string;
  name: string;
  initials: string;
  /** Which Directory views list the company: AI Infrastructure, Personal Finance, or both. */
  desks: Desk[];
  category: InfraCategory | null;
  categoryLabel: string | null;
  /** "Public", "Private" or "Subsidiary of X". */
  status: Cell;
  /** "Nasdaq: NVDA" for listed companies. */
  listing: Cell;
  /** The company's EDGAR page, when it files with the SEC. */
  filings: { label: string; url: string } | null;
  segments: Segment[];
  segmentAuto: boolean;
  sources: string[];
  isBank: boolean;
  isYc: boolean;
  isWatchlist: boolean;
  aiNative: boolean;
  audience: Company['audience'] | null;
  consumerFacing: Company['consumerFacing'] | null;
  pinned: boolean;
  sample: boolean;
  funding: Cell;
  lastRound: Cell;
  partners: Cell;
  hq: Cell;
  founded: Cell;
  /** Lowercased text the search box matches against. */
  search: string;
}

const NOT_PUBLIC = 'Not public';
const NOT_SOURCED = 'Not yet sourced';

function emptyCell(c: Company, field: FigureField): Cell {
  const st = fieldStatus(c, field);
  if (st.status === 'undisclosed') {
    return {
      text: NOT_PUBLIC,
      status: 'undisclosed',
      title: st.checkedOn
        ? `Checked ${formatDateMedium(st.checkedOn)}: not disclosed by the company.`
        : 'Not disclosed by the company.',
      sort: null,
    };
  }
  return { text: NOT_SOURCED, status: 'unsourced', title: 'Lydite hasn’t researched this yet.', sort: null };
}

function fnFor(c: Company, n: number | undefined) {
  if (n === undefined) return undefined;
  const f = c.footnotes.find((x) => x.n === n);
  return f ? { n: f.n, url: f.url, title: f.title } : undefined;
}

export function isBank(c: Company): boolean {
  return Boolean(c.sources?.some((s) => s === 'fed-lbr' || s === 'fdic') || c.charter || c.assets);
}
export function isYc(c: Company): boolean {
  return Boolean(c.sources?.includes('yc-directory') || c.ycBatch);
}

/** The footnote for a company's Y Combinator directory page, if it has one. */
export function ycFootnote(c: Company) {
  const f = c.footnotes.find((x) => x.url.includes('ycombinator.com'));
  return f ? { n: f.n, url: f.url, title: f.title } : undefined;
}

/**
 * Where a profile's HQ came from: the Fed large-bank list for banks, the YC listing for YC records.
 * Sample and manual records have no source for HQ, so they get no footnote.
 */
export function hqFootnote(c: Company) {
  if (!(c.hq?.city || c.hq?.state)) return undefined;
  if (isBank(c)) return fnFor(c, c.assets?.footnote);
  if (isYc(c)) return ycFootnote(c);
  return undefined;
}

export function fundingCell(c: Company): Cell {
  if (isBank(c)) {
    if (c.assets) {
      return {
        text: c.assets.display ?? formatAssetsMillions(c.assets.valueMillions),
        sub: `Assets, as of ${formatDateMedium(c.assets.asOf)}`,
        status: 'sourced',
        fn: fnFor(c, c.assets.footnote),
        sort: c.assets.valueMillions * 1e6,
      };
    }
    const e = emptyCell(c, 'assets');
    return { ...e, sub: 'Assets' };
  }
  if (c.fundingTotal) {
    return {
      text: `Raised ${formatUsd(c.fundingTotal.value)}`,
      status: 'sourced',
      fn: fnFor(c, c.fundingTotal.footnote),
      sort: c.fundingTotal.value,
    };
  }
  return emptyCell(c, 'fundingTotal');
}

/** Table column: falls back to "YC {batch}" for YC companies (§5.7). Profiles pass ycFallback: false. */
export function lastRoundCell(c: Company, { ycFallback = true } = {}): Cell {
  if (isBank(c)) {
    if (typeof c.fedRank === 'number') {
      return {
        text: `Fed rank #${c.fedRank}`,
        status: 'sourced',
        fn: fnFor(c, c.assets?.footnote ?? 1),
        sort: c.fedRank,
      };
    }
    return { text: '—', status: 'na', title: 'Not in the Federal Reserve large-bank list', sort: null };
  }
  if (c.lastRound) {
    return {
      text: c.lastRound.name,
      sub: formatDateMedium(c.lastRound.date),
      status: 'sourced',
      fn: fnFor(c, c.lastRound.footnote),
      sort: c.lastRound.date,
    };
  }
  if (ycFallback && c.ycBatch) {
    return {
      text: `YC ${c.ycBatch}`,
      status: 'sourced',
      fn: ycFootnote(c),
      sort: `YC ${c.ycBatch}`,
    };
  }
  return emptyCell(c, 'lastRound');
}

export function partnersCell(c: Company): Cell {
  if (c.partners.length) {
    const names = c.partners.map((p) => p.name);
    const text = names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '');
    return { text, status: 'sourced', fn: fnFor(c, c.partners[0].footnote), sort: names[0] };
  }
  return emptyCell(c, 'partners');
}

export function hqCell(c: Company): Cell {
  if (c.hq?.city || c.hq?.state) {
    const text = [c.hq.city, c.hq.state].filter(Boolean).join(', ');
    return { text, status: 'sourced', sort: text };
  }
  return { text: NOT_SOURCED, status: 'unsourced', title: 'Lydite hasn’t researched this yet.', sort: null };
}

export function foundedCell(c: Company): Cell {
  if (typeof c.founded === 'number') return { text: String(c.founded), status: 'sourced', sort: c.founded };
  return emptyCell(c, 'founded');
}

// ── AI-infrastructure facts (pivot Phase 5) ─────────────────────────────────
const PF_SOURCES = new Set(['watchlist', 'yc-directory', 'fed-lbr', 'fdic']);

/** AI Infrastructure lists companies with a category; Personal Finance lists the fintech records and banks. */
export function desksOf(c: Company): Desk[] {
  const sources = c.sources ?? (c.source ? [c.source] : []);
  const ai = Boolean(c.category) || Boolean(c.pinned);
  const pf =
    Boolean(c.pinned) || sources.some((s) => PF_SOURCES.has(s)) || (!c.category && c.segment.length > 0);
  return [...(ai ? (['ai'] as const) : []), ...(pf ? (['pf'] as const) : [])];
}

export function edgarCompanyUrl(cik: string, form?: FilingForm): string {
  const type = form ? `&type=${encodeURIComponent(form)}` : '';
  return `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}${type}&dateb=&owner=include&count=40`;
}

const FORM_LABELS: Record<FilingForm, string> = {
  '10-K': '10-K annual reports',
  '10-Q': '10-Q quarterly reports',
  '8-K': '8-K current reports',
  'S-1': 'S-1 registration statements',
  '424B': '424B prospectuses',
  '20-F': '20-F annual reports',
  '6-K': '6-K reports',
  'F-1': 'F-1 registration statements',
  D: 'Form D (private offerings)',
};

/** The EDGAR filter links a profile shows, in the order the data lists them. */
export function filingLinks(c: Company): { form: FilingForm; label: string; url: string }[] {
  if (!c.cik) return [];
  return (c.filings ?? []).map((form) => ({
    form,
    label: FORM_LABELS[form],
    url: edgarCompanyUrl(c.cik!, form),
  }));
}

export function statusCell(c: Company): Cell {
  if (!c.status)
    return {
      text: NOT_SOURCED,
      status: 'unsourced',
      title: 'Lydite hasn’t researched this yet.',
      sort: null,
    };
  const text =
    c.status === 'subsidiary' && c.parent
      ? `Subsidiary of ${c.parent.name}`
      : LISTING_STATUS_LABELS[c.status];
  return { text, status: 'sourced', fn: fnFor(c, c.statusFootnote), sort: text };
}

export function listingCell(c: Company): Cell {
  if (c.status !== 'public') return { text: '—', status: 'na', sort: null };
  if (!c.ticker || !c.exchange)
    return {
      text: NOT_SOURCED,
      status: 'unsourced',
      title: 'Lydite hasn’t researched this yet.',
      sort: null,
    };
  const text = `${c.exchange}: ${c.ticker}`;
  return { text, status: 'sourced', fn: fnFor(c, c.listingFootnote), sort: text };
}

export function toDirectoryRow(c: Company): DirectoryRow {
  const sources = c.sources ?? (c.source ? [c.source] : []);
  return {
    slug: c.slug,
    name: c.name,
    initials: initials(c.name),
    desks: desksOf(c),
    category: c.category ?? null,
    categoryLabel: c.category ? INFRA_CATEGORY_LABELS[c.category] : null,
    status: statusCell(c),
    listing: listingCell(c),
    filings:
      c.cik && (c.filings?.length || c.pastFilings)
        ? {
            label: c.pastFilings && !c.filings?.length ? 'Past filings' : 'EDGAR',
            url: edgarCompanyUrl(c.cik),
          }
        : null,
    segments: c.segment,
    segmentAuto: Boolean(c.segmentAuto),
    sources,
    isBank: isBank(c),
    isYc: isYc(c),
    isWatchlist: sources.includes('watchlist'),
    aiNative: Boolean(c.aiNative),
    audience: c.audience ?? null,
    consumerFacing: c.consumerFacing ?? null,
    pinned: Boolean(c.pinned),
    sample: c.sample,
    funding: fundingCell(c),
    lastRound: lastRoundCell(c),
    partners: partnersCell(c),
    hq: hqCell(c),
    founded: foundedCell(c),
    search: [
      c.name,
      c.slug,
      c.holdingCompany,
      c.ticker,
      c.oneLiner,
      c.parent?.name,
      ...(c.formerNames ?? []),
      ...(c.products ?? []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  };
}

/** Default order: pinned first, then by name. */
export function directoryRows(): DirectoryRow[] {
  return getCompanies()
    .map(toDirectoryRow)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || compareNullsLast(a.name, b.name, 'asc'));
}

const BULK_SOURCES = new Set(['yc-directory', 'fed-lbr', 'fdic']);
/**
 * New Companies: added within 7 days of the latest addedAt in the data, excluding bulk imports (max 6).
 * Every record that arrived in a bulk file (watchlist, YC, banks) is excluded, along with the pinned Lydite row.
 */
export function newCompanies(
  max = 6,
): { slug: string; name: string; initials: string; addedAt: string; addedLabel: string; sample: boolean }[] {
  const all = getCompanies();
  const latest = all
    .filter((c) => !c.bulkImport && !c.pinned)
    .map((c) => c.addedAt)
    .sort()
    .at(-1);
  if (!latest) return [];
  return all
    .filter((c) => !c.bulkImport && !c.pinned && !(c.sources ?? []).some((s) => BULK_SOURCES.has(s)))
    .filter((c) => daysBetween(c.addedAt, latest) <= 7)
    .sort((a, b) => (a.addedAt < b.addedAt ? 1 : a.addedAt > b.addedAt ? -1 : a.name.localeCompare(b.name)))
    .slice(0, max)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      initials: initials(c.name),
      addedAt: c.addedAt,
      addedLabel: formatDateShort(c.addedAt),
      sample: c.sample,
    }));
}

// ── Deals ───────────────────────────────────────────────────────────────────
export interface DealRow {
  id: string;
  /** AI Infrastructure when the company has an AI-infrastructure category, else Personal Finance. */
  desk: Desk;
  categoryLabel: string | null;
  date: string;
  dateLabel: string;
  type: DealType;
  typeLabel: string;
  status: string;
  company: { slug: string; name: string; initials: string } | null;
  segments: Segment[];
  round: string;
  amount: Cell;
  valuation: Cell;
  investors: { text: string; more: number; sort: string | null };
  sourceUrl: string;
  sample: boolean;
  search: string;
}

const AMOUNT_APPLIES: DealType[] = ['funding', 'acquisition', 'merger', 'ipo', 'financing', 'capex'];
/** A valuation only means something for a raise or an IPO. */
const VALUATION_APPLIES: DealType[] = ['funding', 'ipo'];

export function toDealRow(d: Deal): DealRow {
  const co = getCompany(d.companySlug);
  const cp = d.counterpartySlug ? getCompany(d.counterpartySlug) : undefined;
  const amountText = d.amountDisplay ?? formatUsd(d.amount);
  const amount: Cell =
    amountText !== null
      ? { text: amountText, status: 'sourced', sort: d.amount }
      : AMOUNT_APPLIES.includes(d.type)
        ? { text: NOT_PUBLIC, status: 'undisclosed', title: 'Not disclosed in the source.', sort: null }
        : { text: '—', status: 'na', sort: null };
  const valuation: Cell =
    d.valuation !== null
      ? { text: formatUsd(d.valuation)!, status: 'sourced', sort: d.valuation }
      : VALUATION_APPLIES.includes(d.type)
        ? { text: NOT_PUBLIC, status: 'undisclosed', title: 'Not disclosed in the source.', sort: null }
        : { text: '—', status: 'na', sort: null };

  let investors: DealRow['investors'];
  if (d.investors.length) {
    const names = d.investors.map((i) => (i.lead ? `${i.name} (lead)` : i.name));
    investors = {
      text: names.slice(0, 3).join(', '),
      more: Math.max(0, names.length - 3),
      sort: d.investors[0].name,
    };
  } else if (cp) {
    const prefix = {
      'capacity-lease': 'Tenant',
      ppa: 'With',
      'chip-supply': 'With',
      capex: 'With',
      financing: 'With',
      acquisition: 'Target',
      merger: 'With',
      partnership: 'Partner',
      'charter-license': 'With',
      funding: 'With',
      ipo: 'With',
    }[d.type];
    // The cell shows a name, so it sorts as a value (only "—" sorts as empty).
    investors = { text: `${prefix}: ${cp.name}`, more: 0, sort: cp.name };
  } else {
    investors = { text: '—', more: 0, sort: null };
  }

  return {
    id: d.id,
    desk: co?.category ? 'ai' : 'pf',
    categoryLabel: co?.category ? INFRA_CATEGORY_LABELS[co.category] : null,
    date: d.date,
    dateLabel: formatDateMedium(d.date),
    type: d.type,
    typeLabel: DEAL_TYPE_LABELS[d.type],
    status: DEAL_STATUS_LABELS[d.status],
    company: co ? { slug: co.slug, name: co.name, initials: initials(co.name) } : null,
    segments: co?.segment ?? [],
    round: d.round,
    amount,
    valuation,
    investors,
    sourceUrl: d.sourceUrl,
    sample: d.sample,
    search: [co?.name, cp?.name, d.round, ...d.investors.map((i) => i.name)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  };
}

export function dealRows(): DealRow[] {
  return getDeals().map(toDealRow);
}

export function dealsForCompany(c: Company): Deal[] {
  const slugs = new Set([c.slug, ...(c.aliases ?? [])]);
  return getDeals().filter(
    (d) => slugs.has(d.companySlug) || (d.counterpartySlug && slugs.has(d.counterpartySlug)),
  );
}
