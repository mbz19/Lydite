import type { Metadata } from 'next';
import { withBase } from '@/lib/basePath';
import Link from 'next/link';
import { Container, DraftChip, PageTitle } from '@/components/ui';
import { getPosts } from '@/lib/data';
import { formatDateMedium } from '@/lib/dates';

export const metadata: Metadata = {
  title: 'Posts',
  description: 'Posts by Merik on AI infrastructure, the companies building it, and personal finance.',
};

export default function PostsPage() {
  const posts = getPosts();
  return (
    <Container>
      <PageTitle>Posts</PageTitle>
      {posts.length === 0 ? (
        <p className="border-rule text-ink-2 border-t py-10 text-[18px]">The first posts are on their way.</p>
      ) : (
        <ul>
          {posts.map((p, i) => {
            const f = p.frontmatter;
            return (
              <li key={f.slug} className="border-rule border-t py-10 md:py-12">
                <article className="grid items-center gap-8 md:grid-cols-12 md:gap-12">
                  <Link
                    href={`/posts/${f.slug}`}
                    tabIndex={-1}
                    aria-hidden="true"
                    className={`block md:col-span-6 ${i % 2 === 1 ? 'md:order-2' : ''}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={withBase(f.cover)}
                      alt=""
                      width={1200}
                      height={750}
                      loading={i === 0 ? 'eager' : 'lazy'}
                      className="border-rule aspect-[8/5] w-full rounded-[4px] border object-cover"
                    />
                  </Link>
                  <div className="md:col-span-6">
                    <p className="flex items-center gap-3">
                      <time dateTime={f.date} className="tnum text-ink-3 font-mono text-[14px]">
                        {formatDateMedium(f.date)}
                      </time>
                      {f.draft && <DraftChip />}
                    </p>
                    <h2 className="mt-3 font-serif text-[32px] leading-10 font-medium md:text-[40px] md:leading-[48px]">
                      <Link href={`/posts/${f.slug}`} className="hover:text-gold-ink">
                        {f.title}
                      </Link>
                    </h2>
                    <p className="text-ink-2 mt-4 text-[20px] leading-8">{f.dek}</p>
                    <Link
                      href={`/posts/${f.slug}`}
                      className="bg-ink text-paper hover:bg-ink-2 mt-8 inline-flex h-11 items-center rounded-[4px] px-6 font-semibold"
                    >
                      Read<span className="sr-only">: {f.title}</span>
                    </Link>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </Container>
  );
}
