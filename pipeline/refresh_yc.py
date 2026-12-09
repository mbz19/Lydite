"""Refresh content/data/companies.yc.json from the open yc-oss dataset (a daily mirror of
Y Combinator's public company directory, industry = Fintech). Usage: python pipeline/refresh_yc.py"""
import json, re, sys, collections, pathlib, urllib.request, datetime
URL = "https://raw.githubusercontent.com/yc-oss/api/main/industries/fintech.json"
out = pathlib.Path(__file__).resolve().parents[1] / "content" / "data" / "companies.yc.json"
d = json.load(urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "Lydite"}), timeout=60))
TODAY = datetime.date.today().isoformat()
AI_TAGS = {"AI","Machine Learning","Generative AI","AI Assistant","Artificial Intelligence","Conversational AI","AIOps","Deep Learning","NLP","Computer Vision"}
AI_RE = re.compile(r"\b(AI|A\.I\.|machine learning|LLM|agent(ic|s)?|GPT|generative|neural)\b", re.I)
def us_hq(locs):
    for l in (locs or "").split(";"):
        l = l.strip()
        if l.endswith("USA"):
            parts = [p.strip() for p in l.split(",")]
            if len(parts) >= 3: return {"city": parts[0], "state": parts[1]}
    return None
KW = {
  "payments":   r"\b(pay|payments?|payouts?|checkout|card(s)?|billpay|invoice|remittance|transfer|wallet|spend|merchant|acquir|stablecoin payments?|agents? (buy|spend|pay))\b",
  "lending":    r"\b(lend(er|ing)?|loans?|mortgage|credit line|underwrit|financing|debt|BNPL|buy now)\b",
  "wealth":     r"\b(invest(ing|ment|or)?s?|trading|stocks?|portfolio|retirement|wealth|brokerage|fund operations|alternative investment|perps)\b",
  "insurance":  r"\b(insur(ance|tech|er)|claims|underwriters?|broker(age)? for insurance|policy holders?)\b",
  "fraud-risk": r"\b(fraud|KYC|AML|anti-money|compliance|identity verification|risk management|sanctions)\b",
  "crypto":     r"\b(crypto|bitcoin|blockchain|web3|DeFi|on-chain|token)\b",
  "banking":    r"\b(neobank|bank(ing)? account|checking|savings|debit|banking)\b",
  "data-infra": r"\b(API|data (layer|platform)|infrastructure|ledger|reconciliation|accounting|developer)\b",
}
SUB = {"Payments":"payments","Credit and Lending":"lending","Insurance":"insurance","Asset Management":"wealth","Banking and Exchange":"banking","Consumer Finance":"banking"}
def segment(x):
    one = x.get("one_liner") or ""
    longd = x.get("long_description") or ""
    tags = " ".join(x.get("tags") or [])
    sub = (x.get("subindustry") or "").replace("Fintech -> ","")
    scores = {}
    for seg, pat in KW.items():
        scores[seg] = 3*len(re.findall(pat, one, re.I)) + len(re.findall(pat, longd, re.I)) + 2*len(re.findall(pat, tags, re.I))
    if sub in SUB: scores[SUB[sub]] = scores.get(SUB[sub],0) + 2
    best = max(scores, key=lambda k: scores[k])
    return best if scores[best] > 0 else "data-infra"
rows = []
for x in d:
    if x.get("status") not in ("Active","Public"): continue
    hq = us_hq(x.get("all_locations"))
    if not hq: continue
    tags = x.get("tags") or []
    text = (x.get("one_liner") or "") + " " + (x.get("long_description") or "")
    ai = bool(set(tags) & AI_TAGS) or bool(AI_RE.search(text))
    consumer = ("Consumer" in " ".join(tags)) or ("Consumer Finance" in (x.get("subindustry") or "")) or ("B2C" in tags) or ("Neobank" in tags)
    yc_url = f"https://www.ycombinator.com/companies/{x['slug']}"
    rows.append({
        "slug": "yc-" + x["slug"],
        "name": x["name"],
        "segment": [segment(x)],
        "audience": "consumer" if consumer else ("business" if "B2B" in tags else "mixed"),
        "aiNative": ai,
        "oneLiner": (x.get("one_liner") or "").strip(),
        "website": x.get("website"),
        "hq": hq,
        "ycBatch": x.get("batch"),
        "teamSize": x.get("team_size"),
        "ycStatus": x.get("status"),
        "ycTags": tags,
        "footnotes": [{"n": 1, "title": f"{x['name']} on Y Combinator's company directory", "url": yc_url, "accessed": TODAY}],
        "fundingTotal": None, "lastRound": None, "partners": [],
        "lastChecked": TODAY,
        "unconfirmed": ["funding", "named customers", "founding year"],
        "source": "yc-directory",
        "sample": False,
    })
rows.sort(key=lambda r: (not r["aiNative"], r["segment"][0], r["name"].lower()))
json.dump(rows, open(out, "w"), indent=2, ensure_ascii=False)
c = collections.Counter(r["segment"][0] for r in rows)
print(len(rows), "US active YC fintechs;", sum(r["aiNative"] for r in rows), "AI-native;", sum(r["audience"]=="consumer" for r in rows), "consumer-facing")
print(c.most_common())
