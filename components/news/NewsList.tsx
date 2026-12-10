'use client';

import { useState } from 'react';
import type { StoryCard } from '@/lib/news';
import { ChipBar, LoadMore, type ChipOption } from '../ChipBar';
import { SampleChip } from '../ui';
import { LabelRow, MerikNote, StoryLink } from './StoryBits';
import { AiTechRow, PaperRow, RegRow, fintechFilter } from './HomeSections';
import {
  AGENCY_CHIPS,
  AI_TOPIC_LABELS,
  AI_TOPIC_ORDER,
  AGENCY_LABELS,
  MONEY_TOPIC_LABELS,
  MONEY_TOPIC_ORDER,
  STAGE_LABELS,
  STAGE_ORDER,
} from '@/lib/labels';

export type ListKind = 'money' | 'fintech' | 'regulation' | 'companies' | 'papers' | 'ai-tech';

function chipOptions(
  kind: ListKind,
  items: StoryCard[],
): { options: ChipOption<string>[]; test: (s: StoryCard, v: string) => boolean } | null {
  const count = (f: (s: StoryCard) => boolean) => items.filter(f).length;
  switch (kind) {
    case 'money':
      return {
        options: [
          { value: 'all', label: 'All', count: items.length },
          ...MONEY_TOPIC_ORDER.map((t) => ({
            value: t,
            label: MONEY_TOPIC_LABELS[t],
            count: count((s) => s.moneyTopic === t),
          })),
        ],
        test: (s, v) => s.moneyTopic === v,
      };
    case 'fintech':
      return {
        options: (
          ['all', 'payments', 'lending', 'banking', 'wealth', 'crypto', 'big-tech', 'deals'] as const
        ).map((v) => ({
          value: v,
          label: {
            all: 'All',
            payments: 'Payments',
            lending: 'Lending',
            banking: 'Banking',
            wealth: 'Wealth',
            crypto: 'Crypto',
            'big-tech': 'Big Tech',
            deals: 'Deals',
          }[v],
          count: count((s) => fintechFilter(s, v)),
        })),
        test: (s, v) => fintechFilter(s, v as Parameters<typeof fintechFilter>[1]),
      };
    case 'regulation':
      return {
        options: [
          { value: 'all', label: 'All', count: items.length },
          ...AGENCY_CHIPS.map((a) => ({
            value: a,
            label: AGENCY_LABELS[a],
            count: count((s) => s.agency === a),
          })),
        ],
        test: (s, v) => s.agency === v,
      };
    case 'papers':
      return {
        options: [
          { value: 'all', label: 'All', count: items.length },
          ...STAGE_ORDER.map((st) => ({
            value: st,
            label: STAGE_LABELS[st].paperChip,
            count: count((s) => s.stages.includes(st)),
          })),
        ],
        test: (s, v) => s.stages.includes(v as (typeof STAGE_ORDER)[number]),
      };
    case 'ai-tech':
      return {
        options: [
          { value: 'all', label: 'All', count: items.length },
          ...AI_TOPIC_ORDER.map((t) => ({
            value: t,
            label: AI_TOPIC_LABELS[t],
            count: count((s) => s.aiTopic === t),
          })),
        ],
        test: (s, v) => s.aiTopic === v,
      };
    default:
      return null;
  }
}

/** Reverse-chronological list grouped by ET date, with the section's chip filters (§5.3). */
export function NewsList({
  items,
  kind,
  pageSize = 20,
}: {
  items: StoryCard[];
  kind: ListKind;
  pageSize?: number;
}) {
  const chips = chipOptions(kind, items);
  const [value, setValue] = useState('all');
  const [shown, setShown] = useState(pageSize);
  const filtered = chips && value !== 'all' ? items.filter((s) => chips.test(s, value)) : items;
  const visible = filtered.slice(0, shown);

  const groups: { key: string; heading: string; items: StoryCard[] }[] = [];
  for (const s of visible) {
    const g = groups.at(-1);
    if (g && g.key === s.dayKey) g.items.push(s);
    else groups.push({ key: s.dayKey, heading: s.dayHeading, items: [s] });
  }

  return (
    <div>
      {chips && (
        <ChipBar
          label="Filter stories"
          options={chips.options}
          value={value}
          onChange={(v) => {
            setValue(v);
            setShown(pageSize);
          }}
        />
      )}
      {!groups.length && <p className="border-rule text-ink-3 mt-6 border-t py-8">No stories here yet.</p>}
      {groups.map((g) => (
        <section key={g.key} aria-label={g.heading} className="mt-8">
          <h2 className="border-ink text-ink-2 border-b pb-2 text-[15px] font-semibold">{g.heading}</h2>
          <ul>
            {g.items.map((s) => (
              <li key={s.slug} className="border-rule border-b py-5">
                {kind === 'regulation' ? (
                  <RegRow s={s} big />
                ) : kind === 'papers' ? (
                  <PaperRow s={s} />
                ) : kind === 'ai-tech' ? (
                  <AiTechRow s={s} big />
                ) : (
                  <>
                    <h3 className="font-serif text-[22px] leading-8">
                      <StoryLink s={s} />
                    </h3>
                    {s.dek && <p className="text-ink-2 mt-1 truncate text-[15px] leading-6">{s.dek}</p>}
                    <MerikNote note={s.note} noteBy={s.noteBy} className="mt-2" />
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <LabelRow s={s} />
                      <span className="text-meta text-ink-3">
                        {s.sourceName} · <time dateTime={s.publishedAt}>{s.time}</time>
                      </span>
                      {s.sample && <SampleChip />}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {filtered.length > shown && (
        <LoadMore onClick={() => setShown((n) => n + pageSize)} label="Load more stories" />
      )}
    </div>
  );
}
