"""§7 extraction: gate detection, trust checks, primary-link tracing."""
from datetime import timedelta

from pipeline.extract import Extractor, detect_gate, trust_problem
from pipeline.fetch import Fetcher
from pipeline.parse import Item, item_id
from pipeline.common import to_et_iso

from .conftest import FIXTURES, NOW, TEST_SOURCES

SOURCES = {s["id"]: s for s in TEST_SOURCES["sources"]}


def mk(source_id, url, title):
    s = SOURCES[source_id]
    return Item(id=item_id(url), source_id=source_id, tier=s["tier"], role=s["role"], title=title, url=url, excerpt="",
                published=to_et_iso(NOW - timedelta(hours=2)), published_inferred=False, feed_url=s["feeds"][0]["url"])


def extractor(web, tmp_path):
    f = Fetcher("t@example.org", transport=web.transport, sleep=lambda s: None)
    return Extractor(f, tmp_path / "cache", SOURCES, 350, [])


def test_paid_gate_detected(web, tmp_path):
    web.add("https://trade.test/paid", (FIXTURES / "gated_paid.html").read_text())
    ex = extractor(web, tmp_path).run(mk("trade", "https://trade.test/paid", "Big bank cuts card fees"))
    assert ex.status == "gated-paid"


def test_free_registration_gate_keeps_feed_excerpt_only(web, tmp_path):
    web.add("https://trade.test/reg", (FIXTURES / "gated_registration.html").read_text())
    ex = extractor(web, tmp_path).run(mk("trade", "https://trade.test/reg", "Payments firm adds wallet"))
    assert ex.status == "gated-registration" and ex.lede == ""


def test_contributor_page_drops(web, tmp_path):
    web.add("https://small.test/sites/x", (FIXTURES / "contributor.html").read_text())
    ex = extractor(web, tmp_path).run(mk("small", "https://small.test/sites/x", "Why you need a new credit card"))
    assert ex.status == "trust" and ex.reason == "contributor"


def test_sponsored_ad_banner_is_not_a_sponsored_article():
    html = (FIXTURES / "sponsored_ad.html").read_text()
    assert trust_problem(html, "Credit union picks new digital banking vendor") is None
    assert trust_problem('<h1>Ten tips</h1><span class="label">Sponsored Content</span>', "Ten tips") == "sponsored"
    assert trust_problem('<script>{"isSponsored": true}</script><h1>x</h1>', "x") == "sponsored"


def test_affiliate_review_drops():
    html = "<h1>Best credit cards of 2026</h1><p>Advertiser disclosure: we may receive compensation.</p>"
    assert trust_problem(html, "Best credit cards of 2026") == "affiliate-review"


def test_long_article_is_never_gated():
    assert detect_gate("subscribe to continue", 900, 350, "open") is None


def test_tracing_switches_source_to_sec(web, tmp_path):
    web.add("https://trade.test/sec-acme", (FIXTURES / "trade_sec.html").read_text())
    web.add("https://www.sec.gov/newsroom/press-releases/2026-140", (FIXTURES / "sec_release.html").read_text())
    ex = extractor(web, tmp_path).run(mk("trade", "https://trade.test/sec-acme", "SEC charges Acme Savings over misleading fee claims"))
    assert ex.status == "ok"
    assert ex.primary_links == ["https://www.sec.gov/newsroom/press-releases/2026-140"]
    t = ex.traced
    assert t is not None and t.source_id == "sec-press" and t.tier == 1
    assert t.title == "SEC Charges Acme Savings for Misleading Investors About Fees"
    assert t.url == "https://www.sec.gov/newsroom/press-releases/2026-140"
    assert ex.traced_from == "https://trade.test/sec-acme"
    assert (tmp_path / "cache").exists()  # article text lives in cache/ during the run (run.py deletes it)


def test_paywall_words_inside_scripts_are_not_a_gate():
    html = '<html><script>var cfg={"tier":"subscriber-only"};</script><script src="https://cdn.tinypass.com/x.js"></script><h1>Video</h1><p>Short video page.</p></html>'
    assert detect_gate(html, 20, 350, "open") is None


def test_lede_skips_the_on_page_headline(web, tmp_path):
    # A sitemap source has no feed description, so the excerpt comes from the lede. The page's <h1> (often a longer
    # headline than the sitemap's, with no period) must not be glued to the first paragraph. Invented text.
    para = (
        "The Example Agency said on Friday that it had paused data links with several state benefit systems while it "
        "reviews a series of attacks on those systems earlier this month. "
    )
    html = (
        "<html><head><title>Example Agency pauses some state data links amid attacks</title></head><body><article>"
        "<h1>Example Agency pauses some of its computer data links with states amid a wave of attacks</h1>"
        f"<p>{para}</p>" + "".join(f"<p>{para}</p>" for _ in range(6)) + "<h2>What comes next</h2>"
        f"<p>{para}</p></article></body></html>"
    )
    web.add("https://trade.test/agency", html)
    ex = extractor(web, tmp_path).run(mk("trade", "https://trade.test/agency", "Example Agency pauses some state data links"))
    assert ex.status == "ok"
    assert ex.lede.startswith("The Example Agency said on Friday")
    assert "wave of attacks" not in ex.lede
    assert "wave of attacks" in ex.text  # the full text (word counts, gates) still has it
