import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';

export const metadata: Metadata = {
  title: 'Fintech',
  description: 'Fintech industry news from free newsrooms and trade press.',
};

export default function FintechPage() {
  return (
    <SectionPage
      section="fintech"
      title="Fintech"
      intro="Fintech industry news from free newsrooms and trade press."
    />
  );
}
