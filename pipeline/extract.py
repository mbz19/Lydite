"""Extraction and tracing (RSS_PIPELINE §7). Runs in both modes.

Article HTML is fetched (robots.txt first), written to pipeline/cache/ for this run only, and read with
trafilatura. From it we get: a word count and paywall markers (gate detection), byline/sponsor/affiliate markers
(trust checks), outbound links to primary domains (tracing), and a lede for items whose feed has no description.
Nothing extracted is ever written outside cache/, and run.py deletes cache/ when the run ends.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET_XML

import trafilatura
from rapidfuzz import fuzz

from .common import domain_matches, host_of, to_et_iso
from .dedupe import norm_title
from .excerpt import count_words, plain_text
from .fetch import Fetcher
from .parse import Item, canonicalize, item_id, normalize_title

PRIMARY_DOMAINS = [
    "sec.gov", "consumerfinance.gov", "federalreserve.gov", "occ.gov", "occ.treas.gov", "fdic.gov", "ftc.gov",
    "irs.gov", "finra.org", "arxiv.org", "businesswire.com", "prnewswire.com", "globenewswire.com",
]
PAID_MARKERS = [
    "subscribe to continue", "subscribe to read", "subscribers only", "for subscribers", "subscriber-only",
    "subscription required", "already a subscriber", "start your free trial", "to continue reading, subscribe",
    "become a subscriber", "this article is for subscribers", "unlock this article",
]
REG_MARKERS = [
    "sign in to read", "sign in to continue", "register to continue", "register to read", "create a free account",
    "register for free", "log in to continue reading", "sign up to read", "free registration", "login to read",
]
CONTRIBUTOR_RX = re.compile(r">\s*(?:Forbes\s+)?Contributor(?:\s+Group)?\s*<|\"authorType\"\s*:\s*\"contributor\"", re.I)
SPONSORED_RX = re.compile(
    r">\s*(?:Sponsored(?:\s+(?:Content|Post|by))?|Partner\s+Content|Paid\s+(?:Content|Post)|Brand\s?Voice|Advertorial)\b", re.I
)
AFFILIATE_TITLE_RX = re.compile(r"\bbest\b.{0,60}\b(cards?|accounts?|loans?|apps?|banks?|rates?|brokers?|cds?)\b", re.I)
AFFILIATE_DISCLOSURE = [
    "advertiser disclosure", "we may receive compensation", "may earn a commission", "we earn a commission",
    "affiliate links", "affiliate disclosure", "compensation from our partners",
]


@dataclass
class Extraction:
    status: str  # ok | gated-paid | gated-registration | trust | fetch-error | robots | not-html
    reason: str = ""
    words: int = 0
    lede: str = ""
    primary_links: list[str] = field(default_factory=list)
    traced: Item | None = None
    traced_from: str = ""
    text: str = ""  # in memory only, for AI mode; never written anywhere
    date: str = ""  # page date (trafilatura), used when the feed item had none
    title: str = ""  # the page's own title (plain-sitemap items take their headline from it)


def detect_gate(html: str, words: int, min_words: int, source_access: str) -> str | None:
    """'paid' | 'registration' | None. A gate needs short text and a paywall/registration message a reader sees.

    Phrases count only in visible text (scripts and styles stripped): config blobs often mention "subscriber-only"
    on free pages. A paywall script host alone (Piano/Tinypass also runs meters and newsletters) isn't enough.
    """
    if words >= min_words:
        return None
    visible = plain_text(html).lower()
    paid = any(m in visible for m in PAID_MARKERS)
    reg = any(m in visible for m in REG_MARKERS)
    if not (paid or reg):
        return None
    if source_access == "free-registration" or (reg and not paid):
        return "registration"
    return "paid"


SPONSORED_FLAGS_RX = re.compile(r'"(?:isSponsored|sponsored|is_sponsored)"\s*:\s*true|<meta[^>]+name=["\'](?:sponsored|article:sponsor)["\']', re.I)


def _header_window(html: str) -> str:
    """The article's header area: from a little before the first <h1> to a few KB after it (byline, labels).

    Site-wide navigation ("Sponsored content" menus, "Contributors" pages) sits outside it, so it can't trip
    the trust checks.
    """
    m = re.search(r"<h1\b", html, re.I)
    if not m:
        return ""
    window = html[max(0, m.start() - 1500) : m.start() + 6000]
    # Ads and promos are links ("Sponsored · Webinar …" banners); an article's own label isn't. Drop links.
    return re.sub(r"<a\b[^>]*>[\s\S]*?</a>", " ", window, flags=re.I)


SPONSORED_TITLE_RX = re.compile(r"^\s*(?:Sponsored(?:\s+(?:content|post))?|Partner\s+content|Paid\s+post|Advertorial)\s*[:|–—-]", re.I)


def trust_problem(html: str, title: str) -> str | None:
    if SPONSORED_TITLE_RX.search(title or ""):
        return "sponsored"  # DCD's "Sponsored: …" posts carry no sponsored markup on the page
    head = _header_window(html)
    if CONTRIBUTOR_RX.search(head) or re.search(r'"authorType"\s*:\s*"contributor"', html[:300_000], re.I):
        return "contributor"
    if SPONSORED_RX.search(head) or SPONSORED_FLAGS_RX.search(html[:300_000]):
        return "sponsored"
    low = html[:300_000].lower()
    if AFFILIATE_TITLE_RX.search(title) and any(m in low for m in AFFILIATE_DISCLOSURE):
        return "affiliate-review"
    return None


def _extract(html: str, url: str) -> tuple[str, list[str], dict]:
    """(plain text, outbound links in the main content, metadata; meta["lede_text"] is the text without headings)."""
    xml = trafilatura.extract(html, url=url, output_format="xml", include_links=True, with_metadata=True, favor_recall=True)
    text, links, meta = "", [], {}
    if xml:
        try:
            root = ET_XML.fromstring(xml)
            meta = {k: root.get(k) for k in ("title", "author", "date", "description") if root.get(k)}
            body = root.find("main") if root.find("main") is not None else root
            text = re.sub(r"\s+", " ", " ".join(body.itertext())).strip()
            # The lede skips headings: trafilatura keeps the on-page <h1> (AP's long headline, with no period) as a
            # <head>, and gluing it to the first paragraph made excerpts read "Headline The first sentence…".
            paras = [re.sub(r"\s+", " ", " ".join(el.itertext())).strip() for el in body if el.tag != "head"]
            meta["lede_text"] = " ".join(p for p in paras if p)
            for ref in body.iter("ref"):
                t = ref.get("target")
                if t:
                    links.append(urljoin(url, t))
        except ET_XML.ParseError:
            text = plain_text(xml)
    if not meta.get("title"):
        m = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
        if m:
            meta["title"] = plain_text(m.group(1))
    if not meta.get("description"):
        m = re.search(r'<meta[^>]+(?:name|property)=["\'](?:og:)?description["\'][^>]+content=["\']([^"\']+)', html, re.I)
        if m:
            meta["description"] = m.group(1)
    return text, links, meta


def primary_links(links: list[str], extra_domains: list[str]) -> list[str]:
    out = []
    for l in links:
        p = urlsplit(l)
        if p.scheme not in ("http", "https") or p.path in ("", "/"):
            continue
        if re.search(r"\.(?:css|js|png|jpe?g|gif|svg)$|/(?:rss|feed)s?/?$|/(?:about|contact|privacy)\b", p.path, re.I):
            continue
        if any(domain_matches(l, d) for d in PRIMARY_DOMAINS + extra_domains):
            c = canonicalize(l)
            if c not in out:
                out.append(c)
    return out


def lede(text: str, max_chars: int = 600) -> str:
    return text[:max_chars]


def same_event(a: str, b: str) -> bool:
    na, nb = norm_title(a), norm_title(b)
    if not na or not nb:
        return False
    if fuzz.token_set_ratio(na, nb) >= 60:
        return True
    stop = {"the", "a", "an", "of", "to", "in", "for", "on", "and", "with", "by", "at", "its", "as", "is", "after", "new"}
    shared = (set(na.split()) - stop) & (set(nb.split()) - stop)
    return len(shared) >= 3


class Extractor:
    def __init__(self, fetcher: Fetcher, cache_dir: Path, sources: dict[str, dict], min_words: int, extra_primary: list[str]):
        self.f = fetcher
        self.cache = cache_dir
        self.sources = sources
        self.min_words = min_words
        self.extra_primary = extra_primary

    def _source_for_url(self, url: str) -> dict | None:
        best = None
        for s in self.sources.values():
            for d in [s.get("domain")] + [host_of(f.get("url", "")) for f in s.get("feeds", [])]:
                if d and domain_matches(url, d) and (best is None or s.get("tier", 9) < best.get("tier", 9)):
                    best = s
        return best

    def run(self, item: Item) -> Extraction:
        if item.filing:
            return Extraction("ok", "filing: not fetched")  # EDGAR: headline-only, filing text is never read
        r = self.f.get(item.url)
        if r.error == "robots-disallowed":
            return Extraction("robots", "robots.txt disallows the article")
        if not r.ok:
            return Extraction("fetch-error", r.error or f"HTTP {r.status}")
        ctype = r.headers.get("content-type", "")
        if "html" not in ctype and not r.text.lstrip().lower().startswith(("<!doctype", "<html")):
            return Extraction("not-html", ctype)
        self.cache.mkdir(parents=True, exist_ok=True)
        (self.cache / f"{item.id}.html").write_text(r.text, encoding="utf-8")
        text, links, meta = _extract(r.text, r.final_url or item.url)
        words = count_words(text)
        src = self.sources.get(item.source_id, {})
        problem = trust_problem(r.text, item.title)
        if problem:
            return Extraction("trust", problem, words)
        gate = detect_gate(r.text, words, self.min_words, src.get("access", "open"))
        if gate == "paid":
            return Extraction("gated-paid", "paid gate", words)
        res = Extraction("gated-registration" if gate == "registration" else "ok", gate or "", words)
        res.lede = "" if gate else lede(meta.get("lede_text") or text)
        res.text = "" if gate else text
        res.date = meta.get("date", "")
        res.title = meta.get("title", "")
        res.primary_links = [l for l in primary_links(links, self.extra_primary) if host_of(l) != host_of(item.url)]
        if item.role in ("trade", "consumer") and len(res.primary_links) == 1:
            res.traced = self._trace(item, res.primary_links[0])
            if res.traced:
                res.traced_from = item.url
        return res

    def _trace(self, item: Item, url: str) -> Item | None:
        r = self.f.get(url)
        if not r.ok or "html" not in r.headers.get("content-type", "html"):
            return None
        (self.cache / f"{item_id(url)}.html").write_text(r.text, encoding="utf-8")
        text, _, meta = _extract(r.text, url)
        src = self._source_for_url(url) or {
            "id": host_of(url), "name": host_of(url), "publisher": host_of(url), "tier": 1, "role": "primary",
        }
        title = normalize_title(meta.get("title", ""), [src.get("name", ""), src.get("publisher", ""), "U.S. Securities and Exchange Commission", "SEC.gov"])
        if not title or not same_event(item.title, title):
            return None
        pub = item.published
        if meta.get("date"):
            try:
                d = datetime.fromisoformat(meta["date"])
                if d.tzinfo is None:
                    d = d.replace(hour=12, tzinfo=timezone.utc) if len(meta["date"]) == 10 else d.replace(tzinfo=timezone.utc)
                pub = to_et_iso(d)
            except ValueError:
                pass
        from .common import parse_iso

        if parse_iso(item.published) - parse_iso(pub) > timedelta(hours=72):
            return None  # the linked document is older news: keep the article as the source
        canon = canonicalize(url)
        return Item(
            id=item_id(canon),
            source_id=src["id"],
            tier=int(src.get("tier", 1)),
            role=src.get("role", "primary"),
            title=title,
            url=canon,
            excerpt=plain_text(meta.get("description", "") or text[:600])[:600],
            published=pub,
            published_inferred=not meta.get("date"),
            feed_url=item.feed_url,
            description_html=meta.get("description", "") or text[:600],
            section_hint=None,
            ai_hint=item.ai_hint,
            lanes=item.lanes,
            keyword_hits=item.keyword_hits,
        )
