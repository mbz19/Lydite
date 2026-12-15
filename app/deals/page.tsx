import type { Metadata } from 'next';
import { DealsTable } from '@/components/tables/DealsTable';
import { Container, PageTitle } from '@/components/ui';
import { dealRows } from '@/lib/directory';

export const metadata: Metadata = {
  title: 'Deals',
  description:
    'AI infrastructure deals: capacity leases, power purchase agreements, chip supply agreements, capex plans, financings, acquisitions and IPOs, sourced from announcements and filings.',
};

export default function DealsPage() {
  return (
    <Container>
      <PageTitle sub="AI infrastructure deals: capacity leases, power purchase agreements, chip supply agreements, capital spending plans, financings, acquisitions and IPOs. Fintech deals stay under a Personal Finance filter. Each comes from a company announcement, an investor's own page, a filing or an established newsroom.">
        Deals
      </PageTitle>
      <div data-pagefind-body>
        <DealsTable rows={dealRows()} />
      </div>
    </Container>
  );
}
