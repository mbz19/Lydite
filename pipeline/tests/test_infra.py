"""AI-infrastructure pivot, Phase 4: Lane I, the supply-chain exception to the US filter, infra topics, EDGAR filing
feeds, plain (broker research) sitemaps, the consumer-angle filter, and SEC's request rate."""
from datetime import timedelta

import httpx
import pytest
import yaml

from pipeline.classify import Classifier, CompanyIndex
from pipeline.common import REPO, Paths, load_config, read_json, read_yaml, to_et_iso
from pipeline.edgar_feeds import apply, build_feeds
from pipeline.fetch import Fetcher
from pipeline.gates import Gates, finance_names, infra_names
from pipeline.parse import Item, canonicalize, item_id, parse_feed
from pipeline.run import excluded_rules, run

from .conftest import NOW, Args, article, rss

CFG = load_config(Paths())
WATCH_INFRA = read_yaml(REPO / "pipeline" / "watchlist_infra.yaml")


def src(id, sections, **kw):
    d = {"id": id, "name": id, "publisher": id, "tier": 2, "role": "trade", "access": "open", "sections": sections,
         "segments": [], "domain": f"{id}.test", "url": f"https://{id}.test/", "feeds": [{"url": f"https://{id}.test/feed"}],
         "us_filter": False, "status": "ok"}
    d.update(kw)
    return d


SOURCES = {s["id"]: s for s in [
    src("dcd", ["infra"], us_filter=True),
    src("utility", ["infra"], strict=True),
    src("news", ["models", "money"], role="consumer"),
    src("arxiv", ["papers"], role="primary", feeds=[{"url": "https://arxiv.test/cs.AR", "topics": ["chips"]}]),
    src("doe", ["infra"], role="primary", agency="doe", domain="energy.gov"),
    src("pf", ["money"], role="trade"),
]}


def item(source_id, title, excerpt="", **kw):
    s = SOURCES[source_id]
    url = canonicalize(f"https://{s['domain']}/n/{abs(hash(title)) % 10**8}")
    return Item(id=item_id(url), source_id=source_id, tier=s["tier"], role=s["role"], title=title, url=url, excerpt=excerpt,
                published=to_et_iso(NOW - timedelta(hours=2)), published_inferred=False, feed_url=s["feeds"][0]["url"], **kw)


@pytest.fixture
def gates(repo):
    return Gates(CFG, SOURCES, excluded_rules([], repo), {}, finance_names(read_yaml(REPO / "pipeline" / "watchlist.yaml"), CFG["keywords"]),
                 NOW, timedelta(hours=36), infra_names(WATCH_INFRA))


@pytest.fixture
def clf():
    return Classifier(CFG, CompanyIndex([], set()), WATCH_INFRA)


# ── Lane I ─────────────────────────────────────────────────────────────────
def test_strong_infra_term_passes_anywhere_and_leads(gates):
    it = item("news", "Bank of America lends $2 billion for a data center campus in Ohio")
    assert gates.check(it) is None and it.section_hint == "infra" and "I" in it.lanes


def test_generic_terms_need_a_non_strict_infra_source(gates):
    assert gates.check(item("dcd", "New cooling plant opens on the campus")) is None  # non-strict infra source
    assert gates.check(item("utility", "Utility files rate case for new transmission line")) == "no-keyword-match"
    assert gates.check(item("news", "New cooling plant opens on the campus")) == "no-keyword-match"
    assert gates.check(item("utility", "Utility signs power purchase agreement with hyperscaler")) is None


def test_gpu_needs_an_ai_or_infra_context(gates):
    assert gates.check(item("news", "Best GPU for gaming this holiday season")) == "no-keyword-match"
    assert gates.check(item("news", "New GPU targets generative AI training")) is None


def test_watchlist_names_alone_and_with_a_term(gates):
    it = item("news", "CoreWeave shares jump after earnings")  # `alone: true`
    assert gates.check(it) is None and it.section_hint == "infra"
    xbox = item("news", "Microsoft unveils new Xbox controller")  # Lane C (Big Tech) from a models source, not infra
    assert gates.check(xbox) is None and xbox.section_hint == "models"
    assert gates.check(item("pf", "Microsoft unveils new Xbox controller")) == "no-keyword-match"
    assert gates.check(item("news", "Microsoft signs nuclear deal for its servers")) is None  # weak name + generic term


def test_papers_with_an_infra_angle_stay_papers(gates, clf):
    it = item("arxiv", "A wafer-scale design for HBM bandwidth in AI accelerators")
    assert gates.check(it) is None and it.section_hint is None
    out = clf.classify(it, SOURCES["arxiv"])
    assert out["section"] == "papers" and out["topics"] == ["chips"] and "aiTopic" not in out


def test_supply_chain_survives_the_us_filter(gates):
    assert gates.check(item("dcd", "Johor data center park adds 200 MW in Malaysia")) == "non-us"
    assert gates.check(item("dcd", "TSMC expands advanced packaging capacity in Taiwan")) is None
    assert gates.check(item("dcd", "Korean memory chip exports rise as HBM demand grows")) is None


# ── Topics ─────────────────────────────────────────────────────────────────
@pytest.mark.parametrize("title,topic", [
    ("Commerce tightens export controls on AI chips to China", "policy"),
    ("Neocloud signs five-year GPU cloud contract", "neoclouds"),
    ("Developer signs power purchase agreement for a data center", "power-grid"),
    ("Chipmaker ramps HBM output for accelerators", "chips"),
    ("Operator closes $3 billion financing for its data center campus", "capex-financing"),
    ("New hyperscale data center campus breaks ground", "data-centers"),
    ("Equinix opens a new hyperscale campus", "data-centers"),  # rule miss → the company's category (REIT)
])
def test_infra_topics(gates, clf, title, topic):
    it = item("dcd", title)
    assert gates.check(it) is None
    out = clf.classify(it, SOURCES["dcd"])
    assert out["section"] == "infra" and out["aiTopic"] == topic and topic in out["topics"]


def test_energy_agency_items_are_infra_policy(gates, clf):
    it = item("doe", "DOE announces sites for AI data centers on federal land")
    assert gates.check(it) is None
    out = clf.classify(it, SOURCES["doe"])
    assert out["section"] == "infra" and out["aiTopic"] == "policy" and out["agency"] == "doe"


def test_money_needs_a_consumer_angle(clf):
    assert "no-consumer-angle" in clf.classify(item("pf", "Core banking vendor signs regional bank client"), SOURCES["pf"])["flags"]
    out = clf.classify(item("pf", "Bank cuts overdraft fees on checking accounts"), SOURCES["pf"])
    assert out["section"] == "money" and "no-consumer-angle" not in out["flags"]


# ── EDGAR ──────────────────────────────────────────────────────────────────
EDGAR_ATOM = """<?xml version="1.0" encoding="ISO-8859-1" ?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Example Power Corp (0000000001)</title>
<entry><category term="8-K" label="form type"/><link href="https://www.sec.gov/Archives/edgar/data/1/000000000126000002-index.htm"/>
<summary type="html"> &lt;b&gt;Filed:&lt;/b&gt; 2026-12-10 &lt;br&gt;Item 1.01: Entry into a Material Definitive Agreement&lt;br&gt;Item 9.01: Financial Statements and Exhibits</summary>
<title>8-K  - Current report</title><updated>2026-12-10T08:05:00-05:00</updated></entry>
<entry><category term="4" label="form type"/><link href="https://www.sec.gov/Archives/edgar/data/1/000000000126000003-index.htm"/>
<title>4  - Statement of changes in beneficial ownership of securities</title><updated>2026-12-10T09:00:00-05:00</updated></entry>
<entry><category term="10-Q" label="form type"/><link href="https://www.sec.gov/Archives/edgar/data/1/000000000126000004-index.htm"/>
<title>10-Q  - Quarterly report [Sections 13 or 15(d)]</title><updated>2026-12-09T16:00:00-05:00</updated></entry>
</feed>"""
EDGAR_SRC = {"id": "sec-edgar-companies", "name": "SEC EDGAR", "publisher": "SEC EDGAR", "tier": 1, "role": "primary", "access": "open",
             "sections": ["infra"], "segments": [], "domain": "sec.gov/Archives", "url": "https://www.sec.gov/edgar/search/",
             "keyword_gate": False, "max_age_days": 120, "us_filter": False, "status": "ok", "forms": ["10-K", "10-Q", "8-K"],
             "feeds": [{"url": "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=EXPW&output=atom", "type": "edgar",
                        "company": "Example Power", "ai_topic": "power-grid"}]}


def test_edgar_atom_keeps_forms_and_writes_a_filing_headline():
    pf = parse_feed(EDGAR_ATOM.encode(), source=EDGAR_SRC, feed=EDGAR_SRC["feeds"][0], fetched_at=NOW)
    assert [i.title for i in pf.items] == [
        "Example Power files 8-K: Entry into a Material Definitive Agreement (Item 1.01)",
        "Example Power files 10-Q: Quarterly report",
    ]
    assert all(i.filing and i.excerpt == "" and i.description_html == "" for i in pf.items)
    assert pf.items[0].published.startswith("2026-12-10T08:05")


def test_edgar_feeds_from_the_watchlist():
    watch = [
        {"name": "Example Power", "category": "UTIL", "ticker": "EXPW", "sec": "edgar", "alone": True},
        {"name": "Renamed Co", "category": "CHIP", "ticker": "RNC", "cik": "0000123456", "sec": "edgar", "alone": True},
        {"name": "New Listing", "category": "NEO", "ticker": "NEWL", "sec": "pending", "alone": True},
        {"name": "Private Co", "category": "OPER", "ticker": None, "sec": "none", "alone": True},
    ]
    feeds = build_feeds(watch, CFG)
    assert [f["company"] for f in feeds] == ["Example Power", "Renamed Co"]
    assert "CIK=EXPW&" in feeds[0]["url"] and "CIK=0000123456&" in feeds[1]["url"]
    assert [f["ai_topic"] for f in feeds] == ["power-grid", "chips"]
    doc = {"sources": [{"id": "sec-edgar-companies", "feeds": [{"url": feeds[0]["url"], "ok": True, "check": "EDGAR: EXAMPLE POWER"}, {"url": "gone"}]}]}
    doc, added, removed = apply(doc, feeds, CFG["edgar"]["forms"])
    s = doc["sources"][0]
    assert added == [feeds[1]["url"]] and removed == ["gone"]
    assert s["feeds"][0]["check"] == "EDGAR: EXAMPLE POWER" and "8-K" in s["forms"]


# ── Plain sitemaps ─────────────────────────────────────────────────────────
SITEMAP = """<?xml version="1.0"?><urlset xmlns="https://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>https://broker.test/insights/north-america-data-center-trends-h2-2026</loc><lastmod>2026-12-10</lastmod></url>
<url><loc>https://broker.test/insights/office</loc><lastmod>2026-12-10</lastmod></url>
<url><loc>https://broker.test/people/jane-doe-data-center-lead</loc><lastmod>2026-12-10</lastmod></url>
<url><loc>https://broker.test/insights/no-date-data-center-page</loc></url>
</urlset>"""


def test_plain_sitemap_any_namespace_path_and_lastmod():
    s = {"id": "broker", "tier": 2, "role": "primary"}
    pf = parse_feed(SITEMAP.encode(), source=s, feed={"url": "https://broker.test/sitemap.xml", "type": "sitemap-plain", "path_include": ["/insights/"]}, fetched_at=NOW)
    assert [i.title for i in pf.items] == ["North america data center trends h2 2026"]  # 'office' is under 3 words
    assert pf.items[0].title_from_url and pf.items[0].published.startswith("2026-12-10T07:00")


def test_run_takes_the_page_title_and_never_fetches_filings(repo, web):
    broker = {"id": "broker", "name": "Broker research", "publisher": "Broker", "tier": 2, "role": "primary", "access": "open",
              "sections": ["infra"], "segments": [], "domain": "broker.test", "url": "https://broker.test/", "us_filter": False,
              "status": "ok", "strict": True,
              "feeds": [{"url": "https://broker.test/sitemap.xml", "type": "sitemap-plain", "path_include": ["/insights/"]}]}
    repo.sources.write_text(yaml.safe_dump({"sources": [broker, EDGAR_SRC], "excluded": []}, sort_keys=False))
    web.add("https://broker.test/sitemap.xml", SITEMAP, ctype="application/xml")
    web.add("https://broker.test/insights/north-america-data-center-trends-h2-2026", article("North America Data Center Trends H2 2026 | Broker"))
    web.add(EDGAR_SRC["feeds"][0]["url"], EDGAR_ATOM, ctype="application/atom+xml")
    res = run(Args(), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert res.exit_code == 0, res.report
    q = {e["headline"]: e for e in read_json(repo.queue)}
    assert "North America Data Center Trends H2 2026" in q  # the page's own title, site suffix stripped
    filing = q["Example Power files 8-K: Entry into a Material Definitive Agreement (Item 1.01)"]
    assert filing["section"] == "infra" and filing["aiTopic"] == "power-grid" and filing["excerpt"] == ""
    assert filing["sourceLabel"] == "filing" and filing["sourceTier"] == 1
    assert not any("/Archives/" in url for _, url, _ in web.requests)  # filings are never fetched


# ── HTTP ───────────────────────────────────────────────────────────────────
def test_sec_host_interval_and_relative_urls():
    waits = []
    f = Fetcher("x@example.com", transport=httpx.MockTransport(lambda r: httpx.Response(404 if r.url.path == "/robots.txt" else 200, text="ok")),
                per_host_interval_s=1.0, host_intervals_s={"sec.gov": 0.2}, sleep=waits.append)
    for _ in range(3):
        f.get("https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany")
    assert waits and max(waits) <= 0.2
    assert "x@example.com" in f.ua_contact and "x@example.com" not in f.ua
    assert f.allowed("/sitemap.xml") is False and f.get("/sitemap.xml").error == "robots-disallowed"
    f.close()


def test_sponsored_title_prefix_is_a_trust_drop():
    from pipeline.extract import trust_problem

    assert trust_problem("<html><body>plain page</body></html>", "Sponsored: Thermal boundaries in AI infrastructure") == "sponsored"
    assert trust_problem("<html><body>plain page</body></html>", "Sponsors line up for the new campus") is None


def test_contact_email_comes_from_local_file_or_env(tmp_path, monkeypatch):
    from pipeline.fetch import user_agent
    p = Paths(tmp_path)
    p.pipeline.mkdir(parents=True)
    p.config.write_text('contact_email: ""\nmode: headline\n')
    monkeypatch.delenv("LYDITE_CONTACT_EMAIL", raising=False)
    assert load_config(p)["contact_email"] == ""
    assert user_agent("") == "LyditeBot/0.1 (+https://lydite.com/about#sources)"
    (p.pipeline / "config.local.yaml").write_text('contact_email: "a@example.com"\n')
    assert load_config(p) == {"contact_email": "a@example.com", "mode": "headline"}
    monkeypatch.setenv("LYDITE_CONTACT_EMAIL", "b@example.com")
    assert load_config(p)["contact_email"] == "b@example.com"


def test_committed_config_has_no_contact_email():
    assert read_yaml(REPO / "pipeline" / "config.yaml")["contact_email"] == ""


def test_contact_email_only_sent_to_sec():
    seen = {}

    def handler(r):
        if r.url.host == "www.sec.gov" and r.url.path == "/hop":
            return httpx.Response(302, headers={"location": "https://feeds.example.com/after-redirect"})
        seen[f"{r.url.host}{r.url.path}"] = r.headers["user-agent"]
        return httpx.Response(404 if r.url.path == "/robots.txt" else 200, text="ok")

    f = Fetcher("x@example.com", transport=httpx.MockTransport(handler), sleep=lambda s: None)
    f.get("https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany")
    f.get("https://efts.sec.gov/LATEST/search-index")
    f.get("https://feeds.example.com/rss")
    f.get("https://notsec.gov/rss")
    f.get("https://www.sec.gov/hop")
    f.close()
    assert "x@example.com" in seen["www.sec.gov/cgi-bin/browse-edgar"]
    assert "x@example.com" in seen["www.sec.gov/robots.txt"]
    assert "x@example.com" in seen["efts.sec.gov/LATEST/search-index"]
    assert seen["feeds.example.com/rss"] == "LyditeBot/0.1 (+https://lydite.com/about#sources)"
    assert seen["notsec.gov/rss"] == "LyditeBot/0.1 (+https://lydite.com/about#sources)"
    assert "x@example.com" not in seen["feeds.example.com/after-redirect"]


def test_watchlist_agrees_with_the_directory():
    """Phase 5: the Directory (companies.infra.json) holds the checked facts; the pipeline watchlist must not drift."""
    import json
    directory = json.loads((REPO / "content" / "data" / "companies.infra.json").read_text())
    by_cik = {int(c["cik"]): c for c in directory if c.get("cik")}
    by_ticker = {c["ticker"]: c for c in directory if c.get("ticker")}
    for w in read_yaml(REPO / "pipeline" / "watchlist_infra.yaml"):
        assert w["sec"] in ("edgar", "none"), f'{w["name"]}: sec {w["sec"]}'
        if w["sec"] != "edgar":
            continue
        rec = by_cik.get(w["cik"]) if w.get("cik") else by_ticker.get(w["ticker"])
        assert rec, f'{w["name"]}: no Directory record with its cik/ticker'
        names = {rec["name"].lower(), *(n.lower() for n in rec.get("formerNames", []))}
        assert w["name"].lower() in names or rec["name"].lower().startswith(w["name"].lower().split()[0]), (w["name"], rec["name"])
        if w.get("ticker") and rec.get("ticker"):
            assert w["ticker"] == rec["ticker"], (w["name"], w["ticker"], rec["ticker"])


def test_law_firm_lawsuit_notices_are_dropped_and_news_is_not():
    from pipeline.gates import LAW_FIRM_RX

    ads = [
        "SMR Investors Have Opportunity to Lead NuScale Power Corporation Securities Fraud Lawsuit with SBS Law",
        "Intel Corporation Sued for Securities Law Violations - Contact the DJS Law Group to Discuss Your Rights - INTC",
        "CoreWeave Class Action Lawsuit Filed: Investors With Losses Should Contact the Firm",
        "ROSEN, A TOP RANKED LAW FIRM, Encourages Oklo Inc. Investors to Secure Counsel",
        "Shareholder Alert: Pomerantz Law Firm Investigates Claims On Behalf of Investors of Vertiv",
    ]
    news = [
        "SEC charges crypto lender with securities fraud",
        "Applied Digital sues rival Nscale's CRO over alleged trade secret theft",
        "FTC sues to block the Synopsys deal",
        "CoreWeave Closes $4.3 Billion Investment-Grade Financing Facility",
        "Investors pour money into AI data centers",
    ]
    assert all(LAW_FIRM_RX.search(t) for t in ads), [t for t in ads if not LAW_FIRM_RX.search(t)]
    assert not any(LAW_FIRM_RX.search(t) for t in news), [t for t in news if LAW_FIRM_RX.search(t)]


def test_publisher_cap_groups_source_ids_by_publisher():
    from pipeline.run import publisher_of

    sources = {"yahoo-finance-pf": {"publisher": "Yahoo Finance"}, "yahoo-finance-tech": {"publisher": "Yahoo Finance"}}
    assert publisher_of(sources, "yahoo-finance-pf") == publisher_of(sources, "yahoo-finance-tech") == "yahoo finance"
    assert publisher_of(sources, "unknown-feed") == "unknown-feed"
    assert yaml.safe_load((REPO / "pipeline" / "config.yaml").read_text())["max_candidates_per_publisher"] == 8
