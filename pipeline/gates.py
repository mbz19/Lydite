"""Gates (RSS_PIPELINE §5): free, no LLM, applied in order. Each dropped item records a drop_reason."""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta

from .common import Matcher, domain_matches, parse_iso
from .parse import Item

DROP_WINDOW = "window"
DROP_SEEN = "seen"
DROP_EXCLUDED = "excluded-domain"
DROP_PATH = "path-rule"
DROP_NON_US = "non-us"
DROP_NO_KEYWORD = "no-keyword-match"
DROP_LANGUAGE = "non-english"
DROP_LAW_FIRM = "law-firm-notice"
# Shareholder-lawsuit solicitations from law firms ("Securities Fraud Lawsuit … Contact the … Law Group"). They name
# real companies, ride wire feeds and score high on tier, but they are ads, not news (Merik, 2026-12-14).
LAW_FIRM_RX = re.compile(
    r"\b(?:securities\s+(?:fraud|class\s+action|law)\b.*\b(?:lawsuit|violations|investigation)|"
    r"class\s+action\s+(?:lawsuit|filed|alert|reminder|deadline)|"
    r"(?:investors?|shareholders?)\s+(?:who\s+(?:lost|suffered)|with\s+(?:large\s+)?losses|alert|rights)|"
    r"(?:lead\s+plaintiff|deadline\s+alert)|"
    r"contact\s+(?:the\s+)?[\w&.,' -]{2,40}?\s+law\s+(?:group|firm|offices?)|"
    r"(?:rosen|pomerantz|levi\s*&\s*korsinsky|bragar\s+eagel|faruqi|glancy|gross\s+law|schall|bernstein\s+liebhard|"
    r"kessler\s+topaz|robbins\s+geller|bronstein|portnoy|hagens\s+berman|sbs\s+law|djs\s+law)\b)",
    re.I,
)
FUTURE_SLACK = timedelta(hours=1)

_ES_PT = {"de", "la", "el", "los", "las", "del", "para", "con", "por", "una", "um", "uma", "dos", "das", "não", "y", "en",
          "ante", "sobre", "lanza", "anuncia", "que", "se", "da", "do", "diante", "lança", "com", "na", "no", "às", "à",
          "millones", "milhões", "resumen", "programa", "medida"}
_EN = {"the", "of", "and", "to", "in", "for", "with", "on", "a", "is", "as", "at", "by", "from"}


def looks_non_english(title: str, language: str = "") -> bool:
    """A declared non-English language, mostly non-Latin letters, or Spanish/Portuguese function words."""
    if language and not language.startswith("en"):
        return True
    letters = [c for c in title if c.isalpha()]
    if letters and sum(1 for c in letters if ord(c) > 0x24F) / len(letters) > 0.2:
        return True
    words = re.findall(r"[a-záéíóúñãõçâêô]+", title.lower())
    es = sum(w in _ES_PT for w in words)
    en = sum(w in _EN for w in words)
    return es >= 3 and es > 2 * en or (es >= 2 and en == 0)


def finance_names(watchlist: list[dict], keywords: dict) -> list[str]:
    """Lane A names, matched case-sensitively: watchlist companies (minus ambiguous ones) plus `bank_names`."""
    return watchlist_names(watchlist, set(keywords.get("ambiguous_names", []))) + list(keywords.get("bank_names", []))


def infra_names(watchlist_infra: list[dict]) -> tuple[list[str], list[str]]:
    """(strong, weak) Lane I names from watchlist_infra.yaml: `alone: true` names pass an item by themselves; the rest
    count only next to an infra term (Microsoft, a utility, an investor)."""
    strong: list[str] = []
    weak: list[str] = []
    for w in watchlist_infra:
        for n in w.get("match") or [w["name"]]:
            (strong if w.get("alone") else weak).append(n)
    return sorted(set(strong)), sorted(set(weak) - set(strong))


NOT_FINANCE_GROUPS = {"AI labs in commerce"}  # their names are Lane C (AI) terms, not a finance angle


def watchlist_names(watchlist: list[dict], ambiguous: set[str]) -> list[str]:
    """'X (X Money)' → ['X Money'] ('X' is ambiguous); 'Early Warning Services (Zelle, Paze)' → all three.

    AI labs are on the watchlist for their commerce moves, but their name alone isn't a finance angle: an OpenAI
    blog post stays AI & Tech unless it also hits a Lane A term (payments, checkout, …).
    """
    out: list[str] = []
    for w in watchlist:
        if w.get("group") in NOT_FINANCE_GROUPS:
            continue
        name = w.get("name", "")
        m = re.match(r"^(.*?)\s*\((.*)\)\s*$", name)
        parts = [m.group(1)] + [p.strip() for p in m.group(2).split(",")] if m else [name]
        for p in parts:
            p = p.strip()
            if p and p not in ambiguous and len(p) > 2:
                out.append(p)
    return sorted(set(out))


@dataclass
class Gates:
    config: dict
    sources: dict[str, dict]
    excluded: list[str]  # domain or domain/path rules
    seen: dict[str, str]  # id → first-seen ISO
    watchlist: list[str]
    now: datetime
    window: timedelta
    infra: tuple[list[str], list[str]] = ([], [])  # infra_names(watchlist_infra.yaml)

    def __post_init__(self) -> None:
        kw = self.config["keywords"]
        self.lane_a = Matcher(kw["lane_a"])
        self.lane_a_names = Matcher(self.watchlist, case_sensitive=True)
        from .common import expand_terms

        self.lane_a_generic = set(expand_terms(kw.get("lane_a_generic", [])))
        self.lane_b = Matcher(kw["lane_b"])
        self.lane_c = Matcher(kw["lane_c"])
        self.lane_c_needs_ai = set(kw.get("lane_c_needs_ai", []))
        self.lane_i = Matcher(kw.get("lane_i", []))
        self.lane_i_generic = set(expand_terms(kw.get("lane_i_generic", [])))
        self.lane_i_needs_ai = set(expand_terms(kw.get("lane_i_needs_ai", [])))
        self.infra_strong = Matcher(self.infra[0], case_sensitive=True)
        self.infra_weak = Matcher(self.infra[1], case_sensitive=True)
        usf = self.config["us_filter"]
        self.non_us = Matcher(usf["non_us"], case_sensitive=True)
        self.us = Matcher(usf["us"], case_sensitive=True)
        self.supply_chain = Matcher(usf.get("supply_chain", []))

    def lane_i_hits(self, text: str, src: dict, ai: bool) -> list[str]:
        """Lane I (AI infrastructure). Strong terms and `alone` names pass anywhere; generic terms and other names pass
        only from a non-strict infra source, or next to a strong term; needs-AI terms count with an AI term (or
        another infra term)."""
        terms = self.lane_i.hits(text)
        strong = [t for t in terms if t not in self.lane_i_generic and t not in self.lane_i_needs_ai]
        needs_ai = [t for t in terms if t in self.lane_i_needs_ai]
        generic = [t for t in terms if t in self.lane_i_generic]
        names_strong = self.infra_strong.hits(text)
        names_weak = self.infra_weak.hits(text)
        if needs_ai and (ai or strong or generic or names_strong):
            strong += needs_ai
        strong += names_strong
        weak = generic + names_weak
        if strong:
            return sorted(set(strong + weak))
        if weak and "infra" in src.get("sections", []) and not src.get("strict"):
            return sorted(set(weak))
        if names_weak and generic:  # "Microsoft" + "nuclear": a named company with an infra term
            return sorted(set(weak))
        return []

    def path_ok(self, item: Item) -> bool:
        """The feed's and source's path_include/path_exclude rules. run.py also applies this before collapsing items
        that share a URL, so sources reading one whole-site sitemap (Yahoo, CNBC) each keep their own sections."""
        from urllib.parse import urlsplit

        src = self.sources.get(item.source_id, {})
        feed = next((f for f in src.get("feeds", []) if f.get("url") == item.feed_url), {})
        path = urlsplit(item.url).path.lower()
        host = urlsplit(item.url).hostname or ""
        excl = list(feed.get("path_exclude", [])) + list(src.get("path_exclude", []))
        incl = list(feed.get("path_include", [])) + list(src.get("path_include", []))
        if any(path.startswith(p.lower()) or host.startswith(p.lower().strip("/") + ".") for p in excl):
            return False
        return not incl or any(path.startswith(p.lower()) for p in incl)

    def check(self, item: Item) -> str | None:
        """Return a drop_reason, or None (and annotate lanes/hints) when the item passes every gate."""
        src = self.sources.get(item.source_id, {})
        # 1. Window (and nothing dated in the future: it would distort recency for the whole day)
        age = self.now - parse_iso(item.published)
        if age > self.window or age < -FUTURE_SLACK:
            return DROP_WINDOW
        # 2. Seen
        if item.id in self.seen:
            return DROP_SEEN
        # 3. Excluded domains. A discovery-role source may sit on an excluded domain (Bloomberg): its items are
        #    only used to find stories, never linked, so its own domain is let through here and dedupe drops any
        #    cluster that has no citable member.
        own = src.get("role") == "discovery" and src.get("domain") and domain_matches(item.url, src["domain"])
        if not own and any(domain_matches(item.url, rule) for rule in self.excluded):
            return DROP_EXCLUDED
        # 4. Path rules (per feed, then per source)
        if not self.path_ok(item):
            return DROP_PATH
        # 4b. Language: Lydite is English-only
        if looks_non_english(item.title, item.language):
            return DROP_LANGUAGE
        # 4c. Law-firm shareholder-lawsuit solicitations
        if LAW_FIRM_RX.search(item.title):
            return DROP_LAW_FIRM
        text = f"{item.title} {item.excerpt}"
        # 5. US filter
        if src.get("us_filter") and self.non_us.any(text) and not (
            self.us.any(text)
            or self.lane_a_names.any(text)
            or self.supply_chain.any(text)
            or self.infra_strong.any(text)
            or self.infra_weak.any(text)
        ):
            return DROP_NON_US
        # 6. Keyword lanes
        a = self.lane_a.hits(text) + self.lane_a_names.hits(text)
        if src.get("strict") and a and all(t in self.lane_a_generic for t in a):
            a = []  # whole-site feeds: generic business words alone ("IPO", "fee", "bank") aren't enough
        b = self.lane_b.hits(text)
        c = [t for t in self.lane_c.hits(text) if t not in self.lane_c_needs_ai or b]
        i = self.lane_i_hits(text, src, bool(b))
        from .classify import site_section

        sections = [site_section(s) for s in src.get("sections", [])]  # retired names (fintech, ai-tech) still map
        if item.section_hint:
            item.section_hint = site_section(item.section_hint)
        primary_reg = src.get("role") == "primary" and bool({"money", "regulation"} & set(sections))
        c_ok = bool(c) and ("models" in sections or item.section_hint == "models")
        if src.get("require_ai") and not (b or c or i):
            return DROP_NO_KEYWORD  # broad primary sources (White House, NIST): AI items only
        item.lanes = [n for n, hit in (("A", a), ("B", b), ("C", c), ("I", i)) if hit]
        item.keyword_hits = sorted(set(a + b + c + i))
        item.ai_hint = bool(b)
        if item.filing or src.get("keyword_gate") is False:
            return None  # EDGAR filings of watchlist companies: the company is the filter
        if i:
            if "papers" not in sections:  # a paper with an infra angle (arXiv cs.AR, cs.DC) stays in Papers
                item.section_hint = "infra"  # AI infrastructure leads: ahead of a finance (A) or tech (C) angle
            return None
        if a or primary_reg:
            if a and item.section_hint == "models":
                item.section_hint = None  # finance angle: the §9a mapping rule moves it out of models
            return None
        if c_ok:
            item.section_hint = "models"
            return None
        return DROP_NO_KEYWORD
