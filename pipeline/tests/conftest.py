"""Shared fixtures: a temp repo with the real config/schema/watchlist and a small test registry, plus a fake web.

No test touches the network: every HTTP request goes through an httpx.MockTransport (`Web`) or respx.
"""
from __future__ import annotations

import shutil
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path
from xml.sax.saxutils import escape

import httpx
import pytest
import yaml

from pipeline.common import REPO, Paths

FIXTURES = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 10, 20, 0, tzinfo=timezone.utc)  # 3:00 PM ET

TEST_SOURCES = {
    "sources": [
        {"id": "cfpb", "name": "CFPB newsroom", "publisher": "CFPB", "tier": 1, "role": "primary", "access": "open",
         "sections": ["regulation"], "segments": [], "domain": "consumerfinance.gov", "url": "https://www.consumerfinance.gov/about-us/newsroom/",
         "feeds": [{"url": "https://www.consumerfinance.gov/feed/"}], "us_filter": False, "status": "ok"},
        {"id": "sec-press", "name": "SEC press releases", "publisher": "SEC", "tier": 1, "role": "primary", "access": "open",
         "sections": ["regulation"], "segments": [], "domain": "sec.gov", "url": "https://www.sec.gov/newsroom",
         "feeds": [{"url": "https://www.sec.gov/news/pressreleases.rss"}], "us_filter": False, "status": "ok"},
        {"id": "trade", "name": "Trade Daily", "publisher": "Trade Daily", "tier": 2, "role": "trade", "access": "open",
         "sections": ["fintech"], "segments": [], "domain": "trade.test", "url": "https://trade.test/",
         "feeds": [{"url": "https://trade.test/feed/"}], "us_filter": False, "status": "ok"},
        {"id": "cnbc-pf", "name": "CNBC Personal Finance", "publisher": "CNBC", "tier": 2, "role": "consumer", "access": "open",
         "sections": ["money"], "segments": [], "domain": "cnbc.com", "url": "https://www.cnbc.com/personal-finance/",
         "feeds": [{"url": "https://www.cnbc.com/feed.xml"}], "path_exclude": ["/select/", "/pro/"], "us_filter": False, "status": "ok"},
        {"id": "global", "name": "Global Fintech Wire", "publisher": "Global Fintech Wire", "tier": 2, "role": "trade", "access": "open",
         "sections": ["fintech"], "segments": [], "domain": "global.test", "url": "https://global.test/",
         "feeds": [{"url": "https://global.test/rss"}], "us_filter": True, "status": "ok"},
        {"id": "small", "name": "Small Fintech Blog", "publisher": "Small Fintech Blog", "tier": 3, "role": "trade", "access": "open",
         "sections": ["fintech"], "segments": [], "domain": "small.test", "url": "https://small.test/",
         "feeds": [{"url": "https://small.test/feed"}], "us_filter": False, "status": "ok"},
        {"id": "lab", "name": "Example AI Lab", "publisher": "Example AI Lab", "tier": 1, "role": "primary", "access": "open",
         "sections": ["ai-tech"], "segments": [], "domain": "lab.test", "url": "https://lab.test/news",
         "feeds": [{"url": "https://lab.test/rss.xml"}], "us_filter": False, "status": "ok"},
        {"id": "techai", "name": "Tech News AI", "publisher": "Tech News", "tier": 2, "role": "trade", "access": "open",
         "sections": ["fintech", "ai-tech"], "segments": [], "domain": "tech.test", "url": "https://tech.test/ai/",
         "feeds": [{"url": "https://tech.test/ai/feed/", "section_hint": "ai-tech"}], "us_filter": False, "status": "ok"},
        {"id": "bloomberg-discovery", "name": "Bloomberg (discovery only)", "publisher": "Bloomberg", "tier": 3, "role": "discovery",
         "access": "paid", "sections": ["fintech"], "segments": [], "domain": "bloomberg.com", "url": "https://www.bloomberg.com/",
         "feeds": [{"url": "https://feeds.bloomberg.com/markets/news.rss"}], "us_filter": True, "status": "ok"},
    ],
    "excluded": [{"name": "Wall Street Journal", "domain": "wsj.com", "reason": "paid subscription"},
                 {"name": "Bloomberg", "domain": "bloomberg.com", "reason": "paid subscription; discovery only"}],
}


@pytest.fixture
def repo(tmp_path: Path) -> Paths:
    p = Paths(tmp_path)
    (tmp_path / "pipeline" / "schema").mkdir(parents=True)
    (tmp_path / "pipeline" / "review").mkdir(parents=True)
    (tmp_path / "content" / "data").mkdir(parents=True)
    shutil.copy(REPO / "pipeline" / "config.yaml", p.config)
    shutil.copy(REPO / "pipeline" / "watchlist.yaml", p.watchlist)
    shutil.copy(REPO / "pipeline" / "watchlist_infra.yaml", p.watchlist_infra)
    shutil.copy(REPO / "pipeline" / "schema" / "story.schema.json", p.schema)
    shutil.copy(REPO / "pipeline" / "schema" / "companies.index.json", p.company_index)
    shutil.copy(REPO / "content" / "excluded-domains.json", p.excluded_domains)
    p.sources.write_text(yaml.safe_dump(TEST_SOURCES, sort_keys=False))
    p.stories.write_text("[]\n")
    return p


def rss(items: list[dict], title: str = "Feed") -> str:
    """items: {title, link, desc?, hours_ago, author?}"""
    out = [f'<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>{escape(title)}</title>']
    for it in items:
        pub = format_datetime(NOW - timedelta(hours=it.get("hours_ago", 1)), usegmt=True)
        out.append(
            f"<item><title>{escape(it['title'])}</title><link>{escape(it['link'])}</link>"
            f"<description>{escape(it.get('desc', ''))}</description><pubDate>{pub}</pubDate>"
            + (f"<dc:creator>{escape(it['author'])}</dc:creator>" if it.get("author") else "")
            + "</item>"
        )
    out.append("</channel></rss>")
    return "".join(out)


def article(title: str, words: int = 400, extra: str = "") -> str:
    body = " ".join(["Staff reporting on a consumer finance development with details for readers."] * (words // 10 + 1))
    return f"<html><head><title>{escape(title)}</title></head><body><article><h1>{escape(title)}</h1><p class='byline'>By Staff</p><p>{body}</p>{extra}</article></body></html>"


@dataclass
class Web:
    """A fake internet. routes: url → (status, body, headers). robots.txt defaults to 404 (= allow all)."""

    routes: dict = field(default_factory=dict)
    requests: list = field(default_factory=list)

    def add(self, url: str, body: str | bytes = "", status: int = 200, headers: dict | None = None, ctype: str | None = None) -> None:
        h = dict(headers or {})
        if ctype:
            h["content-type"] = ctype
        elif "content-type" not in h:
            h["content-type"] = "application/rss+xml" if str(body).lstrip().startswith("<?xml") else "text/html; charset=utf-8"
        self.routes[url] = (status, body, h)

    def handler(self, request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        self.requests.append((request.method, url, dict(request.headers)))
        if url in self.routes:
            status, body, headers = self.routes[url]
            if callable(body):
                return body(request)
            return httpx.Response(status, content=body.encode() if isinstance(body, str) else body, headers=headers)
        if url.endswith("/robots.txt"):
            return httpx.Response(404)
        return httpx.Response(404, content=b"not found")

    @property
    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self.handler)


@pytest.fixture
def web() -> Web:
    return Web()


class Args:
    def __init__(self, **kw):
        self.dry_run = kw.get("dry_run", False)
        self.llm = kw.get("llm", False)
        self.sources = kw.get("sources")
        self.since = kw.get("since")
        self.max_candidates = kw.get("max_candidates")
        self.verify = kw.get("verify", False)
        self.no_state = kw.get("no_state", False)
