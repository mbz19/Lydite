'use client';

import { useState } from 'react';
import type { StoryCard } from '@/lib/news';
import { ChipBar, LoadMore, type ChipOption } from '../ChipBar';
import { SampleChip } from '../ui';
import { LabelRow, MerikNote, StoryLink } from './StoryBits';
import { InfraRow, PaperRow, RegRow, paperIn, type PaperTab } from './HomeSections';
import {
  AGENCY_CHIPS,
  AI_TOPIC_LABELS,
  AI_TOPIC_ORDER,
  AGENCY_LABELS,
  MONEY_TOPIC_LABELS,
  MONEY_TOPIC_ORDER,
  SECTION_LABELS,
} from '@/lib/labels';
import { CREDIT_TOPICS } from '@/lib/personalFinance';
import { TOPICS } from '@/content/topics';

export type ListKind = 'infra' | 'models' | 'papers' | 'money' | 'regulation' | 'credit' | 'fintech';

/** Fintech page chips: the fintech-era topics, in this order; empty chips are hidden. */
const FINTECH_CHIP_TOPICS = [
  'funding',
  'payments',
  'lending',
  'banking',
  'crypto',
  'insurtech',
  'open-banking',
];
const TOPIC_LABEL = new Map<string, string>(TOPICS.map((t) => [t.id, t.label]));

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
    case 'credit':
      return {
        options: [
          { value: 'all', label: 'All', count: items.length },
          ...CREDIT_TOPICS.map((t) => ({
            value: t,
            label: MONEY_TOPIC_LABELS[t],
            count: count((s) => s.moneyTopic === t),
          })),
        ],
        test: (s, v) => s.moneyTopic === v,
      };
    case 'fintech':
      return {
        options: [
          { value: 'all', label: 'All', count: items.length },
          ...FINTECH_CHIP_TOPICS.map((t) => ({
            value: t,
            label: TOPIC_LABEL.get(t) ?? t,
            count: count((s) => s.topics.includes(t as never)),
          })).filter((o) => o.count > 0),
        ],
        test: (s, v) => s.topics.includes(v as never),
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
      // Same desk chips as the home Papers block; empty chips are hidden.
      return {
        options: (
          [
            { value: 'all', label: 'All' },
            { value: 'infra', label: SECTION_LABELS.infra },
            { value: 'pf', label: 'Personal Finance' },
          ] as ChipOption<PaperTab>[]
        )
          .map((o) => ({ ...o, count: count((s) => paperIn(s, o.value)) }))
          .filter((o) => o.value === 'all' || o.count > 0),
        test: (s, v) => paperIn(s, v as PaperTab),
      };
    case 'infra':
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
      {chips && chips.options.length > 1 && (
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
                ) : kind === 'infra' || kind === 'models' ? (
                  <InfraRow s={s} big />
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
