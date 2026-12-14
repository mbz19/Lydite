import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';

// Intro text is provisional until the Phase 3 copy pass.
export const metadata: Metadata = {
  title: 'Models & Labs',
  description: 'News about AI models and the labs that build them.',
};

export default function ModelsPage() {
  return (
    <SectionPage
      section="models"
      title="Models & Labs"
      intro="News about AI models and the labs that build them."
    />
  );
}
