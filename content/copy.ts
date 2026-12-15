/**
 * Site copy, verbatim from BUILD_PROMPT.md §8 (the source of truth). tests/copy.test.ts diffs this file
 * against the spec character for character. Do not edit by hand; ask Merik before changing §8, then run
 * `node scripts/extract-copy.mjs > content/copy.ts`. `[[…]]` placeholders render as-is (see `pnpm prelaunch`).
 */

export const COPY = {
  '8.1': {
    title: "About Lydite",
    body: "> Lydite is the old name for a touchstone. Assayers drew a piece of gold across the black stone, and the color of the streak showed how pure it was. Lydia, the kingdom the stone is named after, also struck the world's first coins.\n>\n> AI runs on physical things: chips, data centers, power plants and transmission lines, and the money that pays for them. Lydite covers that buildout, focused on the United States and the global supply chain behind it: who is building, who is paying, which grids and rules stand in the way, and the research that sets what comes next. A second desk, Personal Finance, covers news about your own money and the government decisions that move it. Every item links to its source, so you can test it yourself.",
  },
  '8.2': {
    title: "Publishing Process",
    body: "1. Every morning, we check company newsrooms and filings, government agencies, trade publications, research papers and established newsrooms for new stories.\n2. Software sorts stories about AI infrastructure, AI models and labs, and personal finance, and removes duplicates.\n3. Merik reviews the list and chooses what goes up. Some stories get a short note from him, marked with his name.\n4. Every story shows the publisher's own headline and a short excerpt, and links to the original.\n\n> Posts are written by Merik. News items come from their publishers. Lydite doesn't rewrite them. Read the source for the full story.",
  },
  '8.3': {
    title: "Labels",
    body: "**Source:** Peer-reviewed (accepted at a journal or conference) · Preprint (a paper not yet peer-reviewed) · Company (the company's own announcement; we mark claims it makes about itself) · Press (a news report) · Regulator (a release, rule or action from a US agency) · Filing (an SEC or other official filing) · X post (a post by the named person, linked).\n**Claim strength:** Filed (in a regulatory filing or audited report) · Company-reported (the company says so, and nobody independent has confirmed it) · Reportedly (a newsroom reported it without confirmation) · Unverified (we couldn't confirm it; shown only when the story depends on it).\n**Regulatory status:** Proposed · Final rule · Guidance · Enforcement · Speech · Decision (a rate decision, an order or a ruling) · Data release (official statistics, such as inflation, jobs or energy data) · Research (a paper by an agency's own staff).\n**Partly verified:** the main claim holds, but one detail couldn't be confirmed. The story names that detail.",
  },
  '8.4': {
    title: "Methodology",
    body: "**Directory.** Companies building and paying for AI infrastructure: cloud providers, chipmakers, power and cooling suppliers, utilities, data center operators and owners, GPU clouds, and the investors and AI labs behind the demand. Fintech companies and banks from the earlier Directory stay under a Personal Finance filter. Public companies link to their SEC filings. Most figures haven't been researched yet; we fill them in from sources over time. Every figure has a numbered footnote to its source. When we've checked and a figure isn't public, the profile says \"Not public.\" When we haven't researched a figure yet, it says \"Not yet sourced.\" A newer figure always replaces an older one, never the reverse. Each profile shows when it was last checked and what couldn't be confirmed.\n**Deals.** AI infrastructure deals: capacity leases, power purchase agreements, chip supply agreements, capital spending plans, financings, acquisitions and IPOs. They come only from the company's own announcement, an investor's own page, an official filing or an established newsroom. Never from X posts, newsletters or blogs.\n**Tools.** Consumer AI money tools are scored out of 100:\n- **Reach**, up to 40: app-store rating volume and downloads.\n- **Independent review**, up to 30: coverage by established consumer and financial publications.\n- **Transparency**, up to 30: published fees, data-sharing practices, and disclosure of how AI is used.\n\nTiers: **S** = offered by a regulated provider and scores 80+ · **A** 60–79 · **B** 40–59 · **C** 20–39 · **D** under 20. A tier describes evidence and transparency. It is not a recommendation.",
  },
  '8.5': {
    title: "Sources & Coverage",
    body: "**Government:** energy and trade agencies (FERC, Department of Energy, EIA, NRC, Commerce's export controls) and state utility commissions; for Personal Finance, the CFPB, SEC, Federal Reserve, OCC, FDIC, FTC, FINRA, Treasury, BLS and state financial regulators. **Research:** arXiv (computer hardware, distributed computing, AI, machine learning, quantitative finance), peer-reviewed journals, and announcements from major AI labs. **Companies:** official newsrooms, blogs and SEC filings. **News:** established newsrooms; data center, semiconductor and energy trade publications; and press wires. We only use sources anyone can read for free, so you can always check our work. **People:** a curated list of engineers, founders, researchers, regulators and journalists on X (coming soon). **Coverage:** focused on the United States, including the global supply chain behind American AI infrastructure.",
  },
  '8.6': {
    title: "Limits & Disclosures",
    body: "- News items are publishers' headlines and short excerpts, chosen by Merik. His notes are labeled as his and are his opinion.\n- Lawsuits and enforcement actions are allegations until a court or agency rules.\n- Everything here is for information and education only. None of it is financial, investment, tax or legal advice, and nothing here is a recommendation to buy, sell or use any product.\n- Company names and logos belong to their owners. Showing them implies no endorsement.\n- Merik has worked at [[Capital One — confirm wording, and confirm Capital One's outside-activity and public-communication policy allows this site, before launch]]. Stories and profiles about Capital One and the companies it owns carry a disclosure line, and posts disclose any other relevant relationship.",
  },
} as const;

export type CopyKey = keyof typeof COPY;
