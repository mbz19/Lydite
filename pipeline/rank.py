"""Mirror of lib/rank.ts score() (BUILD_PROMPT §5.2). Keep the two in step.

score = recency + sourceTier + sectionWeight + aiBonus + consumerImpact
aiBonus applies only to Personal Finance stories (money, regulation).
recency = round(40 × max(0, 1 − hoursOld / 24)), hoursOld measured from the latest publishedAt in the set.
An explicit `rank` replaces the computed score.
"""
from __future__ import annotations

from .common import parse_iso

SOURCE_TIER_POINTS = {1: 20, 2: 15, 3: 8}
SECTION_WEIGHT = {"infra": 30, "models": 15, "regulation": 12, "money": 10, "papers": 8, "on-x": 0}  # lib/rank.ts
PF_SECTIONS = {"money", "regulation"}  # lib/labels.ts SECTION_DESK: the `pf` desk; AI_BONUS applies only there
AI_BONUS = 10


def js_round(x: float) -> int:
    """Math.round: halves round up (toward +∞), unlike Python's banker's rounding."""
    import math

    return math.floor(x + 0.5)


def score(s: dict, latest_iso: str) -> float:
    if isinstance(s.get("rank"), (int, float)):
        return s["rank"]
    hours_old = max(0.0, (parse_iso(latest_iso) - parse_iso(s["publishedAt"])).total_seconds() / 3600)
    recency = js_round(40 * max(0.0, 1 - hours_old / 24))
    return (
        recency
        + SOURCE_TIER_POINTS[s["sourceTier"]]
        + SECTION_WEIGHT[s["section"]]
        + (AI_BONUS if s.get("aiInvolved") and s["section"] in PF_SECTIONS else 0)
        + s.get("consumerImpact", 0)
    )


def latest(stories: list[dict]) -> str | None:
    return max((s["publishedAt"] for s in stories), key=lambda x: parse_iso(x), default=None)


def rank_stories(stories: list[dict]) -> list[tuple[float, dict]]:
    """Score desc, then publishedAt desc, then slug asc (compareRanked in lib/rank.ts)."""
    top = latest(stories)
    if top is None:
        return []
    scored = [(score(s, top), s) for s in stories]
    scored.sort(key=lambda p: (-p[0], -parse_iso(p[1]["publishedAt"]).timestamp(), p[1]["slug"]))
    return scored
