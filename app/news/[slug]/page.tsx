import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ClaimLabelPill, Container, InitialsTile, SampleChip, SectionTag, TopicTag } from '@/components/ui';
import { LabelRow, SourceLine } from '@/components/news/StoryBits';
import { getCompany, getStories, getStory } from '@/lib/data';
import { formatMediumET, formatTimeET } from '@/lib/dates';
import { SECTION_PATHS } from '@/lib/labels';
import { disclosuresFor, initials, relatedStories, reviewLine, toCard } from '@/lib/news';

export const dynamicParams = false;

export function generateStaticParams() {
  return getStories().map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = getStory(slug);
  if (!s) return {};
  return {
    title: s.headline,
    description: s.dek,
    openGraph: { title: s.headline, description: s.dek, type: 'article', publishedTime: s.publishedAt },
    alternates: { canonical: `/news/${s.slug}` },
  };
}

export default async function StoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const story = getStory(slug);
  if (!story) notFound();
  const card = toCard(story);
  const disclosures = disclosuresFor(story.companies);
  const related = relatedStories(story).map(toCard);
  const companies = story.companies.map((c) => getCompany(c)).filter((c) => c !== undefined);

  return (
    <Container>
      <article data-pagefind-body className="mx-auto max-w-[760px] pt-10 pb-4 md:pt-14">
        <p className="flex flex-wrap items-center gap-3">
          <Link href={SECTION_PATHS[story.section]} className="hover:underline">
            <SectionTag section={story.section} />
          </Link>
          {story.sample && <SampleChip />}
        </p>
        <h1 className="md:text-top mt-3 font-serif text-[34px] leading-[42px] font-medium tracking-[-0.01em]">
          {story.headline}
        </h1>
        <p className="text-ink-2 mt-4 font-serif text-[20px] leading-8">{story.dek}</p>
        {story.whyItMatters && (
          <div className="border-rule bg-wash mt-5 rounded-[4px] border px-4 py-3">
            <p className="text-gold-ink text-[12px] leading-4 font-semibold tracking-[0.08em] uppercase">
              Why it matters for your money
            </p>
            <p className="mt-1 text-[16px] leading-[26px]">{story.whyItMatters}</p>
          </div>
        )}
        <div className="border-rule mt-6 flex flex-col gap-3 border-b pb-6">
          <LabelRow s={card} />
          <p className="text-meta text-ink-3">
            {story.sourceName} ·{' '}
            <time dateTime={story.publishedAt}>
              {formatMediumET(story.publishedAt)}, {formatTimeET(story.publishedAt)} ET
            </time>
          </p>
        </div>

        {disclosures.map((d) => (
          <p
            key={d}
            className="border-rule bg-wash mt-6 rounded-[4px] border px-4 py-3 text-[15px] leading-6"
          >
            <span className="font-semibold">Disclosure: </span>
            {d}
          </p>
        ))}

        <div className="prose-lydite mt-6">
          <p>{story.summary}</p>
        </div>

        {story.partlyVerified && (
          <p className="border-gold-ink/40 mt-6 rounded-[4px] border px-4 py-3 text-[15px] leading-6">
            <span className="text-gold-ink font-semibold">Partly verified. </span>
            The main claim holds, but one detail couldn&rsquo;t be confirmed: {story.partlyVerified.detail}
          </p>
        )}

        {story.claims.length > 0 && (
          <section aria-labelledby="claims" className="border-rule mt-8 rounded-[4px] border p-5">
            <h2 id="claims" className="text-[15px] font-semibold">
              What the source says
            </h2>
            <ul className="mt-3 space-y-3">
              {story.claims.map((c) => (
                <li
                  key={c.text}
                  className="border-rule flex flex-col gap-1.5 border-t pt-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <span className="text-[16px] leading-6">{c.text}</span>
                  <ClaimLabelPill label={c.label} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-8">
          <a
            href={story.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-gold text-ink inline-flex h-12 items-center rounded-[4px] px-5 text-[16px] font-semibold hover:bg-[#d6a612]"
          >
            Read the original at {story.sourceName}{' '}
            <span aria-hidden="true" className="ml-1.5">
              ↗
            </span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>

        {story.alsoCoveredBy && story.alsoCoveredBy.length > 0 && (
          <p className="text-ink-2 mt-5 text-[15px]">
            <span className="text-ink font-medium">Also covered by: </span>
            {story.alsoCoveredBy.map((a, i) => (
              <span key={a.url}>
                {i > 0 && ', '}
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="decoration-rule hover:text-gold-ink underline underline-offset-2"
                >
                  {a.name}
                </a>
              </span>
            ))}
          </p>
        )}

        {(story.topics.length > 0 || companies.length > 0) && (
          <div className="border-rule mt-8 space-y-4 border-t pt-6">
            {story.topics.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {story.topics.map((t) => (
                  <TopicTag key={t} id={t} />
                ))}
              </div>
            )}
            {companies.length > 0 && (
              <ul className="flex flex-wrap gap-4">
                {companies.map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={`/directory/${c.slug}`}
                      className="hover:text-gold-ink flex items-center gap-2 text-[15px] font-medium"
                    >
                      <InitialsTile text={initials(c.name)} size={28} />
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <p className="border-rule text-ink-3 mt-8 border-t pt-5 text-[14px] leading-[22px] italic">
          {reviewLine(story.reviewedBy)}
        </p>
      </article>

      {related.length > 0 && (
        <section data-pagefind-ignore="all" aria-labelledby="related" className="mx-auto mt-12 max-w-[760px]">
          <h2 id="related" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
            Related stories
          </h2>
          <ul>
            {related.map((r) => (
              <li key={r.slug} className="border-rule border-b py-4">
                <SectionTag section={r.section} />
                <h3 className="mt-1 font-serif text-[20px] leading-7">
                  <Link href={`/news/${r.slug}`} className="hover:text-gold-ink">
                    {r.headline}
                  </Link>
                </h3>
                <div className="mt-1">
                  <SourceLine s={r} icon={false} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Container>
  );
}
