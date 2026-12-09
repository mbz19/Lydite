import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';

export const metadata: Metadata = {
  title: 'Companies',
  description: 'Company announcements from banks, fintechs and big tech.',
};

export default function CompaniesNewsPage() {
  return (
    <SectionPage
      section="companies"
      title="Companies"
      intro="Announcements from banks, fintechs and big tech, from their own newsrooms."
    />
  );
}
