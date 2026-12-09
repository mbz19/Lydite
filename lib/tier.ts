/**
 * Tool tiers are derived, never entered (§5.9, §8.4).
 * 80+ and regulated → S; 80+ and not regulated → A (capped); 60–79 → A; 40–59 → B; 20–39 → C; <20 → D.
 */
import type { Tier, Tool } from './schema';

export function computeTier(total: number, regulatedProvider: boolean): Tier {
  if (total >= 80) return regulatedProvider ? 'S' : 'A';
  if (total >= 60) return 'A';
  if (total >= 40) return 'B';
  if (total >= 20) return 'C';
  return 'D';
}

export function sumPoints(points: Tool['points']): number {
  return points.reach + points.independent + points.transparency;
}

export const TIER_BG: Record<Tier, string> = {
  S: 'var(--tier-s)',
  A: 'var(--tier-a)',
  B: 'var(--tier-b)',
  C: 'var(--tier-c)',
  D: 'var(--tier-d)',
};
