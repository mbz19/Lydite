import type { Metadata } from 'next';
import Link from 'next/link';
import { NewsList } from '@/components/news/NewsList';
import { Container, PageTitle } from '@/components/ui';
import { storiesNewestFirst, toCard } from '@/lib/news';
import { isFintech } from '@/lib/personalFinance';

export const metadata: Metadata = {
  title: 'Fintech',
  description: 'News from fintech companies and banks: funding, launches, payments, lending and crypto.',
};

export default function FintechPage() {
  const items = storiesNewestFirst('money').filter(isFintech).map(toCard);
  return (
    <Container>
      <PageTitle
        sub={
          <>
            News from fintech companies and banks: funding, launches, payments, lending and crypto. Company
            profiles are in the <Link href="/directory?desk=pf">Directory under Personal Finance</Link>.
          </>
        }
      >
        Fintech
      </PageTitle>
      <NewsList items={items} kind="fintech" />
    </Container>
  );
}
