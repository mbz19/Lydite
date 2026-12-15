'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Logo } from './Logo';
import { SearchBox } from './SearchBox';
import { MAIN_NAV, activeMain, subnavState } from '@/lib/nav';
import { siteConfig } from '@/site.config';

export function SiteHeader() {
  const pathname = usePathname() ?? '/';
  const main = activeMain(pathname);
  const sub = subnavState(pathname);
  const [open, setOpen] = useState(false);
  // On narrow screens the sub-nav scrolls sideways; bring the active tab (e.g. AI & Tech, On X) into view.
  const subRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ul = subRef.current;
    const a = ul?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!ul || !a) return;
    const li = a.parentElement!;
    if (li.offsetLeft + li.offsetWidth > ul.scrollLeft + ul.clientWidth || li.offsetLeft < ul.scrollLeft)
      ul.scrollLeft = li.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2;
  }, [pathname]);
  // Close the mobile menu when the route changes (derived during render, no effect needed).
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }

  const feedback = `mailto:${siteConfig.feedbackEmail}?subject=${encodeURIComponent('Lydite feedback')}`;

  return (
    <header className="border-rule border-b">
      <div className="mx-auto flex h-16 max-w-[1248px] items-center gap-8 px-6">
        <Link href="/" aria-label="Lydite, home" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-7 text-[16px]">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="nav-link"
                  aria-current={main === item.href ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto hidden items-center gap-4 lg:flex">
          <SearchBox />
          <a
            href={feedback}
            className="border-ink hover:bg-wash h-9 rounded-[4px] border px-4 text-[15px] leading-[34px] font-medium"
          >
            Feedback
          </a>
        </div>
        <button
          type="button"
          className="border-rule ml-auto h-9 rounded-[4px] border px-3 text-[15px] lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>

      {open && (
        <div id="mobile-menu" className="border-rule border-t px-6 pt-3 pb-5 lg:hidden">
          <nav aria-label="Main mobile">
            <ul className="flex flex-col">
              {MAIN_NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={main === item.href ? 'page' : undefined}
                    className={`border-rule block border-b py-3 text-[17px] ${
                      main === item.href
                        ? 'text-ink pl-3 font-medium shadow-[inset_3px_0_0_var(--gold)]'
                        : 'text-ink-2'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-4 flex flex-col gap-3">
            <SearchBox mobile />
            <a
              href={feedback}
              className="border-ink h-10 rounded-[4px] border text-center text-[15px] leading-[38px] font-medium"
            >
              Feedback
            </a>
          </div>
        </div>
      )}

      {sub.nav && (
        <div className="border-rule border-t">
          <nav
            aria-label={sub.nav === 'pf' ? 'Personal Finance sections' : 'News sections'}
            className="mx-auto max-w-[1248px] px-6"
          >
            <ul
              ref={subRef}
              className="no-scrollbar relative -mb-px flex gap-7 overflow-x-auto py-3 text-[16px] whitespace-nowrap"
            >
              {sub.items.map((item) => (
                <li key={item.href} className="pb-[10px]">
                  <Link
                    href={item.href}
                    className="nav-link"
                    aria-current={sub.active === item.href ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </header>
  );
}
