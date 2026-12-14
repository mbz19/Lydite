/**
 * Build-time invariants (§12). Each returns human-readable errors; lib/data.ts throws if any exist,
 * which fails `next build`. Pure functions so tests can feed them broken fixtures.
 */
import type {
  Company,
  ConsumerAlert,
  Deal,
  ExcludedDomains,
  Launch,
  Method,
  SharedLink,
  Story,
  Tool,
  XPost,
} from './schema';
import { EXCERPT_MAX_CHARS, EXCERPT_MAX_WORDS } from './schema';
import { countWords } from './excerpt';
import { computeTier, sumPoints } from './tier';
import { normalizeDomain } from './merge';
import { LEGACY_SECTION_PATHS, SECTION_PATHS } from './labels';

export interface Dataset {
  stories: Story[];
  deals: Deal[];
  /** Company records before merging (one per source row). */
  rawCompanies: Company[];
  /** Company records after merging. */
  companies: Company[];
  methods: Method[];
  tools: Tool[];
  launches: Launch[];
  xposts: XPost[];
  sharedLinks: SharedLink[];
  alerts: ConsumerAlert[];
  postTopics?: { slug: string; topics: string[] }[];
}

export type NewsMode = 'headline' | 'ai';

export interface InvariantConfig {
  humanReview: boolean;
  /** siteConfig.mode; defaults to 'headline'. */
  mode?: NewsMode;
  excluded: ExcludedDomains;
  mergeErrors?: string[];
  topicIds: readonly string[];
}

/** Story slugs that would collide with a /news section page, current or retired (it was missing 'ai-tech'). */
const RESERVED_STORY_SLUGS = new Set(
  [...Object.values(SECTION_PATHS), ...Object.keys(LEGACY_SECTION_PATHS)].map((p) =>
    p.replace(/^\/news\//, ''),
  ),
);

export function isExampleUrl(url: string): boolean {
  const host = normalizeDomain(url);
  return host === 'example.com' || host.endsWith('.example.com');
}

/** Host match (with subdomains). An entry with a path ("cnbc.com/select") also requires that path prefix. */
function hostMatches(url: string, domain: string): boolean {
  const host = normalizeDomain(url);
  const [d0, ...pathParts] = domain
    .toLowerCase()
    .replace(/^www\./, '')
    .split('/');
  if (!(host === d0 || host.endsWith('.' + d0))) return false;
  if (!pathParts.length) return true;
  let path = '';
  try {
    path = new URL(url).pathname.toLowerCase();
  } catch {
    return false;
  }
  const want = '/' + pathParts.join('/');
  return path === want || path.startsWith(want + '/');
}

type Labeled = { kind: string; id: string; sample: boolean; urls: string[] };

function labeledRecords(d: Dataset): Labeled[] {
  return [
    ...d.stories.map((s) => ({
      kind: 'story',
      id: s.slug,
      sample: s.sample,
      urls: [s.sourceUrl, ...(s.alsoCoveredBy ?? []).map((a) => a.url)],
    })),
    ...d.deals.map((x) => ({ kind: 'deal', id: x.id, sample: x.sample, urls: [x.sourceUrl] })),
    ...d.rawCompanies.map((c) => ({
      kind: 'company',
      id: c.slug,
      sample: c.sample,
      urls: [...c.footnotes.map((f) => f.url), ...(c.website ? [c.website] : [])],
    })),
    ...d.launches.map((x) => ({ kind: 'launch', id: x.slug, sample: x.sample, urls: [x.sourceUrl] })),
    ...d.xposts.map((x) => ({ kind: 'x-post', id: x.id, sample: x.sample, urls: [x.url] })),
    ...d.sharedLinks.map((x) => ({ kind: 'shared-link', id: x.url, sample: x.sample, urls: [x.url] })),
    ...d.alerts.map((x) => ({ kind: 'alert', id: x.url, sample: x.sample, urls: [x.url] })),
  ];
}

/** 1. example.com ⇔ sample: true */
export function checkSampleLabeling(d: Dataset): string[] {
  const errs: string[] = [];
  for (const r of labeledRecords(d)) {
    const ex = r.urls.filter(isExampleUrl);
    if (ex.length && !r.sample)
      errs.push(`[1 sample labeling] ${r.kind} ${r.id} uses ${ex[0]} but is not sample: true`);
    const real = r.urls.filter((u) => !isExampleUrl(u));
    if (r.sample && real.length)
      errs.push(`[1 sample labeling] sample ${r.kind} ${r.id} uses a non-example.com URL ${real[0]}`);
  }
  return errs;
}

/** 2. Every company figure references an existing footnote. */
export function checkFootnotes(d: Dataset): string[] {
  const errs: string[] = [];
  for (const c of [...d.rawCompanies, ...d.companies]) {
    const ns = new Set(c.footnotes.map((f) => f.n));
    const need: [string, number][] = [];
    if (c.fundingTotal) need.push(['fundingTotal', c.fundingTotal.footnote]);
    if (c.lastRound) need.push(['lastRound', c.lastRound.footnote]);
    if (c.assets) need.push(['assets', c.assets.footnote]);
    c.partners.forEach((p) => need.push([`partners[${p.name}]`, p.footnote]));
    for (const [field, n] of need) {
      if (!ns.has(n)) errs.push(`[2 footnotes] ${c.slug}.${field} cites footnote ${n}, which does not exist`);
    }
  }
  // Raw and merged lists both hold every unmerged record; report each problem once.
  return [...new Set(errs)];
}

/** 3. No invented figures on real companies from watchlist or YC. */
export function checkNoInventedFigures(d: Dataset): string[] {
  const errs: string[] = [];
  for (const c of d.rawCompanies) {
    if (c.source !== 'watchlist' && c.source !== 'yc-directory') continue;
    const bad = [
      c.fundingTotal ? 'fundingTotal' : null,
      c.lastRound ? 'lastRound' : null,
      c.assets ? 'assets' : null,
      c.partners.length ? 'partners' : null,
    ].filter(Boolean);
    if (bad.length)
      errs.push(
        `[3 no invented figures] ${c.source} record ${c.slug} carries ${bad.join(', ')}; ` +
          `figures may only come from companies.manual.json with footnotes`,
      );
  }
  return errs;
}

/** 4. Sample stories and deals reference only sample companies. */
export function checkSampleIsolation(d: Dataset): string[] {
  const errs: string[] = [];
  const bySlug = companyIndex(d.companies);
  for (const s of d.stories) {
    if (!s.sample) continue;
    for (const slug of s.companies) {
      const c = bySlug.get(slug);
      if (c && !c.sample)
        errs.push(`[4 sample isolation] sample story ${s.slug} references real company ${slug}`);
    }
  }
  for (const x of d.deals) {
    if (!x.sample) continue;
    for (const slug of [x.companySlug, x.counterpartySlug].filter(Boolean) as string[]) {
      const c = bySlug.get(slug);
      if (c && !c.sample)
        errs.push(`[4 sample isolation] sample deal ${x.id} references real company ${slug}`);
    }
  }
  for (const l of d.launches) {
    const c = bySlug.get(l.companySlug);
    if (l.sample && c && !c.sample)
      errs.push(`[4 sample isolation] sample launch ${l.slug} references real company ${l.companySlug}`);
  }
  return errs;
}

/** 5. While humanReview is on, every non-sample story has reviewedBy. */
export function checkHumanReview(d: Dataset, humanReview: boolean): string[] {
  if (!humanReview) return [];
  return d.stories
    .filter((s) => !s.sample && !s.reviewedBy?.trim())
    .map(
      (s) =>
        `[5 human review] story ${s.slug} is not sample and has no reviewedBy (siteConfig.humanReview is true)`,
    );
}

/** 6. Tool total = sum of points; tier = computeTier(). */
export function checkTiers(d: Dataset): string[] {
  const errs: string[] = [];
  for (const t of d.tools) {
    const sum = sumPoints(t.points);
    if (sum !== t.total)
      errs.push(`[6 tier consistency] tool ${t.slug} total ${t.total} ≠ sum of points ${sum}`);
    const tier = computeTier(t.total, t.regulatedProvider);
    if (tier !== t.tier) errs.push(`[6 tier consistency] tool ${t.slug} tier ${t.tier} ≠ computed ${tier}`);
  }
  return errs;
}

export function companyIndex(companies: Company[]): Map<string, Company> {
  const m = new Map<string, Company>();
  for (const c of companies) {
    m.set(c.slug, c);
    for (const a of c.aliases ?? []) m.set(a, c);
  }
  return m;
}

/** 7. Referential integrity. */
export function checkReferences(d: Dataset, topicIds: readonly string[]): string[] {
  const errs: string[] = [];
  const companies = companyIndex(d.companies);
  const deals = new Set(d.deals.map((x) => x.id));
  const methods = new Set(d.methods.map((m) => m.slug));
  const topics = new Set(topicIds);

  const seen = new Set<string>();
  for (const s of d.stories) {
    if (seen.has(s.slug)) errs.push(`[7 references] duplicate story slug ${s.slug}`);
    seen.add(s.slug);
    if (RESERVED_STORY_SLUGS.has(s.slug))
      errs.push(`[7 references] story slug ${s.slug} collides with a /news section`);
    s.companies.forEach(
      (c) => !companies.has(c) && errs.push(`[7 references] story ${s.slug} → unknown company ${c}`),
    );
    (s.methods ?? []).forEach(
      (m) => !methods.has(m) && errs.push(`[7 references] story ${s.slug} → unknown method ${m}`),
    );
    if (s.dealId && !deals.has(s.dealId))
      errs.push(`[7 references] story ${s.slug} → unknown deal ${s.dealId}`);
    s.topics.forEach(
      (t) => !topics.has(t) && errs.push(`[7 references] story ${s.slug} → unknown topic ${t}`),
    );
  }
  const dealSeen = new Set<string>();
  for (const x of d.deals) {
    if (dealSeen.has(x.id)) errs.push(`[7 references] duplicate deal id ${x.id}`);
    dealSeen.add(x.id);
    if (!companies.has(x.companySlug))
      errs.push(`[7 references] deal ${x.id} → unknown company ${x.companySlug}`);
    if (x.counterpartySlug && !companies.has(x.counterpartySlug))
      errs.push(`[7 references] deal ${x.id} → unknown counterparty ${x.counterpartySlug}`);
  }
  for (const l of d.launches) {
    if (!companies.has(l.companySlug))
      errs.push(`[7 references] launch ${l.slug} → unknown company ${l.companySlug}`);
  }
  for (const p of d.postTopics ?? []) {
    p.topics.forEach(
      (t) => !topics.has(t) && errs.push(`[7 references] post ${p.slug} → unknown topic ${t}`),
    );
  }
  const slugSeen = new Map<string, number>();
  d.companies.forEach((c) => slugSeen.set(c.slug, (slugSeen.get(c.slug) ?? 0) + 1));
  for (const [slug, n] of slugSeen)
    if (n > 1) errs.push(`[7 references] duplicate company slug ${slug} after merge`);
  return errs;
}

/** 9. Deal sourcing. */
export function checkDealSourcing(d: Dataset, excluded: ExcludedDomains): string[] {
  const errs: string[] = [];
  for (const x of d.deals) {
    if (x.sourceLabel === 'x-post') errs.push(`[9 deal sourcing] deal ${x.id} uses an X post as its source`);
    const hit = excluded.domains.find((e) => hostMatches(x.sourceUrl, e.domain));
    if (hit)
      errs.push(
        `[9 deal sourcing] deal ${x.id} cites ${hit.name} (${hit.domain}), which is excluded: ${hit.reason}`,
      );
    const disc = excluded.discoveryDomains.find((dom) => hostMatches(x.sourceUrl, dom));
    if (disc) errs.push(`[9 deal sourcing] deal ${x.id} cites a discovery-only source (${disc})`);
    if (/(^|\.)(x|twitter)\.com$/.test(normalizeDomain(x.sourceUrl)))
      errs.push(`[9 deal sourcing] deal ${x.id} cites X/Twitter`);
  }
  return errs;
}

/**
 * 10. Topic completeness (AI-infrastructure pivot, 2026-12-14; was "AI & Tech completeness").
 * aiTopic (an infrastructure topic) is required on every `infra` story and allowed only there. whyItMatters is
 * ≤ 160 chars wherever it appears, and required in AI mode on AI-written `models` stories (those with a summary),
 * the successor of `ai-tech`, so switching modes never invalidates headline-mode stories already published.
 */
export const WHY_IT_MATTERS_MAX = 160;
export function checkAiTech(d: Dataset, mode: NewsMode = 'headline'): string[] {
  const errs: string[] = [];
  for (const s of d.stories) {
    if (s.section === 'infra' && !s.aiTopic)
      errs.push(`[10 topics] story ${s.slug} is in AI Infrastructure but has no aiTopic`);
    if (s.section !== 'infra' && s.aiTopic)
      errs.push(`[10 topics] story ${s.slug} sets aiTopic but its section is ${s.section}, not infra`);
    const why = s.whyItMatters?.trim() ?? '';
    if (why.length > WHY_IT_MATTERS_MAX)
      errs.push(
        `[10 topics] story ${s.slug} whyItMatters is ${why.length} chars (max ${WHY_IT_MATTERS_MAX})`,
      );
    else if (!why && mode === 'ai' && s.section === 'models' && s.summary)
      errs.push(`[10 topics] story ${s.slug} is an AI-written Models & Labs story but has no whyItMatters`);
  }
  return errs;
}

/** 11. Excerpt limit: ≤ 40 words and ≤ 320 chars on every non-sample story. */
export function checkExcerpts(d: Dataset): string[] {
  const errs: string[] = [];
  for (const s of d.stories) {
    if (s.sample) continue;
    const words = countWords(s.excerpt);
    if (words > EXCERPT_MAX_WORDS)
      errs.push(`[11 excerpt] story ${s.slug} excerpt is ${words} words (max ${EXCERPT_MAX_WORDS})`);
    if (s.excerpt.length > EXCERPT_MAX_CHARS)
      errs.push(
        `[11 excerpt] story ${s.slug} excerpt is ${s.excerpt.length} chars (max ${EXCERPT_MAX_CHARS})`,
      );
  }
  return errs;
}

/**
 * 12. Headline-mode purity. In headline mode a non-sample story carries none of the AI pipeline's output
 * (summary, claims, whyItMatters, and also dek and partlyVerified, which only the writer and checker produce),
 * and was not classified by an LLM.
 */
const AI_ONLY_FIELDS = ['summary', 'claims', 'whyItMatters', 'dek', 'partlyVerified'] as const;
export function checkHeadlineMode(d: Dataset, mode: NewsMode = 'headline'): string[] {
  if (mode !== 'headline') return [];
  const errs: string[] = [];
  for (const s of d.stories) {
    if (s.sample) continue;
    const present = AI_ONLY_FIELDS.filter((f) => s[f] !== undefined);
    if (present.length)
      errs.push(`[12 headline mode] story ${s.slug} has AI-mode fields: ${present.join(', ')}`);
    if (s.classifiedBy === 'llm')
      errs.push(`[12 headline mode] story ${s.slug} has classifiedBy 'llm' in headline mode`);
  }
  return errs;
}

export function checkAll(d: Dataset, cfg: InvariantConfig): string[] {
  return [
    ...checkSampleLabeling(d),
    ...checkFootnotes(d),
    ...checkNoInventedFigures(d),
    ...checkSampleIsolation(d),
    ...checkHumanReview(d, cfg.humanReview),
    ...checkTiers(d),
    ...checkReferences(d, cfg.topicIds),
    ...(cfg.mergeErrors ?? []).map((e) => `[8 merge safety] ${e}`),
    ...checkDealSourcing(d, cfg.excluded),
    ...checkAiTech(d, cfg.mode),
    ...checkExcerpts(d),
    ...checkHeadlineMode(d, cfg.mode),
  ];
}
