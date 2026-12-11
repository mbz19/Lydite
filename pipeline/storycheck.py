"""Story validation in Python: the exported JSON Schema plus the rules JSON Schema can't express.

story.schema.json comes from lib/schema.ts (pnpm schema:export) but drops Zod refinements, so this module re-checks
them and the build invariants that apply to a single story (BUILD_PROMPT §12: 1, 7 for companies, 10, 11, 12).
`pnpm validate` stays the final word; this keeps the pipeline and the review CLI from writing what it would reject.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import jsonschema

from .common import read_json
from .excerpt import EXCERPT_MAX_CHARS, EXCERPT_MAX_WORDS, count_words, js_len

AI_ONLY_FIELDS = ("summary", "claims", "whyItMatters", "dek", "partlyVerified")


@lru_cache(maxsize=4)
def _validator(schema_path: str) -> jsonschema.protocols.Validator:
    schema = read_json(Path(schema_path))
    cls = jsonschema.validators.validator_for(schema)
    return cls(schema, format_checker=cls.FORMAT_CHECKER)


def check_story(story: dict, schema_path: Path, *, mode: str, stage: str = "publish", company_slugs: set[str] | None = None) -> list[str]:
    """Errors for a Story record. stage='queue' allows the gaps review fills in (regStatus on regulation items)."""
    errs = [f"{'/'.join(map(str, e.absolute_path)) or '(root)'}: {e.message}" for e in _validator(str(schema_path)).iter_errors(story)]
    s = story
    # Zod refinements (lib/schema.ts StorySchema.superRefine)
    if s.get("venue") and s.get("section") != "papers":
        errs.append("venue is for papers only")
    if s.get("agency") == "state" and not s.get("agencyName"):
        errs.append("agency 'state' needs agencyName")
    if s.get("section") == "regulation" and (not s.get("agency") or (not s.get("regStatus") and stage == "publish")):
        errs.append("regulation stories need regStatus and agency")
    if s.get("note") and (not str(s.get("noteBy", "")).strip() or (stage == "publish" and not str(s.get("reviewedBy", "")).strip())):
        errs.append("a note needs noteBy and reviewedBy")
    if s.get("noteBy") and not s.get("note"):
        errs.append("noteBy without a note")
    # Invariant 1: example.com ⇔ sample
    urls = [s.get("sourceUrl", "")] + [a.get("url", "") for a in s.get("alsoCoveredBy", [])]
    if not s.get("sample") and any("example.com" in u for u in urls):
        errs.append("example.com URL on a non-sample story (invariant 1)")
    # Invariant 7 (companies resolve)
    if company_slugs is not None:
        missing = [c for c in s.get("companies", []) if c not in company_slugs]
        if missing:
            errs.append(f"unknown company slugs: {', '.join(missing)} (invariant 7)")
    # Invariant 10
    if s.get("section") == "ai-tech" and not s.get("aiTopic"):
        errs.append("ai-tech story needs aiTopic (invariant 10)")
    if s.get("aiTopic") and s.get("section") != "ai-tech":
        errs.append("aiTopic only on ai-tech stories (invariant 10)")
    if s.get("whyItMatters") and len(s["whyItMatters"]) > 160:
        errs.append("whyItMatters over 160 chars (invariant 10)")
    if mode == "ai" and s.get("summary") and s.get("section") == "ai-tech" and not s.get("whyItMatters"):
        errs.append("AI-mode ai-tech story with a summary needs whyItMatters (invariant 10)")
    # Invariant 11
    ex = s.get("excerpt", "")
    if not s.get("sample") and (count_words(ex) > EXCERPT_MAX_WORDS or js_len(ex) > EXCERPT_MAX_CHARS):
        errs.append("excerpt over 40 words or 320 chars (invariant 11)")
    # Invariant 12
    if mode == "headline" and not s.get("sample"):
        present = [f for f in AI_ONLY_FIELDS if f in s]
        if present:
            errs.append(f"headline mode forbids {', '.join(present)} (invariant 12)")
        if s.get("classifiedBy") == "llm":
            errs.append("headline mode forbids classifiedBy 'llm' (invariant 12)")
    return errs
