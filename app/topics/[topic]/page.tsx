import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container, DraftChip, SampleChip, SectionTag } from '@/components/ui';
import { TOPICS, type TopicId } from '@/content/topics';
import { topicLabel } from '@/lib/labels';
import { topicCompanies, topicCounts, topicPosts, topicStories } from '@/lib/topics';

export const dynamicParams = false;

export function generateStaticParams() {
  return TOPICS.map((t) => ({ topic: t.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ topic: string }>;
}): Promise<Metadata> {
  const { topic } = await params;
  const label = topicLabel(topic);
  return {
    title: label,
    description: `Lydite stories, posts and companies about ${label}.`,
    alternates: { canonical: `/topics/${topic}` },
  };
}

export default async function TopicPage({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  if (!TOPICS.some((t) => t.id === topic)) notFound();
  const id = topic as TopicId;
  const stories = topicStories(id);
  const posts = topicPosts(id);
  const companies = topicCompanies(id);
  const counts = topicCounts();

  return (
    <Container>
      <div className="pt-12 pb-8 md:pt-16">
        <p className="text-gold-ink mb-2 text-[12px] font-semibold tracking-[0.08em] uppercase">Topic</p>
        <h1 className="md:text-page font-serif text-[44px] leading-[50px] font-medium tracking-[-0.01em]">
          {topicLabel(id)}
        </h1>
      </div>
      <div className="grid gap-12 md:grid-cols-12">
        <div className="space-y-12 md:col-span-8">
          <section aria-labelledby="t-stories">
            <h2 id="t-stories" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
              Stories <span className="text-ink-3 font-normal">{stories.length}</span>
            </h2>
            {stories.length ? (
              <ul>
                {stories.map((s) => (
                  <li key={s.slug} className="border-rule border-b py-3.5">
                    <SectionTag section={s.section} />
                    <p className="text-list mt-0.5 font-serif">
                      <Link href={`/news/${s.slug}`} className="hover:text-gold-ink">
                        {s.headline}
                      </Link>
                    </p>
                    <p className="text-meta text-ink-3 flex items-center gap-2">
                      {s.sourceName} · <time dateTime={s.publishedAt}>{s.date}</time>{' '}
                      {s.sample && <SampleChip />}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-3 py-4">No stories on this topic yet.</p>
            )}
          </section>

          {posts.length > 0 && (
            <section aria-labelledby="t-posts">
              <h2 id="t-posts" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
                Posts <span className="text-ink-3 font-normal">{posts.length}</span>
              </h2>
              <ul>
                {posts.map((p) => (
                  <li key={p.slug} className="border-rule border-b py-3.5">
                    <p className="text-ink-3 flex items-center gap-2 font-mono text-[13px]">
                      {p.dateLabel} {p.draft && <DraftChip />}
                    </p>
                    <p className="text-list mt-0.5 font-serif">
                      <Link href={`/posts/${p.slug}`} className="hover:text-gold-ink">
                        {p.title}
                      </Link>
                    </p>
                    <p className="text-ink-2 text-[15px]">{p.dek}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {companies.length > 0 && (
            <section aria-labelledby="t-companies">
              <h2 id="t-companies" className="border-ink border-b-2 pb-2 text-[17px] font-semibold">
                Companies <span className="text-ink-3 font-normal">{companies.length}</span>
              </h2>
              <ul className="mt-3 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                {companies.map((c) => (
                  <li key={c.slug} className="border-rule border-b py-2">
                    <Link
                      href={`/directory/${c.slug}`}
                      className="hover:text-gold-ink flex items-center gap-2 text-[15px]"
                    >
                      {c.name}
                      {c.sample && <SampleChip />}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside aria-labelledby="all-topics" className="md:col-span-4">
          <h2 id="all-topics" className="border-rule text-ink-2 border-b pb-2 text-[15px] font-semibold">
            All topics
          </h2>
          <ul className="mt-2">
            {TOPICS.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/topics/${t.id}`}
                  aria-current={t.id === id ? 'page' : undefined}
                  className={`hover:text-gold-ink flex justify-between py-1.5 text-[16px] ${t.id === id ? 'text-ink font-semibold' : 'text-ink-2'}`}
                >
                  <span>{t.label}</span>
                  <span className="tnum text-ink-3 font-mono text-[13px]">{counts[t.id] || ''}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </Container>
  );
}
