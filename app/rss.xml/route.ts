import { getPosts } from '@/lib/data';
import { siteConfig } from '@/site.config';

export const dynamic = 'force-static';

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** RSS 2.0 feed of posts (drafts excluded in production). */
export function GET() {
  const base = siteConfig.url.replace(/\/$/, '');
  const posts = getPosts();
  const items = posts
    .map((p) => {
      const f = p.frontmatter;
      const url = `${base}/posts/${f.slug}`;
      return `    <item>
      <title>${esc(f.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(f.date + 'T12:00:00Z').toUTCString()}</pubDate>
      <description>${esc(f.dek)}</description>
      <author>noreply@${new URL(base).hostname} (${esc(siteConfig.author)})</author>
    </item>`;
    })
    .join('\n');
  const lastBuild = posts[0]
    ? `\n    <lastBuildDate>${new Date(posts[0].frontmatter.date + 'T12:00:00Z').toUTCString()}</lastBuildDate>`
    : '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(siteConfig.name)} — Posts</title>
    <link>${base}/posts</link>
    <atom:link href="${base}/rss.xml" rel="self" type="application/rss+xml" />
    <description>${esc(siteConfig.description)}</description>
    <language>en-us</language>${lastBuild}
${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
