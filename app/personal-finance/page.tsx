import type { Metadata } from 'next';
import Link from 'next/link';
import { RegRow } from '@/components/news/HomeSections';
import { StoryLink } from '@/components/news/StoryBits';
import { Container, PageTitle, SampleChip } from '@/components/ui';
import { storiesNewestFirst, toCard, type StoryCard } from '@/lib/news';
import { PF_GROUP_LABELS, PF_GROUP_PATHS, pfGroupOf, type PfGroup } from '@/lib/personalFinance';
import { latestMethodStories } from '@/lib/playbook';

export const metadata: Metadata = {
  title: 'Personal Finance',
  description:
    'Personal finance news for Americans: your money, credit, fintech companies and banks, and the regulators, plus the Playbook on AI in consumer finance.',
};

const GROUPS: { id: PfGroup; blurb: string }[] = [
  { id: 'money', blurb: 'Rates, savings, taxes, retirement and scams.' },
  { id: 'credit', blurb: 'Cards, credit scores, loans, mortgages and student loans.' },
  { id: 'fintech', blurb: 'Fintech companies and banks: funding, launches, payments.' },
  { id: 'regulation', blurb: 'CFPB, SEC, Fed, OCC, FDIC, FTC and state regulators.' },
];
const PER_GROUP = 4;

function Row({ s }: { s: StoryCard }) {
  if (s.section === 'regulation') return <RegRow s={s} />;
  return (
    <>
      <h3 className="font-serif text-[20px] leading-7">
        <StoryLink s={s} />
      </h3>
      <p className="text-meta text-ink-3 mt-1 flex flex-wrap items-center gap-2">
        <span>
          {s.sourceName} · <time dateTime={s.publishedAt}>{s.date}</time>
        </span>
        {s.sample && <SampleChip />}
      </p>
    </>
  );
}

/**
 * Personal Finance overview (pivot Phase 6): the newest stories from each part, each story shown once (pfGroupOf),
 * and the Playbook. The full lists keep their own pages and URLs.
 */
export default function PersonalFinancePage() {
  const all = storiesNewestFirst()
    .filter((s) => pfGroupOf(s))
    .map(toCard);
  const latest = latestMethodStories(3);
  return (
    <Container>
      <PageTitle sub="Your money, credit, fintech companies and banks, and the regulators that oversee them. The Playbook covers how AI is used in consumer finance.">
        Personal Finance
      </PageTitle>
      <div className="grid gap-x-12 gap-y-16 md:grid-cols-2">
        {GROUPS.map(({ id, blurb }) => {
          const items = all.filter((s) => pfGroupOf(s) === id).slice(0, PER_GROUP);
          return (
            <section key={id} aria-labelledby={`pf-${id}`}>
              <div className="border-ink flex items-baseline justify-between gap-4 border-b pb-2">
                <h2 id={`pf-${id}`} className="font-serif text-[28px] leading-9 font-medium">
                  {PF_GROUP_LABELS[id]}
                </h2>
                <Link
                  href={PF_GROUP_PATHS[id]}
                  className="text-gold-ink shrink-0 text-[15px] font-medium hover:underline"
                >
                  All {PF_GROUP_LABELS[id]} <span aria-hidden="true">→</span>
                </Link>
              </div>
              <p className="text-ink-3 mt-2 text-[15px]">{blurb}</p>
              {items.length ? (
                <ul className="mt-2">
                  {items.map((s) => (
                    <li key={s.slug} className="border-rule border-b py-4 last:border-0">
                      <Row s={s} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ink-3 py-6">No stories here yet.</p>
              )}
            </section>
          );
        })}
      </div>

      <section aria-labelledby="pf-playbook" className="mt-20 mb-8">
        <div className="border-ink flex items-baseline justify-between gap-4 border-b pb-2">
          <h2 id="pf-playbook" className="font-serif text-[28px] leading-9 font-medium">
            Playbook
          </h2>
          <span className="flex gap-5 text-[15px] font-medium">
            <Link href="/playbook" className="text-gold-ink hover:underline">
              Methods <span aria-hidden="true">→</span>
            </Link>
            <Link href="/playbook/tools" className="text-gold-ink hover:underline">
              Tools <span aria-hidden="true">→</span>
            </Link>
          </span>
        </div>
        <p className="text-ink-3 mt-2 text-[15px]">
          How AI is used in consumer finance, in five stages: scoring credit, watching for fraud, advising,
          moving money and proving it is fair.
        </p>
        {latest.length > 0 && (
          <ul className="mt-6 grid gap-8 md:grid-cols-3">
            {latest.map((s) => (
              <li key={s.slug} className="border-rule border-t pt-4">
                <p className="text-meta text-ink-3">
                  <time dateTime={s.publishedAt}>{s.date}</time> ·{' '}
                  <Link
                    href={`/playbook/methods/${s.methodSlug}`}
                    className="text-gold-ink font-semibold hover:underline"
                  >
                    {s.methodName}
                  </Link>
                </p>
                <h3 className="mt-1.5 font-serif text-[20px] leading-7">
                  <StoryLink s={s} />
                </h3>
                {s.sample && (
                  <p className="mt-2">
                    <SampleChip />
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Container>
  );
}
