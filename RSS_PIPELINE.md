# Lydite — RSS News Pipeline (add-on to BUILD_PROMPT.md)

> **When to run:** in a **new Claude Code session**, after BUILD_PROMPT.md Part A **phase 2 passes** (this add-on needs `lib/schema.ts`). Don't interleave it with a UI phase.
> **Paste:** *"Read CLAUDE.md, BUILD_PROMPT.md and RSS_PIPELINE.md. Build RSS_PIPELINE.md only. Don't touch any UI or `app/` files. Meet every acceptance check in §14 and show me the dry-run report."*
>
> This file **replaces the ingestion parts of BUILD_PROMPT.md §9** (which called for stubs with no network calls). Everything else in §9 and §9a still applies: the source registry, roles, the free-sources-only rule, trust rules, the watchlist and deal rules. The `/admin` CMS (§5.12) is still Part B.

---

## 0. Goal

Pull news from RSS/Atom feeds, filter and dedupe it for free, and fetch article text only for the survivors. Then, when Merik enables it, have Claude write and check stories into `pipeline/review/queue.json` for his approval. **No HTML scraping of listing pages, no headless browsers, no paywall bypassing, no Google News RSS.** A source without a feed uses its news sitemap if it has one. Otherwise it's skipped and listed in the report.

---

## 1. Layout

```
pipeline/
  __init__.py
  run.py                 ← CLI entry: python -m pipeline.run [flags] (§11)
  config.yaml            ← windows, caps, keywords, models, llm.enabled (§10)
  sources.yaml           ← registry from BUILD_PROMPT §9a, now with real feed URLs (§2)
  watchlist.yaml         ← already exists; read-only here
  verify_sources.py      ← feed discovery + validation + paywall re-check (§2)
  fetch.py               ← polite HTTP client: conditional GET, rate limits, robots.txt (§3)
  parse.py               ← feedparser → Item; URL canonicalization (§4)
  gates.py               ← window, seen, excluded domains, path rules, US filter, keyword lanes (§5)
  dedupe.py              ← clustering + representative choice + alsoCoveredBy (§6)
  extract.py             ← article text via trafilatura, gate detection, primary-link tracing (§7)
  llm/  filter.py write.py check.py budget.py   ← gated by llm.enabled (§8)
  publish.py             ← map to Story, validate against JSON Schema, append to queue (§9)
  schema/story.schema.json   ← exported from Zod (§9)
  prompts/ filter.md writer.md checker.md
  state/  seen.json  http_cache.json  spend.json    ← committed (small, metadata only)
  cache/                 ← article text; .gitignored, deleted at end of run
  out/    candidates.json  report.md               ← dry-run output; .gitignored
  review/ queue.json
  tests/  fixtures/ …    ← §12
  run_local.sh           ← the scheduled entry point on Merik's Mac (§13)
  com.lydite.pipeline.plist  ← launchd schedule, committed but NOT loaded (§13)
.github/workflows/pipeline.yml  ← fallback only; schedule and dispatch both commented out (§13)
requirements.txt  (feedparser, httpx, trafilatura, rapidfuzz, pyyaml, jsonschema, anthropic, pytest, respx)
```

---

## 2. Feeds: discovery and verification (`verify_sources.py`)

Extend every `sources.yaml` entry with: `id` (kebab-case, stable), `feeds: [{url, section_hint?, path_include?, path_exclude?}]`, `status: ok|no-feed|blocked|paywalled|error`, `last_verified`, `notes`.

For each source:
1. Check `robots.txt` for the homepage and feed paths. If they're disallowed for our user agent → `status: blocked`.
2. **Discover** feeds from the source's section page: `<link rel="alternate" type="application/rss+xml|application/atom+xml">` tags, then common paths (`/feed`, `/rss`, `/rss.xml`, `/feeds/…`). Prefer **section feeds** (e.g., a personal-finance or fintech section) over a whole-site feed.
3. **Validate:** HTTP 200, parses with feedparser without `bozo` errors (or with only minor ones), ≥ 1 item dated in the last 30 days, every item has a link.
4. **Paywall re-check:** fetch 2 recent article URLs and run the gate detector (§7). If both are gated behind a paid wall → `status: paywalled`, move the source to `excluded`, and flag it in the report. A free-registration gate → keep it, with access `free-registration`.
5. No feed and no news sitemap → `status: no-feed`.

Print a table (source · feeds found · status · items in last 7 days · notes) and write the results back into `sources.yaml`. **Show Merik this table before going further.** Candidate starting points to verify (don't trust them blindly): SEC press releases RSS, Federal Reserve press feeds (`federalreserve.gov/feeds/`), CFPB newsroom and blog feeds, FTC press and Consumer Alerts feeds, arXiv RSS (`rss.arxiv.org/rss/q-fin`) or the arXiv API, Industry Dive section feeds (Banking Dive incl. `bankingdive.com/topic/fintech/`, Payments Dive), TechCrunch category feeds (incl. `techcrunch.com/category/fintech/`), CNBC section feeds (Personal Finance, Fintech `cnbc.com/fintech/`), FinTech Magazine (`fintechmagazine.com`), FinTech Global (`fintech.global`).

---

## 3. Polite fetching (`fetch.py`)

- `httpx` with a 20s timeout, 2 retries with exponential backoff on 429/5xx, and `Retry-After` honored.
- User-Agent: `LyditeBot/0.1 (+https://lydite.com/about#sources; {contact email from config})`.
- **Conditional GET:** store `ETag`/`Last-Modified` per feed URL in `state/http_cache.json`. A 304 means skip, at zero cost.
- Rate limits: ≤ 1 request/second per host, ≤ 8 concurrent overall. Max response size 5 MB.
- `robots.txt` is cached per host for 24h, and checked before every article fetch.
- Every request is logged as `(host, status, bytes, ms)` for the report.

---

## 4. Parsing and normalization (`parse.py`)

`Item = {id, source_id, tier, role, title, url, excerpt, published, published_inferred: bool, authors[], categories[], feed_url}`.
- `url` is canonicalized: lowercase scheme and host; drop the fragment; remove `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `cmpid`, `ref`, `src`; sort the remaining query params; resolve one level of known redirectors (e.g., FeedBurner) with a HEAD request.
- `id` = sha1 of the canonical URL.
- `title` is HTML-unescaped, whitespace-collapsed, with any trailing " - Site Name" stripped.
- `excerpt` is converted to plain text and capped at 600 characters.
- `published` comes from the item date, else the updated date, else the fetch time with `published_inferred: true`. Always timezone-aware, then converted to `America/New_York` with an explicit offset.

---

## 5. Gates: free, no LLM (`gates.py`), applied in this order

Each dropped item records a `drop_reason` for the report.
1. **Window:** published within `window_hours` (default 36).
2. **Seen:** `id` not in `state/seen.json` (prune entries older than 30 days).
3. **Excluded domains:** the item URL's domain is not in `sources.yaml` `excluded` or `content/excluded-domains.json`.
4. **Path rules:** per-feed `path_include`/`path_exclude`. Seed them with: CNBC excludes `/select/` and `/pro/`, Axios excludes Pro paths, CoinDesk/The Block exclude research/pro paths.
5. **US filter** (sources with `us_filter: true`): drop when the title or excerpt names a non-US market or regulator (UK, FCA, EU, ECB, India, RBI, etc.) and has no US term (US, federal, CFPB, SEC, a US state, an American company from the watchlist). Ambiguous items pass through, and the LLM filter decides.
6. **Keyword lanes** (lists in `config.yaml`, matched case-insensitively on title + excerpt with word boundaries):
   - **Lane A, personal finance & fintech:** credit card, credit score, FICO, APR, interest rate, savings, CD, mortgage, refinance, student loan, auto loan, BNPL, buy now pay later, overdraft, fees, checking account, tax, IRS, refund, retirement, 401(k), IRA, Social Security, scam, fraud, identity theft, payments, wallet, Zelle, Venmo, Cash App, Apple Pay, stablecoin, neobank, fintech, bank, lending, underwriting, open banking, Section 1033, acquisition, funding round, Series A–F, IPO, charter, plus every company name in the watchlist.
   - **Lane B, AI:** AI, artificial intelligence, machine learning, generative, LLM, chatbot, agent, agentic, model, deepfake, voice clone, algorithm, automated decision.
   - **Lane C, broad AI/tech:** model release, frontier model, open-weights, AI policy, AI executive order, AI Act (US context), AI safety, chips/GPU (only with an AI term), AI agent, plus the AI lab names in BUILD_PROMPT §9a.
   - **Pass rule:** Lane A match, **or** a `primary` source with section money/regulation, **or** a **Lane C match from a source whose `sections` include `ai-tech`**. Items that pass only through Lane C get `section_hint: ai-tech`. A Lane B match sets `ai_hint: true`.

---

## 6. Dedupe (`dedupe.py`)

- Cluster items from the last 48h (including stories already in `content/data/stories.json` from the last 7 days, so the same news isn't re-published) when any of these holds: same canonical URL; `rapidfuzz.fuzz.token_set_ratio(normalized titles) ≥ 88`; or, after extraction, both articles link the same primary URL (§7).
- **Representative:** lowest tier number, then role `primary` over `trade` over `consumer`, then earliest `published`. The other members become `alsoCoveredBy: [{name, url}]`.
- If a cluster matches an already-published story, drop it, and log `drop_reason: already-published`.

---

## 7. Extraction and tracing (`extract.py`)

Only items that survive §5–6, capped at `max_candidates` (default 40) by a preliminary score: `tier points + keyword hits + recency`. At most **8** of them may be `ai-tech`, chosen by preliminary score.
- Check robots.txt, then fetch the article HTML and extract text plus metadata (author, date) with `trafilatura`.
- **Gate detection:** if the extracted text is under 350 words **and** the page shows paywall or registration markers (e.g., "subscribe to continue", "sign in to read", known paywall script hosts), set `access: gated`. A paid gate → drop the item, and flag the source for a `verify_sources.py` re-check. A free-registration gate → keep the item with the **feed excerpt only** (the writer must say less).
- **Trust checks:** drop the item if the byline area marks it as "Contributor" (Forbes) or "Sponsored"/"Partner content", or if the page is an affiliate review (e.g., has a "best X cards" listicle structure with affiliate disclosure).
- **Primary-link tracing:** collect outbound links to primary domains (sec.gov, consumerfinance.gov, federalreserve.gov, occ.gov, fdic.gov, ftc.gov, irs.gov, finra.org, arxiv.org, businesswire.com, prnewswire.com, globenewswire.com, and every watchlist newsroom domain). If the item is from a `trade`/`consumer` source and links exactly one primary document about the same event, fetch that document and **make it the story's source**. The trade article goes into `alsoCoveredBy`.
- **Copyright:** article text lives only in `pipeline/cache/` during the run (gitignored) and is deleted at the end. Nothing committed ever contains article text, only our summary, title, URL and metadata.

---

## 8. Claude stages (gated: `llm.enabled: false` by default)

With `llm.enabled: false` or `--dry-run`, stop after §7 and write `out/candidates.json` + `out/report.md`. With it enabled:
- **Budget (`budget.py`):** read the token usage from each API response, price it from `config.yaml`, and add it to `state/spend.json` per ET day. **Before every call, refuse the call if it would exceed `daily_spend_cap_usd` (0.25).** Log what was skipped. Use prompt caching on system prompts.
- **Filter (`filter.py`, Haiku):** input is title, excerpt, source, first 1,500 characters of text. Output is strict JSON: `{keep: bool, reason, section, moneyTopic|null, aiTopic|null, segments[], aiInvolved: bool, consumerImpact: 0–10, regStatus|null, agency|null, usRelevant: bool}`. `section` may be `ai-tech`; the filter applies the BUILD_PROMPT §9a section mapping rule (AI with a finance angle → fintech/money). Drop on `keep: false` or `usRelevant: false`.
- **Daily cap:** at most **5** `ai-tech` stories reach the queue per ET day. Extras are dropped with `drop_reason: ai-tech-cap` (highest `consumerImpact`, then tier, wins).
- **Writer (`write.py`, Haiku):** input is **only** the source text (or the excerpt for free-registration gates) + metadata. Output is JSON: `{headline ≤ 90 chars, dek ≤ 160 chars, summary 120–220 words (≤ 80 when excerpt-only), claims: [{text, label}]}`. No outside knowledge, no quotes longer than 15 words, no advice, US framing. For `ai-tech`, also return `whyItMatters` (≤ 160 chars): one plain sentence on how this could affect ordinary Americans' money (prices, jobs, scams, banking apps, investing). It must be supported by the source **or** clearly framed as a possibility ("could", "may"), never stated as fact.
- **Checker (`check.py`, Sonnet):** checks each sentence of headline, dek, summary and claims against the source: `supported | unsupported | partly`. Delete unsupported sentences. **Fail the story** if the headline is unsupported or more than 30% of summary sentences are removed. `partly` on one detail → set `partlyVerified: {detail}`. Check `whyItMatters` too: an unsupported factual claim fails it, a clearly hedged possibility passes. If it fails, the writer gets one retry, then the story is dropped.
- Company linking: match company names in the source against the merged directory index (`slug`, `name`, explicit aliases only). Ambiguous → leave `companies: []`. Never guess.

---

## 9. Publish to the review queue (`publish.py`)

- Export JSON Schema from Zod (`zod-to-json-schema`) to `pipeline/schema/story.schema.json` via a `pnpm schema:export` script. `run_local.sh` checks that it's current before each run (§13).
- Map each result to `Story`: `sourceLabel` from role/domain (regulator domains → `regulator`, SEC filings → `filing`, press wires/newsrooms → `company`, arXiv → `preprint`, newsrooms/trade → `press`). Also `sourceTier`, `section` (filter output, falling back to BUILD_PROMPT §9a section mapping), `aiTopic` and `whyItMatters` (for `ai-tech`), `publishedAt` (ET offset), `aiInvolved`, `consumerImpact`, `alsoCoveredBy`, `sample: false`, **no `reviewedBy`**, and a slug from the headline + date.
- Validate each record with `jsonschema`. Invalid → log it and skip it. Append valid records to `review/queue.json` with a `pipeline` block: `{item_ids, cluster_size, cost_usd, model_ids, run_id}`.
- Add every processed item `id` (kept or dropped) to `state/seen.json`.

---

## 10. `config.yaml`

```yaml
contact_email: "TODO@lydite.com"
window_hours: 36
dedupe_hours: 48
max_candidates: 40
min_words_ungated: 350
llm:
  enabled: false
  models: { filter: claude-haiku-5-5, writer: claude-haiku-5-5, checker: claude-sonnet-5-5 }
  daily_spend_cap_usd: 0.25
  prices_per_mtok: { "claude-haiku-5-5": {in: TODO, out: TODO}, "claude-sonnet-5-5": {in: TODO, out: TODO} }  # fill from Anthropic pricing page
keywords: { lane_a: [...], lane_b: [...] }   # seed from §5
x: { enabled: false }
```
If any price is `TODO`, `llm.enabled: true` refuses to run and says why.

---

## 11. CLI (`python -m pipeline.run`)

`--dry-run` (default when `llm.enabled` is false) · `--llm` · `--sources cfpb,cnbc-personal-finance` · `--since 36h` · `--max-candidates N` · `--verify` (runs `verify_sources.py` first) · `--no-state` (don't update `seen.json`; for testing).
**Report (`out/report.md`, also printed):** per source: fetched / 304 / new / kept / dropped by reason. Totals per gate, cluster count, candidates sent to extraction, gated/dropped trust checks, LLM calls and cost (if enabled), and the final queue additions with headline + source.

---

## 12. Tests (pytest, no network; HTTP mocked with `respx`)

Fixtures in `pipeline/tests/fixtures/`: RSS 2.0 feed, Atom feed, malformed feed (bozo), feed with `utm_` links and a FeedBurner redirect, the same story from 3 sources at different tiers, an item linking an excluded domain, a CNBC `/select/` item, a non-US item from a `us_filter` source, a gated article page, a Forbes contributor page, a robots.txt that disallows, a trade article linking one SEC press release, a lab blog model-release item (passes via Lane C → `ai-tech`), an AI item about a bank's chatbot (maps to `fintech`, not `ai-tech`), 7 AI items in one day (only 5 queue), and a `whyItMatters` with an unhedged unsupported claim (fails check).
Assert: canonicalization, 304 handling, every gate's `drop_reason`, cluster representative + `alsoCoveredBy`, tracing switches the source to the SEC document, the gated paid page drops, the contributor page drops, nothing in `cache/` survives the run, and a mocked LLM run produces queue entries that validate against `story.schema.json`. A budget test asserts that calls stop exactly at the cap.

---

## 13. Running it: on Merik's Mac (amended 2026-12-10)

The pipeline runs **on Merik's Mac**, not on GitHub Actions. A run commits state and the review queue and pushes; **Cloudflare Pages rebuilds on push**.

### 13.1 `pipeline/run_local.sh`

Bash, `set -euo pipefail`, runnable by hand (`pipeline/run_local.sh [pipeline flags…]`) and from launchd. Flags pass through to `python -m pipeline.run`. Steps, in order:
1. `cd` to the repo root (from the script's own path, so it doesn't depend on the working directory). Take a lock (`mkdir pipeline/out/.run.lock`, removed by an `EXIT` trap); if it's held, print that and exit 0, so a manual run and a scheduled run never overlap.
2. **Git preflight:** refuse to run unless the branch is `main`, then `git pull --ff-only`. If either fails, print why and exit non-zero, before any fetching.
3. Activate the venv (`pipeline/.venv`, gitignored). If it's missing, print the one-line setup command (`python3.12 -m venv pipeline/.venv && pipeline/.venv/bin/pip install -r requirements.txt`) and exit non-zero. Don't create it silently.
4. Check that the schema is current: run `pnpm schema:export`, then `git diff --exit-code pipeline/schema/`. Stop if it's stale.
5. Run `pytest pipeline/tests -q`. Stop on failure. Nothing is fetched or committed.
6. **Credentials** (§13.2), only when this run will call Claude (`llm.enabled: true` in `config.yaml`, or `--llm` was passed).
7. Run `python -m pipeline.run "$@"`.
8. Commit **only** `pipeline/state/*.json` and `pipeline/review/queue.json`: `git add` those paths, and if anything is staged, `git commit -m "chore(pipeline): run {timestamp}" -- <those paths>` (timestamp = ET ISO-8601 with offset, e.g. `2026-12-11T06:17:04-05:00`), then `git push`. Nothing else Merik has in progress gets staged or committed. No `[skip ci]`: the push is meant to trigger Cloudflare Pages and `review.yml` (BUILD_PROMPT §5.12), and that marker suppresses both. If nothing changed, print "no changes" and don't commit. If the push fails, exit non-zero with the git error. Don't retry or force-push.
9. Print a final status line: start/end time, credential source, commit hash or "no changes", exit code.

All output goes to stdout/stderr. launchd sends it to `pipeline/out/launchd.log` (gitignored).

### 13.2 Credentials (LLM runs only)

Resolved in this order, inside the script's own process environment:
1. `ANTHROPIC_API_KEY` already set and non-empty → use it. Source: `env`.
2. Otherwise read the macOS Keychain: `security find-generic-password -s lydite-anthropic -w 2>/dev/null`. Non-empty → `export ANTHROPIC_API_KEY` for this process only. Source: `keychain`.
3. Otherwise `unset ANTHROPIC_API_KEY` (an empty but set variable still wins over the sign-in and authenticates with an empty key) and fall back to the **`ant` CLI sign-in** (`ant auth login`, stored under `~/.config/anthropic/`). Source: `ant`.

Then, **before any LLM call**, run `ant auth status` and print its output with a line `credential in use: env|keychain|ant`. Read its `Credentials` block for an `(active)` row. Don't rely on its exit code, which only reports status. If `ant` isn't installed, or source 3 is in play and there's no active row, stop before the pipeline runs and say which of the three to set up.

Python side: `llm/` builds its client as a bare `anthropic.Anthropic()`. It never passes `api_key=` and never reads the key itself, so the SDK resolves the same order (env key, then the `ant` profile).

**Never write a key to any file:** not `.env`, config, logs, the plist, the report, or shell history. The README tells Merik to store it with `security add-generic-password -s lydite-anthropic -a "$USER" -w`, which prompts for the value so it stays out of history. The script never echoes the key or `set -x`es around it.

### 13.3 `pipeline/com.lydite.pipeline.plist` (committed, NOT loaded)

- `Label` `com.lydite.pipeline`. `ProgramArguments` `/bin/bash`, `REPO_PATH/pipeline/run_local.sh`. `WorkingDirectory` `REPO_PATH`. `StandardOutPath`/`StandardErrorPath` `REPO_PATH/pipeline/out/launchd.log`. `REPO_PATH` is a literal placeholder, so no personal path is committed. The README's install command fills it in.
- `StartCalendarInterval`: two entries, `{Hour 6, Minute 17}` and `{Hour 16, Minute 17}`, **in the Mac's local time** (launchd has no time-zone setting; DST is handled by the clock).
- `EnvironmentVariables` `PATH` = `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`, because launchd's default PATH has no `ant`, `pnpm` or Homebrew Python. No `RunAtLoad`, no `KeepAlive`. Never any key in the plist.
- Run as a per-user **LaunchAgent** (`~/Library/LaunchAgents`), not a LaunchDaemon. It needs Merik's login session for the Keychain and for git's SSH/credential helper.

### 13.4 README: a "Running the pipeline" section

- Manual run: `pipeline/run_local.sh --dry-run`.
- **Load:** `sed "s|REPO_PATH|$PWD|g" pipeline/com.lydite.pipeline.plist > ~/Library/LaunchAgents/com.lydite.pipeline.plist && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.lydite.pipeline.plist` (run from the repo root). **Run now to test:** `launchctl kickstart -k gui/$(id -u)/com.lydite.pipeline`. **Status:** `launchctl print gui/$(id -u)/com.lydite.pipeline`. **Unload:** `launchctl bootout gui/$(id -u)/com.lydite.pipeline && rm ~/Library/LaunchAgents/com.lydite.pipeline.plist`. Reload after editing the plist: unload, then load.
- **The Mac must be awake and Merik logged in.** If it's asleep at 6:17/16:17, launchd runs the job once on wake (missed runs coalesce into one). If it's shut down or logged out, the run is skipped. Times are local, so travel shifts them.
- **macOS privacy:** the repo lives under `~/Documents`, which macOS protects. If `launchd.log` shows "Operation not permitted", grant `/bin/bash` Full Disk Access (System Settings → Privacy & Security), or move the clone outside `~/Documents`.
- Credentials: Keychain command (§13.2), or `ant auth login`, then `ant auth status` to confirm.
- Logs: `pipeline/out/launchd.log`.

### 13.5 Fallback: `.github/workflows/pipeline.yml` (kept, fully disabled)

Keep the file so it can be switched on if the Mac route stops working, but **comment out both `schedule` and `workflow_dispatch`**. GitHub rejects a workflow whose `on:` is empty (and flags it on every push), so the only live trigger is an inert `on: workflow_call:`, which runs only when another workflow calls it, and none does. A header comment says it's a fallback and points to §13.1. The commented content stays as before: dispatch with a `dry_run` input (default `true`); schedule `17 11 * * *` and `17 21 * * *` UTC (≈ 6:17 AM / 4:17 PM ET in winter, an hour later in summer); `concurrency: pipeline`; Python 3.12 with a pip cache; `pytest` then the pipeline; commit only the same two paths with `chore(ci): pipeline run {run_id} [skip ci]`, exiting early when the triggering commit's author is `github-actions[bot]` (BUILD_PROMPT's no-loops rule for workflow commits); secret `ANTHROPIC_API_KEY`. Re-enabling it is an "ask before" item (§14). Never enable it while the launchd job is loaded, or runs will race on `state/`.

---

## 14. Acceptance checks

1. `pytest` passes with zero network access.
2. `python -m pipeline.run --verify --dry-run` runs against live feeds in under 5 minutes and prints the verification table and report. **At least 80% of non-excluded sources have `status: ok`.** List the rest with reasons.
3. `out/candidates.json` contains no excluded domain, no CNBC Select/Pro URL, and no item older than the window. Each cluster appears once, with `alsoCoveredBy`.
4. Running `--dry-run` twice in a row: the second run shows mostly 304s and 0 new items.
5. `git status` after a run shows changes only in `pipeline/state/` (and `review/queue.json` in LLM mode). Nothing in `cache/` or `out/` is tracked.
6. **LLM smoke test** (only after Merik stores a key in the Keychain or runs `ant auth login`, and fills the prices): `--llm --max-candidates 3` costs under $0.05, writes 0–3 valid queue entries, and logs spend.
7. Update `CLAUDE.md` with a "Pipeline rules" section: free sources only, RSS/sitemaps only, robots.txt, no article text committed, `llm.enabled` + spend cap, human review via `queue.json`, and **runs on Merik's Mac via `run_local.sh`; the launchd job and the GitHub workflow stay off until he says otherwise; keys only in env, Keychain or the `ant` sign-in, never in a file**.
8. **`run_local.sh --dry-run`** (Claude runs it once in the session, on a branch other than `main`, to see the guard, then shows Merik the `main` command to run himself): it refuses off `main`. On `main` it runs pytest, then the pipeline. The only commit is `chore(pipeline): run {timestamp}`, touching only `pipeline/state/*.json` (and `review/queue.json`) with no `[skip ci]`, and it's pushed. An unrelated uncommitted file in the tree is still uncommitted afterward. A second run started during the first exits at the lock. A failing test stops the run before any fetch or commit.
9. **Credentials:** with `ANTHROPIC_API_KEY` unset and the Keychain item present, an `--llm` run prints `ant auth status` and `credential in use: keychain` before the first Claude call. With neither, it prints `credential in use: ant` (or stops with setup instructions if no `(active)` row). A dry run doesn't touch credentials. `git grep -nE 'sk-ant-'` finds nothing, and no file the run writes (`out/`, `state/`, logs) contains the key.
10. **launchd:** `plutil -lint pipeline/com.lydite.pipeline.plist` passes. It has two `StartCalendarInterval` entries (06:17, 16:17), the `REPO_PATH` placeholder, and no key. `launchctl print gui/$(id -u)/com.lydite.pipeline` shows it is **not** loaded. The README has the load, test, status and unload commands, and the awake/logged-in, sleep-coalescing and Full Disk Access notes.
11. **Fallback workflow:** `.github/workflows/pipeline.yml` parses as YAML. Its only live trigger is `workflow_call`, with `schedule` and `workflow_dispatch` commented out. Nothing in `.github/workflows/` calls it, and the Actions tab shows no "Run workflow" button and no invalid-workflow error.

**Ask before:** adding any paid API or service, **loading the launchd job**, re-enabling the GitHub workflow's schedule or dispatch, or setting `llm.enabled: true`.
