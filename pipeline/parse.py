"""Parsing and normalization (RSS_PIPELINE §4): feeds and news sitemaps → Item."""
from __future__ import annotations

import calendar
import hashlib
import html
import re
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Callable
from zoneinfo import ZoneInfo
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
    # Plain sitemaps carry no title: the URL slug stands in until extraction reads the page's own title (run.py).
    title_from_url: bool = False
    # EDGAR filings: no excerpt and no article fetch (filing text is never used or committed).
    filing: bool = False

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


# Zone-less US-style dates some feeds use instead of RFC 822 (Fierce Network: "Dec 14, 2026 1:14pm"). feedparser
# leaves them unparsed; without this, the item would be dated at fetch time and old articles would look new.
_LOOSE_FORMATS = ("%b %d, %Y %I:%M%p", "%B %d, %Y %I:%M%p", "%b %d, %Y", "%B %d, %Y")
_ET = ZoneInfo("America/New_York")


def _loose_date(raw: str | None) -> datetime | None:
    """Parse a zone-less US-style date as US Eastern (these feeds are US publishers); None if it doesn't match."""
    if not raw:
        return None
    text = " ".join(raw.split())
    for fmt in _LOOSE_FORMATS:
        try:
            return datetime.strptime(text, fmt).replace(tzinfo=_ET).astimezone(timezone.utc)
        except ValueError:
            continue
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
    if feed.get("type") == "sitemap-plain":
        return parse_plain_sitemap(content, source=source, feed=feed, fetched_at=fetched_at)
    if feed.get("type") == "edgar":
        return parse_edgar_atom(content, source=source, feed=feed, fetched_at=fetched_at)
    d = feedparser.parse(content)
    feed_lang = (d.feed.get("language") or "").lower()
    names = [source.get("name", ""), source.get("publisher", ""), d.feed.get("title", "")]
    items = []
    for e in d.entries:
        link = e.get("link") or ""
        if not link:
            continue
        url = canonicalize(link, resolve)
        dt = (
            _dt_from_struct(e.get("published_parsed"))
            or _dt_from_struct(e.get("updated_parsed"))
            or _loose_date(e.get("published"))
            or _loose_date(e.get("updated"))
        )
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


def _slug_title(url: str) -> str:
    """'/en-us/insights/why-every-data-center-retrofit-should-start' → 'Why every data center retrofit should start'."""
    slug = urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1]
    slug = re.sub(r"\.(?:html?|aspx?)$", "", slug)
    words = re.sub(r"[-_]+", " ", slug).strip()
    return words[:1].upper() + words[1:]


def parse_plain_sitemap(content: bytes, *, source: dict, feed: dict, fetched_at: datetime) -> ParsedFeed:
    """A regular XML sitemap (<url><loc/><lastmod/></url>), for research pages with no feed (JLL, CBRE, Colliers;
    Merik allowed these 2026-12-14). Only URLs under the feed's `path_include` with a <lastmod> are items; the date is
    the lastmod and the title comes from the URL until extraction reads the page's own <title>."""
    try:
        root = ET_XML.fromstring(content)
    except ET_XML.ParseError as e:
        return ParsedFeed([], True, f"ParseError: {e}", "", False)
    incl = [p.lower() for p in feed.get("path_include", [])]
    local = lambda el: el.tag.rsplit("}", 1)[-1]  # CBRE and Colliers declare the namespace as https://, others http://
    items = []
    for u in (el for el in root if local(el) == "url"):
        kids = {local(k): (k.text or "").strip() for k in u}
        loc, mod = kids.get("loc", ""), kids.get("lastmod", "")
        if not loc or not mod:
            continue
        path = urlsplit(loc).path.lower()
        if incl and not any(path.startswith(p) for p in incl):
            continue
        try:
            dt = datetime.fromisoformat(mod.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(hour=12, tzinfo=timezone.utc) if len(mod) == 10 else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        url = canonicalize(loc)
        title = _slug_title(url)
        if len(title.split()) < 3:
            continue
        items.append(
            Item(
                id=item_id(url), source_id=source["id"], tier=int(source.get("tier", 3)), role=source.get("role", "trade"),
                title=title, url=url, excerpt="", published=to_et_iso(dt), published_inferred=False, feed_url=feed["url"],
                section_hint=feed.get("section_hint"), title_from_url=True,
            )
        )
    return ParsedFeed(items, False, "", "", root.tag.endswith("urlset"))


_EDGAR_ITEM = re.compile(r"Item\s+(\d+\.\d+):\s*([^<]+?)(?=\s*(?:<br|Item\s+\d+\.\d+:|$))", re.I)


def parse_edgar_atom(content: bytes, *, source: dict, feed: dict, fetched_at: datetime) -> ParsedFeed:
    """An EDGAR company Atom feed (browse-edgar ?action=getcompany&output=atom). Keeps the forms in feed['forms'].
    Headline: "{company} files {form}: {description}", with 8-K item numbers from the entry summary when present.
    Nothing from the filing itself is read: the item has no excerpt and is never fetched (`filing`)."""
    d = feedparser.parse(content)
    forms = set(feed.get("forms") or source.get("forms") or [])
    company = feed.get("company") or re.sub(r"\s*\(\d+\)\s*$", "", d.feed.get("title", "")).strip()
    items = []
    for e in d.entries:
        form = next((t.get("term") for t in e.get("tags", []) if t.get("term")), "")
        if not form or (forms and form not in forms and not any(form.startswith(f) for f in forms if f.endswith("B"))):
            continue
        link = e.get("link") or ""
        if not link:
            continue
        raw = html.unescape(e.get("title", ""))
        desc = re.sub(r"\s+", " ", raw.split(" - ", 1)[1] if " - " in raw else "").strip()
        desc = re.sub(r"\s*\[[^\]]*\]", "", desc).strip()
        summary = html.unescape(e.get("summary", ""))
        # 8-K items, minus 9.01 (exhibits, on nearly every 8-K); each name cut at its first ";".
        items_ = [
            f"{plain_text(x).split(';')[0].strip().rstrip('.')} (Item {n})"
            for n, x in _EDGAR_ITEM.findall(summary)
            if n != "9.01"
        ]
        what = "; ".join(items_[:2]) + ("; …" if len(items_) > 2 else "") if items_ else desc
        title = f"{company} files {form}" + (f": {what}" if what else "")
        dt = _dt_from_struct(e.get("updated_parsed")) or _dt_from_struct(e.get("published_parsed"))
        url = canonicalize(link)
        items.append(
            Item(
                id=item_id(url), source_id=source["id"], tier=int(source.get("tier", 1)), role=source.get("role", "primary"),
                title=title[:300], url=url, excerpt="", published=to_et_iso(dt or fetched_at), published_inferred=dt is None,
                categories=[form], feed_url=feed["url"], section_hint=feed.get("section_hint"), filing=True,
            )
        )
    bozo_exc = d.get("bozo_exception") if d.get("bozo") else None
    is_feed = bool(d.get("version")) or bool(d.entries)
    return ParsedFeed(items, bool(d.get("bozo")), f"{type(bozo_exc).__name__}: {bozo_exc}" if bozo_exc else "", d.feed.get("title", ""), is_feed)
