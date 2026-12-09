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

/** News sub-nav order (§5.2): personal finance and fintech lead. */
export const NEWS_SUBNAV: NavItem[] = [
  { href: '/', label: 'Today' },
  { href: '/news/money', label: 'Your Money' },
  { href: '/news/fintech', label: 'Fintech' },
  { href: '/news/regulation', label: 'Regulation' },
  { href: '/news/companies', label: 'Companies' },
  { href: '/news/papers', label: 'Papers' },
  { href: '/news/ai-tech', label: 'AI & Tech' },
  { href: '/news/on-x', label: 'On X' },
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
