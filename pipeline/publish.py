"""Map candidates to Story records and append them to the review queue (RSS_PIPELINE §9).

Headline mode: the publisher's headline, the §8h excerpt and classification, classifiedBy 'rules', and none of the
AI-mode fields (no dek/summary/claims/whyItMatters/partlyVerified), no reviewedBy and no note (review adds both).
Queue entries are Story records plus a `pipeline` block, which is stripped before validation and publishing.
"""
from __future__ import annotations

from pathlib import Path

from .classify import source_label
from .common import et_day, slugify
from .excerpt import make_excerpt
from .parse import Item
from .rank import rank_stories
from .storycheck import check_story

QUEUE_META = "pipeline"


def unique_slug(headline: str, published: str, taken: set[str]) -> str:
    base = f"{slugify(headline, 70)}-{et_day(published)}"
    slug, n = base, 2
    while slug in taken:
        slug, n = f"{base}-{n}", n + 1
    taken.add(slug)
    return slug


def build_story(rep: Item, src: dict, cls: dict, *, lede: str, also: list[dict], taken_slugs: set[str], excerpt_only_feed: bool = False) -> dict:
    """A headline-mode Story (without reviewedBy/note)."""
    raw = rep.description_html or ("" if excerpt_only_feed else lede)
    story: dict = {
        "slug": unique_slug(rep.title, rep.published, taken_slugs),
        "headline": rep.title,
        "excerpt": make_excerpt(raw, rep.title),
        "classifiedBy": "rules",
        "section": cls["section"],
        "sourceLabel": source_label(rep.url, src),
        "sourceName": src.get("publisher") or src.get("name") or src["id"],
        "sourceUrl": rep.url,
        "sourceTier": int(src.get("tier", rep.tier)),
        "publishedAt": rep.published,
        "topics": cls["topics"],
        "segments": cls["segments"],
        "companies": cls["companies"],
        "aiInvolved": cls["aiInvolved"],
        "consumerImpact": cls["consumerImpact"],
        "sample": False,
    }
    for k in ("moneyTopic", "aiTopic", "regStatus", "agency", "agencyName", "venue", "authors"):
        if cls.get(k):
            story[k] = cls[k]
    if also:
        story["alsoCoveredBy"] = also
    return story


def strip_meta(entry: dict) -> dict:
    return {k: v for k, v in entry.items() if k != QUEUE_META}


def finalize_queue(
    entries: list[dict], *, limit: int, schema: Path, mode: str, company_slugs: set[str]
) -> tuple[list[dict], list[tuple[dict, list[str]]], list[dict]]:
    """Validate, rank by the §5.2 score, keep the top `limit`. Returns (kept, invalid, cut)."""
    valid, invalid = [], []
    for e in entries:
        errs = check_story(strip_meta(e), schema, mode=mode, stage="queue", company_slugs=company_slugs)
        (invalid.append((e, errs)) if errs else valid.append(e))
    ranked = rank_stories(valid)
    for sc, e in ranked:
        e[QUEUE_META]["score"] = sc
    kept = [e for _, e in ranked[:limit]]
    cut = [e for _, e in ranked[limit:]]
    return kept, invalid, cut
