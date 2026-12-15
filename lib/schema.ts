/**
 * Data model (§6). Zod schemas are the single source of truth; types are inferred.
 * The pipeline (Part B) exports JSON Schema from these into pipeline/schema/.
 */
import { z } from 'zod';
import { TOPIC_IDS } from '@/content/topics';

// ── Enums ───────────────────────────────────────────────────────────────────
export const SourceLabel = z.enum([
  'peer-reviewed',
  'preprint',
  'company',
  'press',
  'regulator',
  'filing',
  'x-post',
]);
export const ClaimLabel = z.enum(['filed', 'company-reported', 'reportedly', 'unverified']);
/**
 * Added 2026-12-14: 'decision' (an FOMC rate decision, a FERC order), 'data-release' (CPI, jobs, EIA data) and
 * 'research' (agency staff research such as Fed FEDS Notes, which moved from Papers to Regulation; Merik).
 */
export const RegStatus = z.enum([
  'proposed',
  'final-rule',
  'guidance',
  'enforcement',
  'speech',
  'decision',
  'data-release',
  'research',
]);
export const Segment = z.enum([
  'lending',
  'payments',
  'wealth',
  'banking',
  'fraud-risk',
  'data-infra',
  'insurance',
  'crypto',
  'networks',
  'big-tech',
  'incumbents',
]);
/**
 * Deal types. AI-infrastructure types added 2026-12-14 (pivot Phase 5): capacity leases, power purchase agreements,
 * chip supply agreements, capital spending plans and financings. The fintech types stay for Personal Finance deals.
 */
export const DealType = z.enum([
  'capacity-lease',
  'ppa',
  'chip-supply',
  'capex',
  'financing',
  'funding',
  'acquisition',
  'merger',
  'ipo',
  'partnership',
  'charter-license',
]);
export const DealStatus = z.enum(['announced', 'pending-approval', 'closed', 'terminated']);
/**
 * AI-infrastructure pivot (2026-12-14): `infra` is new; `models` replaces `ai-tech`; Your Money (`money`) absorbs
 * `fintech` and `companies`. Old ids live on only as forwarding pages (LEGACY_SECTION_PATHS in lib/labels.ts).
 */
export const NewsSection = z.enum(['infra', 'models', 'papers', 'money', 'regulation', 'on-x']);
/** AI-infrastructure topics. Required on `infra` stories and only there (invariant 10). */
export const AiTopic = z.enum([
  'data-centers',
  'chips',
  'power-grid',
  'capex-financing',
  'neoclouds',
  'policy',
]);
export const MoneyTopic = z.enum([
  'rates-savings',
  'credit-cards',
  'credit-scores',
  'loans-mortgages',
  'student-loans',
  'taxes',
  'retirement',
  'scams-fraud',
]);
export const ClassifiedBy = z.enum(['rules', 'llm', 'manual']);
export const MethodStatus = z.enum(['standard', 'emerging', 'debated']);
export const MethodStage = z.enum(['score', 'watch', 'advise', 'move', 'prove']);
/** Financial regulators, plus energy/infrastructure agencies and statistics offices (added 2026-12-14). */
export const Agency = z.enum([
  'cfpb',
  'sec',
  'fed',
  'occ',
  'fdic',
  'ftc',
  'finra',
  'irs',
  'treasury',
  'bls',
  'bea',
  'ferc',
  'doe',
  'eia',
  'nrc',
  'bis',
  'epa',
  'state',
]);
export const Venue = z.enum(['arxiv', 'ssrn', 'journal']);
export const FigureField = z.enum([
  'fundingTotal',
  'lastRound',
  'valuation',
  'assets',
  'partners',
  'founded',
]);
export const TopicIdSchema = z.enum(TOPIC_IDS);
export const CompanySource = z.enum(['yc-directory', 'watchlist', 'fed-lbr', 'fdic', 'manual', 'infra']);
/** AI-infrastructure Directory categories (pivot Phase 5; the appendix codes HYP, CHIP, … in the pivot brief). */
export const InfraCategory = z.enum([
  'hyperscaler',
  'chips',
  'equipment',
  'utility',
  'neocloud',
  'miner',
  'reit',
  'operator',
  'capital',
  'lab',
  'chip-startup',
  'power-startup',
  'cooling-startup',
  'inference-startup',
]);
/** public = listed somewhere; subsidiary = owned by one parent company; private = neither. */
export const ListingStatus = z.enum(['public', 'private', 'subsidiary']);
/** How the company reports to the SEC: domestic forms, foreign-issuer forms, Form D only, or not at all. */
export const SecMode = z.enum(['edgar', 'edgar-foreign', 'form-d', 'none']);
/** EDGAR form types a profile links to (each is an EDGAR filter; "424B" matches every 424B prospectus). */
export const FilingForm = z.enum(['10-K', '10-Q', '8-K', 'S-1', '424B', '20-F', '6-K', 'F-1', 'D']);
export const Tier = z.enum(['S', 'A', 'B', 'C', 'D']);

export type SourceLabel = z.infer<typeof SourceLabel>;
export type ClaimLabel = z.infer<typeof ClaimLabel>;
export type RegStatus = z.infer<typeof RegStatus>;
export type Segment = z.infer<typeof Segment>;
export type DealType = z.infer<typeof DealType>;
export type DealStatus = z.infer<typeof DealStatus>;
export type NewsSection = z.infer<typeof NewsSection>;
export type MoneyTopic = z.infer<typeof MoneyTopic>;
export type AiTopic = z.infer<typeof AiTopic>;
export type ClassifiedBy = z.infer<typeof ClassifiedBy>;
export type MethodStatus = z.infer<typeof MethodStatus>;
export type MethodStage = z.infer<typeof MethodStage>;
export type Agency = z.infer<typeof Agency>;
export type Venue = z.infer<typeof Venue>;
export type FigureField = z.infer<typeof FigureField>;
export type CompanySource = z.infer<typeof CompanySource>;
export type InfraCategory = z.infer<typeof InfraCategory>;
export type ListingStatus = z.infer<typeof ListingStatus>;
export type SecMode = z.infer<typeof SecMode>;
export type FilingForm = z.infer<typeof FilingForm>;
export type Tier = z.infer<typeof Tier>;

// ── Primitives ──────────────────────────────────────────────────────────────
/** ISO 8601 date-time with an explicit offset, e.g. 2026-12-08T15:07:00-05:00. */
export const IsoDateTime = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}:\d{2}|Z)$/,
    'ISO date-time with explicit offset',
  )
  .refine((s) => !Number.isNaN(Date.parse(s)), 'unparseable date-time');
/** Calendar date, YYYY-MM-DD. */
export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(s + 'T00:00:00Z')), 'invalid date');
export const Url = z.url({ protocol: /^https?$/ });
const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case slug');
const UsdInt = z.number().int().nonnegative();

// ── Story ───────────────────────────────────────────────────────────────────
export const EXCERPT_MAX_WORDS = 40;
export const EXCERPT_MAX_CHARS = 320;
export const NOTE_MAX_CHARS = 280;

export const StorySchema = z
  .strictObject({
    slug: Slug,
    /** In headline mode this is the publisher's own headline. */
    headline: z.string().min(1),
    /** AI mode only (writer output). Headline-mode stories show `excerpt` instead (invariant 12). */
    dek: z.string().min(1).optional(),
    /** AI mode only (invariant 12). */
    summary: z.string().min(1).optional(),
    /** AI mode only (invariant 12). */
    claims: z.array(z.strictObject({ text: z.string().min(1), label: ClaimLabel })).optional(),
    /** Plain text from the publisher's feed, ≤ 40 words / 320 chars (invariant 11). '' = headline only. */
    excerpt: z.string(),
    /** Merik's one-line take, labeled as his. Needs noteBy and reviewedBy. */
    note: z.string().min(1).max(NOTE_MAX_CHARS).optional(),
    noteBy: z.string().min(1).optional(),
    classifiedBy: ClassifiedBy,
    section: NewsSection,
    sourceLabel: SourceLabel,
    sourceName: z.string().min(1),
    sourceUrl: Url,
    sourceIcon: z.string().optional(),
    sourceTier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    publishedAt: IsoDateTime,
    /** Explicit score override; when absent, lib/rank.ts computes the score. */
    rank: z.number().optional(),
    topics: z.array(TopicIdSchema),
    segments: z.array(Segment),
    companies: z.array(z.string()),
    methods: z.array(z.string()).optional(),
    regStatus: RegStatus.optional(),
    agency: Agency.optional(),
    agencyName: z.string().optional(),
    authors: z.array(z.string()).optional(),
    venue: Venue.optional(),
    dealId: z.string().optional(),
    partlyVerified: z.strictObject({ detail: z.string().min(1) }).optional(),
    moneyTopic: MoneyTopic.optional(),
    /** AI Infrastructure only (invariant 10). */
    aiTopic: AiTopic.optional(),
    /** Models & Labs (AI mode): one line on why it matters, ≤ 160 chars (invariant 10). */
    whyItMatters: z.string().optional(),
    aiInvolved: z.boolean(),
    consumerImpact: z.number().int().min(0).max(10),
    score: z.number().optional(),
    reviewedBy: z.string().optional(),
    alsoCoveredBy: z.array(z.strictObject({ name: z.string(), url: Url })).optional(),
    sample: z.boolean(),
  })
  .superRefine((s, ctx) => {
    if (s.venue && s.section !== 'papers')
      ctx.addIssue({ code: 'custom', message: 'venue is for papers only' });
    if (s.agency === 'state' && !s.agencyName)
      ctx.addIssue({ code: 'custom', message: "agency 'state' needs agencyName" });
    if (s.section === 'regulation' && (!s.regStatus || !s.agency))
      ctx.addIssue({ code: 'custom', message: 'regulation stories need regStatus and agency' });
    if (s.note && (!s.noteBy?.trim() || !s.reviewedBy?.trim()))
      ctx.addIssue({ code: 'custom', message: 'a note needs noteBy and reviewedBy' });
    if (s.noteBy && !s.note) ctx.addIssue({ code: 'custom', message: 'noteBy without a note' });
  });
export type Story = z.infer<typeof StorySchema>;

// ── Deal ────────────────────────────────────────────────────────────────────
export const DealSchema = z.strictObject({
  id: Slug,
  date: IsoDate,
  type: DealType,
  companySlug: z.string(),
  counterpartySlug: z.string().optional(),
  status: DealStatus,
  round: z.string(),
  amount: UsdInt.nullable(),
  amountDisplay: z.string().optional(),
  valuation: UsdInt.nullable(),
  investors: z.array(z.strictObject({ name: z.string(), lead: z.boolean().optional() })),
  sourceUrl: Url,
  sourceLabel: SourceLabel,
  sample: z.boolean(),
});
export type Deal = z.infer<typeof DealSchema>;

// ── Company ─────────────────────────────────────────────────────────────────
export const FootnoteSchema = z.strictObject({
  n: z.number().int().positive(),
  title: z.string(),
  url: Url,
  accessed: IsoDate,
});
export type Footnote = z.infer<typeof FootnoteSchema>;

export const CompanySchema = z
  .looseObject({
    slug: Slug,
    name: z.string().min(1),
    /** Fintech segments (Personal Finance). AI-infrastructure records use `category` instead and may leave this empty. */
    segment: z.array(Segment),
    description: z.string().optional(),
    hq: z.object({ city: z.string().nullable(), state: z.string().nullable() }).nullable().optional(),
    founded: z.number().int().optional(),
    fundingTotal: z.strictObject({ value: UsdInt, footnote: z.number().int() }).nullable().optional(),
    lastRound: z
      .strictObject({ name: z.string(), date: IsoDate, footnote: z.number().int() })
      .nullable()
      .optional(),
    partners: z.array(z.strictObject({ name: z.string(), footnote: z.number().int() })),
    footnotes: z.array(FootnoteSchema),
    /** Absent or null = never checked. */
    lastChecked: IsoDate.nullable().optional(),
    unconfirmed: z.array(z.string()),
    undisclosed: z.array(FigureField).optional(),
    addedAt: IsoDate,
    pinned: z.boolean().optional(),
    sample: z.boolean(),
    // Real-company datasets (§7a)
    source: CompanySource.optional(),
    sources: z.array(z.string()).optional(),
    group: z.string().optional(),
    ticker: z.string().nullable().optional(),
    products: z.array(z.string()).optional(),
    watchFor: z.array(z.string()).optional(),
    aiNative: z.boolean().optional(),
    audience: z.enum(['consumer', 'business', 'mixed']).optional(),
    oneLiner: z.string().optional(),
    website: z.string().nullable().optional(),
    ycBatch: z.string().optional(),
    teamSize: z.number().int().nullable().optional(),
    consumerFacing: z.enum(['yes', 'limited', 'no', 'unknown']).optional(),
    charter: z.string().optional(),
    holdingCompany: z.string().nullable().optional(),
    assets: z
      .strictObject({
        valueMillions: z.number().nonnegative(),
        display: z.string().optional(),
        asOf: z.string(),
        footnote: z.number().int(),
      })
      .nullable()
      .optional(),
    fedRank: z.number().int().nullable().optional(),
    // AI-infrastructure Directory (companies.infra.json, pivot Phase 5). No figures: facts only, each with a footnote.
    category: InfraCategory.optional(),
    status: ListingStatus.optional(),
    exchange: z.string().nullable().optional(),
    secMode: SecMode.optional(),
    /** EDGAR CIK, 10 digits with leading zeros. */
    cik: z
      .string()
      .regex(/^\d{10}$/, '10-digit CIK')
      .optional(),
    /** The company's name on EDGAR, when it differs in form from `name`. */
    edgarName: z.string().optional(),
    /** Listed within the last 3 years: the profile also links the IPO registration and 424B prospectuses. */
    newIssuer: z.boolean().optional(),
    /** EDGAR form filters the profile links to. */
    filings: z.array(FilingForm).optional(),
    /** Delisted or acquired: link the EDGAR archive of past filings. */
    pastFilings: z.boolean().optional(),
    parent: z.strictObject({ name: z.string().min(1), slug: z.string().optional() }).optional(),
    /** Sourced ownership note for a private company (e.g. "Owned by …"). */
    ownership: z.string().optional(),
    formerNames: z.array(z.string()).optional(),
    /** REITs: where the company publishes its quarterly supplemental package. */
    supplementalUrl: Url.optional(),
    /** Footnote numbers for the facts above. */
    listingFootnote: z.number().int().optional(),
    edgarFootnote: z.number().int().optional(),
    statusFootnote: z.number().int().optional(),
    nameFootnote: z.number().int().optional(),
    /** Result of the one-time homepage check (ok, robots = robots.txt disallows bots, blocked = bot challenge). */
    websiteCheck: z.enum(['ok', 'robots', 'blocked']).optional(),
    // Set by the loader/merge, not by data files
    aliases: z.array(z.string()).optional(),
    bulkImport: z.boolean().optional(),
    segmentAuto: z.boolean().optional(),
  })
  .superRefine((c, ctx) => {
    if (!c.segment.length && !c.category && !c.pinned)
      ctx.addIssue({ code: 'custom', message: 'a company needs a segment or an AI-infrastructure category' });
    if ((c.filings?.length || c.pastFilings) && !c.cik)
      ctx.addIssue({ code: 'custom', message: 'filing links need a cik' });
    if (c.status === 'subsidiary' && !c.parent)
      ctx.addIssue({ code: 'custom', message: "status 'subsidiary' needs a parent" });
    for (const k of ['listingFootnote', 'edgarFootnote', 'statusFootnote', 'nameFootnote'] as const) {
      const n = c[k];
      if (n !== undefined && !c.footnotes.some((f) => f.n === n))
        ctx.addIssue({ code: 'custom', message: `${k} ${n} has no footnote` });
    }
  });
export type Company = z.infer<typeof CompanySchema>;

/** Raw watchlist row (companies.watchlist.json): a curated list with no figures. */
export const WatchlistRowSchema = z.looseObject({
  name: z.string(),
  slug: Slug,
  group: z.string(),
  segment: z.array(Segment).min(1),
  ticker: z.string().nullable().optional(),
  products: z.array(z.string()).default([]),
  watchFor: z.array(z.string()).default([]),
  note: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
});

// ── Method, Tool, XPost, SharedLink ─────────────────────────────────────────
export const MethodSchema = z.strictObject({
  slug: Slug,
  name: z.string(),
  stage: MethodStage,
  status: MethodStatus,
  definition: z.string(),
  body: z.string(),
  debate: z.string().optional(),
  regulators: z.array(z.string()),
});
export type Method = z.infer<typeof MethodSchema>;

export const ToolSchema = z.strictObject({
  slug: Slug,
  name: z.string(),
  does: z.string(),
  segment: Segment,
  points: z.strictObject({
    reach: z.number().int().min(0).max(40),
    independent: z.number().int().min(0).max(30),
    transparency: z.number().int().min(0).max(30),
  }),
  total: z.number().int().min(0).max(100),
  tier: Tier,
  regulatedProvider: z.boolean(),
  lastChecked: IsoDate,
  sample: z.boolean(),
});
export type Tool = z.infer<typeof ToolSchema>;

export const XPostSchema = z.strictObject({
  id: z.string(),
  handle: z.string(),
  name: z.string(),
  role: z.string(),
  summary: z.string(),
  url: Url,
  postedAt: IsoDateTime,
  sample: z.boolean(),
});
export type XPost = z.infer<typeof XPostSchema>;

export const SharedLinkSchema = z.strictObject({
  title: z.string(),
  domain: z.string(),
  url: Url,
  shareCount: z.number().int().nonnegative(),
  date: IsoDate,
  sample: z.boolean(),
});
export type SharedLink = z.infer<typeof SharedLinkSchema>;

/** "Official consumer alerts" rail on Your Money (CFPB consumer blog, FTC Consumer Alerts, IRS newsroom). */
export const ConsumerAlertSchema = z.strictObject({
  title: z.string(),
  agency: z.enum(['cfpb', 'ftc', 'irs']),
  url: Url,
  date: IsoDate,
  sample: z.boolean(),
});
export type ConsumerAlert = z.infer<typeof ConsumerAlertSchema>;

// ── Posts ───────────────────────────────────────────────────────────────────
export const PostFrontmatterSchema = z.strictObject({
  title: z.string(),
  dek: z.string(),
  date: IsoDate,
  slug: Slug,
  cover: z.string(),
  topics: z.array(TopicIdSchema),
  readingTime: z.number().int().positive().optional(),
  draft: z.boolean().optional(),
  // Part B (newsletter) fields — accepted now so the CMS can add them without a schema change.
  channel: z.enum(['site', 'newsletter', 'both']).optional(),
  edition: z.enum(['daily', 'weekly', 'special']).optional(),
  sendStatus: z.enum(['draft', 'ready', 'sent']).optional(),
});
export type PostFrontmatter = z.infer<typeof PostFrontmatterSchema>;

// ── Aliases & excluded domains ─────────────────────────────────────────────
export const AliasSchema = z.strictObject({
  slug: z.string(),
  aliasOf: z.string(),
  note: z.string().optional(),
});
export type Alias = z.infer<typeof AliasSchema>;
export const ExcludedDomainsSchema = z.strictObject({
  note: z.string().optional(),
  domains: z.array(z.strictObject({ domain: z.string(), name: z.string(), reason: z.string() })),
  discoveryDomains: z.array(z.string()).default([]),
});
export type ExcludedDomains = z.infer<typeof ExcludedDomainsSchema>;
