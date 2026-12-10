import type { Metadata } from 'next';
import { SectionPage } from '@/components/news/SectionPage';
import { siteConfig } from '@/site.config';

const why =
  siteConfig.mode === 'ai'
    ? 'Each story says why it matters for your money.'
    : 'Merik notes why some of them matter for your money.';

export const metadata: Metadata = {
  title: 'AI & Tech',
  description: `Broader AI and tech news (model releases, AI policy, Big Tech AI). ${why}`,
};

export default function AiTechPage() {
  return (
    <SectionPage
      section="ai-tech"
      title="AI & Tech"
      intro={`Broader AI and tech news: model releases, AI policy and Big Tech AI. ${why}`}
    />
  );
}
