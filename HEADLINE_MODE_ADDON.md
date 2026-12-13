# Lydite — Headline Mode (amendment: news without the Claude API)

> **When to run:** in its **own Claude Code session**, after the phase you're on is committed and **before phase 5**. It touches the data layer (phase 2), the News UI (phase 3) and the pipeline spec.
> **Paste:** *"Read CLAUDE.md, BUILD_PROMPT.md, RSS_PIPELINE.md and HEADLINE_MODE_ADDON.md. Apply HEADLINE_MODE_ADDON.md: edit BUILD_PROMPT.md and RSS_PIPELINE.md in place, update the existing data layer and News UI to match, keep every test passing, and add the new tests. Show me the changed News pages in the built site, update CLAUDE.md, and commit as 'headline mode'. Don't start the next phase."*

---

## 0. Intent

Lydite launches with **no Claude API calls**. News items are the **publisher's own headline plus a short excerpt from its feed**, chosen by Merik, and they link to the original. On items that matter, Merik adds a **one-line note** in his own voice. Everything else (feeds, filtering, dedupe, ranking, quotas, caps) runs free on Merik's Mac.

The AI-written path (summaries, claims, checker) **stays in the specs, switched off**, behind `site.config.mode`. Turning it on later must need no rebuild of the data model.

---

## 1. Config

`site.config.ts`: add `mode: 'headline' | 'ai'`, default **`'headline'`**. `pipeline/config.yaml`: add `mode: headline`. Every behavior below keys off this one value.

---

## 2. Data model (edit BUILD_PROMPT §6 and `lib/schema.ts`)

`Story` changes:
- `summary` and `claims` become **optional**. In headline mode, non-sample stories must not have them. Sample stories may keep theirs to show the AI-mode layout.
- Add `excerpt: string`: plain text from the publisher's feed, **≤ 40 words**, cut at a sentence boundary where possible, otherwise at a word boundary with "…".
- Add `note?: string` (≤ 280 chars, Merik's take) and `noteBy?: string`. A note needs `noteBy` and `reviewedBy`.
- Add `classifiedBy: 'rules' | 'llm' | 'manual'`.

**§12 invariants**, added or changed:
- **11. Excerpt limit.** `excerpt` ≤ 40 words and ≤ 320 chars on every non-sample story. Build fails otherwise. Add a fixture.
- **12. Headline-mode purity.** When `mode` is `'headline'`, non-sample stories have no `summary`, no `claims` and no `whyItMatters`, and `classifiedBy` isn't `'llm'`. Add a fixture.
- **10 (AI & Tech), revised.** `aiTopic` stays required for `ai-tech`. `whyItMatters` is required **only in `ai` mode**. In headline mode, an `ai-tech` story's `note` (if present) fills the "Why it matters for your money" slot.
- **5 (human review)** is unchanged: every non-sample story needs `reviewedBy`. In headline mode, approval *is* Merik's selection.

---

## 3. UI changes (edit BUILD_PROMPT §5.2–5.4 and the phase 3 components)

- **Headline links.** In headline mode, a story headline links **straight to the source** (new tab, `rel="noopener"`), with a small "↗" and the source name. The `+` button expands: excerpt, labels (source label only, since there are no claim labels without claims), Merik's note if present, and "Also covered by".
- **Merik's note**, wherever it appears (Today slots 1–5, section lists, expand panel), renders as: a gold-ink "Merik:" label, then the note in Newsreader italic 16/24 ink-2, with a 2px `--gold` left rule. It must never look like the publisher's text.
- **Top story (slot 1):** the headline (still serif 44/52) links to the source, then the excerpt as the dek, then the note if present, then "Read at {source} ↗" as a secondary button.
- **Story pages** `/news/[slug]` are generated **only** for stories with a `note` or a `summary`. Other stories have no internal page, so sitemap and Pagefind skip them. On a note-only page: headline, source + time, excerpt in a quote-styled block labeled "From {source}", Merik's note, a "Read the full story at {source} ↗" button, labels and related stories.
- **Story-page footer in headline mode:** *"Headline and excerpt from {source}. Selected by Merik{, with a note}. Read the source for the full story."*
- **AI & Tech section:** the "↳ Why it matters for your money" line shows Merik's note when present, and is omitted otherwise.
- **Claim-strength labels and the "What the source says" box** render only when `claims` exist, which means sample stories or AI mode.

---

## 4. Pipeline changes (edit RSS_PIPELINE.md)

**§8, Claude stages:** skipped entirely when `mode: headline`. The code stays, behind the mode check. No API key or `ant` sign-in is needed in headline mode. `run_local.sh` skips the credential step.

**New §8h, rule-based classification (headline mode):** all of it is deterministic, keyword-driven and unit-tested. Lists live in `config.yaml`.
- `section`: the source's `sections` + the BUILD_PROMPT §9a mapping. Regulator domains → `regulation`. A company/deal keyword hit from a consumer source → `fintech`. A Lane C-only pass → `ai-tech`.
- `moneyTopic`: first match from a keyword map (e.g., "credit card|APR|rewards" → credit-cards, "FICO|credit score|credit report" → credit-scores, "mortgage|refinance|auto loan|personal loan|BNPL" → loans-mortgages, "student loan|FAFSA" → student-loans, "IRS|tax|refund|W-2" → taxes, "401(k)|IRA|retirement|Social Security" → retirement, "scam|fraud|identity theft|phishing" → scams-fraud, "savings|CD|interest rate|high-yield|Fed rate" → rates-savings).
- `aiTopic` (ai-tech): a keyword map (models / policy / big-tech / startups / agents / safety-security / research).
- `aiInvolved`: any Lane B match.
- `consumerImpact` (0–10): a weighted keyword score, capped at 10 (e.g., fees, rates, scams, credit scores, refunds and deadlines weigh 3. A company's own product launch weighs 1). Merik can override it in review.
- `agency` from the source domain, and `regStatus` from title terms: "proposed rule|request for comment" → proposed, "final rule" → final-rule, "guidance|advisory|bulletin" → guidance, "settlement|consent order|penalty|charges|lawsuit" → enforcement, "speech|remarks|testimony" → speech.
- `companies`: exact name/alias matches against the merged directory only.
- Set `classifiedBy: 'rules'`.

**§7, extraction:** still runs for trust checks (contributor/sponsored/affiliate), paid-gate detection and primary-link tracing. Article text is never stored past the run.

**Excerpt builder:** take the feed's description, or the extracted lede if the description is empty. Strip HTML, drop boilerplate ("The post … appeared first on …", "Read more", bylines), and cut to ≤ 40 words. If the result is under 8 words, use none, and show headline only.

**Daily limits:** queue at most 40 candidates per run and at most 30 published stories per ET day (excluding notes-only re-features).

**New: review CLI** (`python -m pipeline.review`). This is Merik's approval tool until Part B's `/admin`:
- It walks `review/queue.json` sorted by score and shows: score · section · source (tier) · time · headline · excerpt · auto topics · "also covered by".
- Keys: **a** approve · **r** reject · **n** add/edit note (inline, enforces ≤ 280 chars, shows the count) · **e** edit section/moneyTopic/aiTopic/consumerImpact (then `classifiedBy: 'manual'`) · **s** skip · **T** approve all remaining Tier 1 items · **q** save and quit.
- On save: approved items go to `content/data/stories.json` with `reviewedBy: "Merik"` (and `noteBy: "Merik"` when there's a note), they're validated against the schema, and they're removed from the queue. Rejected item ids stay in `seen.json`.
- At the end it offers to run `git add`, commit ("news: {n} stories {date}") and push. It always asks first.
- Unit-test it with a scripted input sequence.

**§14 acceptance:** add "`python -m pipeline.run` + `python -m pipeline.review` work end-to-end with no `ANTHROPIC_API_KEY`, no `ant` sign-in and network-free tests."

---

## 5. Seed data

Convert **10 seed stories** to headline-mode shape (no summary or claims, an `excerpt`, `classifiedBy: 'rules'`), 4 of them with a sample `note`. Keep the rest in AI-mode shape so both layouts stay testable. Seed stories stay fictional and `sample: true`.

---

## 6. Site copy (§8): proposed, pending Merik's approval

Replace **§8.2 Publishing Process** with:
> 1. Every morning, we check company newsrooms, US regulators, research papers and established newsrooms for new stories.
> 2. Software sorts stories about personal finance, fintech and AI, and removes duplicates.
> 3. Merik reviews the list and chooses what goes up. Some stories get a short note from him, marked with his name.
> 4. Every story shows the publisher's own headline and a short excerpt, and links to the original.
>
> Posts are written by Merik. News items come from their publishers. Lydite doesn't rewrite them. Read the source for the full story.

Replace the first bullet of **§8.6 Limits & Disclosures** with:
> - News items are publishers' headlines and short excerpts, chosen by Merik. His notes are labeled as his and are his opinion.

Keep the AI-mode versions of both in a commented block in BUILD_PROMPT §8, marked "use when mode = ai". Update the §8 revision note and the copy-diff test.

---

## 7. Acceptance checks

1. `mode: 'headline'` builds with **zero** summaries/claims on non-sample stories. Invariants 11 and 12 pass, and their fixtures fail as intended.
2. On Today, a headline-mode top story links out, shows the excerpt and the note correctly, and the quota/caps still hold.
3. Only stories with a note or summary get `/news/[slug]` pages. Sitemap and Pagefind match.
4. The review CLI approves, rejects, notes and edits in a scripted test, and writes valid `stories.json` records.
5. Switching `mode` to `'ai'` in a test build restores the AI-mode layout for stories that have summaries, with no schema changes.
6. `CLAUDE.md` gains a "Headline mode" section: no API in headline mode, the 40-word excerpt cap, notes labeled as Merik's, story pages only when a note or summary exists.
