# Lydite

Personal finance and fintech news for Americans, with a close eye on AI in money. A static Next.js site
(news, posts, deals, a company directory, a playbook) plus a newsletter signup. Hosted on Cloudflare Pages.

The spec is `BUILD_PROMPT.md`. Notes for Claude Code (rules, tokens, invariants, decisions) are in `CLAUDE.md`.

## Local development

Needs Node 22+ and pnpm.

```bash
pnpm install
pnpm dev          # http://localhost:3000. Drafts and the On X section show here; search doesn't
pnpm build        # static export to out/ + Pagefind search index
pnpm start        # serve out/ at http://localhost:4173 (clean URLs and gzip, like Cloudflare)
```

Other commands:

| Command                        | What it does                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `pnpm test`                    | Vitest: invariants, ranking, merge, tiers, dates, field status, copy diff, posts, directory |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript                                                                         |
| `pnpm validate`                | Validate every data file and print counts and the company-merge log                         |
| `pnpm prelaunch`               | Pre-launch checklist. Exits non-zero until launch items are done (see below)                |
| `SHOW_DRAFTS=1 pnpm build`     | Preview build that includes draft posts (they still get `noindex`)                          |

Checks against a running `pnpm start` (local Chrome):

- `node scripts/check-directory.mjs`: Directory has no layout shift, and pagination, filters, search and sort (nulls last) work.
- `node scripts/check-search.mjs`: Pagefind finds a seed story by headline.
- `node scripts/check-nlbar.mjs`: the newsletter bar has no dismiss button; after subscribing from it, it stays hidden on reload with no flash.
- `node scripts/check-responsive.mjs / /directory …`: no horizontal overflow, off-screen or clipped elements, and no
  layout shift on load, at 375, 768 and 1280 px (`W=` to change).
- `scripts/lighthouse.sh <outdir> / /directory …`: Lighthouse (mobile) scores. The bar is ≥ 95 in every category on
  `/`, a post, `/directory` and a profile (BUILD_PROMPT.md §10).

All of these take `BASE=http://localhost:<port>` to check another served build. The local server gzips like
Cloudflare does; measure against it, not an uncompressed server, or Lighthouse sees 5–7× the real transfer size.
Every seed post is a draft, so to Lighthouse a post set one to `draft: false` in a throwaway build (a
`SHOW_DRAFTS=1` build keeps `noindex`, which caps SEO at 66).

## Content

- **Data:** `content/data/*.json`, validated by `lib/schema.ts` and the build-time invariants in
  `lib/invariants.ts`. A broken rule fails the build with a message naming the record.
- **Posts:** `content/posts/*.mdx`, `*.md`, or `*.html` with a `.yml` sidecar for the frontmatter.
  `draft: true` keeps a post out of production, RSS, the sitemap and search.
- **Copy:** About/Methodology text is `content/copy.ts`, generated from `BUILD_PROMPT.md` §8 with
  `node scripts/extract-copy.mjs > content/copy.ts`. A test fails if they drift.
- **Seed data is fictional.** Every sample record has `sample: true`, uses `example.com` URLs and shows a
  SAMPLE chip. Real companies come only from the watchlist, YC and Federal Reserve imports, with no
  figures added.

## Deploy to GitHub Pages (current)

`.github/workflows/pages.yml` builds and publishes the site to https://mbz19.github.io/Lydite/ on every push to
`main` (or run it by hand from the Actions tab). One-time setup: make the repo public, then **Settings → Pages →
Source: GitHub Actions**.

That build sets `NEXT_PUBLIC_BASE_PATH=/Lydite` (the site lives in a subfolder there) and
`NEXT_PUBLIC_SITE_URL=https://mbz19.github.io/Lydite` (canonical links, sitemap, RSS). Without them, as on
Cloudflare or locally, the site is served from the domain root. To preview the GitHub Pages build locally:
`NEXT_PUBLIC_BASE_PATH=/Lydite pnpm build`, but `pnpm start` serves only root builds, so rebuild plainly afterwards.

## Deploy to Cloudflare Pages (option)

Both can run at once; Cloudflare needs no env vars.

1. Push the repo to GitHub, then in Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**.
2. Build settings:
   - **Framework preset:** None
   - **Build command:** `pnpm build`
   - **Build output directory:** `out`
   - **Environment variable:** `NODE_VERSION` = `22` (or newer)
3. Deploy. Every push to `main` redeploys. Pull requests get preview URLs.
4. Add the custom domain under **Custom domains**, then update `url` in `site.config.ts`.

It's a plain static export: no server functions, middleware or image optimization. The free tier is enough.

## Before launch (`pnpm prelaunch`)

The checklist fails until these are done:

- Resolve every `[[…]]` placeholder: the Capital One wording in BUILD_PROMPT.md §8.6 (then regenerate
  `content/copy.ts`) and the disclosure text in `site.config.ts`.
- Remove the three seed posts from `content/posts/`.
- **Buttondown:** set `buttondown.username` in `site.config.ts` to the real username. The signup forms post
  to Buttondown's free embed endpoint, so no API key is needed. Daily/Weekly is sent as a tag.
- **Samples:** set `showSamples: false` in `site.config.ts` to hide every SAMPLE record in production
  (or delete the sample data).
- **X:** keep `x.enabled: false` (On X shows "Coming soon") until there are real accounts in
  `pipeline/x_accounts.yaml` and real posts. With it true and no real data, prelaunch fails.
- Also check `feedbackEmail` and `url` in `site.config.ts`.

## Running the pipeline

The news pipeline (`RSS_PIPELINE.md`, code in `pipeline/`, details in `pipeline/README.md`) runs **on this Mac**,
not on GitHub Actions. In headline mode (the default) it makes no Claude API calls and needs no key: it pulls RSS
feeds and news sitemaps, filters and dedupes them, and queues the publisher's headline + a short excerpt in
`pipeline/review/queue.json`. You publish with the review CLI. Each push makes Cloudflare Pages rebuild.

**One-time setup** (Python 3.12):

```sh
python3.12 -m venv pipeline/.venv && pipeline/.venv/bin/pip install -r requirements.txt
# or, with uv: uv venv --python 3.12 pipeline/.venv && uv pip install --python pipeline/.venv/bin/python -r requirements.txt
```

**Run by hand** (from the repo root, on `main`):

```sh
pipeline/run_local.sh --dry-run    # preview: writes only pipeline/out/report.md + candidates.json
pipeline/run_local.sh              # real run: updates the queue, commits pipeline/state/*.json + queue.json, pushes
pipeline/.venv/bin/python -m pipeline.review    # approve / reject / note / edit; offers to commit stories.json
```

`run_local.sh` refuses to run off `main`, pulls with `--ff-only`, checks `pnpm schema:export` is committed, runs the
tests, runs the pipeline, then commits **only** `pipeline/state/*.json` and `pipeline/review/queue.json` as
`chore(pipeline): run {timestamp} [skip ci]` and pushes (headline mode skips the Cloudflare rebuild: nothing on the
site changes until you publish from review, and that push rebuilds). A second run started while one is going exits at the lock.

**Schedule (launchd, 6:17 AM and 4:17 PM local time).** Loaded on Merik's Mac since 2026-12-12. To load it
(from the repo root), test it, check it or turn it off:

```sh
# Load
sed "s|REPO_PATH|$PWD|g" pipeline/com.lydite.pipeline.plist > ~/Library/LaunchAgents/com.lydite.pipeline.plist \
  && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.lydite.pipeline.plist
# Run now to test
launchctl kickstart -k gui/$(id -u)/com.lydite.pipeline
# Status
launchctl print gui/$(id -u)/com.lydite.pipeline
# Unload
launchctl bootout gui/$(id -u)/com.lydite.pipeline && rm ~/Library/LaunchAgents/com.lydite.pipeline.plist
```

To change the plist, unload, edit, then load again.

- **The Mac must be awake and you must be logged in.** If it's asleep at 6:17/16:17, launchd runs the job once
  when it wakes (missed runs coalesce into one). If it's shut down or logged out, that run is skipped. Times are
  the Mac's local time, so travel shifts them.
- **macOS privacy:** the repo lives under `~/Documents`, which macOS protects. If `pipeline/out/launchd.log` shows
  "Operation not permitted", give `/bin/bash` Full Disk Access (System Settings → Privacy & Security), or move
  the clone outside `~/Documents`.
- **Logs:** `pipeline/out/launchd.log` (not committed).
- **GitHub Actions** (`.github/workflows/pipeline.yml`) is a disabled fallback: schedule and manual dispatch are
  commented out. Never turn it on while the launchd job is loaded.

**Credentials (AI mode only).** Headline mode never reads a key. If `mode: ai` and `llm.enabled: true` are ever
switched on, `run_local.sh` uses `ANTHROPIC_API_KEY` from the environment, else the macOS Keychain, else the
`ant` CLI sign-in, and prints `ant auth status` before the first call. Store the key with
`security add-generic-password -s lydite-anthropic -a "$USER" -w` (it prompts, so the key stays out of shell
history), or run `ant auth login`, then `ant auth status` to confirm. Never put a key in any file.

## Not in this layer

The `/admin` CMS and newsletter sending are Part B (BUILD_PROMPT.md §5.12), built in its own session.
