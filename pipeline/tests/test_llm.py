"""AI mode (§8): mocked Claude stages, the spend cap, and the whyItMatters check. No network, no real client."""
import json
from types import SimpleNamespace

import pytest

from pipeline.common import read_json
from pipeline.llm.budget import Budget, BudgetExceeded
from pipeline.llm.stages import apply_check
from pipeline.publish import strip_meta
from pipeline.run import run
from pipeline.storycheck import check_story

from .conftest import NOW, Args, article, rss

PRICES = {"claude-haiku-5-5": {"in": 1.0, "out": 5.0}, "claude-sonnet-5-5": {"in": 3.0, "out": 15.0}}


class FakeClient:
    """messages.create → canned JSON by system prompt; usage 1000 in / 200 out."""

    def __init__(self):
        self.calls = []
        self.messages = SimpleNamespace(create=self.create)

    def create(self, model, max_tokens, system, messages):
        name = "filter" if "relevance filter" in system[0]["text"] else "writer" if "write news items" in system[0]["text"] else "checker"
        self.calls.append(name)
        body = {
            "filter": {"keep": True, "reason": "ok", "section": "money", "moneyTopic": "rates-savings", "aiTopic": None, "segments": ["banking"],
                       "aiInvolved": False, "consumerImpact": 6, "regStatus": None, "agency": None, "usRelevant": True},
            "writer": {"headline": "Banks raise savings rates", "dek": "Two big banks raised rates.",
                       "summary": "Two banks raised savings rates. The change starts Monday. Customers get it automatically.",
                       "claims": [{"text": "Rates rose", "label": "company-reported"}]},
            "checker": {"headline": "supported", "dek": "supported", "summary": ["supported", "supported", "supported"],
                        "claims": ["supported"], "whyItMatters": None, "partly_detail": None},
        }[name]
        return SimpleNamespace(content=[SimpleNamespace(text=json.dumps(body))], usage=SimpleNamespace(input_tokens=1000, output_tokens=200, cache_creation_input_tokens=0, cache_read_input_tokens=0))


def ai_repo(repo, enabled=True):
    cfg = repo.config.read_text().replace("mode: headline", "mode: ai").replace("enabled: false               # AI mode only", f"enabled: {str(enabled).lower()}  # AI mode only")
    cfg = cfg.replace("claude-haiku-5-5: { in: TODO, out: TODO }", "claude-haiku-5-5: { in: 1.0, out: 5.0 }").replace("claude-sonnet-5-5: { in: TODO, out: TODO }", "claude-sonnet-5-5: { in: 3.0, out: 15.0 }")
    repo.config.write_text(cfg)


def test_mocked_llm_run_writes_valid_queue(repo, web):
    ai_repo(repo)
    web.add("https://trade.test/feed/", rss([{"title": "Two big banks raise savings rates for customers", "link": "https://trade.test/rates",
                                             "desc": "Two large banks raised savings rates on Thursday, the second increase this quarter.", "hours_ago": 1}]))
    web.add("https://trade.test/rates", article("Two big banks raise savings rates"))
    client = FakeClient()
    res = run(Args(sources="trade"), paths=repo, transport=web.transport, now=NOW, llm_client=client, sleep=lambda s: None)
    assert res.exit_code == 0, res.report
    (q,) = read_json(repo.queue)
    s = strip_meta(q)
    assert s["classifiedBy"] == "llm" and s["summary"] and s["claims"]
    assert check_story(s, repo.schema, mode="ai", stage="queue") == []
    assert client.calls == ["filter", "writer", "checker"]
    assert q["pipeline"]["cost_usd"] > 0
    assert read_json(repo.state / "spend.json")["2026-12-10"] > 0


def test_llm_refused_while_prices_are_todo(repo, web):
    cfg = repo.config.read_text().replace("mode: headline", "mode: ai")
    repo.config.write_text(cfg)
    res = run(Args(llm=True), paths=repo, transport=web.transport, now=NOW)
    assert res.exit_code == 2 and "TODO" in res.report


def test_budget_stops_exactly_at_cap():
    b = Budget(cap_usd=0.01, prices=PRICES, spend={}, day="2026-12-10")
    usage = SimpleNamespace(input_tokens=1000, output_tokens=200)  # haiku: 0.001 + 0.001 = $0.002
    made = 0
    while True:
        try:
            b.reserve("claude-haiku-5-5", est_in=1000, max_out=200, what=f"call {made}")
        except BudgetExceeded:
            break
        b.record("claude-haiku-5-5", usage)
        made += 1
    assert made == 5 and b.spent == pytest.approx(0.01) and b.skipped == ["call 5"]


def test_why_it_matters_unhedged_unsupported_fails():
    draft = {"headline": "Lab releases model", "summary": "A lab released a model. It is faster.", "claims": [],
             "whyItMatters": "This will cut your bank fees by half."}
    verdict = {"headline": "supported", "summary": ["supported", "supported"], "claims": [], "whyItMatters": "unsupported"}
    out, why = apply_check(draft, verdict)
    assert out is None and "whyItMatters" in why
    draft["whyItMatters"] = "Cheaper models could make banking apps' assistants cheaper to run."
    out, _ = apply_check(draft, verdict)
    assert out is not None and out["whyItMatters"].startswith("Cheaper")


def test_checker_fails_on_unsupported_headline_or_too_many_cuts():
    d = {"headline": "h", "summary": "One. Two. Three.", "claims": []}
    assert apply_check(d, {"headline": "unsupported", "summary": ["supported"] * 3})[0] is None
    assert apply_check(d, {"headline": "supported", "summary": ["unsupported", "unsupported", "supported"]})[0] is None
    out, _ = apply_check(d, {"headline": "supported", "summary": ["supported", "partly", "supported"], "partly_detail": "the date"})
    assert out["partlyVerified"] == {"detail": "the date"}
