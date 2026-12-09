import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SubscribeCard } from '@/components/SubscribeCard';
import { Container, DraftChip, TopicTag } from '@/components/ui';
import { getPost, getPosts } from '@/lib/data';
import { formatDateLong } from '@/lib/dates';
import { renderPostBody } from '@/lib/postBody';
import { siteConfig } from '@/site.config';

export const dynamicParams = false;

/** Placeholder param when no post is published yet, so the static export still has this route. */
const NO_POSTS = '_none';

export function generateStaticParams() {
  const posts = getPosts();
  return posts.length ? posts.map((p) => ({ slug: p.frontmatter.slug })) : [{ slug: NO_POSTS }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getPost(slug);
  if (!p) return { title: 'Not found', robots: { index: false } };
  const f = p.frontmatter;
  return {
    title: f.title,
    description: f.dek,
    robots: f.draft ? { index: false } : undefined,
    openGraph: {
      title: f.title,
      description: f.dek,
      type: 'article',
      publishedTime: f.date,
      images: [{ url: f.cover }],
    },
    alternates: { canonical: `/posts/${f.slug}` },
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();
  const f = post.frontmatter;
  const body = await renderPostBody(post);

  return (
    <Container>
      <article data-pagefind-body className="mx-auto max-w-[760px] pt-12 md:pt-16">
        {f.draft && (
          <p className="text-meta text-ink-3 mb-4 flex items-center gap-2">
            <DraftChip /> Not published. Drafts appear only in development and preview builds.
          </p>
        )}
        <h1 className="md:text-page font-serif text-[40px] leading-[46px] font-medium tracking-[-0.01em]">
          {f.title}
        </h1>
        <p className="text-ink-2 mt-4 text-[20px] leading-8">{f.dek}</p>
        <p className="border-rule text-meta text-ink-3 mt-6 border-b pb-6">
          {siteConfig.author} · <time dateTime={f.date}>{formatDateLong(f.date)}</time> · {f.readingTime} min
          read
        </p>
        <div className="prose-lydite mt-8">{body}</div>
        {f.topics.length > 0 && (
          <div className="mt-10 flex flex-wrap gap-2">
            {f.topics.map((t) => (
              <TopicTag key={t} id={t} />
            ))}
          </div>
        )}
        <div className="mt-12">
          <SubscribeCard />
        </div>
        <p className="text-meta text-ink-3 mt-6 italic">
          For education only. Not financial, investment, tax or legal advice.
        </p>
      </article>
    </Container>
  );
}
