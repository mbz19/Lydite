/** Presentational bits shared by server and client news components (no data imports). */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { StoryCard } from '@/lib/news';
import { AiTag, ClaimLabelPill, PartlyVerifiedPill, SampleChip, SourceIcon, SourceLabelPill } from '../ui';

export function SourceLine({
  s,
  showTime = false,
  icon = true,
}: {
  s: StoryCard;
  showTime?: boolean;
  icon?: boolean;
}) {
  return (
    <p className="text-meta text-ink-3 flex flex-wrap items-center gap-x-2 gap-y-1">
      {icon && <SourceIcon name={s.sourceName} />}
      <span>
        {s.sourceName} · <time dateTime={s.publishedAt}>{showTime ? s.time : s.date}</time>
      </span>
      {s.sample && <SampleChip />}
    </p>
  );
}

/** Source label always; claim label only when the story has claims (AI mode or a sample). */
export function LabelRow({ s }: { s: StoryCard }) {
  return (
    <div data-pagefind-ignore="" className="flex flex-wrap items-center gap-1.5">
      <SourceLabelPill label={s.sourceLabel} />
      {s.claimLabel && <ClaimLabelPill label={s.claimLabel} />}
      {s.partlyVerified && <PartlyVerifiedPill />}
      {s.aiInvolved && <AiTag />}
    </div>
  );
}

/** A link to the publisher, in a new tab, with a small "↗" (and the source name for screen readers). */
export function SourceAnchor({
  href,
  sourceName,
  className = '',
  children,
}: {
  href: string;
  sourceName: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener" className={className}>
      {children}
      <span aria-hidden="true" className="ml-1 font-sans text-[0.7em] font-normal">
        ↗
      </span>
      <span className="sr-only"> (at {sourceName}, opens in a new tab)</span>
    </a>
  );
}

type Linkable = Pick<StoryCard, 'headline' | 'href' | 'external' | 'sourceName'>;

/**
 * A story headline. Headline mode: straight to the source (new tab, ↗). AI mode: the story page.
 * Every place that renders one shows the source name next to it.
 */
export function StoryLink({ s, className = '' }: { s: Linkable; className?: string }) {
  if (s.external)
    return (
      <SourceAnchor href={s.href} sourceName={s.sourceName} className={`hover:text-gold-ink ${className}`}>
        {s.headline}
      </SourceAnchor>
    );
  return (
    <Link href={s.href} className={`hover:text-gold-ink ${className}`}>
      {s.headline}
    </Link>
  );
}

/**
 * Merik's note: a gold-ink "{noteBy}:" label, then the note in Newsreader italic 16/24 ink-2, behind a
 * 2px gold rule, so it never reads as the publisher's text.
 */
export function MerikNote({
  note,
  noteBy,
  className = '',
}: {
  note: string | null;
  noteBy: string | null;
  className?: string;
}) {
  if (!note) return null;
  return (
    <p className={`border-gold border-l-2 pl-3 ${className}`}>
      <span className="text-gold-ink mr-1.5 text-[13px] font-semibold tracking-[0.02em]">
        {noteBy ?? 'Merik'}:
      </span>
      <span className="font-note text-ink-2 text-[16px] leading-6 italic">{note}</span>
    </p>
  );
}

/** "Also covered by: A, B" (links out). */
export function AlsoCoveredBy({
  items,
  className = '',
}: {
  items: { name: string; url: string }[];
  className?: string;
}) {
  if (!items.length) return null;
  return (
    <p className={`text-ink-2 text-[15px] ${className}`}>
      <span className="text-ink font-medium">Also covered by: </span>
      {items.map((a, i) => (
        <span key={a.url}>
          {i > 0 && ', '}
          <a
            href={a.url}
            target="_blank"
            rel="noopener"
            className="decoration-rule hover:text-gold-ink underline underline-offset-2"
          >
            {a.name}
          </a>
        </span>
      ))}
    </p>
  );
}

/**
 * The inline panel a "+" opens. Headline mode: excerpt, labels, Merik's note, "Also covered by".
 * AI mode: a 2–4 sentence summary in place of the excerpt.
 */
export function StoryPanel({ s, showNote = true }: { s: StoryCard; showNote?: boolean }) {
  return (
    <div className="border-gold mt-3 mb-1 border-l-2 pl-4">
      {s.short && <p className="text-ink-2 mb-3 text-[15px] leading-6">{s.short}</p>}
      <LabelRow s={s} />
      {showNote && <MerikNote note={s.note} noteBy={s.noteBy} className="mt-3" />}
      <AlsoCoveredBy items={s.alsoCoveredBy} className="mt-3" />
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] font-medium">
        <SourceAnchor href={s.sourceUrl} sourceName={s.sourceName} className="text-gold-ink hover:underline">
          Read at {s.sourceName}
        </SourceAnchor>
        {s.hasPage && (
          <Link href={`/news/${s.slug}`} className="text-ink hover:text-gold-ink">
            {s.external ? 'Story page' : 'Full story'}
          </Link>
        )}
      </p>
    </div>
  );
}

/**
 * AI & Tech "↳ Why it matters for your money" slot: Merik's note when present (rendered as his note),
 * else the AI-written line (AI mode and AI-shaped samples). Omitted when neither exists.
 */
export function WhyItMatters({ s, className = '' }: { s: StoryCard; className?: string }) {
  if (s.note)
    return (
      <div className={className}>
        <p className="text-ink-2 flex gap-1.5 text-[15px] leading-6 italic">
          <span aria-hidden="true" className="text-gold-ink not-italic">
            ↳
          </span>
          <span className="font-medium">Why it matters for your money:</span>
        </p>
        <MerikNote note={s.note} noteBy={s.noteBy} className="mt-1 ml-[18px]" />
      </div>
    );
  if (!s.whyItMatters) return null;
  return (
    <p className={`text-ink-2 flex gap-1.5 text-[15px] leading-6 italic ${className}`}>
      <span aria-hidden="true" className="text-gold-ink not-italic">
        ↳
      </span>
      <span>
        <span className="font-medium">Why it matters for your money:</span> {s.whyItMatters}
      </span>
    </p>
  );
}
