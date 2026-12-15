'use client';

import Link from 'next/link';
import { withBase } from '@/lib/basePath';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DirectoryRow } from '@/lib/directory';
import { compareNullsLast } from '@/lib/format';
import {
  AUDIENCE_LABELS,
  CONSUMER_FACING_LABELS,
  DESK_LABELS,
  INFRA_CATEGORY_LABELS,
  INFRA_CATEGORY_ORDER,
  LISTING_STATUS_LABELS,
  SEGMENT_LABELS,
  SEGMENT_ORDER,
  type Desk,
} from '@/lib/labels';
import type { InfraCategory, ListingStatus, Segment } from '@/lib/schema';
import { ChipBar, type ChipOption } from '../ChipBar';
import { InitialsTile, SampleChip } from '../ui';
import {
  FigureCell,
  MapPlaceholder,
  SearchInput,
  SortHeader,
  TableMapToggle,
  type SortDir,
} from './TableBits';

const PAGE = 50;
type SourceFilter = 'all' | 'watchlist' | 'yc' | 'banks';
type Audience = 'all' | 'consumer' | 'business' | 'mixed';
type ConsumerFacing = 'all' | 'yes' | 'limited' | 'no' | 'unknown';

const sortKey: Record<string, (r: DirectoryRow) => string | number | null> = {
  company: (r) => r.name,
  category: (r) => r.categoryLabel,
  status: (r) => r.status.sort,
  listing: (r) => r.listing.sort,
  filings: (r) => r.filings?.label ?? null,
  segment: (r) => (r.segments[0] ? SEGMENT_LABELS[r.segments[0]] : null),
  funding: (r) => r.funding.sort as number | null,
  lastRound: (r) => r.lastRound.sort,
  partners: (r) => r.partners.sort,
  hq: (r) => r.hq.sort,
  founded: (r) => r.founded.sort,
};

function Select<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <label className="text-meta text-ink-3 flex items-center gap-2">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="border-rule bg-paper text-ink h-8 rounded-[4px] border px-2 text-[14px]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const DESKS: Desk[] = ['ai', 'pf'];

export function DirectoryTable({
  initialRows,
  totals,
  segmentCounts,
  categoryCounts,
}: {
  /** The first page of the AI Infrastructure view (the default), rendered on the server. */
  initialRows: DirectoryRow[];
  totals: Record<Desk, number>;
  segmentCounts: Partial<Record<Segment, number>>;
  categoryCounts: Partial<Record<InfraCategory, number>>;
}) {
  const [all, setAll] = useState<DirectoryRow[] | null>(null);
  const [desk, setDeskState] = useState<Desk>('ai');
  const [category, setCategory] = useState<'all' | InfraCategory>('all');
  const [listing, setListing] = useState<'all' | ListingStatus>('all');
  const [segment, setSegment] = useState<'all' | Segment>('all');
  const [source, setSource] = useState<SourceFilter>('all');
  const [aiOnly, setAiOnly] = useState(false);
  const [audience, setAudience] = useState<Audience>('all');
  const [consumer, setConsumer] = useState<ConsumerFacing>('all');
  const [q, setQ] = useState('');
  const [view, setView] = useState<'table' | 'map'>('table');
  const [sort, setSort] = useState<{ col: string; dir: SortDir } | null>(null);
  const [page, setPage] = useState(0);
  const tableTop = useRef<HTMLDivElement>(null);

  // Fetch the prebuilt index once: when the browser is idle, or right away on the first interaction.
  // The first page is already server-rendered, so nothing moves when it arrives.
  const loading = useRef<Promise<void> | null>(null);
  const ensure = () => {
    if (!loading.current) {
      loading.current = fetch(withBase('/data/directory.json'))
        .then((r) => r.json() as Promise<DirectoryRow[]>)
        .then((rows) => setAll(rows))
        .catch(() => {
          loading.current = null;
        });
    }
  };
  useEffect(() => {
    // ?desk=pf opens the Personal Finance view (fintech companies and banks), so links can point at it.
    if (new URLSearchParams(window.location.search).get('desk') === 'pf') {
      // A microtask, not a synchronous setState in the effect: the server render is the AI view either way.
      queueMicrotask(() => setDeskState('pf'));
      ensure();
      return;
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(ensure);
    else setTimeout(ensure, 200);
  }, []);

  const filtered = useMemo(() => {
    const rows = all ?? initialRows;
    const term = q.trim().toLowerCase();
    const out = rows.filter((r) => {
      if (!r.desks.includes(desk)) return false;
      if (term && !r.search.includes(term)) return false;
      if (desk === 'ai') {
        if (category !== 'all' && r.category !== category) return false;
        if (listing !== 'all' && !r.status.text.toLowerCase().startsWith(listing)) return false;
        return true;
      }
      if (segment !== 'all' && !r.segments.includes(segment)) return false;
      if (source === 'watchlist' && !r.isWatchlist) return false;
      if (source === 'yc' && !r.isYc) return false;
      if (source === 'banks' && !r.isBank) return false;
      if (aiOnly && !r.aiNative) return false;
      if (audience !== 'all' && r.audience !== audience) return false;
      if (consumer !== 'all' && r.consumerFacing !== consumer) return false;
      return true;
    });
    if (sort) {
      const key = sortKey[sort.col];
      out.sort(
        (a, b) =>
          Number(b.pinned) - Number(a.pinned) ||
          compareNullsLast(key(a), key(b), sort.dir) ||
          a.name.localeCompare(b.name),
      );
    }
    return out;
  }, [all, initialRows, desk, category, listing, segment, source, aiOnly, audience, consumer, q, sort]);

  const filtering =
    desk !== 'ai' ||
    category !== 'all' ||
    listing !== 'all' ||
    segment !== 'all' ||
    source !== 'all' ||
    aiOnly ||
    audience !== 'all' ||
    consumer !== 'all' ||
    q.trim() !== '' ||
    sort !== null;
  const count = all || filtering ? filtered.length : totals[desk];
  const pages = Math.max(1, Math.ceil(count / PAGE));
  const current = Math.min(page, pages - 1);
  const waiting = !all && (filtering || current > 0);
  const rows = !all && current > 0 ? [] : filtered.slice(current * PAGE, current * PAGE + PAGE);

  const reset = () => {
    ensure();
    setPage(0);
  };
  const onSort = (col: string) => {
    setSort((s) =>
      s && s.col === col
        ? { col, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { col, dir: col === 'funding' || col === 'founded' ? 'desc' : 'asc' },
    );
    reset();
  };
  const goto = (p: number) => {
    ensure();
    setPage(p);
    tableTop.current?.scrollIntoView({ block: 'start' });
  };

  const setDesk = (d: Desk) => {
    setDeskState(d);
    setSort(null);
    const url = new URL(window.location.href);
    if (d === 'pf') url.searchParams.set('desk', 'pf');
    else url.searchParams.delete('desk');
    window.history.replaceState(null, '', url);
    reset();
  };

  const segOptions: ChipOption<'all' | Segment>[] = [
    { value: 'all', label: 'All', count: totals.pf },
    ...SEGMENT_ORDER.map((s) => ({ value: s, label: SEGMENT_LABELS[s], count: segmentCounts[s] ?? 0 })),
  ];
  const catOptions: ChipOption<'all' | InfraCategory>[] = [
    { value: 'all', label: 'All', count: totals.ai },
    ...INFRA_CATEGORY_ORDER.filter((k) => categoryCounts[k]).map((k) => ({
      value: k,
      label: INFRA_CATEGORY_LABELS[k],
      count: categoryCounts[k] ?? 0,
    })),
  ];
  const sortState = sort ?? { col: '', dir: 'asc' as SortDir };

  return (
    <div>
      <div role="tablist" aria-label="Directory view" className="border-rule mb-5 flex gap-6 border-b">
        {DESKS.map((d) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={desk === d}
            onClick={() => setDesk(d)}
            className={`-mb-px border-b-2 pb-2.5 text-[15px] font-semibold ${
              desk === d ? 'border-gold text-ink' : 'text-ink-3 hover:text-ink border-transparent'
            }`}
          >
            {DESK_LABELS[d]}
            <span className="text-ink-3 tnum ml-1.5 font-mono text-[12px] font-normal">{totals[d]}</span>
          </button>
        ))}
      </div>
      {desk === 'ai' ? (
        <ChipBar
          label="Filter by category"
          options={catOptions}
          value={category}
          onChange={(v) => {
            setCategory(v);
            reset();
          }}
        />
      ) : (
        <ChipBar
          label="Filter by segment"
          options={segOptions}
          value={segment}
          onChange={(v) => {
            setSegment(v);
            reset();
          }}
        />
      )}
      <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {desk === 'ai' ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Select<'all' | ListingStatus>
              label="Status"
              value={listing}
              onChange={(v) => {
                setListing(v);
                reset();
              }}
              options={[
                { value: 'all', label: 'All' },
                ...(['public', 'private', 'subsidiary'] as const).map((v) => ({
                  value: v,
                  label: LISTING_STATUS_LABELS[v],
                })),
              ]}
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Select<SourceFilter>
              label="Source"
              value={source}
              onChange={(v) => {
                setSource(v);
                reset();
              }}
              options={[
                { value: 'all', label: 'All' },
                { value: 'watchlist', label: 'Watchlist' },
                { value: 'yc', label: 'YC' },
                { value: 'banks', label: 'Banks' },
              ]}
            />
            <Select<Audience>
              label="Audience"
              value={audience}
              onChange={(v) => {
                setAudience(v);
                reset();
              }}
              options={[
                { value: 'all', label: 'All' },
                ...(['consumer', 'business', 'mixed'] as const).map((a) => ({
                  value: a,
                  label: AUDIENCE_LABELS[a],
                })),
              ]}
            />
            <Select<ConsumerFacing>
              label="Consumer-facing"
              value={consumer}
              onChange={(v) => {
                setConsumer(v);
                reset();
              }}
              options={[
                { value: 'all', label: 'All' },
                ...(['yes', 'limited', 'no', 'unknown'] as const).map((a) => ({
                  value: a,
                  label: CONSUMER_FACING_LABELS[a],
                })),
              ]}
            />
            <label className="text-ink-2 flex items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                checked={aiOnly}
                onChange={(e) => {
                  setAiOnly(e.target.checked);
                  reset();
                }}
                className="size-4 accent-[#E3B21B]"
              />
              AI-native
            </label>
          </div>
        )}
        <div className="flex items-center gap-3">
          <SearchInput
            value={q}
            onChange={(v) => {
              setQ(v);
              reset();
            }}
            label="Find a company"
            placeholder="Find a company"
          />
          <TableMapToggle value={view} onChange={setView} />
        </div>
      </div>

      {view === 'map' ? (
        <div className="mt-6">
          <MapPlaceholder />
        </div>
      ) : (
        <>
          <div ref={tableTop} className="mt-6 scroll-mt-4 overflow-x-auto">
            <table
              className={`text-table w-full border-collapse ${desk === 'ai' ? 'min-w-[880px]' : 'min-w-[1040px]'}`}
            >
              <caption className="sr-only">Directory of companies, sortable by column</caption>
              <thead className="border-ink border-b">
                <tr>
                  <SortHeader
                    label="Company"
                    col="company"
                    sort={sortState}
                    onSort={onSort}
                    className="bg-paper sticky left-0 z-10"
                  />
                  {desk === 'ai' ? (
                    <>
                      <SortHeader label="Category" col="category" sort={sortState} onSort={onSort} />
                      <SortHeader label="Status" col="status" sort={sortState} onSort={onSort} />
                      <SortHeader label="Listing" col="listing" sort={sortState} onSort={onSort} />
                      <SortHeader label="SEC filings" col="filings" sort={sortState} onSort={onSort} />
                    </>
                  ) : (
                    <>
                      <SortHeader
                        label="Segment"
                        col="segment"
                        sort={sort ?? { col: '', dir: 'asc' }}
                        onSort={onSort}
                      />
                      <SortHeader
                        label="Funding / Assets"
                        col="funding"
                        sort={sort ?? { col: '', dir: 'asc' }}
                        onSort={onSort}
                      />
                      <SortHeader
                        label="Last round"
                        col="lastRound"
                        sort={sort ?? { col: '', dir: 'asc' }}
                        onSort={onSort}
                      />
                      <SortHeader
                        label="Named partners/customers"
                        col="partners"
                        sort={sort ?? { col: '', dir: 'asc' }}
                        onSort={onSort}
                      />
                      <SortHeader
                        label="HQ"
                        col="hq"
                        sort={sort ?? { col: '', dir: 'asc' }}
                        onSort={onSort}
                      />
                      <SortHeader
                        label="Founded"
                        col="founded"
                        sort={sort ?? { col: '', dir: 'asc' }}
                        onSort={onSort}
                      />
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.slug}
                    className={`border-rule border-b align-top ${r.pinned ? 'bg-wash' : 'hover:bg-[#FDFCF7]'}`}
                  >
                    <th
                      scope="row"
                      className={`sticky left-0 z-10 py-3.5 pr-3 text-left font-normal ${r.pinned ? 'bg-wash' : 'bg-paper'}`}
                    >
                      <Link
                        href={`/directory/${r.slug}`}
                        className="hover:text-gold-ink flex items-start gap-3"
                      >
                        <InitialsTile text={r.initials} size={32} />
                        <span className="min-w-0">
                          {r.pinned && (
                            <span className="text-gold-ink mb-0.5 block text-[11px] leading-4 font-semibold tracking-[0.08em] uppercase">
                              From Lydite
                            </span>
                          )}
                          <span className="block font-semibold">{r.name}</span>
                        </span>
                      </Link>
                      {r.sample && <SampleChip className="mt-1 ml-11" />}
                    </th>
                    {desk === 'ai' ? (
                      <>
                        <td className="text-ink-2 px-3 py-3.5 text-[14px]">{r.categoryLabel ?? '—'}</td>
                        <td className="px-3 py-3.5 text-[14px]">
                          <FigureCell cell={r.status} />
                        </td>
                        <td className="px-3 py-3.5 text-[14px] whitespace-nowrap">
                          <FigureCell cell={r.listing} mono />
                        </td>
                        <td className="px-3 py-3.5 text-[14px]">
                          {r.filings ? (
                            <a
                              href={r.filings.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-gold-ink hover:underline"
                            >
                              {r.filings.label} ↗
                            </a>
                          ) : (
                            <span className="text-ink-3">—</span>
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-3.5">
                          <span className="flex flex-wrap gap-1">
                            {r.segments.map((s) => (
                              <span
                                key={s}
                                title={
                                  r.segmentAuto ? 'Segment assigned automatically from keywords' : undefined
                                }
                                className="group border-rule text-ink-2 inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[13px] whitespace-nowrap"
                              >
                                {SEGMENT_LABELS[s]}
                                {r.segmentAuto && (
                                  <span className="text-ink-3 text-[10px] opacity-0 group-hover:opacity-100">
                                    auto
                                  </span>
                                )}
                              </span>
                            ))}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <FigureCell cell={r.funding} strong />
                        </td>
                        <td className="px-3 py-3.5">
                          <FigureCell cell={r.lastRound} />
                        </td>
                        <td className="px-3 py-3.5">
                          <FigureCell cell={r.partners} />
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <FigureCell cell={r.hq} />
                        </td>
                        <td className="px-3 py-3.5 text-[14px] whitespace-nowrap">
                          <FigureCell cell={r.founded} mono />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {waiting && !rows.length && <p className="text-ink-3 py-10">Loading…</p>}
            {!waiting && !rows.length && (
              <p className="text-ink-3 py-10">No companies match these filters.</p>
            )}
          </div>
          <nav
            aria-label="Directory pages"
            className="mt-6 flex items-center justify-between gap-4 text-[14px]"
          >
            <p className="text-ink-3" aria-live="polite">
              {waiting
                ? 'Loading the full directory…'
                : count === 0
                  ? 'No companies'
                  : `Showing ${current * PAGE + 1}–${Math.min(count, current * PAGE + PAGE)} of ${count}`}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={current === 0}
                onClick={() => goto(current - 1)}
                className="border-rule hover:border-ink h-9 rounded-[4px] border px-3 disabled:opacity-40"
              >
                ← Previous
              </button>
              <button
                type="button"
                disabled={current >= pages - 1}
                onClick={() => goto(current + 1)}
                className="border-rule hover:border-ink h-9 rounded-[4px] border px-3 disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
