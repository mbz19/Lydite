import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';

export const metadata: Metadata = {
  title: 'AI & Tech',
  description:
    'Broader AI and tech news (model releases, AI policy, Big Tech AI), each with why it matters for your money.',
};

export default function AiTechPage() {
  return (
    <SectionPage
      section="ai-tech"
      title="AI & Tech"
      intro="Broader AI and tech news: model releases, AI policy and Big Tech AI. Each story says why it matters for your money."
    />
  );
}
