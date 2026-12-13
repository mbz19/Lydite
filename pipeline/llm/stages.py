"""Filter (Haiku), writer (Haiku) and checker (Sonnet) for AI mode (RSS_PIPELINE §8).

Each stage sends the source text only, asks for strict JSON, and records spend through Budget before and after the
call. The system prompts live in pipeline/prompts/ and use prompt caching.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from .budget import Budget

PROMPTS = Path(__file__).resolve().parents[1] / "prompts"
HEDGES = re.compile(r"\b(could|may|might|can|would|possibly|potentially)\b", re.I)


def _system(name: str) -> list[dict]:
    return [{"type": "text", "text": (PROMPTS / f"{name}.md").read_text(encoding="utf-8"), "cache_control": {"type": "ephemeral"}}]


def _call(client, budget: Budget, model: str, system: str, user: str, max_tokens: int, what: str) -> dict:
    budget.reserve(model, est_in=len(user) // 3 + 1500, max_out=max_tokens, what=what)
    msg = client.messages.create(model=model, max_tokens=max_tokens, system=_system(system), messages=[{"role": "user", "content": user}])
    budget.record(model, msg.usage)
    text = "".join(getattr(b, "text", "") for b in msg.content)
    m = re.search(r"\{.*\}", text, re.S)
    return json.loads(m.group(0) if m else text)


def run_filter(client, budget: Budget, model: str, item: dict, text: str) -> dict:
    user = json.dumps({"title": item["title"], "excerpt": item["excerpt"], "source": item["source"], "text": text[:1500]})
    return _call(client, budget, model, "filter", user, 400, f"filter {item['id']}")


def run_writer(client, budget: Budget, model: str, item: dict, text: str, *, excerpt_only: bool, section: str) -> dict:
    user = json.dumps({"source_text": text, "excerpt_only": excerpt_only, "section": section, "source": item["source"], "url": item["url"]})
    return _call(client, budget, model, "writer", user, 1200, f"writer {item['id']}")


def run_checker(client, budget: Budget, model: str, draft: dict, text: str) -> dict:
    user = json.dumps({"draft": draft, "source_text": text})
    return _call(client, budget, model, "checker", user, 1500, f"checker {draft.get('headline', '')[:40]}")


def apply_check(draft: dict, verdict: dict) -> tuple[dict | None, str]:
    """Apply checker verdicts. Returns (story fields or None if failed, reason).

    verdict = {"headline": label, "dek": label, "summary": [label per sentence], "claims": [label per claim],
               "whyItMatters": label|null, "partly_detail": str|null}; label ∈ supported|unsupported|partly.
    """
    if verdict.get("headline") == "unsupported":
        return None, "headline unsupported"
    sentences = re.split(r"(?<=[.!?])\s+", draft.get("summary", "").strip())
    labels = verdict.get("summary", [])
    kept = [s for s, l in zip(sentences, labels) if l != "unsupported"]
    removed = len(sentences) - len(kept)
    if sentences and removed / len(sentences) > 0.30:
        return None, f"{removed}/{len(sentences)} summary sentences unsupported"
    out = dict(draft)
    out["summary"] = " ".join(kept)
    if verdict.get("dek") == "unsupported":
        out.pop("dek", None)
    out["claims"] = [c for c, l in zip(draft.get("claims", []), verdict.get("claims", [])) if l != "unsupported"]
    wim = draft.get("whyItMatters")
    if wim:
        lab = verdict.get("whyItMatters")
        if lab == "unsupported" and not HEDGES.search(wim):
            return None, "whyItMatters states an unsupported claim as fact"
    partly = [l for l in labels + [verdict.get("headline"), verdict.get("dek")] if l == "partly"]
    if len(partly) == 1 and verdict.get("partly_detail"):
        out["partlyVerified"] = {"detail": verdict["partly_detail"]}
    return out, "ok"
