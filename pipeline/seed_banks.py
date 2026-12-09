"""Pull every active FDIC-insured institution from the FDIC BankFind Suite API
and write content/data/banks.fdic.json. Run locally or in CI:  python pipeline/seed_banks.py [--min-assets-b 1]

ASSET from FDIC is in thousands of dollars. Credit unions are NOT in FDIC data (they are NCUA-insured);
add them later from NCUA quarterly call report data (TODO).
"""
import argparse, json, pathlib, urllib.parse, urllib.request, datetime

API = "https://banks.data.fdic.gov/api/institutions"
FIELDS = "NAME,CERT,CITY,STALP,ASSET,REPDTE,WEBADDR,BKCLASS,CHARTER_CLASS,ACTIVE"

def fetch(min_assets_thousands: int) -> list[dict]:
    rows, offset = [], 0
    while True:
        q = urllib.parse.urlencode({
            "filters": f"ACTIVE:1 AND ASSET:[{min_assets_thousands} TO *]",
            "fields": FIELDS, "sort_by": "ASSET", "sort_order": "DESC",
            "limit": 1000, "offset": offset, "format": "json"})
        req = urllib.request.Request(f"{API}?{q}", headers={"User-Agent": "Lydite directory seeder"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = json.load(r)
        batch = [d["data"] for d in data.get("data", [])]
        rows += batch
        if len(batch) < 1000:
            return rows
        offset += 1000

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-assets-b", type=float, default=0.0, help="minimum total assets in $ billions (0 = all banks)")
    args = ap.parse_args()
    raw = fetch(int(args.min_assets_b * 1_000_000))
    today = datetime.date.today().isoformat()
    out = []
    for d in raw:
        cert = d.get("CERT")
        out.append({
            "slug": f"fdic-{cert}", "name": d.get("NAME"), "charter": d.get("BKCLASS"),
            "hq": {"city": d.get("CITY"), "state": d.get("STALP")},
            "segment": ["incumbents"], "website": d.get("WEBADDR"),
            "assets": {"valueMillions": round((d.get("ASSET") or 0) / 1000), "asOf": d.get("REPDTE"), "footnote": 1},
            "footnotes": [{"n": 1, "title": f"FDIC BankFind, certificate {cert}", "url": f"https://banks.data.fdic.gov/bankfind-suite/bankfind/details/{cert}", "accessed": today}],
            "consumerFacing": "unknown", "lastChecked": today, "source": "fdic", "sample": False})
    path = pathlib.Path(__file__).resolve().parents[1] / "content" / "data" / "banks.fdic.json"
    path.write_text(json.dumps(out, indent=2))
    print(f"wrote {len(out)} institutions to {path}")

if __name__ == "__main__":
    main()
