/**
 * Ranking for News · Today (§5.2). The pipeline mirrors this file in Python; keep them in step.
 *
 *   score = recency + sourceTier + sectionWeight + aiBonus + consumerImpact
 *   recency = round(40 × max(0, 1 − hoursOld / 24)), hoursOld measured from the latest publishedAt in the data
 *
 * A story's stored `rank` is an explicit score override: when present it is used as the score.
 */
import type { NewsSection, Story } from './schema';
import { hoursBetween } from './dates';

export const SOURCE_TIER_POINTS: Record<1 | 2 | 3, number> = { 1: 20, 2: 15, 3: 8 };
/**
 * Phase 1 of the AI-infrastructure pivot is a rename only: infra takes fintech's weight and quota slot, models
 * takes ai-tech's weight and cap. Phase 2 sets the real numbers.
 */
export const SECTION_WEIGHT: Record<NewsSection, number> = {
  money: 25,
  infra: 20,
  regulation: 15,
  models: 8,
  papers: 5,
  'on-x': 0,
};
export const AI_BONUS = 10;
export const QUOTA = { money: 2, infra: 1 } as const;
/** At most this many Models & Labs stories in Today's slots 1–5 (applied after the quota swap). */
export const MODELS_TOP_CAP = 1;
/** At most this many Models & Labs stories in the "Rest of Today" carousel. */
export const MODELS_CAROUSEL_CAP = 3;

export type RankInput = Pick<
  Story,
  'slug' | 'section' | 'publishedAt' | 'sourceTier' | 'aiInvolved' | 'consumerImpact' | 'rank'
>;

export interface ScoreParts {
  recency: number;
  sourceTier: number;
  sectionWeight: number;
  aiBonus: number;
  consumerImpact: number;
  total: number;
  override: boolean;
}

export function scoreParts(s: RankInput, latestIso: string): ScoreParts {
  const hoursOld = Math.max(0, hoursBetween(s.publishedAt, latestIso));
  const recency = Math.round(40 * Math.max(0, 1 - hoursOld / 24));
  const parts = {
    recency,
    sourceTier: SOURCE_TIER_POINTS[s.sourceTier],
    sectionWeight: SECTION_WEIGHT[s.section],
    aiBonus: s.aiInvolved ? AI_BONUS : 0,
    consumerImpact: s.consumerImpact,
  };
  const computed =
    parts.recency + parts.sourceTier + parts.sectionWeight + parts.aiBonus + parts.consumerImpact;
  const override = typeof s.rank === 'number';
  return { ...parts, total: override ? (s.rank as number) : computed, override };
}

export function score(s: RankInput, latestIso: string): number {
  return scoreParts(s, latestIso).total;
}

/** Score desc, then publishedAt desc (newer first), then slug asc. */
export function compareRanked<T extends RankInput>(
  a: T & { score: number },
  b: T & { score: number },
): number {
  if (b.score !== a.score) return b.score - a.score;
  const t = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  if (t !== 0) return t;
  return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
}

export function rankStories<T extends RankInput>(stories: T[], latestIso: string): (T & { score: number })[] {
  return stories.map((s) => ({ ...s, score: score(s, latestIso) })).sort(compareRanked);
}

/**
 * Select Today's slots 1–5 from the day's stories.
 * Take the 5 highest scores. While fewer than 2 Your Money (or fewer than 1 AI Infrastructure) stories are in, and
 * the day has more, swap out the lowest-scoring story that doesn't satisfy a quota for the highest-scoring story
 * that does. Then cap Models & Labs at 1: swap the lowest-scoring extras for the next-highest other stories. Then sort the 5 by score. Slot 1 is the top story.
 */
export function selectTop5<T extends RankInput>(
  dayStories: T[],
  latestIso: string,
  size = 5,
): (T & { score: number })[] {
  const ranked = rankStories(dayStories, latestIso);
  const top = ranked.slice(0, size);
  const rest = ranked.slice(size);

  const count = (sec: NewsSection) => top.filter((s) => s.section === sec).length;

  for (;;) {
    const needMoney = count('money') < QUOTA.money;
    const needInfra = count('infra') < QUOTA.infra;
    if (!needMoney && !needInfra) break;

    // Highest-scoring candidate that fills an unmet quota (rest is already sorted best-first).
    const candIdx = rest.findIndex(
      (s) => (needMoney && s.section === 'money') || (needInfra && s.section === 'infra'),
    );
    if (candIdx === -1) break;

    // Lowest-scoring story in the top whose removal doesn't break a quota it currently satisfies.
    let victimIdx = -1;
    for (let i = top.length - 1; i >= 0; i--) {
      const s = top[i];
      const satisfiesQuota =
        (s.section === 'money' && count('money') <= QUOTA.money) ||
        (s.section === 'infra' && count('infra') <= QUOTA.infra);
      if (!satisfiesQuota) {
        victimIdx = i;
        break;
      }
    }
    if (victimIdx === -1) break;

    const [cand] = rest.splice(candIdx, 1);
    const [victim] = top.splice(victimIdx, 1, cand);
    rest.push(victim);
    rest.sort(compareRanked);
    top.sort(compareRanked);
  }

  // Models & Labs cap. Replacing a models story never removes a money/infra story, so quotas still hold.
  while (count('models') > MODELS_TOP_CAP) {
    const candIdx = rest.findIndex((s) => s.section !== 'models');
    if (candIdx === -1) break;
    let victimIdx = -1;
    for (let i = top.length - 1; i >= 0; i--) {
      if (top[i].section === 'models') {
        victimIdx = i;
        break;
      }
    }
    const [cand] = rest.splice(candIdx, 1);
    const [victim] = top.splice(victimIdx, 1, cand);
    rest.push(victim);
    rest.sort(compareRanked);
    top.sort(compareRanked);
  }

  return top.sort(compareRanked);
}
