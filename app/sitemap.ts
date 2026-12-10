import type { MetadataRoute } from 'next';
import { siteConfig } from '@/site.config';
import { TOPICS } from '@/content/topics';
import { getCompanies, getMethods, getPosts, getStories } from '@/lib/data';
import { hasStoryPage } from '@/lib/news';

export const dynamic = 'force-static';

/** Every public page. Drafts are excluded because getPosts() hides them in production. */
export default function sitemap(): MetadataRoute.Sitemap {
  const u = (p: string) => `${siteConfig.url}${p}`;
  const fixed = [
    '/',
    '/news/money',
    '/news/fintech',
    '/news/regulation',
    '/news/companies',
    '/news/papers',
    '/news/ai-tech',
    '/news/on-x',
    '/posts',
    '/deals',
    '/directory',
    '/playbook',
    '/playbook/tools',
    '/about',
  ];
  return [
    ...fixed.map((p) => ({ url: u(p) })),
    ...getStories()
      .filter(hasStoryPage)
      .map((s) => ({ url: u(`/news/${s.slug}`), lastModified: s.publishedAt })),
    ...getPosts().map((p) => ({ url: u(`/posts/${p.frontmatter.slug}`), lastModified: p.frontmatter.date })),
    ...getCompanies().map((c) => ({
      url: u(`/directory/${c.slug}`),
      ...(c.lastChecked ? { lastModified: c.lastChecked } : {}),
    })),
    ...getMethods().map((m) => ({ url: u(`/playbook/methods/${m.slug}`) })),
    ...TOPICS.map((t) => ({ url: u(`/topics/${t.id}`) })),
  ];
}
