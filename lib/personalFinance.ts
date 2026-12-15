import type { MoneyTopic, NewsSection } from './schema';

/**
 * Personal Finance (pivot Phase 6): one section for Your Money, credit, fintech and regulation, with the Playbook.
 * Existing URLs keep their slugs (/news/money, /news/regulation, /playbook…); Credit and Fintech are new pages that
 * filter Your Money stories, so every story keeps a single section.
 */
export type PfGroup = 'money' | 'credit' | 'fintech' | 'regulation';

/** Money topics that make a Your Money story a Credit story. */
export const CREDIT_TOPICS: MoneyTopic[] = [
  'credit-cards',
  'credit-scores',
  'loans-mortgages',
  'student-loans',
];

export const PF_GROUP_LABELS: Record<PfGroup, string> = {
  money: 'Your Money',
  credit: 'Credit',
  fintech: 'Fintech',
  regulation: 'Regulation',
};

export const PF_GROUP_PATHS: Record<PfGroup, string> = {
  money: '/news/money',
  credit: '/personal-finance/credit',
  fintech: '/personal-finance/fintech',
  regulation: '/news/regulation',
};

type Pick = { section: NewsSection; moneyTopic?: MoneyTopic | null };

/** Credit: Your Money stories on cards, scores, loans and mortgages, or student loans. */
export const isCredit = (s: Pick) =>
  s.section === 'money' && !!s.moneyTopic && CREDIT_TOPICS.includes(s.moneyTopic);
/**
 * Fintech: Your Money stories with no consumer money topic, which is where the retired Fintech section's company and
 * industry stories went (funding, launches, payments, banks, crypto).
 */
export const isFintech = (s: Pick) => s.section === 'money' && !s.moneyTopic;

/** Whether a story belongs on a group's page. Your Money and Regulation are whole sections; the others filter money. */
export function inPfGroup(s: Pick, g: PfGroup): boolean {
  if (g === 'credit') return isCredit(s);
  if (g === 'fintech') return isFintech(s);
  return s.section === g;
}

/** The one group a story is shown under on the Personal Finance overview, so no story appears twice there. */
export function pfGroupOf(s: Pick): PfGroup | null {
  if (s.section === 'regulation') return 'regulation';
  if (s.section !== 'money') return null;
  return isCredit(s) ? 'credit' : isFintech(s) ? 'fintech' : 'money';
}
