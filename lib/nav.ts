import { SECTION_LABELS, SECTION_PATHS } from './labels';

export interface NavItem {
  href: string;
  label: string;
}

/** Main nav order (§4): News · Posts · Deals · Directory · Playbook · About. */
export const MAIN_NAV: NavItem[] = [
  { href: '/', label: 'News' },
  { href: '/posts', label: 'Posts' },
  { href: '/deals', label: 'Deals' },
  { href: '/directory', label: 'Directory' },
  { href: '/playbook', label: 'Playbook' },
  { href: '/about', label: 'About' },
];

/**
 * News sub-nav order: AI infrastructure leads (pivot, 2026-12-14). Personal Finance (Your Money, Regulation) stays
 * here until Phase 6 gives it its own nav item and sub-tabs.
 */
export const NEWS_SUBNAV: NavItem[] = [
  { href: '/', label: 'Today' },
  { href: SECTION_PATHS.infra, label: SECTION_LABELS.infra },
  { href: SECTION_PATHS.models, label: SECTION_LABELS.models },
  { href: SECTION_PATHS.papers, label: SECTION_LABELS.papers },
  { href: SECTION_PATHS.money, label: SECTION_LABELS.money },
  { href: SECTION_PATHS.regulation, label: SECTION_LABELS.regulation },
  { href: SECTION_PATHS['on-x'], label: SECTION_LABELS['on-x'] },
];

export const NEWS_SECTION_PATHS = NEWS_SUBNAV.map((n) => n.href);

/** Which main-nav item is active for a pathname. */
export function activeMain(pathname: string): string | null {
  const p = normalize(pathname);
  if (p === '/' || p.startsWith('/news') || p.startsWith('/topics')) return '/';
  for (const item of MAIN_NAV) {
    if (item.href !== '/' && (p === item.href || p.startsWith(item.href + '/'))) return item.href;
  }
  return null;
}

/** Whether to show the News sub-nav, and which tab is active. */
export function newsSubnavState(pathname: string): { show: boolean; active: string | null } {
  const p = normalize(pathname);
  if (p === '/') return { show: true, active: '/' };
  if (p.startsWith('/news')) {
    const hit = NEWS_SUBNAV.find((n) => n.href !== '/' && p === n.href);
    return { show: true, active: hit ? hit.href : null };
  }
  return { show: false, active: null };
}

export function normalize(pathname: string): string {
  if (!pathname) return '/';
  const noHtml = pathname.replace(/\.html$/, '').replace(/\/index$/, '');
  return noHtml.length > 1 ? noHtml.replace(/\/+$/, '') || '/' : '/';
}
