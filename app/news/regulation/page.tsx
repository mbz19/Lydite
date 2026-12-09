import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';

export const metadata: Metadata = {
  title: 'Regulation',
  description: 'CFPB, SEC, Fed, OCC, FDIC, FTC and state regulators.',
};

export default function RegulationPage() {
  return (
    <SectionPage
      section="regulation"
      title="Regulation"
      intro="Rules, guidance, enforcement and speeches from the CFPB, SEC, Fed, OCC, FDIC, FTC and state regulators."
    />
  );
}
