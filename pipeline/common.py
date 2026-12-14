"""Shared paths, config, time and keyword helpers for the pipeline."""
from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable
from zoneinfo import ZoneInfo

import yaml

PIPELINE = Path(__file__).resolve().parent
REPO = PIPELINE.parent
ET = ZoneInfo("America/New_York")


@dataclass
class Paths:
    """Every file the pipeline reads or writes. Tests point this at a temp dir."""

    root: Path = REPO

    @property
    def pipeline(self) -> Path:
        return self.root / "pipeline"

    @property
    def config(self) -> Path:
        return self.pipeline / "config.yaml"

    @property
    def sources(self) -> Path:
        return self.pipeline / "sources.yaml"

    @property
    def watchlist(self) -> Path:
        return self.pipeline / "watchlist.yaml"

    @property
    def watchlist_infra(self) -> Path:
        return self.pipeline / "watchlist_infra.yaml"

    @property
    def state(self) -> Path:
        return self.pipeline / "state"

    @property
    def cache(self) -> Path:
        return self.pipeline / "cache"

    @property
    def out(self) -> Path:
        return self.pipeline / "out"

    @property
    def queue(self) -> Path:
        return self.pipeline / "review" / "queue.json"

    @property
    def schema(self) -> Path:
        return self.pipeline / "schema" / "story.schema.json"

    @property
    def company_index(self) -> Path:
        return self.pipeline / "schema" / "companies.index.json"

    @property
    def stories(self) -> Path:
        return self.root / "content" / "data" / "stories.json"

    @property
    def excluded_domains(self) -> Path:
        return self.root / "content" / "excluded-domains.json"


# ── JSON / YAML ─────────────────────────────────────────────────────────────
def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def write_json(path: Path, data: Any) -> None:
    """Same layout as JSON.stringify(data, null, 2) + newline, so diffs stay small."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def read_yaml(path: Path) -> Any:
    with path.open(encoding="utf-8") as f:
        return yaml.safe_load(f)


def load_config(paths: Paths) -> dict:
    """config.yaml, then pipeline/config.local.yaml (gitignored, for private values such as contact_email) laid over
    it key by key, then LYDITE_CONTACT_EMAIL if set."""
    cfg = read_yaml(paths.config)
    local = paths.pipeline / "config.local.yaml"
    if local.exists():
        cfg.update(read_yaml(local) or {})
    if os.environ.get("LYDITE_CONTACT_EMAIL"):
        cfg["contact_email"] = os.environ["LYDITE_CONTACT_EMAIL"]
    return cfg


# ── Time ────────────────────────────────────────────────────────────────────
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def to_et_iso(dt: datetime) -> str:
    """ISO 8601 in America/New_York with an explicit offset, seconds precision: 2026-12-11T06:17:04-05:00."""
    if dt.tzinfo is None:
        raise ValueError("naive datetime")
    return dt.astimezone(ET).replace(microsecond=0).isoformat()


def parse_iso(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def et_day(iso_or_dt: str | datetime) -> str:
    dt = parse_iso(iso_or_dt) if isinstance(iso_or_dt, str) else iso_or_dt
    return dt.astimezone(ET).date().isoformat()


def parse_duration(s: str) -> timedelta:
    """'36h', '2d', '90m' → timedelta."""
    m = re.fullmatch(r"\s*(\d+)\s*([hdm])\s*", s)
    if not m:
        raise ValueError(f"bad duration {s!r} (use e.g. 36h, 2d)")
    n, unit = int(m.group(1)), m.group(2)
    return {"h": timedelta(hours=n), "d": timedelta(days=n), "m": timedelta(minutes=n)}[unit]


# ── Domains ─────────────────────────────────────────────────────────────────
def host_of(url: str) -> str:
    from urllib.parse import urlsplit

    h = (urlsplit(url).hostname or "").lower()
    return h[4:] if h.startswith("www.") else h


def domain_matches(url: str, rule: str) -> bool:
    """rule is a domain ('wsj.com') or a domain + path prefix ('cnbc.com/select'). Subdomains match."""
    from urllib.parse import urlsplit

    rule = rule.lower().strip().rstrip("/")
    dom, _, path = rule.partition("/")
    host = host_of(url)
    if not (host == dom or host.endswith("." + dom)):
        return False
    if not path:
        return True
    p = urlsplit(url).path.lower()
    return p == "/" + path or p.startswith("/" + path + "/")


# ── Keyword matching ────────────────────────────────────────────────────────
def _term_pattern(term: str) -> str:
    """Word-bounded, case-insensitive term. Alphabetic terms also match a plural -s/-es ('fee' → 'fees')."""
    t = term.strip()
    esc = re.escape(t)
    plural = "(?:s|es)?" if re.search(r"[A-Za-z]$", t) else ""
    return rf"(?<![A-Za-z0-9]){esc}{plural}(?![A-Za-z0-9])"


def expand_terms(terms: Iterable[str]) -> list[str]:
    """'Series A–F' expands to Series A … Series F."""
    out: list[str] = []
    for t in terms:
        m = re.fullmatch(r"(.*\b)([A-Z])\s*[–-]\s*([A-Z])", t.strip())
        if m and ord(m.group(3)) > ord(m.group(2)):
            out += [f"{m.group(1)}{chr(c)}" for c in range(ord(m.group(2)), ord(m.group(3)) + 1)]
        else:
            out.append(t)
    return out


@dataclass
class Matcher:
    """Finds which terms of a list occur in a text. Case-insensitive unless case_sensitive."""

    terms: list[str]
    case_sensitive: bool = False
    _res: list[tuple[str, re.Pattern]] = field(default_factory=list, repr=False)

    def __post_init__(self) -> None:
        flags = 0 if self.case_sensitive else re.IGNORECASE
        self._res = [(t, re.compile(_term_pattern(t), flags)) for t in expand_terms(self.terms) if t.strip()]

    def hits(self, text: str) -> list[str]:
        return [t for t, rx in self._res if rx.search(text)]

    def any(self, text: str) -> bool:
        return any(rx.search(text) for _, rx in self._res)


def slugify(text: str, max_len: int = 70) -> str:
    import unicodedata

    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    if len(s) > max_len:
        s = s[:max_len].rsplit("-", 1)[0]
    return s or "story"
