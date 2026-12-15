# Lydite — notes for Claude Code

Lydite is a static news site + newsletter about US personal finance and fintech, with a focus on AI in
consumer money. Full spec: `BUILD_PROMPT.md` (Part A = base layer, built; Part B = admin/CMS, newsletter
sending, pipeline scaffold — separate session). `RSS_PIPELINE.md` replaces the ingestion parts of §9 and is
built in its own session (Python only under `pipeline/`; no UI or `app/` changes) and runs locally on Merik's Mac
(§13, see "Decisions" below). `AI_TECH_ADDON.md` amended
both spec files in place (2026-12-09); the edits are already in them.

## AI-infrastructure pivot (branch `pivot-ai-infra`, from 2026-12-14; phases in Merik's pivot brief)

Lydite is pivoting to **AI infrastructure** (data centers, chips, power and grid, capex and financing, neoclouds,
policy), US-focused (global supply chain allowed), with **Personal Finance** (Your Money + Regulation) as the second desk.
- **Sections** (`NewsSection`): `infra` (AI Infrastructure, `/news/infrastructure`), `models` (Models & Labs,
  `/news/models`; was `ai-tech`), `papers`, `money` (Your Money; absorbed `fintech` and `companies`, consumer-impact
  focus), `regulation` (anything governmental about money: Fed decisions, CPI/data releases, credit-card rules, FEDS
  Notes), `on-x`. Desk (`deskOf` in `lib/labels.ts`): infra/models/papers/on-x → `ai`; money/regulation → `pf`.
- **`aiTopic`** is infra-only: data-centers, chips, power-grid, capex-financing, neoclouds, policy (data-center
  policy: FERC, permitting, export controls, utility tariffs). Each is also a TopicId. Old fintech topic ids stay so
  their `/topics/` URLs keep working.
- **Retired URLs** forward via static noindex pages (`components/MovedPage.tsx`, `LEGACY_SECTION_PATHS`):
  `/news/fintech` → `/news/money`, `/news/ai-tech` → `/news/models`, `/news/companies` → `/directory`. GitHub Pages
  has no server redirects; never delete a published URL, add a forwarding page instead.
- `RegStatus` added `decision`, `data-release`, `research`; `Agency` added treasury, bls, bea, ferc, doe, eia, nrc, bis, epa.
- **Migration:** `node scripts/migrate-taxonomy.mjs [--dry-run]` changes only `section`/`aiTopic` (and an override's
  `regStatus`) in `stories.json` and `queue.json`; idempotent; per-slug decisions in `scripts/taxonomy-overrides.json`
  (approved by Merik 2026-12-14). **Rerun it right before merging the branch** (main keeps getting stories).
- **Ranking (Phase 2)** lives in `lib/rank.ts`, mirrored in `pipeline/rank.py` (`pipeline/tests/test_rank.py` checks
  parity through tsx). Weights infra 30, models 15, regulation 12, money 10, papers 8; `AI_BONUS` only on Personal
  Finance stories. Groups (`groupOf`): infra, models, pf (= `pf` desk), other. `TOP5_RULES`: ≥3 infra (when the day
  has them), then ≤1 pf and ≤1 models (an extra stays when nothing else can replace it). `CAROUSEL_CAPS`: models 3,
  pf 2. Home pool (`site.config.home`): 30/day, ≤10 models, ≤8 pf; the Personal Finance home block shows 5.
- **Home page:** Today → AI Infrastructure → Models & Labs → Papers → Personal Finance (one block, All / Your Money /
  Regulation chips) → On X. Papers chips are by desk (AI Infrastructure / Personal Finance, from `topics`), hidden
  while empty. "Why it matters for your money" is now "Why it matters". Six fictional infra seed stories exist.
- **Copy (Phase 3, approved by Merik 2026-12-14):** §8.1 second paragraph, §8.2 steps 1–2 (and AI-mode step 2),
  §8.3 statuses, §8.5, tagline, description, default title, SubscribeCard, Posts description and the Lydite
  directory entry are AI-infrastructure copy. The new §8.4 Directory/Deals text was applied in Phase 5 (minus the
  stray `[[…]]` placeholder sentence at the end of the approved Deals text, which is a builder rule, not page copy).
  `why-lydite` is retired; the other 3 seed drafts stay (prelaunch flags them). No stock-holdings line in §8.6 yet.
- **Personal Finance section (Phase 6, 2026-12-14).** Main nav: News · Posts · Deals · Directory · Personal Finance
  · About (Personal Finance replaced Playbook). `/personal-finance` is the overview: the newest 4 stories of each part,
  each story once (`pfGroupOf`), and the latest Playbook method stories. Its sub-nav (`PF_SUBNAV` in lib/nav.ts,
  shown by `subnavState`) is Overview · Your Money (`/news/money`) · Credit (`/personal-finance/credit`) · Fintech
  (`/personal-finance/fintech`) · Regulation (`/news/regulation`) · Playbook (`/playbook`, also active on Tools and
  method pages). Your Money, Regulation and the Playbook keep their URLs; the News sub-nav lost Your Money and
  Regulation. Credit and Fintech filter Your Money stories (lib/personalFinance.ts): Credit = `moneyTopic` in
  credit-cards, credit-scores, loans-mortgages, student-loans; Fintech = Your Money with no `moneyTopic` (where the
  retired Fintech section's company/industry stories went). `/news/fintech` now forwards to
  `/personal-finance/fintech`. The home Personal Finance block links to `/personal-finance` and has a chip per part.
  List pages carry no `data-pagefind-body`, like the other section pages, so the Pagefind index is unchanged.
- **Launches** (data, schema, component) and the home Companies block are removed; the Companies news tab is retired
  (Merik, 2026-12-14).
- **Directory and Deals (Phase 5, 2026-12-14).** `content/data/companies.infra.json` (source `infra`, precedence
  manual > infra > watchlist) holds the AI-infrastructure Directory: 160 companies from the brief's appendix, each
  checked on 2026-12-14 against SEC's `company_tickers_exchange.json` (approved by Merik), each filer's EDGAR company
  Atom feed, EDGAR name search (Form D/S-1) and one fetch of the company's homepage (robots.txt honored). Fields:
  `category` (InfraCategory), `status` (public/private/subsidiary + `parent`), `ticker`, `exchange`, `secMode`,
  `cik`, `filings` (EDGAR form filters the profile links), `newIssuer` (IPO in the last 3 years: adds S-1/F-1 and
  424B), `pastFilings`, `formerNames`, `ownership`, `supplementalUrl` (REITs, only Iron Mountain and Uniti were
  verifiable), `lastChecked`, and `listingFootnote`/`edgarFootnote`/`statusFootnote`/`nameFootnote` pointing into
  `footnotes` (merge remaps them). **No figures** (invariant 3 covers `infra`). `segment` may be empty when `category`
  is set. Rivos was dropped (Meta's purchase unconfirmed, site blocks bots). Form D links only where the EDGAR filer's
  name and state clearly match; noisy SPV matches were skipped. The Directory has two views (`desksOf`): AI
  Infrastructure (default; category chips, Status filter, Category/Status/Listing/SEC filings columns) and Personal
  Finance (`?desk=pf`; the old fintech/YC/bank table and filters). Seven watchlist companies merge with their infra
  record (amazon, microsoft, meta, google-alphabet, samsung, openai, anthropic) and show in both views.
  **Deals:** new types `capacity-lease`, `ppa`, `chip-supply`, `capex`, `financing`; a deal's desk follows its
  company (`category` → AI Infrastructure), and the table opens on AI Infrastructure with `DEAL_TYPES_BY_DESK` chips.
  Four fictional infra sample companies (Granitepeak, Tessellate Semi, Cobaltline Cloud, Example Cloud Co.) and five
  sample infra deals match the infra seed stories. `pipeline/watchlist_infra.yaml` follows the Directory
  (`test_watchlist_agrees_with_the_directory`).
- **Pipeline (Phase 4):** `sources.yaml` uses the site sections (old names still map via `classify.site_section()`).
  **Lane I** (`config.yaml` `lane_i`, `lane_i_generic`, `lane_i_needs_ai`) sends an item to AI Infrastructure ahead of
  Lanes A/C; generic terms count only from a non-`strict` infra source. Company names come from
  `pipeline/watchlist_infra.yaml` (pipeline-only, Merik's unverified appendix list; `alone: true` names pass alone).
  aiTopic: feed `ai_topic` → energy agency (ferc/doe/eia/nrc/bis/epa → infra, policy; EIA → power-grid) → ordered
  `classify.ai_topics` → the named company's category → data-centers. Papers keep feed `topics` (arXiv cs.AR → chips,
  cs.DC → data-centers). The US filter keeps non-US items naming a supply-chain term or a watchlist company. Your Money
  items need a moneyTopic or consumer-impact term (`no-consumer-angle` drop). Candidates are ordered with the site's
  section weights; `max_candidates` 60. Window drops are no longer written to seen.json.
- **EDGAR:** `python -m pipeline.edgar_feeds [--dry-run]` writes source `sec-edgar-companies` (one Atom feed per
  `sec: edgar` watchlist entry, by `cik` or ticker); forms in `config.yaml` `edgar.forms`; headline "{name} files
  {form}: {8-K item names}", no excerpt, never fetched. User-Agent carries Merik's contact email on sec.gov requests only
  (`fetch.CONTACT_HOSTS`; from gitignored `pipeline/config.local.yaml` or `LYDITE_CONTACT_EMAIL`, never `config.yaml` or
  any committed file: the repo is public; run_local.sh refuses to run without it); `http.host_intervals_s` caps sec.gov
  at 5 req/s. Since Phase 5 no entry is `sec: pending`: new or ambiguous listings use `cik`. Check verify_sources'
  "EDGAR: <name>" note matches the company after any change.
- **Regular sitemaps** (`type: sitemap-plain`, Merik allowed 2026-12-14) for JLL and CBRE research: only `path_include`
  URLs with a lastmod; the headline is the page's own title (from extraction), never the URL slug. Colliers' robots.txt
  answers 403 (blocked), Newmark has a bot challenge, Cushman & Wakefield disallows bots: none are fetched.
`HEADLINE_MODE_ADDON.md` amended both spec files in place (2026-12-10); see "Headline mode" below.

## Headline mode (`site.config.mode`, default `'headline'`)

- **No Claude API in headline mode.** News items are the publisher's own headline + a short feed excerpt, chosen
  by Merik, linking out. The AI path (summaries, claims, checker) stays in the specs and code behind `mode = 'ai'`;
  switching needs no data-model change. Pipeline: `mode: headline` in `pipeline/config.yaml` skips RSS_PIPELINE §8
  and the credential step; classification is keyword rules (§8h); Merik publishes with `python -m pipeline.review` (§8r).
- **Excerpt cap: ≤ 40 words and ≤ 320 chars** (invariant 11), cut at a sentence boundary, else a word boundary + "…";
  under 8 words → `''` (headline only). `lib/excerpt.ts` is the reference; the pipeline's `excerpt.py` must match it.
- **Notes are labeled as Merik's.** `note` ≤ 280 chars, needs `noteBy` + `reviewedBy` (schema). Always render with
  `MerikNote` (`components/news/StoryBits.tsx`): gold-ink "Merik:" label, Newsreader italic 16/24 ink-2
  (`font-note`, a separate italic face, preloaded since phase 8), 2px gold left rule. Never style it like publisher text.
- **Story pages only when a note or summary exists** (`hasStoryPage` in `lib/news.ts`). `generateStaticParams`,
  the sitemap and so Pagefind follow from it. Never hand-write `/news/${slug}` links: use `StoryLink` with a
  `toCard()` card (`href`/`external` from `storyHref`). Headline mode: every headline goes to the source
  (new tab, `rel="noopener"`, "↗"); AI mode: to the story page when there is one.
- **Invariant 12** forbids `summary`, `claims`, `whyItMatters`, `dek`, `partlyVerified` and `classifiedBy: 'llm'`
  on non-sample stories in headline mode (dek/partlyVerified added because only the AI writer/checker produce them).
  Invariant 10 requires `whyItMatters` only in AI mode, on stories with a `summary`; in headline mode a note fills
  the AI & Tech "Why it matters for your money" slot.
- Story footer follows the story's shape (`storyFooterLine`): with a summary, the AI review line; without, "Headline
  and excerpt from {source}. Selected by Merik{, with a note}. Read the source for the full story."
- Seeds: 10 headline-shaped stories (4 with notes, incl. the seed day's top story and Larkspur in AI & Tech);
  46 keep the AI shape (`classifiedBy: 'llm'`), so both layouts render. The one `partlyVerified` seed moved to
  `halcyon-card-ai-dispute-letters`. `tests/ai-mode.test.ts` mocks `mode: 'ai'` to check the switch.
- §8.2 and the §8.6 first bullet carry the headline-mode copy (**approved by Merik, 2026-12-10**). The AI-mode
  copy sits in an HTML comment in BUILD_PROMPT §8 marked "use when mode = ai"; `extract-copy.mjs` skips comments.
- (Superseded by the pivot's §8.4, Phase 5.) §8.4 Directory opened "US fintech companies and banks, starting from public lists. Most figures haven't been
  researched yet; we fill them in from sources over time." (**approved by Merik, 2026-12-10**; the Directory page
  subtitle repeats it). Lydite's own entry (`companies.manual.json` `description`) describes headline mode
  ("Merik chooses each news item…"). Rewrite it if `mode` becomes `'ai'`. The seed post `why-lydite.mdx` still
  describes AI-written stories; it's a seed post that `pnpm prelaunch` already requires removing.

## Pipeline rules (RSS_PIPELINE.md; code in `pipeline/`, Python only)

- **Headline mode by default: no Claude API calls.** The pipeline queues the publisher's headline + a ≤ 40-word feed
  excerpt in `pipeline/review/queue.json`; Merik publishes with `python -m pipeline.review` (human review is the
  only way a news story reaches `stories.json`). `mode: ai` and `llm.enabled: true` are **ask-first**; even then
  every call goes through the `daily_spend_cap_usd` (0.25) budget and the prices must be filled in.
- **Free sources only; RSS/Atom/news sitemaps (plus EDGAR Atom and the approved broker sitemaps) only; robots.txt always wins.** No listing-page scraping, headless
  browsers, paywall bypassing or Google News RSS. Paid/metered outlets are in `sources.yaml` `excluded` and
  `content/excluded-domains.json` (keep both in step); `verify_sources.py` moves a newly paywalled source there.
- **Bloomberg is discovery only** (Merik, 2026-12-10): headlines help find stories, but a Bloomberg item is never
  the source, never in `alsoCoveredBy`, never for Deals; a cluster with no free source is dropped. **Reuters** was
  requested too but its robots.txt disallows all bots, so it isn't fetched.
- **No article text is committed.** It lives in `pipeline/cache/` during a run and is deleted at the end;
  committed files hold titles, URLs, our excerpts and metadata only.
- `pipeline/excerpt.py` must match `lib/excerpt.ts` (a pytest parity test runs both); `pipeline/rank.py` mirrors
  `lib/rank.ts`. `pnpm schema:export` writes `pipeline/schema/` (Story JSON Schema + company index); commit it
  after any change to `lib/schema.ts` or company data, or `run_local.sh` stops.
- **Runs on Merik's Mac via `pipeline/run_local.sh`** (main only; commits only `pipeline/state/*.json` +
  `pipeline/review/queue.json`, then pushes). **The launchd job (`pipeline/com.lydite.pipeline.plist`) and the
  GitHub workflow stay off until Merik says otherwise**; never run both. (Merik turned the launchd job on 2026-12-12,
  then had it unloaded and disabled on 2026-12-14 while the product is revamped; the workflow stays off.)
- **Keys only in the environment, the macOS Keychain (`lydite-anthropic`) or the `ant` sign-in, never in a file.**
  Headline mode never reads one.
- **Scope (Merik, 2026-12-12):** regulation, fintech, credit, banks (`keywords.bank_names`), startups (fintech or not) and
  tech/AI news beyond fintech. Non-fintech startup news is AI & Tech with `aiTopic: 'startups'`. Merik approved OpenAI
  corporate posts, arXiv papers, Fed research notes (→ Papers) and Yahoo stock commentary as publishable.
  Watchlist names that are common words go in `ambiguous_names` (e.g. `Rocket`, which matched "Houston Rockets").
- **Not fetchable:** Reuters (robots.txt disallows all bots) and CNBC (RSS host disallows bots; news sitemap stale since
  2026-11-21). FinTech Magazine is a news sitemap; Yahoo Technology/Economy share Yahoo's sitemap, filtered by path.
- **Regular XML sitemaps (Merik, 2026-12-14):** allowed for broker research that has no feed or news sitemap (JLL,
  CBRE, Colliers): read the sitemap's `<lastmod>`, keep only new URLs under the insights path that match data-center/AI
  terms, fetch each new page once for its title. robots.txt still wins. Built in Phase 4. Checked and not fetchable:
  WSJ (paywalled; robots.txt disallows its feeds, so not even discovery), Reuters, The Register, The Next Platform,
  Eaton (robots.txt), HPCwire (bot challenge), Cushman & Wakefield (robots.txt; manual adds only), CNBC Tech.
- **More data-center news sites (Merik, 2026-12-14):** added DataCenterPost (tier 3, many company announcements), Fierce
  Network, Light Reading and Capacity Media (all strict and US-filtered: mostly telecom). Checked and not added:
  Network World (robots.txt disallows its feed), The Next Platform (robots.txt), SDxCentral, Computer Weekly and HPCwire
  (403), insideHPC (TLS error), DatacenterNews (US site's certificate is invalid; the Asia edition is out of scope).
  **Per-publisher cap (Merik, 2026-12-14):** `max_candidates_per_publisher: 8` of the 60 extraction slots per run,
  counted by `publisher` (Yahoo's three sitemap sections are one publisher), because Yahoo's whole-site sitemap is
  always freshest and filled 30+ of 40 queued items. Law-firm shareholder-lawsuit notices are dropped at the gates
  (`gates.LAW_FIRM_RX`, reason `law-firm-notice`).
  `parse._loose_date` reads zone-less US dates such as Fierce's "Dec 14, 2026 1:14pm" as US Eastern; otherwise those
  items were dated at fetch time and old articles looked new.
- Tests: `pipeline/.venv/bin/python -m pytest pipeline/tests -q` (no network).

## Hard rules

- **Never copy reference-site branding.** `design-refs/` (Lorm's _Atlas_) is for layout, density, grid,
  type hierarchy and table patterns only. Never use its name, logo, wordmark, colors, illustrations or text.
- **Seed data is fictional and labeled.** Every seed record is `sample: true`, uses invented names and
  `example.com` URLs, and renders a SAMPLE chip. Never invent news, numbers or quotes attributed to real
  companies, regulators or people. Sample stories/deals reference only sample companies.
- **"Not public" vs. "Not yet sourced".** "Not public" only when the field is listed in the company's
  `undisclosed` (someone checked on `lastChecked`). Otherwise an empty field is "Not yet sourced" (italic).
  Never add figures to real-company records (`companies.watchlist.json`, `companies.yc.json`, `banks.json`);
  figures arrive only via `companies.manual.json` with footnotes. Funding is never summed from deals.
- **Static export only.** `output: 'export'`, Cloudflare Pages free tier. No server actions, middleware,
  route handlers that need a server, Vercel APIs, or the Next image optimizer (`images.unoptimized`).
- **Base path.** The GitHub Pages build serves the site under `/Lydite` (`NEXT_PUBLIC_BASE_PATH`, see
  `lib/basePath.ts`); Cloudflare and local builds use the root. `<Link>`, `/_next` and icons get it from Next.
  Any root-relative URL written by hand (raw `<a href>`, `<img src>`, `fetch`, runtime imports) must use `withBase()`.
- **Dates come from data, never the wall clock.** "Today" = the ET calendar day of the latest
  `publishedAt` (see `lib/dates.ts`). Never call `new Date()` during render. Only exception: footer year
  (`lib/buildInfo.ts`).
- **Copy in BUILD_PROMPT.md §8 is the source of truth** (mirrored verbatim in `content/copy.ts`, checked
  by a test). Ask before changing it. `[[…]]` placeholders render as-is and are flagged by `pnpm prelaunch`.
- **Ask before** adding a client dependency over 50 kB gzipped, adding any paid service, or changing §8 copy.

## Design tokens (`app/globals.css`, mirrored in the Tailwind `@theme`)

| Token        | Value                                                               | Use                                                                               |
| ------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `--paper`    | `#FFFFFF`                                                           | background                                                                        |
| `--ink`      | `#14120E`                                                           | text, headlines, logo mark                                                        |
| `--ink-2`    | `#4A463F`                                                           | secondary body                                                                    |
| `--ink-3`    | `#6F6A60`                                                           | meta (AA 5.4:1)                                                                   |
| `--rule`     | `#E7E3D8`                                                           | hairlines                                                                         |
| `--wash`     | `#FFFBEA`                                                           | newsletter bar, selected chip, pinned row                                         |
| `--gold`     | `#E3B21B`                                                           | **fills only**: primary button, active underline, logo streak, focus ring, S tier |
| `--gold-ink` | `#8A6A00`                                                           | gold as **text** (AA 5.1:1). Never put `--gold` text on white                     |
| `--rust`     | `#B5482E`                                                           | Debated, errors                                                                   |
| Tiers        | S `#E3B21B` · A `#F0CC5B` · B `#F6DD94` · C `#FBEFC8` · D `#F3F1EA` | all with ink text                                                                 |

Fonts: Newsreader (display, 400/500/600), IBM Plex Sans (UI/body), IBM Plex Mono (numbers, `tnum`).
Radius max 4px (chips 6px). No gradients, no shadows beyond 1px rules. Max width 1200px + 24px gutters.
Active nav/sub-tab: ink text + 2px gold underline offset 10px (`.nav-link`).

## Build invariants (build fails; enforced in `lib/invariants.ts`, run from `lib/data.ts`)

1. `example.com` URL ⇔ `sample: true`.
2. Every company figure (`fundingTotal`, `lastRound`, `assets`, each `partners` item) references an
   existing footnote.
3. `watchlist`/`yc-directory` records carry no `fundingTotal`/`lastRound`/`assets`/`partners` unless they
   came from `companies.manual.json` with footnotes.
4. Sample stories/deals reference only sample companies.
5. `siteConfig.humanReview` ⇒ every non-sample story has `reviewedBy`.
6. Tool `total` = sum of `points`; `tier` = `lib/tier.ts` output.
7. Referential integrity: companies, companySlug, counterpartySlug, dealId, methods, topic ids resolve.
8. No unaliased website-domain collisions between company records (`content/data/aliases.json`).
9. No deal `sourceUrl` on an excluded domain (`content/excluded-domains.json`), and no `x-post` deal source.
10. `section: 'infra'` ⇒ `aiTopic` set; `aiTopic` only on infra stories; `whyItMatters` ≤ 160 chars on any story, and
    required only in AI mode on `models` stories with a `summary` (approved by Merik, 2026-12-14; was `ai-tech`).
11. Non-sample `excerpt` ≤ 40 words and ≤ 320 chars.
12. Headline mode: non-sample stories carry no AI-mode fields and aren't `classifiedBy: 'llm'`.

## Layout of the repo

- `site.config.ts` — config (Buttondown username, `x.enabled`, `humanReview`, `showSamples`, disclosures).
- `lib/` — all data reads (`data.ts`) and derived rules (`schema`, `merge`, `rank`, `tier`, `dates`,
  `labels`, `fieldStatus`). Pages never compute rules themselves.
- `content/data/*.json`, `content/posts/*.{mdx,md,html}`, `content/topics.ts`.
- `pipeline/` — Python scripts (`refresh_yc.py`, `seed_banks.py`) and `watchlist.yaml`. Keep; don't rewrite.

## Commands

- `pnpm dev` — dev server (search shows "Search works in the built site.").
- `pnpm build` — `next build && pagefind --site out` (the one command Cloudflare runs).
- `pnpm start` — serve `out/` with clean URLs at :4173.
- `pnpm test` — Vitest. `pnpm lint`, `pnpm typecheck`, `pnpm prelaunch`.
- `node scripts/shots.mjs <dir> <width> <path…>` — screenshots of the served build (puppeteer-core + local Chrome).

## Decisions worth knowing (not obvious from the spec)

- **Ranking** (`lib/rank.ts`): an explicit `rank` on a story _replaces_ the computed score (editor override).
  Top 5 of the day enforces quotas (≥2 Your Money, ≥1 Fintech) by swapping in the best missing story for
  the lowest-ranked story whose removal doesn't break another quota. Then the AI & Tech cap (`AI_TECH_TOP_CAP = 1`)
  swaps extra ai-tech stories for the best non-ai-tech ones; the Rest of Today carousel keeps ≤3 (newest).
- **Daily routine (launchd loaded 2026-12-12, Merik):** the job queues at 6:17 AM / 4:17 PM; Merik publishes with
  `python -m pipeline.review` in his own Terminal (interactive; it commits and pushes stories.json + queue.json).
- **Home page caps, not publishing caps** (Merik, 2026-12-12). Review publishes every approved story (no daily limit).
  The home page uses `homePool()` (`lib/news.ts`): per ET day the 30 best-ranked stories, ≤10 AI & Tech
  (`site.config.ts` `home`). Today, Rest of Today and the home section blocks read that pool; section pages, topics
  and profiles read every story (`storiesNewestFirst(section)` defaults to all). Today's ≤1/≤3 AI & Tech limits still apply.
- **Sample stories are hidden** (`showSampleStories: false`, 2026-12-12); the other sample collections still follow
  `showSamples`. Unit tests show seed stories anyway (`tests/setup.ts` mocks the config); tests that read `out/` use
  `realStories()`/`realToday()` from `tests/helpers.ts`. With no notes, no story page builds, so `/news/[slug]` emits a
  `noindex` `_none` placeholder (like posts); the sample story-page tests skip.
- **Company merge** (`lib/merge.ts`): records join on slug/alias (`content/data/aliases.json`) or a
  cross-source website-domain match; a same-source domain collision is a build error. Watchlist rows have no
  websites, so Stripe/Coinbase merge through aliases. Canonical slug = alias target; old slugs still resolve.
- **New Companies panel** excludes every bulk-import record (watchlist, YC, banks — `bulkImport: true`)
  and the pinned Lydite row, not only YC/Fed/FDIC.
- **Drafts**: shown in `pnpm dev`; hidden in production unless `SHOW_DRAFTS=1` (preview builds, e.g. for
  Lighthouse on a post). With zero published posts, `/posts/[slug]` emits a placeholder `_none` param so the
  static export still builds.
- **Directory index**: `app/data/directory.json/route.ts` (force-static) writes the full row index
  (~31 kB gzipped). The page server-renders the first 50 rows and fetches the index on idle or first
  interaction. Profiles use `lastRoundCell(c, { ycFallback: false })`; the table shows "YC {batch}".
- **Newsletter bar is permanent** (Merik, 2026-12-08; overrides §5.1 "dismissible"): no × button. It hides
  only after a signup from the bar (`localStorage['lydite:subscribed'] = '1'`, read by the `<head>` script
  in `NLBAR_HEAD_SCRIPT`). The old `lydite:nlbar` dismiss flag is ignored. The Daily/Weekly toggle shows at every width.
- **Today block** (`components/news/TodayTop.tsx`) follows the Your Money layout at Merik's request
  (2026-12-08), not the larger §5.2 sizes: 6/6 columns, lead serif 28, rows serif 20 with one meta line
  (section tag · AI · source · date, time). Numbers 1–5 and the `+` toggle stay. In headline mode the lead adds
  the note and an outlined "Read at {source} ↗" button; rows 2–5 show the note under the meta line (the panel
  then omits it).
- Placeholder regulation/alert seeds use a fictional "Example State" regulator or say "placeholder" plainly,
  so no real agency is quoted.
- **The RSS pipeline runs on Merik's Mac, not GitHub Actions** (Merik, 2026-12-10; RSS_PIPELINE.md §13 amended
  in place). Entry point `pipeline/run_local.sh`: venv → pytest → pipeline → commit only `pipeline/state/*.json`
  - `pipeline/review/queue.json` as `chore(pipeline): run {timestamp} [skip ci]` → `git push` (headline mode skips the Cloudflare rebuild; Merik's
    review push rebuilds. AI mode drops `[skip ci]`).
    Schedule: `pipeline/com.lydite.pipeline.plist` (launchd, 6:17 AM / 4:17 PM local), **loaded by Merik's OK on 2026-12-12**.
    `.github/workflows/pipeline.yml` stays as a fallback with `schedule` and `workflow_dispatch` both commented out.
    **Ask before** loading the launchd job or re-enabling the workflow, and never run both.
- **Pipeline credentials:** `ANTHROPIC_API_KEY` env → macOS Keychain (`security find-generic-password -s
lydite-anthropic -w`) → `ant` CLI sign-in. `run_local.sh` runs `ant auth status` and prints the source in use
  before any LLM call. Python uses a bare `anthropic.Anthropic()`. **Never write a key to any file** (no `.env`,
  config, plist, log or report).

## Status

- Phase 1 (scaffold) — done.
- Phase 2 (data layer, schema, merge, invariants, rank) — done; re-verified 2026-12-10 (commit "phase 2").
  `pnpm validate` prints the build log (also printed at the start of `pnpm build`): 101 watchlist + 275 YC
  - 77 banks merge to 468 companies (2 merges: stripe, coinbase). Real companies show "Not yet sourced" for
    every empty figure; only the 60 Fed-LBR bank assets are sourced. Each fixture in `tests/fixtures/inv{1..10}-*.json`
    fails its invariant; invariant 2 dedupes its errors (unmerged records sit in both raw and merged lists).
- Phase 3 (News: Today, sections, story pages) — done; re-verified 2026-12-10 (commit "phase 3").
  `tests/news.test.ts` covers the checks: top 5 = `selectTop5` for the seed day (and rendered in that order
  in `out/index.html`), quotas, AI & Tech caps (seed day has 2 ai-tech; 0 reach the top 5, 2 in the carousel),
  data-derived date header, `reviewLine` and `disclosuresFor`. Seed data can't show the unreviewed footer or a
  story disclosure (all seeds have `reviewedBy`; invariant 4 keeps sample stories off real companies), so those
  switch only in unit tests; the disclosure does render on the 3 real profiles. The On X home section is hidden
  in production while `x.enabled` is false (shown in `pnpm dev`).
- Phase 4 (Posts: index, page, RSS, sanitizer) — done.
- Phase 5 (Deals, Directory, ~468 profiles) — done; re-verified 2026-12-10 (commit "phase 5"). 468 profiles
  build (470 records, 2 merges); Stripe's profile shows "Lydite watchlist + YC directory" and "Not yet sourced"
  for every empty figure. `node scripts/check-directory.mjs` (needs `pnpm start`) checks both tables in the
  served build: CLS 0 on load, one document load per page, Directory pagination, every filter (Source,
  Audience, Consumer-facing, AI-native, segment chips) against counts from `/data/directory.json`, search,
  every column sorted both ways across all pages with empty cells last, and the Map placeholder; Deals: every
  column both ways, segment and type chips match their counts, search, Map. Fixed in this pass: a Deals row
  showing "Target:/Partner: {counterparty}" sorted as empty (its sort key is now the counterparty name; a unit
  test ties `sort === null` to an empty cell). Profiles now footnote HQ (Fed list for banks, YC listing for
  YC records), YC batch and team size; sample/manual HQ has no source, so no footnote (`hqFootnote`,
  `ycFootnote` in `lib/directory.ts`).
- Phase 6 (Playbook: Methods timeline, method pages, Tools tiers) — done; re-verified 2026-12-10 (commit "phase 6").
  15 methods (5 stages × 3, spec order), 15 method pages, 10 sample tools across all tiers. Tiers render from
  `computeTier` in `toolRows` (`lib/playbook.ts`), never the stored `tier`; `tests/playbook-tier-source.test.ts`
  mocks tools with wrong stored tiers to prove it (invariant 6 alone can't, since it keeps them equal). Penny
  Compass (84, unregulated) shows A, "capped at A". The tier badge's point breakdown is CSS-only (hover or keyboard
  focus). Fixed in this pass: the breakdown was clipped on the last rows by the table's `overflow-x-auto` wrapper
  (which clips both axes), and closed tooltips added 138px of hidden vertical scroll. Now the last 3 rows open
  upward, closed tooltips are `display: none`, and the wrapper is `lg:overflow-visible` (the table fits from `lg`).
- Phase 7 (About/Methodology, topics, Pagefind, prelaunch) — done; re-verified 2026-12-10 (commit "phase 7").
  §8 copy lives in `content/copy.ts`, generated by `node scripts/extract-copy.mjs > content/copy.ts`;
  `tests/copy.test.ts` reads BUILD_PROMPT.md live and diffs every §8 title and body character for character
  (regenerate copy.ts after any §8 edit). It compares the headline-mode §8.2 Publishing Process and §8.6 Limits &
  Disclosures; the extractor skips the AI-mode HTML comment, and the built About page has no AI-mode text.
  24 `/topics/[topic]` pages build. Pagefind indexes only detail pages (`data-pagefind-body` on story/post/profile/method
  articles, About, Tools, Deals); chips, label rows and every story list on a detail page ("Related stories" on
  story and method pages, "Stories" on profiles) are `data-pagefind-ignore="all"`, so a headline search returns
  only the story (`tests/search-index.test.ts`). Fixed in this pass: method pages and profiles were indexing those
  lists. Company deals on a profile stay indexed.
  `node scripts/check-search.mjs` checks search in the served build. Topic pages list companies only for
  topics that are segments (`TOPIC_SEGMENT` in `lib/topics.ts`).
- Phase 8 (responsive + Lighthouse + README) — done; re-run 2026-12-12 after headline mode and the pipeline (commit
  "phase 8"). Tested on the samples build and on a throwaway build with the top 30 queued real headlines (as if
  approved, 2 placeholder notes, one seed post undrafted; never committed). `scripts/check-responsive.mjs` (overflow,
  off-screen/clipped elements, load CLS at 375/768/1280): clean on every route in both builds. Lighthouse (mobile):
  100/100/100/100 on `/`, `/posts/[slug]`, `/directory`, `/directory/stripe`, story and section pages. Fixed: (1)
  `scripts/serve.mjs` now gzips like Cloudflare; uncompressed, home measured perf 91–92 (366 kB HTML, 52 kB gzipped).
  (2) The note italic face is now preloaded: with compression the Today lead's note painted in the fallback italic
  (3 lines), then rewrapped to 2 when the face loaded, a 27px shift (CLS 0.0015; `check-nlbar` caught it).
  Header switches to the desktop nav at `lg` (1024px). Headline-only leads (empty excerpt) leave white space beside
  the right column at 1280; left as is and flagged to Merik. **Part A is complete; Part B is a separate session.**
- Headline mode addon (2026-12-10, commit "headline mode") — done: config `mode`, schema (`excerpt`, `note`,
  `noteBy`, `classifiedBy`; `dek`/`summary`/`claims` optional), invariants 10–12 with fixtures
  `inv11-excerpt-limit.json` and `inv12-headline-mode.json`, `lib/excerpt.ts`, News UI (Today, sections, sub-tabs,
  `+` panel, story page, carousel, and story links on profiles/topics/playbook), sitemap, seeds, §8 copy, both
  spec files. Built site: 50 story pages (46 AI-written + 4 notes), 6 headline-only stories link out only. Tests:
  `tests/excerpt.test.ts`, `tests/headline-mode.test.ts`, `tests/ai-mode.test.ts`.
- RSS pipeline (2026-12-10, commit "rss pipeline") — built in headline mode (RSS_PIPELINE.md; see "Pipeline rules").
  `verify_sources.py`: 44/54 non-excluded sources ok (81%). Not ok, with reasons in `sources.yaml`: no feed (Anthropic,
  Meta AI, IRS, CFPB blog (empty feed), Banking Exchange, The Financial Brand and FinTech Magazine (Cloudflare bot
  challenge)), robots.txt disallows (Axios, Marketplace, BAI). Auto-excluded as paywalled: USA Today Money, FinAI News
  (also added to `content/excluded-domains.json`). CNBC: its RSS host disallows bots and its news sitemap is stale
  (newest item 2026-11-21), so CNBC contributes nothing for now. Yahoo Finance's sitemap has no /personal-finance/
  URLs, so it's empty too. A live run: ~20 s, 53 feeds, 40 queued; a second run is all 304s / 0 new. Known gap:
  title-fuzzy dedupe misses the same event under different headlines (e.g. 4 Affirm-bank items); Merik rejects
  dupes in review. 92 pytest tests (network-free), incl. a parity test running `lib/excerpt.ts`.
- First real stories (2026-12-12): 86 approved by Merik (`reviewedBy: 'Merik'`) via the review session; 31 still queued. Excerpts: the lede skips the article's `<h1>` (AP pages glued their long
  headline to the first paragraph) and both excerpt builders drop a leading copy of the headline (OCC/Fed feeds).
  Seed-day tests read only sample stories (`getToday(stories)`), since real stories now set "today". Today on Dec 12 has
  no Your Money story (none approved for that day), so the ≥2 quota can't be met; the lead is a Yahoo commentary piece.
- **AI-infrastructure pivot, Phase 6 (Personal Finance section) — done 2026-12-14** (commit "phase 6"): see
  "Personal Finance section" under the pivot notes above.
- **AI-infrastructure pivot, Phase 5 (Directory, Deals, SEC filings) — done 2026-12-14** (commit "phase 5"): see
  "Directory and Deals" under the pivot notes above. Scheduled runs are off for the revamp (launchd job unloaded and
  disabled by Merik's request, 2026-12-14).
- **AI-infrastructure pivot, Phase 0 (audit) and Phase 1 (taxonomy, schema, migration) — done 2026-12-14** on branch
  `pivot-ai-infra` (commit "phase 1"). 126 approved stories migrated (infra 17, models 25, money 54, regulation 13,
  papers 17); no field but section/aiTopic (and regStatus on the 3 FEDS Notes) changed. Next: Phase 2 (ranking, home).
- AI & Tech addon (2026-12-09) — done across the built site: sub-nav tab, `/news/ai-tech`, home section after
  Papers (aiTopic chips, 2×3 grid, "↳ Why it matters for your money"), story-page wash box, invariant 10,
  rank cap tests, 6 seed stories (56 total), seed post 4 (draft, in prelaunch). On narrow screens the sub-nav
  scrolls the active tab into view (`SiteHeader.tsx`).
