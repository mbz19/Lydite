"""§5 gates (every drop_reason), §6 dedupe, §8h classification."""
from datetime import timedelta

import pytest

from pipeline.classify import Classifier, CompanyIndex, source_label
from pipeline.common import REPO, load_config, read_json, read_yaml, to_et_iso, Paths
from pipeline.dedupe import cluster, titles_match
from pipeline.gates import Gates, finance_names, looks_non_english, watchlist_names
from pipeline.parse import Item, canonicalize, item_id
from pipeline.run import excluded_rules

from .conftest import NOW, TEST_SOURCES

CFG = load_config(Paths())
SOURCES = {s["id"]: s for s in TEST_SOURCES["sources"]}


def item(source_id="trade", title="Bank raises overdraft fees for checking accounts", url=None, hours_ago=2, excerpt="", **kw):
    s = SOURCES[source_id]
    url = canonicalize(url or f"https://{s['domain']}/news/{abs(hash(title)) % 10**8}")
    return Item(id=item_id(url), source_id=source_id, tier=s["tier"], role=s["role"], title=title, url=url, excerpt=excerpt,
                published=to_et_iso(NOW - timedelta(hours=hours_ago)), published_inferred=False,
                feed_url=s["feeds"][0]["url"], section_hint=s["feeds"][0].get("section_hint"), **kw)


@pytest.fixture
def gates(repo):
    return Gates(CFG, SOURCES, excluded_rules(TEST_SOURCES["excluded"], repo), {"seen-id": "2026-12-09T00:00:00-05:00"},
                 finance_names(read_yaml(REPO / "pipeline" / "watchlist.yaml"), CFG["keywords"]), NOW, timedelta(hours=36))


def test_window_and_future(gates):
    assert gates.check(item(hours_ago=40)) == "window"
    assert gates.check(item(hours_ago=-3)) == "window"  # dated in the future
    assert gates.check(item(hours_ago=2)) is None


def test_seen(gates):
    it = item()
    it.id = "seen-id"
    assert gates.check(it) == "seen"


def test_excluded_domain(gates):
    assert gates.check(item(url="https://www.wsj.com/finance/banks-fees")) == "excluded-domain"
    assert gates.check(item(url="https://www.bankrate.com/banking/savings/rates")) == "excluded-domain"  # excluded-domains.json
    assert gates.check(item("cnbc-pf", url="https://www.cnbc.com/select/best-credit-cards/")) == "excluded-domain"


def test_path_rule_cnbc_pro(gates):
    assert gates.check(item("cnbc-pf", url="https://www.cnbc.com/pro/bank-fees-guide/")) == "path-rule"
    assert gates.check(item("cnbc-pf", url="https://www.cnbc.com/2026/12/10/bank-fees.html")) is None


def test_us_filter(gates):
    assert gates.check(item("global", title="FCA fines UK bank over overdraft fees")) == "non-us"
    assert gates.check(item("global", title="UK fintech opens US bank charter bid")) is None  # has a US term
    assert gates.check(item("trade", title="FCA fines UK bank over overdraft fees")) is None  # trade source has no us_filter


def test_language(gates):
    assert gates.check(item(title="El banco anuncia nuevas tarifas para cuentas de ahorro")) == "non-english"
    assert looks_non_english("隨著後量子風險成為迫在眉睫的挑戰")
    assert not looks_non_english("Banco de la Nación and Visa expand partnership in Peru")


def test_keyword_lanes(gates):
    assert gates.check(item(title="City council approves new park")) == "no-keyword-match"
    # Lane C only, from a source with models (the registry may still say ai-tech) → section_hint models
    it = item("lab", title="Example Lab announces frontier model release with open-weights")
    assert gates.check(it) is None and it.section_hint == "models" and it.ai_hint is False
    # AI item about a bank's chatbot: Lane A + B → not models
    it = item("techai", title="Big bank rolls out AI chatbot for checking account customers")
    assert gates.check(it) is None and it.section_hint is None and it.ai_hint is True
    # Lane C from a source without ai-tech doesn't pass
    assert gates.check(item("trade", title="Lab ships frontier model release")) == "no-keyword-match"
    # primary money/regulation source passes without keywords
    assert gates.check(item("cfpb", title="Director delivers remarks at conference")) is None


def test_strict_source_needs_a_specific_term(gates):
    SOURCES["small"]["strict"] = True
    try:
        assert gates.check(item("small", title="Pump maker completes acquisition of rival")) == "no-keyword-match"
        assert gates.check(item("small", title="Lender cuts mortgage rates for first-time buyers")) is None
    finally:
        SOURCES["small"].pop("strict")


def test_dedupe_three_tiers():
    t = "Acme Bank agrees to pay $20 million over overdraft fee practices, regulator says"
    a = item("small", title=t, hours_ago=1)
    b = item("trade", title="Acme Bank agrees to pay $20 million over overdraft fee practices", hours_ago=2)
    c = item("cfpb", title="Acme Bank agrees to pay $20 million over overdraft fee practices, CFPB says", hours_ago=3)
    other = item("trade", title="Payments startup launches wallet for gig workers")
    cs = cluster([a, b, c, other], 88, 4)
    assert len(cs) == 2
    big = next(x for x in cs if len(x.members) == 3)
    assert big.rep is c  # tier 1 wins
    also = big.also_covered_by({"trade": "Trade Daily", "small": "Small Fintech Blog"})
    assert [x["name"] for x in also] == ["Trade Daily", "Small Fintech Blog"]


def test_dedupe_discovery_never_cited():
    t = "Acme Bank agrees to pay $20 million over overdraft fee practices"
    bb = item("bloomberg-discovery", title=t, url="https://www.bloomberg.com/news/articles/acme")
    tr = item("trade", title=t)
    (c,) = cluster([bb, tr], 88, 4)
    assert c.rep is tr and c.also_covered_by({}) == []
    (solo,) = cluster([item("bloomberg-discovery", title="Dollar climbs as bond yields rise sharply", url="https://www.bloomberg.com/x")], 88, 4)
    assert solo.citable == []


def test_short_titles_need_exact_match():
    assert not titles_match("Fed holds", "Fed holds rates steady as inflation cools", 88, 4)
    assert titles_match("Fed holds rates", "fed holds rates", 88, 4)


# ── classification ─────────────────────────────────────────────────────────
@pytest.fixture
def clf():
    idx = read_json(REPO / "pipeline" / "schema" / "companies.index.json")
    return Classifier(CFG, CompanyIndex(idx["companies"], set(CFG["keywords"]["ambiguous_names"])))


@pytest.mark.parametrize("title,topic", [
    ("Card issuers raise APR on new accounts", "credit-cards"),
    ("What a FICO change means for your credit score", "credit-scores"),
    ("Mortgage refinance demand jumps", "loans-mortgages"),
    ("FAFSA opens with fixes for student loan borrowers", "student-loans"),
    ("IRS opens free tax filing pilot", "taxes"),
    ("401(k) catch-up limits rise next year", "retirement"),
    ("Phishing texts impersonate toll agencies", "scams-fraud"),
    ("High-yield savings rates slip after Fed cut", "rates-savings"),
])
def test_money_topics(clf, title, topic):
    assert clf.money_topic(title) == topic


@pytest.mark.parametrize("title,status", [
    ("CFPB issues proposed rule on overdraft", "proposed"),
    ("Agency seeks request for comment on data access", "proposed"),
    ("Agency adopts final rule on open banking", "final-rule"),
    ("New guidance on BNPL disclosures", "guidance"),
    ("Consumer advisory: watch for fake debt collectors", "guidance"),
    ("Bank reaches settlement over junk fees", "enforcement"),
    ("Consent order issued against servicer", "enforcement"),
    ("Regulator charges lender with deceptive ads", "enforcement"),
    ("Director's remarks at the fintech summit", "speech"),
    ("Testimony before the Senate Banking Committee", "speech"),
])
def test_reg_status(clf, title, status):
    assert clf.reg_status(title) == status


@pytest.mark.parametrize("url,agency", [
    ("https://www.consumerfinance.gov/a", "cfpb"), ("https://www.sec.gov/a", "sec"), ("https://www.federalreserve.gov/a", "fed"),
    ("https://www.occ.gov/a", "occ"), ("https://www.fdic.gov/a", "fdic"), ("https://www.ftc.gov/a", "ftc"),
    ("https://consumer.ftc.gov/a", "ftc"), ("https://www.finra.org/a", "finra"), ("https://www.irs.gov/a", "irs"),
])
def test_agency_by_domain(clf, url, agency):
    from pipeline.classify import agency_for

    assert agency_for(url, {})[0] == agency


def test_state_agency_from_source(clf):
    it = item("trade", title="State regulator fines payday lender")
    out = clf.classify(it, {**SOURCES["trade"], "agency": "state", "agency_name": "NY DFS", "sections": ["regulation"]})
    assert out["agency"] == "state" and out["agencyName"] == "NY DFS"


def test_regulation_item_without_status_is_flagged(clf):
    out = clf.classify(item("cfpb", title="Director meets with community banks", url="https://www.consumerfinance.gov/x"), SOURCES["cfpb"])
    assert out["section"] == "regulation" and "regStatus" not in out and "needs-regStatus" in out["flags"]


def test_consumer_source_deal_goes_to_money(clf):
    # Fintech folded into Your Money (AI-infrastructure pivot, 2026-12-14): a source tagged fintech still writes money.
    assert clf.classify(item("cnbc-pf", title="Neobank raises Series C to expand savings accounts"), SOURCES["cnbc-pf"])["section"] == "money"
    assert clf.classify(item("cnbc-pf", title="How to pick a savings account"), SOURCES["cnbc-pf"])["section"] == "money"


def test_lane_c_only_goes_to_models(clf):
    # The old ai-tech hint now writes Models & Labs, with no aiTopic (aiTopic is infra-only).
    it = item("lab", title="Example Lab announces frontier model release")
    it.section_hint = "ai-tech"
    out = clf.classify(it, SOURCES["lab"])
    assert out["section"] == "models" and "aiTopic" not in out and "moneyTopic" not in out


def test_startup_news_goes_to_models_without_a_topic(clf):
    it = item("techai", title="Zoox co-founder's new startup builds a shape-shifting delivery robot")
    it.section_hint = "ai-tech"
    out = clf.classify(it, SOURCES["techai"])
    assert out["section"] == "models" and "aiTopic" not in out


def test_site_section_maps_retired_sections():
    from pipeline.classify import site_section

    assert [site_section(s) for s in ("fintech", "companies", "ai-tech", "money", "regulation", "papers")] == [
        "money", "money", "models", "money", "regulation", "papers"]


def test_bank_chatbot_maps_to_money(clf):
    it = item("techai", title="Big bank rolls out AI chatbot for checking account customers")
    it.section_hint = None
    out = clf.classify(it, SOURCES["techai"])
    assert out["section"] == "money" and out["aiInvolved"] is True and "aiTopic" not in out


def test_company_match_exact_alias_only(clf):
    assert clf.index.match("Stripe launches a stablecoin wallet") == ["stripe"]
    assert clf.index.match("Stripes and stars; stripe-like patterns") == []  # case-sensitive, word-bounded
    assert clf.index.match("Strype launches wallet") == []  # never fuzzy
    assert clf.index.match("Current rates and Public opinion") == []  # ambiguous common words


def test_consumer_impact_capped(clf):
    assert clf.consumer_impact("Scam alert: fees, rates, credit score, refund deadline") == 10
    assert clf.consumer_impact("Startup launches app") == 1


def test_source_labels():
    assert source_label("https://arxiv.org/abs/1", {}) == "preprint"
    assert source_label("https://www.sec.gov/Archives/edgar/data/1/x.htm", {}) == "filing"
    assert source_label("https://www.fdic.gov/news", {}) == "regulator"
    assert source_label("https://lab.test/news", {"role": "primary"}) == "company"
    assert source_label("https://trade.test/a", {"role": "trade"}) == "press"


def test_sports_team_names_are_not_watchlist_companies(gates):
    # "Rocket Money (Rocket)" made bare "Rocket" a company name, so an AP sports preview passed Lane A.
    assert gates.check(item(title="Rockets play the Bulls, look for 8th straight win")) == "no-keyword-match"
    assert gates.check(item(title="Rocket Money settles over savings claims")) is None


def test_credit_bank_names_and_startups(gates):
    # Merik, 2026-12-12: credit, bank names, startups, and tech/AI news beyond fintech.
    assert gates.check(item(title="Lenders tighten credit for small businesses")) is None
    # a bank's name passes a strict whole-site source on its own; a generic word alone still doesn't
    SOURCES["small"]["strict"] = True
    try:
        assert gates.check(item("small", title="Wells Fargo completes acquisition of regional rival")) is None
        assert gates.check(item("small", title="Pump maker completes acquisition of rival")) == "no-keyword-match"
    finally:
        SOURCES["small"].pop("strict")
    # tech and startup news passes only from models (ai-tech) sources, and lands in Models & Labs
    it = item("techai", title="Robotics startup raises seed round for warehouse arms")
    assert gates.check(it) is None and it.section_hint == "models"
    assert gates.check(item("trade", title="Robotics startup raises seed round for warehouse arms")) == "no-keyword-match"
    # a startup with a finance angle stays fintech
    it = item("techai", title="Payments startup raises seed round for card issuing")
    assert gates.check(it) is None and it.section_hint is None
