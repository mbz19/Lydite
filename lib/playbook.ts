/** Playbook view models (build time). */
import { getMethods, getTools } from './data';
import { formatDateMedium } from './dates';
import { STAGE_ORDER } from './labels';
import { storiesNewestFirst, toCard, type StoryCard } from './news';
import type { Method, MethodStage, Tier, Tool } from './schema';
import { computeTier } from './tier';

export function methodsByStage(): { stage: MethodStage; methods: Method[] }[] {
  const all = getMethods();
  return STAGE_ORDER.map((stage) => ({ stage, methods: all.filter((m) => m.stage === stage) }));
}

/** Newest stories tagged with any method (Latest strip), with the first method's name as the tag. */
export function latestMethodStories(n = 3): (StoryCard & { methodSlug: string; methodName: string })[] {
  const methods = new Map(getMethods().map((m) => [m.slug, m]));
  return storiesNewestFirst()
    .filter((s) => (s.methods ?? []).some((m) => methods.has(m)))
    .slice(0, n)
    .map((s) => {
      const m = methods.get(s.methods!.find((x) => methods.has(x))!)!;
      return { ...toCard(s), methodSlug: m.slug, methodName: m.name };
    });
}

export function storiesForMethod(slug: string): StoryCard[] {
  return storiesNewestFirst()
    .filter((s) => s.methods?.includes(slug))
    .map(toCard);
}

export interface ToolRow {
  slug: string;
  name: string;
  does: string;
  segment: Tool['segment'];
  tier: Tier;
  /** True when 80+ but capped at A because the provider isn't regulated. */
  capped: boolean;
  points: Tool['points'];
  total: number;
  regulatedProvider: boolean;
  lastChecked: string;
  lastCheckedLabel: string;
  sample: boolean;
}

/** Tools sorted by total desc. The tier always comes from `computeTier` (invariant 6 also checks the stored value). */
export function toolRows(): ToolRow[] {
  return getTools()
    .map((t) => ({
      slug: t.slug,
      name: t.name,
      does: t.does,
      segment: t.segment,
      tier: computeTier(t.total, t.regulatedProvider),
      capped: t.total >= 80 && !t.regulatedProvider,
      points: t.points,
      total: t.total,
      regulatedProvider: t.regulatedProvider,
      lastChecked: t.lastChecked,
      lastCheckedLabel: formatDateMedium(t.lastChecked),
      sample: t.sample,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
