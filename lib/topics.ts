/** Topic pages: everything tagged with a topic id. */
import { TOPICS, type TopicId } from '@/content/topics';
import { getCompanies, getPosts } from './data';
import { formatDateMedium } from './dates';
import { storiesNewestFirst, toCard, initials, type StoryCard } from './news';
import type { Segment } from './schema';

/** Companies carry segments, not topics. Only topics whose name *is* a segment list companies. */
export const TOPIC_SEGMENT: Partial<Record<TopicId, Segment>> = {
  lending: 'lending',
  payments: 'payments',
  banking: 'banking',
  crypto: 'crypto',
  insurtech: 'insurance',
};

export function topicStories(id: TopicId): StoryCard[] {
  return storiesNewestFirst()
    .filter((s) => s.topics.includes(id) || s.moneyTopic === id)
    .map(toCard);
}

export function topicPosts(id: TopicId) {
  return getPosts()
    .filter((p) => p.frontmatter.topics.includes(id))
    .map((p) => ({
      slug: p.frontmatter.slug,
      title: p.frontmatter.title,
      dek: p.frontmatter.dek,
      date: p.frontmatter.date,
      dateLabel: formatDateMedium(p.frontmatter.date),
      draft: Boolean(p.frontmatter.draft),
    }));
}

export function topicCompanies(id: TopicId) {
  const seg = TOPIC_SEGMENT[id];
  if (!seg) return [];
  return getCompanies()
    .filter((c) => c.segment.includes(seg))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({ slug: c.slug, name: c.name, initials: initials(c.name), sample: c.sample }));
}

export function topicCounts(): Record<string, number> {
  return Object.fromEntries(TOPICS.map((t) => [t.id, topicStories(t.id).length + topicPosts(t.id).length]));
}
