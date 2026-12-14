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
import { deskOf } from './labels';

export const SOURCE_TIER_POINTS: Record<1 | 2 | 3, number> = { 1: 20, 2: 15, 3: 8 };
/**
 * Section weights (AI-infrastructure pivot, Phase 2, 2026-12-14). AI Infrastructure leads; Personal Finance stays
 * visible but light. consumerImpact (0–10) still lifts consumer stories, so money/regulation sit below models.
 */
export const SECTION_WEIGHT: Record<NewsSection, number> = {
  infra: 30,
  models: 15,
  regulation: 12,
  money: 10,
  papers: 8,
  'on-x': 0,
};
/** An AI angle lifts a Personal Finance story only: on the AI desk every story is about AI, so it would add nothing. */
export const AI_BONUS = 10;

/** Groups that Today's limits apply to. Personal Finance = the `pf` desk (Your Money + Regulation). */
export type RankGroup = 'infra' | 'models' | 'pf' | 'other';
export function groupOf(section: NewsSection): RankGroup {
  if (section === 'infra' || section === 'models') return section;
  return deskOf(section) === 'pf' ? 'pf' : 'other';
}

/**
 * Today's slots 1–5: at least `min` AI Infrastructure stories when the day has them; at most `max` of the capped
 * groups when the day has something else to put in. Applied in that order (quota, then caps).
 */
export const TOP5_RULES = {
  min: { infra: 3 } as Partial<Record<RankGroup, number>>,
  max: { pf: 1, models: 1 } as Partial<Record<RankGroup, number>>,
};
/** "Rest of Today" carousel caps (the newest stories of each capped group are kept). */
export const CAROUSEL_CAPS: Partial<Record<RankGroup, number>> = { models: 3, pf: 2 };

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
    aiBonus: s.aiInvolved && deskOf(s.section) === 'pf' ? AI_BONUS : 0,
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
 * 1. Take the 5 highest scores.
 * 2. Quota: while fewer than TOP5_RULES.min.infra AI Infrastructure stories are in and the day has more, swap the
 *    lowest-scoring non-infra story for the highest-scoring infra story left.
 * 3. Caps: while a capped group (Personal Finance, Models & Labs) is over its max, swap its lowest-scoring story for
 *    the highest-scoring story left that belongs to no full group. Caps never remove an infra story, so the quota
 *    still holds. With nothing to swap in, the extra stays (a thin day still fills its slots).
 * 4. Sort the 5 by score (ties: newer first, then slug). Slot 1 is the top story.
 */
export function selectTop5<T extends RankInput>(
  dayStories: T[],
  latestIso: string,
  size = 5,
  rules = TOP5_RULES,
): (T & { score: number })[] {
  const ranked = rankStories(dayStories, latestIso);
  const top = ranked.slice(0, size);
  const rest = ranked.slice(size);
  const count = (g: RankGroup) => top.filter((s) => groupOf(s.section) === g).length;
  const swap = (victimIdx: number, candIdx: number) => {
    const [cand] = rest.splice(candIdx, 1);
    const [victim] = top.splice(victimIdx, 1, cand);
    rest.push(victim);
    rest.sort(compareRanked);
    top.sort(compareRanked);
  };
  const lowestIn = (test: (g: RankGroup) => boolean) => {
    for (let i = top.length - 1; i >= 0; i--) if (test(groupOf(top[i].section))) return i;
    return -1;
  };

  // 2. Quota.
  for (const [g, min] of Object.entries(rules.min) as [RankGroup, number][]) {
    while (count(g) < min) {
      const candIdx = rest.findIndex((s) => groupOf(s.section) === g);
      const victimIdx = lowestIn((x) => x !== g && !(x in rules.min));
      if (candIdx === -1 || victimIdx === -1) break;
      swap(victimIdx, candIdx);
    }
  }

  // 3. Caps.
  const full = (g: RankGroup) => g in rules.max && count(g) >= (rules.max[g] as number);
  for (const [g, max] of Object.entries(rules.max) as [RankGroup, number][]) {
    while (count(g) > max) {
      const candIdx = rest.findIndex((s) => groupOf(s.section) !== g && !full(groupOf(s.section)));
      if (candIdx === -1) break;
      swap(
        lowestIn((x) => x === g),
        candIdx,
      );
    }
  }

  return top.sort(compareRanked);
}
