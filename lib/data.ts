/**
 * The only module that reads content. Pages call these getters; swapping JSON for a database later means
 * changing this file only. Everything is validated with Zod and checked against the §12 invariants on first
 * load — any failure throws, which fails `next build`.
 */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { z } from 'zod';
import {
  AliasSchema,
  CompanySchema,
  ConsumerAlertSchema,
  DealSchema,
  ExcludedDomainsSchema,
  MethodSchema,
  PostFrontmatterSchema,
  SharedLinkSchema,
  StorySchema,
  ToolSchema,
  NewsSection,
  WatchlistRowSchema,
  XPostSchema,
  type Company,
  type ConsumerAlert,
  type Deal,
  type Method,
  type PostFrontmatter,
  type SharedLink,
  type Story,
  type Tool,
  type XPost,
} from './schema';
import { mergeCompanies, sourceOf } from './merge';
import { checkAll, companyIndex, type Dataset } from './invariants';
import { TOPIC_IDS } from '@/content/topics';
import { siteConfig } from '@/site.config';

const ROOT = process.cwd();
const DATA = path.join(ROOT, 'content', 'data');
const POSTS = path.join(ROOT, 'content', 'posts');

/** Date the real-company starter files were assembled (watchlist has no per-row date). */
export const IMPORT_DATE = '2026-12-08';

export class DataError extends Error {
  constructor(public problems: string[]) {
    super(
      `Lydite data validation failed (${problems.length} problem${problems.length === 1 ? '' : 's'}):\n  - ${problems.join('\n  - ')}`,
    );
    this.name = 'DataError';
  }
}

function readJson(file: string): unknown {
  const p = path.join(DATA, file);
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    throw new DataError([`${file}: ${(e as Error).message}`]);
  }
}

function parseArray<T>(file: string, schema: z.ZodType<T>, raw: unknown = readJson(file)): T[] {
  const res = z.array(schema).safeParse(raw);
  if (!res.success) {
    throw new DataError(
      res.error.issues.slice(0, 20).map((i) => `${file} ${i.path.join('.')}: ${i.message}`),
    );
  }
  return res.data;
}

// ── Company sources ─────────────────────────────────────────────────────────

export function loadWatchlist(raw: unknown = readJson('companies.watchlist.json')): Company[] {
  const rows = parseArray('companies.watchlist.json', WatchlistRowSchema, raw);
  return rows.map((r) => {
    const { note, ...rest } = r;
    return CompanySchema.parse({
      ...rest,
      ...(note ? { note } : {}),
      partners: [],
      footnotes: [],
      unconfirmed: [],
      addedAt: IMPORT_DATE,
      source: 'watchlist',
      bulkImport: true,
      sample: false,
    });
  });
}

export function loadYc(raw: unknown = readJson('companies.yc.json')): Company[] {
  const arr = z.array(z.looseObject({})).parse(raw);
  return parseArray(
    'companies.yc.json',
    CompanySchema,
    arr.map((r) => ({
      addedAt: (r.lastChecked as string) ?? IMPORT_DATE,
      ...r,
      bulkImport: true,
      segmentAuto: true,
    })),
  );
}

/** AI-infrastructure Directory (pivot Phase 5): curated, checked records with facts and footnotes, no figures. */
export function loadInfra(raw: unknown = readJson('companies.infra.json')): Company[] {
  return parseArray('companies.infra.json', CompanySchema, raw).map((c) => ({
    ...c,
    source: 'infra' as const,
  }));
}

/** Reads banks.fdic.json when present (pipeline/seed_banks.py), else banks.json. */
export function banksFile(): string {
  return fs.existsSync(path.join(DATA, 'banks.fdic.json')) ? 'banks.fdic.json' : 'banks.json';
}
export function loadBanks(file = banksFile(), raw: unknown = readJson(file)): Company[] {
  const arr = z.array(z.looseObject({})).parse(raw);
  return parseArray(
    file,
    CompanySchema,
    arr.map((r) => ({
      partners: [],
      unconfirmed: [],
      ...r,
      addedAt: (r.lastChecked as string | null) ?? IMPORT_DATE,
      bulkImport: true,
    })),
  );
}

// ── Load everything once ───────────────────────────────────────────────────

export interface Post {
  frontmatter: PostFrontmatter & { readingTime: number };
  format: 'mdx' | 'md' | 'html';
  source: string;
  file: string;
}

interface Loaded extends Dataset {
  posts: Post[];
  report: string[];
  mergeLog: string[];
}

let cache: Loaded | null = null;

function readingTime(text: string): number {
  const words = text
    .replace(/<[^>]+>/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}

export function loadPosts(dir = POSTS): Post[] {
  if (!fs.existsSync(dir)) return [];
  const posts: Post[] = [];
  const problems: string[] = [];
  for (const file of fs.readdirSync(dir).sort()) {
    const ext = path.extname(file).slice(1);
    if (!['mdx', 'md', 'html'].includes(ext)) continue;
    const full = path.join(dir, file);
    let data: Record<string, unknown>;
    let source: string;
    if (ext === 'html') {
      // HTML posts keep frontmatter in a sidecar {slug}.yml (never inline: MDX would choke on email HTML).
      const yml = full.replace(/\.html$/, '.yml');
      if (!fs.existsSync(yml)) {
        problems.push(`${file}: HTML posts need a sidecar ${path.basename(yml)} with frontmatter`);
        continue;
      }
      data = matter(`---\n${fs.readFileSync(yml, 'utf8')}\n---\n`).data;
      source = fs.readFileSync(full, 'utf8');
    } else {
      const parsed = matter(fs.readFileSync(full, 'utf8'));
      data = parsed.data;
      source = parsed.content;
    }
    // YAML parses bare dates as Date objects; normalize to YYYY-MM-DD.
    if (data.date instanceof Date) data.date = data.date.toISOString().slice(0, 10);
    const res = PostFrontmatterSchema.safeParse(data);
    if (!res.success) {
      problems.push(...res.error.issues.map((i) => `${file} ${i.path.join('.')}: ${i.message}`));
      continue;
    }
    posts.push({
      frontmatter: { ...res.data, readingTime: res.data.readingTime ?? readingTime(source) },
      format: ext as Post['format'],
      source,
      file,
    });
  }
  const slugs = new Set<string>();
  for (const p of posts) {
    if (slugs.has(p.frontmatter.slug)) problems.push(`duplicate post slug ${p.frontmatter.slug}`);
    slugs.add(p.frontmatter.slug);
  }
  if (problems.length) throw new DataError(problems);
  return posts.sort((a, b) => (a.frontmatter.date < b.frontmatter.date ? 1 : -1));
}

function load(): Loaded {
  if (cache) return cache;

  const stories = parseArray('stories.json', StorySchema);
  const deals = parseArray('deals.json', DealSchema);
  const sampleCompanies = parseArray('companies.sample.json', CompanySchema);
  const manual = parseArray('companies.manual.json', CompanySchema).map((c) => ({
    ...c,
    source: 'manual' as const,
  }));
  const infra = loadInfra();
  const watchlist = loadWatchlist();
  const yc = loadYc();
  const bankFile = banksFile();
  const banks = loadBanks(bankFile);
  const methods = parseArray('methods.json', MethodSchema);
  const tools = parseArray('tools.json', ToolSchema);
  const xposts = parseArray('xposts.json', XPostSchema);
  const sharedLinks = parseArray('shared-links.json', SharedLinkSchema);
  const alerts = parseArray('alerts.json', ConsumerAlertSchema);
  const aliases = parseArray('aliases.json', AliasSchema);
  const excluded = ExcludedDomainsSchema.parse(
    JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'excluded-domains.json'), 'utf8')),
  );
  const posts = loadPosts();

  const rawCompanies = [...sampleCompanies, ...manual, ...infra, ...watchlist, ...yc, ...banks];
  const merged = mergeCompanies(rawCompanies, aliases);

  const dataset: Dataset = {
    stories,
    deals,
    rawCompanies,
    companies: merged.companies,
    methods,
    tools,
    xposts,
    sharedLinks,
    alerts,
    postTopics: posts.map((p) => ({ slug: p.frontmatter.slug, topics: p.frontmatter.topics })),
  };
  const problems = checkAll(dataset, {
    humanReview: siteConfig.humanReview,
    mode: siteConfig.mode,
    excluded,
    mergeErrors: merged.errors,
    topicIds: TOPIC_IDS,
  });
  if (problems.length) throw new DataError(problems);

  const bySource = (src: string) => rawCompanies.filter((c) => sourceOf(c) === src && !c.sample).length;
  const report = [
    `stories ${stories.length} · deals ${deals.length} · companies ${merged.companies.length} (from ${rawCompanies.length} records) · methods ${methods.length} · tools ${tools.length} · x posts ${xposts.length} · shared links ${sharedLinks.length} · alerts ${alerts.length} · posts ${posts.length}`,
    `stories by section: ${NewsSection.options.map((sec) => `${sec} ${stories.filter((x) => x.section === sec).length}`).join(' · ')}`,
    `news mode ${siteConfig.mode}: headline-shaped ${stories.filter((x) => !x.summary).length} · AI-written ${stories.filter((x) => x.summary).length} · with a note ${stories.filter((x) => x.note).length} · story pages ${stories.filter((x) => x.note || x.summary).length}`,
    `company records by source: sample ${sampleCompanies.length} · manual ${manual.length} · infra ${infra.length} · watchlist ${watchlist.length} · yc-directory ${yc.length} · ${bankFile} ${banks.length} (fed-lbr ${bySource('fed-lbr')}, fdic ${bySource('fdic')}, manual ${banks.filter((b) => b.source === 'manual').length})`,
    `sample records: ${[...stories, ...deals, ...sampleCompanies, ...tools, ...xposts, ...sharedLinks, ...alerts].filter((r) => r.sample).length}`,
  ];

  cache = { ...dataset, posts, report, mergeLog: merged.log };
  return cache;
}

/** Throws DataError on any problem. Used by scripts/validate.ts and the build. */
export function validateAll(): { report: string[]; mergeLog: string[] } {
  const l = load();
  return { report: l.report, mergeLog: l.mergeLog };
}

// ── Visibility ──────────────────────────────────────────────────────────────
const isProd = process.env.NODE_ENV === 'production';
function visible<T extends { sample: boolean }>(items: T[]): T[] {
  return siteConfig.showSamples ? items : items.filter((i) => !i.sample);
}

/** Stories: real ones always; samples only while both `showSamples` and `showSampleStories` are on. */
export function storyVisible(s: { sample: boolean }, cfg = siteConfig): boolean {
  return !s.sample || (cfg.showSamples && cfg.showSampleStories);
}

// ── Getters ─────────────────────────────────────────────────────────────────
export const getStories = (): Story[] => load().stories.filter((s) => storyVisible(s));
export const getStory = (slug: string) => getStories().find((s) => s.slug === slug);
export const getDeals = (): Deal[] =>
  visible(load().deals).sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id),
  );
export const getDeal = (id: string) => getDeals().find((d) => d.id === id);
export const getCompanies = (): Company[] => visible(load().companies);
let companyIdx: Map<string, Company> | null = null;
/** Looks up by slug or by any alias slug a merged record absorbed. */
export function getCompany(slug: string): Company | undefined {
  if (!companyIdx) companyIdx = companyIndex(getCompanies());
  return companyIdx.get(slug);
}
export const getMethods = (): Method[] => load().methods;
export const getMethod = (slug: string) => getMethods().find((m) => m.slug === slug);
export const getTools = (): Tool[] => visible(load().tools);
export const getXPosts = (): XPost[] =>
  visible(load().xposts).sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt));
export const getSharedLinks = (): SharedLink[] =>
  visible(load().sharedLinks).sort((a, b) => b.shareCount - a.shareCount);
export const getAlerts = (): ConsumerAlert[] =>
  visible(load().alerts).sort((a, b) => (a.date < b.date ? 1 : -1));

/**
 * Drafts render in `pnpm dev` only; they are excluded from the build, RSS, sitemap and search.
 * `SHOW_DRAFTS=1 pnpm build` makes a private preview build that includes them (labeled DRAFT).
 */
export const showDrafts = (): boolean => !isProd || process.env.SHOW_DRAFTS === '1';
export const getPosts = (): Post[] => load().posts.filter((p) => showDrafts() || !p.frontmatter.draft);
export const getPost = (slug: string) => getPosts().find((p) => p.frontmatter.slug === slug);

/** On X renders in production only when enabled; in dev it shows SAMPLE data for layout review. */
export const showOnX = (): boolean => siteConfig.x.enabled || !isProd;
