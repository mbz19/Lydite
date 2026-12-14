/**
 * News shaping (server-only, build time). Pages call these; client components receive the small
 * pre-formatted `StoryCard` DTOs so no date math runs in the browser.
 */
import { getCompany, getMethods, getStories } from './data';
import { etDateKey, formatLongDay, formatShortET, formatTimeET, latestIso } from './dates';
import { MODELS_CAROUSEL_CAP, selectTop5, rankStories } from './rank';
import type { ClaimLabel, MethodStage, NewsSection, Story } from './schema';
import { siteConfig } from '@/site.config';

export type NewsMode = 'headline' | 'ai';
/** Read at call time so tests can switch modes (vi.mock of '@/site.config'). */
export const newsMode = (): NewsMode => siteConfig.mode;

/** Only stories with a note or a summary get a /news/[slug] page (and a sitemap entry and search record). */
export function hasStoryPage(s: Pick<Story, 'note' | 'summary'>): boolean {
  return Boolean(s.note?.trim() || s.summary?.trim());
}

/**
 * Where a headline links. Headline mode: always straight to the source (new tab). AI mode: the story page
 * when there is one, else the source.
 */
export function storyHref(s: Story, mode: NewsMode = newsMode()): { href: string; external: boolean } {
  return mode === 'ai' && hasStoryPage(s)
    ? { href: `/news/${s.slug}`, external: false }
    : { href: s.sourceUrl, external: true };
}

export interface StoryCard {
  slug: string;
  headline: string;
  /** Headline link target (see storyHref). */
  href: string;
  external: boolean;
  /** /news/[slug] exists. */
  hasPage: boolean;
  /** Display dek: the publisher's excerpt in headline mode; the AI dek (or excerpt) in AI mode. */
  dek: string;
  excerpt: string;
  note: string | null;
  noteBy: string | null;
  alsoCoveredBy: { name: string; url: string }[];
  section: NewsSection;
  sourceName: string;
  sourceLabel: Story['sourceLabel'];
  sourceUrl: string;
  claimLabel: ClaimLabel | null;
  partlyVerified: boolean;
  publishedAt: string;
  dayKey: string;
  dayHeading: string; // "Tuesday, December 8th"
  date: string; // "Dec 8"
  time: string; // "3:07 PM"
  aiInvolved: boolean;
  moneyTopic: Story['moneyTopic'] | null;
  aiTopic: Story['aiTopic'] | null;
  whyItMatters: string | null;
  segments: Story['segments'];
  companies: string[];
  dealId: string | null;
  regStatus: Story['regStatus'] | null;
  agency: Story['agency'] | null;
  agencyName: string | null;
  authorsLine: string | null;
  venue: Story['venue'] | null;
  stages: MethodStage[];
  methodNames: string[];
  /** The "+" panel text: the excerpt in headline mode; a 2–4 sentence summary in AI mode. */
  short: string;
  sample: boolean;
}

/** First `n` sentences of a summary, for the inline "+" expansion. */
export function shortSummary(summary: string, n = 3): string {
  const sentences = summary.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [summary];
  return sentences.slice(0, n).join('').trim();
}

/** "First et al." for three or more authors, "A and B" for two. */
export function authorsLine(authors?: string[]): string | null {
  if (!authors?.length) return null;
  if (authors.length >= 3) return `${authors[0]} et al.`;
  return authors.join(' and ');
}

export function toCard(s: Story): StoryCard {
  const methods = getMethods();
  const ms = (s.methods ?? []).map((m) => methods.find((x) => x.slug === m)).filter(Boolean);
  const mode = newsMode();
  const { href, external } = storyHref(s, mode);
  return {
    slug: s.slug,
    headline: s.headline,
    href,
    external,
    hasPage: hasStoryPage(s),
    dek: mode === 'ai' ? (s.dek ?? s.excerpt) : s.excerpt,
    excerpt: s.excerpt,
    note: s.note?.trim() || null,
    noteBy: s.note ? (s.noteBy ?? null) : null,
    alsoCoveredBy: s.alsoCoveredBy ?? [],
    section: s.section,
    sourceName: s.sourceName,
    sourceLabel: s.sourceLabel,
    sourceUrl: s.sourceUrl,
    claimLabel: s.claims?.[0]?.label ?? null,
    partlyVerified: Boolean(s.partlyVerified),
    publishedAt: s.publishedAt,
    dayKey: etDateKey(s.publishedAt),
    dayHeading: formatLongDay(etDateKey(s.publishedAt)),
    date: formatShortET(s.publishedAt),
    time: formatTimeET(s.publishedAt),
    aiInvolved: s.aiInvolved,
    moneyTopic: s.moneyTopic ?? null,
    aiTopic: s.aiTopic ?? null,
    // The "why it matters" slot: Merik's note when present (rendered as his note), else the AI line.
    whyItMatters: s.note ? null : (s.whyItMatters ?? null),
    segments: s.segments,
    companies: s.companies,
    dealId: s.dealId ?? null,
    regStatus: s.regStatus ?? null,
    agency: s.agency ?? null,
    agencyName: s.agencyName ?? null,
    authorsLine: authorsLine(s.authors),
    venue: s.venue ?? null,
    stages: [...new Set(ms.map((m) => m!.stage))],
    methodNames: ms.map((m) => m!.name),
    short: mode === 'ai' && s.summary ? shortSummary(s.summary) : s.excerpt,
    sample: s.sample,
  };
}

const byNewest = (a: Story, b: Story) =>
  Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.slug.localeCompare(b.slug);

export function storiesNewestFirst(section?: NewsSection, pool: Story[] = getStories()): Story[] {
  return pool.filter((s) => !section || s.section === section).sort(byNewest);
}

export interface TodayData {
  dayKey: string;
  heading: string; // "Tuesday, December 8th"
  updated: string; // "4:20 PM"
  latestIso: string;
  top: (StoryCard & { score: number })[];
  rest: StoryCard[];
}

/**
 * The home page's stories: per ET day, the `siteConfig.home.storiesPerDay` highest-ranked (rank.ts score against that
 * day's latest story, editor `rank` overrides included), with at most `modelsPerDay` Models & Labs. Section pages, topics
 * and profiles use every story.
 */
export function homePool(all: Story[] = getStories(), caps = siteConfig.home): Story[] {
  const byDay = new Map<string, Story[]>();
  for (const s of all) {
    const k = etDateKey(s.publishedAt);
    byDay.set(k, [...(byDay.get(k) ?? []), s]);
  }
  const out: Story[] = [];
  for (const day of byDay.values()) {
    // rankStories returns copies with a score; keep the original records (callers compare and serialize them).
    const latest = latestIso(day, (s) => s.publishedAt)!;
    let n = 0;
    let ai = 0;
    const bySlug = new Map(day.map((s) => [s.slug, s]));
    for (const { slug, section } of rankStories(day, latest)) {
      const s = bySlug.get(slug)!;
      if (n >= caps.storiesPerDay) break;
      if (section === 'models' && ai >= caps.modelsPerDay) continue;
      if (section === 'models') ai++;
      n++;
      out.push(s);
    }
  }
  return out;
}

/** "Today" = the home pool's stories on the ET calendar day of the latest publishedAt (pass `all` in tests). */
export function getToday(all: Story[] = homePool()): TodayData | null {
  const latest = latestIso(all, (s) => s.publishedAt);
  if (!latest) return null;
  const dayKey = etDateKey(latest);
  const day = all.filter((s) => etDateKey(s.publishedAt) === dayKey && s.section !== 'on-x');
  const top = selectTop5(day, latest);
  const topSlugs = new Set(top.map((s) => s.slug));
  let models = 0;
  const rest = day
    .filter((s) => !topSlugs.has(s.slug))
    .sort(byNewest)
    // Carousel: at most MODELS_CAROUSEL_CAP Models & Labs stories (the newest ones).
    .filter((s) => s.section !== 'models' || ++models <= MODELS_CAROUSEL_CAP);
  return {
    dayKey,
    heading: formatLongDay(dayKey),
    updated: formatTimeET(latest),
    latestIso: latest,
    top: top.map((s) => ({ ...toCard(s), score: s.score })),
    rest: rest.map(toCard),
  };
}

/** All stories ranked by the Today formula against the latest timestamp (used for ordering elsewhere). */
export function rankedAll(): Story[] {
  const all = getStories();
  const latest = latestIso(all, (s) => s.publishedAt);
  return latest ? rankStories(all, latest) : [];
}

/** Related stories: most shared companies, then topics, then the same section; newest first on ties. */
export function relatedStories(story: Story, n = 3): Story[] {
  const others = getStories().filter((s) => s.slug !== story.slug);
  const scoreOf = (s: Story) => {
    const co = s.companies.filter((c) => story.companies.includes(c)).length;
    const tp = s.topics.filter((t) => story.topics.includes(t)).length;
    const sec = s.section === story.section ? 1 : 0;
    return [co, tp, sec] as const;
  };
  return others
    .map((s) => ({ s, k: scoreOf(s) }))
    .filter(({ k }) => k[0] + k[1] + k[2] > 0)
    .sort((a, b) => b.k[0] - a.k[0] || b.k[1] - a.k[1] || b.k[2] - a.k[2] || byNewest(a.s, b.s))
    .slice(0, n)
    .map(({ s }) => s);
}

/** Disclosure texts that apply to a set of company slugs (aliases resolve via getCompany). */
export function disclosuresFor(companySlugs: string[]): string[] {
  const resolved = new Set<string>();
  for (const slug of companySlugs) {
    resolved.add(slug);
    const c = getCompany(slug);
    if (c) {
      resolved.add(c.slug);
      (c.aliases ?? []).forEach((a) => resolved.add(a));
    }
  }
  return siteConfig.disclosures.filter((d) => d.companySlugs.some((s) => resolved.has(s))).map((d) => d.text);
}

/** Group cards by ET day, newest day first. */
export function groupByDay(cards: StoryCard[]): { dayKey: string; heading: string; items: StoryCard[] }[] {
  const map = new Map<string, StoryCard[]>();
  for (const c of cards) map.set(c.dayKey, [...(map.get(c.dayKey) ?? []), c]);
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([dayKey, items]) => ({ dayKey, heading: formatLongDay(dayKey), items }));
}

export interface CompanyBrief {
  slug: string;
  name: string;
  initials: string;
  segments: Story['segments'];
  sample: boolean;
}

export function initials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9 &]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && w !== '&');
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function companyBrief(slug: string): CompanyBrief | null {
  const c = getCompany(slug);
  if (!c) return null;
  return { slug: c.slug, name: c.name, initials: initials(c.name), segments: c.segment, sample: c.sample };
}

/** Companies with the most recent stories (via Story.companies), each with its latest stories. */
export function companyColumns(
  perCompany = 3,
  pool: Story[] = getStories(),
): { company: CompanyBrief; stories: StoryCard[] }[] {
  const stories = storiesNewestFirst(undefined, pool);
  const order: string[] = [];
  const map = new Map<string, Story[]>();
  for (const s of stories) {
    for (const slug of s.companies) {
      const c = getCompany(slug);
      if (!c) continue;
      if (!map.has(c.slug)) {
        map.set(c.slug, []);
        order.push(c.slug);
      }
      map.get(c.slug)!.push(s);
    }
  }
  return order.map((slug) => ({
    company: companyBrief(slug)!,
    stories: map.get(slug)!.slice(0, perCompany).map(toCard),
  }));
}

/** Brief records for every company referenced by the given slugs. */
export function companyBriefs(slugs: string[]): Record<string, CompanyBrief> {
  const out: Record<string, CompanyBrief> = {};
  for (const slug of slugs) {
    const b = companyBrief(slug);
    if (b) {
      out[slug] = b;
      out[b.slug] = b;
    }
  }
  return out;
}

/** Story footer line (§5.4): headline-shaped stories (no summary) get the headline-mode line. */
export function storyFooterLine(s: Pick<Story, 'summary' | 'note' | 'sourceName' | 'reviewedBy'>): string {
  return s.summary ? reviewLine(s.reviewedBy) : headlineLine(s.sourceName, s.reviewedBy, Boolean(s.note));
}

/** "Headline and excerpt from {source}. Selected by Merik{, with a note}. Read the source for the full story." */
export function headlineLine(sourceName: string, reviewedBy: string | undefined, hasNote: boolean): string {
  const who = reviewedBy?.trim();
  const selected = who ? ` Selected by ${who}${hasNote ? ', with a note' : ''}.` : '';
  return `Headline and excerpt from ${sourceName}.${selected} Read the source for the full story.`;
}

/** AI-written story footer line, chosen by reviewedBy (§5.4). */
export function reviewLine(reviewedBy?: string): string {
  return reviewedBy?.trim()
    ? `Written and checked by AI models against the linked source, then approved by ${reviewedBy.trim()} before publishing. Check the source.`
    : 'Written and checked by AI models against the linked source. No person reviewed it before publishing. Check the source.';
}
