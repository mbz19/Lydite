import type { Metadata } from 'next';
import { NewsList } from '@/components/news/NewsList';
import { Container, PageTitle } from '@/components/ui';
import { storiesNewestFirst, toCard } from '@/lib/news';
import { isCredit } from '@/lib/personalFinance';

export const metadata: Metadata = {
  title: 'Credit',
  description:
    'Personal finance news on credit cards, credit scores, loans and mortgages, and student loans.',
};

export default function CreditPage() {
  const items = storiesNewestFirst('money').filter(isCredit).map(toCard);
  return (
    <Container>
      <PageTitle sub="Credit cards, credit scores, loans and mortgages, and student loans. A part of Your Money.">
        Credit
      </PageTitle>
      <NewsList items={items} kind="credit" />
    </Container>
  );
}
