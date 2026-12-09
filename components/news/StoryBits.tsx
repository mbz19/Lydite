/** Presentational bits shared by server and client news components (no data imports). */
import Link from 'next/link';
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

/** The inline panel a "+" opens: 2–4 sentence summary, labels, links. */
export function StoryPanel({ s }: { s: StoryCard }) {
  return (
    <div className="border-gold mt-3 mb-1 border-l-2 pl-4">
      <p className="text-ink-2 text-[15px] leading-6">{s.short}</p>
      <div className="mt-3">
        <LabelRow s={s} />
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] font-medium">
        <a
          href={s.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-gold-ink hover:underline"
        >
          Open source <span aria-hidden="true">↗</span>
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <Link href={`/news/${s.slug}`} className="text-ink hover:text-gold-ink">
          Full story
        </Link>
      </p>
    </div>
  );
}

export function StoryLink({ s, className = '' }: { s: StoryCard; className?: string }) {
  return (
    <Link href={`/news/${s.slug}`} className={`hover:text-gold-ink ${className}`}>
      {s.headline}
    </Link>
  );
}

/** AI & Tech: "↳ Why it matters for your money: …" (ink-2 italic, gold-ink arrow). */
export function WhyItMatters({ text, className = '' }: { text: string | null; className?: string }) {
  if (!text) return null;
  return (
    <p className={`text-ink-2 flex gap-1.5 text-[15px] leading-6 italic ${className}`}>
      <span aria-hidden="true" className="text-gold-ink not-italic">
        ↳
      </span>
      <span>
        <span className="font-medium">Why it matters for your money:</span> {text}
      </span>
    </p>
  );
}
