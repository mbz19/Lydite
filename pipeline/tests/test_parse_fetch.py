"""§3 polite fetching and §4 parsing/normalization."""
import httpx
import respx

from pipeline.fetch import Fetcher
from pipeline.parse import canonicalize, normalize_title, parse_feed

from .conftest import FIXTURES, NOW

SRC = {"id": "ex", "name": "Example Money", "publisher": "Example Money", "tier": 2, "role": "consumer"}


def fetcher(transport, **kw):
    return Fetcher("test@example.org", transport=transport, sleep=lambda s: None, **kw)


def test_canonicalization():
    assert canonicalize("HTTPS://News.Test/a?utm_source=x&b=2&a=1&fbclid=z&ref=tw#frag") == "https://news.test/a?a=1&b=2"
    assert canonicalize("https://news.test/a?gclid=1&mc_cid=2&mc_eid=3&cmpid=4&src=5") == "https://news.test/a"


def test_feedburner_redirect_resolved_once():
    seen = []
    resolve = lambda u: (seen.append(u), "https://news.test/story?utm_medium=feed")[1]
    assert canonicalize("https://feeds.feedburner.com/~r/x/~3/abc/story", resolve) == "https://news.test/story"
    assert canonicalize("https://news.test/plain", resolve) == "https://news.test/plain"
    assert len(seen) == 1


def test_head_location_reads_one_redirect():
    with respx.mock(assert_all_called=False) as r:
        r.get("https://feeds.feedburner.com/robots.txt").respond(404)
        r.head("https://feeds.feedburner.com/~r/x/~3/abc/story").respond(301, headers={"location": "https://news.test/story?utm_source=fb"})
        f = Fetcher("t@example.org", sleep=lambda s: None)
        assert f.head_location("https://feeds.feedburner.com/~r/x/~3/abc/story") == "https://news.test/story?utm_source=fb"


def test_rss2_parse_and_normalize():
    pf = parse_feed((FIXTURES / "rss2.xml").read_bytes(), source=SRC, feed={"url": "https://news.test/feed"}, fetched_at=NOW)
    a, b = pf.items
    assert a.title == "Banks raise savings rates again"  # " - Example Money" stripped
    assert a.url == "https://news.test/money/savings-rates?a=1&b=2"
    assert a.published == "2026-12-10T09:00:00-05:00"
    assert a.authors == ["Jane Reporter"]
    assert not a.published_inferred
    assert b.published_inferred and b.published == "2026-12-10T15:00:00-05:00"  # fetch time, flagged


def test_atom_parse():
    pf = parse_feed((FIXTURES / "atom.xml").read_bytes(), source=SRC, feed={"url": "https://atom.test/feed"}, fetched_at=NOW)
    (it,) = pf.items
    assert it.url == "https://atom.test/posts/series-b"
    assert it.published == "2026-12-10T10:30:00-05:00"


def test_malformed_feed_is_bozo():
    pf = parse_feed((FIXTURES / "malformed.xml").read_bytes(), source=SRC, feed={"url": "x"}, fetched_at=NOW)
    assert pf.bozo


def test_title_suffix_only_stripped_when_it_names_the_site():
    assert normalize_title("Fed holds rates - Example Money", ["Example Money"]) == "Fed holds rates"
    assert normalize_title("Buy now, pay later - is it worth it", ["Example Money"]) == "Buy now, pay later - is it worth it"
    assert normalize_title("Rates &amp; fees   rise", []) == "Rates & fees rise"


def test_ftc_style_dates_parse():
    xml = b'<?xml version="1.0"?><rss version="2.0"><channel><title>t</title><item><title>Job scams</title><link>https://consumer.ftc.gov/a</link><pubDate>December 10, 2026 | 9:45AM</pubDate></item></channel></rss>'
    (it,) = parse_feed(xml, source=SRC, feed={"url": "x"}, fetched_at=NOW).items
    assert it.published == "2026-12-10T09:45:00-05:00" and not it.published_inferred


def test_conditional_get_and_304():
    calls = []

    def handler(req):
        calls.append(dict(req.headers))
        if req.url.path == "/robots.txt":
            return httpx.Response(404)
        if req.headers.get("if-none-match") == '"v1"':
            return httpx.Response(304)
        return httpx.Response(200, content=b"<rss/>", headers={"etag": '"v1"', "last-modified": "Thu, 10 Dec 2026 14:00:00 GMT"})

    cache = {}
    f = fetcher(httpx.MockTransport(handler), http_cache=cache)
    r1 = f.get("https://news.test/feed", conditional=True)
    assert r1.status == 200 and cache["https://news.test/feed"]["etag"] == '"v1"'
    r2 = f.get("https://news.test/feed", conditional=True)
    assert r2.not_modified and r2.status == 304
    assert calls[-1]["if-none-match"] == '"v1"' and calls[-1]["if-modified-since"].startswith("Thu, 10 Dec")


def test_robots_disallow_blocks_fetch():
    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(200, content=(FIXTURES / "robots_disallow.txt").read_bytes())
        raise AssertionError("must not fetch a disallowed URL")

    f = fetcher(httpx.MockTransport(handler))
    r = f.get("https://blocked.test/article")
    assert r.error == "robots-disallowed"


def test_retries_on_503_with_retry_after_and_logs():
    sleeps, n = [], {"c": 0}

    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(404)
        n["c"] += 1
        return httpx.Response(503, headers={"retry-after": "3"}) if n["c"] < 3 else httpx.Response(200, content=b"ok")

    f = Fetcher("t@example.org", transport=httpx.MockTransport(handler), sleep=sleeps.append, per_host_interval_s=0)
    r = f.get("https://flaky.test/feed")
    assert r.ok and n["c"] == 3 and sleeps.count(3.0) == 2
    assert [e.status for e in f.log if e.url.endswith("/feed")] == [503, 503, 200]


def test_max_bytes():
    def handler(req):
        if req.url.path == "/robots.txt":
            return httpx.Response(404)
        return httpx.Response(200, content=b"x" * 2000)

    r = fetcher(httpx.MockTransport(handler), max_bytes=1000).get("https://big.test/feed")
    assert r.error == "too-large"


def test_user_agent():
    seen = {}

    def handler(req):
        seen["ua"] = req.headers["user-agent"]
        return httpx.Response(404)

    fetcher(httpx.MockTransport(handler)).get("https://ua.test/x")
    assert seen["ua"] == "LyditeBot/0.1 (+https://lydite.com/about#sources)"  # contact email goes to sec.gov only
    fetcher(httpx.MockTransport(handler)).get("https://www.sec.gov/x")
    assert seen["ua"] == "LyditeBot/0.1 (+https://lydite.com/about#sources; test@example.org)"


def test_zone_less_us_dates_are_parsed_not_inferred():
    """Fierce Network writes "Dec 14, 2026 1:14pm"; it must not be dated at fetch time (old items would look new)."""
    from datetime import datetime, timezone
    from pipeline.parse import parse_feed

    rss = b"""<?xml version="1.0"?><rss version="2.0"><channel><title>Fierce</title>
    <item><title>A data center story</title><link>https://www.fierce-network.com/cloud/a</link>
    <pubDate>Dec 10, 2026 2:42pm</pubDate></item>
    <item><title>No date</title><link>https://www.fierce-network.com/cloud/b</link></item>
    </channel></rss>"""
    fetched = datetime(2026, 12, 14, 18, 0, tzinfo=timezone.utc)
    pf = parse_feed(rss, source={"id": "fierce-network", "name": "Fierce", "tier": 2}, feed={"url": "https://x/rss"}, fetched_at=fetched)
    dated, undated = pf.items
    assert not dated.published_inferred and dated.published.startswith("2026-12-10T14:42")
    assert undated.published_inferred
