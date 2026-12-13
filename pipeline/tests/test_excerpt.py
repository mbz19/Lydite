"""Excerpt builder: the cases from tests/excerpt.test.ts, plus a parity check against lib/excerpt.ts itself."""
import json
import shutil
import subprocess

import pytest

from pipeline.common import REPO
from pipeline.excerpt import count_words, make_excerpt, plain_text, split_sentences


def words(n, w="word"):
    return " ".join([w] * n)


def test_keeps_a_short_description_whole():
    d = "The bank raised its savings rate to 4.10% from 3.85% for new and existing customers."
    assert make_excerpt(d) == d


def test_cuts_at_a_sentence_boundary_when_one_fits():
    first = f"First sentence has {words(20)}."
    second = f"Second sentence has {words(20)}."
    assert make_excerpt(f"{first} {second}") == first


def test_decimal_and_dollar_figures_are_not_sentence_ends():
    assert split_sentences("Rates rose to 4.10% from 3.85%. It costs $1.4 billion. Done.") == [
        "Rates rose to 4.10% from 3.85%.",
        "It costs $1.4 billion.",
        "Done.",
    ]


def test_word_boundary_cut_with_ellipsis():
    out = make_excerpt(f"{words(60)}.")
    assert out.endswith("…")
    assert count_words(out) == 40
    assert out == f"{words(40)}…"


def test_never_exceeds_320_chars():
    out = make_excerpt(words(39, "extraordinarily"))
    assert len(out) <= 320
    assert out.endswith("…")


def test_under_8_words_is_empty():
    assert make_excerpt("Read the latest from our newsroom.") == ""
    assert make_excerpt("") == ""


def test_html_entities_and_boilerplate():
    assert plain_text("<p>Fees &amp; rates <b>rise</b>&nbsp;again.</p>") == "Fees & rates rise again."
    feed = (
        "<p>The agency proposed a rule that would cap late fees on credit cards for large issuers.</p>"
        '<p>The post <a href="#">Agency proposes late-fee cap</a> appeared first on Example News.</p>'
    )
    assert make_excerpt(feed) == "The agency proposed a rule that would cap late fees on credit cards for large issuers."
    assert make_excerpt("The agency proposed a rule that would cap late fees on credit cards. Read more »") == (
        "The agency proposed a rule that would cap late fees on credit cards."
    )
    assert make_excerpt("By Jane Doe | The agency proposed a rule that would cap late fees on credit cards.") == (
        "The agency proposed a rule that would cap late fees on credit cards."
    )
    assert plain_text("By Tuesday The agency will decide.") == "By Tuesday The agency will decide."


def test_drops_a_leading_copy_of_the_headline():
    h = "Comptroller Statement on Modernizing the Capital Framework"
    feed = f"{h} WASHINGTON - The Comptroller issued a statement today on the final rule for banks of all sizes."
    assert make_excerpt(feed, h) == "WASHINGTON - The Comptroller issued a statement today on the final rule for banks of all sizes."
    # case/punctuation-insensitive, separator dropped; a description that is only the headline → headline only
    assert make_excerpt(f"{h.upper()}: The agency said rules for banks of all sizes take effect next year.", h) == (
        "The agency said rules for banks of all sizes take effect next year."
    )
    assert make_excerpt("Fed issues enforcement actions with former employees of three banks", "Fed issues enforcement actions with former employees of three banks") == ""
    # only a whole-headline prefix is dropped, never a partial one, and never without a headline
    assert make_excerpt(f"{h} rules take effect next year for banks of all sizes, the agency said.", h + " Today") == (
        f"{h} rules take effect next year for banks of all sizes, the agency said."
    )
    assert make_excerpt(feed) == feed


_H = "Bank Raises Savings Rate to 4.10%"
PARITY_CASES = [
    "The bank raised its savings rate to 4.10% from 3.85% for new and existing customers.",
    f"First sentence has {words(20)}. Second sentence has {words(20)}.",
    f"{words(60)}.",
    words(39, "extraordinarily"),
    "Read the latest from our newsroom.",
    "<p>Fees &amp; rates <b>rise</b>&nbsp;again, the bank said on Tuesday in a filing to regulators.</p>",
    '<p>The agency proposed a rule.</p><p>The post <a href="#">x</a> appeared first on Example News.</p>',
    "By Jane Doe | The agency proposed a rule that would cap late fees on credit cards.",
    "By Tuesday The agency will decide whether to cap fees on cards and loans for consumers.",
    "“Quoted start.” He said rates (at 5.25%) would hold. “Next?” Maybe! The Fed's next move is due in March, officials said.",
    "Emoji 🚀 count as two UTF-16 units in JavaScript. " * 12,
    "&#8220;Entities&#8221; &hellip; and &#x2014; dashes &mdash; plus &unknown; stay as written in this long sentence here.",
    "Continue reading the full story about savings accounts and certificates of deposit at our site…",
    "<script>var x = 1;</script><style>.a{}</style>Visible text after scripts and styles that should remain for readers.",
    "word, " * 50,
    (f"{_H} The bank raised its savings rate to 4.10% from 3.85% for new and existing customers.", _H),
    (f"{_H.upper()} — The bank raised its savings rate to 4.10% from 3.85% for new and existing customers.", _H),
    (_H + " for new customers", _H),
    ("Bank raises rates. The bank raised its savings rate to 4.10% from 3.85% for new customers.", "Bank raises rates"),
    ("“Bank raises rates,” it said: the bank raised its savings rate to 4.10% from 3.85% for new customers.", "Bank raises rates"),
]
PARITY_CASES = [c if isinstance(c, tuple) else (c, "") for c in PARITY_CASES]


@pytest.mark.skipif(not (REPO / "node_modules" / ".bin" / "tsx").exists() or not shutil.which("node"), reason="needs node + tsx")
def test_matches_lib_excerpt_ts():
    script = (
        "import { makeExcerpt } from './lib/excerpt';"
        "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{console.log(JSON.stringify(JSON.parse(s).map(([r,h])=>makeExcerpt(r,h))))});"
    )
    r = subprocess.run(
        [str(REPO / "node_modules" / ".bin" / "tsx"), "--eval", script],
        input=json.dumps(PARITY_CASES), capture_output=True, text=True, cwd=REPO, timeout=60,
    )
    assert r.returncode == 0, r.stderr
    ts = json.loads(r.stdout.strip().splitlines()[-1])
    assert [make_excerpt(r, h) for r, h in PARITY_CASES] == ts
