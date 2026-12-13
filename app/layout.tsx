import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from 'next/font/google';
import './globals.css';
import { NewsletterBar, NLBAR_HEAD_SCRIPT } from '@/components/NewsletterBar';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { siteConfig } from '@/site.config';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-newsreader',
  display: 'swap',
});
/**
 * Merik's notes only (Newsreader italic 400, 24 kB). Preloaded: notes sit in the Today lead and section lists, and
 * without the preload a compressed page paints the note in the fallback italic first, which wraps differently and
 * shifts everything below it when the face swaps in (phase 8).
 */
const newsreaderItalic = Newsreader({
  subsets: ['latin'],
  weight: '400',
  style: 'italic',
  variable: '--font-newsreader-italic',
  display: 'swap',
});
const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-sans',
  display: 'swap',
});
const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — personal finance and fintech news`,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  openGraph: {
    siteName: siteConfig.name,
    locale: siteConfig.locale,
    type: 'website',
    title: siteConfig.name,
    description: siteConfig.description,
  },
  twitter: { card: 'summary' },
  alternates: { types: { 'application/rss+xml': [{ url: '/rss.xml', title: 'Lydite posts' }] } },
};

export const viewport: Viewport = { themeColor: '#FFFFFF' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${newsreaderItalic.variable} ${plexSans.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Hide the newsletter bar for subscribers before first paint (no layout shift). */}
        <script dangerouslySetInnerHTML={{ __html: NLBAR_HEAD_SCRIPT }} />
      </head>
      <body>
        <a
          href="#main"
          className="focus:bg-paper sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <NewsletterBar />
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
