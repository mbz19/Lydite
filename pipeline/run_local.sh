#!/bin/bash
# Lydite pipeline: the scheduled entry point on Merik's Mac (RSS_PIPELINE §13.1).
#   pipeline/run_local.sh [pipeline flags…]     e.g. pipeline/run_local.sh --dry-run
# Steps: lock → git preflight (main, pull --ff-only) → venv → schema current → pytest → credentials (AI mode with
# the LLM on only) → python -m pipeline.run → commit only pipeline/state/*.json + pipeline/review/queue.json → push.
# Never prints or stores an API key. launchd sends this output to pipeline/out/launchd.log.
set -euo pipefail

START="$(TZ=America/New_York date '+%Y-%m-%dT%H:%M:%S%z' | sed -E 's/([+-][0-9]{2})([0-9]{2})$/\1:\2/')"
CREDENTIAL="none"
COMMIT="no changes"
EXIT=0

# 1. Repo root from the script's own path; one run at a time.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
mkdir -p pipeline/out
LOCK="pipeline/out/.run.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "Another pipeline run holds $LOCK; exiting."
  exit 0
fi

finish() {
  local code=$?
  rmdir "$LOCK" 2>/dev/null || true
  local end
  end="$(TZ=America/New_York date '+%Y-%m-%dT%H:%M:%S%z' | sed -E 's/([+-][0-9]{2})([0-9]{2})$/\1:\2/')"
  echo "status: start $START · end $end · credential: $CREDENTIAL · commit: $COMMIT · exit $code"
}
trap finish EXIT

# 2. Git preflight, before any fetching.
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "$BRANCH" != "main" ]; then
  echo "Refusing to run on branch '$BRANCH': the pipeline commits and pushes, so it only runs on main."
  exit 1
fi
if ! git pull --ff-only; then
  echo "git pull --ff-only failed (local commits or a diverged main?). Fix that, then rerun."
  exit 1
fi

# 3. Virtualenv (never created silently).
if [ ! -x pipeline/.venv/bin/python ]; then
  echo "No venv at pipeline/.venv. Set it up once with:"
  echo "  python3.12 -m venv pipeline/.venv && pipeline/.venv/bin/pip install -r requirements.txt"
  echo "  (or: uv venv --python 3.12 pipeline/.venv && uv pip install --python pipeline/.venv/bin/python -r requirements.txt)"
  exit 1
fi
# shellcheck disable=SC1091
source pipeline/.venv/bin/activate

# 4. The exported Story schema and company index must match lib/ (pnpm schema:export).
pnpm -s schema:export
if ! git diff --quiet --exit-code -- pipeline/schema/; then
  echo "pipeline/schema/ is stale: lib/schema.ts or the company data changed. Review and commit it:"
  git --no-pager diff --stat -- pipeline/schema/
  exit 1
fi

# 5. Tests (no network). Nothing is fetched or committed if they fail.
python -m pytest pipeline/tests -q -p no:cacheprovider

# 5b. Contact email for the User-Agent (SEC requires one). It lives in gitignored pipeline/config.local.yaml or
# LYDITE_CONTACT_EMAIL, never in config.yaml.
if ! python -c 'import sys; from pipeline.common import Paths, load_config; sys.exit(0 if load_config(Paths()).get("contact_email") else 1)'; then
  echo "No contact_email: put it in pipeline/config.local.yaml (gitignored) or set LYDITE_CONTACT_EMAIL."
  exit 1
fi

# 6. Credentials: only when this run will call Claude (mode: ai and llm.enabled, or --llm in AI mode).
read -r MODE LLM_ENABLED < <(python - <<'PY'
import yaml
c = yaml.safe_load(open("pipeline/config.yaml"))
print(c.get("mode", "headline"), str(bool(c.get("llm", {}).get("enabled"))).lower())
PY
)
WANTS_LLM=false
if [ "$MODE" = "ai" ]; then
  [ "$LLM_ENABLED" = "true" ] && WANTS_LLM=true
  for a in "$@"; do [ "$a" = "--llm" ] && WANTS_LLM=true; done
  for a in "$@"; do [ "$a" = "--dry-run" ] && WANTS_LLM=false; done
fi
if [ "$MODE" = "headline" ]; then
  CREDENTIAL="none (headline mode)"
elif [ "$WANTS_LLM" = "true" ]; then
  if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
    CREDENTIAL="env"
  else
    KEY="$(security find-generic-password -s lydite-anthropic -w 2>/dev/null || true)"
    if [ -n "$KEY" ]; then
      export ANTHROPIC_API_KEY="$KEY"
      CREDENTIAL="keychain"
    else
      unset ANTHROPIC_API_KEY  # an empty-but-set variable would win over the ant sign-in
      CREDENTIAL="ant"
    fi
    unset KEY
  fi
  if ! command -v ant >/dev/null 2>&1; then
    if [ "$CREDENTIAL" = "ant" ]; then
      echo "No key in the environment or Keychain, and the ant CLI isn't installed. Set up one of:"
      echo "  security add-generic-password -s lydite-anthropic -a \"\$USER\" -w     (prompts for the key)"
      echo "  install the ant CLI, then: ant auth login"
      exit 1
    fi
    echo "(ant CLI not installed; skipping ant auth status)"
  else
    STATUS="$(ant auth status 2>&1 || true)"
    echo "$STATUS"
    if [ "$CREDENTIAL" = "ant" ] && ! grep -q "(active)" <<<"$STATUS"; then
      echo "No key in the environment or Keychain, and no active ant sign-in. Set up one of:"
      echo "  security add-generic-password -s lydite-anthropic -a \"\$USER\" -w     (prompts for the key)"
      echo "  ant auth login"
      exit 1
    fi
  fi
  echo "credential in use: $CREDENTIAL"
else
  CREDENTIAL="none (no LLM this run)"
fi

# 7. The pipeline.
python -m pipeline.run "$@"

# 8. Commit only the state and the review queue, then push (Cloudflare Pages rebuilds on push).
PATHS=(pipeline/state/seen.json pipeline/state/http_cache.json pipeline/review/queue.json)
[ -f pipeline/state/spend.json ] && PATHS+=(pipeline/state/spend.json)
EXISTING=()
for p in "${PATHS[@]}"; do [ -e "$p" ] && EXISTING+=("$p"); done
git add -- "${EXISTING[@]}"
if git diff --cached --quiet -- "${EXISTING[@]}"; then
  echo "no changes"
else
  STAMP="$(TZ=America/New_York date '+%Y-%m-%dT%H:%M:%S%z' | sed -E 's/([+-][0-9]{2})([0-9]{2})$/\1:\2/')"
  # Headline mode: a run only refills the review queue, which the site never reads, so skip the Cloudflare rebuild
  # (Merik, 2026-12-12; free plan: 500 builds/month). Merik's review push rebuilds. AI mode publishes, so it rebuilds.
  SKIP=""
  [ "$MODE" = "headline" ] && SKIP=" [skip ci]"
  git commit -q -m "chore(pipeline): run $STAMP$SKIP" -- "${EXISTING[@]}"
  COMMIT="$(git rev-parse --short HEAD)"
  if ! git push; then
    echo "git push failed; the commit $COMMIT is local. Not retrying or forcing."
    exit 1
  fi
fi
