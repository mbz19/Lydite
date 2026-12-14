"""§8r review CLI, driven by a scripted stdin."""
import io

from pipeline.common import read_json, write_json
from pipeline.review import Session

T = "2026-12-10T10:00:00-05:00"


def entry(key, section, tier, impact=0, **kw):
    e = {
        "slug": f"{key}-story", "headline": f"Story {key.upper()} about {section}",
        "excerpt": "A short excerpt from the publisher's feed that has more than eight words in it.",
        "classifiedBy": "rules", "section": section, "sourceLabel": "press", "sourceName": f"Pub {key}",
        "sourceUrl": f"https://pub-{key}.test/a", "sourceTier": tier, "publishedAt": T, "topics": [], "segments": [],
        "companies": [], "aiInvolved": False, "consumerImpact": impact, "sample": False,
        "pipeline": {"item_ids": [f"id-{key}"], "cluster_size": 1, "cost_usd": 0, "model_ids": [], "run_id": "r1", "flags": []},
    }
    e.update(kw)
    return e


def queue():
    return [
        entry("a", "money", 1, 9, rank=90), entry("b", "infra", 2, 0, aiTopic="chips", rank=80), entry("c", "money", 2, 2, rank=85),
        entry("d", "infra", 3, 0, aiTopic="power-grid", rank=40), entry("e", "regulation", 1, 0, agency="cfpb", topics=["regulation"], rank=60),
        entry("f", "models", 1, 0, rank=50),
    ]  # review order a, c, b, e, f, d, pinned with `rank` so the CLI flow doesn't move when section weights change


def session(repo, script, git_calls):
    write_json(repo.queue, queue()) if not repo.queue.exists() else None
    out = io.StringIO()
    s = Session(repo, io.StringIO("\n".join(script) + "\n"), out, lambda args, cwd: git_calls.append(args) or 0)
    return s, out


def test_scripted_session(repo):
    git = []
    script = [
        "a",                                     # A approve
        "n", "Worth reading if you carry a balance.", "e", "", "credit-cards", "7", "a",  # C: note, edit, approve
        "r",                                     # B reject
        "s",                                     # E skip
        "T",                                     # F approved as Tier 1; D (Tier 3) stays
        "n",                                     # don't commit
    ]
    s, out = session(repo, script, git)
    assert s.run() == 0
    stories = read_json(repo.stories)
    assert [x["slug"] for x in stories] == ["a-story", "c-story", "f-story"]
    a, c, f = stories
    assert a["reviewedBy"] == "Merik" and "note" not in a and "pipeline" not in a
    assert c["note"] == "Worth reading if you carry a balance." and c["noteBy"] == "Merik"
    assert c["classifiedBy"] == "manual" and c["moneyTopic"] == "credit-cards" and c["consumerImpact"] == 7
    assert c["topics"] == ["credit-cards"]
    remaining = {q["slug"] for q in read_json(repo.queue)}
    assert remaining == {"d-story", "e-story"}
    assert "id-b" in read_json(repo.state / "seen.json")["items"]
    assert git == []  # no git without "y"
    assert "(37/280)" in out.getvalue()


def test_commit_only_with_yes(repo):
    git = []
    s, out = session(repo, ["a", "q", "y"], git)
    s.run()
    assert git[0] == ["add", "--", "content/data/stories.json", "pipeline/review/queue.json"]
    assert git[1][:2] == ["commit", "-m"] and git[1][2].startswith("news: 1 stories ") and git[1][3:] == ["--", "content/data/stories.json", "pipeline/review/queue.json"]
    assert git[2] == ["push"]


def test_regulation_needs_reg_status(repo):
    write_json(repo.queue, [entry("e", "regulation", 1, 0, agency="cfpb", topics=["regulation"])])
    git = []
    # a → asked for the status, Enter leaves it empty → stays queued; then [e]dit sets it and a approves.
    s, out = session(repo, ["a", "", "e", "", "", "0", "", "enforcement", "a", "n"], git)
    s.run()
    assert "regulation stories need an agency and a regStatus" in out.getvalue()
    (story,) = read_json(repo.stories)
    assert story["regStatus"] == "enforcement" and story["classifiedBy"] == "manual"


def test_note_length_enforced(repo):
    write_json(repo.queue, [entry("a", "money", 1, 9)])
    s, out = session(repo, ["n", "x" * 281, "short note", "a", "n"], [])
    s.run()
    assert "too long: 281/280" in out.getvalue()
    assert read_json(repo.stories)[0]["note"] == "short note"


def test_no_daily_publish_limit(repo):
    # The home page caps itself per day (site.config.ts `home`); review publishes every approved story.
    day = [entry(f"p{i}", "money", 2) | {"reviewedBy": "Merik"} for i in range(30)]
    write_json(repo.stories, [{k: v for k, v in d.items() if k != "pipeline"} for d in day])
    write_json(repo.queue, [entry("a", "money", 1, 9)])
    s, out = session(repo, ["a", "q"], [])
    s.run()
    assert "daily limit" not in out.getvalue()
    assert len(read_json(repo.queue)) == 0 and len(read_json(repo.stories)) == 31


def test_eof_saves(repo):
    write_json(repo.queue, queue())
    s, out = session(repo, ["a"], [])  # then EOF
    assert s.run() == 0
    assert len(read_json(repo.stories)) == 1 and len(read_json(repo.queue)) == 5


def test_approve_asks_for_a_missing_regulation_status(repo):
    write_json(repo.queue, [entry("g", "regulation", 1, 5, agency="sec"), entry("h", "regulation", 1, 4, agency="fdic")])
    s, out = session(repo, ["a", "guidance", "a", "", "q"], [])
    s.run()
    stories = read_json(repo.stories)
    assert [(x["slug"], x["regStatus"], x["classifiedBy"]) for x in stories] == [("g-story", "guidance", "manual")]
    assert "need an agency and a status" in out.getvalue()
    left = read_json(repo.queue)
    assert [x["slug"] for x in left] == ["h-story"] and "regStatus" in left[0]["pipeline"]["review_error"]
