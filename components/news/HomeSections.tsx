'use client';

import { useState } from 'react';
import type { CompanyBrief, StoryCard } from '@/lib/news';
import {
  AGENCY_LABELS,
  AI_TOPIC_LABELS,
  AI_TOPIC_ORDER,
  PF_TOPIC_IDS,
  REG_STATUS_LABELS,
  SECTION_LABELS,
  VENUE_LABELS,
} from '@/lib/labels';
import type { AiTopic } from '@/lib/schema';
import { PF_GROUP_LABELS, inPfGroup, type PfGroup } from '@/lib/personalFinance';
import { ChipBar, LoadMore, type ChipOption } from '../ChipBar';
import { AiTag, InitialsTile, Pill, SampleChip, SectionHeader } from '../ui';
import { MerikNote, SourceLine, StoryLink, WhyItMatters } from './StoryBits';

const Empty = ({ children = 'No stories here yet.' }: { children?: string }) => (
  <p className="border-rule text-ink-3 border-t py-8">{children}</p>
);

function Src({ s, time = true }: { s: StoryCard; time?: boolean }) {
  return (
    <span className="text-meta text-ink-3">
      {s.sourceName} · <time dateTime={s.publishedAt}>{time ? `${s.date}, ${s.time}` : s.date}</time>
    </span>
  );
}

// ── Personal Finance ────────────────────────────────────────────────────────
type PfTab = 'all' | PfGroup;
/**
 * The second desk on the home page: Your Money, Credit, Fintech and Regulation, capped at `limit` stories
 * (siteConfig.home.personalFinanceBlock) so it never outweighs the AI-infrastructure blocks. Each chip matches its
 * Personal Finance page (lib/personalFinance.ts). Regulation rows keep their status pill.
 */
export function PersonalFinanceSection({ stories, limit }: { stories: StoryCard[]; limit: number }) {
  const [tab, setTab] = useState<PfTab>('all');
  const filtered = (tab === 'all' ? stories : stories.filter((s) => inPfGroup(s, tab))).slice(0, limit);
  const [lead, ...rest] = filtered;
  const options: ChipOption<PfTab>[] = [
    { value: 'all', label: 'All' },
    ...(['money', 'credit', 'fintech', 'regulation'] as const).map((g) => ({
      value: g,
      label: PF_GROUP_LABELS[g],
    })),
  ];
  return (
    <section aria-labelledby="sec-pf">
      <SectionHeader
        id="sec-pf"
        title="Personal Finance"
        href="/personal-finance"
        linkLabel="All personal finance"
      />
      <ChipBar label="Filter personal finance stories" options={options} value={tab} onChange={setTab} />
      {!lead ? (
        <Empty />
      ) : (
        <div className="border-rule mt-5 grid gap-8 border-t pt-6 md:grid-cols-12">
          <article className="md:border-rule md:col-span-6 md:border-r md:pr-8">
            {lead.section === 'regulation' ? (
              <RegRow s={lead} big />
            ) : (
              <>
                <h3 className="font-serif text-[28px] leading-9 font-medium">
                  <StoryLink s={lead} />
                </h3>
                {lead.dek && <p className="text-ink-2 mt-3 line-clamp-2 text-[17px] leading-7">{lead.dek}</p>}
                <MerikNote note={lead.note} noteBy={lead.noteBy} className="mt-3" />
                <p className="mt-4 flex flex-wrap items-center gap-2">
                  {lead.aiInvolved && <AiTag />}
                  <Src s={lead} />
                  {lead.sample && <SampleChip />}
                </p>
              </>
            )}
          </article>
          <ul className="md:col-span-6">
            {rest.map((s) => (
              <li key={s.slug} className="border-rule border-b py-4 first:pt-0 last:border-0">
                {s.section === 'regulation' ? (
                  <RegRow s={s} />
                ) : (
                  <>
                    <h3 className="font-serif text-[20px] leading-7">
                      <StoryLink s={s} />
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-2">
                      {s.aiInvolved && <AiTag />}
                      <Src s={s} />
                      {s.sample && <SampleChip />}
                    </p>
                    <MerikNote note={s.note} noteBy={s.noteBy} className="mt-2" />
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ── Models & Labs ───────────────────────────────────────────────────────────
/** 3-column grid (the former Fintech layout); no chips: Models & Labs has no topic field. */
export function ModelsSection({
  stories,
  companies,
}: {
  stories: StoryCard[];
  companies: Record<string, CompanyBrief>;
}) {
  const [shown, setShown] = useState(6);
  return (
    <section aria-labelledby="sec-models">
      <SectionHeader id="sec-models" title="Models & Labs" href="/news/models" linkLabel="Models & Labs" />
      {!stories.length ? (
        <Empty />
      ) : (
        <>
          <ul className="border-rule mt-5 grid border-t md:grid-cols-3">
            {stories.slice(0, shown).map((s) => {
              const co = s.companies.map((c) => companies[c]).find(Boolean);
              return (
                <li
                  key={s.slug}
                  className="border-rule flex gap-3 border-b py-5 md:px-5 md:[&:not(:nth-child(3n))]:border-r md:[&:nth-child(3n)]:pr-0 md:[&:nth-child(3n+1)]:pl-0"
                >
                  <InitialsTile text={co?.initials ?? s.sourceName.slice(0, 2).toUpperCase()} size={36} />
                  <div className="min-w-0">
                    <h3 className="font-serif text-[20px] leading-7">
                      <StoryLink s={s} />
                    </h3>
                    {s.dek && <p className="text-ink-2 mt-1 truncate text-[15px]">{s.dek}</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-2">
                      <Src s={s} />
                      {s.sample && <SampleChip />}
                    </p>
                    <MerikNote note={s.note} noteBy={s.noteBy} className="mt-2" />
                  </div>
                </li>
              );
            })}
          </ul>
          {stories.length > shown && (
            <LoadMore onClick={() => setShown((n) => n + 3)} label="Load more Models & Labs stories" />
          )}
        </>
      )}
    </section>
  );
}

// ── Regulation ──────────────────────────────────────────────────────────────
export function RegRow({ s, big = false }: { s: StoryCard; big?: boolean }) {
  return (
    <>
      <p className="text-meta text-ink-3 flex flex-wrap items-center gap-2">
        {s.regStatus && (
          <Pill tone={s.regStatus === 'enforcement' ? 'rust' : 'gold'}>{REG_STATUS_LABELS[s.regStatus]}</Pill>
        )}
        <span>
          {s.agency === 'state' ? s.agencyName : s.agency ? AGENCY_LABELS[s.agency] : s.sourceName} ·{' '}
          <time dateTime={s.publishedAt}>{s.date}</time>
        </span>
        {s.sample && <SampleChip />}
      </p>
      <h3 className={`mt-2 font-serif ${big ? 'text-[22px] leading-8' : 'text-[20px] leading-7'}`}>
        <StoryLink s={s} />
      </h3>
      {s.dek && (
        <p className={`text-ink-2 mt-1 text-[15px] leading-6 ${big ? 'truncate' : 'line-clamp-2'}`}>
          {s.dek}
        </p>
      )}
      <MerikNote note={s.note} noteBy={s.noteBy} className="mt-2" />
    </>
  );
}

// ── Papers ──────────────────────────────────────────────────────────────────
export type PaperTab = 'all' | 'infra' | 'pf';
const INFRA_TOPICS = new Set<string>(AI_TOPIC_ORDER);
const PF_TOPICS = new Set<string>(PF_TOPIC_IDS);
/** Which desk a paper's topics place it under (a paper can match both). Papers with no topics appear under All. */
export const paperIn = (s: StoryCard, tab: PaperTab) =>
  tab === 'all' || s.topics.some((t) => (tab === 'infra' ? INFRA_TOPICS : PF_TOPICS).has(t));

export function PapersSection({ stories }: { stories: StoryCard[] }) {
  const [tab, setTab] = useState<PaperTab>('all');
  const [shown, setShown] = useState(6);
  const filtered = stories.filter((s) => paperIn(s, tab));
  // Chips with no papers are hidden; with only All left, so is the bar.
  const options: ChipOption<PaperTab>[] = (
    [
      { value: 'all', label: 'All' },
      { value: 'infra', label: SECTION_LABELS.infra },
      { value: 'pf', label: 'Personal Finance' },
    ] as ChipOption<PaperTab>[]
  )
    .map((o) => ({ ...o, count: stories.filter((s) => paperIn(s, o.value)).length }))
    .filter((o) => o.value === 'all' || o.count > 0);
  return (
    <section aria-labelledby="sec-papers">
      <SectionHeader id="sec-papers" title="Papers" href="/news/papers" linkLabel="Papers" />
      {options.length > 1 && (
        <ChipBar
          label="Filter papers"
          options={options}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setShown(6);
          }}
        />
      )}
      {!filtered.length ? (
        <Empty>No papers here yet.</Empty>
      ) : (
        <>
          <ul className="border-rule mt-5 grid gap-x-10 border-t md:grid-cols-2">
            {filtered.slice(0, shown).map((s) => (
              <li key={s.slug} className="border-rule border-b py-5">
                <PaperRow s={s} />
              </li>
            ))}
          </ul>
          {filtered.length > shown && (
            <LoadMore onClick={() => setShown((n) => n + 4)} label="Load more papers" />
          )}
        </>
      )}
    </section>
  );
}

// ── AI Infrastructure ───────────────────────────────────────────────────────
export function InfraSection({ stories }: { stories: StoryCard[] }) {
  const [topic, setTopic] = useState<'all' | AiTopic>('all');
  const [shown, setShown] = useState(6);
  const filtered = topic === 'all' ? stories : stories.filter((s) => s.aiTopic === topic);
  const options: ChipOption<'all' | AiTopic>[] = [
    { value: 'all', label: 'All' },
    ...AI_TOPIC_ORDER.map((t) => ({ value: t, label: AI_TOPIC_LABELS[t] })),
  ];
  return (
    <section aria-labelledby="sec-infra">
      <SectionHeader
        id="sec-infra"
        title="AI Infrastructure"
        href="/news/infrastructure"
        linkLabel="AI Infrastructure"
      />
      <ChipBar
        label="Filter AI infrastructure stories"
        options={options}
        value={topic}
        onChange={(v) => {
          setTopic(v);
          setShown(6);
        }}
      />
      {!filtered.length ? (
        <Empty />
      ) : (
        <>
          <ul className="border-rule mt-5 grid gap-x-10 border-t md:grid-cols-2">
            {filtered.slice(0, shown).map((s) => (
              <li key={s.slug} className="border-rule border-b py-5">
                <InfraRow s={s} />
              </li>
            ))}
          </ul>
          {filtered.length > shown && (
            <LoadMore onClick={() => setShown((n) => n + 4)} label="Load more AI infrastructure stories" />
          )}
        </>
      )}
    </section>
  );
}

/** Headline, one-line dek, the "why it matters" line, then source · time. */
export function InfraRow({ s, big = false }: { s: StoryCard; big?: boolean }) {
  return (
    <div>
      <h3 className={`font-serif ${big ? 'text-[22px] leading-8' : 'text-[20px] leading-7'}`}>
        <StoryLink s={s} />
      </h3>
      {s.dek && <p className="text-ink-2 mt-1 truncate text-[15px] leading-6">{s.dek}</p>}
      <WhyItMatters s={s} className="mt-1.5" />
      <div className="mt-2">
        <SourceLine s={s} showTime={big} />
      </div>
    </div>
  );
}

export function PaperRow({ s }: { s: StoryCard }) {
  return (
    <div className="flex gap-3">
      {s.venue && (
        <span className="border-gold-ink/60 text-gold-ink mt-1 inline-flex h-5 shrink-0 items-center rounded-[3px] border px-1.5 font-serif text-[12px] leading-none">
          {VENUE_LABELS[s.venue]}
        </span>
      )}
      <div className="min-w-0">
        <h3 className="font-serif text-[18px] leading-[26px]">
          <StoryLink s={s} />
        </h3>
        {s.dek && <p className="text-ink-2 mt-1 line-clamp-2 text-[15px] leading-6">{s.dek}</p>}
        <MerikNote note={s.note} noteBy={s.noteBy} className="mt-2" />
        <p className="text-meta text-ink-3 mt-1 flex flex-wrap items-center gap-2">
          <span>
            {s.authorsLine ?? s.sourceName} · <time dateTime={s.publishedAt}>{s.date}</time>
          </span>
          {s.sample && <SampleChip />}
        </p>
      </div>
    </div>
  );
}
