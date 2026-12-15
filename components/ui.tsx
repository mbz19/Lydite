/**
 * Small presentational primitives. No data imports here, so both server and client components can use them.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CLAIM_LABELS, SECTION_LABELS, SOURCE_LABELS, topicLabel } from '@/lib/labels';
import type { ClaimLabel, NewsSection, SourceLabel } from '@/lib/schema';

export function SampleChip({ className = '' }: { className?: string }) {
  return (
    <span
      data-pagefind-ignore=""
      title="Placeholder content for layout. Not real reporting."
      className={`border-ink-3 text-ink-3 inline-flex h-[18px] items-center rounded-[3px] border px-1.5 align-middle font-mono text-[10px] leading-none font-medium tracking-[0.06em] ${className}`}
    >
      SAMPLE
    </span>
  );
}

export function SectionTag({ section }: { section: NewsSection }) {
  return (
    <span className="text-gold-ink text-[11px] leading-4 font-semibold tracking-[0.08em] uppercase">
      {SECTION_LABELS[section]}
    </span>
  );
}

export function AiTag() {
  return (
    <span
      title="AI is involved in this story"
      className="border-gold-ink text-gold-ink inline-flex h-[18px] items-center rounded-[3px] border px-1 text-[10px] leading-none font-semibold tracking-[0.06em]"
    >
      AI
    </span>
  );
}

export function Pill({
  children,
  tone = 'default',
  title,
}: {
  children: ReactNode;
  tone?: 'default' | 'gold' | 'rust';
  title?: string;
}) {
  const tones = {
    default: 'border-rule text-ink-2',
    gold: 'border-gold-ink/50 text-gold-ink',
    rust: 'border-rust/50 text-rust',
  } as const;
  return (
    <span
      title={title}
      className={`inline-flex h-6 items-center rounded-[4px] border px-2 text-[12px] leading-none font-medium whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function SourceLabelPill({ label }: { label: SourceLabel }) {
  return <Pill title="Source label">{SOURCE_LABELS[label]}</Pill>;
}
export function ClaimLabelPill({ label }: { label: ClaimLabel }) {
  return (
    <Pill title="Claim strength" tone={label === 'unverified' ? 'rust' : 'default'}>
      {CLAIM_LABELS[label]}
    </Pill>
  );
}
export function PartlyVerifiedPill({ detail }: { detail?: string }) {
  return (
    <Pill tone="gold" title={detail ? `Couldn't confirm: ${detail}` : 'One detail could not be confirmed'}>
      Partly verified
    </Pill>
  );
}

export function TopicTag({ id }: { id: string }) {
  return (
    <Link
      href={`/topics/${id}`}
      className="border-rule text-ink-2 hover:border-gold-ink hover:text-gold-ink inline-flex h-7 items-center rounded-[4px] border px-2.5 text-[13px]"
    >
      {topicLabel(id)}
    </Link>
  );
}

/** Square initials tile in Newsreader on --wash. Never real logos in the base layer. */
export function InitialsTile({
  text,
  size = 44,
  className = '',
}: {
  text: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      className={`border-rule bg-wash text-ink inline-grid shrink-0 place-items-center rounded-[4px] border font-serif leading-none font-medium ${className}`}
    >
      {text}
    </span>
  );
}

/** Round initials avatar (On X). Never real profile photos. */
export function InitialsAvatar({ text, size = 36 }: { text: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      className="border-rule bg-wash inline-grid shrink-0 place-items-center rounded-full border font-serif leading-none font-medium"
    >
      {text}
    </span>
  );
}

export function SourceIcon({ name }: { name: string }) {
  const letter =
    name
      .replace(/^the\s+/i, '')
      .trim()[0]
      ?.toUpperCase() ?? '?';
  return (
    <span
      aria-hidden="true"
      className="border-rule bg-wash inline-grid size-5 shrink-0 place-items-center rounded-[3px] border font-serif text-[11px] leading-none"
    >
      {letter}
    </span>
  );
}

export function Meta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`text-meta text-ink-3 ${className}`}>{children}</p>;
}

export function SectionHeader({
  title,
  href,
  linkLabel,
  id,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  id?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="font-serif text-[36px] leading-[44px] font-medium">
        {title}
      </h2>
      {href && (
        <Link href={href} className="text-gold-ink shrink-0 text-[15px] font-medium hover:underline">
          {linkLabel} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="pt-12 pb-8 md:pt-16">
      <h1 className="md:text-page font-serif text-[44px] leading-[50px] font-medium tracking-[-0.01em]">
        {children}
      </h1>
      {sub && <div className="text-ink-2 mt-3 max-w-2xl text-[18px] leading-7">{sub}</div>}
    </div>
  );
}

export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-[1248px] px-6 ${className}`}>{children}</div>;
}

export function DraftChip() {
  return (
    <span className="bg-rust text-paper inline-flex h-[18px] items-center rounded-[3px] px-1.5 font-mono text-[10px] leading-none font-medium tracking-[0.06em]">
      DRAFT
    </span>
  );
}
