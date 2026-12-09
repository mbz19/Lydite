import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Container } from '@/components/ui';
import { COPY, type CopyKey } from '@/content/copy';
import { Copy, inline } from '@/lib/copyRender';

export const metadata: Metadata = {
  title: 'About & Methodology',
  description:
    'What Lydite is, how stories are found, written and checked, what the labels mean, and how the Directory, Deals and Tools are researched.',
};

const SECTIONS: { id: string; k: CopyKey; nav: string }[] = [
  { id: 'about', k: '8.1', nav: 'About' },
  { id: 'process', k: '8.2', nav: 'Publishing Process' },
  { id: 'labels', k: '8.3', nav: 'Labels' },
  { id: 'methodology', k: '8.4', nav: 'Methodology' },
  { id: 'sources', k: '8.5', nav: 'Sources & Coverage' },
  { id: 'disclosures', k: '8.6', nav: 'Limits & Disclosures' },
];

/**
 * §8.3 as a term/definition list (layout from the reference). Words are verbatim from content/copy.ts;
 * only the parentheses around each definition are dropped for display.
 */
function Labels() {
  const groups = COPY['8.3'].body
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^\*\*(.+?):\*\*\s*(.*)$/);
      if (!m) return { title: '', items: [{ term: line, def: '' }] };
      const [, title, rest] = m;
      const parts = rest.split(' · ');
      const items = parts.map((p) => {
        const d = p.match(/^(.+?) \((.+)\)\.?$/);
        return d ? { term: d[1], def: d[2] } : { term: p.replace(/\.$/, ''), def: '' };
      });
      // A group with one item and no parenthetical is a definition in its own right ("Partly verified: …").
      if (items.length === 1 && !items[0].def) return { title, items: [], text: rest };
      return { title, items };
    });
  return (
    <div className="space-y-8">
      {groups.map((g, i) => (
        <div key={i}>
          <h3 className="text-ink-3 mb-2 text-[15px] font-semibold">{g.title}</h3>
          {'text' in g && g.text ? (
            <p className="text-ink-2 text-[17px] leading-[28px]">{inline(g.text)}</p>
          ) : g.items.every((it) => !it.def) ? (
            <ul className="flex flex-wrap gap-2">
              {g.items.map((it) => (
                <li
                  key={it.term}
                  className="border-rule text-ink rounded-[4px] border px-2.5 py-1 text-[15px] font-medium"
                >
                  {it.term}
                </li>
              ))}
            </ul>
          ) : (
            <dl className="divide-rule divide-y">
              {g.items.map((it) => (
                <div key={it.term} className="grid gap-1 py-2.5 sm:grid-cols-[180px_1fr] sm:gap-6">
                  <dt className="text-ink text-[16px] font-semibold">{it.term}</dt>
                  <dd className="text-ink-2 text-[16px] leading-[26px]">{it.def}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ))}
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className="border-rule grid scroll-mt-24 gap-4 border-t py-12 md:grid-cols-12 md:gap-8 md:py-16"
    >
      <h2
        id={`${id}-h`}
        className="font-serif text-[32px] leading-[40px] font-medium md:col-span-4 md:text-[40px] md:leading-[48px]"
      >
        {title}
      </h2>
      <div className="max-w-[68ch] md:col-span-8">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <Container>
      <div data-pagefind-body>
        <div className="pt-12 pb-6 md:pt-16">
          <h1 className="md:text-page font-serif text-[44px] leading-[50px] font-medium tracking-[-0.01em]">
            About
          </h1>
          <nav aria-label="On this page" className="no-scrollbar -mx-6 mt-6 overflow-x-auto px-6">
            <ul className="text-ink-2 flex gap-6 text-[15px] whitespace-nowrap">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="hover:text-gold-ink">
                    {s.nav}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        {SECTIONS.map((s) => (
          <Section key={s.id} id={s.id} title={COPY[s.k].title}>
            {s.k === '8.3' ? <Labels /> : <Copy k={s.k} />}
          </Section>
        ))}
      </div>
    </Container>
  );
}
