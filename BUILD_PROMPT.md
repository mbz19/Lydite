# Lydite — Base Layer Build Prompt (for Claude Code)

> Paste into Claude Code from the root of an empty repo that contains this file and the `design-refs/` folder:
> **"Read BUILD_PROMPT.md and every image in design-refs/, then build the base layer exactly as specified. Work through the Build Order (Part A only), meet each phase's acceptance checks, and show me the running site after each phase."**
>
> **Part B** (Admin/CMS, newsletter sending, pipeline scaffold: §5.12 and §9) runs as a **separate Claude Code session** after Part A ships. Don't start it in this session.

---

## 0. What you are building

**Lydite** is a news site and newsletter about **personal finance and fintech for Americans, with a focus on AI in consumer money**: how AI changes the way Americans borrow, pay, save, invest and get defrauded. It works like a Substack (long-form posts, email delivery) with a set of data tabs on top (a news feed, a deals table, a company directory and a methods playbook), all fed later by an automated, source-checked AI pipeline.

**Name meaning.** Lydite is the touchstone. Assayers drew gold across the black stone, and the color of the streak showed how pure the metal was. Lydia, the place the stone is named after, struck the first coins. The site's thesis is that AI acts as a new touchstone for money and shows people what is really there. Use this story on the About page.

**Coverage:** US only. **Owner/author:** Merik (single author).

**This task covers the base layer only (Part A).** That means every page, every component, the design system, the data schemas and their build-time checks (§12), seed data and the real-company import, and the methodology page. Do not build ingestion, LLM calls, auth, the CMS or payments yet.

---

## 1. Graphical references

`design-refs/` holds screenshots of a reference site (Lorm's *Atlas*). Use them **only for layout, information density, grid, type hierarchy and table patterns**.

| File | Use it for |
|---|---|
| `01-news-today.png` | News → Today: top story (left), numbered stories 2–5 (right), "Rest of Today" timestamped carousel |
| `02-memos.png` | Posts index: alternating rows of essay cards (image + date + title + dek + Read button) |
| `03-market.png` | Deals table: segmented filter chips with counts, Table/Map toggle, sortable columns |
| `04-directory.png` | Directory: "New Companies" panel, segment chips with counts, sortable table, "Not public" grey state, a pinned row for our own entry |
| `05-training.png` | Playbook: Methods/Tools toggle, "Latest" 3-column strip, horizontal stage timeline with method lists and status dots |
| `06/07/08-*.png` | About/Methodology: two-column layout (section title left, content right), label definition tables, tier rubric |
| `09-topic-list.png` | Provisional topic tags (see §6) |
| `10-home-companies.png` | Home, below the fold: "Rest of Today" carousel, then the **Companies** section (logo row, segment chips with counts, 3-column per-company story lists) |
| `11-home-onx-papers-releases.png` | Home, further down: **On X** (Most Shared links + Latest Posts grid), Videos (we replace this with **Regulation**), **Papers** with filter chips, **Open Releases** cards (we replace this with **Launches**) |

**Hard rule:** do **not** copy Lorm's name, logo, wordmark, colors, illustrations or any of its text. Lydite has its own identity (§2), and all copy in §8 is original.

---

## 2. Design system

**Feel:** a white, quiet, editorial broadsheet. Gold works as an accent, the way an assayer's streak sits on stone: used sparingly and always meaningful (active state, tier, highlight, primary action). No gradients, no drop shadows beyond 1px rules, no rounded-everything SaaS look. Use 4px radius maximum, except on filter chips (6px).

### Color tokens (CSS variables in `app/globals.css`, mirrored in Tailwind theme)
```
--paper:     #FFFFFF   page background
--ink:       #14120E   primary text, headlines, logo mark
--ink-2:     #4A463F   body secondary
--ink-3:     #6F6A60   meta text (dates, sources) — 5.4:1 on white, AA
--rule:      #E7E3D8   hairlines, table dividers
--wash:      #FFFBEA   newsletter bar, selected chip, pinned row
--gold:      #E3B21B   fills only: primary button bg, active-tab underline, logo streak, focus ring, S-tier
--gold-ink:  #8A6A00   gold as TEXT (links on hover, small labels) — 5.1:1 on white, AA
--rust:      #B5482E   "Debated" status, error states
Tier ramp (bg, all with --ink text): S #E3B21B · A #F0CC5B · B #F6DD94 · C #FBEFC8 · D #F3F1EA
```
Never put `--gold` (#E3B21B) text on white, because it fails contrast. Gold text always uses `--gold-ink`.

### Typography (via `next/font/google`, self-hosted at build)
- **Display / headlines:** Newsreader (weights 400, 500, 600). Story headlines, page titles, post titles.
- **UI / body:** IBM Plex Sans (400, 500, 600). Nav, tables, deks, body copy.
- **Numbers / timestamps:** IBM Plex Mono (400, 500) with `font-variant-numeric: tabular-nums`. Use it for amounts, dates and times in tables and the carousel.
- Scale: page title 56/60 serif · top story 44/52 serif · list headline 24/32 serif · body 18/30 (posts), 16/26 (UI) · meta 14/20 · table 15/22.
- Post body measure: 68ch max.

### Logo
An inline SVG component `<Logo />`. The **mark** is an 18×18 square filled `--ink` (2px radius) with one `--gold` diagonal stroke (2.5px, round cap) running from the lower-left inner corner about 70% of the way to the upper-right: the streak on the touchstone. The **wordmark** "Lydite" sits to the right in Newsreader 600, `--ink`, letter-spacing -0.01em. Also export the mark alone as `app/icon.svg` (favicon).

### Layout
- Max content width 1200px, 24px gutters, 12-column grid.
- Header layout: newsletter bar (dismissible) → main nav → sub-nav (when a section has sub-tabs) → 1px `--rule`.
- The active nav item and active sub-tab get **ink text with a 2px `--gold` underline** offset 10px.
- Responsive: at <768px, nav collapses to a menu button, the newsletter bar collapses to an email field + Subscribe, tables scroll horizontally with a sticky first column, and the News right column stacks under the top story.

---

## 3. Stack (budget: ≤ $15/month, target ~$1)

- **Next.js (latest stable, App Router) + TypeScript (strict) + Tailwind CSS.**
- **`output: 'export'`** (fully static). Hosting target is **Cloudflare Pages** on the free tier. Do not use Vercel-specific APIs, server actions, middleware or the Next image optimizer (`images.unoptimized: true`).
- **Content lives in the repo:** JSON in `content/data/*.json`, posts in `content/posts/*.mdx`. Later, the pipeline will commit JSON updates and Cloudflare will rebuild. Wrap all reads in `lib/data.ts` so the source can be swapped for a database later without touching pages.
- **Validation:** Zod schemas in `lib/schema.ts`. The build fails if any JSON doesn't parse.
- **MDX:** `next-mdx-remote` or `@next/mdx` with frontmatter, whichever works cleanly with static export.
- **Search:** Pagefind, run post-build over `out/`. The header search box opens a Pagefind results panel.
- **Newsletter:** a Buttondown embed form (POST to `https://buttondown.com/api/emails/embed-subscribe/{USERNAME}`). Put `USERNAME` in `site.config.ts` as `"lydite"` with a TODO. Daily/Weekly toggle maps to a Buttondown tag.
- **No analytics SDKs, no cookie banners.** Cloudflare Web Analytics comes later.
- Package manager: pnpm. Add ESLint + Prettier + Vitest. Define `"build": "next build && pagefind --site out"` so the single command Cloudflare runs (`pnpm build`) also produces the search index. Don't rely on a `postbuild` lifecycle hook. In `pnpm dev`, where no index exists, the search panel shows "Search works in the built site."

---

## 4. Information architecture & routes

```
/                         → News · Today (home)
/news/money               → News · Your Money  (personal finance news: rates, cards, credit, loans, taxes, retirement, scams)
/news/fintech             → News · Fintech     (fintech industry news from free newsrooms and trade press)
/news/companies           → News · Companies   (company announcements)
/news/regulation          → News · Regulation  (CFPB, SEC, Fed, OCC, FDIC, FTC, state regulators)
/news/papers              → News · Papers      (arXiv q-fin / cs.AI etc.)
/news/ai-tech             → News · AI & Tech   (broader AI and tech news: model releases, AI policy, Big Tech AI)
/news/on-x                → News · On X        (placeholder: "Coming soon" state + explanation)
/news/[slug]              → Story page
/posts                    → Posts index (Substack layer)
/posts/[slug]             → Post page
/deals                    → Deals table
/directory                → Directory (segment chips, table)
/directory/[slug]         → Company profile with footnoted figures
/playbook                 → Playbook · Methods (default)
/playbook/tools           → Playbook · Tools (tiered)
/playbook/methods/[slug]  → Method page
/about                    → About + Methodology (single long page with anchors)
/topics/[topic]           → All stories/posts/companies tagged with a topic
```
Main nav order: **News · Posts · Deals · Directory · Playbook · About**. Right side: Search field, then a **Feedback** button (outlined, `mailto:` from config).

---

## 5. Page specs (wireframes)

### 5.1 Newsletter bar (every page, dismissible via `localStorage` in try/catch)
```
┌──────────────────────────────────────────────────────────────────────────────┐ bg --wash
│ The Lydite Daily      [Daily|Weekly]  [Name      ] [you@email.com     ] [Subscribe] × │
└──────────────────────────────────────────────────────────────────────────────┘
```
The heading switches between "The Lydite Daily" and "The Lydite Weekly". Subscribe is a gold-fill button with ink text. There is no Organization field (the audience is consumers).

**No layout shift on dismiss.** Don't read `localStorage` after hydration (the bar would render, then vanish, and fail the CLS bar). Put a tiny inline script in `<head>` that reads the dismissed flag inside try/catch and sets `data-nlbar="hidden"` on `<html>` before first paint. CSS hides the bar from that attribute.

### 5.2 News · Today  (ref: 01-news-today.png)
```
Tuesday, December 8th                                         (ET, long format)
──────────────────────────────────────────────────────────────────────────────
1  Today's Top Story                        │ 2  Headline serif 24/32        +
                                            │    [src icon] Source · Dec 8
Headline serif 44/52, max 2–3 lines         │ ─────────────────────────────
                                            │ 3  Headline                    +
Dek 20/32 ink-2, 2–3 lines                  │ ─────────────────────────────
                                            │ 4  ...                         +
[Source label] [Claim label]                │ ─────────────────────────────
Source name · Dec 8                         │ 5  ...                         +
═══════════════════════════════════════════════════════════════ (2px ink rule)
Rest of Today                                                     [←] [→]
3:07 PM [icon]        │ 2:55 PM [icon]       │ 2:40 PM          │ ...
Headline serif 20     │ Headline             │ Headline         │
```
- The `+` button expands an inline summary (2–4 sentences), shows the labels, and adds an "Open source ↗" link. *(AI mode. In headline mode it expands the excerpt instead; see below.)*
- The carousel is horizontal scroll-snap with arrow buttons and keyboard support. Times use Plex Mono, colored `--gold-ink`.
- The "Rest of Today" carousel may include `ai-tech` stories, at most 3 of them.
- **Dates are data-derived, never wall-clock.** "Today" = stories whose `publishedAt`, converted to `America/New_York`, falls on the same calendar day as the latest `publishedAt` in the data. The page heading formats that date. Compute all of this at build time in `lib/dates.ts`; never call `new Date()` during render (it causes hydration mismatches and makes a static page claim the wrong day). Under the heading, show "Updated {latest publishedAt, h:mm a ET}" in meta text so a stale build is visible.
- **Editorial emphasis: personal finance and fintech lead.** Sub-nav order: **Today · Your Money · Fintech · Regulation · Companies · Papers · AI & Tech · On X**.
- **Ranking lives in `lib/rank.ts`** (the pipeline mirrors it in Python). If a story has `rank`, use it. Otherwise compute it at build time:
  - `score = recency + sourceTier + sectionWeight + aiBonus + consumerImpact`
  - `recency = round(40 × max(0, 1 − hoursOld / 24))`, where `hoursOld` is measured from the latest `publishedAt` in the data (not the clock).
  - `sourceTier`: T1 20, T2 15, T3 8 (stored on the story as `sourceTier`).
  - `sectionWeight`: money 25, fintech 20, regulation 15, companies 10, ai-tech 8, papers 5, on-x 0.
  - `aiBonus`: 10 if `aiInvolved`.
  - `consumerImpact`: a stored 0–10 integer (the pipeline's filter model assigns it; seed data sets it by hand).
  - **Selecting slots 1–5:** take the 5 highest scores. If they hold fewer than 2 Your Money stories (or fewer than 1 Fintech story) and that day has more, swap out the lowest-scoring stories that don't satisfy a quota for the highest-scoring stories that do, until both quotas are met or no candidates remain. Then sort the 5 by score. Slot 1 is the top story. Break ties by `publishedAt` (newer first), then `slug`.
  - **Cap on slots 1–5:** at most **1** `ai-tech` story. Apply it after the Your Money/Fintech quota swap: if 2 or more `ai-tech` stories are in the top 5, swap the lowest-scoring extras for the next-highest non-`ai-tech` stories. Add test cases for this to the `rank.ts` tests (§12).
  - Unit-test this function (§12).
- Each Today headline row shows a small section tag (Your Money / Fintech / Regulation …) in `--gold-ink` caps 11px, so readers see the mix.

**Headline mode** (`site.config.mode = 'headline'`, the launch default; added 2026-12-10 by HEADLINE_MODE_ADDON.md). Lydite launches with no Claude API calls. A news item is the **publisher's own headline plus a short excerpt from its feed**, chosen by Merik, linking to the original. Some items carry a one-line **note** from Merik. The AI-mode layout above stays in the spec and returns when `mode = 'ai'`, with no data-model change.
- **Headline links.** Every story headline links **straight to the source** (new tab, `rel="noopener"`), with a small "↗", and the source name is shown next to it. In AI mode a headline links to `/news/[slug]` when that page exists.
- **The `+` button** expands: the excerpt, the labels (source label only; there are no claim labels without claims), Merik's note if present, "Also covered by", a "Read at {source} ↗" link, and "Story page" when one exists.
- **Merik's note**, wherever it appears (Today slots 1–5, section lists, the expand panel, the story page), renders as a gold-ink "Merik:" label, then the note in Newsreader italic 16/24 `--ink-2`, with a 2px `--gold` left rule. It must never look like the publisher's text.
- **Top story (slot 1):** the headline (serif; the Today block uses 28/36 per CLAUDE.md, overriding the 44/52 in the wireframe) links to the source, then the excerpt as the dek, then the note if present, the labels and source line, then **"Read at {source} ↗"** as a secondary (outlined) button.
- An excerpt under 8 words is empty: the item shows its headline only.

**Below the fold, the home page continues as one long scroll** (ref: 10, 11), in this order: **Your Money → Fintech → Companies → Regulation → Papers → AI & Tech → On X → Launches**. Each section has a serif 36 title, a "See all →" link on the right in `--gold-ink`, a `+` "load more" button centered under it, and 96px of space between sections:

```
Your Money                                                     All personal finance →
[ All ][ Rates & Savings ][ Credit Cards ][ Credit Scores ][ Loans & Mortgages ][ Student Loans ][ Taxes ][ Retirement ][ Scams & Fraud ]
┌ lead (6 col) ───────────────────────┐ │ Headline serif 20            source · time
│ Headline serif 28                   │ │ ───────────────────────────────────────
│ Dek 2 lines                         │ │ Headline serif 20            source · time
│ [AI] tag if AI-related · source     │ │ ───────────────────────────────────────
└─────────────────────────────────────┘ │ Headline serif 20            source · time
```
The lead story sits on the left and 4 stacked stories on the right. The chips filter by personal-finance topic. A small `[AI]` gold-ink tag marks stories where AI is involved (e.g., AI-driven scams, AI credit decisions, AI money assistants).

```
Fintech                                                                Fintech →
[ All ][ Payments ][ Lending ][ Banking ][ Wealth ][ Crypto ][ Big Tech ][ Deals ]
[logo] Headline serif 20          │ [logo] Headline              │ [logo] Headline
Dek 1 line · source · time        │ Dek · source · time          │ Dek · source · time
(3 columns × 2 rows)
```
Fintech chips map to segments (Payments → `payments`, Lending → `lending`, Banking → `banking`, Wealth → `wealth`, Crypto → `crypto`, Big Tech → `big-tech`), except **Deals**, which shows stories with a `dealId`.

```
Companies                                                        Directory →
[logo][logo][logo][logo][logo][logo][logo][logo][logo][logo][logo]   [+]
[ All ][ Lending ][ Payments ][ Wealth ][ Banking ][ Fraud & Risk ][ Data Infra ][ Insurance ][ Crypto ][ Networks ][ Big Tech ][ Banks ]
─────────────────────────────────────────────────────────────────────────────
[logo] Northwind Credit  Lending │ [logo] Halcyon Pay  Payments │ [logo] ...
Dec 7  Headline sans 15/22    +  │ Dec 7  Headline           +  │ Dec 7 ...
Dec 4  Headline               +  │ Dec 2  Headline           +  │ ...
Dec 2  Headline               +  │                              │
```
- The logo row holds up to 12 companies with the most recent stories, found through `Story.companies` (square 44px tiles, 1px rule border). **Tiles show the company's initials in Newsreader on `--wash`. Don't fetch or bundle real company logos in the base layer.** Clicking a tile filters the 3 columns to that company, and the chips filter by segment. Show 3 companies per row, with each company's 3 latest stories.

```
Regulation                                                     All regulation →
[ All ][ CFPB ][ SEC ][ Fed ][ OCC ][ FDIC ][ FTC ][ States ]
[Final rule] CFPB · Dec 8                 │ [Proposed] OCC · Dec 7
Headline serif 20                         │ Headline
Dek 1–2 lines ink-2                       │ Dek
```
Two columns. Each row starts with a status chip and the agency name. Chips filter on the `agency` enum (§6). **States** = `agency: 'state'`, with the regulator's name in `agencyName`.

```
Papers                                                              Papers →
[ All 12 ][ Credit 4 ][ Fraud 3 ][ Advice 2 ][ Payments 2 ][ Fairness 1 ]
[arXiv] Headline serif 18                 │ [arXiv] Headline
Dek 2 lines ink-2                         │ Dek
Authors et al. · Dec 8                    │ Authors · Dec 7
```
Two columns. The badge comes from `venue` (`arxiv` → arXiv, `ssrn` → SSRN, `journal` → Journal) and is a small outlined tag in `--gold-ink`. The author line comes from `authors` (first author + "et al." when there are 3 or more). Chip filters map to Playbook stages through the story's `methods` → `Method.stage`: Credit = score, Fraud = watch, Advice = advise, Payments = move, Fairness = prove.

```
AI & Tech                                                           AI & Tech →
[ All ][ Models ][ Policy ][ Big Tech ][ Startups ][ Agents ][ Safety & Security ][ Research ]
[src] Headline serif 20                  │ [src] Headline
Dek 1 line ink-2                         │ Dek
↳ Why it matters for your money: one line, ink-2 italic, gold-ink "↳"
Source · time                            │ Source · time
(2 columns × 3 rows)
```
Chips filter on `aiTopic` (§6). In headline mode the "↳ Why it matters for your money" line shows **Merik's note** (styled as his note) when the story has one, and is omitted otherwise.

```
On X                                       (hidden when config.x.enabled = false)
Today's Most Shared            │ Latest Posts
[favicon] Link title           │ [avatar] Name @handle · Dec 8   │ [avatar] Name ...
domain.com                     │ role line ink-3                 │ ...
(5 rows)                       │ One-line AI summary serif 16    │
```
With `config.x.enabled = false` (the default), hide this section in production builds and show it with SAMPLE data in `pnpm dev` so the layout can be reviewed. Avatars are initials on a `--wash` circle. Never fetch real profile photos.

```
Launches                                                    Playbook · Tools →
┌────────────────┐ ┌────────────────┐ ┌────────────────┐ ┌────────────────┐
│ Feature · Dec 7│ │ App · Dec 7    │ │ API · Dec 7    │ │ Policy · Dec 6 │
│ Headline 16/22 │ │ Headline       │ │ Headline       │ │ Headline       │
│ [logo] Company │ │ [logo] Company │ │ [logo] Company │ │ [logo] Company │
└────────────────┘ └────────────────┘ └────────────────┘ └────────────────┘
```
Four cards (1px rule border, 4px radius) for new AI features shipped by banks and fintechs. Types: Feature · App · API · Model · Policy (a company's own AI-use or data policy).

### 5.3 News sub-tabs (Your Money, Fintech, Regulation, Companies, Papers, AI & Tech)
**Your Money** and **Fintech** use the same list layout plus their chip filters from the home sections. **AI & Tech** uses the same list layout, with the `whyItMatters` line under each dek and the `aiTopic` chips (in headline mode, Merik's note fills that line, or it's omitted). In headline mode the dek is the excerpt, and a row with a note shows it under the dek. Your Money also gets a right rail, "Official consumer alerts", with the latest 5 items from the CFPB consumer blog, FTC Consumer Alerts and IRS newsroom, each linking out.

A reverse-chronological list grouped by date. Each row shows the headline (serif 22), dek (one line, truncated), labels, source and time. Regulation rows also carry a **status chip** (Proposed / Final rule / Guidance / Enforcement / Speech) and the agency name.

### 5.4 Story page `/news/[slug]`
**Which stories get a page:** only stories with a `note` or a `summary` (in either mode). Other stories have no internal page, so the sitemap and Pagefind skip them, and every link to them goes to the source.

**Note-only page (headline mode):** headline, source + time, the excerpt in a quote-styled block labeled "From {source}", Merik's note (under a "Why it matters for your money" label on `ai-tech` stories), a prominent **"Read the full story at {source} ↗"** button, the labels, "Also covered by", topic tags and companies, and related stories. Footer: *"Headline and excerpt from {source}. Selected by Merik{, with a note}. Read the source for the full story."* (the name comes from `reviewedBy`).

**AI-written page** (stories with a `summary`; AI mode, or sample stories that keep the AI shape): headline, dek, label row, then the summary (from the data, 120–220 words). Next comes a **"What the source says"** box listing key claims, each with its claim-strength label, then a prominent **"Read the original at {source} ↗"** button. Below that are topic tags and 3 related stories (most shared `companies`, then `topics`, then the same `section`; newest first). If `alsoCoveredBy` has entries, list them as "Also covered by".

When `whyItMatters` is present, show it in a wash box right under the dek, labeled "Why it matters for your money".

Claim-strength labels and the "What the source says" box render only when `claims` exist. Footer line for AI-written stories, chosen by `reviewedBy`:
- **`reviewedBy` set:** *"Written and checked by AI models against the linked source, then approved by {reviewedBy} before publishing. Check the source."*
- **`reviewedBy` empty:** *"Written and checked by AI models against the linked source. No person reviewed it before publishing. Check the source."*

**Conflict disclosure.** `site.config.ts` holds `disclosures: [{ companySlugs: ['capital-one-financial-7', 'discover-global-network', 'brex-capital-one'], text: "[[Merik has worked at Capital One. — final wording TBD]]" }]`. A story whose `companies` intersects a disclosure's `companySlugs` shows that text in a wash box above the summary, and so does the matching company profile.

`site.config.ts` holds `mode: 'headline' | 'ai'` (default `'headline'`; every headline-mode behavior keys off it, and `pipeline/config.yaml` mirrors it) and `humanReview: true` while Merik approves every story. In headline mode, approval *is* Merik's selection. While it's `true`, the build fails if a non-sample story lacks `reviewedBy` (§12). Seed stories set `reviewedBy: "Merik"`.

### 5.5 Posts  (ref: 02-memos.png)
Page title "Posts". Rows alternate image-left/image-right. Each row has the date (Plex Mono), title (serif 40), dek (sans 20, ink-2) and a **Read** button (ink fill, white text). Cover images are local SVG/PNG in `public/posts/`. Generate simple on-brand placeholder covers: white field, ink grid of small squares, and one gold streak. Do not show photos of people.
**Post page:** serif title, dek, byline "Merik · date · X min read", and an MDX body with styled h2/h3, blockquote (gold left border 3px), tables, footnotes and figure captions. End with a subscribe card (wash bg) and the line *"For education only. Not financial, investment, tax or legal advice."*

### 5.6 Deals  (ref: 03-market.png)
Title "Deals". Segment chips with counts (All · Lending · Payments · Wealth · Banking · Fraud & Risk · Data Infra · Insurance · Crypto · Networks · Big Tech · Banks), a **Type** filter (All · Funding · Acquisition · Merger · IPO · Partnership · Charter/License), a "Find a company" input, and a [Table | Map] toggle. **Map** shows a placeholder state for now ("US map coming with the pipeline").
Columns: **Date · Company (initials tile + name) · Segment chip · Type · Round/Detail · Amount · Valuation · Investors (first 3, then "+N")**. Every column sorts, and null values always sort last in both directions. Valuation shows "Not public" in `--ink-3` when it isn't disclosed. Each row links to the company profile. Amount and valuation use Plex Mono, right-aligned, formatted from integer USD (e.g., `$45M`, `$1.2B`). `amountDisplay` overrides the formatter when present.

### 5.7 Directory  (ref: 04-directory.png)
Title "Directory". A **New Companies** panel: companies whose `addedAt` falls within 7 days of the latest `addedAt` in the data, excluding bulk imports (`source` of `yc-directory`, `fed-lbr` or `fdic`), with a maximum of 6. Hide the panel when it's empty. Segment chips with counts, search, and the Table/Map toggle.
Columns: **Company · Segment · Funding (total raised) · Last round (+ date) · Named partners/customers · HQ (City, ST) · Founded**.

**Two empty states, never confused** (see `FieldStatus`, §6):
- **"Not public"** (`--ink-3`): someone checked, and the company hasn't disclosed the figure. Shown only when the field's status is `undisclosed`, with the check date in a tooltip.
- **"Not yet sourced"** (`--ink-3`, italic): nobody has researched it yet. This is the default for every empty field in the real-company imports.

Never write "Not public" for a field nobody has checked: Stripe's valuation, for example, *is* public. Lydite just hasn't sourced it yet.
**Scale:** the Directory now holds about 450 real companies (§7a), so paginate at 50 rows, keep sort and filter client-side over a prebuilt JSON index, and add these filters: **Source** (All · Watchlist · YC · Banks), an **AI-native** toggle, **Audience** (Consumer · Business · Mixed) and **Consumer-facing** (for banks). For banks, show **Assets** with an "as of" date and footnote in place of Funding, and Fed rank in place of Last round. For YC companies, show "YC {batch}" in the Last round column, footnoted to the YC page. Show `oneLiner` in quotes with the label "In its words" and a footnote to the YC directory, because it's the company's own description.
Pin a row for **Lydite itself** at the top with a gold-ink "From Lydite" badge and a wash background.
**Company profile `/directory/[slug]`:** name, segment, one-paragraph description, a facts table where **every figure carries a numbered footnote** linking to its source, a "Last checked: date" line (or "Not yet checked"), a "Couldn't confirm:" list, and the company's deals (by `companySlug`/`counterpartySlug`) and stories (by `Story.companies`). Generate all ~470 profiles statically. Sample companies show the SAMPLE chip.

### 5.8 Playbook · Methods  (ref: 05-training.png)
Title "Playbook" with a [Methods | Tools] toggle. A **Latest** strip of 3 newest method-tagged stories in 3 columns (date · method tag in gold-ink, serif headline, source).
**Methods** is a horizontal 5-stage timeline (ink line, ink dots) with a legend: ● Standard (ink) ● Emerging (gold) ● Debated (rust).

| Stage | Methods (seed) |
|---|---|
| **Score It**: deciding who gets credit | Cash-flow underwriting · Alternative-data credit scoring · ML pricing |
| **Watch It**: stopping fraud and crime | Transaction fraud models · AML transaction monitoring · Identity/deepfake detection |
| **Advise It**: helping people decide | Robo-advice · LLM money assistants · Personalized offers |
| **Move It**: moving money | Agentic payments · Smart routing · Real-time payments risk |
| **Prove It**: showing it's fair and safe | Explainability / adverse-action reasons · Fair-lending testing · Model risk management |

Each method links to `/playbook/methods/[slug]`, which shows a definition, how it works (3 short paragraphs), status, why it's debated (if it is), related stories and the regulators involved.

### 5.9 Playbook · Tools
A table of consumer AI money apps: **Tier badge · Tool · What it does · Segment · Points · Last checked**. Each tier badge uses the tier ramp color, and hovering shows the point breakdown. A rubric card sits above the table (copy in §8.4). Seed it with **fictional sample tools only** (§7).

**Tier is derived, not entered.** `lib/tier.ts` computes it from `total` and `regulatedProvider`: 80+ and regulated → S; 80+ and not regulated → **A** (capped); 60–79 → A; 40–59 → B; 20–39 → C; under 20 → D. `total` must equal the sum of `points`. The build fails on any mismatch (§12).

### 5.10 About / Methodology  (ref: 06–08)
A two-column layout: section title (serif 40) on the left at 4 columns, content on the right at 8 columns, with an anchor nav at the top. Sections: About Lydite · Publishing Process · Labels · Methodology (Directory, Deals, Tools) · Sources & Coverage · Limits & Disclosures. Copy is in §8.

### 5.11 Footer
Logo, a one-line description, nav links, the "Not financial advice" line, "© {year} Lydite" (year taken from the build date), and RSS links (`/rss.xml` for posts, generated at build).

### 5.12 Admin (`/admin`): writing, uploading and sending newsletters — **PART B, separate session**

> Don't build this in Part A. Part A only has to make sure the post loader in `lib/data.ts` already reads `content/posts/*.mdx`, `*.md` and `*.html`, so Part B adds no new plumbing.

Don't build a separate admin app. Use **Sveltia CMS** (a free, open-source, Git-based CMS that loads as a static page) at `public/admin/index.html` + `public/admin/config.yml`, with the **GitHub backend**. Every save is a commit, which triggers a Cloudflare Pages rebuild. Authentication uses the free `sveltia-cms-auth` Cloudflare Worker (GitHub OAuth). Document its deploy steps in the README.

**`/admin` and everything under it must sit behind Cloudflare Zero Trust Access (free tier), limited to Merik's email.** This is required: a static export has no other way to keep a path private. Anything not behind Access is public.

**Collections** in `config.yml`:
1. **Posts / Newsletters** (`content/posts/`). Fields: title, dek, date, slug, cover (image upload to `public/posts/`), topics (select from `content/topics.ts` ids), body (markdown), `channel` (site · newsletter · both), `edition` (daily · weekly · special), `sendStatus` (draft · ready · sent), `draft` toggle.
   - **Drafts:** Sveltia's docs list Editorial Workflow (Drafts → In Review → Ready) as unsupported. Check the installed version first. If it still isn't supported, use the `draft: true` toggle: drafts are committed to `main` but excluded from the build, RSS, sitemap and Pagefind. Don't switch to a different CMS without asking.
   - **`sendStatus: sent`** is set only by CI. If the installed Sveltia version can't mark a field read-only, CI reverts any manual change to `sent` and fails the run with a message.
2. **Upload an existing newsletter.** Same collection, in three formats, stored as files of different types. **Never put HTML into an `.mdx` file**: MDX compiles HTML as JSX, and pasted email HTML (`class=`, unclosed tags, inline styles) breaks the build.
   - Pasted or uploaded **Markdown** → `content/posts/{slug}.md` (plain Markdown, no JSX).
   - Pasted or uploaded **HTML** → `content/posts/{slug}.html` with a sidecar `{slug}.yml` for frontmatter. At build, the HTML goes through `rehype-sanitize` with an allow-list (p, h2–h4, a, strong, em, ul, ol, li, blockquote, img, figure, figcaption, table elements, hr, br). Scripts, iframes, styles, forms, event handlers and 1×1 tracking images are stripped.
   - **.docx** → uploaded to `content/inbox/`. A GitHub Action (`docx-to-md.yml`) converts it with `pandoc` to `content/posts/{slug}.md`, extracts images to `public/posts/{slug}/`, sets `draft: true`, deletes the inbox file and commits.
3. **Review queue** (`pipeline/review/queue.json`): a list of AI-written stories with `approve` / `reject` / `edit` fields. A GitHub Action (`review.yml`, on changes to that file) moves approved items into `content/data/stories.json`, stamps `reviewedBy: "Merik"`, removes them from the queue, and commits. This is how Merik approves stories while `humanReview` is `true`.
4. **Manual companies** (`content/data/companies.manual.json`): add or correct companies by hand. Every figure field requires a footnote URL. Manual entries take precedence in the merge (§7a).

**Sending** (`.github/workflows/newsletter.yml`, on push to `main`, `paths: content/posts/**`):
- For each post with `channel` ∈ {newsletter, both} and `sendStatus: ready`: render email-safe HTML (inline CSS, max 640px, ink-on-white, gold rule, plain-text fallback, footer with the disclaimer and an unsubscribe placeholder).
- If `config.buttondown.apiEnabled` is `true` (it needs the Buttondown paid tier), create a **draft** email via the Buttondown API, never auto-send. Then set `sendStatus: sent` after Merik sends it, or set it via webhook later.
- If `apiEnabled` is `false` (the default; the free tier has no API), upload the rendered HTML as a workflow artifact and write it to `out/admin/email/{slug}.html`, which is covered by the Zero Trust rule above, so Merik can paste it into Buttondown.
- **No loops:** every commit made by a workflow uses the message prefix `chore(ci):` and ends with `[skip ci]`. Each workflow also exits early when the triggering commit's author is `github-actions[bot]`.
- The automated **daily digest** uses the same renderer: top 5 approved stories plus links. It's built nightly but sent only when Merik marks it `ready`.

---

## 6. Data model (`lib/schema.ts`, Zod + inferred types)

```ts
SourceLabel   = 'peer-reviewed' | 'preprint' | 'company' | 'press' | 'regulator' | 'filing' | 'x-post'
ClaimLabel    = 'filed' | 'company-reported' | 'reportedly' | 'unverified'
RegStatus     = 'proposed' | 'final-rule' | 'guidance' | 'enforcement' | 'speech'
Segment       = 'lending' | 'payments' | 'wealth' | 'banking' | 'fraud-risk' | 'data-infra' | 'insurance' | 'crypto' | 'networks' | 'big-tech' | 'incumbents'
DealType      = 'funding' | 'acquisition' | 'merger' | 'ipo' | 'partnership' | 'charter-license'
NewsSection   = 'money' | 'fintech' | 'companies' | 'regulation' | 'papers' | 'ai-tech' | 'on-x'
MoneyTopic    = 'rates-savings' | 'credit-cards' | 'credit-scores' | 'loans-mortgages' | 'student-loans' | 'taxes' | 'retirement' | 'scams-fraud'
AiTopic       = 'models' | 'policy' | 'big-tech' | 'startups' | 'agents' | 'safety-security' | 'research'   // 'startups' added 2026-12-12 (Merik)
MethodStatus  = 'standard' | 'emerging' | 'debated'
ClassifiedBy  = 'rules' | 'llm' | 'manual'

Agency        = 'cfpb' | 'sec' | 'fed' | 'occ' | 'fdic' | 'ftc' | 'finra' | 'irs' | 'state'
Venue         = 'arxiv' | 'ssrn' | 'journal'
FigureField   = 'fundingTotal' | 'lastRound' | 'valuation' | 'assets' | 'partners' | 'founded'

Story   { slug, headline /* the publisher's own in headline mode */,
          dek?, summary?, claims?: {text, label: ClaimLabel}[]   /* AI mode only (invariant 12); samples may keep them */,
          excerpt: string /* plain text from the publisher's feed, ≤ 40 words and ≤ 320 chars, cut at a sentence
                             boundary where possible, else a word boundary + "…"; '' when under 8 words (invariant 11) */,
          note?: string /* ≤ 280 chars, Merik's take; needs noteBy and reviewedBy */, noteBy?: string,
          classifiedBy: ClassifiedBy, section: NewsSection,
          sourceLabel, sourceName, sourceUrl, sourceIcon?, sourceTier: 1|2|3,
          publishedAt (ISO 8601 with explicit offset, e.g. 2026-12-08T15:07:00-05:00), rank?: number,
          topics: TopicId[], segments: Segment[], companies: string[] /* Company slugs, may be [] */,
          methods?: string[] /* Method slugs */, regStatus?: RegStatus, agency?: Agency, agencyName?: string,
          authors?: string[], venue?: Venue /* papers only */, dealId?: string /* links to Deal.id */,
          partlyVerified?: { detail: string }, moneyTopic?: MoneyTopic, aiTopic?: AiTopic,
          whyItMatters?: string /* ≤ 160 chars */, aiInvolved: boolean,
          consumerImpact: number /* integer 0–10 */, score?: number, reviewedBy?: string,
          alsoCoveredBy?: {name, url}[], sample: boolean }
Deal    { id, date, type: DealType, companySlug, counterpartySlug?, status: 'announced'|'pending-approval'|'closed'|'terminated', round,
          amount: number|null /* integer USD */, amountDisplay?, valuation: number|null /* integer USD */,
          investors: {name, lead?: boolean}[], sourceUrl, sourceLabel, sample: boolean }
Company { slug, name, segment: Segment[], description, hq: {city, state}, founded?: number,
          fundingTotal?: {value /* integer USD */, footnote}, lastRound?: {name, date, footnote},
          partners: {name, footnote}[], footnotes: {n, title, url, accessed}[],
          lastChecked?: string /* absent = never checked */, unconfirmed: string[],
          undisclosed?: FigureField[] /* checked on lastChecked; the company doesn't disclose these */,
          addedAt, pinned?: boolean, sample: boolean,
          // added for the real-company datasets in §7a:
          source?: 'yc-directory'|'watchlist'|'fed-lbr'|'fdic'|'manual', sources?: string[] /* set by merge */, group?: string, ticker?: string|null,
          products?: string[], watchFor?: string[], aiNative?: boolean, audience?: 'consumer'|'business'|'mixed',
          oneLiner?: string, website?: string|null, ycBatch?: string, teamSize?: number|null,
          consumerFacing?: 'yes'|'limited'|'no'|'unknown', charter?: string, holdingCompany?: string|null,
          assets?: {valueMillions, display?, asOf, footnote} | null, fedRank?: number|null }
Method  { slug, name, stage: 'score'|'watch'|'advise'|'move'|'prove', status: MethodStatus,
          definition, body, debate?, regulators: string[] }
Tool    { slug, name, does, segment, points: {reach, independent, transparency}, total,
          tier: 'S'|'A'|'B'|'C'|'D', regulatedProvider: boolean, lastChecked, sample: boolean }
Launch  { slug, type: 'feature'|'app'|'api'|'model'|'policy', headline, companySlug, date,
          sourceUrl, sourceLabel, sample: boolean }
XPost   { id, handle, name, role, summary, url, postedAt, sample: boolean }
SharedLink { title, domain, url, shareCount, date, sample: boolean }
Post    (frontmatter) { title, dek, date, slug, cover, topics: TopicId[], readingTime, draft?: boolean }
```

**Derived rules (implement in `lib/`, not in pages):**
- **Field status** (`lib/fieldStatus.ts`): for any company figure, *sourced* if the value is present (with its footnote), *undisclosed* if it's listed in `undisclosed`, otherwise *unsourced*. UI text: sourced → the value + footnote; undisclosed → "Not public"; unsourced → "Not yet sourced" (§5.7).
- **Funding** is never summed from deals. `fundingTotal` is shown only as a sourced figure.
- **Labels** (`lib/labels.ts`): one map from every enum id to its display label, used by every chip, table and tag. Example: `incumbents` → "Banks", `fraud-risk` → "Fraud & Risk", `final-rule` → "Final rule", `state` → "States". Also `ai-tech` → "AI & Tech", and every `AiTopic` label ("Models", "Policy", "Big Tech", "Agents", "Safety & Security", "Research").
- **Topic ids:** each `MoneyTopic` id is also a `TopicId` (the same string), so `/topics/credit-cards` lists every story with `moneyTopic: 'credit-cards'` or `'credit-cards'` in `topics`.

**Topics** live in `content/topics.ts` as a **provisional** list (Merik will consolidate later). Keep it as config with `{id, label, provisional: true}`:
AML · Banking · Blockchain · Crypto · Fintech · Insurtech · Lending · Open Banking · Payments · Platform-as-a-Service · Regulation · Technology · User Experience · Funding · Interviews, plus the 8 personal-finance topics above (Rates & Savings, Credit Cards, Credit Scores, Loans & Mortgages, Student Loans, Taxes, Retirement, Scams & Fraud), plus `{ id: 'ai', label: 'AI', provisional: true }` (Merik's own AI essays are Posts tagged `ai`).
Topic chips render as small outlined tags and link to `/topics/[id]`.

---

## 7. Seed data rules (important)

- Seed **every** collection so each page looks full: **56 stories** (`section` holds one value, so the minimums below already need 52): 12 Your Money covering every money topic, 10 Fintech (at least 2 with a `dealId`), 4 Regulation with different statuses and agencies, 6 Papers (with `authors` and `venue`), 18 Companies (3 each for 6 sample companies, linked through `companies`), and 6 AI & Tech (1 per `aiTopic`, each with `whyItMatters`, 2 of them on the latest day; same rules as other seed stories: fictional, `sample: true`, `example.com` sources, no real companies). Put at least 14 stories on the latest day, including at least 3 Your Money and 2 Fintech, so the quota logic and the carousel are both exercised. Mark 1 story `partlyVerified`. Every seed story sets `sourceTier`, `consumerImpact`, `excerpt`, `classifiedBy` and `reviewedBy: "Merik"`. **Headline mode (2026-12-10):** 10 seed stories have the headline-mode shape (no `dek`, `summary`, `claims`, `whyItMatters` or `partlyVerified`; an `excerpt`; `classifiedBy: 'rules'`), 4 of them with a sample `note` (`noteBy: "Merik"`), including the seed day's top story and one `ai-tech` story. The other 46 keep the AI-mode shape (`classifiedBy: 'llm'`) so both layouts stay testable. Seed stories link **only to sample companies**, never to real ones. Also seed: 10 deals, 16 companies across all segments (plus the pinned Lydite row), 15 methods, 10 tools across all tiers, 4 posts, 8 launches, 6 X posts and 5 shared links.
- **All seed entries must be fictional and marked `sample: true`.** Use obviously invented company names (e.g., "Northwind Credit", "Halcyon Pay", "Ferrule Wealth") and `example.com` source URLs. **Never** invent news, numbers or quotes attributed to real companies, regulators or people.
- Any item with `sample: true` shows a small **SAMPLE** chip (ink-3 outline) so placeholder content can never be mistaken for real reporting.
- The 4 seed posts are placeholder essays titled "Why Lydite", "What a touchstone has to do with your credit score", "How this site checks its sources" and "What a new AI model release means for your bank app" (topic `ai`). Write them in short lorem-free English (150–300 words each), flagged in frontmatter `draft: true` so Merik replaces them before launch.

### 7a. Real-company datasets (already in the repo, import as-is)

These files contain **real companies with sourced fields only**. Import them through `lib/data.ts`, validate them with Zod, and merge them with the fictional seed companies. They render with no SAMPLE chip. **Never add figures to them.** Every empty field shows "Not yet sourced" unless the entry lists it in `undisclosed` (§6, §5.7). The one exception is bank assets from the Fed release, which are sourced figures and render with their footnote.

**Merge and dedupe (`lib/merge.ts`, unit-tested).** The same company appears in more than one file (Stripe and Coinbase, for example, are in both the watchlist and YC).
1. Match records by `slug`. If slugs differ, match by the normalized `website` domain (lowercase, strip `www.`, protocol and path). Never match by name alone.
2. Precedence when both records have a field: `manual` > `watchlist` > `fdic` > `fed-lbr` > `yc-directory`. Merge field by field, and each kept field brings its own footnote. Combine `footnotes` and renumber them per profile.
3. Union `segment`, `products` and `watchFor`. Keep `ycBatch` and `oneLiner` from YC even when another record wins.
4. Record every source that contributed in `sources: string[]` on the merged record.
5. Write a build log line for each merge (`merged stripe: watchlist + yc-directory`). The build fails if two records share a website domain but have different slugs and no explicit `aliasOf` entry in `content/data/aliases.json`.

| File | Rows | What it is | Source |
|---|---|---|---|
| `content/data/companies.watchlist.json` | 101 | Card networks, payment rails, Big Tech & platforms, AI labs in commerce, processors/acquirers, BNPL, P2P/remittance, stablecoin rails, neobanks, data/credit/identity, wealth | Lydite's curated list. Newsroom/feed URLs and SEC CIKs are `TODO-verify` |
| `content/data/companies.yc.json` | 275 | Every **active, US-based** company in Y Combinator's Fintech directory, with segment, AI-native flag, audience, batch, team size and one-liner | yc-oss open mirror of ycombinator.com/companies?industry=Fintech, pulled 2026-12-08 |
| `content/data/banks.json` | 77 | The 60 largest US commercial banks with assets as of 2026-06-30 and a consumer-facing flag, plus 17 consumer savings banks, credit unions, digital banks and industrial banks (figures pending) | Federal Reserve Large Commercial Banks release + manual list |

Regenerate scripts (already written; keep them and don't rewrite them):
- `pipeline/refresh_yc.py`: re-pulls the YC fintech list and rebuilds `companies.yc.json`. Schedule it weekly in the pipeline workflow (commented out like the rest).
- `pipeline/seed_banks.py`: pulls **every** active FDIC-insured bank from the FDIC BankFind API into `content/data/banks.fdic.json` (`--min-assets-b 1` for $1B+ only). The Directory should read this file when it exists and fall back to `banks.json` otherwise. Credit unions need NCUA data (TODO in the script).
- Segments in `companies.yc.json` come from keyword scoring, so label them "auto" in the UI (small ink-3 "auto" tag on hover). The pipeline will later let a Haiku pass reclassify them.

---

## 8. Site copy (original; use verbatim)

> Revised by Merik on 2026-12-08: §8.2 step 1, §8.4 Directory, §8.6 last bullet. Revised 2026-12-09: §8.2 step 2, §8.5 Research and AI. Revised 2026-12-10 for headline mode (HEADLINE_MODE_ADDON.md): §8.2 and §8.6 first bullet replaced (both **approved by Merik, 2026-12-10**); the AI-mode versions are kept in the comment below. §8.4 Directory, first sentence replaced (**approved by Merik, 2026-12-10**). Revised 2026-12-14 for the AI-infrastructure pivot: §8.1 second paragraph, §8.2 steps 1–2 (and step 2 of the AI-mode copy), §8.3 Regulatory status, §8.5 (**approved by Merik, 2026-12-14**). New §8.4 Directory and Deals text is approved and was applied in Phase 5 (2026-12-14), when the data matched it. The approved Deals text ended with the §8 placeholder rule ("Anything inside `[[…]]` is an unresolved placeholder…"), an instruction to the builder rather than page copy, so it was left out of §8.4. The approved text, for the record:
> **Directory.** Companies building and paying for AI infrastructure: cloud providers, chipmakers, power and cooling suppliers, utilities, data center operators and owners, GPU clouds, and the investors and AI labs behind the demand. Fintech companies and banks from the earlier Directory stay under a Personal Finance filter. Public companies link to their SEC filings. Most figures haven't been researched yet; we fill them in from sources over time. [rest of the paragraph unchanged]
> **Deals.** AI infrastructure deals: capacity leases, power purchase agreements, chip supply agreements, capital spending plans, financings, acquisitions and IPOs. They come only from the company's own announcement, an investor's own page, an official filing or an established newsroom. Never from X posts, newsletters or blogs. Anything inside `[[…]]` is an unresolved placeholder: render it as-is, and list it in the pre-launch checklist (§12).

<!-- use when mode = ai: the AI-mode copy for §8.2 and the first bullet of §8.6. Swap it in (verbatim)
when site.config.mode becomes 'ai', then regenerate content/copy.ts. The copy extractor ignores comments.

### 8.2 Publishing Process (mode = ai)
1. Every morning, we check company newsrooms, US regulators, research papers and established newsrooms for new stories.
2. One AI model keeps stories about AI infrastructure, AI models and labs, and personal finance, and removes duplicates.
3. A second model writes each story using only its original source.
4. A third model checks every sentence against that source and deletes anything the source doesn't support. Stories that fail aren't published.
5. Every story links to its source.

> Posts are written by Merik. News stories are written and checked by AI models, and while the site is new, Merik approves each one before it goes up. Mistakes can still get through. Check the source.

### 8.6 Limits & Disclosures, first bullet (mode = ai)
- AI models write and check every news story (see Publishing Process).
-->

### 8.1 About Lydite
> Lydite is the old name for a touchstone. Assayers drew a piece of gold across the black stone, and the color of the streak showed how pure it was. Lydia, the kingdom the stone is named after, also struck the world's first coins.
>
> AI runs on physical things: chips, data centers, power plants and transmission lines, and the money that pays for them. Lydite covers that buildout, focused on the United States and the global supply chain behind it: who is building, who is paying, which grids and rules stand in the way, and the research that sets what comes next. A second desk, Personal Finance, covers news about your own money and the government decisions that move it. Every item links to its source, so you can test it yourself.

### 8.2 Publishing Process
1. Every morning, we check company newsrooms and filings, government agencies, trade publications, research papers and established newsrooms for new stories.
2. Software sorts stories about AI infrastructure, AI models and labs, and personal finance, and removes duplicates.
3. Merik reviews the list and chooses what goes up. Some stories get a short note from him, marked with his name.
4. Every story shows the publisher's own headline and a short excerpt, and links to the original.

> Posts are written by Merik. News items come from their publishers. Lydite doesn't rewrite them. Read the source for the full story.

### 8.3 Labels
**Source:** Peer-reviewed (accepted at a journal or conference) · Preprint (a paper not yet peer-reviewed) · Company (the company's own announcement; we mark claims it makes about itself) · Press (a news report) · Regulator (a release, rule or action from a US agency) · Filing (an SEC or other official filing) · X post (a post by the named person, linked).
**Claim strength:** Filed (in a regulatory filing or audited report) · Company-reported (the company says so, and nobody independent has confirmed it) · Reportedly (a newsroom reported it without confirmation) · Unverified (we couldn't confirm it; shown only when the story depends on it).
**Regulatory status:** Proposed · Final rule · Guidance · Enforcement · Speech · Decision (a rate decision, an order or a ruling) · Data release (official statistics, such as inflation, jobs or energy data) · Research (a paper by an agency's own staff).
**Partly verified:** the main claim holds, but one detail couldn't be confirmed. The story names that detail.

### 8.4 Methodology
**Directory.** Companies building and paying for AI infrastructure: cloud providers, chipmakers, power and cooling suppliers, utilities, data center operators and owners, GPU clouds, and the investors and AI labs behind the demand. Fintech companies and banks from the earlier Directory stay under a Personal Finance filter. Public companies link to their SEC filings. Most figures haven't been researched yet; we fill them in from sources over time. Every figure has a numbered footnote to its source. When we've checked and a figure isn't public, the profile says "Not public." When we haven't researched a figure yet, it says "Not yet sourced." A newer figure always replaces an older one, never the reverse. Each profile shows when it was last checked and what couldn't be confirmed.
**Deals.** AI infrastructure deals: capacity leases, power purchase agreements, chip supply agreements, capital spending plans, financings, acquisitions and IPOs. They come only from the company's own announcement, an investor's own page, an official filing or an established newsroom. Never from X posts, newsletters or blogs.
**Tools.** Consumer AI money tools are scored out of 100:
- **Reach**, up to 40: app-store rating volume and downloads.
- **Independent review**, up to 30: coverage by established consumer and financial publications.
- **Transparency**, up to 30: published fees, data-sharing practices, and disclosure of how AI is used.

Tiers: **S** = offered by a regulated provider and scores 80+ · **A** 60–79 · **B** 40–59 · **C** 20–39 · **D** under 20. A tier describes evidence and transparency. It is not a recommendation.

### 8.5 Sources & Coverage
**Government:** energy and trade agencies (FERC, Department of Energy, EIA, NRC, Commerce's export controls) and state utility commissions; for Personal Finance, the CFPB, SEC, Federal Reserve, OCC, FDIC, FTC, FINRA, Treasury, BLS and state financial regulators. **Research:** arXiv (computer hardware, distributed computing, AI, machine learning, quantitative finance), peer-reviewed journals, and announcements from major AI labs. **Companies:** official newsrooms, blogs and SEC filings. **News:** established newsrooms; data center, semiconductor and energy trade publications; and press wires. We only use sources anyone can read for free, so you can always check our work. **People:** a curated list of engineers, founders, researchers, regulators and journalists on X (coming soon). **Coverage:** focused on the United States, including the global supply chain behind American AI infrastructure.

### 8.6 Limits & Disclosures
- News items are publishers' headlines and short excerpts, chosen by Merik. His notes are labeled as his and are his opinion.
- Lawsuits and enforcement actions are allegations until a court or agency rules.
- Everything here is for information and education only. None of it is financial, investment, tax or legal advice, and nothing here is a recommendation to buy, sell or use any product.
- Company names and logos belong to their owners. Showing them implies no endorsement.
- Merik has worked at [[Capital One — confirm wording, and confirm Capital One's outside-activity and public-communication policy allows this site, before launch]]. Stories and profiles about Capital One and the companies it owns carry a disclosure line, and posts disclose any other relevant relationship.

---

## 9. Pipeline scaffold (inactive; structure only) — **PART B, separate session**

Create `pipeline/` (Python 3.12, `uv` or `pip` + `requirements.txt`):
```
pipeline/
  README.md          ← explains the 4 stages + review queue + how it writes JSON and commits
  config.yaml        ← mode: headline (mirrors site.config.mode; RSS_PIPELINE §8h); models: filter=claude-haiku-5-5, writer=claude-haiku-5-5, checker=claude-sonnet-5-5;
                       daily_spend_cap_usd: 0.25; relevance_keywords: [...]
  sources.yaml       ← the full source registry in §9a
  x_accounts.yaml    ← empty registry Merik will fill (schema in §9b)
  verify_sources.py  ← stub: for each source, find its RSS/Atom feed URL, confirm it returns valid XML,
                       record status + last_checked; never bypass a paywall or robots.txt
  ingest.py  filter.py  write.py  check.py  publish.py   ← typed function stubs with docstrings, no network calls
  prompts/   filter.md  writer.md  checker.md            ← prompt drafts enforcing "source only", label rules, 120–220 words
  review/    queue.json                                  ← stories awaiting Merik's approval
.github/workflows/pipeline.yml   ← daily at 06:17 ET (GitHub cron runs in UTC: `17 11 * * *`, which is 07:17 ET during daylight time;
                                   note this in a comment), schedule COMMENTED OUT, uses ANTHROPIC_API_KEY secret,
                                   commits with `chore(ci): … [skip ci]`
```
### 9a. Source registry (`pipeline/sources.yaml`)

Each entry: `{name, publisher, tier, role, access, sections: [NewsSection], segments: [Segment], url: "TODO-verify", feed: "TODO-verify", us_filter: bool, notes}`.

**Roles** decide what the pipeline may do with a source:
- `primary`: may be the story's source, and its facts can be cited.
- `trade`: may be the story's source. The writer still traces to the primary source (regulator release, company announcement, filing) when the article links one, and cites that instead.
- `consumer`: may be the story's source only for consumer-impact angles. Prefer the primary source.
- `discovery`: used only to *find* stories. The pipeline must trace each item to its original source or drop it. Never cited, never used for Deals.
- `reference`: never ingested as news. Used for Playbook definitions and background only.

**Access rule: free sources only.** Every source a reader can click must be readable without a paid subscription, so anyone can check Lydite's work. A free email registration is acceptable. Metered and paywalled outlets are **excluded entirely**: they aren't ingested, linked, or used for discovery. Record them in `excluded` (bottom of `sources.yaml`) with the reason, and have `verify_sources.py` re-check monthly whether any source has added a paywall. A source that adds one moves to `excluded` automatically and gets flagged for Merik.

**Access** values: `open`, `free-registration`, `verify`. **Trust** rules: use staff-bylined reporting only, never contributor networks, sponsored posts or affiliate product reviews. When an outlet republishes a wire or press release, trace it to the original.

| Tier | Source | Role | Access | Rules / notes |
|---|---|---|---|---|
| 1 | CFPB newsroom & rules | primary | open | Regulation; regStatus from release type |
| 1 | SEC press releases & litigation | primary | open | Regulation, Filing label |
| 1 | Federal Reserve press releases & FEDS Notes | primary | open | Regulation, research |
| 1 | OCC news releases | primary | open | Regulation |
| 1 | FDIC press releases | primary | open | Regulation |
| 1 | FTC press releases | primary | open | Regulation (AI claims, consumer protection) |
| 1 | FINRA news | primary | open | Regulation (wealth, brokerage AI) |
| 1 | SEC EDGAR filings (8-K, S-4, S-1, Form D) | primary | open | Deals: Filed claim label |
| 1 | arXiv q-fin + cs.AI/cs.LG (keyword-filtered) | primary | open | Papers |
| 1 | Company newsrooms (watchlist §9a-2) + Business Wire / PR Newswire / GlobeNewswire | primary | open | Companies; Company label |
| 2 | **AP News** (Business, Technology) | trade | open | Wire-grade; counts as an established newsroom for Deals |
| 2 | **CNBC** (news articles only; Fintech section `cnbc.com/fintech/`) | trade | open | Exclude `/pro/` (paywalled) and CNBC Select (affiliate reviews) |
| 2 | **Axios** (free articles only) | trade | open | Exclude Axios Pro URLs |
| 2 | **TechCrunch** (Fintech `techcrunch.com/category/fintech/`, AI) | trade | open | Deals and launches |
| 1 | **CFPB consumer blog & advisories** | primary | open | Your Money (scams, credit, fees); also feeds the "Official consumer alerts" rail |
| 1 | **FTC Consumer Alerts** (consumer.ftc.gov) | primary | open | Your Money: scams & fraud, AI-enabled scams |
| 1 | **IRS newsroom** | primary | open | Your Money: taxes |
| 1 | **NY Fed Liberty Street Economics / Household Debt and Credit report** | primary | open | Your Money: credit, loans; data stories |
| 2 | **CNBC Personal Finance** (cnbc.com/personal-finance) | consumer | open | **Lead source for Your Money.** News articles only. Exclude CNBC Select and `/pro/` |
| 2 | **AP News: Personal finance hub** | consumer | open | Lead source for Your Money; wire-grade |
| 2 | **CBS News MoneyWatch** | consumer | open | Your Money |
| 2 | **NBC News / ABC News Business** (money stories) | consumer | verify | Your Money; staff reporting only |
| 2 | **Yahoo Finance Personal Finance** (original reporting) | consumer | open | Your Money; skip syndicated pieces |
| 2 | **USA Today Money** | consumer | verify | Your Money; drop if metered |
| 2 | **NPR** (Business, Planet Money) | consumer | open | Consumer-impact angle |
| 2 | **Marketplace** (APM) | consumer | open | Consumer-impact angle |
| 2 | **PBS NewsHour** (Economy) | consumer | open | Consumer-impact angle |
| 2 | **Ars Technica** (Tech policy) | trade | verify | AI policy, security; verify no paywall on news |
| 2 | **Banking Dive** (incl. Fintech topic `bankingdive.com/topic/fintech/`) | trade | open | Daily priority. Bank–fintech partnerships, OCC/FDIC |
| 2 | **Payments Dive** | trade | open | Daily priority. Rails, wallets, agentic payments |
| 2 | **CFO Dive / Retail Dive** (payments-tagged only) | trade | open | Merchant AI, B2B payments |
| 2 | **Finextra** | trade | free-registration | `us_filter: true`. High factual rating; trace press releases |
| 2 | **FinTech Futures** | trade | open | `us_filter: true`. Monthly M&A roundups useful for discovery |
| 2 | **The Financial Brand** | trade | open | Retail bank AI adoption |
| 2 | **PYMNTS.com** | trade | free-registration | High volume. Dedupe aggressively; use the feed excerpt when gated |
| 2 | **BAI Banking Strategies** | trade | verify | Digital CX |
| 2 | **Banking Exchange** | trade | open | Community banks, credit risk |
| 2 | **FinAI News** (formerly Bank Automation News) | trade | verify | AI underwriting; drop if paywalled |
| 2 | **Crowdfund Insider** | trade | open | Lower weight; SEC filings, alt finance |
| 2 | **CoinDesk**, **The Block** (news only) | trade | open | Crypto segment only. Exclude research/pro tiers |
| 3 | **Forbes** (staff bylines only) | consumer | open | Never "Contributor" posts or Forbes Advisor reviews |
| 3 | **Tearsheet** | trade | verify | Keep only if articles are free |
| 3 | **FinTech Magazine** (fintechmagazine.com) | trade | verify | `us_filter: true`. Staff news only; skip sponsored, partner and interview/feature pieces; trace press releases |
| 3 | **FinTech Global** (fintech.global) | trade | verify | `us_filter: true`. News articles only (research reports are paid); trace press releases |
| 1 | OpenAI, Anthropic, Google DeepMind / Google AI, Meta AI, Microsoft AI, Mistral: official news/blog pages | primary | open | AI & Tech. Company label; mark self-claims (e.g., benchmark results) `company-reported` |
| 1 | NIST AI (AI RMF, AI Safety/Standards news), White House OSTP, FTC AI-related actions | primary | open | AI & Tech (policy). Regulation section if the action targets finance |
| 2 | AP News (Technology) | trade | open | AI & Tech |
| 2 | TechCrunch (AI) | trade | open | AI & Tech |
| 2 | Ars Technica (AI) | trade | verify | AI & Tech |
| 2 | The Verge (AI) | trade | verify | AI & Tech; drop if metered |
| — | Brainfood (Simon Taylor), Fintech Business Weekly (Jason Mikula) | discovery | open | Newsletters: discovery only, never cited, never for Deals |
| — | Investopedia | reference | open | Playbook definitions only |

**`excluded` (paid subscription or metered paywall):** Wall Street Journal, Bloomberg, Financial Times, Reuters (metered since 2024), CNN Business (metered), MarketWatch, Barron's, The Information, Fortune, Business Insider, NYT/DealBook, American Banker, Financial Planning (Arizent), Kiplinger, Wired, MIT Technology Review. Also excluded on trust grounds: affiliate review sites (CNBC Select, Forbes Advisor, NerdWallet reviews, Bankrate reviews) and press-release aggregators presented as news.

**Section mapping:** consumer sources → `money` unless the story is about a company or deal (→ `fintech`). Trade sources → `fintech` by default, `regulation` when the primary source is a regulator. The relevance filter has two lanes: (a) any US personal-finance or fintech news with consumer impact, and (b) AI in money. AI isn't required for lane (a), but it adds the aiBonus.

**Section mapping rule:** an AI story moves to **`fintech`** (or `money`) whenever it is about a financial product, a bank, a payment, a lender or a consumer's money. `ai-tech` is only for AI news with no direct finance angle. The `whyItMatters` line then explains the indirect link.

**Ingestion priority:** Tier 1 every run, then Tier 2, then Tier 3. When two sources cover the same event, keep the highest tier and add the others as "Also covered by" links on the story page (add an `alsoCoveredBy: {name, url}[]` field to `Story`).

### 9a-2. Major-player watchlist (`pipeline/watchlist.yaml`)

> `pipeline/watchlist.yaml` and `content/data/companies.watchlist.json` **already exist** with 101 entries covering everything below and more. Extend them. Never overwrite them.

These companies drive the biggest deals and launches in consumer fintech, so they are Tier 1 primary sources. Each entry: `{name, slug, segment, newsroom: "TODO-verify", feed: "TODO-verify", sec_cik?: "TODO", watch_for: [..], notes}`. Seed a Directory profile for each one with `sample: false` and empty figures ("Not yet sourced") until the pipeline fills them from sources. **Do not invent any figures for these real companies.**

| Group | Companies | Watch for |
|---|---|---|
| **Card networks & rails** | Visa, Mastercard, American Express, Discover (now part of Capital One), Zelle (Early Warning Services), The Clearing House (RTP), Federal Reserve FedNow | Acquisitions, agentic-payment programs (Visa Intelligent Commerce, Mastercard Agent Pay), tokenization, stablecoin settlement, network deals with wallets and platforms |
| **Big US consumer banks** | JPMorgan Chase, Bank of America, Wells Fargo, Citi, Capital One, U.S. Bank, PNC, Truist, Goldman Sachs (consumer exit / Marcus), Ally, Synchrony, Discover | Bank M&A, card-portfolio transfers, co-brand switches, AI assistants (e.g., Erica), AI underwriting, fintech acquisitions |
| **Big Tech & social payments** | Apple (Pay, Card, Wallet), Google (Wallet, Pay, Agent Payments Protocol), Amazon (Pay, lending), Meta (Meta Pay), X (X Money), Samsung Wallet, Microsoft, Shopify (Shop Pay), Uber | New wallets and payment products, issuer/network partnerships, money transmitter licenses, bank charter applications |
| **AI labs entering commerce** | OpenAI, Anthropic, Google DeepMind/Gemini, Perplexity, Microsoft Copilot | Agentic checkout, payment-protocol partnerships with networks and processors, finance-specific AI products |
| **Payments platforms** | PayPal (Venmo), Block (Cash App, Square, Afterpay), Stripe, Adyen, Fiserv (Clover), FIS, Global Payments / Worldpay, Toast, Marqeta, Circle (USDC), Coinbase | Acquisitions, stablecoin rails, AI fraud tools, merchant AI, IPOs |
| **Consumer fintechs & neobanks** | Chime, SoFi, Robinhood, Klarna, Affirm, Dave, MoneyLion, Upstart, Brex (acquired by Capital One), Ramp, Mercury, Current, Varo | Funding, IPOs, charters, AI credit models, AI money assistants |
| **Data, credit & identity** | Plaid, MX, Finicity (Mastercard), Experian, Equifax, TransUnion, FICO, Intuit (Credit Karma), Socure, Alloy | AI credit scoring, open-banking access disputes, fraud/identity, acquisitions |
| **Wealth & brokerage** | Charles Schwab, Fidelity, Vanguard, Betterment, Wealthfront, Public, Acorns, Stash | Robo-advice, AI advisors, platform M&A |

**Deal discovery from primary records** (Tier 1, `role: primary`):
- **SEC EDGAR**: 8-K Items 1.01 (material agreement) and 2.01 (completed acquisition), S-4 and DEFM14A (merger filings), S-1/F-1 (IPOs) and Form D (private raises) for watchlist CIKs plus keyword hits. Use EDGAR's free endpoints with a descriptive User-Agent and stay under SEC's rate limit.
- **Federal Reserve Board orders, OCC corporate decisions, FDIC bank applications**: bank mergers, charter approvals and conditional fintech charters.
- **Press wires** (Business Wire, PR Newswire, GlobeNewswire): company announcements, filtered by watchlist names and the relevance keywords. Label them `company`.
- **State money-transmitter license news** for Big Tech payment products. Treat it as `discovery` until it's confirmed by a regulator or company source.

**Deal rules:**
1. A deal reaches the Deals tab only from a company announcement, an investor's own page, a regulatory record or filing, or a free established newsroom (AP, CNBC, Axios, TechCrunch, Banking Dive, Payments Dive).
2. Set `status` from the source: announced, pending-approval, closed or terminated. Update the existing row when its status changes. Never create a duplicate.
3. Partnerships count as deals only when they move a product, portfolio, issuer or network relationship (e.g., a card program changing issuers, or a platform naming its first network partner). Marketing tie-ins don't count.
4. An amount reported by a newsroom without company confirmation gets the `reportedly` label.

### 9b. X accounts (`pipeline/x_accounts.yaml`, left empty for Merik)

Schema: `{handle, name, kind: regulator|company|executive|founder|researcher|journalist|investor, segments: [Segment], why, added_at, verified: bool}`. Add three commented-out example rows using obviously fake handles. X posts may feed only the **On X** tab, using the X post label and linking to the original. They are never a source for Deals or for facts in other sections. Seed it with one real row from Merik: `@CryptoWendyO` (Wendy O; `kind: investor`, `segments: [crypto]`, `verified: false` until checked). X ingestion stays off (`enabled: false` in `config.yaml`) until the budget allows API access. The On X page shows "Coming soon" until then.

Rules to write into the README: keyword prefilter before any LLM call; never store or republish full article text (keep the URL, title and our own summary only); respect robots.txt and each feed's terms; output must validate against `lib/schema.ts` (export JSON Schema from Zod via `zod-to-json-schema` into `pipeline/schema/`).

---

## 10. Quality bar

- Lighthouse ≥ 95 on Performance, Accessibility, Best Practices and SEO for `/`, `/posts/[slug]`, `/directory` and `/directory/[slug]`.
- Semantic HTML, a visible focus ring (2px `--gold` with an ink offset), keyboard-operable carousel, chips and toggles, `aria-current` on the active nav item, and tables with proper `<th scope>`.
- Per-page `<title>`/meta/OG from `site.config.ts`, plus `sitemap.xml`, `robots.txt` and `rss.xml`.
- No layout shift from fonts. No client JS on pages that don't need it (only the carousel, toggles, table sort/filter, search and the newsletter bar are client components).
- Create a `CLAUDE.md` at the repo root that records: the design tokens, the "never copy reference-site branding" rule, the "seed data is fictional and labeled" rule, the "Not public vs. Not yet sourced" rule, the static-export constraint, the build invariants in §12, and the copy in §8 as the source of truth. (CLAUDE.md is written in Part A, phase 1, and updated at the end of every phase.)

---

## 11. Build order

### Part A (this session)

Each phase ends with its acceptance checks passing, `pnpm build` succeeding, and the running site shown. Don't start a phase until the previous one passes. Write `CLAUDE.md` in phase 1 and update it at the end of every phase.

1. **Scaffold:** project, tokens, fonts, logo, favicon, header (newsletter bar + nav + sub-nav), footer, `CLAUDE.md`.
   *Check:* `pnpm build` produces `out/`; the header at 375 and 1280 px matches §2; dismissing the newsletter bar and reloading produces no flash of the bar.
2. **Data layer:** `lib/schema.ts`, `lib/data.ts`, `lib/merge.ts`, `lib/rank.ts`, `lib/tier.ts`, `lib/dates.ts`, `lib/labels.ts`, `lib/fieldStatus.ts`, all seed JSON + posts (§6–7), and the real-company import (§7a). **Build no UI in this phase.**
   *Check:* every test in §12 passes; a build log prints counts per collection and per company source, and the merge log; the deliberately broken fixtures in `tests/fixtures/` (see §12) each fail validation.
3. **News:** Today + home sections + sub-tabs + story page.
   *Check:* the top 5 match `rank.ts` output for the seed day; the quota holds; the date header comes from the data; the footer and disclosure lines switch correctly on `reviewedBy` and `companies`.
4. **Posts:** index + post page + RSS (`.mdx` and `.md` both render; `draft: true` posts are excluded everywhere).
   *Check:* `/rss.xml` validates; drafts appear in `pnpm dev` only.
5. **Deals + Directory + company profiles.**
   *Check:* ~470 profiles generate; a Stripe-like merged record shows both sources; empty fields read "Not yet sourced"; nulls sort last; pagination, filters and sort run client-side with no layout shift.
6. **Playbook:** Methods timeline, method pages, Tools tier table.
   *Check:* tiers come from `tier.ts`; an 80+ unregulated sample tool shows A.
7. **About/Methodology, topics pages, Pagefind search.**
   *Check:* §8 copy matches this file character for character (a test diffs them); `[[…]]` placeholders render and appear in the pre-launch checklist; search finds a seed story by headline in the built site.
8. **Responsive pass at 375 / 768 / 1280 px, then a Lighthouse pass** on `/`, one `/posts/[slug]`, `/directory` and one `/directory/[slug]`. Fix anything below §10. Then write the README (local dev, Cloudflare Pages deploy: build command `pnpm build`, output dir `out`).

### Part B (separate session, after Part A ships)

9. `/admin` (§5.12): Sveltia config, auth Worker and Zero Trust instructions, the newsletter, review and docx workflows.
10. Pipeline scaffold (§9).

**Ask before:** adding any dependency over 50 kB gzipped to the client, adding any paid service, or changing any copy in §8.

---

## 12. Build-time invariants, tests and pre-launch checklist

The trust rules in this document are enforced in code, not left to convention. Each rule below is a Zod refinement or a check in `lib/data.ts`, and **the build fails** when one is broken:

1. **Sample labeling.** Any record with a URL on `example.com` must have `sample: true`. Any record with `sample: true` must use only `example.com` URLs.
2. **No figures without footnotes.** Every company figure (`fundingTotal`, `lastRound`, `assets`, each `partners` item) must reference a footnote that exists in that company's `footnotes`.
3. **No invented figures on real companies.** Records from `watchlist` or `yc-directory` may not carry `fundingTotal`, `lastRound`, `assets` or `partners` unless they came from `companies.manual.json` with footnotes. (The pipeline adds figures later through the manual/merge path.)
4. **Sample stories stay away from real companies.** A story with `sample: true` may list only sample companies in `companies`, and a sample deal may reference only sample companies.
5. **Human review.** While `site.config.humanReview` is `true`, every non-sample story needs `reviewedBy`. In headline mode, approval *is* Merik's selection.
6. **Tier consistency.** Each tool's `total` equals the sum of its `points`, and its `tier` equals `tier.ts` output.
7. **Referential integrity.** Every `companies`, `companySlug`, `counterpartySlug`, `dealId`, `methods` and topic id resolves.
8. **Merge safety.** There are no unaliased domain collisions (§7a).
9. **Deal sourcing.** No deal uses a `sourceUrl` on a domain listed in `sources.yaml` `excluded`, and none uses an `x-post` or discovery-role source. (Until Part B creates `sources.yaml`, read this list from `content/excluded-domains.json`, seeded from §9a.)
10. **AI & Tech completeness** (revised for headline mode). Every story with `section: 'ai-tech'` has `aiTopic`, and no story in another section may set `aiTopic`. `whyItMatters` (≤ 160 characters when present) is required **only in `ai` mode**, on AI-written stories (those with a `summary`), so switching modes never invalidates headline-mode stories already published. In headline mode an `ai-tech` story's `note`, if present, fills the "Why it matters for your money" slot.
11. **Excerpt limit.** `excerpt` is ≤ 40 words and ≤ 320 characters on every non-sample story.
12. **Headline-mode purity.** When `mode` is `'headline'`, non-sample stories have no `summary`, `claims` or `whyItMatters` (nor `dek` or `partlyVerified`, which only the AI writer and checker produce), and `classifiedBy` isn't `'llm'`.

The Story schema also requires `noteBy` and `reviewedBy` on any story with a `note`, and a note is at most 280 characters.

**Unit tests (Vitest, run in `pnpm test` and before `pnpm build` in CI):** `rank.ts` (quota swaps, ties, a day with no Fintech story, the 1-story `ai-tech` cap on slots 1–5), `merge.ts` (slug match, domain match, precedence, footnote renumbering), `tier.ts` (every boundary, including 80+ unregulated), `dates.ts` (a story at 11:30 PM ET on Dec 7 is not "Today" on Dec 8; DST change), `fieldStatus.ts`, `excerpt.ts` (sentence boundary, word-boundary cut with "…", the 40-word/320-char caps, under 8 words → empty, HTML and feed-boilerplate stripping), and one fixture per invariant above that must fail (including invariants 10, 11 and 12). A mode test switches `mode` to `'ai'` and checks the same data still validates and renders the AI layout.

**Pre-launch checklist (`pnpm prelaunch`)** prints and exits non-zero on: any `[[…]]` placeholder in rendered copy, any of the 4 seed posts still present (by slug), Buttondown username still `"lydite"` with its TODO, `x.enabled` misconfigured, or any `sample: true` record that would render in production. (Production hides SAMPLE content only when `site.config.showSamples` is `false`; it defaults to `true` until Merik flips it.)
