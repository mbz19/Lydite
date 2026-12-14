"""Rule-based classification for headline mode (RSS_PIPELINE §8h). Deterministic; sets classifiedBy: 'rules'.

Keyword lists live in config.yaml `classify:` and are matched case-insensitively on title + feed description with
word boundaries. Company links are exact name / alias matches against the merged directory index only.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from .common import Matcher, domain_matches
from .parse import Item

AGENCY_DOMAINS = [
    ("consumerfinance.gov", "cfpb"),
    ("sec.gov", "sec"),
    ("federalreserve.gov", "fed"),
    ("newyorkfed.org", "fed"),
    ("occ.gov", "occ"),
    ("occ.treas.gov", "occ"),
    ("fdic.gov", "fdic"),
    ("ftc.gov", "ftc"),
    ("finra.org", "finra"),
    ("irs.gov", "irs"),
    ("treasury.gov", "treasury"),
    ("bls.gov", "bls"),
    ("bea.gov", "bea"),
    ("ferc.gov", "ferc"),
    ("energy.gov", "doe"),
    ("eia.gov", "eia"),
    ("nrc.gov", "nrc"),
    ("bis.gov", "bis"),
    ("bis.doc.gov", "bis"),
    ("epa.gov", "epa"),
]
# Energy and trade agencies: their items are AI Infrastructure (topic policy, or power-grid for EIA data), not
# Personal Finance Regulation (CLAUDE.md: Regulation = anything governmental about money).
ENERGY_AGENCIES = {"ferc", "doe", "eia", "nrc", "bis", "epa"}
REGULATOR_LABEL_DOMAINS = [d for d, _ in AGENCY_DOMAINS]


def agency_for(url: str, source: dict) -> tuple[str | None, str | None]:
    if source.get("agency"):
        return source["agency"], source.get("agency_name")
    for d, a in AGENCY_DOMAINS:
        if domain_matches(url, d):
            return a, None
    return None, None


@dataclass
class CompanyIndex:
    """Exact matching against pipeline/schema/companies.index.json (generated from lib/merge.ts)."""

    companies: list[dict]
    ambiguous: set[str]

    def __post_init__(self) -> None:
        by_name: dict[str, set[str]] = {}
        self.segments = {c["slug"]: c.get("segments", []) for c in self.companies}
        for c in self.companies:
            base = re.sub(r"\s*\(.*\)\s*$", "", c["name"]).strip()
            for n in {c["name"], base}:
                if len(n) >= 3 and n not in self.ambiguous:
                    by_name.setdefault(n, set()).add(c["slug"])
        # A name shared by two directory records is ambiguous: never guess between them.
        self.names = {n: next(iter(s)) for n, s in by_name.items() if len(s) == 1}
        self._rx = [
            (re.compile(rf"(?<![\w&]){re.escape(n)}(?![\w&])"), slug) for n, slug in sorted(self.names.items(), key=lambda kv: -len(kv[0]))
        ]

    def match(self, text: str) -> list[str]:
        found: list[str] = []
        taken: list[tuple[int, int]] = []
        for rx, slug in self._rx:  # longest names first; a shorter name inside a longer match doesn't count
            for m in rx.finditer(text):
                if any(a <= m.start() and m.end() <= b for a, b in taken):
                    continue
                taken.append((m.start(), m.end()))
                if slug not in found:
                    found.append(slug)
        return sorted(found)


class Classifier:
    def __init__(self, config: dict, index: CompanyIndex, watchlist_infra: list[dict] | None = None):
        c = config["classify"]
        self.money = [(t["topic"], Matcher(t["terms"])) for t in c["money_topics"]]
        self.ai = [(t["topic"], Matcher(t["terms"])) for t in c["ai_topics"]]
        self.category_topics = dict(c.get("category_topics", {}))
        self.money_needs_consumer_angle = bool(c.get("money_needs_consumer_angle"))
        # Company → aiTopic for its own news: the first watchlist_infra name in the text sets the topic when no rule does.
        self.company_topics = [
            (Matcher(w.get("match") or [w["name"]], case_sensitive=True), w.get("ai_topic") or self.category_topics.get(w.get("category", ""), ""))
            for w in (watchlist_infra or [])
        ]
        self.deal = Matcher(c["company_deal"])
        self.funding = Matcher(c.get("funding_terms", []))
        self.impact = [(g, Matcher(terms), int(c["impact_weights"].get(g, 0))) for g, terms in c["impact_groups"].items()]
        self.reg = [(status, Matcher(terms)) for status, terms in c["reg_status"].items()]
        self.lane_b = Matcher(config["keywords"]["lane_b"])
        self.index = index

    def money_topic(self, text: str) -> str | None:
        return next((t for t, m in self.money if m.any(text)), None)

    def ai_topic(self, text: str, feed: dict | None = None, agency: str | None = None) -> str:
        """Infra topic: the feed's own (EDGAR: the company's category) → energy agency → keyword rules → the first
        named watchlist company's category → data-centers."""
        if feed and feed.get("ai_topic"):
            return feed["ai_topic"]
        if agency in ENERGY_AGENCIES:
            return "power-grid" if agency == "eia" else "policy"
        rule = next((t for t, m in self.ai if m.any(text)), None)
        if rule:
            return rule
        return next((t for m, t in self.company_topics if t and m.any(text)), "data-centers")

    def consumer_impact(self, text: str) -> int:
        return min(10, sum(w for _, m, w in self.impact if m.any(text)))

    def reg_status(self, title: str) -> str | None:
        return next((s for s, m in self.reg if m.any(title)), None)

    def section(self, item: Item, src: dict, text: str, agency: str | None) -> str:
        sections = [site_section(s) for s in (src.get("sections") or ["money"])]
        role = src.get("role", "trade")
        if item.filing:
            return "infra"
        if agency in ENERGY_AGENCIES:
            return "infra"
        hint = site_section(item.section_hint) if item.section_hint else None  # an old queue's "ai-tech" → models
        if hint in ("infra", "models"):
            return hint
        if hint and hint in sections:
            return hint
        if sections == ["money"] and role == "primary":
            return "money"  # consumer-alert regulators (CFPB blog, FTC alerts, IRS): Your Money, not Regulation
        if agency and "regulation" in sections:
            return "regulation"
        if "papers" in sections:
            return "papers"
        if role in ("consumer", "trade"):
            return "money"
        first = next((s for s in sections if s not in ("models", "infra")), None)
        if first:
            return first
        # A primary models source (AI lab blog) whose item passed through Lane A has a finance angle (§9a rule).
        return "money"

    def classify(self, item: Item, src: dict) -> dict:
        text = f"{item.title} {item.excerpt}"
        agency, agency_name = agency_for(item.url, src)
        section = site_section(self.section(item, src, text, agency))
        out: dict = {"section": section, "classifiedBy": "rules", "flags": []}
        feed = next((f for f in src.get("feeds", []) if f.get("url") == item.feed_url), {})
        if section == "infra":
            out["aiTopic"] = self.ai_topic(text, feed, agency)
        elif section != "models":
            mt = self.money_topic(text)
            if mt:
                out["moneyTopic"] = mt
        if agency:
            out["agency"] = agency
            if agency == "state":
                out["agencyName"] = agency_name or src.get("publisher", "")
        rs = self.reg_status(item.title)
        if not rs:  # a feed can carry a default, e.g. SEC litigation releases → enforcement
            rs = feed.get("reg_status")
        if section == "regulation":
            if rs:
                out["regStatus"] = rs
            else:
                out["flags"].append("needs-regStatus")
        elif rs and agency:
            out["regStatus"] = rs
        if section == "papers":
            if domain_matches(item.url, "arxiv.org"):
                out["venue"] = "arxiv"
            authors = item.authors
            if len(authors) == 1 and "," in authors[0]:
                authors = [a.strip() for a in authors[0].split(",") if a.strip()]
            if authors:
                out["authors"] = authors[:20]
        out["aiInvolved"] = self.lane_b.any(text)
        out["consumerImpact"] = self.consumer_impact(text)
        companies = self.index.match(text)
        out["companies"] = companies
        segs: list[str] = []
        for s in list(src.get("segments", [])) + [seg for c in companies for seg in self.index.segments.get(c, [])]:
            if s not in segs:
                segs.append(s)
        out["segments"] = segs
        topics = []
        if out.get("aiTopic"):
            topics.append(out["aiTopic"])  # every infra topic is also a /topics/ page
        if out.get("moneyTopic"):
            topics.append(out["moneyTopic"])
        if section == "regulation":
            topics.append("regulation")
        if self.funding.any(text) and section != "infra":
            topics.append("funding")
        for t_ in feed.get("topics", []):  # e.g. arXiv cs.AR → chips, so Papers can filter by desk
            if t_ not in topics:
                topics.append(t_)
        out["topics"] = topics
        if section == "money" and self.money_needs_consumer_angle and not out.get("moneyTopic") and out["consumerImpact"] == 0:
            out["flags"].append("no-consumer-angle")
        return out


# AI-infrastructure pivot (2026-12-14): sources.yaml uses the site's sections since Phase 4; the old names still map,
# so an old registry or queue entry can't write a retired section (lib/schema.ts NewsSection).
SITE_SECTIONS = ("infra", "models", "papers", "money", "regulation", "on-x")
LEGACY_SECTIONS = {"fintech": "money", "companies": "money", "ai-tech": "models"}


def site_section(section: str) -> str:
    """Map a source-tag section (possibly a retired one) to a site section."""
    return LEGACY_SECTIONS.get(section, section)


def source_label(url: str, src: dict) -> str:
    if domain_matches(url, "arxiv.org"):
        return "preprint"
    if domain_matches(url, "sec.gov/Archives") or domain_matches(url, "sec.gov/cgi-bin"):
        return "filing"
    if any(domain_matches(url, d) for d in REGULATOR_LABEL_DOMAINS) or src.get("agency"):
        return "regulator"
    if src.get("role") == "primary":
        return "company"
    return "press"
