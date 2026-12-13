# Lydite news pipeline

Spec: `RSS_PIPELINE.md` (with BUILD_PROMPT §9/§9a). How to run and schedule it: the root `README.md`,
"Running the pipeline". This file explains what each stage does.

## Stages (headline mode, the default: no Claude API calls)

1. **Fetch** (`fetch.py`): every feed in `sources.yaml` with a conditional GET (`state/http_cache.json` keeps
   ETag/Last-Modified; a 304 costs nothing). robots.txt is checked before every request, ≤ 1 request/second per
   host, ≤ 8 at once, 5 MB cap, User-Agent `LyditeBot/0.1 (+https://lydite.com/about#sources; …)`.
   Each URL is requested once per run; sources that share a whole-site sitemap (Yahoo, CNBC) each keep only
   their own `path_include` paths.
2. **Parse** (`parse.py`): RSS/Atom via feedparser, or a Google News sitemap when a site has no usable feed.
   URLs are canonicalized (tracking params dropped, FeedBurner resolved once); titles lose a trailing " - Site".
3. **Gates** (`gates.py`), in order, each drop recorded with a reason: window (36h, nothing future-dated) · seen ·
   excluded domain · path rules · language (English only) · US filter (`us_filter` sources) · keyword lanes
   (`config.yaml`: A finance, credit and bank names, B AI, C AI/tech/startups). `strict: true` sources (whole-site feeds) need a specific
   finance term, not just "IPO"/"fee"/"bank". `require_ai: true` sources pass only AI items.
4. **Dedupe** (`dedupe.py`): same URL or a fuzzy title match (token_set_ratio ≥ 88) → one cluster; the
   representative is the lowest tier, then primary > trade > consumer, then earliest. Others → `alsoCoveredBy`.
   Clusters matching a story published in the last 7 days are dropped; ones matching a queued item add to its
   `alsoCoveredBy`. **Discovery-role sources (Bloomberg) are never cited:** a cluster with no free source is dropped.
5. **Extract** (`extract.py`, top 40 by a preliminary score, ≤ 20 AI & Tech): fetch the article into `cache/`,
   detect paid walls (drop; flag the source) and free-registration walls (keep, feed excerpt only), drop
   contributor/sponsored/affiliate pages, and **trace** a trade article that links exactly one primary document
   (SEC, CFPB, Fed, wires, …) about the same event: that document becomes the source. `cache/` is deleted when
   the run ends; no article text is ever committed.
6. **Classify** (`classify.py`): section, moneyTopic / aiTopic, agency (by domain), regStatus (title terms),
   consumerImpact (weighted keywords), aiInvolved (Lane B), companies (exact names from
   `schema/companies.index.json` only; never fuzzy). `classifiedBy: 'rules'`.
7. **Publish to the queue** (`publish.py`): the publisher's own headline, a ≤ 40-word excerpt (`excerpt.py`, the
   same rules as `lib/excerpt.ts`), validated against `schema/story.schema.json` plus the rules JSON Schema can't
   express (`storycheck.py`). AI & Tech ≤ 15 queued per ET day (≤ 10 published, enforced in review); top 40 per run by the §5.2 score (`rank.py`).
8. **Review** (`review.py`, `python -m pipeline.review`): Merik approves, rejects, adds a note (≤ 280 chars), edits
   the classification, or approves all Tier 1. Approved stories go to `content/data/stories.json` with
   `reviewedBy`; ≤ 30 per ET day. It asks before any git command.

AI mode (`mode: ai` + `llm.enabled`, both "ask Merik first") adds `llm/` filter → writer → checker after step 5,
with a $0.25/day cap in `state/spend.json`. Nothing in `llm/` is imported in headline mode.

## Files

| Path | What | Committed |
|---|---|---|
| `config.yaml` | windows, caps, keyword lists, classification rules, LLM settings | yes |
| `sources.yaml` | source registry; `python -m pipeline.verify_sources` rewrites status/feeds/notes | yes |
| `watchlist.yaml`, `x_accounts.yaml` | companies (Lane A names) and X accounts (off) | yes |
| `schema/` | `pnpm schema:export` output from `lib/` | yes |
| `state/*.json` | seen ids, HTTP cache, LLM spend (metadata only) | yes (by `run_local.sh`) |
| `review/queue.json` | items waiting for review | yes |
| `out/` | report.md, candidates.json, drops.json, dry-run state, robots cache, launchd.log | no |
| `cache/` | article HTML during a run | no (deleted each run) |

## Rules

Free sources only (paywalled outlets are `excluded`; Bloomberg is discovery only and never linked). RSS, Atom and
news sitemaps only: no listing-page scraping, headless browsers, paywall bypassing or Google News RSS.
robots.txt always wins (Reuters, Axios, Marketplace and BAI disallow us, so they aren't fetched). Never store or
republish article text. Output must validate against `lib/schema.ts`. Human review before anything is published.

## Commands

```sh
python -m pipeline.verify_sources [--sources a,b] [--dry-run]   # feed table; rewrites sources.yaml
python -m pipeline.run --dry-run                                # report only (out/)
python -m pipeline.run [--sources a,b] [--since 24h] [--max-candidates N] [--verify] [--no-state]
python -m pipeline.review
python -m pytest pipeline/tests -q                              # no network
```
