import { SECTION_LABELS, SECTION_PATHS } from './labels';
import { PF_GROUP_LABELS, PF_GROUP_PATHS } from './personalFinance';

export interface NavItem {
  href: string;
  label: string;
}

/**
 * Main nav order: News · Posts · Deals · Directory · Personal Finance · About. Personal Finance replaced Playbook in
 * pivot Phase 6; the Playbook is one of its sub-tabs.
 */
export const MAIN_NAV: NavItem[] = [
  { href: '/', label: 'News' },
  { href: '/posts', label: 'Posts' },
  { href: '/deals', label: 'Deals' },
  { href: '/directory', label: 'Directory' },
  { href: '/personal-finance', label: 'Personal Finance' },
  { href: '/about', label: 'About' },
];

/** News sub-nav: the AI-infrastructure desk (pivot, 2026-12-14). Your Money and Regulation moved to Personal Finance. */
export const NEWS_SUBNAV: NavItem[] = [
  { href: '/', label: 'Today' },
  { href: SECTION_PATHS.infra, label: SECTION_LABELS.infra },
  { href: SECTION_PATHS.models, label: SECTION_LABELS.models },
  { href: SECTION_PATHS.papers, label: SECTION_LABELS.papers },
  { href: SECTION_PATHS['on-x'], label: SECTION_LABELS['on-x'] },
];

/**
 * Personal Finance sub-nav (pivot Phase 6). Your Money, Regulation and the Playbook keep their URLs so no published
 * link breaks; Credit and Fintech are new pages under /personal-finance.
 */
export const PF_SUBNAV: NavItem[] = [
  { href: '/personal-finance', label: 'Overview' },
  { href: PF_GROUP_PATHS.money, label: PF_GROUP_LABELS.money },
  { href: PF_GROUP_PATHS.credit, label: PF_GROUP_LABELS.credit },
  { href: PF_GROUP_PATHS.fintech, label: PF_GROUP_LABELS.fintech },
  { href: PF_GROUP_PATHS.regulation, label: PF_GROUP_LABELS.regulation },
  { href: '/playbook', label: 'Playbook' },
];

/** Pages that belong to Personal Finance, whatever their URL prefix. */
export function isPersonalFinancePath(pathname: string): boolean {
  const p = normalize(pathname);
  return (
    p === '/personal-finance' ||
    p.startsWith('/personal-finance/') ||
    p === PF_GROUP_PATHS.money ||
    p === PF_GROUP_PATHS.regulation ||
    p === '/playbook' ||
    p.startsWith('/playbook/')
  );
}

/** Which main-nav item is active for a pathname. */
export function activeMain(pathname: string): string | null {
  const p = normalize(pathname);
  if (isPersonalFinancePath(p)) return '/personal-finance';
  if (p === '/' || p.startsWith('/news') || p.startsWith('/topics')) return '/';
  for (const item of MAIN_NAV) {
    if (item.href !== '/' && (p === item.href || p.startsWith(item.href + '/'))) return item.href;
  }
  return null;
}

/** Which sub-nav to show (News or Personal Finance), its items, and the active tab. */
export function subnavState(pathname: string): {
  nav: 'news' | 'pf' | null;
  items: NavItem[];
  active: string | null;
} {
  const p = normalize(pathname);
  if (isPersonalFinancePath(p)) {
    // The Playbook tab stays active on /playbook/tools and method pages.
    const hit =
      PF_SUBNAV.find((n) => p === n.href) ?? (p.startsWith('/playbook') ? PF_SUBNAV.at(-1) : undefined);
    return { nav: 'pf', items: PF_SUBNAV, active: hit?.href ?? null };
  }
  if (p === '/') return { nav: 'news', items: NEWS_SUBNAV, active: '/' };
  if (p.startsWith('/news')) {
    const hit = NEWS_SUBNAV.find((n) => n.href !== '/' && p === n.href);
    return { nav: 'news', items: NEWS_SUBNAV, active: hit ? hit.href : null };
  }
  return { nav: null, items: [], active: null };
}

export function normalize(pathname: string): string {
  if (!pathname) return '/';
  const noHtml = pathname.replace(/\.html$/, '').replace(/\/index$/, '');
  return noHtml.length > 1 ? noHtml.replace(/\/+$/, '') || '/' : '/';
}
