"""Merik's approval CLI (RSS_PIPELINE §8r): python -m pipeline.review

Walks review/queue.json by score (the §5.2 formula, pipeline/rank.py). Standard library only; reads commands from
stdin, so a session can be scripted.

  a approve · r reject · n add/edit note · e edit classification · s skip · T approve all remaining Tier 1 · q save and quit

On save: approved items are validated and appended to content/data/stories.json with reviewedBy "Merik" (and noteBy
when there's a note), and leave the queue; an invalid item stays queued with its error. Rejected item ids go into
state/seen.json so they never come back. Skipped items stay queued. Then it offers to commit and push
stories.json + queue.json, and does nothing in git without a "y".
"""
from __future__ import annotations

import subprocess
import sys
from typing import Callable, TextIO

from .common import Paths, et_day, load_config, now_utc, read_json, to_et_iso, write_json
from .publish import QUEUE_META, strip_meta
from .rank import rank_stories
from .storycheck import check_story

REVIEWER = "Merik"
NOTE_MAX = 280
SECTIONS = ["infra", "models", "papers", "money", "regulation"]
MONEY_TOPICS = ["rates-savings", "credit-cards", "credit-scores", "loans-mortgages", "student-loans", "taxes", "retirement", "scams-fraud"]
AI_TOPICS = ["data-centers", "chips", "power-grid", "capex-financing", "neoclouds", "policy"]  # infra only
REG_STATUSES = ["proposed", "final-rule", "guidance", "enforcement", "speech", "decision", "data-release", "research"]
AGENCIES = ["cfpb", "sec", "fed", "occ", "fdic", "ftc", "finra", "irs", "treasury", "bls", "bea", "ferc", "doe", "eia", "nrc", "bis", "epa", "state"]
PROMPT = "[a]pprove [r]eject [n]ote [e]dit [s]kip [T] approve all Tier 1 [q]uit > "


def run_git(args: list[str], cwd) -> int:
    return subprocess.call(["git", *args], cwd=cwd)


class Session:
    def __init__(self, paths: Paths, stdin: TextIO, out: TextIO, git: Callable[[list[str], object], int], now=None):
        self.p = paths
        self.inp = stdin
        self.out = out
        self.git = git
        self.now = now or now_utc()
        self.cfg = load_config(paths)
        self.mode = self.cfg.get("mode", "headline")
        self.queue: list[dict] = read_json(paths.queue, []) or []
        self.stories: list[dict] = read_json(paths.stories, []) or []
        idx = read_json(paths.company_index, {"companies": []})
        self.company_slugs = {c["slug"] for c in idx["companies"]}
        self.approved: list[dict] = []
        self.rejected: list[dict] = []

    # ── io ──────────────────────────────────────────────────────────────────
    def say(self, *lines: str) -> None:
        for line in lines:
            print(line, file=self.out)

    def ask(self, prompt: str) -> str | None:
        print(prompt, end="", file=self.out, flush=True)
        line = self.inp.readline()
        if line == "":
            print(file=self.out)
            return None  # EOF
        return line.rstrip("\n")

    # ── display ─────────────────────────────────────────────────────────────
    def show(self, e: dict, score: float, i: int, n: int) -> None:
        m = e.get(QUEUE_META, {})
        when = e["publishedAt"][5:16].replace("T", " ")
        self.say("", "─" * 78, f"{i}/{n} · {score:.0f} · {e['section']} · {e['sourceName']} (T{e['sourceTier']}) · {when} ET")
        self.say(f"  {e['headline']}")
        self.say(f"  {e['excerpt'] or '(no excerpt: headline only)'}")
        self.say(f"  {e['sourceUrl']}")
        topics = [f"moneyTopic={e.get('moneyTopic', '–')}"]
        if e["section"] == "infra":
            topics.append(f"aiTopic={e.get('aiTopic', '–')}")
        for k in ("agency", "regStatus"):
            if e.get(k) or e["section"] == "regulation":
                topics.append(f"{k}={e.get(k, '–')}")
        topics += [f"companies={','.join(e['companies']) or '–'}", f"consumerImpact={e['consumerImpact']}", f"aiInvolved={e['aiInvolved']}"]
        self.say("  " + " · ".join(topics))
        if e.get("alsoCoveredBy"):
            self.say("  also covered by: " + "; ".join(f"{a['name']} {a['url']}" for a in e["alsoCoveredBy"]))
        if e.get("note"):
            self.say(f"  Merik: {e['note']}")
        flags = m.get("flags") or []
        if m.get("review_error"):
            flags = flags + [f"last error: {m['review_error']}"]
        if flags:
            self.say("  ⚑ " + "; ".join(flags))

    # ── actions ─────────────────────────────────────────────────────────────
    def approve(self, e: dict) -> bool:
        if e["section"] == "regulation" and not (e.get("agency") and e.get("regStatus")):
            # The site needs both (the Regulation section's agency chips and status label); the keyword rules leave
            # regStatus empty when no status word matches, so ask here instead of refusing.
            self.say("  Regulation stories need an agency and a status. Enter leaves it empty (the story stays queued).")
            for k, opts in (("agency", AGENCIES), ("regStatus", REG_STATUSES)):
                if not e.get(k):
                    self._set(e, k, self._choose(k, None, opts))
            if not (e.get("agency") and e.get("regStatus")):
                return self._keep(e, "regulation stories need an agency and a regStatus (or [e]dit to change section)")
            e["classifiedBy"] = "manual"
            flags = e.get(QUEUE_META, {}).get("flags", [])
            if "needs-regStatus" in flags:
                flags.remove("needs-regStatus")
        story = strip_meta(e)
        story["reviewedBy"] = REVIEWER
        if story.get("note"):
            story["noteBy"] = REVIEWER
        else:
            story.pop("note", None)
            story.pop("noteBy", None)
        # No daily publishing caps (Merik, 2026-12-12): every approved story publishes and shows on its section page;
        # the home page applies the per-day caps itself (site.config.ts `home`).
        errs = check_story(story, self.p.schema, mode=self.mode, stage="publish", company_slugs=self.company_slugs)
        if errs:
            return self._keep(e, "; ".join(errs))
        self.approved.append({"entry": e, "story": story})
        self.say("  ✓ approved")
        return True

    def _keep(self, e: dict, why: str) -> bool:
        e.setdefault(QUEUE_META, {})["review_error"] = why
        self.say(f"  ✗ not approved, stays queued: {why}")
        return False

    def note(self, e: dict) -> None:
        cur = e.get("note", "")
        if cur:
            self.say(f"  current note ({len(cur)}/{NOTE_MAX}): {cur}")
        while True:
            text = self.ask(f"  Note (≤ {NOTE_MAX} chars; empty = keep, '-' = remove): ")
            if text is None or text == "":
                return
            text = text.strip()
            if text == "-":
                e.pop("note", None)
                self.say("  note removed")
                return
            if len(text) > NOTE_MAX:
                self.say(f"  too long: {len(text)}/{NOTE_MAX}")
                continue
            e["note"] = text
            self.say(f"  note saved ({len(text)}/{NOTE_MAX})")
            return

    def _choose(self, label: str, current, options: list[str] | None, *, allow_clear: bool = True):
        opts = f" [{'/'.join(options)}]" if options else ""
        while True:
            v = self.ask(f"  {label} ({current if current not in (None, '') else '–'}){opts}: ")
            if v is None or v.strip() == "":
                return current
            v = v.strip()
            if v == "-" and allow_clear:
                return None
            if options is None or v in options:
                return v
            self.say(f"  not one of: {', '.join(options)}")

    def edit(self, e: dict) -> None:
        self.say("  Enter keeps a value; '-' clears it.")
        before = {k: e.get(k) for k in ("section", "moneyTopic", "aiTopic", "consumerImpact", "regStatus", "agency")}
        e["section"] = self._choose("section", e["section"], SECTIONS, allow_clear=False)
        mt = self._choose("moneyTopic", e.get("moneyTopic"), MONEY_TOPICS)
        self._set(e, "moneyTopic", mt)
        if e["section"] == "infra":
            self._set(e, "aiTopic", self._choose("aiTopic", e.get("aiTopic") or "chips", AI_TOPICS, allow_clear=False))
        else:
            e.pop("aiTopic", None)
        while True:
            ci = self._choose("consumerImpact 0–10", e["consumerImpact"], None, allow_clear=False)
            try:
                ci = int(ci)
                if 0 <= ci <= 10:
                    e["consumerImpact"] = ci
                    break
            except (TypeError, ValueError):
                pass
            self.say("  a whole number from 0 to 10")
        if e["section"] == "regulation" or e.get("agency"):
            self._set(e, "agency", self._choose("agency", e.get("agency"), AGENCIES))
            self._set(e, "regStatus", self._choose("regStatus", e.get("regStatus"), REG_STATUSES))
        # keep topics in step with moneyTopic / section
        topics = [t for t in e.get("topics", []) if t not in MONEY_TOPICS and t != "regulation"]
        if e.get("moneyTopic"):
            topics.insert(0, e["moneyTopic"])
        if e["section"] == "regulation":
            topics.append("regulation")
        e["topics"] = topics
        after = {k: e.get(k) for k in before}
        if after != before:
            e["classifiedBy"] = "manual"
            flags = e.get(QUEUE_META, {}).get("flags", [])
            if e.get("regStatus") and "needs-regStatus" in flags:
                flags.remove("needs-regStatus")
            self.say("  saved (classifiedBy: manual)")

    @staticmethod
    def _set(e: dict, k: str, v) -> None:
        if v in (None, ""):
            e.pop(k, None)
        else:
            e[k] = v

    # ── loop ────────────────────────────────────────────────────────────────
    def run(self) -> int:
        if not self.queue:
            self.say("Review queue is empty (pipeline/review/queue.json).")
            return 0
        ranked = rank_stories(self.queue)
        n = len(ranked)
        decided: set[int] = set()
        self.say(f"{n} items in the queue, highest score first. Mode: {self.mode}.")
        quit_ = False
        i = 0
        while i < n and not quit_:
            score, e = ranked[i]
            self.show(e, score, i + 1, n)
            while True:
                cmd = self.ask(PROMPT)
                if cmd is None:
                    quit_ = True
                    break
                cmd = cmd.strip()
                if cmd == "a":
                    if self.approve(e):
                        decided.add(id(e))
                        break
                    continue  # stay on the item: fix it with e/n, or s to skip
                if cmd == "r":
                    self.rejected.append(e)
                    decided.add(id(e))
                    self.say("  ✗ rejected")
                    break
                if cmd == "n":
                    self.note(e)
                    continue
                if cmd == "e":
                    self.edit(e)
                    self.show(e, score, i + 1, n)
                    continue
                if cmd == "s":
                    break
                if cmd == "T":
                    for _, e2 in ranked[i:]:
                        if id(e2) not in decided and e2["sourceTier"] == 1:
                            self.say(f"  T1: {e2['headline'][:70]}")
                            if self.approve(e2):
                                decided.add(id(e2))
                    quit_ = True  # T is "approve all remaining Tier 1"; the rest stay queued for next time
                    break
                if cmd == "q":
                    quit_ = True
                    break
                self.say("  ? use a, r, n, e, s, T or q")
            i += 1
        return self.save()

    def save(self) -> int:
        done = {id(x["entry"]) for x in self.approved} | {id(e) for e in self.rejected}
        remaining = [e for e in self.queue if id(e) not in done]
        if self.approved:
            write_json(self.p.stories, self.stories + [x["story"] for x in self.approved])
        write_json(self.p.queue, remaining)
        if self.rejected:
            seen_path = self.p.state / "seen.json"
            doc = read_json(seen_path, {"items": {}}) or {"items": {}}
            stamp = to_et_iso(self.now)
            for e in self.rejected:
                for item_id in e.get(QUEUE_META, {}).get("item_ids", []):
                    doc["items"].setdefault(item_id, stamp)
            doc["items"] = dict(sorted(doc["items"].items()))
            write_json(seen_path, doc)
        self.say("", f"Saved: {len(self.approved)} approved → stories.json, {len(self.rejected)} rejected, {len(remaining)} still queued.")
        if not self.approved:
            return 0
        n = len(self.approved)
        msg = f"news: {n} stories {et_day(self.now)}"
        files = ["content/data/stories.json", "pipeline/review/queue.json"]
        ans = self.ask(f"Commit and push? git add {' '.join(files)}; git commit -m \"{msg}\"; git push [y/N] ")
        if (ans or "").strip().lower() != "y":
            self.say("Not committed. Run pnpm validate, then commit those two files yourself when ready.")
            return 0
        for args in (["add", "--", *files], ["commit", "-m", msg, "--", *files], ["push"]):
            rc = self.git(args, self.p.root)
            if rc != 0:
                self.say(f"git {args[0]} failed (exit {rc}); stopping.")
                return rc
        self.say("Committed and pushed.")
        return 0


def main(argv: list[str] | None = None) -> int:
    import argparse

    ap = argparse.ArgumentParser(prog="python -m pipeline.review", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.parse_args(argv)
    return Session(Paths(), sys.stdin, sys.stdout, run_git).run()


if __name__ == "__main__":
    sys.exit(main())
