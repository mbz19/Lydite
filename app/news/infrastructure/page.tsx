import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';

// Intro text is provisional until the Phase 3 copy pass.
export const metadata: Metadata = {
  title: 'AI Infrastructure',
  description: 'Data centers, chips, power and grid, capex and financing, neoclouds and policy.',
};

export default function InfrastructurePage() {
  return (
    <SectionPage
      section="infra"
      title="AI Infrastructure"
      intro="Data centers, chips, power and grid, capex and financing, neoclouds and policy."
    />
  );
}
