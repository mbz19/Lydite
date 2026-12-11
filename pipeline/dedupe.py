"""Dedupe (RSS_PIPELINE §6): cluster, choose a representative, record alsoCoveredBy."""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from rapidfuzz import fuzz

from .common import parse_iso
from .parse import Item, canonicalize

ROLE_ORDER = {"primary": 0, "trade": 1, "consumer": 2, "discovery": 3, "reference": 4}


def norm_title(t: str) -> str:
    t = re.sub(r"[^\w\s]", " ", t.lower())
    return re.sub(r"\s+", " ", t).strip()


def titles_match(a: str, b: str, threshold: int, min_tokens: int) -> bool:
    na, nb = norm_title(a), norm_title(b)
    if not na or not nb:
        return False
    if na == nb:
        return True
    if min(len(na.split()), len(nb.split())) < min_tokens:
        return False
    return fuzz.token_set_ratio(na, nb) >= threshold


@dataclass
class Cluster:
    members: list[Item]
    primary_links: set[str] = field(default_factory=set)

    @property
    def citable(self) -> list[Item]:
        """Members that may be the story's source or an "also covered by" link (never discovery-role items)."""
        return [m for m in self.members if m.role != "discovery"]

    @property
    def rep(self) -> Item:
        return sorted(
            self.citable or self.members,
            key=lambda i: (i.tier, ROLE_ORDER.get(i.role, 9), parse_iso(i.published), i.url),
        )[0]

    def also_covered_by(self, names: dict[str, str]) -> list[dict]:
        rep = self.rep
        seen, out = {rep.url}, []
        for m in sorted(self.citable, key=lambda i: (i.tier, ROLE_ORDER.get(i.role, 9), i.published)):
            if m.url not in seen:
                seen.add(m.url)
                out.append({"name": names.get(m.source_id, m.source_id), "url": m.url})
        return out


def cluster(items: list[Item], threshold: int, min_tokens: int, primary_links: dict[str, set[str]] | None = None) -> list[Cluster]:
    """Single-link clustering: same canonical URL, fuzzy title match, or a shared primary link (after §7)."""
    primary_links = primary_links or {}
    clusters: list[Cluster] = []
    for it in items:
        links = primary_links.get(it.id, set())
        home = None
        for c in clusters:
            if any(
                m.url == it.url
                or titles_match(m.title, it.title, threshold, min_tokens)
                for m in c.members
            ) or (links and links & c.primary_links):
                if home is None:
                    home = c
                    c.members.append(it)
                    c.primary_links |= links
                else:  # it bridges two clusters: merge
                    home.members += c.members
                    home.primary_links |= c.primary_links
                    c.members = []
        clusters = [c for c in clusters if c.members]
        if home is None:
            clusters.append(Cluster([it], set(links)))
    return clusters


@dataclass
class Anchor:
    """An already-published story or a queued item that new clusters must not duplicate."""

    kind: str  # 'published' | 'queued'
    headline: str
    urls: set[str]
    ref: dict


def anchors_from(stories: list[dict], queue: list[dict]) -> list[Anchor]:
    out = []
    for kind, rows in (("published", stories), ("queued", queue)):
        for s in rows:
            urls = {canonicalize(s["sourceUrl"])} | {canonicalize(a["url"]) for a in s.get("alsoCoveredBy", [])}
            out.append(Anchor(kind, s.get("headline", ""), urls, s))
    return out


def match_anchor(c: Cluster, anchors: list[Anchor], threshold: int, min_tokens: int) -> Anchor | None:
    for a in anchors:
        for m in c.members:
            if m.url in a.urls or titles_match(m.title, a.headline, threshold, min_tokens):
                return a
    return None
