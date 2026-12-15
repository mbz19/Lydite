/**
 * One map from every enum id to its display label (§6). Every chip, table and tag reads from here.
 */
import type {
  AiTopic,
  Agency,
  ClaimLabel,
  DealStatus,
  DealType,
  InfraCategory,
  ListingStatus,
  MethodStage,
  MethodStatus,
  MoneyTopic,
  NewsSection,
  RegStatus,
  Segment,
  SourceLabel,
  Venue,
} from './schema';
import { TOPICS, type TopicId } from '@/content/topics';

export const SEGMENT_LABELS: Record<Segment, string> = {
  lending: 'Lending',
  payments: 'Payments',
  wealth: 'Wealth',
  banking: 'Banking',
  'fraud-risk': 'Fraud & Risk',
  'data-infra': 'Data Infra',
  insurance: 'Insurance',
  crypto: 'Crypto',
  networks: 'Networks',
  'big-tech': 'Big Tech',
  incumbents: 'Banks',
};
/** Chip order used by Deals, Directory and the home Companies section. */
export const SEGMENT_ORDER: Segment[] = [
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
];

export const SOURCE_LABELS: Record<SourceLabel, string> = {
  'peer-reviewed': 'Peer-reviewed',
  preprint: 'Preprint',
  company: 'Company',
  press: 'Press',
  regulator: 'Regulator',
  filing: 'Filing',
  'x-post': 'X post',
};

export const CLAIM_LABELS: Record<ClaimLabel, string> = {
  filed: 'Filed',
  'company-reported': 'Company-reported',
  reportedly: 'Reportedly',
  unverified: 'Unverified',
};

export const REG_STATUS_LABELS: Record<RegStatus, string> = {
  proposed: 'Proposed',
  'final-rule': 'Final rule',
  guidance: 'Guidance',
  enforcement: 'Enforcement',
  speech: 'Speech',
  decision: 'Decision',
  'data-release': 'Data release',
  research: 'Research',
};

export const SECTION_LABELS: Record<NewsSection, string> = {
  infra: 'AI Infrastructure',
  models: 'Models & Labs',
  papers: 'Papers',
  money: 'Your Money',
  regulation: 'Regulation',
  'on-x': 'On X',
};
export const SECTION_PATHS: Record<NewsSection, string> = {
  infra: '/news/infrastructure',
  models: '/news/models',
  papers: '/news/papers',
  money: '/news/money',
  regulation: '/news/regulation',
  'on-x': '/news/on-x',
};
/**
 * Retired section URLs (AI-infrastructure pivot, 2026-12-14) and where they now forward. Each one builds a small
 * noindex page that redirects (GitHub Pages has no server redirects), so no published URL breaks.
 */
export const LEGACY_SECTION_PATHS: Record<string, string> = {
  '/news/fintech': '/personal-finance/fintech',
  '/news/ai-tech': '/news/models',
  '/news/companies': '/directory',
};
/** Which desk a section belongs to: the AI-infrastructure beat or Personal Finance. */
export type Desk = 'ai' | 'pf';
export const SECTION_DESK: Record<NewsSection, Desk> = {
  infra: 'ai',
  models: 'ai',
  papers: 'ai',
  money: 'pf',
  regulation: 'pf',
  'on-x': 'ai',
};
export const deskOf = (section: NewsSection): Desk => SECTION_DESK[section];

export const MONEY_TOPIC_LABELS: Record<MoneyTopic, string> = {
  'rates-savings': 'Rates & Savings',
  'credit-cards': 'Credit Cards',
  'credit-scores': 'Credit Scores',
  'loans-mortgages': 'Loans & Mortgages',
  'student-loans': 'Student Loans',
  taxes: 'Taxes',
  retirement: 'Retirement',
  'scams-fraud': 'Scams & Fraud',
};
export const MONEY_TOPIC_ORDER = Object.keys(MONEY_TOPIC_LABELS) as MoneyTopic[];

/** AI-infrastructure topics (the `aiTopic` field). */
export const AI_TOPIC_LABELS: Record<AiTopic, string> = {
  'data-centers': 'Data Centers',
  chips: 'Chips',
  'power-grid': 'Power & Grid',
  'capex-financing': 'Capex & Financing',
  neoclouds: 'Neoclouds',
  policy: 'Policy',
};
export const AI_TOPIC_ORDER = Object.keys(AI_TOPIC_LABELS) as AiTopic[];
/** Topic ids that place a paper under Personal Finance: the money topics plus the fintech-era finance topics. */
export const PF_TOPIC_IDS: TopicId[] = [
  ...MONEY_TOPIC_ORDER,
  'aml',
  'banking',
  'blockchain',
  'crypto',
  'fintech',
  'insurtech',
  'lending',
  'open-banking',
  'payments',
  'regulation',
];

export const AGENCY_LABELS: Record<Agency, string> = {
  cfpb: 'CFPB',
  sec: 'SEC',
  fed: 'Fed',
  occ: 'OCC',
  fdic: 'FDIC',
  ftc: 'FTC',
  finra: 'FINRA',
  irs: 'IRS',
  treasury: 'Treasury',
  bls: 'BLS',
  bea: 'BEA',
  ferc: 'FERC',
  doe: 'DOE',
  eia: 'EIA',
  nrc: 'NRC',
  bis: 'Commerce (BIS)',
  epa: 'EPA',
  state: 'States',
};
/**
 * Regulation chips (Personal Finance: anything governmental about money). Other agencies appear under All;
 * energy agencies (FERC, DOE, NRC…) belong to AI Infrastructure's policy topic, not this section.
 */
export const AGENCY_CHIPS: Agency[] = [
  'fed',
  'cfpb',
  'sec',
  'occ',
  'fdic',
  'ftc',
  'bls',
  'treasury',
  'state',
];

export const VENUE_LABELS: Record<Venue, string> = { arxiv: 'arXiv', ssrn: 'SSRN', journal: 'Journal' };

export const DEAL_TYPE_LABELS: Record<DealType, string> = {
  'capacity-lease': 'Capacity lease',
  ppa: 'Power purchase agreement',
  'chip-supply': 'Chip supply',
  capex: 'Capex plan',
  financing: 'Financing',
  funding: 'Funding',
  acquisition: 'Acquisition',
  merger: 'Merger',
  ipo: 'IPO',
  partnership: 'Partnership',
  'charter-license': 'Charter/License',
};
/** Deal types shown on each desk's chip row (AI Infrastructure first; the fintech types are Personal Finance). */
export const DEAL_TYPES_BY_DESK: Record<Desk, DealType[]> = {
  ai: ['capacity-lease', 'ppa', 'chip-supply', 'capex', 'financing', 'acquisition', 'ipo'],
  pf: ['funding', 'acquisition', 'merger', 'ipo', 'partnership', 'charter-license'],
};
export const DESK_LABELS: Record<Desk, string> = { ai: 'AI Infrastructure', pf: 'Personal Finance' };

export const INFRA_CATEGORY_LABELS: Record<InfraCategory, string> = {
  hyperscaler: 'Hyperscalers',
  chips: 'Chips & networking',
  equipment: 'Power & cooling equipment',
  utility: 'Utilities & power producers',
  neocloud: 'Neoclouds',
  miner: 'Miners turned AI hosts',
  reit: 'Data center REITs',
  operator: 'Data center operators',
  capital: 'Capital providers',
  lab: 'AI labs',
  'chip-startup': 'Chip startups',
  'power-startup': 'Power startups',
  'cooling-startup': 'Cooling startups',
  'inference-startup': 'Inference & storage startups',
};
export const INFRA_CATEGORY_ORDER = Object.keys(INFRA_CATEGORY_LABELS) as InfraCategory[];
export const LISTING_STATUS_LABELS: Record<ListingStatus, string> = {
  public: 'Public',
  private: 'Private',
  subsidiary: 'Subsidiary',
};

export const DEAL_STATUS_LABELS: Record<DealStatus, string> = {
  announced: 'Announced',
  'pending-approval': 'Pending approval',
  closed: 'Closed',
  terminated: 'Terminated',
};

export const METHOD_STATUS_LABELS: Record<MethodStatus, string> = {
  standard: 'Standard',
  emerging: 'Emerging',
  debated: 'Debated',
};
export const STAGE_LABELS: Record<MethodStage, { title: string; blurb: string; paperChip: string }> = {
  score: { title: 'Score It', blurb: 'deciding who gets credit', paperChip: 'Credit' },
  watch: { title: 'Watch It', blurb: 'stopping fraud and crime', paperChip: 'Fraud' },
  advise: { title: 'Advise It', blurb: 'helping people decide', paperChip: 'Advice' },
  move: { title: 'Move It', blurb: 'moving money', paperChip: 'Payments' },
  prove: { title: 'Prove It', blurb: "showing it's fair and safe", paperChip: 'Fairness' },
};
export const STAGE_ORDER: MethodStage[] = ['score', 'watch', 'advise', 'move', 'prove'];

export const AUDIENCE_LABELS = { consumer: 'Consumer', business: 'Business', mixed: 'Mixed' } as const;
export const CONSUMER_FACING_LABELS = {
  yes: 'Yes',
  limited: 'Limited',
  no: 'No',
  unknown: 'Unknown',
} as const;
export const COMPANY_SOURCE_LABELS = {
  'yc-directory': 'YC directory',
  watchlist: 'Lydite watchlist',
  'fed-lbr': 'Federal Reserve',
  fdic: 'FDIC',
  manual: 'Manual',
  infra: 'Lydite AI-infrastructure list (checked against SEC EDGAR and company sites)',
} as const;

const TOPIC_MAP = new Map<string, string>(TOPICS.map((t) => [t.id, t.label]));
export function topicLabel(id: TopicId | string): string {
  return TOPIC_MAP.get(id) ?? id;
}
