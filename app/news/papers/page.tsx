import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';

export const metadata: Metadata = {
  title: 'Papers',
  description: 'Research on AI in consumer finance from arXiv, SSRN and journals.',
};

export default function PapersPage() {
  return (
    <SectionPage
      section="papers"
      title="Papers"
      intro="Research on AI in consumer finance from arXiv, SSRN and peer-reviewed journals."
    />
  );
}
