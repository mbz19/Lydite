import type { Metadata } from 'next';
import { AlertsRail } from '@/components/news/AlertsRail';
import { SectionPage } from '@/components/news/SectionPage';

export const metadata: Metadata = {
  title: 'Your Money',
  description:
    'Personal finance news for Americans: rates, cards, credit, loans, taxes, retirement and scams.',
};

export default function MoneyPage() {
  return (
    <SectionPage
      section="money"
      title="Your Money"
      intro="Personal finance news: rates, cards, credit scores, loans, taxes, retirement and scams."
      rail={<AlertsRail />}
    />
  );
}
