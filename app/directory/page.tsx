import type { Metadata } from 'next';
import Link from 'next/link';
import { DirectoryTable } from '@/components/tables/DirectoryTable';
import { Container, InitialsTile, PageTitle, SampleChip } from '@/components/ui';
import { directoryRows, newCompanies } from '@/lib/directory';
import type { Segment } from '@/lib/schema';

export const metadata: Metadata = {
  title: 'Directory',
  description:
    'US fintech companies and banks, starting from public lists. Every figure has a numbered footnote to its source.',
};

export default function DirectoryPage() {
  const rows = directoryRows();
  const counts: Partial<Record<Segment, number>> = {};
  rows.forEach((r) => r.segments.forEach((s) => (counts[s] = (counts[s] ?? 0) + 1)));
  const fresh = newCompanies();

  return (
    <Container>
      <PageTitle sub="US fintech companies and banks, starting from public lists. Most figures haven't been researched yet; we fill them in from sources over time. Every figure has a numbered footnote to its source.">
        Directory
      </PageTitle>

      {fresh.length > 0 && (
        <section aria-labelledby="new-companies" className="border-rule mb-10 rounded-[4px] border p-5">
          <h2 id="new-companies" className="border-rule text-ink-2 border-b pb-3 text-[15px] font-semibold">
            New Companies
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fresh.map((c) => (
              <li key={c.slug}>
                <Link href={`/directory/${c.slug}`} className="hover:text-gold-ink flex items-center gap-3">
                  <InitialsTile text={c.initials} size={40} />
                  <span>
                    <span className="block font-semibold">{c.name}</span>
                    <span className="text-meta text-ink-3 flex items-center gap-2">
                      <time dateTime={c.addedAt}>{c.addedLabel}</time>
                      {c.sample && <SampleChip />}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DirectoryTable initialRows={rows.slice(0, 50)} total={rows.length} segmentCounts={counts} />

      <p className="text-meta text-ink-3 mt-8 max-w-3xl">
        <span className="text-ink-2 font-medium">Not public</span> means we checked and the company
        doesn&rsquo;t disclose the figure.{' '}
        <span className="text-ink-2 font-medium italic">Not yet sourced</span> means nobody has researched it
        yet. Segments marked &ldquo;auto&rdquo; were assigned from keywords. See the{' '}
        <Link href="/about#methodology" className="text-gold-ink underline underline-offset-2">
          methodology
        </Link>
        .
      </p>
    </Container>
  );
}
