"""Excerpt builder (RSS_PIPELINE §8h). A line-for-line port of lib/excerpt.ts: same input, same output.

Feed description → plain text → boilerplate dropped → a leading copy of the headline dropped → cut to ≤ 40 words and
≤ 320 chars, at a sentence boundary where possible, otherwise at a word boundary with "…". Under 8 words → ''
(headline only).

Parity notes: JS `\\w`/`\\b` are ASCII, so the boilerplate patterns use re.ASCII; JS `.length` counts UTF-16 code
units, so lengths here do too (js_len). Python's `re` has no variable-width lookbehind, so split_sentences scans
for the same boundaries explicitly.
"""
from __future__ import annotations

import re

EXCERPT_MAX_WORDS = 40
EXCERPT_MAX_CHARS = 320
EXCERPT_MIN_WORDS = 8


def js_len(s: str) -> int:
    return len(s.encode("utf-16-le")) // 2


def count_words(text: str) -> int:
    t = text.strip()
    return len(re.split(r"\s+", t)) if t else 0


ENTITIES = {
    "amp": "&",
    "lt": "<",
    "gt": ">",
    "quot": '"',
    "apos": "'",
    "nbsp": " ",
    "rsquo": "’",
    "lsquo": "‘",
    "rdquo": "”",
    "ldquo": "“",
    "mdash": "—",
    "ndash": "–",
    "hellip": "…",
}


def decode_entities(s: str) -> str:
    def rep(m: re.Match) -> str:
        e = m.group(1)
        if e[0] == "#":
            try:
                code = int(e[2:], 16) if e[1].lower() == "x" else int(e[1:], 10)
                return chr(code)
            except (ValueError, OverflowError):
                return m.group(0)
        return ENTITIES.get(e.lower(), m.group(0))

    return re.sub(r"&(#x[0-9a-f]+|#\d+|[a-z]+);", rep, s, flags=re.IGNORECASE | re.ASCII)


BOILERPLATE = [
    re.compile(r"\bThe post\b[\s\S]*?\bappeared first on\b[\s\S]*\Z", re.IGNORECASE | re.ASCII),
    re.compile(
        r"\b(?:Read|Continue reading|Read the full story|Read more)\b[^.!?]*(?:…|\.\.\.|»|→)?\s*\Z",
        re.IGNORECASE | re.ASCII,
    ),
    # A byline needs a separator after it ("By Jane Doe |", "By Jane Doe —"), so text is never eaten.
    re.compile(r"^\s*By [A-Z][\w.'-]*(?:(?: and | )[A-Z][\w.'-]*){0,4}\s*(?:[|—–:]|\s-\s)\s*", re.ASCII),
]


def plain_text(html: str) -> str:
    s = re.sub(r"<(script|style)[\s\S]*?</\1>", " ", html, flags=re.IGNORECASE)
    s = re.sub(r"<br\s*/?>|</p>", " ", s, flags=re.IGNORECASE)
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"\s+", " ", decode_entities(s)).strip()
    for rx in BOILERPLATE:
        s = rx.sub("", s, count=1).strip()
    return s


_BOUNDARY = re.compile(r"[.!?][\"”’)\]]*(\s+)(?=[\"“‘(\[]?[A-Z0-9$])")


def split_sentences(text: str) -> list[str]:
    """Sentence ends: . ! ? (plus closing quotes/brackets) followed by whitespace and a capital or quote."""
    parts, start = [], 0
    for m in _BOUNDARY.finditer(text):
        parts.append(text[start : m.start(1)])
        start = m.end(1)
    parts.append(text[start:])
    return [p for p in parts if p]


def _norm_headline(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def strip_leading_headline(text: str, headline: str) -> str:
    """Drop the shortest run of leading words equal to the headline (case and punctuation ignored), then a separator."""
    h = _norm_headline(headline)
    if not h:
        return text
    words = text.split(" ")
    for i in range(len(words)):
        prefix = _norm_headline(" ".join(words[: i + 1]))
        if prefix == h:
            return re.sub(r"^[\s:|—–-]+", "", " ".join(words[i + 1 :]))
        if js_len(prefix) > js_len(h):
            break
    return text


def _fits(s: str) -> bool:
    return count_words(s) <= EXCERPT_MAX_WORDS and js_len(s) <= EXCERPT_MAX_CHARS


def make_excerpt(raw: str, headline: str = "") -> str:
    text = strip_leading_headline(plain_text(raw or ""), headline)
    if not text:
        return ""
    if _fits(text):
        return text if count_words(text) >= EXCERPT_MIN_WORDS else ""

    out = ""
    for sentence in split_sentences(text):
        nxt = (out + " " if out else "") + sentence.strip()
        if not _fits(nxt):
            break
        out = nxt
    if count_words(out) < EXCERPT_MIN_WORDS:
        out = ""
        for w in re.split(r"\s+", text):
            nxt = f"{out} {w}" if out else w
            if count_words(nxt) > EXCERPT_MAX_WORDS or js_len(nxt) + 1 > EXCERPT_MAX_CHARS:
                break
            out = nxt
        out = re.sub(r"[\s,;:–—-]+\Z", "", out) + "…"
    return out if count_words(out) >= EXCERPT_MIN_WORDS else ""
