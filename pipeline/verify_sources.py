"""Feed discovery and verification (RSS_PIPELINE §2). Usage: python -m pipeline.verify_sources [--sources a,b] [--dry-run]

For each source: robots.txt → listed feeds, else discovery (<link rel="alternate"> on the section page, then common
paths, then a news sitemap) → validation (HTTP 200, parses without real bozo errors, ≥ 1 item in the last 30 days,
every item has a link) → paywall re-check on 2 recent articles. Writes status/feeds/last_verified/notes back into
sources.yaml (a source whose articles are both behind a paid wall moves to `excluded`) and prints a table.
Never bypasses robots.txt or a paywall.
"""
from __future__ import annotations

import argparse
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from urllib.parse import urljoin, urlsplit

import yaml

from .common import Paths, host_of, load_config, now_utc, parse_iso, read_json, read_yaml, to_et_iso, write_json
from .excerpt import count_words
from .extract import _extract, detect_gate
from .fetch import Fetcher
from .parse import is_minor_bozo, parse_feed

COMMON_PATHS = ["feed/", "rss/", "rss.xml", "feed.xml", "atom.xml", "index.xml", "feeds/news/", "rss/news/"]
SITEMAP_PATHS = ["/news-sitemap.xml", "/sitemap_news.xml", "/sitemap-news.xml", "/news_sitemap.xml"]
HEADER = """# Lydite source registry (BUILD_PROMPT §9a, RSS_PIPELINE §2). verify_sources.py rewrites status, feeds,
# last_verified, items_7d, verify_notes and each feed's ok/check; edit names, tiers, roles, sections, path rules and `ingest` by hand.
# ingest: false = verified but not ingested as news (deal discovery, newsletters, reference; see notes).
# Free sources only: a source that adds a paid wall moves to `excluded` automatically and is flagged in the table.
"""


@dataclass
class Row:
    id: str
    name: str
    tier: int
    feeds_found: int = 0
    status: str = ""
    items_7d: int = 0
    notes: list[str] = field(default_factory=list)
    feeds: list[dict] = field(default_factory=list)
    recent_links: list[str] = field(default_factory=list)
    feed_results: dict = field(default_factory=dict)  # url → (ok, note)


def validate_feed(f: Fetcher, src: dict, feed: dict, now: datetime) -> tuple[bool, str, int, list[str]]:
    """(ok, note, items in the last 7 days, recent article links)."""
    if not f.allowed(feed["url"]):
        return False, "robots-disallowed", 0, []
    r = f.get(feed["url"])
    if "<title>Just a moment...</title>" in r.text[:3000] or (r.status in (403, 503) and "challenge" in r.text[:3000].lower()):
        return False, "bot challenge (no bypass)", 0, []
    if not r.ok:
        return False, f"HTTP {r.status or r.error}", 0, []
    pf = parse_feed(r.content, source=src, feed=feed, fetched_at=now)
    if not pf.is_feed:
        return False, "not a feed", 0, []
    if pf.bozo and not pf.items:
        return False, f"bozo: {pf.bozo_error[:60]}", 0, []
    dated = [i for i in pf.items if not i.published_inferred]
    # EDGAR feeds: a company can go a quarter between kept forms; others must have something in 30 days.
    max_age = int(feed.get("max_age_days") or src.get("max_age_days") or 30)
    recent30 = [i for i in dated if now - parse_iso(i.published) <= timedelta(days=max_age)]
    edgar_note = f"EDGAR: {pf.title}" if feed.get("type") == "edgar" and pf.title else ""
    if feed.get("type") == "edgar" and not pf.title:
        return False, "EDGAR: ticker not found (needs a CIK)", 0, []
    if not recent30 and not (pf.items and not dated):
        return False, f"no item in {max_age} days ({len(pf.items)} items)" + (f"; {edgar_note}" if edgar_note else ""), 0, []
    if not pf.items:
        return False, "empty", 0, []
    n7 = sum(1 for i in dated if now - parse_iso(i.published) <= timedelta(days=7))
    note = "; ".join(x for x in ("minor bozo" if pf.bozo else "", edgar_note) if x)
    if dated and n7 == 0:
        newest = max(i.published for i in dated)[:10]
        note = (note + f"; stale: newest item {newest}").strip("; ")
    if not dated:
        note = (note + "; undated items").strip("; ")
    links = [i.url for i in sorted(pf.items, key=lambda i: i.published, reverse=True)][:4]
    return True, note, n7, links


def discover(f: Fetcher, page_url: str) -> list[dict]:
    """Feed candidates from a section page: <link rel=alternate> first, then common paths, then news sitemaps."""
    out: list[dict] = []
    if page_url and f.allowed(page_url):
        r = f.get(page_url)
        if r.ok:
            for tag in re.findall(r"<link\b[^>]*>", r.text[:300_000], re.I):
                if re.search(r"rel=[\"']?alternate", tag, re.I) and re.search(r"application/(?:rss|atom)\+xml", tag, re.I):
                    m = re.search(r"href=[\"']([^\"']+)", tag, re.I)
                    if m:
                        out.append({"url": urljoin(r.final_url or page_url, m.group(1).replace("&amp;", "&"))})
    base = page_url if page_url.endswith("/") else page_url + "/"
    root = f"{urlsplit(page_url).scheme}://{urlsplit(page_url).netloc}/"
    for b in dict.fromkeys([base, root]):
        out += [{"url": urljoin(b, p)} for p in COMMON_PATHS]
    # News sitemaps the site itself lists in robots.txt, then the usual names.
    f.allowed(root)  # loads robots.txt into the cache
    robots_text = (f.robots_cache.get(root.rstrip("/"), {}) or {}).get("text", "")
    listed = [urljoin(root, m.strip()) for m in re.findall(r"(?im)^\s*sitemap:\s*(\S+)", robots_text) if "news" in m.lower()]
    out += [{"url": u, "type": "sitemap"} for u in listed]
    out += [{"url": urljoin(root, p), "type": "sitemap"} for p in SITEMAP_PATHS]
    seen, uniq = set(), []
    for c in out:
        if c["url"] not in seen:
            seen.add(c["url"])
            uniq.append(c)
    return uniq


def paywall_check(f: Fetcher, links: list[str], src: dict, min_words: int) -> tuple[str | None, str]:
    """'paywalled' when both sampled articles are behind a paid wall; 'free-registration' when gated for free."""
    verdicts = []
    for url in links[:2]:
        r = f.get(url)
        if not r.ok:
            continue
        text, _, _ = _extract(r.text, url)
        verdicts.append(detect_gate(r.text, count_words(text), min_words, src.get("access", "open")))
    if len(verdicts) == 2 and all(v == "paid" for v in verdicts):
        return "paywalled", "both sampled articles behind a paid wall"
    if verdicts and all(v == "registration" for v in verdicts):
        return "free-registration", "free registration gate"
    return None, f"{len(verdicts)} articles checked, open"


def verify_source(f: Fetcher, src: dict, now: datetime, min_words: int) -> Row:
    row = Row(src["id"], src.get("name", src["id"]), int(src.get("tier", 3)))
    if src.get("role") == "reference":
        row.status = "reference"
        row.notes.append("reference only: never ingested")
        return row
    homepage = src.get("url") or ""
    if homepage and not f.allowed(homepage) and all(not f.allowed(x["url"]) for x in src.get("feeds", [])):
        row.status = "blocked"
        row.notes.append("robots.txt disallows LyditeBot")
        return row
    good: list[dict] = []
    tried_notes: list[str] = []
    for feed in src.get("feeds", []):
        ok, note, n7, links = validate_feed(f, src, feed, now)
        row.feed_results[feed["url"]] = (ok, note)
        if ok:
            good.append(feed)
            row.items_7d += n7
            row.recent_links += links
            if note:
                tried_notes.append(f"{feed['url']}: {note}")
        else:
            tried_notes.append(f"{feed['url']}: {note}")
    if not good and homepage:
        for cand in discover(f, homepage):
            ok, note, n7, links = validate_feed(f, src, cand, now)
            if ok:
                row.feed_results[cand["url"]] = (ok, note)
                good.append(cand)
                row.items_7d += n7
                row.recent_links += links
                tried_notes.append(f"discovered {cand['url']}")
                break
    row.feeds = good
    row.feeds_found = len(good)
    if not good:
        blocked = [n for n in tried_notes if "robots-disallowed" in n or "bot challenge" in n]
        row.status = "blocked" if blocked and len(blocked) == len([n for n in tried_notes if "discovered" not in n]) else "no-feed"
        row.notes += tried_notes[-3:] or ["no feed or news sitemap found"]
        return row
    if src.get("role") == "discovery":
        verdict, note = None, "discovery only: never linked, paywall not checked"
    else:
        verdict, note = paywall_check(f, row.recent_links, src, min_words)
    row.notes.append(note)
    row.notes += [n for n in tried_notes if "discovered" in n or "minor" in n or "undated" in n or "stale" in n]
    failed = [n for n in tried_notes if "discovered" not in n and ": " in n and "minor" not in n and "undated" not in n and "stale" not in n]
    row.notes += failed[:2]
    row.status = "paywalled" if verdict == "paywalled" else "ok"
    if verdict == "free-registration":
        row.notes.append("access: free-registration")
    return row


def verify_all(paths: Paths, fetcher: Fetcher, *, now: datetime | None = None, only: set[str] | None = None, write: bool = True) -> list[Row]:
    now = now or now_utc()
    cfg = load_config(paths)
    doc = read_yaml(paths.sources) or {}
    sources = doc.get("sources", [])
    todo = [s for s in sources if only is None or s["id"] in only]
    with ThreadPoolExecutor(max_workers=cfg["http"]["max_concurrency"]) as pool:
        rows = list(pool.map(lambda s: verify_source(fetcher, s, now, cfg["min_words_ungated"]), todo))
    by_id = {r.id: r for r in rows}
    today = to_et_iso(now)[:10]
    kept, excluded = [], list(doc.get("excluded", []))
    for s in sources:
        r = by_id.get(s["id"])
        if r is None:
            kept.append(s)
            continue
        if r.status == "reference":
            s["status"] = "reference"
        else:
            s["status"] = r.status
            # Keep every listed feed (a feed that fails once isn't dropped), annotate it, and add discovered ones.
            feeds = list(s.get("feeds", []))
            listed = {fd["url"] for fd in feeds}
            feeds += [fd for fd in r.feeds if fd["url"] not in listed]
            for fd in feeds:
                ok, note = r.feed_results.get(fd["url"], (None, "not checked"))
                fd["ok"] = ok
                if note:
                    fd["check"] = note
                else:
                    fd.pop("check", None)
            s["feeds"] = feeds
        s["last_verified"] = today
        s["items_7d"] = r.items_7d
        s["verify_notes"] = "; ".join(dict.fromkeys([n for n in r.notes if n]))[:400]
        if "access: free-registration" in r.notes:
            s["access"] = "free-registration"
        if r.status == "paywalled":
            excluded.append({"name": s.get("name"), "domain": s.get("domain") or host_of(s.get("url", "")), "reason": f"paywalled (verify_sources {today})", "flag": "moved automatically: tell Merik"})
            continue
        kept.append(s)
    if write:
        doc["sources"], doc["excluded"] = kept, excluded
        paths.sources.write_text(HEADER + yaml.safe_dump(doc, sort_keys=False, allow_unicode=True, width=120), encoding="utf-8")
    return rows


def render_table(rows: list[Row]) -> str:
    L = ["", "| source | tier | feeds found | status | items (7d) | notes |", "|---|---:|---:|---|---:|---|"]
    for r in sorted(rows, key=lambda r: (r.status != "ok", r.tier, r.id)):
        flag = " ⚠" if r.status == "paywalled" else ""
        L.append(f"| {r.id} | {r.tier} | {r.feeds_found} | {r.status}{flag} | {r.items_7d} | {'; '.join(r.notes)[:140]} |")
    counted = [r for r in rows if r.status not in ("reference", "paywalled")]  # paywalled moved to excluded
    ok = sum(1 for r in counted if r.status == "ok")
    L.append("")
    L.append(f"**{ok}/{len(counted)} non-excluded sources ok ({(100 * ok / len(counted)) if counted else 0:.0f}%).** Reference sources aren't counted.")
    return "\n".join(L)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m pipeline.verify_sources", description=__doc__)
    ap.add_argument("--sources", help="comma-separated source ids")
    ap.add_argument("--dry-run", action="store_true", help="print the table without rewriting sources.yaml")
    args = ap.parse_args(argv)
    paths = Paths()
    cfg = load_config(paths)
    robots = read_json(paths.out / "robots.json", {}) or {}
    h = cfg["http"]
    f = Fetcher(cfg["contact_email"], robots_cache=robots, timeout_s=h["timeout_s"], retries=h["retries"], per_host_interval_s=h["per_host_interval_s"], host_intervals_s=h.get("host_intervals_s"), max_bytes=h["max_bytes"], robots_ttl_hours=h["robots_ttl_hours"])
    try:
        rows = verify_all(paths, f, only=set(args.sources.split(",")) if args.sources else None, write=not args.dry_run)
    finally:
        f.close()
        write_json(paths.out / "robots.json", robots)
    print(render_table(rows))
    return 0


if __name__ == "__main__":
    sys.exit(main())
