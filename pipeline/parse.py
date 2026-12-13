"""Parsing and normalization (RSS_PIPELINE §4): feeds and news sitemaps → Item."""
from __future__ import annotations

import calendar
import hashlib
import html
import re
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Callable
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from xml.etree import ElementTree as ET_XML

import feedparser
from rapidfuzz import fuzz

from .common import to_et_iso
from .excerpt import plain_text

DROP_PARAMS = {"fbclid", "gclid", "mc_cid", "mc_eid", "cmpid", "ref", "src"}
REDIRECTOR_HOSTS = {"feeds.feedburner.com", "feedproxy.google.com", "feeds.feedblitz.com"}
RAW_EXCERPT_MAX = 600


def _us_style_date(s: str):
    """'December 10, 2026 | 9:45AM' (consumer.ftc.gov) → a UTC time tuple; the time is Eastern."""
    from datetime import datetime as _dt
    from zoneinfo import ZoneInfo

    m = re.fullmatch(r"\s*([A-Z][a-z]+ \d{1,2}, \d{4})\s*\|\s*(\d{1,2}:\d{2}\s*[AP]M)\s*", s or "")
    if not m:
        return None
    try:
        d = _dt.strptime(f"{m.group(1)} {m.group(2).replace(' ', '')}", "%B %d, %Y %I:%M%p").replace(tzinfo=ZoneInfo("America/New_York"))
    except ValueError:
        return None
    return d.astimezone(timezone.utc).timetuple()


feedparser.registerDateHandler(_us_style_date)


@dataclass
class Item:
    id: str
    source_id: str
    tier: int
    role: str
    title: str
    url: str
    excerpt: str  # raw feed text, plain, ≤ 600 chars (gates use it; the Story excerpt comes from excerpt.py)
    published: str  # ET ISO with offset
    published_inferred: bool
    authors: list[str] = field(default_factory=list)
    categories: list[str] = field(default_factory=list)
    feed_url: str = ""
    description_html: str = ""  # untruncated feed description, input to the excerpt builder
    section_hint: str | None = None
    ai_hint: bool = False
    lanes: list[str] = field(default_factory=list)
    keyword_hits: list[str] = field(default_factory=list)
    language: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


# ── URLs ────────────────────────────────────────────────────────────────────
def canonicalize(url: str, resolve: Callable[[str], str | None] | None = None) -> str:
    """Lowercase scheme/host, drop fragment and tracking params, sort the query; resolve one known redirector."""
    url = url.strip()
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    if resolve and host in REDIRECTOR_HOSTS:
        target = resolve(url)
        if target:
            parts = urlsplit(target.strip())
            host = (parts.hostname or "").lower()
    netloc = host + (f":{parts.port}" if parts.port and parts.port not in (80, 443) else "")
    query = sorted(
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if not k.lower().startswith("utm_") and k.lower() not in DROP_PARAMS
    )
    path = parts.path or "/"
    return urlunsplit(((parts.scheme or "https").lower(), netloc, path, urlencode(query), ""))


def item_id(canonical_url: str) -> str:
    return hashlib.sha1(canonical_url.encode("utf-8")).hexdigest()


# ── Titles ──────────────────────────────────────────────────────────────────
_SUFFIX = re.compile(r"\s+(?:-|\||—|–|::)\s+([^-|—–]{2,60})$")


def normalize_title(raw: str, site_names: list[str]) -> str:
    """Unescape, collapse whitespace, strip a trailing ' - Site Name' when it names the site."""
    t = re.sub(r"\s+", " ", html.unescape(plain_text(raw or ""))).strip()
    m = _SUFFIX.search(t)
    if m:
        suffix = m.group(1).strip().lower()
        for name in site_names:
            n = (name or "").strip().lower()
            if n and (suffix == n or fuzz.ratio(suffix, n) >= 90 or suffix in n or n in suffix):
                t = t[: m.start()].rstrip()
                break
    return t


def _dt_from_struct(st) -> datetime | None:
    if not st:
        return None
    try:
        return datetime.fromtimestamp(calendar.timegm(st), tz=timezone.utc)
    except (OverflowError, ValueError, TypeError):
        return None


# ── Feeds ───────────────────────────────────────────────────────────────────
@dataclass
class ParsedFeed:
    items: list[Item]
    bozo: bool
    bozo_error: str
    title: str
    is_feed: bool  # parsed as RSS/Atom with entries or a channel


def is_minor_bozo(exc: Exception | None) -> bool:
    """Encoding mismatches are cosmetic; real XML errors aren't."""
    return exc is not None and type(exc).__name__ in {"CharacterEncodingOverride", "NonXMLContentType"}


def parse_feed(
    content: bytes,
    *,
    source: dict,
    feed: dict,
    fetched_at: datetime,
    resolve: Callable[[str], str | None] | None = None,
) -> ParsedFeed:
    if feed.get("type") == "sitemap":
        return parse_news_sitemap(content, source=source, feed=feed, fetched_at=fetched_at, resolve=resolve)
    d = feedparser.parse(content)
    feed_lang = (d.feed.get("language") or "").lower()
    names = [source.get("name", ""), source.get("publisher", ""), d.feed.get("title", "")]
    items = []
    for e in d.entries:
        link = e.get("link") or ""
        if not link:
            continue
        url = canonicalize(link, resolve)
        dt = _dt_from_struct(e.get("published_parsed")) or _dt_from_struct(e.get("updated_parsed"))
        inferred = dt is None
        dt = dt or fetched_at
        desc = e.get("summary") or ""
        if not desc and e.get("content"):
            desc = e["content"][0].get("value", "")
        authors = [a.get("name") for a in e.get("authors", []) if a.get("name")] or ([e["author"]] if e.get("author") else [])
        items.append(
            Item(
                id=item_id(url),
                source_id=source["id"],
                tier=int(source.get("tier", 3)),
                role=source.get("role", "trade"),
                title=normalize_title(e.get("title", ""), names),
                url=url,
                excerpt=plain_text(desc)[:RAW_EXCERPT_MAX],
                published=to_et_iso(dt),
                published_inferred=inferred,
                authors=authors,
                categories=[t.get("term") for t in e.get("tags", []) if t.get("term")],
                feed_url=feed["url"],
                description_html=desc,
                section_hint=feed.get("section_hint"),
                language=(e.get("language") or e.get("dc_language") or feed_lang or "").lower(),
            )
        )
    bozo_exc = d.get("bozo_exception") if d.get("bozo") else None
    is_feed = bool(d.get("version")) or bool(d.entries)
    return ParsedFeed(items, bool(d.get("bozo")), f"{type(bozo_exc).__name__}: {bozo_exc}" if bozo_exc else "", d.feed.get("title", ""), is_feed)


NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9", "news": "http://www.google.com/schemas/sitemap-news/0.9"}


def parse_news_sitemap(content: bytes, *, source: dict, feed: dict, fetched_at: datetime, resolve=None) -> ParsedFeed:
    """Google News sitemap: <url><loc/><news:news><news:title/><news:publication_date/></news:news></url>."""
    try:
        root = ET_XML.fromstring(content)
    except ET_XML.ParseError as e:
        return ParsedFeed([], True, f"ParseError: {e}", "", False)
    items = []
    for u in root.findall("sm:url", NS):
        loc = (u.findtext("sm:loc", default="", namespaces=NS) or "").strip()
        title = u.findtext("news:news/news:title", default="", namespaces=NS) or ""
        pub = u.findtext("news:news/news:publication_date", default="", namespaces=NS) or ""
        lang = (u.findtext("news:news/news:publication/news:language", default="", namespaces=NS) or "").lower()
        if not loc or not title:
            continue
        try:
            dt = datetime.fromisoformat(pub.strip().replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            inferred = False
        except ValueError:
            dt, inferred = fetched_at, True
        url = canonicalize(loc, resolve)
        items.append(
            Item(
                id=item_id(url),
                source_id=source["id"],
                tier=int(source.get("tier", 3)),
                role=source.get("role", "trade"),
                title=normalize_title(title, [source.get("name", ""), source.get("publisher", "")]),
                url=url,
                excerpt="",
                published=to_et_iso(dt),
                published_inferred=inferred,
                feed_url=feed["url"],
                section_hint=feed.get("section_hint"),
                language=lang,
            )
        )
    return ParsedFeed(items, False, "", "", bool(items) or root.tag.endswith("urlset"))
