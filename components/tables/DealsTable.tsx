'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { DealRow } from '@/lib/directory';
import { compareNullsLast } from '@/lib/format';
import { DEAL_TYPE_LABELS, SEGMENT_LABELS, SEGMENT_ORDER } from '@/lib/labels';
import type { DealType, Segment } from '@/lib/schema';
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

const TYPES: DealType[] = ['funding', 'acquisition', 'merger', 'ipo', 'partnership', 'charter-license'];

const sortKey: Record<string, (r: DealRow) => string | number | null> = {
  date: (r) => r.date,
  company: (r) => r.company?.name ?? null,
  segment: (r) => (r.segments[0] ? SEGMENT_LABELS[r.segments[0]] : null),
  type: (r) => r.typeLabel,
  round: (r) => r.round,
  amount: (r) => r.amount.sort as number | null,
  valuation: (r) => r.valuation.sort as number | null,
  investors: (r) => r.investors.sort,
};

export function DealsTable({ rows }: { rows: DealRow[] }) {
  const [segment, setSegment] = useState<'all' | Segment>('all');
  const [type, setType] = useState<'all' | DealType>('all');
  const [q, setQ] = useState('');
  const [view, setView] = useState<'table' | 'map'>('table');
  const [sort, setSort] = useState<{ col: string; dir: SortDir }>({ col: 'date', dir: 'desc' });

  const segOptions: ChipOption<'all' | Segment>[] = [
    { value: 'all', label: 'All', count: rows.length },
    ...SEGMENT_ORDER.map((s) => ({
      value: s,
      label: SEGMENT_LABELS[s],
      count: rows.filter((r) => r.segments.includes(s)).length,
    })),
  ];
  const typeOptions: ChipOption<'all' | DealType>[] = [
    { value: 'all', label: 'All' },
    ...TYPES.map((t) => ({
      value: t,
      label: DEAL_TYPE_LABELS[t],
      count: rows.filter((r) => r.type === t).length,
    })),
  ];

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = rows.filter(
      (r) =>
        (segment === 'all' || r.segments.includes(segment)) &&
        (type === 'all' || r.type === type) &&
        (!term || r.search.includes(term)),
    );
    const key = sortKey[sort.col];
    return out.sort((a, b) => compareNullsLast(key(a), key(b), sort.dir) || a.id.localeCompare(b.id));
  }, [rows, segment, type, q, sort]);

  const onSort = (col: string) =>
    setSort((s) =>
      s.col === col
        ? { col, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { col, dir: col === 'date' || col === 'amount' || col === 'valuation' ? 'desc' : 'asc' },
    );

  return (
    <div>
      <ChipBar label="Filter by segment" options={segOptions} value={segment} onChange={setSegment} />
      <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-meta text-ink-3 shrink-0">Type</span>
          <ChipBar label="Filter by deal type" options={typeOptions} value={type} onChange={setType} />
        </div>
        <div className="flex items-center gap-3">
          <SearchInput value={q} onChange={setQ} label="Find a company" placeholder="Find a company" />
          <TableMapToggle value={view} onChange={setView} />
        </div>
      </div>

      {view === 'map' ? (
        <div className="mt-6">
          <MapPlaceholder />
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="text-table w-full min-w-[980px] border-collapse">
            <caption className="sr-only">Deals, sortable by column</caption>
            <thead className="border-ink border-b">
              <tr>
                <SortHeader label="Date" col="date" sort={sort} onSort={onSort} />
                <SortHeader
                  label="Company"
                  col="company"
                  sort={sort}
                  onSort={onSort}
                  className="bg-paper sticky left-0"
                />
                <SortHeader label="Segment" col="segment" sort={sort} onSort={onSort} />
                <SortHeader label="Type" col="type" sort={sort} onSort={onSort} />
                <SortHeader label="Round / Detail" col="round" sort={sort} onSort={onSort} />
                <SortHeader label="Amount" col="amount" sort={sort} onSort={onSort} align="right" />
                <SortHeader label="Valuation" col="valuation" sort={sort} onSort={onSort} align="right" />
                <SortHeader label="Investors" col="investors" sort={sort} onSort={onSort} />
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="border-rule border-b align-top hover:bg-[#FDFCF7]">
                  <td className="tnum text-ink-2 py-4 pr-3 font-mono text-[14px] whitespace-nowrap">
                    {r.dateLabel}
                  </td>
                  <th scope="row" className="bg-paper sticky left-0 px-3 py-4 text-left font-normal">
                    {r.company ? (
                      <Link
                        href={`/directory/${r.company.slug}`}
                        className="hover:text-gold-ink flex items-center gap-3 font-semibold"
                      >
                        <InitialsTile text={r.company.initials} size={32} />
                        <span>{r.company.name}</span>
                      </Link>
                    ) : (
                      '—'
                    )}
                    {r.sample && <SampleChip className="mt-1.5 ml-11" />}
                  </th>
                  <td className="px-3 py-4">
                    <span className="flex flex-wrap gap-1">
                      {r.segments.map((s) => (
                        <span
                          key={s}
                          className="border-rule text-ink-2 rounded-[4px] border px-2 py-0.5 text-[13px] whitespace-nowrap"
                        >
                          {SEGMENT_LABELS[s]}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="text-ink-2 px-3 py-4">{r.typeLabel}</td>
                  <td className="px-3 py-4">
                    <a
                      href={r.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-gold-ink"
                      title="Source"
                    >
                      {r.round}
                    </a>
                    <span className="text-ink-3 block text-[13px]">{r.status}</span>
                  </td>
                  <td className="px-3 py-4 text-right whitespace-nowrap">
                    <FigureCell cell={r.amount} mono strong />
                  </td>
                  <td className="px-3 py-4 text-right whitespace-nowrap">
                    <FigureCell cell={r.valuation} mono />
                  </td>
                  <td className="text-ink-2 px-3 py-4">
                    {r.investors.text}
                    {r.investors.more > 0 && (
                      <span className="text-ink font-semibold"> +{r.investors.more}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <p className="text-ink-3 py-10">No deals match these filters.</p>}
        </div>
      )}
    </div>
  );
}
