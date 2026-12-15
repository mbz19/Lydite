"""End-to-end headline-mode runs against a fake web (§11, §12, §14.1a): no API key, no anthropic import."""
import json
import os
from datetime import timedelta
import subprocess
import sys

import yaml

from pipeline.common import REPO, read_json, to_et_iso, write_json
from pipeline.publish import strip_meta
from pipeline.run import run
from pipeline.storycheck import check_story

from .conftest import NOW, Args, article, rss

AI_ONLY = ("summary", "claims", "dek", "whyItMatters", "partlyVerified")


def setup_web(web):
    cfpb = rss([
        {"title": "CFPB proposes rule to cap overdraft fees at large banks", "link": "https://www.consumerfinance.gov/about-us/newsroom/overdraft-rule/",
         "desc": "The Consumer Financial Protection Bureau proposed a rule on Thursday that would cap overdraft fees at large banks and credit unions.", "hours_ago": 3},
    ])
    trade = rss([
        {"title": "CFPB proposes rule to cap overdraft fees at large banks", "link": "https://trade.test/cfpb-overdraft?utm_source=rss",
         "desc": "The CFPB wants to cap overdraft fees.", "hours_ago": 2},
        {"title": "Fintech lender raises Series B to expand cash-flow underwriting", "link": "https://trade.test/lender-series-b",
         "desc": "The lender raised a Series B round to expand cash-flow underwriting to more states, its chief executive said on Thursday.", "hours_ago": 1},
        {"title": "Card network sues rival over checkout fees", "link": "https://www.wsj.com/articles/network-sues", "hours_ago": 1},
        {"title": "Old news about savings rates", "link": "https://trade.test/old", "hours_ago": 60},
    ])
    cnbc = rss([
        {"title": "Best cash back credit cards", "link": "https://www.cnbc.com/select/best-cash-back-cards/", "hours_ago": 1},
        {"title": "Pro: bank stocks to buy", "link": "https://www.cnbc.com/pro/bank-stocks/", "hours_ago": 1},
        {"title": "How to avoid overdraft fees on your checking account", "link": "https://www.cnbc.com/2026/12/10/avoid-overdraft-fees.html",
         "desc": "Overdraft fees cost Americans billions a year. Here are the steps that keep a checking account out of the red.", "hours_ago": 4},
    ])
    glob = rss([{"title": "FCA fines UK bank over overdraft fees", "link": "https://global.test/fca-fine", "hours_ago": 2}])
    lab = rss([{"title": "Example Lab announces frontier model release with open weights", "link": "https://lab.test/news/model",
                "desc": "Example Lab released a new frontier model today with open weights for researchers and developers.", "hours_ago": 5}])
    ai_titles = [
        "Robotics startup unveils large language model for warehouse planning",
        "University team publishes LLM benchmark for legal reasoning",
        "Chipmaker details GPU roadmap for generative AI training clusters",
        "Video app adds generative AI editing for short clips",
        "Open-weights coding assistant tops developer leaderboard",
        "Senate hearing weighs AI safety testing for frontier systems",
        "Translation service swaps in large language model across 40 languages",
    ]
    techai = rss([{"title": t, "link": f"https://tech.test/ai/llm-{i}",
                   "desc": "The company described the release in a blog post and said more details would follow later this month.", "hours_ago": 2 + i}
                  for i, t in enumerate(ai_titles)])
    bb = rss([
        {"title": "Fintech lender raises Series B to expand cash-flow underwriting", "link": "https://www.bloomberg.com/news/articles/lender", "hours_ago": 1},
        {"title": "Dollar climbs as Treasury yields rise in late trading", "link": "https://www.bloomberg.com/news/articles/dollar", "hours_ago": 1},
    ])
    for url, body in [
        ("https://www.consumerfinance.gov/feed/", cfpb), ("https://trade.test/feed/", trade), ("https://www.cnbc.com/feed.xml", cnbc),
        ("https://global.test/rss", glob), ("https://lab.test/rss.xml", lab), ("https://tech.test/ai/feed/", techai),
        ("https://feeds.bloomberg.com/markets/news.rss", bb), ("https://www.sec.gov/news/pressreleases.rss", rss([])),
        ("https://small.test/feed", rss([])),
    ]:
        web.add(url, body, headers={"etag": '"v1"', "content-type": "application/rss+xml"})
    for url, title in [
        ("https://www.consumerfinance.gov/about-us/newsroom/overdraft-rule/", "CFPB proposes rule"),
        ("https://trade.test/cfpb-overdraft", "CFPB proposes rule"), ("https://trade.test/lender-series-b", "Lender raises"),
        ("https://www.cnbc.com/2026/12/10/avoid-overdraft-fees.html", "Avoid overdraft fees"), ("https://lab.test/news/model", "Model"),
    ] + [(f"https://tech.test/ai/llm-{i}", f"LLM {i}") for i in range(7)]:
        web.add(url, article(title))

    def not_modified(req, body):
        import httpx

        if req.headers.get("if-none-match") == '"v1"':
            return httpx.Response(304)
        return httpx.Response(200, content=body.encode(), headers={"etag": '"v1"', "content-type": "application/rss+xml"})

    for url, (status, body, h) in list(web.routes.items()):
        if h.get("content-type") == "application/rss+xml":
            web.routes[url] = (status, (lambda b: (lambda req: not_modified(req, b)))(body), h)


def test_headline_run_end_to_end(repo, web, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    # Pin the Models & Labs queue cap at 5 so the fixture's models candidates exercise it, whatever config.yaml says.
    cfg = yaml.safe_load(repo.config.read_text())
    cfg["limits"]["models_queued_per_day"] = 5
    repo.config.write_text(yaml.safe_dump(cfg, sort_keys=False, allow_unicode=True))
    setup_web(web)
    res = run(Args(), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert res.exit_code == 0, res.report
    queue = read_json(repo.queue)
    heads = [q["headline"] for q in queue]
    # CFPB release wins the cluster; the trade copy is "also covered by"
    cfpb = next(q for q in queue if q["headline"].startswith("CFPB proposes"))
    assert cfpb["sourceName"] == "CFPB" and cfpb["sourceTier"] == 1 and cfpb["section"] == "regulation"
    assert cfpb["regStatus"] == "proposed" and cfpb["agency"] == "cfpb"
    assert cfpb["alsoCoveredBy"] == [{"name": "Trade Daily", "url": "https://trade.test/cfpb-overdraft"}]
    assert sum(h.startswith("CFPB proposes") for h in heads) == 1
    # gates
    assert not any("select" in q["sourceUrl"] or "/pro/" in q["sourceUrl"] or "wsj.com" in q["sourceUrl"] for q in queue)
    assert "Old news about savings rates" not in heads and "FCA fines UK bank over overdraft fees" not in heads
    # Bloomberg: discovery only, never cited; the unmatched item is dropped
    assert not any("bloomberg.com" in json.dumps(q) for q in queue)
    assert "Dollar climbs as Treasury yields rise in late trading" not in heads
    # Your Money is consumer-focused (pivot Phase 4): a B2B lender's funding round has no consumer angle → dropped
    assert "Fintech lender raises Series B to expand cash-flow underwriting" not in heads
    assert "no-consumer-angle" in res.report
    # Models & Labs cap (the old AI & Tech cap): 8 candidates exist (7 + lab), only 5 queue; aiTopic is infra-only
    ai = [q for q in queue if q["section"] == "models"]
    assert len(ai) == 5 and not any(q.get("aiTopic") for q in ai)
    assert "models-cap" in res.report
    # every entry: headline-mode shape, valid
    idx = {c["slug"] for c in read_json(repo.company_index)["companies"]}
    for q in queue:
        s = strip_meta(q)
        assert check_story(s, repo.schema, mode="headline", stage="queue", company_slugs=idx) == []
        assert s["classifiedBy"] == "rules" and not any(k in s for k in AI_ONLY)
        assert "reviewedBy" not in s and "note" not in s
        assert len(s["excerpt"].split()) <= 40 and len(s["excerpt"]) <= 320
        assert s["publishedAt"].endswith("-05:00")
    # article text never survives the run; seen/http state written
    assert not (repo.pipeline / "cache").exists()
    assert read_json(repo.state / "seen.json")["items"]
    assert read_json(repo.state / "http_cache.json")["https://trade.test/feed/"]["etag"] == '"v1"'
    # candidates.json: no excluded domain, nothing older than the window
    cands = read_json(repo.out / "candidates.json")
    assert cands and not any("wsj.com" in c["sourceUrl"] for c in cands)
    assert "## Queued" in res.report and "LLM: none (headline mode)" in res.report

    # second run: all 304s, nothing new, queue unchanged
    n = len(queue)
    res2 = run(Args(), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert "304 9" in res2.report and len(read_json(repo.queue)) == n
    assert "Items parsed 0, new 0" in res2.report


def test_dry_run_writes_only_out(repo, web):
    setup_web(web)
    res = run(Args(dry_run=True), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert res.exit_code == 0
    assert not repo.queue.exists() and not (repo.state / "seen.json").exists()
    assert (repo.out / "candidates.json").exists() and (repo.out / "report.md").exists()
    # a second dry run uses its own shadow state: mostly 304s, 0 new
    res2 = run(Args(dry_run=True), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert "new 0" in res2.report and "304 9" in res2.report


def test_queue_per_run_limit(repo, web):
    import random

    rnd = random.Random(7)
    word = lambda: "".join(rnd.choice("bcdfghklmnprstvz") + rnd.choice("aeiou") for _ in range(3)).capitalize()
    items = [{"title": f"{word()} {word()} bank {word()} checking account {word()} {word()}", "link": f"https://trade.test/s{i}",
              "desc": "The bank raised rates on savings and checking accounts for all customers this week, it said.", "hours_ago": 1 + i / 10}
             for i in range(45)]
    web.add("https://trade.test/feed/", rss(items))
    cfg = (repo.config).read_text().replace("max_candidates: 40", "max_candidates: 60")
    cfg = cfg.replace("max_candidates_per_publisher: 8", "max_candidates_per_publisher: 100")  # one feed here
    repo.config.write_text(cfg)
    res = run(Args(sources="trade"), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert len(read_json(repo.queue)) == 40 and "queue-cap 5" in res.report


def test_one_publisher_takes_at_most_its_share_of_candidates(repo, web):
    import random

    rnd = random.Random(7)
    word = lambda: "".join(rnd.choice("bcdfghklmnprstvz") + rnd.choice("aeiou") for _ in range(3)).capitalize()
    items = [{"title": f"{word()} {word()} bank {word()} checking account {word()} {word()}", "link": f"https://trade.test/s{i}",
              "desc": "The bank raised rates on savings and checking accounts for all customers this week, it said.", "hours_ago": 1 + i / 10}
             for i in range(20)]
    web.add("https://trade.test/feed/", rss(items))
    res = run(Args(sources="trade"), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert len(read_json(repo.queue)) == 8 and "candidate-cap" in res.report


def test_already_published_is_dropped(repo, web):
    setup_web(web)
    write_json(repo.stories, [{"slug": "x", "headline": "Fintech lender raises Series B to expand cash-flow underwriting",
                               "sourceUrl": "https://trade.test/lender-series-b", "publishedAt": "2026-12-09T10:00:00-05:00", "sample": False}])
    res = run(Args(), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert "already-published 2" in res.report  # trade item + the Bloomberg discovery item in its cluster
    assert not any(q["headline"].startswith("Fintech lender") for q in read_json(repo.queue))


def test_headline_mode_never_imports_anthropic(repo, web, tmp_path):
    """Run in a fresh interpreter with no key and `anthropic` made unimportable."""
    setup_web(web)
    code = f"""
import sys, builtins
from pathlib import Path
real = builtins.__import__
def guard(name, *a, **k):
    if name == "anthropic" or name.startswith("anthropic."):
        raise ImportError("anthropic must not be imported in headline mode")
    return real(name, *a, **k)
builtins.__import__ = guard
sys.path.insert(0, {str(REPO)!r})
from pipeline.tests.conftest import NOW, Args, Web
from pipeline.tests.test_run_headline import setup_web
from pipeline.common import Paths, read_json
from pipeline.run import run
web = Web(); setup_web(web)
res = run(Args(), paths=Paths(Path({str(repo.root)!r})), transport=web.transport, now=NOW, sleep=lambda s: None)
assert res.exit_code == 0, res.report
assert "anthropic" not in sys.modules
print(len(read_json(Paths(Path({str(repo.root)!r})).queue)))
"""
    env = {k: v for k, v in os.environ.items() if k != "ANTHROPIC_API_KEY"}
    r = subprocess.run([sys.executable, "-W", "ignore", "-c", code], capture_output=True, text=True, env=env, cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-2000:]
    assert int(r.stdout.strip().splitlines()[-1]) > 0


def test_llm_flag_refused_in_headline_mode(repo, web):
    res = run(Args(llm=True), paths=repo, transport=web.transport, now=NOW)
    assert res.exit_code == 2 and "headline" in res.report


def test_sources_sharing_one_sitemap_each_keep_their_paths(repo, web):
    """Yahoo's (and CNBC's) whole-site news sitemap feeds several sources, each filtered by path. The sitemap is fetched
    once, and every source keeps its own items (the shared URL ids must not all collapse into the first source)."""
    sm = "https://news.test/news-sitemap.xml"

    def src(sid, role, sections, path, hint=None):
        feed = {"url": sm, "type": "sitemap"} | ({"section_hint": hint} if hint else {})
        return {"id": sid, "name": sid, "publisher": "News Test", "tier": 2, "role": role, "access": "open", "sections": sections,
                "segments": [], "domain": "news.test", "url": "https://news.test/", "feeds": [feed], "us_filter": False,
                "status": "ok", "path_include": [path]}

    repo.sources.write_text(yaml.safe_dump({"sources": [
        src("news-pf", "consumer", ["money"], "/personal-finance/"),
        src("news-tech", "trade", ["ai-tech", "fintech"], "/technology/", "ai-tech"),
    ], "excluded": []}, sort_keys=False))
    pub = to_et_iso(NOW - timedelta(hours=1))
    pages = {
        "https://news.test/personal-finance/articles/savings-rates-1.html": "Banks raise savings rates on checking accounts for savers",
        "https://news.test/technology/articles/robotics-startup-2.html": "Robotics startup raises seed round for warehouse robots",
    }
    urls = "".join(
        f"<url><loc>{u}</loc><news:news><news:publication><news:name>News Test</news:name><news:language>en</news:language>"
        f"</news:publication><news:publication_date>{pub}</news:publication_date><news:title>{t}</news:title></news:news></url>"
        for u, t in pages.items()
    )
    web.add(sm, '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
                'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">' + urls + "</urlset>", ctype="application/xml")
    for u, t in pages.items():
        web.add(u, article(t))
    res = run(Args(), paths=repo, transport=web.transport, now=NOW, sleep=lambda s: None)
    assert res.exit_code == 0, res.report
    got = {q["headline"]: q["section"] for q in read_json(repo.queue)}
    assert got == {"Banks raise savings rates on checking accounts for savers": "money",
                   "Robotics startup raises seed round for warehouse robots": "models"}
    assert sum(1 for m, u, _ in web.requests if u == sm) == 1
