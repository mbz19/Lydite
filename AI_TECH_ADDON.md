# Lydite — AI & Tech section (amendment to BUILD_PROMPT.md and RSS_PIPELINE.md)

> **When to run:** at the **start of the phase 2 session**, before any phase 2 work.
> **Paste:** *"Read CLAUDE.md, BUILD_PROMPT.md, RSS_PIPELINE.md and AI_TECH_ADDON.md. First apply AI_TECH_ADDON.md: edit BUILD_PROMPT.md and RSS_PIPELINE.md in place exactly as described, update the phase 1 sub-nav, and update CLAUDE.md. Show me the diff of both spec files. Then do Part A phase 2 only, with no other UI."*

---

## 0. Intent

Lydite's core beat stays **personal finance and fintech**. This amendment adds a contained home for broader AI and tech news, plus Merik's own AI commentary. It is deliberately capped and weighted low so it never crowds out the core beat. Every AI & Tech story carries one "Why it matters for your money" line, which ties it back to Lydite's angle.

Merik's own AI essays need no new structure: they're Posts tagged with the `ai` topic.

---

## 1. Edits to BUILD_PROMPT.md

**§4 Routes.** Add, after `/news/papers`:
```
/news/ai-tech             → News · AI & Tech   (broader AI and tech news: model releases, AI policy, Big Tech AI)
```

**§5.2 News · Today.**
- Sub-nav order becomes **Today · Your Money · Fintech · Regulation · Companies · Papers · AI & Tech · On X**. Update the phase 1 header sub-nav to match.
- `sectionWeight` adds **`ai-tech` 8** (between papers 5 and companies 10). Final table: money 25, fintech 20, regulation 15, companies 10, ai-tech 8, papers 5, on-x 0.
- **Cap on slots 1–5:** at most **1** `ai-tech` story. Apply it after the Your Money/Fintech quota swap: if 2 or more `ai-tech` stories are in the top 5, swap the lowest-scoring extras for the next-highest non-`ai-tech` stories. Add test cases for this to the `rank.ts` tests (§12).
- The "Rest of Today" carousel may include `ai-tech` stories, at most 3 of them.

**§5.2 home sections.** The order becomes **Your Money → Fintech → Companies → Regulation → Papers → AI & Tech → On X → Launches**. Add this wireframe after Papers:
```
AI & Tech                                                           AI & Tech →
[ All ][ Models ][ Policy ][ Big Tech ][ Startups ][ Agents ][ Safety & Security ][ Research ]
[src] Headline serif 20                  │ [src] Headline
Dek 1 line ink-2                         │ Dek
↳ Why it matters for your money: one line, ink-2 italic, gold-ink "↳"
Source · time                            │ Source · time
(2 columns × 3 rows)
```
Chips filter on `aiTopic` (§6).

**§5.3 Sub-tabs.** Add **AI & Tech**: same list layout, with the `whyItMatters` line under each dek and the `aiTopic` chips.

**§5.4 Story page.** When `whyItMatters` is present, show it in a wash box right under the dek, labeled "Why it matters for your money".

**§6 Data model.**
```ts
NewsSection   = 'money' | 'fintech' | 'companies' | 'regulation' | 'papers' | 'ai-tech' | 'on-x'
AiTopic       = 'models' | 'policy' | 'big-tech' | 'startups' | 'agents' | 'safety-security' | 'research'   // 'startups' added 2026-12-12 (Merik)
```
Add to `Story`: `aiTopic?: AiTopic`, `whyItMatters?: string /* ≤ 160 chars */`.
Add to `lib/labels.ts`: `ai-tech` → "AI & Tech", and every `AiTopic` label ("Models", "Policy", "Big Tech", "Agents", "Safety & Security", "Research").
Add to topics (`content/topics.ts`): `{ id: 'ai', label: 'AI', provisional: true }`.

**§12 Invariants.** Add:
- **10. AI & Tech completeness.** Every story with `section: 'ai-tech'` has `aiTopic` and a non-empty `whyItMatters` of at most 160 characters. No story in another section may set `aiTopic`.
- Add a broken fixture for invariant 10.

**§7 Seed data.** Add **6 AI & Tech stories** (1 per `aiTopic`), each with `whyItMatters`, 2 of them on the latest day. Raise the story total from 50 to **56**. They follow the same rules as other seed stories: fictional, `sample: true`, `example.com` sources, no real companies. Add **1 seed post** titled "What a new AI model release means for your bank app" (`draft: true`, topic `ai`, 150–300 words), making 4 seed posts. Add its slug to the `pnpm prelaunch` seed-post check.

**§8 Site copy.** Change **§8.2 step 2** to:
> 2. One AI model keeps stories about personal finance, fintech and AI, and removes duplicates.

Change the **§8.5 Sources & Coverage** "Research:" sentence to:
> **Research and AI:** arXiv (quantitative finance, AI, machine learning), peer-reviewed journals, and announcements from major AI labs.

Add these to the revision note at the top of §8: "Revised 2026-12-09: §8.2 step 2, §8.5 Research and AI." The §8 copy-diff test must use the new text.

**§9a Source registry.** Add these rows (all free; the same verification rules apply):

| Tier | Source | Role | Access | Rules / notes |
|---|---|---|---|---|
| 1 | OpenAI, Anthropic, Google DeepMind / Google AI, Meta AI, Microsoft AI, Mistral: official news/blog pages | primary | open | AI & Tech. Company label; mark self-claims (e.g., benchmark results) `company-reported` |
| 1 | NIST AI (AI RMF, AI Safety/Standards news), White House OSTP, FTC AI-related actions | primary | open | AI & Tech (policy). Regulation section if the action targets finance |
| 2 | AP News (Technology) | trade | open | AI & Tech |
| 2 | TechCrunch (AI) | trade | open | AI & Tech |
| 2 | Ars Technica (AI) | trade | verify | AI & Tech |
| 2 | The Verge (AI) | trade | verify | AI & Tech; drop if metered |

**Section mapping rule:** an AI story moves to **`fintech`** (or `money`) whenever it is about a financial product, a bank, a payment, a lender or a consumer's money. `ai-tech` is only for AI news with no direct finance angle. The `whyItMatters` line then explains the indirect link.

---

## 2. Edits to RSS_PIPELINE.md

**§5 Gates.** Add **Lane C, broad AI/tech**: model release, frontier model, open-weights, AI policy, AI executive order, AI Act (US context), AI safety, chips/GPU (only with an AI term), AI agent, plus the lab names above.
**Pass rule** becomes: Lane A match, **or** a `primary` source with section money/regulation, **or** a **Lane C match from a source whose `sections` include `ai-tech`**. Items that pass only through Lane C get `section_hint: ai-tech`.

**§7 Extraction.** `max_candidates` stays 40, with at most **8** of them `ai-tech`, chosen by preliminary score.

**§8 Claude stages.**
- Filter output adds `aiTopic|null`. `section` may be `ai-tech`. The filter applies the section mapping rule above (AI with a finance angle → fintech/money).
- **Daily cap:** at most **5** `ai-tech` stories reach the queue per ET day. Extras are dropped with `drop_reason: ai-tech-cap` (highest `consumerImpact`, then tier, wins).
- **Writer:** for `ai-tech`, also return `whyItMatters` (≤ 160 chars): one plain sentence on how this could affect ordinary Americans' money (prices, jobs, scams, banking apps, investing). It must be supported by the source **or** clearly framed as a possibility ("could", "may"), never stated as fact.
- **Checker:** check `whyItMatters` too. An unsupported factual claim fails it. A clearly hedged possibility passes. If it fails, the writer gets one retry, then the story is dropped.

**§9 Publish.** Map `aiTopic` and `whyItMatters` onto `Story`.

**§12 Tests.** Add fixtures: a lab blog model-release item (passes via Lane C → `ai-tech`), an AI item about a bank's chatbot (maps to `fintech`, not `ai-tech`), 7 AI items in one day (only 5 queue), and a `whyItMatters` with an unhedged unsupported claim (fails check).

---

## 3. Acceptance checks for this amendment

1. Both spec files are edited, and the diff is shown to Merik before phase 2 work begins.
2. The header sub-nav shows AI & Tech in the right position at 375 and 1280 px.
3. Phase 2 tests include the new `rank.ts` cap cases and invariant 10. All pass, and the invariant 10 fixture fails validation as intended.
4. The build log shows 56 seed stories, including 6 `ai-tech`.
5. `CLAUDE.md` gains one line: "AI & Tech is capped (≤1 in Today top 5, ≤5/day in the pipeline; raised 2026-12-12 to ≤15/day queued and ≤10/day published), weighted 8, and every story needs `whyItMatters`; AI news with a finance angle belongs in fintech/money."
