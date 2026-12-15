"""Polite HTTP client (RSS_PIPELINE §3).

httpx, 20s timeout, 2 retries with exponential backoff on 429/5xx (Retry-After honored), ≤ 1 request/second per
host, ≤ 8 concurrent overall (callers use a pool of that size), 5 MB response cap, conditional GET with stored
ETag/Last-Modified, robots.txt checked before every fetch and cached per host for 24h. Every request is logged as
(host, status, bytes, ms) for the report.
"""
from __future__ import annotations

import threading
import time
import urllib.robotparser
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable

import httpx

from .common import host_of

ROBOTS_AGENT = "LyditeBot"


# Only these hosts (and their subdomains) see the contact email; SEC requires one in the User-Agent. Every other site
# gets the plain User-Agent, so the address isn't handed to every feed we read.
CONTACT_HOSTS = ("sec.gov",)


def user_agent(contact_email: str = "") -> str:
    contact = f"; {contact_email}" if contact_email else ""
    return f"LyditeBot/0.1 (+https://lydite.com/about#sources{contact})"


def wants_contact(url: str) -> bool:
    h = host_of(url)
    return any(h == c or h.endswith("." + c) for c in CONTACT_HOSTS)


@dataclass
class Response:
    url: str
    status: int
    text: str = ""
    content: bytes = b""
    headers: dict = field(default_factory=dict)
    final_url: str = ""
    not_modified: bool = False
    error: str = ""

    @property
    def ok(self) -> bool:
        return 200 <= self.status < 300 and not self.error


@dataclass
class LogEntry:
    host: str
    status: int
    bytes: int
    ms: int
    url: str


class Fetcher:
    def __init__(
        self,
        contact_email: str,
        http_cache: dict | None = None,
        robots_cache: dict | None = None,
        *,
        timeout_s: float = 20,
        retries: int = 2,
        per_host_interval_s: float = 1.0,
        host_intervals_s: dict[str, float] | None = None,
        max_bytes: int = 5_000_000,
        robots_ttl_hours: float = 24,
        transport: httpx.BaseTransport | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.ua = user_agent()
        self.ua_contact = user_agent(contact_email)
        self.client = httpx.Client(
            timeout=timeout_s,
            headers={"User-Agent": self.ua, "Accept-Encoding": "gzip, deflate"},
            follow_redirects=True,
            transport=transport,
            # Runs for every request sent, redirect hops included, so a redirect off sec.gov drops the email again.
            event_hooks={"request": [self._set_user_agent]},
        )
        self.http_cache = http_cache if http_cache is not None else {}
        self.robots_cache = robots_cache if robots_cache is not None else {}
        self.retries = retries
        self.interval = per_host_interval_s
        # e.g. {"sec.gov": 0.2}: SEC's rate cap. Keys are normalized like host_of() (no "www.").
        self.host_intervals = {host_of("https://" + h): float(v) for h, v in (host_intervals_s or {}).items()}
        self.max_bytes = max_bytes
        self.robots_ttl = robots_ttl_hours * 3600
        self.sleep = sleep
        self.log: list[LogEntry] = []
        self._host_locks: dict[str, threading.Lock] = {}
        self._host_last: dict[str, float] = {}
        self._lock = threading.Lock()
        self._robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}

    def close(self) -> None:
        self.client.close()

    def _set_user_agent(self, request: httpx.Request) -> None:
        request.headers["User-Agent"] = self.ua_contact if wants_contact(str(request.url)) else self.ua

    # ── rate limiting ───────────────────────────────────────────────────────
    def _wait_turn(self, host: str) -> threading.Lock:
        with self._lock:
            lock = self._host_locks.setdefault(host, threading.Lock())
        lock.acquire()
        last = self._host_last.get(host)
        if last is not None:
            gap = self.host_intervals.get(host, self.interval) - (time.monotonic() - last)
            if gap > 0:
                self.sleep(gap)
        return lock

    # ── robots.txt ──────────────────────────────────────────────────────────
    def _robots_for(self, url: str) -> urllib.robotparser.RobotFileParser | None:
        from urllib.parse import urlsplit

        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.netloc:
            rp = urllib.robotparser.RobotFileParser()
            rp.disallow_all = True  # not an absolute web URL (e.g. a relative Sitemap: line): never fetch it
            return rp
        origin = f"{parts.scheme}://{parts.netloc}"
        if origin in self._robots:
            return self._robots[origin]
        cached = self.robots_cache.get(origin)
        now = time.time()
        if cached and now - cached.get("fetched", 0) < self.robots_ttl:
            text, status = cached.get("text", ""), cached.get("status", 200)
        else:
            r = self._request("GET", origin + "/robots.txt", check_robots=False)
            status = r.status if not r.error else 599
            text = r.text if r.ok else ""
            if status < 500:  # don't remember an outage for 24h
                self.robots_cache[origin] = {"fetched": now, "status": status, "text": text}
        rp = urllib.robotparser.RobotFileParser()
        if status in (401, 403):
            rp.disallow_all = True
        elif status >= 500:
            # Server error or no answer: treat as "don't crawl" for this run (no cache entry beyond the TTL).
            rp.disallow_all = True
        elif 400 <= status < 500:
            rp.allow_all = True
        else:
            rp.parse(text.splitlines())
        self._robots[origin] = rp
        return rp

    def allowed(self, url: str) -> bool:
        rp = self._robots_for(url)
        return True if rp is None else rp.can_fetch(ROBOTS_AGENT, url)

    # ── requests ────────────────────────────────────────────────────────────
    def get(self, url: str, *, conditional: bool = False) -> Response:
        """GET with robots check. conditional=True sends the stored ETag/Last-Modified and records new ones."""
        if not self.allowed(url):
            return Response(url=url, status=0, error="robots-disallowed")
        headers = {}
        if conditional:
            c = self.http_cache.get(url, {})
            if c.get("etag"):
                headers["If-None-Match"] = c["etag"]
            if c.get("last_modified"):
                headers["If-Modified-Since"] = c["last_modified"]
        r = self._request("GET", url, headers=headers)
        if conditional and r.ok:
            entry = {k: v for k, v in (("etag", r.headers.get("etag")), ("last_modified", r.headers.get("last-modified"))) if v}
            entry["checked"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
            self.http_cache[url] = entry
        elif conditional and r.not_modified and url in self.http_cache:
            self.http_cache[url]["checked"] = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
        return r

    def head_location(self, url: str) -> str | None:
        """One level of redirect resolution (FeedBurner and similar): HEAD without following, read Location."""
        if not self.allowed(url):
            return None
        r = self._request("HEAD", url, follow=False)
        loc = r.headers.get("location")
        if loc and 300 <= r.status < 400:
            from urllib.parse import urljoin

            return urljoin(url, loc)
        return None

    def _request(self, method: str, url: str, headers: dict | None = None, *, follow: bool = True, check_robots: bool = True) -> Response:
        host = host_of(url)
        attempt = 0
        while True:
            lock = self._wait_turn(host)
            t0 = time.monotonic()
            try:
                with self.client.stream(method, url, headers=headers or {}, follow_redirects=follow) as resp:
                    body = bytearray()
                    too_big = False
                    for chunk in resp.iter_bytes():
                        body.extend(chunk)
                        if len(body) > self.max_bytes:
                            too_big = True
                            break
                    status = resp.status_code
                    hdrs = {k.lower(): v for k, v in resp.headers.items()}
                    final = str(resp.url)
                    encoding = resp.encoding or "utf-8"
            except (httpx.HTTPError, httpx.InvalidURL) as e:
                ms = int((time.monotonic() - t0) * 1000)
                self._host_last[host] = time.monotonic()
                lock.release()
                self.log.append(LogEntry(host, 0, 0, ms, url))
                if attempt < self.retries:
                    attempt += 1
                    self.sleep(2**attempt)
                    continue
                return Response(url=url, status=0, error=f"{type(e).__name__}: {e}"[:200])
            ms = int((time.monotonic() - t0) * 1000)
            self._host_last[host] = time.monotonic()
            lock.release()
            self.log.append(LogEntry(host, status, len(body), ms, url))
            if (status == 429 or status >= 500) and attempt < self.retries:
                attempt += 1
                ra = hdrs.get("retry-after", "")
                delay = float(ra) if ra.isdigit() else float(2**attempt)
                self.sleep(min(delay, 60))
                continue
            if too_big:
                return Response(url=url, status=status, headers=hdrs, final_url=final, error="too-large")
            content = bytes(body)
            try:
                text = content.decode(encoding, errors="replace")
            except LookupError:
                text = content.decode("utf-8", errors="replace")
            return Response(
                url=url,
                status=status,
                text=text,
                content=content,
                headers=hdrs,
                final_url=final,
                not_modified=status == 304,
            )
