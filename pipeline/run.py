"""CLI entry: python -m pipeline.run [flags] (RSS_PIPELINE §11).

Headline mode (default): feeds → gates → dedupe → extraction/tracing → rule classification → review/queue.json.
No Claude call, no credentials. --dry-run writes only pipeline/out/ (candidates.json, report.md and its own
shadow state in out/dry-state/, so a second dry run sees its 304s without touching the real state).

AI mode: the same, then the Claude stages when llm.enabled or --llm (and not --dry-run).
"""
from __future__ import annotations

import argparse
import shutil
import sys
import uuid
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import httpx

from .classify import Classifier, CompanyIndex, site_section
from .common import (
    Paths,
    et_day,
    load_config,
    now_utc,
    parse_duration,
    parse_iso,
    read_json,
    read_yaml,
    to_et_iso,
    write_json,
)
from .dedupe import Cluster, anchors_from, cluster, match_anchor
from .extract import Extraction, Extractor
from .fetch import Fetcher
from .gates import Gates, finance_names, infra_names
from .parse import Item, normalize_title, parse_feed
from .publish import QUEUE_META, build_story, finalize_queue, strip_meta
from .rank import SECTION_WEIGHT, SOURCE_TIER_POINTS

SKIP_STATUSES = {"no-feed", "blocked", "paywalled", "excluded"}


@dataclass
class SourceStats:
    feeds: int = 0
    fetched: int = 0
    not_modified: int = 0
    errors: list[str] = field(default_factory=list)
    items: int = 0
    new: int = 0
    kept: int = 0
    dropped: Counter = field(default_factory=Counter)


@dataclass
class RunResult:
    report: str
    queued: list[dict]
    candidates: list[dict]
    exit_code: int = 0


def load_sources(paths: Paths) -> tuple[dict[str, dict], list[dict]]:
    data = read_yaml(paths.sources) or {}
    return {s["id"]: s for s in data.get("sources", [])}, data.get("excluded", [])


def excluded_rules(excluded: list[dict], paths: Paths) -> list[str]:
    rules = []
    for e in excluded:
        rules += [d for d in ([e.get("domain")] + list(e.get("domains", []))) if d]
    for d in (read_json(paths.excluded_domains, {}) or {}).get("domains", []):
        rules.append(d["domain"])
    return sorted(set(rules))


def ingestible(src: dict) -> bool:
    return src.get("ingest", True) and src.get("status", "ok") not in SKIP_STATUSES and bool(src.get("feeds"))


def publisher_of(sources: dict, source_id: str) -> str:
    """The publisher a source belongs to (several source ids can share one: Yahoo's sitemap sections). Primary
    sources such as SEC EDGAR and wire press releases count by source id, so they are capped per feed."""
    src = sources.get(source_id, {})
    return (src.get("publisher") or source_id).strip().lower()


def prelim_score(item: Item, now: datetime, window: timedelta, sources: dict | None = None) -> float:
    """Extraction order (§7): tier + keyword hits + recency + the site's section weight (lib/rank.ts), so AI
    Infrastructure candidates come before a flood of papers or whole-site feeds."""
    age_h = max(0.0, (now - parse_iso(item.published)).total_seconds() / 3600)
    recency = 40 * max(0.0, 1 - age_h / (window.total_seconds() / 3600))
    sections = (sources or {}).get(item.source_id, {}).get("sections", [])
    section = item.section_hint or ("infra" if item.filing else "papers" if sections == ["papers"] else "money")
    return SOURCE_TIER_POINTS.get(item.tier, 8) + len(item.keyword_hits) + recency + SECTION_WEIGHT.get(section, 10)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m pipeline.run", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="write only pipeline/out/ (no queue, no state)")
    ap.add_argument("--llm", action="store_true", help="AI mode only: call Claude even if llm.enabled is false")
    ap.add_argument("--sources", help="comma-separated source ids")
    ap.add_argument("--since", help="window, e.g. 36h or 2d (default: window_hours)")
    ap.add_argument("--max-candidates", type=int)
    ap.add_argument("--verify", action="store_true", help="run verify_sources.py first")
    ap.add_argument("--no-state", action="store_true", help="don't update seen.json / http_cache.json")
    args = ap.parse_args(argv)
    res = run(args)
    print(res.report)
    return res.exit_code


def run(args, *, paths: Paths | None = None, transport: httpx.BaseTransport | None = None, now: datetime | None = None, llm_client=None, sleep=None) -> RunResult:
    paths = paths or Paths()
    cfg = load_config(paths)
    mode = cfg.get("mode", "headline")
    now = now or now_utc()
    run_id = now.strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:6]
    if mode == "headline" and args.llm:
        return RunResult("✗ --llm is for AI mode. config.yaml has mode: headline (no Claude calls).", [], [], 2)
    use_llm = mode == "ai" and (cfg["llm"].get("enabled") or args.llm) and not args.dry_run
    if use_llm:
        from .llm import prices_ready  # AI mode only

        why = prices_ready(cfg)
        if why:
            return RunResult(f"✗ LLM run refused: {why}", [], [], 2)

    # State: dry runs read/write a shadow copy under out/dry-state/ so the real state stays untouched.
    dry_state = paths.out / "dry-state"
    state_dir = paths.state
    if args.dry_run and (dry_state / "seen.json").exists():
        state_dir = dry_state
    seen_doc = read_json(state_dir / "seen.json", {"items": {}}) or {"items": {}}
    seen: dict[str, str] = seen_doc.get("items", {})
    http_cache = read_json(state_dir / "http_cache.json", {}) or {}
    robots_cache = read_json(paths.out / "robots.json", {}) or {}
    spend = read_json(paths.state / "spend.json", {}) or {}

    sources, excluded = load_sources(paths)
    if args.verify:
        from .verify_sources import verify_all, render_table

        fetcher_v = Fetcher(cfg["contact_email"], robots_cache=robots_cache, transport=transport, **_http_kw(cfg, sleep))
        try:
            rows = verify_all(paths, fetcher_v, now=now)
        finally:
            fetcher_v.close()
        print(render_table(rows))
        sources, excluded = load_sources(paths)

    wanted = set(args.sources.split(",")) if args.sources else None
    active = {sid: s for sid, s in sources.items() if ingestible(s) and (wanted is None or sid in wanted)}
    window = parse_duration(args.since) if args.since else timedelta(hours=cfg["window_hours"])
    max_cand = args.max_candidates or cfg["max_candidates"]

    watch = read_yaml(paths.watchlist) or []
    ambiguous = set(cfg["keywords"].get("ambiguous_names", []))
    watch_infra = (read_yaml(paths.watchlist_infra) or []) if paths.watchlist_infra.exists() else []
    gates = Gates(cfg, sources, excluded_rules(excluded, paths), seen, finance_names(watch, cfg["keywords"]), now, window, infra_names(watch_infra))
    index_doc = read_json(paths.company_index, {"companies": []})
    index = CompanyIndex(index_doc["companies"], ambiguous)
    company_slugs = {c["slug"] for c in index_doc["companies"]}
    classifier = Classifier(cfg, index, watch_infra)

    fetcher = Fetcher(cfg["contact_email"], http_cache, robots_cache, transport=transport, **_http_kw(cfg, sleep))
    stats: dict[str, SourceStats] = defaultdict(SourceStats)
    processed: set[str] = set()
    drops: list[tuple[Item, str]] = []
    paid_flags: list[str] = []
    llm_lines: list[str] = []
    try:
        # ── Fetch + parse ───────────────────────────────────────────────────
        jobs = [(s, f) for s in active.values() for f in s["feeds"]]
        # One request per URL: sources that share a feed (CNBC's and Yahoo's whole-site news sitemaps, filtered by
        # path) all parse the same response. Separate conditional GETs could let the first update the HTTP cache
        # and the second get a 304, silently losing that source's items.
        urls = list(dict.fromkeys(f["url"] for _, f in jobs))
        with ThreadPoolExecutor(max_workers=cfg["http"]["max_concurrency"]) as pool:
            responses = dict(zip(urls, pool.map(lambda u: fetcher.get(u, conditional=True), urls)))
        results = [(s, f, responses[f["url"]]) for s, f in jobs]
        items: list[Item] = []
        for s, f, r in results:
            st = stats[s["id"]]
            st.feeds += 1
            if r.not_modified:
                st.not_modified += 1
                continue
            if not r.ok:
                st.errors.append(f"{f['url']}: {r.error or r.status}")
                continue
            st.fetched += 1
            pf = parse_feed(r.content, source=s, feed=f, fetched_at=now, resolve=fetcher.head_location)
            st.items += len(pf.items)
            items += pf.items

        # Same URL in two feeds of a run: keep the first copy whose source's path rules accept it (several sources
        # read one whole-site sitemap and each keeps only its own paths); else the first copy, which the gates drop.
        uniq: dict[str, Item] = {}
        for it in items:
            if it.id not in uniq or (not gates.path_ok(uniq[it.id]) and gates.path_ok(it)):
                uniq[it.id] = it
        survivors: list[Item] = []
        for it in uniq.values():
            st = stats[it.source_id]
            if it.id not in seen:
                st.new += 1
            reason = gates.check(it)
            if reason:
                st.dropped[reason] += 1
                drops.append((it, reason))
                if reason not in ("seen", "window"):
                    # Window drops aren't remembered: they are dropped again by date every run, and remembering them
                    # would churn thousands of sitemap and EDGAR ids through seen.json.
                    processed.add(it.id)
            else:
                survivors.append(it)

        # ── Dedupe ──────────────────────────────────────────────────────────
        thr, mintok = cfg["fuzzy_title_threshold"], cfg["fuzzy_min_tokens"]
        dedupe_cut = now - timedelta(hours=cfg["dedupe_hours"])
        survivors = [i for i in survivors if parse_iso(i.published) >= dedupe_cut or i.published_inferred]
        clusters = cluster(survivors, thr, mintok)
        stories = read_json(paths.stories, []) or []
        recent_cut = now - timedelta(days=cfg["published_lookback_days"])
        recent = [s for s in stories if not s.get("sample") and parse_iso(s["publishedAt"]) >= recent_cut]
        queue = read_json(paths.queue, []) or []
        anchors = anchors_from(recent, queue)
        live: list[Cluster] = []
        for c in clusters:
            if not c.citable:
                # Discovery-only cluster (e.g. only Bloomberg): no free source to cite → drop.
                for m in c.members:
                    stats[m.source_id].dropped["discovery-unmatched"] += 1
                    drops.append((m, "discovery-unmatched"))
                    processed.add(m.id)
                continue
            for m in c.members:
                if m.role == "discovery":
                    stats[m.source_id].dropped["discovery-matched"] += 1  # did its job: found a citable story
                    processed.add(m.id)
            a = match_anchor(c, anchors, thr, mintok)
            if a is None:
                live.append(c)
                continue
            reason = "already-published" if a.kind == "published" else "already-queued"
            for m in c.members:
                stats[m.source_id].dropped[reason] += 1
                drops.append((m, reason))
                processed.add(m.id)
            if a.kind == "queued" and not args.dry_run:
                have = {a.ref["sourceUrl"]} | {x["url"] for x in a.ref.get("alsoCoveredBy", [])}
                for m in c.citable:
                    if m.url not in have:
                        a.ref.setdefault("alsoCoveredBy", []).append({"name": _name(sources, m.source_id), "url": m.url})
                        have.add(m.url)

        # ── Candidates for extraction (§7): top max_cand by preliminary score, ≤ max_models_candidates Models & Labs ──
        # A publisher (all of its source ids, e.g. Yahoo's three sitemap sections) takes at most
        # max_candidates_per_publisher slots, so one whole-site feed can't crowd out the trade press.
        live.sort(key=lambda c: -prelim_score(c.rep, now, window, sources))
        per_pub_cap = cfg.get("max_candidates_per_publisher") or max_cand
        chosen, ai_n, deferred = [], 0, []
        per_pub: Counter[str] = Counter()
        for c in live:
            is_ai = c.rep.section_hint == "models"
            pub = publisher_of(sources, c.rep.source_id)
            if (
                len(chosen) >= max_cand
                or (is_ai and ai_n >= cfg["max_models_candidates"])
                or (pub and per_pub[pub] >= per_pub_cap)
            ):
                deferred.append(c)  # not processed: may return in a later run
                continue
            chosen.append(c)
            ai_n += is_ai
            per_pub[pub] += 1
        for c in deferred:  # dropped for this run, and marked seen like every processed item (§9)
            for m in c.members:
                stats[m.source_id].dropped["candidate-cap"] += 1
                drops.append((m, "candidate-cap"))
                processed.add(m.id)

        # ── Extraction + tracing ────────────────────────────────────────────
        extractor = Extractor(fetcher, paths.cache, sources, cfg["min_words_ungated"], [])
        with ThreadPoolExecutor(max_workers=cfg["http"]["max_concurrency"]) as pool:
            ex_results: list[Extraction] = list(pool.map(lambda c: extractor.run(c.rep), chosen))
        extracted: list[tuple[Cluster, Extraction]] = []
        for c, ex in zip(chosen, ex_results):
            rep = c.rep
            if ex.status in ("gated-paid", "trust"):
                reason = "gated-paid" if ex.status == "gated-paid" else f"trust-{ex.reason}"
                stats[rep.source_id].dropped[reason] += 1
                drops.append((rep, reason))
                processed.update(m.id for m in c.members)
                if ex.status == "gated-paid" and rep.source_id not in paid_flags:
                    paid_flags.append(rep.source_id)
                # The rest of the cluster may still be usable: promote the next member.
                rest = [m for m in c.members if m is not rep]
                if rest:
                    c2 = Cluster(rest)
                    ex2 = extractor.run(c2.rep)
                    if ex2.status not in ("gated-paid", "trust"):
                        extracted.append((c2, ex2))
                continue
            if rep.title_from_url:
                # Plain-sitemap item (broker research): its headline is the page's own title, never the URL slug.
                page_title = normalize_title(ex.title, [_name(sources, rep.source_id), sources.get(rep.source_id, {}).get("publisher", "")])
                if not page_title:
                    stats[rep.source_id].dropped["no-title"] += 1
                    drops.append((rep, "no-title"))
                    processed.update(m.id for m in c.members)
                    continue
                rep.title, rep.title_from_url = page_title, False
            extracted.append((c, ex))

        # Merge clusters that share a traced primary document, or where one's rep *is* that document.
        merged: list[tuple[Cluster, Extraction]] = []
        for c, ex in extracted:
            key = ex.traced.url if ex.traced else None
            home = next(
                (
                    (c0, e0)
                    for c0, e0 in merged
                    if key and ((e0.traced and e0.traced.url == key) or any(m.url == key for m in c0.members))
                    or (e0.traced and any(m.url == e0.traced.url for m in c.members))
                ),
                None,
            )
            if home:
                home[0].members += c.members
                if not home[1].traced and ex.traced:
                    home[1].traced, home[1].traced_from = ex.traced, ex.traced_from
            else:
                merged.append((c, ex))

        # ── Classify (headline) or Claude stages (AI) → Story ──────────────
        taken = {s["slug"] for s in stories} | {q["slug"] for q in queue}
        new_entries: list[dict] = []
        candidates: list[dict] = []
        budget = None
        if use_llm:
            from .llm import make_client
            from .llm.budget import Budget

            client = llm_client or make_client()
            budget = Budget(cfg["llm"]["daily_spend_cap_usd"], cfg["llm"]["prices_per_mtok"], spend, et_day(now))
        for c, ex in merged:
            rep = c.rep
            primary_item = ex.traced or rep
            if ex.traced and not any(m.url == ex.traced.url for m in c.members):
                # Tracing: the primary document becomes the source; the trade article is "also covered by".
                if ex.traced.id in seen:
                    for m in c.members:
                        stats[m.source_id].dropped["already-published"] += 1
                        processed.add(m.id)
                    continue
                c.members.append(primary_item)
            src = sources.get(primary_item.source_id) or {
                "id": primary_item.source_id, "name": primary_item.source_id, "tier": primary_item.tier, "role": primary_item.role, "sections": ["companies"],
            }
            also = [x for x in Cluster(c.members).also_covered_by({k: _name(sources, k) for k in sources}) if x["url"] != primary_item.url]
            if not use_llm:
                cls = classifier.classify(primary_item, src)
                if "no-consumer-angle" in cls["flags"]:
                    # Your Money is consumer-focused: B2B fintech, bank deals and crypto markets don't queue.
                    for m in c.members:
                        stats[m.source_id].dropped["no-consumer-angle"] += 1
                        drops.append((m, "no-consumer-angle"))
                        processed.add(m.id)
                    continue
                story = build_story(primary_item, src, cls, lede=ex.lede, also=also, taken_slugs=taken, excerpt_only_feed=ex.status == "gated-registration")
                flags = cls["flags"] + ([f"extract:{ex.status}"] if ex.status not in ("ok",) else [])
                cost, models = 0.0, []
            else:
                story, flags, cost, models = _ai_story(client, budget, cfg, primary_item, src, ex, also, taken, classifier, llm_lines)
                if story is None:
                    stats[rep.source_id].dropped[flags[0] if flags else "llm-drop"] += 1
                    processed.update(m.id for m in c.members)
                    continue
            entry = dict(story)
            entry[QUEUE_META] = {
                "item_ids": sorted({m.id for m in c.members}),
                "cluster_size": len(c.members),
                "cost_usd": round(cost, 6),
                "model_ids": models,
                "run_id": run_id,
                "flags": flags,
                "traced_from": ex.traced_from or None,
                "source_id": primary_item.source_id,
            }
            new_entries.append(entry)
            processed.update(m.id for m in c.members)

        # ── Models & Labs daily cap (models_queued_per_day, counting published + queued) ──
        per_day = Counter(
            et_day(s["publishedAt"]) for s in stories + queue if s.get("section") == "models" and not s.get("sample")
        )
        cap = cfg["limits"]["models_queued_per_day"]
        capped: list[dict] = []
        ai_new = sorted(
            (e for e in new_entries if e["section"] == "models"),
            key=lambda e: (-e["consumerImpact"], e["sourceTier"], e["publishedAt"]),
        )
        for e in ai_new:
            d = et_day(e["publishedAt"])
            if per_day[d] >= cap:
                capped.append(e)
            else:
                per_day[d] += 1
        for e in capped:
            stats[_sid_of(e, sources)].dropped["models-cap"] += 1
        new_entries = [e for e in new_entries if all(e is not x for x in capped)]

        kept, invalid, cut = finalize_queue(
            new_entries, limit=cfg["limits"]["queue_per_run"], schema=paths.schema, mode=mode, company_slugs=company_slugs
        )
        for e in cut:
            stats[_sid_of(e, sources)].dropped["queue-cap"] += 1
        for e, _ in invalid:
            stats[_sid_of(e, sources)].dropped["invalid"] += 1
        for e in kept:
            stats[_sid_of(e, sources)].kept += 1
        candidates = [
            {**strip_meta(e), "_score": e[QUEUE_META]["score"], "_flags": e[QUEUE_META]["flags"], "_cluster_size": e[QUEUE_META]["cluster_size"]}
            for e in kept
        ]

        # ── Write ───────────────────────────────────────────────────────────
        paths.out.mkdir(parents=True, exist_ok=True)
        write_json(paths.out / "candidates.json", candidates)
        # Every drop with its reason (titles and URLs only), for checking the gates. Not committed.
        write_json(
            paths.out / "drops.json",
            [{"reason": r, "source": i.source_id, "title": i.title, "url": i.url, "published": i.published} for i, r in drops if r not in ("seen",)],
        )
        if not args.dry_run:
            write_json(paths.queue, queue + kept)
        if not args.no_state:
            cutoff = now - timedelta(days=cfg["seen_retention_days"])
            stamp = to_et_iso(now)
            for i in processed:
                seen.setdefault(i, stamp)
            seen = {k: v for k, v in seen.items() if parse_iso(v) >= cutoff}
            target = dry_state if args.dry_run else paths.state
            write_json(target / "seen.json", {"items": dict(sorted(seen.items()))})
            write_json(target / "http_cache.json", dict(sorted(fetcher.http_cache.items())))
            if budget is not None:
                write_json(paths.state / "spend.json", budget.spend)
        report = render_report(
            run_id=run_id, mode=mode, now=now, args=args, sources=sources, active=active, stats=stats,
            clusters=len(clusters), chosen=len(chosen), extracted=extracted, kept=kept, invalid=invalid,
            paid_flags=paid_flags, fetcher=fetcher, budget=budget, llm_lines=llm_lines, queue_total=len(queue) + (0 if args.dry_run else len(kept)),
        )
        (paths.out / "report.md").write_text(report, encoding="utf-8")
        return RunResult(report, kept, candidates)
    finally:
        fetcher.close()
        write_json(paths.out / "robots.json", robots_cache)
        shutil.rmtree(paths.cache, ignore_errors=True)  # article text never outlives the run


def _http_kw(cfg: dict, sleep) -> dict:
    h = cfg["http"]
    kw = dict(timeout_s=h["timeout_s"], retries=h["retries"], per_host_interval_s=h["per_host_interval_s"], host_intervals_s=h.get("host_intervals_s"), max_bytes=h["max_bytes"], robots_ttl_hours=h["robots_ttl_hours"])
    if sleep is not None:
        kw["sleep"] = sleep
    return kw


def _name(sources: dict, sid: str) -> str:
    s = sources.get(sid, {})
    return s.get("publisher") or s.get("name") or sid


def _sid_of(entry: dict, sources: dict) -> str:
    return entry.get(QUEUE_META, {}).get("source_id") or entry["sourceName"]


def _ai_story(client, budget, cfg, item: Item, src: dict, ex: Extraction, also, taken, classifier, lines):
    """AI mode: filter → (cap happens later) → writer → checker (one retry). Returns (story|None, flags, cost, models)."""
    from .llm.budget import BudgetExceeded
    from .llm.stages import apply_check, run_checker, run_filter, run_writer
    from .publish import unique_slug
    from .classify import source_label

    models = cfg["llm"]["models"]
    before = budget.spent
    text = ex.text or item.excerpt
    excerpt_only = ex.status == "gated-registration" or not ex.text
    payload = {"id": item.id, "title": item.title, "excerpt": item.excerpt, "source": src.get("publisher") or src.get("name"), "url": item.url}
    try:
        f = run_filter(client, budget, models["filter"], payload, text)
        if not f.get("keep") or not f.get("usRelevant"):
            lines.append(f"filter drop: {item.title[:70]} ({f.get('reason', '')})")
            return None, ["llm-filter"], budget.spent - before, [models["filter"]]
        section = site_section(f.get("section") or classifier.classify(item, src)["section"])
        story = None
        for attempt in range(2):
            draft = run_writer(client, budget, models["writer"], payload, text, excerpt_only=excerpt_only, section=section)
            verdict = run_checker(client, budget, models["checker"], draft, text)
            checked, why = apply_check(draft, verdict)
            lines.append(f"check {'ok' if checked else 'fail'} (try {attempt + 1}): {item.title[:60]} — {why}")
            if checked:
                story = checked
                break
        if story is None:
            return None, ["llm-check-failed"], budget.spent - before, list(models.values())
    except BudgetExceeded as e:
        lines.append(f"budget: {e}")
        return None, ["budget-cap"], budget.spent - before, []
    from .excerpt import make_excerpt

    out = {
        "slug": unique_slug(story["headline"], item.published, taken),
        "headline": story["headline"],
        "dek": story.get("dek") or None,
        "summary": story["summary"],
        "claims": story.get("claims", []),
        "excerpt": make_excerpt(item.description_html or ex.lede, item.title),
        "classifiedBy": "llm",
        "section": section,
        "sourceLabel": source_label(item.url, src),
        "sourceName": src.get("publisher") or src.get("name"),
        "sourceUrl": item.url,
        "sourceTier": int(src.get("tier", item.tier)),
        "publishedAt": item.published,
        "topics": [t for t in [f.get("moneyTopic")] if t],
        "segments": f.get("segments", []),
        "companies": classifier.index.match(f"{item.title} {item.excerpt}"),
        "aiInvolved": bool(f.get("aiInvolved")),
        "consumerImpact": int(f.get("consumerImpact", 0)),
        "sample": False,
    }
    for k_out, k_in in (("moneyTopic", "moneyTopic"), ("regStatus", "regStatus"), ("agency", "agency")):
        if f.get(k_in):
            out[k_out] = f[k_in]
    if section == "infra" and f.get("aiTopic"):
        out["aiTopic"] = f["aiTopic"]
    if section == "models" and story.get("whyItMatters"):
        out["whyItMatters"] = story["whyItMatters"]
    if story.get("partlyVerified"):
        out["partlyVerified"] = story["partlyVerified"]
    if also:
        out["alsoCoveredBy"] = also
    out = {k: v for k, v in out.items() if v is not None}
    return out, [], budget.spent - before, list(models.values())


def render_report(*, run_id, mode, now, args, sources, active, stats, clusters, chosen, extracted, kept, invalid, paid_flags, fetcher, budget, llm_lines, queue_total) -> str:
    L = []
    kind = "dry run" if args.dry_run else "run"
    L.append(f"# Pipeline {kind} {run_id}")
    L.append("")
    L.append(f"- Mode: **{mode}**{' (no Claude calls)' if mode == 'headline' else ''} · started {to_et_iso(now)}")
    L.append(f"- Sources ingested: {len(active)} · feeds requested: {sum(s.feeds for s in stats.values())}")
    L.append("")
    L.append("## Per source")
    L.append("")
    L.append("| source | feeds | fetched | 304 | items | new | kept | dropped (by reason) | errors |")
    L.append("|---|---:|---:|---:|---:|---:|---:|---|---|")
    for sid in sorted(stats, key=lambda k: (sources.get(k, {}).get("tier", 9), k)):
        st = stats[sid]
        dr = ", ".join(f"{r} {n}" for r, n in st.dropped.most_common()) or "—"
        er = "; ".join(e[:80] for e in st.errors) or ""
        L.append(f"| {sid} | {st.feeds} | {st.fetched} | {st.not_modified} | {st.items} | {st.new} | {st.kept} | {dr} | {er} |")
    tot = Counter()
    for st in stats.values():
        tot.update(st.dropped)
    L.append("")
    L.append("## Totals")
    L.append("")
    L.append(f"- Feeds: fetched {sum(s.fetched for s in stats.values())}, 304 {sum(s.not_modified for s in stats.values())}, errors {sum(len(s.errors) for s in stats.values())}")
    L.append(f"- Items parsed {sum(s.items for s in stats.values())}, new {sum(s.new for s in stats.values())}")
    gate_order = ["window", "seen", "excluded-domain", "path-rule", "non-english", "law-firm-notice", "non-us", "no-keyword-match"]
    L.append("- Gates: " + ", ".join(f"{g} {tot.get(g, 0)}" for g in gate_order))
    L.append(f"- Clusters: {clusters} · sent to extraction: {chosen} · deferred (candidate cap): {tot.get('candidate-cap', 0)}")
    ex_status = Counter(e.status for _, e in extracted)
    traced = sum(1 for _, e in extracted if e.traced)
    L.append(
        f"- Extraction: " + ", ".join(f"{k} {v}" for k, v in sorted(ex_status.items()))
        + f" · paid-gated dropped {tot.get('gated-paid', 0)} · trust drops "
        + ", ".join(f"{k[6:]} {v}" for k, v in tot.items() if k.startswith("trust-")) + f" · traced to a primary source {traced}"
    )
    L.append(f"- Dedupe vs site: already-published {tot.get('already-published', 0)}, already-queued {tot.get('already-queued', 0)}")
    L.append(f"- Caps: models-cap {tot.get('models-cap', 0)}, queue-cap {tot.get('queue-cap', 0)} · invalid {len(invalid)}")
    if budget is not None:
        L.append(f"- LLM calls {budget.calls}, spend today ${budget.spent:.4f} (cap ${budget.cap_usd:.2f}), skipped {len(budget.skipped)}")
    else:
        L.append("- LLM: none" + (" (headline mode)" if mode == "headline" else " (dry run / disabled)"))
    if paid_flags:
        L.append(f"- ⚠ Paid gate seen on: {', '.join(paid_flags)}. Re-check with `python -m pipeline.verify_sources --sources {','.join(paid_flags)}`.")
    hosts = defaultdict(lambda: [0, 0, 0])
    for e in fetcher.log:
        h = hosts[e.host]
        h[0] += 1
        h[1] += e.bytes
        h[2] += e.ms
    L.append(f"- HTTP: {len(fetcher.log)} requests, {sum(h[1] for h in hosts.values()) / 1e6:.1f} MB across {len(hosts)} hosts")
    for line in llm_lines:
        L.append(f"  - {line}")
    L.append("")
    where = "out/candidates.json (dry run: queue untouched)" if args.dry_run else f"review/queue.json (now {queue_total} items)"
    L.append(f"## {'Would queue' if args.dry_run else 'Queued'}: {len(kept)} → {where}")
    L.append("")
    for e in kept:
        m = e[QUEUE_META]
        topic = e.get("moneyTopic") or e.get("aiTopic") or ""
        flags = f" ⚑ {', '.join(m['flags'])}" if m["flags"] else ""
        also = f" · +{len(e.get('alsoCoveredBy', []))} also" if e.get("alsoCoveredBy") else ""
        L.append(f"- **{m['score']:.0f}** · {e['section']}{'/' + topic if topic else ''} · {e['sourceName']} (T{e['sourceTier']}) · {e['publishedAt'][5:16].replace('T', ' ')} — {e['headline']}{also}{flags}")
    if invalid:
        L.append("")
        L.append("## Invalid (skipped)")
        for e, errs in invalid:
            L.append(f"- {e['headline']}: {'; '.join(errs)}")
    return "\n".join(L) + "\n"


if __name__ == "__main__":
    sys.exit(main())
