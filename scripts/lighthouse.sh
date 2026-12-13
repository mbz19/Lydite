#!/usr/bin/env bash
# Lighthouse (default mobile profile) on the served build. Usage: [BASE=http://localhost:4173] scripts/lighthouse.sh <outdir> <path>...
set -euo pipefail
out="$1"; shift
mkdir -p "$out"
export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for p in "$@"; do
  name=$(echo "$p" | tr '/' '_'); name=${name:-_home}
  pnpm exec lighthouse "${BASE:-http://localhost:4173}$p" --quiet --chrome-flags="--headless=new" \
    --only-categories=performance,accessibility,best-practices,seo \
    --output=json --output-path="$out/lh$name.json" >/dev/null 2>&1 || true
  node -e '
    const r = require(process.argv[1]);
    const c = r.categories; const s = (k) => Math.round(c[k].score * 100);
    const fails = Object.values(r.audits).filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode !== "informative" && a.scoreDisplayMode !== "manual" && a.scoreDisplayMode !== "notApplicable").map((a) => a.id);
    console.log(`${process.argv[2].padEnd(30)} perf ${s("performance")} · a11y ${s("accessibility")} · bp ${s("best-practices")} · seo ${s("seo")}   ${fails.slice(0,8).join(", ")}`);
  ' "$(cd "$out" && pwd)/lh$name.json" "$p"
done
