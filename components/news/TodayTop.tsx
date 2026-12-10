import type { StoryCard, TodayData } from '@/lib/news';
import { Expandable } from '../Expandable';
import { AiTag, SampleChip, SectionTag } from '../ui';
import { LabelRow, MerikNote, SourceAnchor, StoryLink, StoryPanel } from './StoryBits';

/** One meta line: section tag · [AI] · source · Dec 8, 1:30 PM · SAMPLE. */
function MetaLine({ s, section = true, ai = true }: { s: StoryCard; section?: boolean; ai?: boolean }) {
  return (
    <p className="text-meta text-ink-3 flex flex-wrap items-center gap-x-2 gap-y-1">
      {section && <SectionTag section={s.section} />}
      {ai && s.aiInvolved && <AiTag />}
      <span>
        {s.sourceName} ·{' '}
        <time dateTime={s.publishedAt}>
          {s.date}, {s.time}
        </time>
      </span>
      {s.sample && <SampleChip />}
    </p>
  );
}

export function TodayTop({ today }: { today: TodayData }) {
  const [lead, ...others] = today.top;
  return (
    <section aria-labelledby="today-heading">
      <div className="border-rule flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b pt-8 pb-4">
        <h1 id="today-heading" className="text-ink-2 text-[22px] leading-8 font-semibold">
          {today.heading}
        </h1>
        <p className="text-meta text-ink-3">
          Updated <time dateTime={today.latestIso}>{today.updated}</time> ET
        </p>
      </div>

      <div className="grid gap-y-8 pt-6 pb-10 md:grid-cols-12 md:gap-x-8">
        {lead && (
          <article className="md:border-rule md:col-span-6 md:border-r md:pr-8">
            <p className="text-ink-3 flex items-baseline gap-2.5 text-[14px]">
              <span className="font-serif text-[18px] leading-none">1</span>
              <span>Today&rsquo;s Top Story</span>
              <SectionTag section={lead.section} />
            </p>
            <h2 className="mt-2 font-serif text-[28px] leading-9 font-medium">
              <StoryLink s={lead} />
            </h2>
            {lead.dek && <p className="text-ink-2 mt-3 text-[17px] leading-7">{lead.dek}</p>}
            <MerikNote note={lead.note} noteBy={lead.noteBy} className="mt-4" />
            <div className="mt-4">
              <LabelRow s={lead} />
            </div>
            <div className="mt-2">
              <MetaLine s={lead} section={false} ai={false} />
            </div>
            {lead.external && (
              <p className="mt-5">
                <SourceAnchor
                  href={lead.sourceUrl}
                  sourceName={lead.sourceName}
                  className="border-ink text-ink hover:bg-wash inline-flex h-10 items-center rounded-[4px] border px-4 text-[15px] font-semibold"
                >
                  Read at {lead.sourceName}
                </SourceAnchor>
              </p>
            )}
          </article>
        )}

        <ol className="md:col-span-6" start={2}>
          {others.map((s, i) => (
            <li key={s.slug} className="border-rule border-b py-4 first:pt-0 last:border-0">
              <Expandable
                label={s.headline}
                head={
                  <div className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="text-ink-3 w-4 shrink-0 font-serif text-[18px] leading-7"
                    >
                      {i + 2}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-serif text-[20px] leading-7">
                        <StoryLink s={s} />
                      </h3>
                      <div className="mt-1">
                        <MetaLine s={s} />
                      </div>
                      <MerikNote note={s.note} noteBy={s.noteBy} className="mt-2" />
                    </div>
                  </div>
                }
                panel={
                  <div className="pt-2 pl-7">
                    <StoryPanel s={s} showNote={false} />
                  </div>
                }
              />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
