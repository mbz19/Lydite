'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { CompanyBrief, StoryCard } from '@/lib/news';
import {
  AGENCY_CHIPS,
  AI_TOPIC_LABELS,
  AI_TOPIC_ORDER,
  AGENCY_LABELS,
  MONEY_TOPIC_LABELS,
  MONEY_TOPIC_ORDER,
  REG_STATUS_LABELS,
  SEGMENT_LABELS,
  SEGMENT_ORDER,
  STAGE_LABELS,
  STAGE_ORDER,
  VENUE_LABELS,
} from '@/lib/labels';
import type { Agency, AiTopic, MethodStage, MoneyTopic, Segment } from '@/lib/schema';
import { ChipBar, LoadMore, type ChipOption } from '../ChipBar';
import { Expandable } from '../Expandable';
import { AiTag, InitialsTile, Pill, SampleChip, SectionHeader } from '../ui';
import { MerikNote, SourceLine, StoryLink, StoryPanel, WhyItMatters } from './StoryBits';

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

// ── Your Money ──────────────────────────────────────────────────────────────
export function YourMoneySection({ stories }: { stories: StoryCard[] }) {
  const [topic, setTopic] = useState<'all' | MoneyTopic>('all');
  const [shown, setShown] = useState(4);
  const filtered = topic === 'all' ? stories : stories.filter((s) => s.moneyTopic === topic);
  const [lead, ...rest] = filtered;
  const options: ChipOption<'all' | MoneyTopic>[] = [
    { value: 'all', label: 'All' },
    ...MONEY_TOPIC_ORDER.map((t) => ({ value: t, label: MONEY_TOPIC_LABELS[t] })),
  ];
  return (
    <section aria-labelledby="sec-money">
      <SectionHeader id="sec-money" title="Your Money" href="/news/money" linkLabel="All personal finance" />
      <ChipBar
        label="Filter by topic"
        options={options}
        value={topic}
        onChange={(v) => {
          setTopic(v);
          setShown(4);
        }}
      />
      {!lead ? (
        <Empty />
      ) : (
        <>
          <div className="border-rule mt-5 grid gap-8 border-t pt-6 md:grid-cols-12">
            <article className="md:border-rule md:col-span-6 md:border-r md:pr-8">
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
            </article>
            <ul className="md:col-span-6">
              {rest.slice(0, shown).map((s) => (
                <li key={s.slug} className="border-rule border-b py-4 first:pt-0 last:border-0">
                  <h3 className="font-serif text-[20px] leading-7">
                    <StoryLink s={s} />
                  </h3>
                  <p className="mt-1 flex flex-wrap items-center gap-2">
                    {s.aiInvolved && <AiTag />}
                    <Src s={s} />
                    {s.sample && <SampleChip />}
                  </p>
                  <MerikNote note={s.note} noteBy={s.noteBy} className="mt-2" />
                </li>
              ))}
            </ul>
          </div>
          {rest.length > shown && (
            <LoadMore onClick={() => setShown((n) => n + 4)} label="Load more Your Money stories" />
          )}
        </>
      )}
    </section>
  );
}

// ── Fintech ─────────────────────────────────────────────────────────────────
type FintechChip = 'all' | 'payments' | 'lending' | 'banking' | 'wealth' | 'crypto' | 'big-tech' | 'deals';
const FINTECH_CHIPS: ChipOption<FintechChip>[] = [
  { value: 'all', label: 'All' },
  { value: 'payments', label: 'Payments' },
  { value: 'lending', label: 'Lending' },
  { value: 'banking', label: 'Banking' },
  { value: 'wealth', label: 'Wealth' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'big-tech', label: 'Big Tech' },
  { value: 'deals', label: 'Deals' },
];
export function fintechFilter(s: StoryCard, chip: FintechChip): boolean {
  if (chip === 'all') return true;
  if (chip === 'deals') return Boolean(s.dealId);
  return s.segments.includes(chip as Segment);
}

export function FintechSection({
  stories,
  companies,
}: {
  stories: StoryCard[];
  companies: Record<string, CompanyBrief>;
}) {
  const [chip, setChip] = useState<FintechChip>('all');
  const [shown, setShown] = useState(6);
  const filtered = stories.filter((s) => fintechFilter(s, chip));
  return (
    <section aria-labelledby="sec-fintech">
      <SectionHeader id="sec-fintech" title="Fintech" href="/news/fintech" linkLabel="Fintech" />
      <ChipBar
        label="Filter fintech"
        options={FINTECH_CHIPS}
        value={chip}
        onChange={(v) => {
          setChip(v);
          setShown(6);
        }}
      />
      {!filtered.length ? (
        <Empty />
      ) : (
        <>
          <ul className="border-rule mt-5 grid border-t md:grid-cols-3">
            {filtered.slice(0, shown).map((s) => {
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
          {filtered.length > shown && (
            <LoadMore onClick={() => setShown((n) => n + 3)} label="Load more fintech stories" />
          )}
        </>
      )}
    </section>
  );
}

// ── Companies ───────────────────────────────────────────────────────────────
export interface CompanyColumn {
  company: CompanyBrief;
  stories: StoryCard[];
}

export function CompaniesSection({ columns }: { columns: CompanyColumn[] }) {
  const [segment, setSegment] = useState<'all' | Segment>('all');
  const [company, setCompany] = useState<string | null>(null);
  const [rows, setRows] = useState(1);

  const counts = useMemo(() => {
    const m = new Map<Segment, number>();
    columns.forEach((c) => c.company.segments.forEach((s) => m.set(s, (m.get(s) ?? 0) + 1)));
    return m;
  }, [columns]);
  const options: ChipOption<'all' | Segment>[] = [
    { value: 'all', label: 'All', count: columns.length },
    ...SEGMENT_ORDER.map((s) => ({ value: s, label: SEGMENT_LABELS[s], count: counts.get(s) ?? 0 })),
  ];
  const filtered = columns.filter(
    (c) =>
      (company ? c.company.slug === company : true) &&
      (segment === 'all' || c.company.segments.includes(segment)),
  );
  const logos = columns.slice(0, 12);

  return (
    <section aria-labelledby="sec-companies">
      <SectionHeader id="sec-companies" title="Companies" href="/directory" linkLabel="Directory" />
      <div
        className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
        role="group"
        aria-label="Filter by company"
      >
        {logos.map((c) => (
          <button
            key={c.company.slug}
            type="button"
            aria-pressed={company === c.company.slug}
            title={c.company.name}
            onClick={() => {
              setCompany((cur) => (cur === c.company.slug ? null : c.company.slug));
              setRows(1);
            }}
            className="shrink-0 rounded-[4px] aria-pressed:shadow-[0_0_0_2px_var(--gold)]"
          >
            <InitialsTile text={c.company.initials} />
            <span className="sr-only">{c.company.name}</span>
          </button>
        ))}
        <Link
          href="/directory"
          title="All companies"
          className="border-rule text-ink-2 hover:border-ink grid size-11 shrink-0 place-items-center rounded-[4px] border text-[20px]"
        >
          <span aria-hidden="true">+</span>
          <span className="sr-only">All companies in the Directory</span>
        </Link>
      </div>
      <ChipBar
        className="mt-3"
        label="Filter companies by segment"
        options={options}
        value={segment}
        onChange={(v) => {
          setSegment(v);
          setCompany(null);
          setRows(1);
        }}
      />
      {!filtered.length ? (
        <Empty>No company news in this segment yet.</Empty>
      ) : (
        <>
          <div className="border-rule mt-5 grid gap-x-10 border-t md:grid-cols-3">
            {filtered.slice(0, rows * 3).map(({ company: co, stories }) => (
              <div key={co.slug} className="pt-5 pb-2">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <InitialsTile text={co.initials} size={32} />
                  <Link href={`/directory/${co.slug}`} className="hover:text-gold-ink font-semibold">
                    {co.name}
                  </Link>
                  <span className="text-meta text-ink-3">
                    {co.segments.map((s) => SEGMENT_LABELS[s]).join(', ')}
                  </span>
                  {co.sample && <SampleChip />}
                </p>
                <ul className="mt-3">
                  {stories.slice(0, 3).map((s) => (
                    <li key={s.slug} className="py-2">
                      <Expandable
                        label={s.headline}
                        head={
                          <div className="flex gap-3">
                            <time
                              dateTime={s.publishedAt}
                              className="tnum text-ink-3 w-12 shrink-0 font-mono text-[13px] leading-[22px]"
                            >
                              {s.date}
                            </time>
                            <span className="min-w-0">
                              <StoryLink s={s} className="text-table font-medium" />
                              <span className="text-meta text-ink-3 block">{s.sourceName}</span>
                            </span>
                          </div>
                        }
                        panel={
                          <div className="pl-15">
                            <StoryPanel s={s} />
                          </div>
                        }
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {filtered.length > rows * 3 && (
            <LoadMore onClick={() => setRows((r) => r + 1)} label="Load more companies" />
          )}
        </>
      )}
    </section>
  );
}

// ── Regulation ──────────────────────────────────────────────────────────────
export function RegulationSection({ stories }: { stories: StoryCard[] }) {
  const [agency, setAgency] = useState<'all' | Agency>('all');
  const [shown, setShown] = useState(4);
  const filtered = agency === 'all' ? stories : stories.filter((s) => s.agency === agency);
  const options: ChipOption<'all' | Agency>[] = [
    { value: 'all', label: 'All' },
    ...AGENCY_CHIPS.map((a) => ({ value: a, label: AGENCY_LABELS[a] })),
  ];
  return (
    <section aria-labelledby="sec-regulation">
      <SectionHeader
        id="sec-regulation"
        title="Regulation"
        href="/news/regulation"
        linkLabel="All regulation"
      />
      <ChipBar
        label="Filter by agency"
        options={options}
        value={agency}
        onChange={(v) => {
          setAgency(v);
          setShown(4);
        }}
      />
      {!filtered.length ? (
        <Empty>No stories from this regulator yet.</Empty>
      ) : (
        <>
          <ul className="border-rule mt-5 grid gap-x-10 border-t md:grid-cols-2">
            {filtered.slice(0, shown).map((s) => (
              <li key={s.slug} className="border-rule border-b py-5">
                <RegRow s={s} />
              </li>
            ))}
          </ul>
          {filtered.length > shown && (
            <LoadMore onClick={() => setShown((n) => n + 4)} label="Load more regulation stories" />
          )}
        </>
      )}
    </section>
  );
}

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
export function PapersSection({ stories }: { stories: StoryCard[] }) {
  const [stage, setStage] = useState<'all' | MethodStage>('all');
  const [shown, setShown] = useState(6);
  const filtered = stage === 'all' ? stories : stories.filter((s) => s.stages.includes(stage));
  const options: ChipOption<'all' | MethodStage>[] = [
    { value: 'all', label: 'All', count: stories.length },
    ...STAGE_ORDER.map((st) => ({
      value: st,
      label: STAGE_LABELS[st].paperChip,
      count: stories.filter((s) => s.stages.includes(st)).length,
    })),
  ];
  return (
    <section aria-labelledby="sec-papers">
      <SectionHeader id="sec-papers" title="Papers" href="/news/papers" linkLabel="Papers" />
      <ChipBar
        label="Filter papers"
        options={options}
        value={stage}
        onChange={(v) => {
          setStage(v);
          setShown(6);
        }}
      />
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

// ── AI & Tech ───────────────────────────────────────────────────────────────
export function AiTechSection({ stories }: { stories: StoryCard[] }) {
  const [topic, setTopic] = useState<'all' | AiTopic>('all');
  const [shown, setShown] = useState(6);
  const filtered = topic === 'all' ? stories : stories.filter((s) => s.aiTopic === topic);
  const options: ChipOption<'all' | AiTopic>[] = [
    { value: 'all', label: 'All' },
    ...AI_TOPIC_ORDER.map((t) => ({ value: t, label: AI_TOPIC_LABELS[t] })),
  ];
  return (
    <section aria-labelledby="sec-ai-tech">
      <SectionHeader id="sec-ai-tech" title="AI & Tech" href="/news/ai-tech" linkLabel="AI & Tech" />
      <ChipBar
        label="Filter AI and tech stories"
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
                <AiTechRow s={s} />
              </li>
            ))}
          </ul>
          {filtered.length > shown && (
            <LoadMore onClick={() => setShown((n) => n + 4)} label="Load more AI and tech stories" />
          )}
        </>
      )}
    </section>
  );
}

/** Headline, one-line dek, the "why it matters" line, then source · time. */
export function AiTechRow({ s, big = false }: { s: StoryCard; big?: boolean }) {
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
