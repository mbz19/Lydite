/**
 * Provisional topic list (§6). Merik will consolidate later; keep it as config.
 * Each personal-finance MoneyTopic id and each AI-infrastructure AiTopic id is also a TopicId (same string).
 * The fintech-era topics stay so their /topics/[id] URLs keep working (AI-infrastructure pivot, 2026-12-14).
 */
export const TOPICS = [
  // AI-infrastructure topics (same ids as AiTopic)
  { id: 'data-centers', label: 'Data Centers', provisional: true },
  { id: 'chips', label: 'Chips', provisional: true },
  { id: 'power-grid', label: 'Power & Grid', provisional: true },
  { id: 'capex-financing', label: 'Capex & Financing', provisional: true },
  { id: 'neoclouds', label: 'Neoclouds', provisional: true },
  { id: 'policy', label: 'Policy', provisional: true },
  { id: 'aml', label: 'AML', provisional: true },
  { id: 'banking', label: 'Banking', provisional: true },
  { id: 'blockchain', label: 'Blockchain', provisional: true },
  { id: 'crypto', label: 'Crypto', provisional: true },
  { id: 'fintech', label: 'Fintech', provisional: true },
  { id: 'insurtech', label: 'Insurtech', provisional: true },
  { id: 'lending', label: 'Lending', provisional: true },
  { id: 'open-banking', label: 'Open Banking', provisional: true },
  { id: 'payments', label: 'Payments', provisional: true },
  { id: 'platform-as-a-service', label: 'Platform-as-a-Service', provisional: true },
  { id: 'regulation', label: 'Regulation', provisional: true },
  { id: 'technology', label: 'Technology', provisional: true },
  { id: 'user-experience', label: 'User Experience', provisional: true },
  { id: 'funding', label: 'Funding', provisional: true },
  { id: 'interviews', label: 'Interviews', provisional: true },
  { id: 'ai', label: 'AI', provisional: true }, // Merik's AI essays are Posts tagged `ai`
  // Personal-finance topics (same ids as MoneyTopic)
  { id: 'rates-savings', label: 'Rates & Savings', provisional: true },
  { id: 'credit-cards', label: 'Credit Cards', provisional: true },
  { id: 'credit-scores', label: 'Credit Scores', provisional: true },
  { id: 'loans-mortgages', label: 'Loans & Mortgages', provisional: true },
  { id: 'student-loans', label: 'Student Loans', provisional: true },
  { id: 'taxes', label: 'Taxes', provisional: true },
  { id: 'retirement', label: 'Retirement', provisional: true },
  { id: 'scams-fraud', label: 'Scams & Fraud', provisional: true },
] as const;

export type TopicId = (typeof TOPICS)[number]['id'];
export const TOPIC_IDS = TOPICS.map((t) => t.id) as [TopicId, ...TopicId[]];
