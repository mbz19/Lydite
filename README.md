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
pnpm start        # serve out/ at http://localhost:4173 (clean URLs, like Cloudflare)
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
- `scripts/lighthouse.sh <outdir> / /directory …`: Lighthouse scores.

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

## Deploy to Cloudflare Pages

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

## Not in this layer

The `/admin` CMS, newsletter sending and the news pipeline are Part B (BUILD_PROMPT.md §5.12, §9) and
`RSS_PIPELINE.md`, each built in its own session.
