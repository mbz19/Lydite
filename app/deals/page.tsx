import type { Metadata } from 'next';
import { DealsTable } from '@/components/tables/DealsTable';
import { Container, PageTitle } from '@/components/ui';
import { dealRows } from '@/lib/directory';

export const metadata: Metadata = {
  title: 'Deals',
  description:
    'Raises, acquisitions, mergers, IPOs, partnerships and charters in US consumer fintech, sourced from announcements and filings.',
};

export default function DealsPage() {
  return (
    <Container>
      <PageTitle sub="Raises, acquisitions, IPOs, partnerships and charters. Each comes from a company announcement, an investor's own page, a filing or an established newsroom.">
        Deals
      </PageTitle>
      <div data-pagefind-body>
        <DealsTable rows={dealRows()} />
      </div>
    </Container>
  );
}
