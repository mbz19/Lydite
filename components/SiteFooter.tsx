import Link from 'next/link';
import { withBase } from '@/lib/basePath';
import { Logo } from './Logo';
import { MAIN_NAV } from '@/lib/nav';
import { siteConfig } from '@/site.config';
import { BUILD_YEAR } from '@/lib/buildInfo';

export function SiteFooter() {
  return (
    <footer className="border-rule mt-24 border-t">
      <div className="mx-auto grid max-w-[1248px] gap-8 px-6 py-12 md:grid-cols-12">
        <div className="md:col-span-5">
          <Logo />
          <p className="text-ink-2 mt-3 max-w-sm text-[15px] leading-6">{siteConfig.tagline}</p>
        </div>
        <nav aria-label="Footer" className="md:col-span-4">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-[15px]">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-ink-2 hover:text-gold-ink">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/about#methodology" className="text-ink-2 hover:text-gold-ink">
                Methodology
              </Link>
            </li>
          </ul>
        </nav>
        <div className="text-[15px] md:col-span-3">
          <p className="font-medium">RSS</p>
          <ul className="mt-2 space-y-2">
            <li>
              <a href={withBase('/rss.xml')} className="text-ink-2 hover:text-gold-ink">
                Posts feed
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-rule border-t">
        <div className="text-meta text-ink-3 mx-auto flex max-w-[1248px] flex-col gap-2 px-6 py-5 md:flex-row md:justify-between">
          <p>For education only. Not financial, investment, tax or legal advice.</p>
          <p>© {BUILD_YEAR} Lydite</p>
        </div>
      </div>
    </footer>
  );
}
