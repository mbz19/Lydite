/**
 * Site-wide configuration. Everything a non-developer may need to flip lives here.
 * `pnpm prelaunch` checks several of these values before launch.
 */
export const siteConfig = {
  name: 'Lydite',
  tagline: 'Personal finance and fintech news for Americans, with a close eye on AI in money.',
  description:
    'Lydite covers personal finance and fintech news for Americans, with a close eye on how AI is changing both: the companies building it, the regulators policing it, the research behind it, and what it means for your money.',
  // TODO: set the production domain before launch.
  // The GitHub Pages build overrides this with NEXT_PUBLIC_SITE_URL (canonical links, sitemap, RSS point there).
  url: process.env.NEXT_PUBLIC_SITE_URL || 'https://lydite.com',
  author: 'Merik',
  locale: 'en_US',
  // TODO: confirm the feedback address before launch.
  feedbackEmail: 'feedback@lydite.com',

  buttondown: {
    // TODO: replace "lydite" with the real Buttondown username before launch (pnpm prelaunch fails until then).
    username: 'lydite',
    // The Buttondown API needs the paid tier. Part B (newsletter workflow) reads this.
    apiEnabled: false,
  },

  /**
   * News mode. 'headline' (launch default): items are the publisher's headline + a ≤ 40-word feed excerpt,
   * chosen by Merik, linking out; no Claude API calls anywhere. 'ai': AI-written summaries + claims
   * (BUILD_PROMPT §5.4, RSS_PIPELINE §8). The data model holds both; only rendering and invariants change.
   */
  mode: 'headline' as 'headline' | 'ai',

  /** On X stays off until the budget allows API access. */
  x: { enabled: false },

  /** While true, every non-sample story must carry `reviewedBy` (build fails otherwise). */
  humanReview: true,

  /** Production hides SAMPLE records only when this is false. Flip before launch. */
  showSamples: true,

  /**
   * Sample (seed) stories. Off since real stories exist (Merik, 2026-12-12); the other sample collections (deals,
   * tools, launches, alerts, sample companies) follow `showSamples` until real data replaces them.
   */
  showSampleStories: false,

  /**
   * Home page caps per ET day (Merik, 2026-12-12; AI-infrastructure pivot, Phase 2): the home page (Today and its
   * section blocks) shows at most `storiesPerDay` stories a day, the highest-ranked, of which at most `modelsPerDay`
   * are Models & Labs and at most `personalFinancePerDay` are Personal Finance (Your Money + Regulation). The
   * Personal Finance home block shows at most `personalFinanceBlock` stories. Section pages (/news/…), topics and
   * profiles show every published story. Today's own limits (lib/rank.ts TOP5_RULES, CAROUSEL_CAPS) still apply.
   */
  home: { storiesPerDay: 30, modelsPerDay: 10, personalFinancePerDay: 8, personalFinanceBlock: 5 },

  /** Stories and company profiles whose companies intersect `companySlugs` show `text`. */
  disclosures: [
    {
      companySlugs: ['capital-one-financial-7', 'discover-global-network', 'brex-capital-one'],
      text: '[[Merik has worked at Capital One. — final wording TBD]]',
    },
  ],
} as const;

export type SiteConfig = typeof siteConfig;
