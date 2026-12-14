"""pipeline/rank.py must score exactly like lib/rank.ts (the review CLI orders the queue with it)."""
import json
import shutil
import subprocess

import pytest

from pipeline.common import REPO
from pipeline.rank import score

LATEST = "2026-12-08T16:00:00-05:00"
CASES = [
    {
        "slug": f"{section}-{ai}-{tier}-{hours}",
        "section": section,
        "aiInvolved": ai,
        "sourceTier": tier,
        "consumerImpact": impact,
        "publishedAt": f"2026-12-08T{16 - hours:02d}:00:00-05:00",
    }
    for section in ["infra", "models", "papers", "money", "regulation", "on-x"]
    for ai in [True, False]
    for tier, impact, hours in [(1, 0, 0), (2, 7, 5), (3, 10, 13)]
] + [{"slug": "override", "section": "money", "aiInvolved": True, "sourceTier": 1, "consumerImpact": 3, "publishedAt": LATEST, "rank": 999}]


def test_ai_bonus_only_on_personal_finance():
    base = {"sourceTier": 1, "consumerImpact": 0, "publishedAt": LATEST}
    assert score({**base, "section": "money", "aiInvolved": True}, LATEST) - score({**base, "section": "money", "aiInvolved": False}, LATEST) == 10
    assert score({**base, "section": "infra", "aiInvolved": True}, LATEST) == score({**base, "section": "infra", "aiInvolved": False}, LATEST)


@pytest.mark.skipif(not (REPO / "node_modules" / ".bin" / "tsx").exists() or not shutil.which("node"), reason="needs node + tsx")
def test_matches_lib_rank_ts():
    script = (
        "import { score } from './lib/rank';"
        f"let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{{console.log(JSON.stringify(JSON.parse(s).map(x=>score(x,'{LATEST}'))))}});"
    )
    r = subprocess.run(
        [str(REPO / "node_modules" / ".bin" / "tsx"), "--eval", script],
        input=json.dumps(CASES), capture_output=True, text=True, cwd=REPO, timeout=60,
    )
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout) == [score(c, LATEST) for c in CASES]
