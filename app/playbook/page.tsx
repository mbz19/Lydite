import type { Metadata } from 'next';
import Link from 'next/link';
import { PlaybookHeader, StatusDot } from '@/components/playbook/PlaybookHeader';
import { Container, SampleChip } from '@/components/ui';
import { METHOD_STATUS_LABELS, STAGE_LABELS } from '@/lib/labels';
import { latestMethodStories, methodsByStage } from '@/lib/playbook';

export const metadata: Metadata = {
  title: 'Playbook · Methods',
  description:
    'How AI is used in consumer finance, in five stages: scoring credit, watching for fraud, advising, moving money and proving it is fair.',
};

export default function PlaybookMethodsPage() {
  const latest = latestMethodStories(3);
  const stages = methodsByStage();
  return (
    <Container>
      <PlaybookHeader active="methods" />

      {latest.length > 0 && (
        <section aria-labelledby="latest" className="mb-20">
          <h2 id="latest" className="mb-6 font-serif text-[36px] leading-[44px] font-medium">
            Latest
          </h2>
          <ul className="grid gap-8 md:grid-cols-3">
            {latest.map((s) => (
              <li key={s.slug} className="border-ink border-t pt-4">
                <p className="text-meta text-ink-3">
                  <time dateTime={s.publishedAt}>{s.date}</time> ·{' '}
                  <Link
                    href={`/playbook/methods/${s.methodSlug}`}
                    className="text-gold-ink font-semibold hover:underline"
                  >
                    {s.methodName}
                  </Link>
                </p>
                <h3 className="mt-1.5 font-serif text-[22px] leading-[30px]">
                  <Link href={`/news/${s.slug}`} className="hover:text-gold-ink">
                    {s.headline}
                  </Link>
                </h3>
                <p className="text-meta text-ink-3 mt-2 flex flex-wrap items-center gap-2">
                  {s.authorsLine ?? s.sourceName}
                  {s.sample && <SampleChip />}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="methods">
        <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-baseline md:justify-between">
          <h2 id="methods" className="font-serif text-[36px] leading-[44px] font-medium">
            Methods
          </h2>
          <ul aria-label="Legend" className="text-ink-2 flex gap-5 text-[15px]">
            {(['standard', 'emerging', 'debated'] as const).map((s) => (
              <li key={s} className="flex items-center gap-2">
                <StatusDot status={s} />
                {METHOD_STATUS_LABELS[s]}
              </li>
            ))}
          </ul>
        </div>

        {/* Horizontal timeline on desktop; stacked on mobile with a vertical line. */}
        <ol className="border-ink relative grid gap-10 border-l pl-6 md:grid-cols-5 md:gap-8 md:border-t-2 md:border-l-0 md:pt-8 md:pl-0">
          {stages.map(({ stage, methods }) => (
            <li key={stage} className="relative">
              <span
                aria-hidden="true"
                className="bg-ink absolute top-2 -left-[31px] size-3 rounded-full md:-top-[39px] md:left-0 md:size-3.5"
              />
              <h3 className="font-serif text-[24px] leading-[30px] font-medium">
                {STAGE_LABELS[stage].title}
              </h3>
              <p className="text-meta text-ink-3 mt-1">{STAGE_LABELS[stage].blurb}</p>
              <ul className="mt-4">
                {methods.map((m) => (
                  <li key={m.slug} className="border-rule border-b last:border-b-0">
                    <Link
                      href={`/playbook/methods/${m.slug}`}
                      className="group hover:text-gold-ink flex items-center gap-2.5 py-2.5 text-[16px] leading-6"
                    >
                      <StatusDot status={m.status} />
                      <span className="flex-1">{m.name}</span>
                      <span className="sr-only">({METHOD_STATUS_LABELS[m.status]})</span>
                      <span aria-hidden="true" className="text-ink-3 group-hover:text-gold-ink">
                        ›
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </Container>
  );
}
