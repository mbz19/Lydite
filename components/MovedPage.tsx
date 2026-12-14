import type { Metadata } from 'next';
import Link from 'next/link';
import { withBase } from '@/lib/basePath';
import { siteConfig } from '@/site.config';
import { Container, PageTitle } from './ui';

/**
 * A retired URL that forwards to its new home. GitHub Pages has no server redirects, so this is a static page with a
 * meta refresh (React 19 hoists the <meta> into <head>), a canonical link to the target, noindex, and a plain link.
 * The sitemap lists only the target.
 */
export function movedMetadata(title: string, to: string): Metadata {
  return {
    title,
    robots: { index: false, follow: true },
    alternates: { canonical: `${siteConfig.url}${to}` },
  };
}

export function MovedPage({ title, to, toLabel }: { title: string; to: string; toLabel: string }) {
  return (
    <Container>
      <meta httpEquiv="refresh" content={`0; url=${withBase(to)}`} />
      <PageTitle sub={<>This page moved.</>}>{title}</PageTitle>
      <p className="text-ink-2 pb-16">
        It&rsquo;s now <Link href={to}>{toLabel}</Link>.
      </p>
    </Container>
  );
}
